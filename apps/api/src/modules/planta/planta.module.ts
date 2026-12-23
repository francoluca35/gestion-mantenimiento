import { Module } from '@nestjs/common';
import { MantenimientoModule } from '../mantenimiento/mantenimiento.module';
import { ComponentesController } from './componentes/componentes.controller';
import { ComponentesService } from './componentes/componentes.service';
import { EquipoDocumentosController } from './documentos/equipo-documentos.controller';
import { EquipoDocumentosService } from './documentos/equipo-documentos.service';
import { EquiposController } from './equipos/equipos.controller';
import { EquiposService } from './equipos/equipos.service';
import { LecturasController } from './lecturas/lecturas.controller';
import { LecturasService } from './lecturas/lecturas.service';
import { EquipoRepuestosController } from './repuestos/equipo-repuestos.controller';
import { EquipoRepuestosService } from './repuestos/equipo-repuestos.service';
import { TiposEquipoController } from './tipos-equipo/tipos-equipo.controller';
import { TiposEquipoService } from './tipos-equipo/tipos-equipo.service';
import { UbicacionesController } from './ubicaciones/ubicaciones.controller';
import { UbicacionesService } from './ubicaciones/ubicaciones.service';

@Module({
	imports: [MantenimientoModule],
	controllers: [
		UbicacionesController,
		TiposEquipoController,
		EquiposController,
		LecturasController,
		EquipoDocumentosController,
		ComponentesController,
		EquipoRepuestosController,
	],
	providers: [
		UbicacionesService,
		TiposEquipoService,
		EquiposService,
		LecturasService,
		EquipoDocumentosService,
		ComponentesService,
		EquipoRepuestosService,
	],
	exports: [UbicacionesService, EquiposService, TiposEquipoService],
})
export class PlantaModule {}
