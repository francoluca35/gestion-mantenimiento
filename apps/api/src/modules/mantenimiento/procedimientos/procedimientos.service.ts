import {
	BadRequestException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { CriterioProgramacion, PeriodicidadTipo, Prisma, TipoMantenimiento } from '@prisma/client';
import { PrismaService } from '../../../database/prisma.service';
import type { AuthUser } from '../../seguridad/auth/auth.types';
import { assertSucursalAccess, resolveSucursalId } from '../mantenimiento.scope';
import { OtService } from '../ot/ot.service';
import { AsociarAlcanceDto } from './dto/asociar-alcance.dto';
import { AsociarEquipoDto } from './dto/asociar-equipo.dto';
import { DesasociarAlcanceDto } from './dto/desasociar-alcance.dto';
import { DesasociarEquipoDto } from './dto/desasociar-equipo.dto';
import { CambiarEstadoEquipoDto } from './dto/cambiar-estado-equipo.dto';
import { CreateProcedimientoDto } from './dto/create-procedimiento.dto';
import { UpdateProcedimientoDto } from './dto/update-procedimiento.dto';

const PROCEDIMIENTO_INCLUDE = {
	sectorResponsable: true,
	_count: { select: { equipos: true, ordenes: true } },
} as const;

@Injectable()
export class ProcedimientosService {
	constructor(
		private readonly prisma: PrismaService,
		private readonly otService: OtService,
	) {}

	async findAll(
		currentUser: AuthUser,
		filters: {
			sucursalId?: string;
			tipo?: string;
			sectorResponsableId?: string;
			periodicidadTipo?: string;
			tipoEquipoId?: string;
			q?: string;
			qCampo?: string;
		} = {},
	) {
		const sucursalId = resolveSucursalId(currentUser, filters.sucursalId);
		const query = filters.q?.trim();
		const qCampo = (filters.qCampo ?? 'descripcion').toLowerCase();

		let textoFiltro: Prisma.ProcedimientoWhereInput | undefined;
		if (query) {
			const codigoExacto = Number.parseInt(query, 10);
			const esCodigoNumerico = Number.isFinite(codigoExacto) && `${codigoExacto}` === query;
			if (qCampo === 'codigo') {
				textoFiltro = esCodigoNumerico
					? { codigo: codigoExacto }
					: {
							OR: [
								{ nombre: { contains: query, mode: 'insensitive' as const } },
								{ descripcion: { contains: query, mode: 'insensitive' as const } },
							],
						};
			} else {
				// descripcion (default SGwing): nombre + descripción; si es número puro también código
				textoFiltro = {
					OR: [
						{ nombre: { contains: query, mode: 'insensitive' as const } },
						{ descripcion: { contains: query, mode: 'insensitive' as const } },
						...(esCodigoNumerico ? [{ codigo: codigoExacto }] : []),
					],
				};
			}
		}

		const where: Prisma.ProcedimientoWhereInput = {
			sucursalId,
			activo: true,
			tipo: filters.tipo as Prisma.EnumTipoMantenimientoFilter | undefined,
			sectorResponsableId: filters.sectorResponsableId,
			periodicidadTipo:
				filters.periodicidadTipo as Prisma.EnumPeriodicidadTipoNullableFilter | undefined,
			...(filters.tipoEquipoId
				? {
						equipos: {
							some: {
								estado: 'activo',
								equipo: { tipoEquipoId: filters.tipoEquipoId, activo: true },
							},
						},
					}
				: {}),
			...(textoFiltro ?? {}),
		};

		return this.prisma.procedimiento.findMany({
			where,
			include: PROCEDIMIENTO_INCLUDE,
			orderBy: { codigo: 'asc' },
		});
	}

	async findOne(id: string, currentUser: AuthUser) {
		const procedimiento = await this.prisma.procedimiento.findUnique({
			where: { id },
			include: {
				sectorResponsable: true,
				equipos: {
					include: {
						equipo: {
							include: { ubicacion: true, tipoEquipo: true },
						},
					},
				},
				alcances: {
					include: {
						ubicacion: true,
						sucursalAlcance: true,
					},
				},
			},
		});

		if (!procedimiento) {
			throw new NotFoundException('Procedimiento no encontrado');
		}

		assertSucursalAccess(currentUser, procedimiento.sucursalId);

		const equipoIds = procedimiento.equipos.map((item) => item.equipoId);
		const proximas =
				equipoIds.length === 0
						? []
						: await this.prisma.ordenTrabajo.findMany({
								where: {
									procedimientoId: id,
									equipoId: { in: equipoIds },
									estado: { in: ['pendiente', 'necesaria_de_emitir'] },
								},
								orderBy: { fechaProgramacion: 'asc' },
								select: {
									equipoId: true,
									fechaProgramacion: true,
								},
							});

		const proximaPorEquipo = new Map<string, Date>();
		for (const ot of proximas) {
			if (!proximaPorEquipo.has(ot.equipoId)) {
				proximaPorEquipo.set(ot.equipoId, ot.fechaProgramacion);
			}
		}

		return {
			...procedimiento,
			equipos: procedimiento.equipos.map((item) => ({
				...item,
				fechaProgramacion: proximaPorEquipo.get(item.equipoId) ?? null,
			})),
		};
	}

	private resolvePeriodicidad(
		tipo: TipoMantenimiento,
		dto: {
			periodicidadTipo?: string | null;
			periodicidadValor?: number | null;
			criterioProgramacion?: string | null;
		},
		existing?: {
			periodicidadTipo: string | null;
			periodicidadValor: number | null;
			criterioProgramacion: string | null;
		},
	) {
		if (tipo === 'preventivo_no_periodico') {
			return {
				periodicidadTipo: null,
				periodicidadValor: null,
				criterioProgramacion: null,
			} satisfies {
				periodicidadTipo: PeriodicidadTipo | null;
				periodicidadValor: number | null;
				criterioProgramacion: CriterioProgramacion | null;
			};
		}

		const hasInput =
			dto.periodicidadTipo !== undefined ||
			dto.periodicidadValor !== undefined ||
			dto.criterioProgramacion !== undefined;

		if (!hasInput && existing) {
			return {
				periodicidadTipo: existing.periodicidadTipo as PeriodicidadTipo | null,
				periodicidadValor: existing.periodicidadValor,
				criterioProgramacion:
					existing.criterioProgramacion as CriterioProgramacion | null,
			};
		}

		if (!dto.periodicidadTipo || !dto.periodicidadValor) {
			return {
				periodicidadTipo: null,
				periodicidadValor: null,
				criterioProgramacion: null,
			};
		}

		return {
			periodicidadTipo: dto.periodicidadTipo as PeriodicidadTipo,
			periodicidadValor: dto.periodicidadValor,
			criterioProgramacion:
				(dto.criterioProgramacion as CriterioProgramacion | null) ?? null,
		};
	}

	async create(dto: CreateProcedimientoDto, currentUser: AuthUser) {
		const sucursalId = resolveSucursalId(currentUser, dto.sucursalId);
		await this.assertSectorResponsable(dto.sectorResponsableId, sucursalId);
		this.assertPeriodicidad(dto.tipo, dto);

		const nombre =
			dto.nombre?.trim() ||
			dto.descripcion.trim().slice(0, 200) ||
			'Procedimiento sin título';

		const periodicidad = this.resolvePeriodicidad(dto.tipo, dto);

		return this.prisma.procedimiento.create({
			data: {
				sucursalId,
				sectorResponsableId: dto.sectorResponsableId,
				nombre,
				tipo: dto.tipo,
				descripcion: dto.descripcion,
				planillaLecturas: (dto.planillaLecturas ?? []) as Prisma.InputJsonValue,
				observaciones: dto.observaciones,
				...periodicidad,
				tolerancia: dto.tolerancia ?? 0,
				duracionEstimada: dto.duracionEstimada,
				hsHombre: dto.hsHombre,
				cantOperarios: dto.cantOperarios,
				indisponibilidadEstimada: dto.indisponibilidadEstimada,
				costoEstimado: dto.costoEstimado,
			},
			include: PROCEDIMIENTO_INCLUDE,
		});
	}

	async update(id: string, dto: UpdateProcedimientoDto, currentUser: AuthUser) {
		const existing = await this.findOne(id, currentUser);
		const tipo = dto.tipo ?? existing.tipo;

		if (dto.sectorResponsableId !== undefined) {
			await this.assertSectorResponsable(
				dto.sectorResponsableId,
				existing.sucursalId,
			);
		}

		this.assertPeriodicidad(tipo, {
			...dto,
			periodicidadTipo:
				dto.periodicidadTipo ?? existing.periodicidadTipo ?? undefined,
			periodicidadValor:
				dto.periodicidadValor ?? existing.periodicidadValor ?? undefined,
			criterioProgramacion:
				dto.criterioProgramacion ??
				existing.criterioProgramacion ??
				undefined,
		});

		const periodicidad = this.resolvePeriodicidad(tipo, dto, existing);

		const debeVersionar =
			dto.planillaLecturas !== undefined ||
			dto.nombre !== undefined ||
			dto.descripcion !== undefined ||
			dto.observaciones !== undefined ||
			dto.tipo !== undefined ||
			dto.periodicidadTipo !== undefined ||
			dto.periodicidadValor !== undefined;

		if (!debeVersionar) {
			return this.prisma.procedimiento.update({
				where: { id: existing.id },
				data: {
					...(dto.sectorResponsableId !== undefined
						? { sectorResponsableId: dto.sectorResponsableId }
						: {}),
					nombre: dto.nombre,
					tipo: dto.tipo,
					descripcion: dto.descripcion,
					planillaLecturas: dto.planillaLecturas as Prisma.InputJsonValue | undefined,
					observaciones: dto.observaciones,
					...periodicidad,
					tolerancia: dto.tolerancia,
					duracionEstimada: dto.duracionEstimada,
					hsHombre: dto.hsHombre,
					cantOperarios: dto.cantOperarios,
					indisponibilidadEstimada: dto.indisponibilidadEstimada,
					costoEstimado: dto.costoEstimado,
					activo: dto.activo,
				},
				include: PROCEDIMIENTO_INCLUDE,
			});
		}

		return this.prisma.$transaction(async (tx) => {
			await this.guardarSnapshot(
				tx as Prisma.TransactionClient,
				existing,
				currentUser.id,
			);
			return tx.procedimiento.update({
				where: { id: existing.id },
				data: {
					...(dto.sectorResponsableId !== undefined
						? { sectorResponsableId: dto.sectorResponsableId }
						: {}),
					nombre: dto.nombre,
					tipo: dto.tipo,
					descripcion: dto.descripcion,
					planillaLecturas: dto.planillaLecturas as Prisma.InputJsonValue | undefined,
					observaciones: dto.observaciones,
					...periodicidad,
					tolerancia: dto.tolerancia,
					duracionEstimada: dto.duracionEstimada,
					hsHombre: dto.hsHombre,
					cantOperarios: dto.cantOperarios,
					indisponibilidadEstimada: dto.indisponibilidadEstimada,
					costoEstimado: dto.costoEstimado,
					activo: dto.activo,
					versionActual: existing.versionActual + 1,
				},
				include: PROCEDIMIENTO_INCLUDE,
			});
		});
	}

	async listarVersiones(id: string, currentUser: AuthUser) {
		const procedimiento = await this.findOne(id, currentUser);
		const versiones = await this.prisma.procedimientoVersion.findMany({
			where: { procedimientoId: id },
			orderBy: { version: 'desc' },
			select: {
				id: true,
				version: true,
				createdAt: true,
				createdById: true,
				snapshot: true,
			},
		});

		const authorIds = [
			...new Set(
				versiones
					.map((v) => v.createdById)
					.filter((x): x is string => !!x),
			),
		];
		const authors = authorIds.length
			? await this.prisma.usuario.findMany({
					where: { id: { in: authorIds } },
					select: { id: true, nombreUsuario: true },
				})
			: [];
		const authorMap = Object.fromEntries(
			authors.map((a) => [a.id, a.nombreUsuario]),
		);

		const actual = {
			id: null as string | null,
			version: procedimiento.versionActual,
			createdAt: procedimiento.updatedAt,
			createdById: null as string | null,
			snapshot: this.snapshotDe(procedimiento),
			creadoPor: null as string | null,
			esActual: true,
		};

		return {
			procedimiento: {
				id: procedimiento.id,
				codigo: procedimiento.codigo,
				nombre: procedimiento.nombre,
				versionActual: procedimiento.versionActual,
			},
			versiones: [
				actual,
				...versiones.map((v) => ({
					...v,
					creadoPor: v.createdById
						? (authorMap[v.createdById] ?? null)
						: null,
					esActual: false,
				})),
			],
		};
	}

	async restaurarVersion(
		id: string,
		versionId: string,
		currentUser: AuthUser,
	) {
		const existing = await this.findOne(id, currentUser);
		const historica = await this.prisma.procedimientoVersion.findFirst({
			where: { id: versionId, procedimientoId: id },
		});

		if (!historica) {
			throw new NotFoundException('Versión no encontrada');
		}

		const snap = this.parseSnapshot(historica.snapshot);
		const tipo = (snap.tipo as TipoMantenimiento | undefined) ?? existing.tipo;
		const periodicidadInput = {
			periodicidadTipo: snap.periodicidadTipo ?? existing.periodicidadTipo,
			periodicidadValor: snap.periodicidadValor ?? existing.periodicidadValor,
			criterioProgramacion:
				snap.criterioProgramacion ?? existing.criterioProgramacion,
		};
		this.assertPeriodicidad(tipo, periodicidadInput);
		const periodicidad = this.resolvePeriodicidad(
			tipo,
			periodicidadInput,
			existing,
		);

		return this.prisma.$transaction(async (tx) => {
			await this.guardarSnapshot(
				tx as Prisma.TransactionClient,
				existing,
				currentUser.id,
			);
			return tx.procedimiento.update({
				where: { id: existing.id },
				data: {
					nombre: snap.nombre ?? existing.nombre,
					tipo,
					descripcion:
						snap.descripcion !== undefined
							? snap.descripcion
							: existing.descripcion,
					planillaLecturas: (snap.planillaLecturas ??
						existing.planillaLecturas) as Prisma.InputJsonValue,
					observaciones:
						snap.observaciones !== undefined
							? snap.observaciones
							: existing.observaciones,
					...periodicidad,
					tolerancia: snap.tolerancia ?? existing.tolerancia,
					duracionEstimada:
						snap.duracionEstimada !== undefined
							? snap.duracionEstimada
							: existing.duracionEstimada,
					hsHombre:
						snap.hsHombre !== undefined ? snap.hsHombre : existing.hsHombre,
					cantOperarios:
						snap.cantOperarios !== undefined
							? snap.cantOperarios
							: existing.cantOperarios,
					indisponibilidadEstimada:
						snap.indisponibilidadEstimada !== undefined
							? snap.indisponibilidadEstimada
							: existing.indisponibilidadEstimada,
					costoEstimado:
						snap.costoEstimado !== undefined
							? snap.costoEstimado
							: existing.costoEstimado,
					versionActual: existing.versionActual + 1,
				},
				include: PROCEDIMIENTO_INCLUDE,
			});
		});
	}

	async remove(id: string, currentUser: AuthUser) {
		const procedimiento = await this.findOne(id, currentUser);

		const otCount = await this.prisma.ordenTrabajo.count({
			where: { procedimientoId: id },
		});

		if (otCount > 0) {
			throw new BadRequestException(
				'No se puede borrar: existen OT emitidas con este procedimiento',
			);
		}

		return this.prisma.procedimiento.update({
			where: { id: procedimiento.id },
			data: { activo: false },
			include: PROCEDIMIENTO_INCLUDE,
		});
	}

	async cambiarEstadoEquipo(
		id: string,
		dto: CambiarEstadoEquipoDto,
		currentUser: AuthUser,
	) {
		await this.findOne(id, currentUser);

		const asociacion = await this.prisma.procedimientoEquipo.findUnique({
			where: {
				procedimientoId_equipoId: {
					procedimientoId: id,
					equipoId: dto.equipoId,
				},
			},
		});

		if (!asociacion || asociacion.estado === 'baja') {
			throw new NotFoundException('Asociación no encontrada');
		}

		return this.prisma.procedimientoEquipo.update({
			where: { id: asociacion.id },
			data: { estado: dto.estado },
			include: {
				equipo: { include: { ubicacion: true } },
			},
		});
	}

	async asociarEquipo(
		id: string,
		dto: AsociarEquipoDto,
		currentUser: AuthUser,
	) {
		const procedimiento = await this.findOne(id, currentUser);

		const equipo = await this.prisma.equipo.findUnique({
			where: { id: dto.equipoId },
		});

		if (!equipo || !equipo.activo) {
			throw new BadRequestException('Equipo inválido');
		}

		assertSucursalAccess(currentUser, equipo.sucursalId);

		if (equipo.sucursalId !== procedimiento.sucursalId) {
			throw new BadRequestException(
				'El equipo no pertenece a la misma sucursal del procedimiento',
			);
		}

		const asociacion = await this.prisma.procedimientoEquipo.upsert({
			where: {
				procedimientoId_equipoId: {
					procedimientoId: id,
					equipoId: dto.equipoId,
				},
			},
			update: { estado: 'activo' },
			create: {
				procedimientoId: id,
				equipoId: dto.equipoId,
			},
			include: {
				equipo: { include: { ubicacion: true } },
			},
		});

		if (
			dto.emitirPrimeraOt &&
			procedimiento.tipo === 'preventivo' &&
			procedimiento.periodicidadTipo &&
			procedimiento.periodicidadValor
		) {
			const fecha =
				dto.fechaProgramacion ?? new Date().toISOString().slice(0, 10);

			const otEmitida = await this.otService.emitirPeriodica(
				{
					sucursalId: procedimiento.sucursalId,
					procedimientoId: id,
					equipoId: dto.equipoId,
					tecnicoAsignadoId: dto.tecnicoAsignadoId,
					fechaProgramacion: fecha,
					comentarios: `Primera OT periódica — ${procedimiento.nombre}`,
				},
				currentUser,
			);

			return { asociacion, otEmitida };
		}

		return { asociacion, otEmitida: null };
	}

	async desasociarEquipo(
		id: string,
		dto: DesasociarEquipoDto,
		currentUser: AuthUser,
	) {
		await this.findOne(id, currentUser);

		const asociacion = await this.prisma.procedimientoEquipo.findUnique({
			where: {
				procedimientoId_equipoId: {
					procedimientoId: id,
					equipoId: dto.equipoId,
				},
			},
		});

		if (!asociacion) {
			throw new NotFoundException('Asociación no encontrada');
		}

		return this.prisma.procedimientoEquipo.update({
			where: { id: asociacion.id },
			data: { estado: 'baja' },
		});
	}

	async listarInclusiones(id: string, currentUser: AuthUser) {
		const hijo = await this.findOne(id, currentUser);
		const inclusiones = await this.prisma.procedimientoInclusion.findMany({
			where: { hijoId: id },
			orderBy: { createdAt: 'asc' },
			include: {
				padre: {
					select: {
						id: true,
						codigo: true,
						nombre: true,
						tipo: true,
						periodicidadTipo: true,
						periodicidadValor: true,
						activo: true,
					},
				},
			},
		});

		const candidatos = await this.prisma.procedimiento.findMany({
			where: {
				sucursalId: hijo.sucursalId,
				activo: true,
				tipo: 'preventivo',
				id: {
					notIn: [id, ...inclusiones.map((i) => i.padreId)],
				},
			},
			select: {
				id: true,
				codigo: true,
				nombre: true,
				tipo: true,
				periodicidadTipo: true,
				periodicidadValor: true,
			},
			orderBy: { codigo: 'asc' },
			take: 200,
		});

		return {
			procedimiento: {
				id: hijo.id,
				codigo: hijo.codigo,
				nombre: hijo.nombre,
				tipo: hijo.tipo,
				periodicidadTipo: hijo.periodicidadTipo,
				periodicidadValor: hijo.periodicidadValor,
			},
			incluidoEn: inclusiones.map((i) => ({
				id: i.id,
				padreId: i.padreId,
				createdAt: i.createdAt,
				padre: i.padre,
			})),
			candidatos,
		};
	}

	async incluirEn(
		id: string,
		padreId: string,
		currentUser: AuthUser,
	) {
		if (id === padreId) {
			throw new BadRequestException(
				'Un procedimiento no puede incluirse en sí mismo',
			);
		}

		const hijo = await this.findOne(id, currentUser);
		const padre = await this.findOne(padreId, currentUser);

		if (hijo.sucursalId !== padre.sucursalId) {
			throw new BadRequestException(
				'Ambos procedimientos deben pertenecer a la misma sucursal',
			);
		}

		if (hijo.tipo !== 'preventivo' || padre.tipo !== 'preventivo') {
			throw new BadRequestException(
				'Solo procedimientos preventivos periódicos admiten "Incluido en"',
			);
		}

		// Evitar ciclos: el padre no puede estar ya incluido (directa o indirectamente) en el hijo
		const visitados = new Set<string>([id]);
		const cola = [padreId];
		while (cola.length > 0) {
			const actual = cola.pop()!;
			if (visitados.has(actual)) {
				throw new BadRequestException(
					'La inclusión formaría un ciclo entre procedimientos',
				);
			}
			visitados.add(actual);
			const padresDeActual = await this.prisma.procedimientoInclusion.findMany({
				where: { hijoId: actual },
				select: { padreId: true },
			});
			for (const p of padresDeActual) cola.push(p.padreId);
		}

		return this.prisma.procedimientoInclusion.upsert({
			where: {
				hijoId_padreId: { hijoId: id, padreId },
			},
			update: {},
			create: { hijoId: id, padreId },
			include: {
				padre: {
					select: {
						id: true,
						codigo: true,
						nombre: true,
						tipo: true,
						periodicidadTipo: true,
						periodicidadValor: true,
					},
				},
			},
		});
	}

	async excluirDe(
		id: string,
		padreId: string,
		currentUser: AuthUser,
	) {
		await this.findOne(id, currentUser);

		const inclusion = await this.prisma.procedimientoInclusion.findUnique({
			where: {
				hijoId_padreId: { hijoId: id, padreId },
			},
		});

		if (!inclusion) {
			throw new NotFoundException('Inclusión no encontrada');
		}

		await this.prisma.procedimientoInclusion.delete({
			where: { id: inclusion.id },
		});

		return { ok: true, hijoId: id, padreId };
	}

	async asociarAlcance(
		id: string,
		dto: AsociarAlcanceDto,
		currentUser: AuthUser,
	) {
		const procedimiento = await this.findOne(id, currentUser);

		if (dto.tipo === 'ubicacion') {
			const ubicacion = await this.prisma.ubicacion.findUnique({
				where: { id: dto.targetId },
			});

			if (!ubicacion || !ubicacion.activa) {
				throw new BadRequestException('Ubicación inválida');
			}

			assertSucursalAccess(currentUser, ubicacion.sucursalId);

			if (ubicacion.sucursalId !== procedimiento.sucursalId) {
				throw new BadRequestException(
					'La ubicación no pertenece a la misma sucursal del procedimiento',
				);
			}

			const alcance = await this.prisma.procedimientoAlcance.upsert({
				where: {
					procedimientoId_ubicacionId: {
						procedimientoId: id,
						ubicacionId: dto.targetId,
					},
				},
				update: { estado: 'activo' },
				create: {
					procedimientoId: id,
					tipo: 'ubicacion',
					ubicacionId: dto.targetId,
				},
				include: {
					ubicacion: true,
					sucursalAlcance: true,
				},
			});

			await this.materializarEquiposPreventivos(procedimiento, {
				ubicacionId: dto.targetId,
			});

			return alcance;
		}

		const sucursal = await this.prisma.sucursal.findUnique({
			where: { id: dto.targetId },
		});

		if (!sucursal || !sucursal.activa) {
			throw new BadRequestException('Planta inválida');
		}

		assertSucursalAccess(currentUser, sucursal.id);

		if (sucursal.id !== procedimiento.sucursalId) {
			throw new BadRequestException(
				'La planta no coincide con la sucursal del procedimiento',
			);
		}

		const alcance = await this.prisma.procedimientoAlcance.upsert({
			where: {
				procedimientoId_sucursalAlcanceId: {
					procedimientoId: id,
					sucursalAlcanceId: dto.targetId,
				},
			},
			update: { estado: 'activo', tipo: 'planta' },
			create: {
				procedimientoId: id,
				tipo: 'planta',
				sucursalAlcanceId: dto.targetId,
			},
			include: {
				ubicacion: true,
				sucursalAlcance: true,
			},
		});

		await this.materializarEquiposPreventivos(procedimiento, {});

		return alcance;
	}

	async desasociarAlcance(
		id: string,
		dto: DesasociarAlcanceDto,
		currentUser: AuthUser,
	) {
		await this.findOne(id, currentUser);

		const asociacion = await this.prisma.procedimientoAlcance.findUnique({
			where: { id: dto.alcanceId },
		});

		if (!asociacion || asociacion.procedimientoId !== id) {
			throw new NotFoundException('Asociación no encontrada');
		}

		return this.prisma.procedimientoAlcance.update({
			where: { id: dto.alcanceId },
			data: { estado: 'baja' },
		});
	}

	private async materializarEquiposPreventivos(
		procedimiento: {
			id: string;
			sucursalId: string;
			tipo: TipoMantenimiento;
			periodicidadTipo: PeriodicidadTipo | null;
			periodicidadValor: number | null;
		},
		options: { ubicacionId?: string },
	) {
		if (
			procedimiento.tipo !== 'preventivo' ||
			procedimiento.periodicidadTipo !== 'tiempo' ||
			!procedimiento.periodicidadValor
		) {
			return;
		}

		const ubicacionIds = options.ubicacionId
			? await this.collectDescendantUbicacionIds(
					procedimiento.sucursalId,
					options.ubicacionId,
				)
			: undefined;

		const equipos = await this.prisma.equipo.findMany({
			where: {
				activo: true,
				fueraDeServicio: false,
				sucursalId: procedimiento.sucursalId,
				ubicacionId: ubicacionIds ? { in: ubicacionIds } : undefined,
			},
			select: { id: true },
		});

		for (const equipo of equipos) {
			await this.prisma.procedimientoEquipo.upsert({
				where: {
					procedimientoId_equipoId: {
						procedimientoId: procedimiento.id,
						equipoId: equipo.id,
					},
				},
				update: { estado: 'activo' },
				create: {
					procedimientoId: procedimiento.id,
					equipoId: equipo.id,
				},
			});
		}
	}

	private async collectDescendantUbicacionIds(
		sucursalId: string,
		rootId: string,
	): Promise<string[]> {
		const nodes = await this.prisma.ubicacion.findMany({
			where: { sucursalId, activa: true },
			select: { id: true, parentId: true },
		});

		const childrenMap = new Map<string, string[]>();
		for (const node of nodes) {
			if (!node.parentId) continue;
			const list = childrenMap.get(node.parentId) ?? [];
			list.push(node.id);
			childrenMap.set(node.parentId, list);
		}

		const result = new Set<string>([rootId]);
		const stack = [rootId];
		while (stack.length > 0) {
			const current = stack.pop()!;
			for (const childId of childrenMap.get(current) ?? []) {
				if (!result.has(childId)) {
					result.add(childId);
					stack.push(childId);
				}
			}
		}

		return [...result];
	}

	private snapshotDe(p: {
		nombre: string;
		tipo: TipoMantenimiento;
		descripcion: string | null;
		planillaLecturas: Prisma.JsonValue;
		observaciones: string | null;
		periodicidadTipo: PeriodicidadTipo | null;
		periodicidadValor: number | null;
		criterioProgramacion: CriterioProgramacion | null;
		tolerancia: number;
		duracionEstimada: number | null;
		hsHombre: Prisma.Decimal | number | null;
		cantOperarios: number | null;
		indisponibilidadEstimada: number | null;
		costoEstimado: Prisma.Decimal | number | null;
		versionActual: number;
	}): Prisma.InputJsonObject {
		return {
			nombre: p.nombre,
			tipo: p.tipo,
			descripcion: p.descripcion,
			planillaLecturas: p.planillaLecturas as Prisma.InputJsonValue,
			observaciones: p.observaciones,
			periodicidadTipo: p.periodicidadTipo,
			periodicidadValor: p.periodicidadValor,
			criterioProgramacion: p.criterioProgramacion,
			tolerancia: p.tolerancia,
			duracionEstimada: p.duracionEstimada,
			hsHombre: p.hsHombre != null ? Number(p.hsHombre) : null,
			cantOperarios: p.cantOperarios,
			indisponibilidadEstimada: p.indisponibilidadEstimada,
			costoEstimado: p.costoEstimado != null ? Number(p.costoEstimado) : null,
			versionActual: p.versionActual,
		};
	}

	private parseSnapshot(raw: Prisma.JsonValue): {
		nombre?: string;
		tipo?: TipoMantenimiento;
		descripcion?: string | null;
		planillaLecturas?: Prisma.InputJsonValue;
		observaciones?: string | null;
		periodicidadTipo?: PeriodicidadTipo | null;
		periodicidadValor?: number | null;
		criterioProgramacion?: CriterioProgramacion | null;
		tolerancia?: number;
		duracionEstimada?: number | null;
		hsHombre?: number | null;
		cantOperarios?: number | null;
		indisponibilidadEstimada?: number | null;
		costoEstimado?: number | null;
	} {
		if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
			throw new BadRequestException('Snapshot de versión inválido');
		}
		const snap = raw as Record<string, unknown>;
		const num = (v: unknown): number | null => {
			if (v == null || v === '') return null;
			const n = typeof v === 'number' ? v : Number(v);
			return Number.isFinite(n) ? n : null;
		};
		const has = (key: string) => Object.prototype.hasOwnProperty.call(snap, key);
		return {
			nombre: typeof snap.nombre === 'string' ? snap.nombre : undefined,
			tipo:
				typeof snap.tipo === 'string'
					? (snap.tipo as TipoMantenimiento)
					: undefined,
			descripcion:
				typeof snap.descripcion === 'string' || snap.descripcion == null
					? (snap.descripcion as string | null)
					: undefined,
			planillaLecturas: Array.isArray(snap.planillaLecturas)
				? (snap.planillaLecturas as Prisma.InputJsonValue)
				: undefined,
			observaciones:
				typeof snap.observaciones === 'string' || snap.observaciones == null
					? (snap.observaciones as string | null)
					: undefined,
			periodicidadTipo:
				typeof snap.periodicidadTipo === 'string' || snap.periodicidadTipo == null
					? (snap.periodicidadTipo as PeriodicidadTipo | null)
					: undefined,
			periodicidadValor: has('periodicidadValor')
				? num(snap.periodicidadValor)
				: undefined,
			criterioProgramacion:
				typeof snap.criterioProgramacion === 'string' ||
				snap.criterioProgramacion == null
					? (snap.criterioProgramacion as CriterioProgramacion | null)
					: undefined,
			tolerancia: has('tolerancia') ? (num(snap.tolerancia) ?? undefined) : undefined,
			duracionEstimada: has('duracionEstimada')
				? num(snap.duracionEstimada)
				: undefined,
			hsHombre: has('hsHombre') ? num(snap.hsHombre) : undefined,
			cantOperarios: has('cantOperarios') ? num(snap.cantOperarios) : undefined,
			indisponibilidadEstimada: has('indisponibilidadEstimada')
				? num(snap.indisponibilidadEstimada)
				: undefined,
			costoEstimado: has('costoEstimado') ? num(snap.costoEstimado) : undefined,
		};
	}

	private async guardarSnapshot(
		tx: Prisma.TransactionClient,
		existing: {
			id: string;
			versionActual: number;
			nombre: string;
			tipo: TipoMantenimiento;
			descripcion: string | null;
			planillaLecturas: Prisma.JsonValue;
			observaciones: string | null;
			periodicidadTipo: PeriodicidadTipo | null;
			periodicidadValor: number | null;
			criterioProgramacion: CriterioProgramacion | null;
			tolerancia: number;
			duracionEstimada: number | null;
			hsHombre: Prisma.Decimal | number | null;
			cantOperarios: number | null;
			indisponibilidadEstimada: number | null;
			costoEstimado: Prisma.Decimal | number | null;
		},
		createdById: string,
	) {
		const agg = await tx.procedimientoVersion.aggregate({
			where: { procedimientoId: existing.id },
			_max: { version: true },
		});
		const version = Math.max(
			existing.versionActual,
			(agg._max.version ?? 0) + 1,
		);
		await tx.procedimientoVersion.create({
			data: {
				procedimientoId: existing.id,
				version,
				createdById,
				snapshot: this.snapshotDe(existing),
			},
		});
	}

	private async assertSectorResponsable(
		sectorResponsableId: string | null | undefined,
		sucursalId: string,
	) {
		if (!sectorResponsableId) return;

		const sector = await this.prisma.ubicacion.findUnique({
			where: { id: sectorResponsableId },
		});

		if (!sector || !sector.activa || sector.sucursalId !== sucursalId) {
			throw new BadRequestException('Sector responsable inválido');
		}
	}

	private assertPeriodicidad(
		tipo: TipoMantenimiento,
		dto: {
			periodicidadTipo?: string | null;
			periodicidadValor?: number | null;
			criterioProgramacion?: string | null;
		},
	) {
		if (tipo === 'preventivo_no_periodico') {
			if (dto.periodicidadTipo || dto.periodicidadValor) {
				throw new BadRequestException(
					'El preventivo no periódico no admite periodicidad',
				);
			}
			return;
		}

		if (tipo !== 'preventivo') return;

		if (!dto.periodicidadTipo || !dto.periodicidadValor) {
			throw new BadRequestException(
				'Los procedimientos preventivos requieren periodicidad en días',
			);
		}

		if (dto.periodicidadTipo !== 'tiempo') {
			throw new BadRequestException(
				'Por ahora solo se admite periodicidad por tiempo (días)',
			);
		}

		if (!dto.criterioProgramacion) {
			throw new BadRequestException(
				'Debe indicar el criterio de programación (inicio o finalización)',
			);
		}
	}
}
