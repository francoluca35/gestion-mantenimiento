import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { IsAppUuid } from '../../../../common/decorators/is-app-uuid.decorator';

export class CreateEquipoRepuestoDto {
	@IsAppUuid()
	materialId!: string;

	@IsOptional()
	@Type(() => Number)
	@IsNumber()
	@Min(0)
	cantidadSugerida?: number;

	@IsOptional()
	@IsString()
	observaciones?: string;
}
