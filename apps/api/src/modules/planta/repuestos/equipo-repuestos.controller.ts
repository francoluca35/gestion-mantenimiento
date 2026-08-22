import {
	Body,
	Controller,
	Delete,
	Get,
	Param,
	ParseUUIDPipe,
	Patch,
	Post,
	Query,
} from '@nestjs/common';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequiereDerecho } from '../../../common/decorators/requiere-derecho.decorator';
import type { AuthUser } from '../../seguridad/auth/auth.types';
import { CreateEquipoRepuestoDto } from './dto/create-equipo-repuesto.dto';
import { UpdateEquipoRepuestoDto } from './dto/update-equipo-repuesto.dto';
import { EquipoRepuestosService } from './equipo-repuestos.service';

@Controller('equipos/:equipoId/repuestos')
export class EquipoRepuestosController {
	constructor(private readonly repuestosService: EquipoRepuestosService) {}

	@Get()
	@RequiereDerecho('archivos.equipos.listar')
	findAll(
		@Param('equipoId', ParseUUIDPipe) equipoId: string,
		@CurrentUser() user: AuthUser,
	) {
		return this.repuestosService.findAll(equipoId, user);
	}

	@Get('buscar-materiales')
	@RequiereDerecho('archivos.equipos.modificar')
	buscarMateriales(
		@Param('equipoId', ParseUUIDPipe) equipoId: string,
		@CurrentUser() user: AuthUser,
		@Query('q') q?: string,
	) {
		return this.repuestosService.buscarMateriales(equipoId, user, q);
	}

	@Post()
	@RequiereDerecho('archivos.equipos.modificar')
	create(
		@Param('equipoId', ParseUUIDPipe) equipoId: string,
		@Body() dto: CreateEquipoRepuestoDto,
		@CurrentUser() user: AuthUser,
	) {
		return this.repuestosService.create(equipoId, dto, user);
	}

	@Patch(':id')
	@RequiereDerecho('archivos.equipos.modificar')
	update(
		@Param('equipoId', ParseUUIDPipe) equipoId: string,
		@Param('id', ParseUUIDPipe) id: string,
		@Body() dto: UpdateEquipoRepuestoDto,
		@CurrentUser() user: AuthUser,
	) {
		return this.repuestosService.update(equipoId, id, dto, user);
	}

	@Delete(':id')
	@RequiereDerecho('archivos.equipos.modificar')
	remove(
		@Param('equipoId', ParseUUIDPipe) equipoId: string,
		@Param('id', ParseUUIDPipe) id: string,
		@CurrentUser() user: AuthUser,
	) {
		return this.repuestosService.remove(equipoId, id, user);
	}
}
