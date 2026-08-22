import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_colors.dart';
import '../../auth/application/auth_controller.dart';

/// SGMWin "Incluido en": el procedimiento actual (hijo) se asocia a padres
/// de mayor periodicidad para no duplicar OT.
Future<bool> showProcedimientoIncluidoEnDialog({
	required BuildContext context,
	required WidgetRef ref,
	required String procedimientoId,
	String? codigo,
	String? nombre,
	bool canModificar = false,
}) async {
	final changed = await showDialog<bool>(
		context: context,
		barrierDismissible: false,
		builder: (ctx) => _IncluidoEnDialog(
			procedimientoId: procedimientoId,
			codigoHint: codigo,
			nombreHint: nombre,
			canModificar: canModificar,
		),
	);
	return changed == true;
}

class _IncluidoEnDialog extends ConsumerStatefulWidget {
	const _IncluidoEnDialog({
		required this.procedimientoId,
		this.codigoHint,
		this.nombreHint,
		this.canModificar = false,
	});

	final String procedimientoId;
	final String? codigoHint;
	final String? nombreHint;
	final bool canModificar;

	@override
	ConsumerState<_IncluidoEnDialog> createState() => _IncluidoEnDialogState();
}

class _IncluidoEnDialogState extends ConsumerState<_IncluidoEnDialog> {
	bool _loading = true;
	bool _saving = false;
	bool _changed = false;
	String? _error;
	Map<String, dynamic>? _meta;
	List<Map<String, dynamic>> _incluidoEn = [];
	List<Map<String, dynamic>> _candidatos = [];
	String _filtro = '';
	Map<String, dynamic>? _candidatoSel;
	Map<String, dynamic>? _incluidoSel;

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
					.getJson('procedimientos/${widget.procedimientoId}/inclusiones');
			if (!mounted) return;
			final list = (data['incluidoEn'] as List? ?? const [])
					.cast<dynamic>()
					.map((e) => Map<String, dynamic>.from(e as Map))
					.toList();
			final cands = (data['candidatos'] as List? ?? const [])
					.cast<dynamic>()
					.map((e) => Map<String, dynamic>.from(e as Map))
					.toList();
			setState(() {
				_meta = (data['procedimiento'] as Map?)?.cast<String, dynamic>();
				_incluidoEn = list;
				_candidatos = cands;
				_candidatoSel = null;
				_incluidoSel = list.isNotEmpty ? list.first : null;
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

	List<Map<String, dynamic>> get _candidatosFiltrados {
		final q = _filtro.trim().toLowerCase();
		if (q.isEmpty) return _candidatos;
		return _candidatos.where((c) {
			final codigo = '${c['codigo'] ?? ''}'.toLowerCase();
			final nombre = '${c['nombre'] ?? ''}'.toLowerCase();
			return codigo.contains(q) || nombre.contains(q);
		}).toList();
	}

	String _labelProc(Map<String, dynamic> p) {
		final codigo = p['codigo'] ?? '—';
		final nombre = (p['nombre'] as String?)?.trim() ?? '';
		final per = p['periodicidadValor'];
		final perTxt = per == null ? '' : ' · cada $per días';
		final namePart = nombre.isEmpty ? '' : ' · $nombre';
		return '#$codigo$namePart$perTxt';
	}

	Future<void> _incluir() async {
		final padreId = _candidatoSel?['id']?.toString();
		if (padreId == null || !widget.canModificar || _saving) return;
		setState(() => _saving = true);
		try {
			await ref.read(apiClientProvider).postJson(
				'procedimientos/${widget.procedimientoId}/incluir',
				{'padreId': padreId},
			);
			_changed = true;
			await _load();
		} catch (e) {
			if (!mounted) return;
			ScaffoldMessenger.of(context).showSnackBar(
				SnackBar(content: Text(e.toString())),
			);
		} finally {
			if (mounted) setState(() => _saving = false);
		}
	}

	Future<void> _excluir() async {
		final padreId = _incluidoSel?['padreId']?.toString();
		if (padreId == null || !widget.canModificar || _saving) return;
		setState(() => _saving = true);
		try {
			await ref.read(apiClientProvider).postJson(
				'procedimientos/${widget.procedimientoId}/excluir',
				{'padreId': padreId},
			);
			_changed = true;
			await _load();
		} catch (e) {
			if (!mounted) return;
			ScaffoldMessenger.of(context).showSnackBar(
				SnackBar(content: Text(e.toString())),
			);
		} finally {
			if (mounted) setState(() => _saving = false);
		}
	}

	@override
	Widget build(BuildContext context) {
		final codigo = '${_meta?['codigo'] ?? widget.codigoHint ?? '—'}';
		final nombre =
				_meta?['nombre'] as String? ?? widget.nombreHint ?? 'Procedimiento';
		final wide = MediaQuery.sizeOf(context).width >= 780;

		return AlertDialog(
			titlePadding: const EdgeInsets.fromLTRB(20, 16, 12, 0),
			contentPadding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
			actionsPadding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
			title: Row(
				children: [
					const Icon(Icons.merge_type_rounded, color: Color(0xFF0F766E)),
					const SizedBox(width: 8),
					Expanded(
						child: Column(
							crossAxisAlignment: CrossAxisAlignment.start,
							children: [
								const Text('Incluido en'),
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
						onPressed: () => Navigator.pop(context, _changed),
						icon: const Icon(Icons.close_rounded),
					),
				],
			),
			content: SizedBox(
				width: wide ? 820 : double.maxFinite,
				height: 460,
				child: _loading
						? const Center(child: CircularProgressIndicator())
						: _error != null
								? Center(
										child: Text(
											_error!,
											style: TextStyle(
												color: Theme.of(context).colorScheme.error,
											),
										),
									)
								: Column(
										crossAxisAlignment: CrossAxisAlignment.stretch,
										children: [
											Text(
												'Indicá en qué procedimientos de mayor periodicidad '
												'está incluido este trabajo, para no duplicar OT.',
												style: Theme.of(context).textTheme.bodySmall?.copyWith(
															color: AppColors.mutedText,
														),
											),
											const SizedBox(height: 12),
											Expanded(
												child: wide
														? Row(
																children: [
																	Expanded(child: _buildCandidatos()),
																	const SizedBox(width: 12),
																	_buildBotones(),
																	const SizedBox(width: 12),
																	Expanded(child: _buildIncluidos()),
																],
															)
														: Column(
																children: [
																	Expanded(child: _buildCandidatos()),
																	_buildBotones(horizontal: true),
																	Expanded(child: _buildIncluidos()),
																],
															),
											),
										],
									),
			),
			actions: [
				FilledButton(
					onPressed: () => Navigator.pop(context, _changed),
					child: const Text('Confirmar'),
				),
			],
		);
	}

	Widget _buildBotones({bool horizontal = false}) {
		final kids = <Widget>[
			FilledButton.tonalIcon(
				onPressed:
						widget.canModificar && _candidatoSel != null && !_saving
								? _incluir
								: null,
				icon: const Icon(Icons.arrow_forward_rounded, size: 18),
				label: const Text('Incluir'),
			),
			FilledButton.tonalIcon(
				onPressed:
						widget.canModificar && _incluidoSel != null && !_saving
								? _excluir
								: null,
				icon: const Icon(Icons.arrow_back_rounded, size: 18),
				label: const Text('Excluir'),
			),
		];
		if (horizontal) {
			return Padding(
				padding: const EdgeInsets.symmetric(vertical: 8),
				child: Row(
					mainAxisAlignment: MainAxisAlignment.center,
					children: [
						kids[0],
						const SizedBox(width: 8),
						kids[1],
					],
				),
			);
		}
		return Column(
			mainAxisAlignment: MainAxisAlignment.center,
			children: [
				kids[0],
				const SizedBox(height: 8),
				kids[1],
				if (_saving) ...[
					const SizedBox(height: 12),
					const SizedBox(
						width: 22,
						height: 22,
						child: CircularProgressIndicator(strokeWidth: 2),
					),
				],
			],
		);
	}

	Widget _panel({
		required String title,
		required Widget child,
		Widget? headerTrailing,
	}) {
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
							borderRadius:
									const BorderRadius.vertical(top: Radius.circular(11)),
						),
						child: Row(
							children: [
								Expanded(
									child: Text(
										title,
										style: const TextStyle(
											fontWeight: FontWeight.w700,
											fontSize: 13,
										),
									),
								),
								if (headerTrailing != null) headerTrailing,
							],
						),
					),
					Expanded(child: child),
				],
			),
		);
	}

	Widget _buildCandidatos() {
		final list = _candidatosFiltrados;
		return _panel(
			title: 'Procedimientos disponibles',
			headerTrailing: SizedBox(
				width: 160,
				height: 32,
				child: TextField(
					decoration: const InputDecoration(
						isDense: true,
						hintText: 'Buscar…',
						prefixIcon: Icon(Icons.search, size: 16),
						border: OutlineInputBorder(),
						contentPadding: EdgeInsets.symmetric(horizontal: 8),
					),
					style: const TextStyle(fontSize: 12),
					onChanged: (v) => setState(() => _filtro = v),
				),
			),
			child: list.isEmpty
					? const Center(
							child: Text(
								'Sin candidatos.\nTodos los preventivos ya están incluidos\n'
								'o no hay otros en la sucursal.',
								textAlign: TextAlign.center,
								style: TextStyle(fontSize: 12),
							),
						)
					: ListView.separated(
							itemCount: list.length,
							separatorBuilder: (_, __) => const Divider(height: 1),
							itemBuilder: (context, index) {
								final c = list[index];
								final selected = _candidatoSel?['id'] == c['id'];
								return ListTile(
									dense: true,
									selected: selected,
									selectedTileColor:
											const Color(0xFF0F766E).withValues(alpha: 0.12),
									title: Text(
										_labelProc(c),
										style: const TextStyle(fontSize: 13),
									),
									onTap: () => setState(() => _candidatoSel = c),
								);
							},
						),
		);
	}

	Widget _buildIncluidos() {
		return _panel(
			title: 'Incluido en estos procedimientos',
			child: _incluidoEn.isEmpty
					? const Center(
							child: Text(
								'Todavía no está incluido en ninguno.\n'
								'Seleccioná a la izquierda e Incluir.',
								textAlign: TextAlign.center,
								style: TextStyle(fontSize: 12),
							),
						)
					: ListView.separated(
							itemCount: _incluidoEn.length,
							separatorBuilder: (_, __) => const Divider(height: 1),
							itemBuilder: (context, index) {
								final row = _incluidoEn[index];
								final padre =
										(row['padre'] as Map?)?.cast<String, dynamic>() ?? row;
								final selected = _incluidoSel?['id'] == row['id'];
								return ListTile(
									dense: true,
									selected: selected,
									selectedTileColor:
											const Color(0xFF0F766E).withValues(alpha: 0.12),
									title: Text(
										_labelProc(padre),
										style: const TextStyle(fontSize: 13),
									),
									onTap: () => setState(() => _incluidoSel = row),
								);
							},
						),
		);
	}
}
