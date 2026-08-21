import 'dart:io';

import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

/// Guarda el PDF y lo abre en el visor del sistema.
/// Si no hay app para abrirlo, ofrece compartir/guardar (descarga).
Future<void> openPdfBytes(List<int> bytes, String filename) async {
	final safeName = filename.replaceAll(RegExp(r'[^\w.\-]+'), '_');
	if (safeName.isEmpty) {
		throw Exception('Nombre de archivo PDF inválido');
	}

	final dir = await getApplicationDocumentsDirectory();
	final pdfDir = Directory('${dir.path}/pdfs');
	if (!await pdfDir.exists()) {
		await pdfDir.create(recursive: true);
	}

	final file = File('${pdfDir.path}/$safeName');
	await file.writeAsBytes(bytes, flush: true);

	final opened = await OpenFilex.open(file.path, type: 'application/pdf');
	if (opened.type == ResultType.done) return;

	await SharePlus.instance.share(
		ShareParams(
			files: [XFile(file.path, mimeType: 'application/pdf', name: safeName)],
			subject: safeName,
			text: 'PDF $safeName',
		),
	);
}
