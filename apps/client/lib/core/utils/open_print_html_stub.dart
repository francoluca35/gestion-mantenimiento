import 'dart:io';

import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

Future<void> openHtmlForPrint(String htmlContent, {String? suggestedName}) async {
	final dir = await getTemporaryDirectory();
	final safeName = (suggestedName ?? 'ot_impresion.html')
			.replaceAll(RegExp(r'[^\w.\-]+'), '_');
	final file = File(
		'${dir.path}/${DateTime.now().millisecondsSinceEpoch}_$safeName',
	);
	await file.writeAsString(htmlContent, flush: true);

	final opened = await OpenFilex.open(file.path, type: 'text/html');
	if (opened.type == ResultType.done) return;

	await SharePlus.instance.share(
		ShareParams(
			files: [
				XFile(file.path, mimeType: 'text/html', name: 'ot_impresion.html'),
			],
			subject: 'OT (impresión)',
		),
	);
}
