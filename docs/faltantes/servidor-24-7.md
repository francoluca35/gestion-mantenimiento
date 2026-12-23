# Servidor central 24/7 — mudanza y operación

**Fecha:** 2026-12-23  
**Objetivo:** una PC que nunca se apague es el origin de la API. El celular sigue usando `https://api.sorjuanaliberte.store/v1`. No hace falta republicar la app.

**Relacionado:** [`recomendaciones.md`](recomendaciones.md) (punto 2) · [`../10-infraestructura.md`](../10-infraestructura.md) · [`sprint-5-infra-demo.md`](sprint-5-infra-demo.md)

---

## Qué es el “servidor” hoy

| Pieza | Rol |
|-------|-----|
| Docker Compose (`docker-compose.demo.yml`) | Postgres, API Nest, web, backups |
| Contenedor `sika-demo-api` | Origin HTTP en el puerto 3000 |
| Servicio Windows **Cloudflared** (Automatic) | Tunnel hacia `api.sorjuanaliberte.store` |
| Autostart de usuario | Al iniciar sesión espera ~2 min y corre `scripts/start-sika.ps1 -Headless` |
| Docker Desktop | `AutoStart: true` (arranca al loguearte) |

Instalar / quitar autostart:

```powershell
powershell -File scripts/install-autostart.ps1
powershell -File scripts/install-autostart.ps1 -Uninstall
```

Log: `backups/autostart.log`

El teléfono **nunca** habla con la IP de la PC. Habla con Cloudflare. Si el origin (esta PC / Docker) está caído → **502**.

Chequeo: `https://api.sorjuanaliberte.store/v1/health` → `"status":"ok"`.

---

## Requisitos de la PC destino

- Torre o mini PC, no notebook (se duermen, cierran tapa, se quedan sin batería).
- Disco con espacio para Postgres + `./backups` + imágenes Docker.
- Internet estable. El tunnel **no** necesita abrir puertos 80/443 en el router.
- Windows está bien (es lo que corre ahora). Linux también sirve más adelante (mismo Compose).

**Energía / BIOS**

- Desactivar suspensión e hibernación.
- Plan de energía: alto rendimiento; “nunca suspender”.
- BIOS: **Restore on AC power loss** (si se corta la luz, enciende sola).
- UPS recomendable.

**Red**

- Reserva DHCP o IP fija en LAN (por si alguien entra por IP local).
- El dominio público no depende de esa IP.

**Arranque**

- Docker Desktop: *Start when you log in*.
- Autostart Sika: `powershell -File scripts/install-autostart.ps1`
- Cloudflared: servicio **Automatic**.
- La sesión de Windows tiene que existir (login automático o sesión que no se cierre). Docker Desktop no levanta bien sin haber iniciado sesión, según cómo esté configurado.

Hasta que la máquina nueva esté en producción, **no apagar** el origin actual.

---

## Qué copiar (no reconstruir la DB de cero)

En la PC vieja:

1. Repo (o al menos `docker-compose.demo.yml`, `apps/api/Dockerfile`, `scripts/`).
2. **`.env.demo`** (secretos JWT, password Postgres, Firebase). Sin esto no arranca igual.
3. Volúmenes Docker de Postgres (`sika-demo-postgres` / `demo_postgres_data`) **o** un dump:
   - `scripts/backup-postgres.ps1` / carpeta `./backups`
4. Storage de la API si usás archivos locales (`demo_api_storage` / `/app/storage`).
5. Config de Cloudflared del **host** (el token en `.env.demo` puede estar vacío: el tunnel real es el servicio Windows).

En la PC nueva:

1. Instalar Docker Desktop + Cloudflared (mismo tunnel / mismo hostname).
2. Pegar `.env.demo` y restaurar backup o volúmenes.
3. `powershell -File scripts/demo-up.ps1` o `scripts/start-sika.ps1`
4. Confirmar:
   - `http://127.0.0.1:3000/v1/health`
   - `https://api.sorjuanaliberte.store/v1/health`
5. `powershell -File scripts/install-autostart.ps1`
6. Recién **después** apagar o desconectar el origin viejo (si los dos corren el mismo tunnel, se pisan).

Login de la app: **no** usar `localhost` ni `127.0.0.1` en el celular. URL:

`https://api.sorjuanaliberte.store/v1`

Si el celular quedó con localhost: Ajustes → Apps → GestionMantenimiento → Borrar datos.

---

## Operación día a día

| Si pasa esto | Qué revisar |
|--------------|-------------|
| Celular 502 | Docker + `sika-demo-api` + Cloudflared; `health` público |
| API local OK, público 502 | Servicio Cloudflared; internet |
| Tras reinicio, tarda | Normal: Docker ~1–2 min + delay del autostart |
| Exit 137 en `sika-demo-api` | OOM; memoria del contenedor (hoy 768 MB) |

---

## Linux más adelante (opcional)

Mismo `docker-compose.demo.yml`. Cloudflared como servicio systemd en vez de Windows. Migrar volúmenes o restore del dump. El hostname de Cloudflare no cambia; la app móvil no se toca.

---

## Criterio de “mudanza lista”

- [ ] PC nueva 24/7, sin suspensión, restore-on-power
- [ ] `health` público OK con el origin **nuevo**
- [ ] Autostart + Docker AutoStart + Cloudflared Automatic
- [ ] Backup restaurado (usuarios/OT/stock no se perdieron)
- [ ] Origin viejo apagado
- [ ] Login en Android con la URL pública, sin localhost
