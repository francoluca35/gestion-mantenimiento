import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../features/auth/application/auth_controller.dart';

const sucursalActivaIdKey = 'sucursal_activa_id';
const sucursalActivaNombreKey = 'sucursal_activa_nombre';

class SucursalActiva {
	const SucursalActiva({required this.id, required this.nombre});

	final String id;
	final String nombre;
}

class SucursalActivaController extends StateNotifier<SucursalActiva?> {
	SucursalActivaController(this._prefs) : super(_read(_prefs));

	final SharedPreferences _prefs;

	static SucursalActiva? _read(SharedPreferences prefs) {
		final id = prefs.getString(sucursalActivaIdKey);
		if (id == null || id.isEmpty) return null;
		final nombre = prefs.getString(sucursalActivaNombreKey) ?? '';
		return SucursalActiva(id: id, nombre: nombre);
	}

	Future<void> set({required String id, required String nombre}) async {
		await _prefs.setString(sucursalActivaIdKey, id);
		await _prefs.setString(sucursalActivaNombreKey, nombre);
		state = SucursalActiva(id: id, nombre: nombre);
	}

	Future<void> clear() async {
		await _prefs.remove(sucursalActivaIdKey);
		await _prefs.remove(sucursalActivaNombreKey);
		state = null;
	}
}

final sucursalActivaProvider =
		StateNotifierProvider<SucursalActivaController, SucursalActiva?>((ref) {
	return SucursalActivaController(ref.watch(sharedPreferencesProvider));
});
