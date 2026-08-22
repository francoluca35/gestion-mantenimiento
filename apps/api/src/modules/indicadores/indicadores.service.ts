import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { AuthUser } from '../seguridad/auth/auth.types';
import { resolveSucursalId } from '../planta/planta.scope';

@Injectable()
export class IndicadoresService {
	constructor(private readonly prisma: PrismaService) {}

	async dashboard(user: AuthUser, sucursalIdQuery?: string) {
		const sucursalId = resolveSucursalId(user, sucursalIdQuery);
		const hoy = new Date();
		hoy.setHours(0, 0, 0, 0);
		const finDia = new Date(hoy);
		finDia.setHours(23, 59, 59, 999);

		const inicioSemana = new Date(hoy);
		const day = inicioSemana.getDay();
		inicioSemana.setDate(inicioSemana.getDate() + (day === 0 ? -6 : 1 - day));
		inicioSemana.setHours(0, 0, 0, 0);

		const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
		const inicioAnio = new Date(hoy.getFullYear(), 0, 1);
		const hace90 = new Date(hoy);
		hace90.setDate(hace90.getDate() - 89);

		const base = { sucursalId, estado: { not: 'anulada' as const } };

		const [
			otSemana,
			otMes,
			otAnio,
			pendientes,
			enEjecucion,
			pendientePanol,
			realizadasMes,
			atrasadas,
			solicitudesPendientes,
			pedidosMaterialesPendientes,
			ocSolicitadas,
			porTecnicoRaw,
			porEstadoRaw,
			paretoRaw,
			realizadasConFechas,
			correctivasRealizadas,
		] = await Promise.all([
			this.prisma.ordenTrabajo.count({
				where: {
					...base,
					fechaProgramacion: { gte: inicioSemana, lte: finDia },
				},
			}),
			this.prisma.ordenTrabajo.count({
				where: {
					...base,
					fechaProgramacion: { gte: inicioMes, lte: finDia },
				},
			}),
			this.prisma.ordenTrabajo.count({
				where: {
					...base,
					fechaProgramacion: { gte: inicioAnio, lte: finDia },
				},
			}),
			this.prisma.ordenTrabajo.count({
				where: { sucursalId, estado: 'pendiente' },
			}),
			this.prisma.ordenTrabajo.count({
				where: { sucursalId, estado: 'en_ejecucion' },
			}),
			this.prisma.ordenTrabajo.count({
				where: { sucursalId, estado: 'pendiente_panol' },
			}),
			this.prisma.ordenTrabajo.count({
				where: {
					sucursalId,
					estado: 'realizada',
					fechaProgramacion: { gte: inicioMes, lte: finDia },
				},
			}),
			this.prisma.ordenTrabajo.count({
				where: {
					sucursalId,
					estado: { in: ['pendiente', 'en_ejecucion', 'pendiente_panol'] },
					fechaProgramacion: { lt: hoy },
				},
			}),
			this.prisma.solicitudTrabajo.count({
				where: { sucursalId, estado: 'pendiente' },
			}),
			this.prisma.pedidoStock.count({
				where: {
					estado: { in: ['pendiente', 'en_proceso'] },
					panol: { sucursalId },
				},
			}),
			this.prisma.ordenCompra.count({
				where: { sucursalId, estado: 'solicitada' },
			}),
			this.prisma.ordenTrabajo.groupBy({
				by: ['tecnicoAsignadoId'],
				where: {
					sucursalId,
					estado: { in: ['pendiente', 'en_ejecucion', 'pendiente_panol'] },
					tecnicoAsignadoId: { not: null },
				},
				_count: { _all: true },
			}),
			this.prisma.ordenTrabajo.groupBy({
				by: ['estado'],
				where: { sucursalId, estado: { not: 'anulada' } },
				_count: { _all: true },
			}),
			this.prisma.ordenTrabajo.groupBy({
				by: ['equipoId'],
				where: {
					sucursalId,
					estado: { not: 'anulada' },
					tipo: 'correctivo',
					fechaProgramacion: { gte: hace90, lte: finDia },
				},
				_count: { _all: true },
				orderBy: { _count: { equipoId: 'desc' } },
				take: 10,
			}),
			this.prisma.ordenTrabajo.findMany({
				where: {
					sucursalId,
					estado: 'realizada',
					fechaEjecucion: { not: null },
				},
				select: {
					fechaProgramacion: true,
					fechaEjecucion: true,
				},
				take: 5000,
			}),
			this.prisma.ordenTrabajo.findMany({
				where: {
					sucursalId,
					estado: 'realizada',
					tipo: 'correctivo',
					fechaEjecucion: { not: null },
				},
				select: {
					equipoId: true,
					fechaEjecucion: true,
				},
				orderBy: [{ equipoId: 'asc' }, { fechaEjecucion: 'asc' }],
				take: 10000,
			}),
		]);

		const tecnicoIds = porTecnicoRaw
			.map((r) => r.tecnicoAsignadoId)
			.filter((id): id is string => !!id);
		const tecnicos = tecnicoIds.length
			? await this.prisma.usuario.findMany({
					where: { id: { in: tecnicoIds } },
					select: { id: true, nombreUsuario: true },
				})
			: [];
		const tecnicoMap = Object.fromEntries(
			tecnicos.map((t) => [t.id, t.nombreUsuario]),
		);

		const equipoIdsPareto = paretoRaw.map((r) => r.equipoId);
		const equiposPareto = equipoIdsPareto.length
			? await this.prisma.equipo.findMany({
					where: { id: { in: equipoIdsPareto } },
					select: { id: true, codigo: true, nombre: true },
				})
			: [];
		const equipoParetoMap = Object.fromEntries(
			equiposPareto.map((e) => [e.id, e]),
		);

		const paretoEquipos = paretoRaw.map((r) => {
			const eq = equipoParetoMap[r.equipoId];
			return {
				equipoId: r.equipoId,
				codigo: eq?.codigo ?? '—',
				nombre: eq?.nombre ?? '—',
				cantidad: r._count._all,
			};
		});

		const totalMes = otMes || 1;
		const cumplimientoMes = Math.round((realizadasMes / totalMes) * 100);

		let tmprHorasMedia: number | null = null;
		const diffsHoras = realizadasConFechas
			.filter((ot) => ot.fechaEjecucion != null)
			.map((ot) => {
				const ms =
					ot.fechaEjecucion!.getTime() - ot.fechaProgramacion.getTime();
				return ms / (1000 * 60 * 60);
			})
			.filter((h) => Number.isFinite(h));
		if (diffsHoras.length) {
			tmprHorasMedia =
				Math.round(
					(diffsHoras.reduce((a, b) => a + b, 0) / diffsHoras.length) * 100,
				) / 100;
		}

		let tmefDiasMedia: number | null = null;
		const gapsDias: number[] = [];
		const byEquipo = new Map<string, Date[]>();
		for (const ot of correctivasRealizadas) {
			if (!ot.fechaEjecucion) continue;
			const list = byEquipo.get(ot.equipoId) ?? [];
			list.push(ot.fechaEjecucion);
			byEquipo.set(ot.equipoId, list);
		}
		for (const fechas of byEquipo.values()) {
			for (let i = 1; i < fechas.length; i++) {
				const dias =
					(fechas[i].getTime() - fechas[i - 1].getTime()) /
					(1000 * 60 * 60 * 24);
				if (dias > 0 && Number.isFinite(dias)) gapsDias.push(dias);
			}
		}
		if (gapsDias.length) {
			tmefDiasMedia =
				Math.round(
					(gapsDias.reduce((a, b) => a + b, 0) / gapsDias.length) * 100,
				) / 100;
		}

		const ico = otMes > 0 ? cumplimientoMes : null;

		return {
			periodos: { semana: otSemana, mes: otMes, anio: otAnio },
			estado: {
				pendientes,
				enEjecucion,
				pendientePanol,
				realizadasMes,
				atrasadas,
			},
			cumplimientoMes,
			bandejas: {
				solicitudesTrabajo: solicitudesPendientes,
				pedidosMateriales: pedidosMaterialesPendientes,
				ocPendientesAutorizacion: ocSolicitadas,
			},
			porTecnico: porTecnicoRaw
				.map((r) => ({
					tecnicoId: r.tecnicoAsignadoId,
					nombre: r.tecnicoAsignadoId
						? (tecnicoMap[r.tecnicoAsignadoId] ?? '—')
						: 'Sin asignar',
					abiertas: r._count._all,
				}))
				.sort((a, b) => b.abiertas - a.abiertas)
				.slice(0, 12),
			porEstado: porEstadoRaw.map((r) => ({
				estado: r.estado,
				cantidad: r._count._all,
			})),
			paretoEquipos,
			fiabilidad: {
				tmprHorasMedia,
				tmefDiasMedia,
				ico,
			},
		};
	}
}
