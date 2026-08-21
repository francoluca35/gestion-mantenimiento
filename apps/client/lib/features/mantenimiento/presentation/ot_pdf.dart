import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/utils/open_pdf_bytes.dart';
import '../../../core/utils/open_print_html.dart';
import '../../auth/application/auth_controller.dart';

Future<void> abrirPdfOt(WidgetRef ref, String otId) async {
	final api = ref.read(apiClientProvider);
	Object? pdfError;
	try {
		final bytes = await api.getBytes('ot/$otId/pdf/file');
		await openPdfBytes(bytes, 'OT-$otId.pdf');
		return;
	} catch (e) {
		pdfError = e;
	}

	try {
		final data = await api.getJson('ot/$otId/pdf');
		final html = data['html'] as String?;
		final numero = data['numero']?.toString() ?? otId;
		if (html == null || html.isEmpty) {
			throw Exception('No se pudo generar el PDF de la OT');
		}
		await openHtmlForPrint(html, suggestedName: 'OT-$numero.html');
	} catch (_) {
		throw Exception('No se pudo descargar el PDF: $pdfError');
	}
}

Future<void> abrirPdfOtList(WidgetRef ref, List<String> otIds) async {
	for (final id in otIds) {
		await abrirPdfOt(ref, id);
	}
}
