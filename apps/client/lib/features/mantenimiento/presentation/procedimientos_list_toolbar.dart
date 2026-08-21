import 'package:flutter/material.dart';

import '../../../core/theme/app_colors.dart';

/// Toolbar estilo SGwing: acciones se habilitan al seleccionar un procedimiento.
/// En preventivo también: Incluido en + Asociar.
class ProcedimientosListToolbar extends StatelessWidget {
	const ProcedimientosListToolbar({
		super.key,
		required this.hasSelection,
		required this.isPreventivo,
		required this.onAgregar,
		required this.onModificar,
		required this.onBorrar,
		required this.onListar,
		required this.onVersiones,
		required this.onAsociar,
		required this.onIncluidoEn,
		this.canAgregar = false,
		this.canModificar = false,
		this.canBorrar = false,
		this.canListar = false,
		this.canAsociar = false,
		this.enabled = true,
	});

	final bool hasSelection;
	final bool isPreventivo;
	final bool enabled;
	final bool canAgregar;
	final bool canModificar;
	final bool canBorrar;
	final bool canListar;
	final bool canAsociar;
	final VoidCallback onAgregar;
	final VoidCallback onModificar;
	final VoidCallback onBorrar;
	final VoidCallback onListar;
	final VoidCallback onVersiones;
	final VoidCallback onAsociar;
	final VoidCallback onIncluidoEn;

	@override
	Widget build(BuildContext context) {
		const accent = Color(0xFF0F766E);
		final scheme = Theme.of(context).colorScheme;

		return Padding(
			padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
			child: Column(
				crossAxisAlignment: CrossAxisAlignment.stretch,
				children: [
					Text(
						hasSelection
								? (isPreventivo
										? 'Seleccionado · preventivo (Asociar / Incluido en disponibles)'
										: 'Seleccionado · acciones disponibles')
								: 'Seleccioná un procedimiento para habilitar las acciones',
						style: TextStyle(
							fontSize: 12,
							fontWeight: FontWeight.w600,
							color: hasSelection ? accent : AppColors.mutedText,
						),
					),
					const SizedBox(height: 6),
					SingleChildScrollView(
						scrollDirection: Axis.horizontal,
						child: Row(
							children: [
								_ActionChip(
									label: 'Agregar',
									icon: Icons.add_rounded,
									onPressed: enabled && canAgregar ? onAgregar : null,
								),
								_ActionChip(
									label: 'Modificar',
									icon: Icons.edit_rounded,
									onPressed:
											enabled && hasSelection && canModificar ? onModificar : null,
								),
								_ActionChip(
									label: 'Borrar',
									icon: Icons.delete_outline_rounded,
									onPressed:
											enabled && hasSelection && canBorrar ? onBorrar : null,
									destructive: true,
								),
								_ActionChip(
									label: 'Listar',
									icon: Icons.download_rounded,
									onPressed: enabled && canListar ? onListar : null,
								),
								_ActionChip(
									label: 'Incluido en',
									icon: Icons.account_tree_outlined,
									onPressed: enabled &&
													hasSelection &&
													isPreventivo &&
													canModificar
											? onIncluidoEn
											: null,
								),
								_ActionChip(
									label: 'Asociar',
									icon: Icons.link_rounded,
									onPressed: enabled &&
													hasSelection &&
													isPreventivo &&
													canAsociar
											? onAsociar
											: null,
								),
								_ActionChip(
									label: 'Versiones',
									icon: Icons.history_rounded,
									onPressed:
											enabled && hasSelection && canListar ? onVersiones : null,
									accent: true,
								),
							],
						),
					),
					if (!hasSelection)
						Padding(
							padding: const EdgeInsets.only(top: 4),
							child: Text(
								'Tip: buscá con la lupa (vacío = todos) y tocá una fila.',
								style: TextStyle(
									fontSize: 11,
									color: scheme.onSurface.withValues(alpha: 0.45),
								),
							),
						),
				],
			),
		);
	}
}

class _ActionChip extends StatelessWidget {
	const _ActionChip({
		required this.label,
		required this.icon,
		required this.onPressed,
		this.destructive = false,
		this.accent = false,
	});

	final String label;
	final IconData icon;
	final VoidCallback? onPressed;
	final bool destructive;
	final bool accent;

	@override
	Widget build(BuildContext context) {
		final enabled = onPressed != null;
		final color = !enabled
				? AppColors.mutedText.withValues(alpha: 0.45)
				: destructive
						? Theme.of(context).colorScheme.error
						: accent
								? const Color(0xFF0F766E)
								: null;

		return Padding(
			padding: const EdgeInsets.only(right: 4),
			child: TextButton.icon(
				onPressed: onPressed,
				icon: Icon(icon, size: 18, color: color),
				label: Text(
					label,
					style: TextStyle(
						color: color,
						fontWeight: accent && enabled ? FontWeight.w700 : FontWeight.w600,
					),
				),
			),
		);
	}
}
