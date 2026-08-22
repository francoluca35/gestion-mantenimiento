import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class UpdateEquipoRepuestoDto {
	@IsOptional()
	@Type(() => Number)
	@IsNumber()
	@Min(0)
	cantidadSugerida?: number | null;

	@IsOptional()
	@IsString()
	observaciones?: string | null;
}
