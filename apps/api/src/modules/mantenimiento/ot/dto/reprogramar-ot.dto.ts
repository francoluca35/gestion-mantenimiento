import { IsDateString, IsOptional } from 'class-validator';
import { IsAppUuid } from '../../../../common/decorators/is-app-uuid.decorator';

export class ReprogramarOtDto {
	@IsOptional()
	@IsDateString()
	fechaProgramacion?: string;

	@IsOptional()
	@IsAppUuid()
	tecnicoAsignadoId?: string;
}
