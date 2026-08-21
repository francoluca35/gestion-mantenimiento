import 'dart:html' as html;

Future<void> openHtmlForPrint(String htmlContent, {String? suggestedName}) async {
	final blob = html.Blob([htmlContent], 'text/html');
	final url = html.Url.createObjectUrlFromBlob(blob);
	html.window.open(url, '_blank');
}
