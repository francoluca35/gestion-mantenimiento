import {
	BadRequestException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma.service';
import type { AuthUser } from '../../seguridad/auth/auth.types';
import { assertSucursalAccess } from '../planta.scope';
import { CreateEquipoRepuestoDto } from './dto/create-equipo-repuesto.dto';
import { UpdateEquipoRepuestoDto } from './dto/update-equipo-repuesto.dto';

const REPUESTO_INCLUDE = {
	material: {
		select: {
			id: true,
			codigo: true,
			nombre: true,
			marca: true,
			uso: true,
			activo: true,
			unidad: { select: { id: true, codigo: true, nombre: true } },
		},
	},
} as const;

@Injectable()
export class EquipoRepuestosService {
	constructor(private readonly prisma: PrismaService) {}

	private async assertEquipo(equipoId: string, currentUser: AuthUser) {
		const equipo = await this.prisma.equipo.findUnique({
			where: { id: equipoId },
		});
		if (!equipo || !equipo.activo) {
			throw new NotFoundException('Equipo no encontrado');
		}
		assertSucursalAccess(currentUser, equipo.sucursalId);
		return equipo;
	}

	async findAll(equipoId: string, currentUser: AuthUser) {
		await this.assertEquipo(equipoId, currentUser);
		return this.prisma.equipoRepuesto.findMany({
			where: { equipoId, activo: true },
			include: REPUESTO_INCLUDE,
			orderBy: { material: { codigo: 'asc' } },
		});
	}

	async buscarMateriales(
		equipoId: string,
		currentUser: AuthUser,
		q?: string,
	) {
		await this.assertEquipo(equipoId, currentUser);
		const query = q?.trim();
		const yaVinculados = await this.prisma.equipoRepuesto.findMany({
			where: { equipoId, activo: true },
			select: { materialId: true },
		});
		const excluidos = yaVinculados.map((r) => r.materialId);

		return this.prisma.material.findMany({
			where: {
				activo: true,
				id: excluidos.length ? { notIn: excluidos } : undefined,
				...(query
					? {
							OR: [
								{ codigo: { contains: query, mode: 'insensitive' } },
								{ nombre: { contains: query, mode: 'insensitive' } },
								{ marca: { contains: query, mode: 'insensitive' } },
							],
						}
					: {}),
			},
			select: {
				id: true,
				codigo: true,
				nombre: true,
				marca: true,
				uso: true,
				unidad: { select: { codigo: true, nombre: true } },
			},
			orderBy: { codigo: 'asc' },
			take: 40,
		});
	}

	async create(
		equipoId: string,
		dto: CreateEquipoRepuestoDto,
		currentUser: AuthUser,
	) {
		await this.assertEquipo(equipoId, currentUser);

		const material = await this.prisma.material.findUnique({
			where: { id: dto.materialId },
		});
		if (!material || !material.activo) {
			throw new BadRequestException('Material inválido o inactivo');
		}

		const existing = await this.prisma.equipoRepuesto.findUnique({
			where: {
				equipoId_materialId: {
					equipoId,
					materialId: dto.materialId,
				},
			},
		});

		if (existing?.activo) {
			throw new BadRequestException(
				'Ese material ya está vinculado como repuesto de este equipo',
			);
		}

		if (existing && !existing.activo) {
			return this.prisma.equipoRepuesto.update({
				where: { id: existing.id },
				data: {
					activo: true,
					cantidadSugerida:
						dto.cantidadSugerida === undefined
							? existing.cantidadSugerida
							: new Prisma.Decimal(dto.cantidadSugerida),
					observaciones:
						dto.observaciones === undefined
							? existing.observaciones
							: dto.observaciones,
				},
				include: REPUESTO_INCLUDE,
			});
		}

		return this.prisma.equipoRepuesto.create({
			data: {
				equipoId,
				materialId: dto.materialId,
				cantidadSugerida:
					dto.cantidadSugerida === undefined
						? undefined
						: new Prisma.Decimal(dto.cantidadSugerida),
				observaciones: dto.observaciones,
			},
			include: REPUESTO_INCLUDE,
		});
	}

	async update(
		equipoId: string,
		repuestoId: string,
		dto: UpdateEquipoRepuestoDto,
		currentUser: AuthUser,
	) {
		await this.assertEquipo(equipoId, currentUser);
		const existing = await this.prisma.equipoRepuesto.findFirst({
			where: { id: repuestoId, equipoId, activo: true },
		});
		if (!existing) {
			throw new NotFoundException('Repuesto no encontrado');
		}

		return this.prisma.equipoRepuesto.update({
			where: { id: repuestoId },
			data: {
				...(dto.cantidadSugerida !== undefined
					? {
							cantidadSugerida:
								dto.cantidadSugerida === null
									? null
									: new Prisma.Decimal(dto.cantidadSugerida),
						}
					: {}),
				...(dto.observaciones !== undefined
					? { observaciones: dto.observaciones }
					: {}),
			},
			include: REPUESTO_INCLUDE,
		});
	}

	async remove(equipoId: string, repuestoId: string, currentUser: AuthUser) {
		await this.assertEquipo(equipoId, currentUser);
		const existing = await this.prisma.equipoRepuesto.findFirst({
			where: { id: repuestoId, equipoId, activo: true },
		});
		if (!existing) {
			throw new NotFoundException('Repuesto no encontrado');
		}

		return this.prisma.equipoRepuesto.update({
			where: { id: repuestoId },
			data: { activo: false },
		});
	}
}
