import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import {
  CAKTO_PRODUCTS,
  CHECKOUT_PRICING,
  DEFAULT_CHECKOUT_URL,
  DEFAULT_HOTMART_CHECKOUT_URL,
  PROFILE_BY_P1,
  TRACKING_PARAMS,
  generateCertificateNumber,
  generateSessionShortCode,
  getCheckoutProvider,
  getRecommendedModelId,
  resolveValidCheckoutUrl,
  type ModelId,
} from '../shared/constants.ts';
import { fetchAllowlistedAsset, isValidAssetKey } from './assets.ts';
import { buildDeliveryEmailHtml } from './emailService.ts';
import {
  generateBonusWallpaperPng,
  generateCertificatePdf,
  generateCredencialPdf,
} from './pdfGenerator.ts';
import {
  createSession,
  getDeliveryByOrderId,
  getOverview,
  getSessionById,
  isPostgresActive,
  listRaffleParticipants,
  listWhatsAppQueue,
  recordAlert,
  resolveSafeDeliveryDir,
  updateSession,
  updateWhatsAppQueueStatus,
} from './store.ts';
import { sendWhatsAppDelivery } from './whatsappService.ts';
import {
  processCaktoPurchaseEvent,
  processHotmartPurchaseEvent,
  verifyCaktoBodySecret,
  verifyCaktoSignature,
  verifyHotmartHottok,
  type CaktoWebhookPayload,
  type HotmartWebhookPayload,
} from './webhookHandler.ts';

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
}

function getPublicBaseUrl(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured.startsWith('http')) {
    return configured.replace(/\/+$/, '');
  }
  const proto =
    req.headers['x-forwarded-proto']?.toString().split(',')[0] || req.protocol || 'https';
  const host =
    req.headers['x-forwarded-host']?.toString().split(',')[0] ||
    req.get('host') ||
    `localhost:${Number(process.env.PORT) || 3000}`;
  return `${proto}://${host}`;
}

function checkAdminAuth(req: Request, res: Response): boolean {
  const token = process.env.ADMIN_TOKEN?.trim();
  if (!token) return true;
  const authHeader = req.header('Authorization') || '';
  const provided = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!provided || provided.length !== token.length) {
    res.status(401).json({ error: 'Unauthorized' });
    return false;
  }
  const ok = crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(token));
  if (!ok) {
    res.status(401).json({ error: 'Unauthorized' });
    return false;
  }
  return true;
}

const createSessionSchema = z.object({
  shortCode: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9]{6,30}$/)
    .optional(),
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120).optional(),
  quizAnswers: z.object({
    p1: z.enum(['herencia_padres', 'herencia_abuelos', 'eleccion_infancia', 'nueva_era']),
    p2: z.enum([
      'orgullo_pecho',
      'tradicion_familia',
      'emocion_inexplicable',
      'victoria_derrota',
    ]),
    p3: z.enum(['en_estadio', 'con_familia', 'con_amigos', 'llorando_alegria']),
  }),
  trackingParams: z.record(z.string(), z.string()).optional(),
});

const patchSessionSchema = z.object({
  modelId: z
    .enum(['bicampeon-2026', 'cementero-corazon', 'maquina-eterna', 'orgullo-celeste'])
    .optional(),
  whatsappPhone: z.string().trim().max(32).optional(),
  selectedBumps: z
    .object({
      whatsapp: z.boolean(),
      credencial: z.boolean(),
      chance10x: z.boolean(),
      bundle: z.boolean(),
    })
    .optional(),
});

const simulateSchema = z.object({
  sessionId: z.string().optional(),
  email: z.string().email().optional(),
  name: z.string().min(1).max(80).optional(),
  phone: z.string().trim().max(32).optional(),
  includeWhatsapp: z.boolean().default(false),
  includeCredencial: z.boolean().default(false),
  includeChance10x: z.boolean().default(false),
  includeBundle: z.boolean().default(false),
  simulateMissingSession: z.boolean().default(false),
  customOrderId: z.string().trim().max(64).optional(),
});

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    express.json({
      limit: '2mb',
      verify: (req: RawBodyRequest, _res, buf) => {
        req.rawBody = Buffer.from(buf);
      },
    })
  );

  // Public runtime config (never leaks secrets or malformed non-URL env vars)
  app.get('/api/config', (_req, res) => {
    const provider = getCheckoutProvider(process.env.CHECKOUT_PROVIDER);
    const pricing = CHECKOUT_PRICING[provider];
    const rawCheckoutUrl =
      provider === 'hotmart'
        ? process.env.HOTMART_CHECKOUT_URL?.trim()
        : process.env.CHECKOUT_URL?.trim();
    const fallbackUrl =
      provider === 'hotmart' ? DEFAULT_HOTMART_CHECKOUT_URL : DEFAULT_CHECKOUT_URL;
    const checkoutUrl = resolveValidCheckoutUrl(rawCheckoutUrl, fallbackUrl);

    if (rawCheckoutUrl && checkoutUrl === fallbackUrl && rawCheckoutUrl !== fallbackUrl) {
      console.warn(
        `[api/config] Invalid ${provider === 'hotmart' ? 'HOTMART_CHECKOUT_URL' : 'CHECKOUT_URL'} format; falling back to default checkout URL.`
      );
    }

    res.json({
      provider,
      checkoutUrl,
      priceUsd: pricing.priceUsd,
      anchorPriceUsd: pricing.anchorPriceUsd,
      discountPercent: pricing.discountPercent,
      webhookConfigured: Boolean(process.env.CAKTO_WEBHOOK_SECRET?.trim()),
      hotmartWebhookConfigured: Boolean(process.env.HOTMART_HOTTOK?.trim()),
      brevoConfigured: Boolean(process.env.BREVO_API_KEY?.trim()),
      databaseConfigured: isPostgresActive(),
      whatsappConfigured: Boolean(
        process.env.WHATSAPP_API_URL?.trim() && process.env.WHATSAPP_API_TOKEN?.trim()
      ),
      products: CAKTO_PRODUCTS,
    });
  });

  // Safe allowlisted image proxy for CORS-free HTML5 Canvas drawing
  app.get('/api/assets/image/:key', async (req, res) => {
    const key = req.params.key;
    if (!isValidAssetKey(key)) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }
    try {
      const asset = await fetchAllowlistedAsset(key);
      res.setHeader('Content-Type', asset.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.send(asset.buffer);
    } catch (err) {
      console.error(`Asset proxy failed for ${key}:`, err);
      res.status(502).json({ error: 'Failed to load upstream image asset' });
    }
  });

  // Create session immediately after name submission (never crashes on DB hiccup)
  app.post('/api/sessions', async (req, res) => {
    const parsed = createSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos inválidos', details: parsed.error.flatten() });
      return;
    }

    const sanitizedTracking: Record<string, string> = {};
    if (parsed.data.trackingParams) {
      for (const key of TRACKING_PARAMS) {
        const val = parsed.data.trackingParams[key];
        if (typeof val === 'string' && val.trim().length > 0) {
          sanitizedTracking[key] = val.trim().slice(0, 250);
        }
      }
    }

    const profile = PROFILE_BY_P1[parsed.data.quizAnswers.p1];
    const now = new Date().toISOString();
    const payload = {
      id: crypto.randomUUID(),
      shortCode: parsed.data.shortCode
        ? parsed.data.shortCode.toLowerCase()
        : generateSessionShortCode(),
      name: parsed.data.name,
      email: parsed.data.email ? parsed.data.email.toLowerCase() : undefined,
      quizAnswers: parsed.data.quizAnswers,
      profileTitle: profile.title,
      aficionadoDesde: profile.aficionadoDesde,
      certificateNumber: generateCertificateNumber(),
      modelId: getRecommendedModelId(parsed.data.quizAnswers.p1),
      trackingParams: sanitizedTracking,
      createdAt: now,
      updatedAt: now,
    };

    try {
      const session = await createSession(payload);
      res.status(201).json(session);
    } catch (err) {
      console.error('[api/sessions] Error persisting session:', err);
      res.status(201).json(payload);
    }
  });

  app.get('/api/sessions/:id', async (req, res) => {
    const id = req.params.id;
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'ID de sesión inválido' });
      return;
    }
    try {
      const session = await getSessionById(id);
      if (!session) {
        res.status(404).json({ error: 'Sesión no encontrada' });
        return;
      }
      res.json(session);
    } catch (err) {
      console.error('[api/sessions] Error loading session:', err);
      res.status(500).json({ error: 'Error al consultar sesión' });
    }
  });

  app.patch('/api/sessions/:id', async (req, res) => {
    const id = req.params.id;
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'ID de sesión inválido' });
      return;
    }
    const parsed = patchSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Datos de actualización inválidos' });
      return;
    }
    try {
      const updated = await updateSession(id, {
        modelId: parsed.data.modelId as ModelId | undefined,
        whatsappPhone: parsed.data.whatsappPhone,
        selectedBumps: parsed.data.selectedBumps,
      });
      if (!updated) {
        res.status(404).json({ error: 'Sesión no encontrada' });
        return;
      }
      res.json(updated);
    } catch (err) {
      console.error('[api/sessions] Error updating session:', err);
      res.status(500).json({ error: 'Error al actualizar sesión' });
    }
  });

  // Cakto Webhook endpoint (HMAC-SHA256 verified, 5-minute window, fail-closed in prod, idempotent)
  app.post('/api/webhook/cakto', async (req: RawBodyRequest, res: Response) => {
    const secret = process.env.CAKTO_WEBHOOK_SECRET?.trim();
    const timestampHeader = req.header('X-Cakto-Timestamp');
    const signatureHeader = req.header('X-Cakto-Signature');

    if (secret) {
      const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
      const verification = verifyCaktoSignature(
        rawBody,
        timestampHeader,
        signatureHeader,
        secret
      );
      const bodySecretValid =
        !verification.valid &&
        verifyCaktoBodySecret((req.body as CaktoWebhookPayload | undefined)?.secret, secret);

      if (!verification.valid && !bodySecretValid) {
        await recordAlert({
          type: 'webhook_signature_rejected',
          message: verification.reason || 'Signature verification failed',
          details: {
            hasTimestamp: Boolean(timestampHeader),
            hasSignature: Boolean(signatureHeader),
            hasBodySecret: typeof (req.body as { secret?: unknown } | undefined)?.secret === 'string',
          },
        });
        res.status(401).json({ error: 'Invalid webhook signature', reason: verification.reason });
        return;
      }
    } else if (isProductionRuntime()) {
      console.error(
        '[webhook/cakto] CAKTO_WEBHOOK_SECRET is missing in production; rejecting request (401).'
      );
      res.status(401).json({
        error: 'Webhook secret not configured',
        reason: 'Set CAKTO_WEBHOOK_SECRET in environment variables',
      });
      return;
    } else {
      console.warn(
        '[webhook/cakto] CAKTO_WEBHOOK_SECRET is not set (dev mode). Configure it in production to enforce HMAC-SHA256 signature verification.'
      );
    }

    try {
      const payload = (req.body ?? {}) as CaktoWebhookPayload;
      const result = await processCaktoPurchaseEvent(payload, getPublicBaseUrl(req));
      res.status(200).json(result);
    } catch (err) {
      // Always respond 200 to Cakto after auth passes; do not mark order processed so retries can deliver
      console.error(
        '[webhook/cakto] Processing error (returning 200 to prevent webhook disable):',
        err
      );
      await recordAlert({
        type: 'email_error',
        message: 'Error inesperado al procesar webhook de Cakto (se respondió 200)',
        details: {
          provider: 'cakto',
          error: err instanceof Error ? err.message : 'Unknown error',
        },
      }).catch(() => {});
      res.status(200).json({ status: 'error_logged', message: 'Webhook received' });
    }
  });

  // Hotmart Webhook endpoint v2.0.0 (X-HOTMART-HOTTOK timing-safe verified, single product, idempotent, fast 200)
  app.post('/api/webhook/hotmart', async (req: RawBodyRequest, res: Response) => {
    const hottokSecret = process.env.HOTMART_HOTTOK?.trim();
    const providedHottok = req.header('X-HOTMART-HOTTOK');

    if (hottokSecret) {
      const check = verifyHotmartHottok(providedHottok, hottokSecret);
      if (!check.valid) {
        console.warn(`[webhook/hotmart] Rejected request (401): ${check.reason}`);
        await recordAlert({
          type: 'webhook_signature_rejected',
          message: `Hotmart hottok inválido: ${check.reason}`,
          details: {
            provider: 'hotmart',
            hasHottokHeader: Boolean(providedHottok),
          },
        });
        res.status(401).json({ error: 'Invalid Hotmart hottok' });
        return;
      }
    } else if (isProductionRuntime()) {
      console.error(
        '[webhook/hotmart] HOTMART_HOTTOK is missing in production; rejecting request (401).'
      );
      res.status(401).json({ error: 'Webhook token not configured' });
      return;
    } else {
      console.warn(
        '[webhook/hotmart] HOTMART_HOTTOK is not set (dev mode). Configure it in production to enforce X-HOTMART-HOTTOK validation.'
      );
    }

    try {
      const payload = (req.body ?? {}) as HotmartWebhookPayload;
      const result = await processHotmartPurchaseEvent(payload, getPublicBaseUrl(req));
      res.status(200).json({ status: result.status, message: result.message });
    } catch (err) {
      // Always respond 200 to Hotmart after auth passes so Hotmart does not auto-disable the webhook
      console.error('[webhook/hotmart] Processing error (returning 200 to prevent auto-disable):', err);
      const txId = (req.body as HotmartWebhookPayload | undefined)?.data?.purchase?.transaction;
      await recordAlert({
        type: 'email_error',
        orderId: typeof txId === 'string' ? txId.replace(/[^a-zA-Z0-9_-]/g, '_') : undefined,
        message: 'Error inesperado al procesar webhook de Hotmart (se respondió 200)',
        details: {
          provider: 'hotmart',
          error: err instanceof Error ? err.message : 'Unknown error',
        },
      }).catch(() => {});
      res.status(200).json({ status: 'error_logged', message: 'Webhook received' });
    }
  });

  // Safe test simulation endpoint (disabled in production unless ADMIN_TOKEN is provided)
  app.post('/api/dev/simulate-webhook', async (req, res) => {
    if (isProductionRuntime()) {
      if (!process.env.ADMIN_TOKEN?.trim() || !checkAdminAuth(req, res)) {
        if (!res.headersSent) {
          res.status(404).json({ error: 'Not found' });
        }
        return;
      }
    }

    const parsed = simulateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Parámetros de simulación inválidos' });
      return;
    }

    const input = parsed.data;
    const orderId =
      input.customOrderId || `sim_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const session =
      !input.simulateMissingSession && input.sessionId
        ? await getSessionById(input.sessionId)
        : undefined;

    const customerName = input.name || session?.name || 'Carlos Hernández Morales';
    const customerEmail = input.email || session?.email || 'carlos.celeste@ejemplo.com';
    const customerPhone = input.phone || session?.whatsappPhone || '+525512345678';
    const callbackVal = input.simulateMissingSession ? 'missing-session-id' : session?.id ?? null;

    const dataArray: Array<Record<string, unknown>> = [
      {
        id: orderId,
        offer_type: 'main',
        callback: callbackVal,
        status: 'paid',
        product: {
          id: CAKTO_PRODUCTS.main.id,
          name: CAKTO_PRODUCTS.main.name,
        },
        customer: {
          name: customerName,
          email: customerEmail,
          phone: customerPhone,
        },
        paidAt: new Date().toISOString(),
      },
    ];

    if (input.includeBundle) {
      dataArray.push({
        id: `${orderId}_bundle`,
        offer_type: 'orderbump',
        callback: callbackVal,
        status: 'paid',
        product: {
          id: CAKTO_PRODUCTS.bundle.id,
          name: CAKTO_PRODUCTS.bundle.name,
        },
        customer: { name: customerName, email: customerEmail, phone: customerPhone },
      });
    } else {
      if (input.includeWhatsapp) {
        dataArray.push({
          id: `${orderId}_wa`,
          offer_type: 'orderbump',
          callback: callbackVal,
          status: 'paid',
          product: {
            id: CAKTO_PRODUCTS.whatsapp.id,
            name: CAKTO_PRODUCTS.whatsapp.name,
          },
          customer: { name: customerName, email: customerEmail, phone: customerPhone },
        });
      }
      if (input.includeCredencial) {
        dataArray.push({
          id: `${orderId}_cred`,
          offer_type: 'orderbump',
          callback: callbackVal,
          status: 'paid',
          product: {
            id: CAKTO_PRODUCTS.credencial.id,
            name: CAKTO_PRODUCTS.credencial.name,
          },
          customer: { name: customerName, email: customerEmail, phone: customerPhone },
        });
      }
      if (input.includeChance10x) {
        dataArray.push({
          id: `${orderId}_10x`,
          offer_type: 'orderbump',
          callback: callbackVal,
          status: 'paid',
          product: {
            id: CAKTO_PRODUCTS.chance10x.id,
            name: CAKTO_PRODUCTS.chance10x.name,
          },
          customer: { name: customerName, email: customerEmail, phone: customerPhone },
        });
      }
    }

    const payload: CaktoWebhookPayload = {
      event: 'purchase_approved',
      data: dataArray as CaktoWebhookPayload['data'],
    };

    try {
      const rawBody = Buffer.from(JSON.stringify(payload), 'utf8');
      const demoSecret = process.env.CAKTO_WEBHOOK_SECRET?.trim() || 'dev-ephemeral-test-secret';
      const ts = String(Math.floor(Date.now() / 1000));
      const sig = crypto
        .createHmac('sha256', demoSecret)
        .update(Buffer.concat([Buffer.from(`${ts}.`, 'utf8'), rawBody]))
        .digest('hex');

      const sigCheck = verifyCaktoSignature(rawBody, ts, sig, demoSecret);
      if (!sigCheck.valid) {
        res.status(500).json({ error: 'Signature self-check failed' });
        return;
      }

      const result = await processCaktoPurchaseEvent(payload, getPublicBaseUrl(req));
      res.status(200).json({
        ...result,
        signatureVerified: true,
        simulatedPayload: payload,
      });
    } catch (err) {
      console.error('[dev/simulate-webhook] Error:', err);
      res.status(500).json({
        error: 'Simulation failed',
        detail: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  });

  // Delivery download endpoints (regenerate on the fly for stateless serverless runtimes)
  app.get('/api/deliveries/:orderId', async (req, res) => {
    const delivery = await getDeliveryByOrderId(req.params.orderId);
    if (!delivery) {
      res.status(404).json({ error: 'Entrega no encontrada' });
      return;
    }
    res.json(delivery);
  });

  app.get('/api/deliveries/:orderId/certificate.pdf', async (req, res) => {
    const delivery = await getDeliveryByOrderId(req.params.orderId);
    if (!delivery) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="certificado-dna-celeste-${delivery.certificateNumber}.pdf"`
    );
    try {
      const dir = resolveSafeDeliveryDir(delivery.orderId);
      const filePath = path.resolve(dir, 'certificate.pdf');
      if (filePath.startsWith(dir + path.sep) && fs.existsSync(filePath)) {
        res.sendFile(filePath);
        return;
      }
      const pdf = await generateCertificatePdf({
        name: delivery.buyerName,
        dateText: delivery.issuedDate,
        certificateNumber: delivery.certificateNumber,
        modelId: delivery.modelId,
      });
      try {
        fs.writeFileSync(filePath, pdf);
      } catch {
        // non-fatal cache write error
      }
      res.send(pdf);
    } catch (err) {
      console.error('Certificate PDF generation failed:', err);
      res.status(500).send('Certificate PDF generation failed');
    }
  });

  app.get('/api/deliveries/:orderId/credencial.pdf', async (req, res) => {
    const delivery = await getDeliveryByOrderId(req.params.orderId);
    if (!delivery || !delivery.items.credencial) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="credencial-cementera-${delivery.certificateNumber}.pdf"`
    );
    try {
      const dir = resolveSafeDeliveryDir(delivery.orderId);
      const filePath = path.resolve(dir, 'credencial.pdf');
      if (filePath.startsWith(dir + path.sep) && fs.existsSync(filePath)) {
        res.sendFile(filePath);
        return;
      }
      const pdf = await generateCredencialPdf({
        name: delivery.buyerName,
        certificateNumber: delivery.certificateNumber,
        aficionadoDesde: delivery.aficionadoDesde,
        profileTitle: 'Cementero de Corazón',
        dateText: delivery.issuedDate,
      });
      try {
        fs.writeFileSync(filePath, pdf);
      } catch {
        // non-fatal cache write error
      }
      res.send(pdf);
    } catch (err) {
      console.error('Credential PDF generation failed:', err);
      res.status(500).send('Credential PDF generation failed');
    }
  });

  app.get('/api/deliveries/:orderId/wallpaper/:index.png', async (req, res) => {
    const delivery = await getDeliveryByOrderId(req.params.orderId);
    const index = Number(req.params.index);
    if (!delivery || !Number.isInteger(index) || index < 1 || index > 5) {
      res.status(404).send('Not found');
      return;
    }
    try {
      const dir = resolveSafeDeliveryDir(delivery.orderId);
      const filePath = path.resolve(dir, `wallpaper-${index}.png`);
      if (!filePath.startsWith(dir + path.sep)) {
        res.status(403).send('Forbidden');
        return;
      }
      res.setHeader('Content-Type', 'image/png');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="wallpaper-bicampeon-0${index}.png"`
      );
      if (fs.existsSync(filePath)) {
        res.sendFile(filePath);
        return;
      }
      const png = await generateBonusWallpaperPng({
        index,
        name: delivery.buyerName,
        certificateNumber: delivery.certificateNumber,
      });
      try {
        fs.writeFileSync(filePath, png);
      } catch {
        // non-fatal cache write error
      }
      res.send(png);
    } catch (err) {
      console.error('Wallpaper generation failed:', err);
      res.status(500).send('Wallpaper generation failed');
    }
  });

  app.get('/api/deliveries/:orderId/email-preview', async (req, res) => {
    const delivery = await getDeliveryByOrderId(req.params.orderId);
    if (!delivery) {
      res.status(404).send('Not found');
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    try {
      const dir = resolveSafeDeliveryDir(delivery.orderId);
      const filePath = path.resolve(dir, 'email.html');
      if (filePath.startsWith(dir + path.sep) && fs.existsSync(filePath)) {
        res.sendFile(filePath);
        return;
      }
      const html = buildDeliveryEmailHtml({
        orderId: delivery.orderId,
        toEmail: delivery.buyerEmail,
        buyerName: delivery.buyerName,
        modelId: delivery.modelId,
        certificateNumber: delivery.certificateNumber,
        aficionadoDesde: delivery.aficionadoDesde,
        issuedDate: delivery.issuedDate,
        items: delivery.items,
        raffleNumbers: delivery.raffleNumbers,
        certificatePdf: Buffer.alloc(0),
        certificatePdfUrl: delivery.certificatePdfUrl,
        credencialPdfUrl: delivery.credencialPdfUrl,
        wallpaperUrls: delivery.wallpaperUrls,
        deliveryDir: dir,
      });
      res.send(html);
    } catch (err) {
      console.error('Email preview failed:', err);
      res.status(500).send('Email preview failed');
    }
  });

  // Admin / testing overview + queryable queues
  app.get('/api/admin/overview', async (req, res) => {
    if (!checkAdminAuth(req, res)) return;
    res.json(await getOverview());
  });

  app.get('/api/admin/whatsapp-queue', async (req, res) => {
    if (!checkAdminAuth(req, res)) return;
    const rawStatus = req.query.status?.toString();
    const allowed = ['pending', 'pending_manual', 'sent', 'failed'] as const;
    const filter = allowed.find((s) => s === rawStatus);
    res.json(await listWhatsAppQueue(filter));
  });

  app.post('/api/admin/whatsapp-queue/:orderId/mark-sent', async (req, res) => {
    if (!checkAdminAuth(req, res)) return;
    const orderId = req.params.orderId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const updated = await updateWhatsAppQueueStatus(orderId, 'sent');
    if (!updated) {
      res.status(404).json({ error: 'Pedido no encontrado en la fila de WhatsApp' });
      return;
    }
    res.json(updated);
  });

  app.post('/api/admin/whatsapp-queue/:orderId/retry', async (req, res) => {
    if (!checkAdminAuth(req, res)) return;
    const orderId = req.params.orderId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const delivery = await getDeliveryByOrderId(orderId);
    if (!delivery || !delivery.items.whatsapp) {
      res.status(404).json({ error: 'Pedido sin entrega por WhatsApp' });
      return;
    }
    const result = await sendWhatsAppDelivery({
      orderId,
      phone: delivery.buyerPhone || '',
      buyerName: delivery.buyerName,
      certificateNumber: delivery.certificateNumber,
      certificatePdfUrl: delivery.certificatePdfUrl,
      credencialPdfUrl: delivery.credencialPdfUrl,
    });
    const updated = await updateWhatsAppQueueStatus(orderId, result.status, result.error);
    res.json({ result, item: updated });
  });

  app.get('/api/admin/raffle-participants', async (req, res) => {
    if (!checkAdminAuth(req, res)) return;
    res.json(await listRaffleParticipants());
  });

  return app;
}
