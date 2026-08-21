import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../../core/theme/app_colors.dart';
import '../../auth/application/auth_controller.dart';

Future<bool> showProcedimientoVersionesDialog({
	required BuildContext context,
	required WidgetRef ref,
	required String procedimientoId,
	String? codigo,
	String? nombre,
	bool canRestaurar = false,
}) async {
	final restored = await showDialog<bool>(
		context: context,
		barrierDismissible: false,
		builder: (ctx) => _ProcedimientoVersionesDialog(
			procedimientoId: procedimientoId,
			codigoHint: codigo,
			nombreHint: nombre,
			canRestaurar: canRestaurar,
		),
	);
	return restored == true;
}

class _ProcedimientoVersionesDialog extends ConsumerStatefulWidget {
	const _ProcedimientoVersionesDialog({
		required this.procedimientoId,
		this.codigoHint,
		this.nombreHint,
		this.canRestaurar = false,
	});

	final String procedimientoId;
	final String? codigoHint;
	final String? nombreHint;
	final bool canRestaurar;

	@override
	ConsumerState<_ProcedimientoVersionesDialog> createState() =>
			_ProcedimientoVersionesDialogState();
}

class _ProcedimientoVersionesDialogState
		extends ConsumerState<_ProcedimientoVersionesDialog> {
	bool _loading = true;
	bool _restaurando = false;
	bool _restored = false;
	String? _error;
	Map<String, dynamic>? _meta;
	List<Map<String, dynamic>> _versiones = [];
	Map<String, dynamic>? _selected;

	@override
	void initState() {
		super.initState();
		WidgetsBinding.instance.addPostFrameCallback((_) => _load());
	}

	Future<void> _load() async {
		setState(() {
			_loading = true;
			_error = null;
		});
		try {
			final data = await ref
					.read(apiClientProvider)
					.getJson('procedimientos/${widget.procedimientoId}/versiones');
			final list = (data['versiones'] as List? ?? const [])
					.cast<dynamic>()
					.map((e) => Map<String, dynamic>.from(e as Map))
					.toList();
			if (!mounted) return;
			final selectedId = _selected?['id'];
			setState(() {
				_meta = (data['procedimiento'] as Map?)?.cast<String, dynamic>();
				_versiones = list;
				Map<String, dynamic>? next;
				if (selectedId != null) {
					for (final e in list) {
						if (e['id'] == selectedId) {
							next = e;
							break;
						}
					}
				}
				_selected = next ?? (list.isNotEmpty ? list.first : null);
				_loading = false;
			});
		} catch (e) {
			if (!mounted) return;
			setState(() {
				_error = e.toString();
				_loading = false;
			});
		}
	}

	String _tituloDe(Map<String, dynamic> v) {
		final snap = (v['snapshot'] as Map?)?.cast<String, dynamic>() ?? const {};
		return (snap['nombre'] as String?)?.trim().isNotEmpty == true
				? snap['nombre'] as String
				: (_meta?['nombre'] as String? ?? widget.nombreHint ?? 'Procedimiento');
	}

	String _cuerpoDe(Map<String, dynamic> v) {
		final snap = (v['snapshot'] as Map?)?.cast<String, dynamic>() ?? const {};
		final parts = <String>[
			if ((snap['descripcion'] as String?)?.trim().isNotEmpty == true)
				snap['descripcion'] as String,
			if ((snap['observaciones'] as String?)?.trim().isNotEmpty == true)
				'Obs.: ${snap['observaciones']}',
			if (snap['periodicidadTipo'] != null && snap['periodicidadValor'] != null)
				'Periodicidad: ${snap['periodicidadTipo']} / ${snap['periodicidadValor']}',
			if (snap['tipo'] != null) 'Tipo: ${snap['tipo']}',
		];
		return parts.isEmpty ? 'Sin detalle en el snapshot' : parts.join('\n');
	}

	bool get _canRestaurarSeleccion {
		final v = _selected;
		if (!widget.canRestaurar || v == null || _restaurando) return false;
		if (v['esActual'] == true) return false;
		final id = v['id']?.toString() ?? '';
		return id.isNotEmpty;
	}

	Future<void> _confirmarRestaurar() async {
		final v = _selected;
		final versionId = v?['id']?.toString();
		if (v == null || versionId == null || versionId.isEmpty) return;
		final ok = await showDialog<bool>(
			context: context,
			builder: (ctx) => AlertDialog(
				title: const Text('Restaurar versión'),
				content: Text(
					'Se reemplazará el procedimiento actual por la versión ${v['version']}.\n'
					'El contenido de ahora queda guardado en el historial.',
				),
				actions: [
					TextButton(
						onPressed: () => Navigator.pop(ctx, false),
						child: const Text('Cancelar'),
					),
					FilledButton(
						onPressed: () => Navigator.pop(ctx, true),
						child: const Text('Restaurar'),
					),
				],
			),
		);
		if (ok != true || !mounted) return;

		setState(() => _restaurando = true);
		try {
			await ref.read(apiClientProvider).postJson(
				'procedimientos/${widget.procedimientoId}/versiones/$versionId/restaurar',
				const {},
			);
			if (!mounted) return;
			_restored = true;
			_selected = null;
			await _load();
			if (!mounted) return;
			ScaffoldMessenger.of(context).showSnackBar(
				SnackBar(
					content: Text('Restaurada la versión ${v['version']}'),
				),
			);
		} catch (e) {
			if (!mounted) return;
			setState(() => _restaurando = false);
			ScaffoldMessenger.of(context).showSnackBar(
				SnackBar(content: Text(e.toString())),
			);
			return;
		}
		if (mounted) setState(() => _restaurando = false);
	}

	@override
	Widget build(BuildContext context) {
		final scheme = Theme.of(context).colorScheme;
		final codigo = '${_meta?['codigo'] ?? widget.codigoHint ?? '—'}';
		final nombre =
				_meta?['nombre'] as String? ?? widget.nombreHint ?? 'Procedimiento';
		final df = DateFormat('dd/MM/yyyy HH:mm');
		final wide = MediaQuery.sizeOf(context).width >= 720;

		return AlertDialog(
			titlePadding: const EdgeInsets.fromLTRB(20, 16, 12, 0),
			contentPadding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
			actionsPadding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
			title: Row(
				children: [
					const Icon(Icons.history_rounded, color: Color(0xFF0F766E)),
					const SizedBox(width: 8),
					Expanded(
						child: Column(
							crossAxisAlignment: CrossAxisAlignment.start,
							children: [
								const Text('Versiones de procedimiento'),
								Text(
									'#$codigo · $nombre',
									style: Theme.of(context).textTheme.bodySmall?.copyWith(
												color: AppColors.mutedText,
											),
								),
							],
						),
					),
					IconButton(
						tooltip: 'Cerrar',
						onPressed: () => Navigator.pop(context, _restored),
						icon: const Icon(Icons.close_rounded),
					),
				],
			),
			content: SizedBox(
				width: wide ? 720 : double.maxFinite,
				height: wide ? 420 : 460,
				child: _loading
						? const Center(child: CircularProgressIndicator())
						: _error != null
								? Center(
										child: Text(_error!, style: TextStyle(color: scheme.error)),
									)
								: _versiones.isEmpty
										? const Center(
												child: Text(
													'Aún no hay versiones históricas.\n'
													'Se generan al modificar nombre, descripción, '
													'planilla u observaciones.',
													textAlign: TextAlign.center,
												),
											)
										: wide
												? Row(
														children: [
															Expanded(flex: 5, child: _buildList(df)),
															const SizedBox(width: 12),
															Expanded(flex: 4, child: _buildDetail(df)),
														],
													)
												: Column(
														children: [
															Expanded(flex: 3, child: _buildList(df)),
															const Divider(height: 16),
															Expanded(flex: 4, child: _buildDetail(df)),
														],
													),
			),
			actions: [
				if (_canRestaurarSeleccion)
					TextButton.icon(
						onPressed: _restaurando ? null : _confirmarRestaurar,
						icon: _restaurando
								? const SizedBox(
										width: 16,
										height: 16,
										child: CircularProgressIndicator(strokeWidth: 2),
									)
								: const Icon(Icons.restore_rounded, size: 18),
						label: const Text('Restaurar'),
					),
				if (_selected != null)
					TextButton.icon(
						onPressed: () => _verDetalleAmpliado(context, df),
						icon: const Icon(Icons.visibility_outlined, size: 18),
						label: const Text('Ver'),
					),
				FilledButton(
					onPressed: () => Navigator.pop(context, _restored),
					child: const Text('Salir'),
				),
			],
		);
	}

	Widget _buildList(DateFormat df) {
		return DecoratedBox(
			decoration: BoxDecoration(
				border: Border.all(
					color: Theme.of(context).dividerColor.withValues(alpha: 0.6),
				),
				borderRadius: BorderRadius.circular(12),
			),
			child: Column(
				crossAxisAlignment: CrossAxisAlignment.stretch,
				children: [
					Container(
						padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
						decoration: BoxDecoration(
							color: const Color(0xFF0F766E).withValues(alpha: 0.08),
							borderRadius: const BorderRadius.vertical(top: Radius.circular(11)),
						),
						child: const Text(
							'Versiones del procedimiento',
							style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
						),
					),
					Expanded(
						child: ListView.separated(
							itemCount: _versiones.length,
							separatorBuilder: (_, __) => const Divider(height: 1),
							itemBuilder: (context, index) {
								final v = _versiones[index];
								final selected = identical(_selected, v) ||
										_selected?['id'] == v['id'];
								final version = v['version'];
								final createdAt = DateTime.tryParse('${v['createdAt'] ?? ''}');
								final esActual = v['esActual'] == true;
								return ListTile(
									selected: selected,
									selectedTileColor:
											const Color(0xFF0F766E).withValues(alpha: 0.12),
									title: Text(
										esActual
												? 'Versión $version (actual) · #${_meta?['codigo'] ?? widget.codigoHint ?? '—'}'
												: 'Versión $version · #${_meta?['codigo'] ?? widget.codigoHint ?? '—'}',
										style: const TextStyle(
											fontWeight: FontWeight.w700,
											fontSize: 13,
										),
									),
									subtitle: Text(
										_tituloDe(v),
										maxLines: 2,
										overflow: TextOverflow.ellipsis,
									),
									trailing: createdAt == null
											? null
											: Text(
													df.format(createdAt.toLocal()),
													style: const TextStyle(fontSize: 11),
												),
									onTap: () => setState(() => _selected = v),
								);
							},
						),
					),
				],
			),
		);
	}

	Widget _buildDetail(DateFormat df) {
		final v = _selected;
		if (v == null) {
			return const Center(child: Text('Seleccioná una versión'));
		}
		final createdAt = DateTime.tryParse('${v['createdAt'] ?? ''}');
		final autor = v['creadoPor'] as String?;

		return DecoratedBox(
			decoration: BoxDecoration(
				border: Border.all(
					color: Theme.of(context).dividerColor.withValues(alpha: 0.6),
				),
				borderRadius: BorderRadius.circular(12),
				color: Theme.of(context).colorScheme.surfaceContainerHighest.withValues(
							alpha: 0.35,
						),
			),
			child: Padding(
				padding: const EdgeInsets.all(14),
				child: Column(
					crossAxisAlignment: CrossAxisAlignment.stretch,
					children: [
						Text(
							'Versión ${v['version']}',
							style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
						),
						const SizedBox(height: 4),
						Text(
							[
								if (createdAt != null) df.format(createdAt.toLocal()),
								if (autor != null && autor.isNotEmpty) 'por $autor',
							].join(' · '),
							style: const TextStyle(color: AppColors.mutedText, fontSize: 12),
						),
						const SizedBox(height: 12),
						Text(
							_tituloDe(v),
							style: const TextStyle(fontWeight: FontWeight.w700),
						),
						const SizedBox(height: 8),
						Expanded(
							child: SingleChildScrollView(
								child: Text(
									_cuerpoDe(v),
									style: const TextStyle(height: 1.35, fontSize: 13),
								),
							),
						),
					],
				),
			),
		);
	}

	void _verDetalleAmpliado(BuildContext context, DateFormat df) {
		final v = _selected;
		if (v == null) return;
		showDialog<void>(
			context: context,
			builder: (ctx) => AlertDialog(
				title: Text('Versión ${v['version']}'),
				content: SizedBox(
					width: 480,
					child: SingleChildScrollView(
						child: SelectableText(
							'${_tituloDe(v)}\n\n${_cuerpoDe(v)}',
							style: const TextStyle(height: 1.4),
						),
					),
				),
				actions: [
					TextButton(
						onPressed: () => Navigator.pop(ctx),
						child: const Text('Cerrar'),
					),
				],
			),
		);
	}
}
