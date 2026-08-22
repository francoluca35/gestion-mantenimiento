import { IsAppUuid } from '../../../../common/decorators/is-app-uuid.decorator';

export class IncluirProcedimientoDto {
	@IsAppUuid()
	padreId!: string;
}

export class ExcluirProcedimientoDto {
	@IsAppUuid()
	padreId!: string;
}
