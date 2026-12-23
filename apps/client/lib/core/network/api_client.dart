import 'dart:convert';

import 'package:http/http.dart' as http;

import '../config/app_config.dart';

class ApiClient {
	ApiClient({
		http.Client? client,
		this.getAccessToken,
		this.getSucursalId,
	}) : _client = client ?? http.Client();

	final http.Client _client;
	final Future<String?> Function()? getAccessToken;
	final Future<String?> Function()? getSucursalId;

	Future<Uri> _uri(String path) async {
		final normalized = path.startsWith('/') ? path.substring(1) : path;
		var full = '${AppConfig.apiBaseUrl}/$normalized';
		if (getSucursalId != null && !full.contains('sucursalId=')) {
			final sucursalId = await getSucursalId!();
			if (sucursalId != null && sucursalId.isNotEmpty) {
				final sep = full.contains('?') ? '&' : '?';
				full = '$full${sep}sucursalId=${Uri.encodeQueryComponent(sucursalId)}';
			}
		}
		return Uri.parse(full);
	}

	Future<Map<String, String>> _headers({bool auth = true}) async {
		final headers = <String, String>{
			'Content-Type': 'application/json',
			'Accept': 'application/json',
		};

		if (auth && getAccessToken != null) {
			final token = await getAccessToken!();
			if (token != null && token.isNotEmpty) {
				headers['Authorization'] = 'Bearer $token';
			}
		}

		return headers;
	}

	Future<Map<String, dynamic>> getJson(String path, {bool auth = true}) async {
		final response = await _client.get(
			await _uri(path),
			headers: await _headers(auth: auth),
		);
		return _decodeMap(response);
	}

	Future<List<dynamic>> getList(String path, {bool auth = true}) async {
		final response = await _client.get(
			await _uri(path),
			headers: await _headers(auth: auth),
		);
		_ensureSuccess(response);
		return jsonDecode(response.body) as List<dynamic>;
	}

	Future<Map<String, dynamic>> postJson(
		String path,
		Map<String, dynamic> body, {
		bool auth = true,
	}) async {
		final response = await _client.post(
			await _uri(path),
			headers: await _headers(auth: auth),
			body: jsonEncode(body),
		);
		return _decodeMap(response);
	}

	Future<void> uploadBytes(
		String uploadPath,
		List<int> bytes, {
		required String contentType,
		bool auth = true,
	}) async {
		final normalized = uploadPath.startsWith('/v1/')
				? uploadPath.substring(4)
				: uploadPath.startsWith('/')
						? uploadPath.substring(1)
						: uploadPath;
		final response = await _client.put(
			await _uri(normalized),
			headers: {
				...(await _headers(auth: auth)),
				'Content-Type': contentType,
			},
			body: bytes,
		);
		_ensureSuccess(response);
	}

	Future<Map<String, dynamic>> patchJson(
		String path,
		Map<String, dynamic> body,
	) async {
		final response = await _client.patch(
			await _uri(path),
			headers: await _headers(),
			body: jsonEncode(body),
		);
		return _decodeMap(response);
	}

	Future<Map<String, dynamic>> putJson(
		String path,
		Map<String, dynamic> body, {
		bool auth = true,
	}) async {
		final response = await _client.put(
			await _uri(path),
			headers: await _headers(auth: auth),
			body: jsonEncode(body),
		);
		return _decodeMap(response);
	}

	Future<Map<String, dynamic>> deleteJson(String path) async {
		final response = await _client.delete(
			await _uri(path),
			headers: await _headers(),
		);
		return _decodeMap(response);
	}

	Future<List<int>> getBytes(String path, {bool auth = true}) async {
		final headers = await _headers(auth: auth);
		headers['Accept'] = 'application/pdf,*/*';
		final response = await _client.get(
			await _uri(path),
			headers: headers,
		);
		_ensureSuccess(response);
		return response.bodyBytes;
	}

	Map<String, dynamic> _decodeMap(http.Response response) {
		_ensureSuccess(response);
		if (response.body.isEmpty) {
			return <String, dynamic>{};
		}
		return jsonDecode(response.body) as Map<String, dynamic>;
	}

	void _ensureSuccess(http.Response response) {
		if (response.statusCode < 200 || response.statusCode >= 300) {
			throw ApiException(
				statusCode: response.statusCode,
				message: _humanizeError(response),
			);
		}
	}

	String _humanizeError(http.Response response) {
		final code = response.statusCode;
		Map<String, dynamic>? json;
		try {
			final decoded = jsonDecode(response.body);
			if (decoded is Map<String, dynamic>) json = decoded;
		} catch (_) {}

		final nestMessage = json?['message'];
		if (nestMessage is List && nestMessage.isNotEmpty) {
			return nestMessage.join(', ');
		}
		if (nestMessage is String && nestMessage.trim().isNotEmpty) {
			return nestMessage;
		}

		final cloudflareCode = json?['error_code']?.toString();
		if (code == 502 ||
				code == 503 ||
				code == 504 ||
				cloudflareCode == 'origin_bad_gateway' ||
				json?['type']?.toString().contains('cloudflare') == true) {
			return 'El servidor API no responde (HTTP $code). '
					'En la PC del demo: Docker + tunnel tienen que estar arriba. '
					'Probá https://api.sorjuanaliberte.store/v1/health';
		}

		if (code == 401) return 'Usuario o contraseña incorrectos';
		if (code == 403) return 'No tenés permiso para esta acción';
		if (code == 404) return 'No se encontró el recurso';

		final title = json?['title']?.toString();
		if (title != null && title.isNotEmpty && title.length < 120) {
			return title;
		}

		final body = response.body.trim();
		if (body.isEmpty || body.length > 280 || body.startsWith('<')) {
			return 'Error del servidor (HTTP $code)';
		}
		return body;
	}
}

class ApiException implements Exception {
	ApiException({required this.statusCode, required this.message});

	final int statusCode;
	final String message;

	@override
	String toString() => message;
}
