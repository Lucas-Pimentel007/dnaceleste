# DNA Celeste — Certificado de Cruzazulino de Corazón

Sistema completo full-stack (React + Vite + Express + TypeScript) estructurado como **funil de quiz** (pantalla inicial mínima → 3 preguntas → resultado → elección de modelo → loading → penalti → oferta), checkout externo en USD (Cakto, donde se configuran los order bumps), recepción segura de webhook V2, generación automática de PDFs sin marca de agua, entrega por correo con Brevo, cola de entrega por WhatsApp y registro de participantes del sorteo en base de datos.

> **Aviso legal:** Producto conmemorativo independiente, sin valor oficial.

## Cómo ejecutar localmente

```bash
npm install
npm run dev
```

El servidor Express levantará la aplicación y las rutas `/api/*` en `http://localhost:3000`.

Para compilar y correr en producción:

```bash
npm run build
NODE_ENV=production npm start
```

## Despliegue en Vercel (con rutas `/api/*`)

Este proyecto incluye `api/index.ts` y `vercel.json` para que Vercel ejecute todas las rutas del servidor (`/api/webhook/cakto`, `/api/sessions`, `/api/deliveries/*`, etc.) como Serverless Functions con `bodyParser: false` (preservando el cuerpo exacto para la verificación HMAC-SHA256).

En **Vercel → Settings → Environment Variables**, configura:
- `CAKTO_WEBHOOK_SECRET` (obligatoria — en producción la ruta rechaza con `401` si falta o la firma es inválida)
- `BREVO_API_KEY` (obligatoria para enviar correos)
- `EMAIL_FROM` (obligatoria — remitente verificado en Brevo)
- `EMAIL_FROM_NAME` (nombre del remitente en Brevo, ej. `DNA Celeste`)
- `DATABASE_URL` (recomendada para persistencia PostgreSQL en producción)
- Opcionales: `APP_URL`, `CHECKOUT_URL`, `WHATSAPP_API_URL`, `WHATSAPP_API_TOKEN`, `ADMIN_TOKEN`.

## Variables de ambiente

Copia `.env.example` a `.env` y configura:

| Variable | Descripción |
| --- | --- |
| `CHECKOUT_URL` | URL real del checkout en Cakto (`https://pay.cakto.com.br/392vquc_1499806`). |
| `CAKTO_WEBHOOK_SECRET` | Secreto HMAC-SHA256 configurado en el webhook de Cakto. |
| `BREVO_API_KEY` | API key de Brevo para enviar correos con los PDFs y wallpapers adjuntos. |
| `EMAIL_FROM` | Correo remitente verificado en Brevo. |
| `EMAIL_FROM_NAME` | Nombre visible del remitente en Brevo (por defecto `DNA Celeste`). |
| `DATABASE_URL` | Cadena PostgreSQL para guardar sesiones, pedidos procesados, participantes del sorteio y fila de WhatsApp (si no se define en local, usa `data/store.json`). |
| `WHATSAPP_API_URL` | Endpoint opcional para el bump **Entrega por WhatsApp**. |
| `WHATSAPP_API_TOKEN` | Token Bearer opcional de la API de WhatsApp. Si falta cualquiera de las dos variables, el correo sale normalmente y el pedido se guarda en la fila de entregas WhatsApp pendientes para envío manual. |
| `APP_URL` | URL pública del despliegue para los enlaces de descarga. |
| `ADMIN_TOKEN` | Token Bearer opcional para proteger `/api/admin/*` en producción. |

## Configuración del webhook en Cakto

1. En tu panel de Cakto registra la URL:
   ```
   https://tu-dominio.com/api/webhook/cakto
   ```
2. Selecciona el evento **`purchase_approved`**.
3. Activa la firma HMAC-SHA256 y guarda el secreto en `CAKTO_WEBHOOK_SECRET`.
4. La ruta valida `X-Cakto-Timestamp` (ventana de 5 minutos) y `X-Cakto-Signature` (formato `v1=<hmac-sha256 hex>`) usando `HMAC-SHA256(timestamp + "." + rawBody)` con `timingSafeEqual`; si la firma falla, valida también el campo `secret` del JSON contra `CAKTO_WEBHOOK_SECRET`.
5. Soporta **Webhook V2 agrupado** (`data` como arreglo con `offer_type`: `main` / `orderbump`) y objeto simple.
6. **Idempotencia:** el `id` del pedido principal impide entregas duplicadas si Cakto reenvía el evento.
7. **Búsqueda de sesión:** primero por `callback` (`?callback=<sessionId>`), luego por `customer.email`, y si no existe genera entrega automática con **Modelo 01 Bicampeón 2026** y registra alerta en el log.

### Mapa exacto de `product.id`

- Producto principal (US$ 10,00): `eba7d173-9525-493f-be31-fac966ac91b3`
- Bump 1 — Entrega por WhatsApp (US$ 2,90): `fa17edc0-6326-421a-b5f4-d487b2290655`
- Bump 2 — Credencial Cementera (US$ 4,90): `cd6f0043-633d-4472-8a9d-3e6d23e1405f`
- Bump 3 — Chance Turbinada 10X (US$ 6,90): `5463bc5a-df6e-4407-9b9a-dc0c622e1b33`
- Bump 4 — ¡Llévate todo! Bundle (US$ 9,90): `54cc44b9-0e30-4da0-a699-58b71c0fe45e`

## Rutas de consulta administrativa

- `GET /api/admin/overview` — Resumen general de sesiones, entregas, sorteio, WhatsApp pendiente y alertas.
- `GET /api/admin/whatsapp-queue` — Fila consultable de entregas WhatsApp pendientes para envío manual.
- `GET /api/admin/raffle-participants` — Lista de participantes del Sorteo Bicampeón con cantidad de números (`1` base, `10` con Chance 10X o bundle).

## Cómo probar el flujo completo

1. Recorre el funil en el navegador: pantalla inicial minimalista → 3 preguntas → resultado (solo nombre) → elección de modelo → loading → penalti → oferta (sin order bumps en la página ni rodapé).
2. Envía un evento firmado `POST /api/webhook/cakto` con `event: "purchase_approved"` (o usa `POST /api/dev/simulate-webhook` en desarrollo) para verificar la generación de PDFs sin marca de agua, 5 wallpapers 1080×1920, correo en español (premio del Sorteo Bicampeón: camiseta oficial del Cruz Azul + vaso térmico + taza + llavero) y fila pendiente de WhatsApp.
3. Reenvía el mismo `id` del pedido para comprobar que la idempotencia evita entregas duplicadas.
4. Envía un `callback` inexistente para comprobar el fallback al Modelo 01 Bicampeón 2026 con los datos del comprador del webhook.
