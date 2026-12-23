# Recomendaciones — qué hacer ahora

**Fecha:** 2026-12-22  
**Contexto:** demo usable en planta (M1–M4 + push). Play Console exige target API 36. La API pública se cayó 2 meses (502 Cloudflare).

Los docs viejos (`00-estado-proyecto.md`, `avance-hasta-ahora.md`) están desactualizados (siguen diciendo Compras 0% / Indicadores 5%).

---

## Orden recomendado (no cambiar el orden)

| # | Qué | Por qué | Estado |
|---|-----|---------|--------|
| **1** | Publicar AAB Android **target API 36** en Play (producción) | Sin esto **no se pueden subir más actualizaciones**. Play bloquea apps en API 35 desde 31 ago 2026. | Código listo (`compileSdk`/`targetSdk` 36, versión **0.2.1+6**). Falta generar AAB y publicar. |
| **2** | Dejar el origin 24/7 (Docker + tunnel) | El celular en 4G pega a `api.sorjuanaliberte.store`. Si `sika-demo-api` está caída → 502 y “no entra”. | API reiniciada hoy; hay que **evitar que se apague** (autostart Windows + `demo-up.ps1`). |
| **3** | Una sola mejora de producto | Cerrar demo comercial, no paridad total del manual. | Elegir **Compras** (visita operativa) **o** Indicadores (reunión gerencia). |

No abrir M1–M4 “al 100%”, offline, ni Report Pro hasta cerrar 1 y 2.

---

## 1 — Play Store (hacer ya)

**Problema:** la versión en producción apunta a Android 15 (API 35). Play: *“No podrás lanzar actualizaciones”*.

**En el repo:**
- `apps/client/android/app/build.gradle.kts` → `compileSdk = 36`, `targetSdk = 36`
- `apps/client/pubspec.yaml` → `version: 0.2.1+6` (`versionCode` 6)

**AAB listo (2026-12-22):**  
`dist/app-release-0.2.1+6.aab` (~45 MB), `versionCode` 6, `versionName` 0.2.1, target **API 36**, con `libflutter.so.sym` (Play acepta el strip).

`flutter build appbundle` puede terminar en error falso en esta PC: `apkanalyzer.bat` se rompe por el espacio en `Franco Luca Parera`. El `.aab` igual se genera y es válido.

**Pasos en Play Console:**
1. Abrir la app → **Producción** (o **Prueba interna** un día y después promover)
2. **Crear versión** → subir `D:\Clientes-2026\sika\gestion-mantenimiento\dist\app-release-0.2.1+6.aab`
3. Revisar que figure **SDK de destino 36**
4. Publicar
5. Esperar el mail de Play: aviso de API 35 cerrado

**No alcanza** con el cambio en Git: hay que **publicar** esa versión.

---

## 2 — Que no vuelva el 502

**Qué pasó:** `sika-demo-api` estaba `Exited (137)` ~2 meses. Cloudflare vivo, origin muerto.

**Qué tiene que quedar arriba:**
- `sika-demo-postgres` + `sika-demo-api` (puerto 3000)
- Tunnel: servicio Windows **Cloudflared** (el token en `.env.demo` está vacío; el tunnel real es el del host)
- Chequeo: `https://api.sorjuanaliberte.store/v1/health` → `"status":"ok"`

**Hecho (2026-12-23):** autostart al iniciar sesión.
- Docker Desktop `AutoStart: true`
- Acceso directo en Inicio + `HKCU\...\Run` → `scripts/demo-autostart.cmd` (espera 2 min y corre `start-sika.ps1 -Headless`)
- Servicio Windows **Cloudflared** = Automatic / Running
- Log: `backups/autostart.log`
- Quitar: `powershell -File scripts/install-autostart.ps1 -Uninstall`

La PC **tiene que quedar encendida e iniciada sesión**. Si está apagada o sin login, el celular ve 502.

Mudanza a una PC dedicada (nunca se apaga): [`servidor-24-7.md`](servidor-24-7.md).

---

## 3 — Producto (después de 1 y 2)

Elegir **una** pista:

### A) Compras (recomendado si la demo es de planta / pañol)
Hoy: proveedores, OC, tope `montoMaximoOc`, recibir → stock. UI chica.

Para sentirse “módulo”:
- OC multi-línea
- PDF de OC
- Pañol destino claro al recibir

### B) Indicadores (si el interlocutor es gerencia)
Hoy: conteos + TMPR / TMEF / ICO / Pareto (proxies).

Para sentirse “gerencial”:
- Gráficos (no solo números)
- Período seleccionable
- Export simple

Pañol, OT, planta y push **ya alcanzan** para una visita a planta.

---

## Foto de cobertura (dic 2026)

### Casi 100% (~90–95%) — usar en demo
- **M1 Seguridad** — login, usuarios, perfiles, derechos, RLS, sucursal al login, recuperar clave
- **M2 Planta** — árbol, ficha, lecturas, docs, **repuestos por equipo**
- **M3 Mantenimiento** — ciclo OT, necesarias, PDF, versiones, incluido en, Gantt + reprogramar
- **M4 Pañol** — stock, pedidos, movimientos, alertas
- **M7 Push** — FCM + deep-link Mis OT
- **Infra demo** — Docker + Cloudflare (frágil si se apaga la PC)

### ~50%
- **M5 Compras** — flujo básico; falta multi-línea / PDF OC
- **M6 Indicadores** — dashboard + proxies; falta look gerencial
- **Paridad SGMWin (manual)** — ~60%
- **Play API 36** — código sí, **producción Play no**

### ~25%
- Gantt tipo barras arrastrables (hoy heatmap + cambiar fecha)
- Costos / HH reales
- Solicitudes al nivel de listado SGwing
- Compras “oficina de compras”

### Falta casi todo — no priorizar ahora
- Offline + sync del técnico
- Report Pro, planos, anexos SGMWin
- Árbol de derechos 1:1 del legado
- CI Playwright E2E en cada PR
- Homelab 24/7 aparte de esta PC

---

## Qué no haría ahora

- Seguir puliendo M1–M4 “para el 100%”
- Offline
- Paridad capítulo a capítulo del manual viejo
- Más features en Android **antes** de publicar el AAB (no llegarían a Play)

---

## Criterio de “listo” del punto 1

- [ ] AAB `0.2.1+6` generado y firmado
- [ ] Subido a Play (interna y/o producción)
- [ ] Ficha de la versión: target API **36**
- [ ] Play confirma que el aviso de API 35 quedó cerrado

Cuando eso esté, el siguiente archivo a ejecutar es el **punto 2** (autostart del stack), no más código de módulos.
