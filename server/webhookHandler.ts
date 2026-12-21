import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  formatDateEsMx,
  generateCertificateNumber,
  getModelById,
  resolvePurchasedItemsFromProductIds,
  type ModelId,
} from '../shared/constants.ts';
import { fetchAllowlistedAsset } from './assets.ts';
import { sendDeliveryEmail, type WallpaperAttachment } from './emailService.ts';
import {
  generateBonusWallpaperPng,
  generateCertificatePdf,
  generateCredencialPdf,
} from './pdfGenerator.ts';
import {
  findLatestSessionByEmail,
  findSessionByShortCode,
  getDeliveryByOrderId,
  getSessionById,
  recordAlert,
  resolveSafeDeliveryDir,
  saveDelivery,
  saveRaffleParticipant,
  saveWhatsAppQueueItem,
  updateSession,
  type DeliveryRecord,
} from './store.ts';
import { sendWhatsAppDelivery } from './whatsappService.ts';

export interface CaktoOrderItem {
  id?: string;
  offer_type?: string; // 'main' | 'orderbump'
  callback?: string | null;
  status?: string;
  product?: {
    id?: string;
    name?: string;
  };
  customer?: {
    name?: string;
    email?: string;
    phone?: string;
  };
  paidAt?: string;
}

export interface CaktoWebhookPayload {
  event?: string;
  secret?: string;
  data?: CaktoOrderItem | CaktoOrderItem[];
}

export interface VerifySignatureResult {
  valid: boolean;
  reason?: string;
}

export function extractCaktoSignatureHex(signatureHeader: string): string {
  const raw = signatureHeader.trim();
  const v1Match = raw.match(/(?:^|[,\s;])v1=([a-f0-9]{64})(?:$|[,\s;])/i);
  if (v1Match) return v1Match[1];
  const shaMatch = raw.match(/(?:^|[,\s;])sha256=([a-f0-9]{64})(?:$|[,\s;])/i);
  if (shaMatch) return shaMatch[1];
  return raw;
}

export function verifyCaktoSignature(
  rawBody: Buffer,
  timestampHeader: string | undefined,
  signatureHeader: string | undefined,
  secret: string
): VerifySignatureResult {
  if (!timestampHeader || !signatureHeader) {
    return { valid: false, reason: 'Missing X-Cakto-Timestamp or X-Cakto-Signature header' };
  }

  const tsTrimmed = timestampHeader.trim();
  const tsNum = Number(tsTrimmed);
  if (!Number.isFinite(tsNum) || tsNum <= 0) {
    return { valid: false, reason: 'Invalid X-Cakto-Timestamp header' };
  }

  // Handle both seconds and milliseconds timestamps safely
  const tsSeconds = tsNum > 1e12 ? Math.floor(tsNum / 1000) : Math.floor(tsNum);
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - tsSeconds) > 300) {
    return { valid: false, reason: 'Webhook timestamp outside 5-minute window' };
  }

  const providedHex = extractCaktoSignatureHex(signatureHeader);
  if (!/^[a-f0-9]{64}$/i.test(providedHex)) {
    return { valid: false, reason: 'Malformed X-Cakto-Signature format' };
  }

  const signedPayload = Buffer.concat([Buffer.from(`${tsTrimmed}.`, 'utf8'), rawBody]);

  const expectedDigest = crypto
    .createHmac('sha256', secret)
    .update(signedPayload)
    .digest();

  const providedDigest = Buffer.from(providedHex.toLowerCase(), 'hex');
  if (
    providedDigest.length !== expectedDigest.length ||
    !crypto.timingSafeEqual(providedDigest, expectedDigest)
  ) {
    return { valid: false, reason: 'Invalid HMAC-SHA256 signature' };
  }

  return { valid: true };
}

export function verifyCaktoBodySecret(payloadSecret: unknown, secret: string): boolean {
  if (typeof payloadSecret !== 'string') return false;
  const provided = Buffer.from(payloadSecret.trim(), 'utf8');
  const expected = Buffer.from(secret.trim(), 'utf8');
  if (provided.length === 0 || provided.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(provided, expected);
}

function generateRaffleNumbers(orderId: string, count: number): string[] {
  const numbers: string[] = [];
  for (let i = 0; i < count; i++) {
    const hash = crypto
      .createHash('sha256')
      .update(`${orderId}:${i}:sorteo-bicampeon`)
      .digest();
    const n = (hash.readUInt32BE(0) % 900000) + 100000;
    numbers.push(`SB-2026-${n}`);
  }
  return numbers;
}

export interface ProcessWebhookResult {
  status: 'processed' | 'already_processed' | 'ignored' | 'email_failed_retryable';
  message: string;
  delivery?: DeliveryRecord;
}

export async function processCaktoPurchaseEvent(
  payload: CaktoWebhookPayload,
  baseUrl: string
): Promise<ProcessWebhookResult> {
  if (payload.event !== 'purchase_approved') {
    return {
      status: 'ignored',
      message: `Event '${String(payload.event ?? '')}' ignored`,
    };
  }

  const ordersList: CaktoOrderItem[] = Array.isArray(payload.data)
    ? payload.data
    : payload.data && typeof payload.data === 'object'
      ? [payload.data]
      : [];

  if (ordersList.length === 0) {
    return {
      status: 'ignored',
      message: 'No order entries found in webhook data',
    };
  }

  const mainOrder =
    ordersList.find((o) => o.offer_type === 'main') ?? ordersList[0];

  const rawOrderId = (mainOrder.id || '').trim();
  if (!rawOrderId) {
    throw new Error('Order ID is required for idempotent processing');
  }
  const orderId = rawOrderId.replace(/[^a-zA-Z0-9_-]/g, '_');

  // Strict idempotency: only skip if a prior attempt already sent the email via Brevo
  const existing = await getDeliveryByOrderId(orderId);
  if (existing && existing.emailStatus === 'sent') {
    console.info(`[webhook/cakto] Order ${orderId} already delivered via Brevo; skipping duplicate`);
    return {
      status: 'already_processed',
      message: `Order ${orderId} was already processed`,
      delivery: existing,
    };
  }
  if (existing) {
    console.warn(
      `[webhook/cakto] Retrying order ${orderId} (previous emailStatus=${existing.emailStatus})`
    );
  }

  const productIds: string[] = [];
  for (const item of ordersList) {
    const pid = item.product?.id?.trim();
    if (pid) productIds.push(pid);
  }
  const items = resolvePurchasedItemsFromProductIds(productIds);

  const callbackId = (
    mainOrder.callback ??
    ordersList.find((o) => o.callback)?.callback ??
    ''
  )
    .toString()
    .trim();

  const buyerEmail = (
    mainOrder.customer?.email ??
    ordersList.find((o) => o.customer?.email)?.customer?.email ??
    ''
  )
    .toString()
    .trim();

  const buyerPhone = (
    mainOrder.customer?.phone ??
    ordersList.find((o) => o.customer?.phone)?.customer?.phone ??
    ''
  )
    .toString()
    .trim();

  const webhookBuyerName = (
    mainOrder.customer?.name ??
    ordersList.find((o) => o.customer?.name)?.customer?.name ??
    'Aficionado Celeste'
  )
    .toString()
    .trim();

  // Session lookup: 1) callback UUID, 2) customer.email, 3) fallback + alert log
  let session = callbackId ? await getSessionById(callbackId) : undefined;
  if (!session && buyerEmail) {
    session = await findLatestSessionByEmail(buyerEmail);
  }

  let fallbackUsed = false;
  let modelId: ModelId = 'bicampeon-2026';
  let buyerName = webhookBuyerName;
  let certificateNumber = generateCertificateNumber();
  let aficionadoDesde = 'Nueva Era Bicampeón';
  let profileTitle = 'Cementero de Corazón';

  if (session) {
    modelId = session.modelId;
    buyerName = session.name || webhookBuyerName;
    certificateNumber = session.certificateNumber;
    aficionadoDesde = session.aficionadoDesde;
    profileTitle = session.profileTitle;
  } else {
    fallbackUsed = true;
    await recordAlert({
      type: 'missing_session_fallback',
      orderId,
      message:
        'Sesión no encontrada por callback ni por correo. Se generó entrega automática con Modelo 01 Bicampeón 2026.',
      details: {
        callbackId: callbackId || null,
        buyerEmail: buyerEmail || null,
        buyerPhone: buyerPhone || null,
        webhookBuyerName,
        productIds,
      },
    });
  }

  const issuedDate = formatDateEsMx(new Date());
  const deliveryDir = resolveSafeDeliveryDir(orderId);
  const tStart = Date.now();

  const cleanBaseUrl = baseUrl.replace(/\/+$/, '');
  const certificatePdfUrl = `${cleanBaseUrl}/api/deliveries/${encodeURIComponent(orderId)}/certificate.pdf`;
  const credencialPdfUrl = items.credencial
    ? `${cleanBaseUrl}/api/deliveries/${encodeURIComponent(orderId)}/credencial.pdf`
    : undefined;

  // Pre-warm model & mascot assets once (local disk WebP, zero duplicate remote fetches)
  const tAssetsStart = Date.now();
  const modelSpec = getModelById(modelId);
  await Promise.all([
    fetchAllowlistedAsset(modelSpec.assetKey),
    fetchAllowlistedAsset('mascot'),
  ]);
  const assetLoadMs = Date.now() - tAssetsStart;

  // Generate watermark-free Certificate PDF, optional Credencial PDF, and all 5 wallpapers in parallel
  const tGenStart = Date.now();
  const [certificatePdf, credencialPdf, wallpaperBuffers] = await Promise.all([
    generateCertificatePdf({
      name: buyerName,
      dateText: issuedDate,
      certificateNumber,
      modelId,
    }),
    items.credencial
      ? generateCredencialPdf({
          name: buyerName,
          certificateNumber,
          aficionadoDesde,
          profileTitle,
          dateText: issuedDate,
        })
      : Promise.resolve(undefined),
    Promise.all(
      [1, 2, 3, 4, 5].map((index) =>
        generateBonusWallpaperPng({
          index,
          name: buyerName,
          certificateNumber,
        }).then((buffer): WallpaperAttachment => ({ index, buffer }))
      )
    ),
  ]);
  const genMs = Date.now() - tGenStart;
  const certPdfKB = Math.round(certificatePdf.length / 1024);
  const wallpapersKB = Math.round(
    wallpaperBuffers.reduce((sum, wp) => sum + wp.buffer.length, 0) / 1024
  );

  // Cache generated artifacts to disk (non-fatal on read-only/ephemeral runtimes)
  const tDiskStart = Date.now();
  try {
    fs.writeFileSync(path.resolve(deliveryDir, 'certificate.pdf'), certificatePdf);
  } catch (err) {
    console.warn('[webhookHandler] Could not cache certificate.pdf to disk:', err);
  }
  if (credencialPdf) {
    try {
      fs.writeFileSync(path.resolve(deliveryDir, 'credencial.pdf'), credencialPdf);
    } catch (err) {
      console.warn('[webhookHandler] Could not cache credencial.pdf to disk:', err);
    }
  }
  for (const wp of wallpaperBuffers) {
    try {
      fs.writeFileSync(path.resolve(deliveryDir, `wallpaper-${wp.index}.png`), wp.buffer);
    } catch (err) {
      console.warn(`[webhookHandler] Could not cache wallpaper-${wp.index}.png to disk:`, err);
    }
  }
  const diskCacheMs = Date.now() - tDiskStart;

  const wallpaperUrls = [1, 2, 3, 4, 5].map(
    (idx) => `${cleanBaseUrl}/api/deliveries/${encodeURIComponent(orderId)}/wallpaper/${idx}.png`
  );

  // Raffle ticket count: 1 base, 10 if Chance Turbinada 10X or Bundle
  const raffleTicketCount = items.chance10x ? 10 : 1;
  const raffleNumbers = generateRaffleNumbers(orderId, raffleTicketCount);
  const targetEmail = buyerEmail || session?.email || 'sin-correo@ejemplo.com';
  const nowIso = new Date().toISOString();

  // Save raffle participant record in DB
  await saveRaffleParticipant({
    orderId,
    name: buyerName,
    email: targetEmail,
    phone: buyerPhone || undefined,
    certificateNumber,
    ticketCount: raffleTicketCount,
    raffleNumbers,
    chance10x: items.chance10x,
    createdAt: nowIso,
  });

  // Always send email delivery via Brevo (never blocked by WhatsApp)
  const tEmailStart = Date.now();
  const emailResult = await sendDeliveryEmail({
    orderId,
    toEmail: targetEmail,
    buyerName,
    modelId,
    certificateNumber,
    aficionadoDesde,
    issuedDate,
    items,
    raffleNumbers,
    certificatePdf,
    credencialPdf,
    wallpapers: wallpaperBuffers,
    certificatePdfUrl,
    credencialPdfUrl,
    wallpaperUrls,
    deliveryDir,
  });
  const brevoSendMs = Date.now() - tEmailStart;
  const totalMs = Date.now() - tStart;
  console.info(
    `[webhook/cakto] Timing order=${orderId} assets=${assetLoadMs}ms gen=${genMs}ms (pdf=${certPdfKB}KB wps=${wallpapersKB}KB) disk=${diskCacheMs}ms brevo=${brevoSendMs}ms total=${totalMs}ms email=${emailResult.status}`
  );

  if (emailResult.status !== 'sent') {
    const reason =
      emailResult.error ||
      (emailResult.status === 'queued_preview'
        ? 'BREVO_API_KEY não configurada (e-mail não enviado via Brevo)'
        : `Status de e-mail inesperado: ${emailResult.status}`);
    console.error(
      `[webhook/cakto] Email NOT sent for order=${orderId} (status=${emailResult.status}): ${reason}. Order will NOT be marked as processed so webhook retries can deliver.`
    );
    await recordAlert({
      type: 'email_error',
      orderId,
      message: 'Error al enviar correo con Brevo (no marcado como procesado)',
      details: {
        provider: 'cakto',
        emailStatus: emailResult.status,
        error: reason,
        toEmail: targetEmail,
      },
    });
    return {
      status: 'email_failed_retryable',
      message: `Email delivery failed for order ${orderId}; not marked as processed`,
    };
  }

  // Optional WhatsApp bump delivery (non-blocking; queues for manual send if unconfigured or failed)
  let whatsappStatus: DeliveryRecord['whatsappStatus'] = 'not_purchased';
  let whatsappError: string | undefined;

  if (items.whatsapp) {
    let waResult: Awaited<ReturnType<typeof sendWhatsAppDelivery>>;
    try {
      waResult = await sendWhatsAppDelivery({
        orderId,
        phone: buyerPhone,
        buyerName,
        certificateNumber,
        certificatePdfUrl,
        credencialPdfUrl,
      });
    } catch (err) {
      waResult = {
        status: 'failed',
        error: err instanceof Error ? err.message : 'Error inesperado al enviar WhatsApp',
      };
    }
    whatsappStatus = waResult.status;
    whatsappError = waResult.error;

    await saveWhatsAppQueueItem({
      orderId,
      phone: buyerPhone || 'sin-telefono',
      buyerName,
      buyerEmail: targetEmail,
      certificateNumber,
      certificatePdfUrl,
      credencialPdfUrl,
      status: waResult.status,
      error: waResult.error,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    if (waResult.status !== 'sent') {
      await recordAlert({
        type: 'whatsapp_pending_manual',
        orderId,
        message: 'Entrega por WhatsApp registrada en fila pendiente para envío manual.',
        details: {
          phone: buyerPhone || null,
          reason: waResult.error,
        },
      });
    }
  }

  const delivery: DeliveryRecord = {
    orderId,
    sessionId: session?.id ?? null,
    fallbackUsed,
    buyerName,
    buyerEmail: targetEmail,
    buyerPhone: buyerPhone || undefined,
    modelId,
    certificateNumber,
    aficionadoDesde,
    issuedDate,
    items,
    raffleTicketCount,
    raffleNumbers,
    emailSubject: emailResult.subject,
    emailStatus: emailResult.status,
    brevoMessageId: emailResult.brevoMessageId,
    emailError: emailResult.error,
    whatsappStatus,
    whatsappError,
    certificatePdfUrl,
    credencialPdfUrl,
    wallpaperUrls,
    emailPreviewPath: `/api/deliveries/${encodeURIComponent(orderId)}/email-preview`,
    createdAt: nowIso,
  };

  await saveDelivery(delivery);

  if (session) {
    await updateSession(session.id, {
      purchasedOrderId: orderId,
      ...(buyerPhone ? { whatsappPhone: buyerPhone } : {}),
    });
  }

  return {
    status: 'processed',
    message: `Delivery generated for order ${orderId}`,
    delivery,
  };
}

export interface HotmartWebhookOrigin {
  src?: string | null;
  sck?: string | null;
  xcod?: string | null;
}

export interface HotmartWebhookPayload {
  id?: string;
  event?: string;
  version?: string;
  data?: {
    buyer?: {
      email?: string;
      name?: string;
      checkout_phone?: string;
      phone?: string;
    };
    purchase?: {
      transaction?: string;
      status?: string;
      origin?: HotmartWebhookOrigin | string | null;
      tracking?: {
        external_code?: string | null;
        source_sck?: string | null;
        source?: string | null;
      } | null;
    };
    product?: {
      id?: number | string;
      name?: string;
    };
  };
}

export function verifyHotmartHottok(
  headerValue: string | undefined,
  secret: string
): VerifySignatureResult {
  const expectedStr = secret.trim();
  if (!expectedStr) {
    return { valid: false, reason: 'HOTMART_HOTTOK is empty' };
  }
  if (!headerValue || !headerValue.trim()) {
    return { valid: false, reason: 'Missing X-HOTMART-HOTTOK header' };
  }
  const provided = Buffer.from(headerValue.trim(), 'utf8');
  const expected = Buffer.from(expectedStr, 'utf8');
  if (provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
    return { valid: false, reason: 'Invalid X-HOTMART-HOTTOK header' };
  }
  return { valid: true };
}

export function extractHotmartOriginCandidates(payload: HotmartWebhookPayload): string[] {
  const candidates: string[] = [];
  const push = (val: unknown) => {
    if (typeof val !== 'string') return;
    const trimmed = val.trim();
    if (trimmed.length > 0 && !candidates.includes(trimmed)) {
      candidates.push(trimmed);
    }
  };

  const origin = payload.data?.purchase?.origin;
  if (typeof origin === 'string') {
    push(origin);
  } else if (origin && typeof origin === 'object') {
    push(origin.xcod);
    push(origin.src);
    push(origin.sck);
  }

  const tracking = payload.data?.purchase?.tracking;
  if (tracking && typeof tracking === 'object') {
    push(tracking.external_code);
    push(tracking.source_sck);
    push(tracking.source);
  }

  return candidates;
}

export async function processHotmartPurchaseEvent(
  payload: HotmartWebhookPayload,
  baseUrl: string
): Promise<ProcessWebhookResult> {
  const eventName = typeof payload.event === 'string' ? payload.event.trim().toUpperCase() : '';
  if (eventName !== 'PURCHASE_APPROVED') {
    console.info(`[webhook/hotmart] Ignoring event '${eventName || 'unknown'}'`);
    return {
      status: 'ignored',
      message: `Event '${eventName}' ignored`,
    };
  }

  const rawTransaction = (payload.data?.purchase?.transaction || '').toString().trim();
  if (!rawTransaction) {
    console.warn('[webhook/hotmart] Missing data.purchase.transaction in PURCHASE_APPROVED');
    return {
      status: 'ignored',
      message: 'Missing data.purchase.transaction',
    };
  }
  const orderId = rawTransaction.replace(/[^a-zA-Z0-9_-]/g, '_');

  // Strict idempotency: only skip if a prior attempt already sent the email via Brevo
  const existing = await getDeliveryByOrderId(orderId);
  if (existing && existing.emailStatus === 'sent') {
    console.info(
      `[webhook/hotmart] Transaction ${orderId} already delivered via Brevo; skipping duplicate`
    );
    return {
      status: 'already_processed',
      message: `Transaction ${orderId} was already processed`,
      delivery: existing,
    };
  }
  if (existing) {
    console.warn(
      `[webhook/hotmart] Retrying transaction ${orderId} (previous emailStatus=${existing.emailStatus})`
    );
  }

  const buyerEmail = (payload.data?.buyer?.email || '').toString().trim();
  const webhookBuyerName =
    (payload.data?.buyer?.name || '').toString().trim() || 'Aficionado Celeste';
  const buyerPhone = (
    payload.data?.buyer?.checkout_phone ||
    payload.data?.buyer?.phone ||
    ''
  )
    .toString()
    .trim();

  const originCandidates = extractHotmartOriginCandidates(payload);

  // Session lookup: 1) origin shortCode (xcod/src/sck), 2) UUID lookup, 3) buyer email, 4) fallback
  let session = undefined;
  let matchedOrigin: string | null = null;

  for (const candidate of originCandidates) {
    const foundByShort = await findSessionByShortCode(candidate);
    if (foundByShort) {
      session = foundByShort;
      matchedOrigin = candidate;
      break;
    }
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(candidate)) {
      const foundByUuid = await getSessionById(candidate);
      if (foundByUuid) {
        session = foundByUuid;
        matchedOrigin = candidate;
        break;
      }
    }
  }

  if (!session && buyerEmail) {
    session = await findLatestSessionByEmail(buyerEmail);
  }

  let fallbackUsed = false;
  let modelId: ModelId = 'bicampeon-2026';
  let buyerName = webhookBuyerName;
  let certificateNumber = generateCertificateNumber();
  let aficionadoDesde = 'Nueva Era Bicampeón';

  if (session) {
    modelId = session.modelId;
    buyerName = session.name || webhookBuyerName;
    certificateNumber = session.certificateNumber;
    aficionadoDesde = session.aficionadoDesde;
  } else {
    fallbackUsed = true;
    console.warn(
      `[webhook/hotmart] Session not found for tx=${orderId} (origins=${originCandidates.join(',') || 'none'}); using fallback Bicampeón 2026`
    );
    await recordAlert({
      type: 'missing_session_fallback',
      orderId,
      message:
        'Sesión no encontrada por origin (xcod/src/sck) ni por correo (Hotmart). Se generó entrega automática con Modelo 01 Bicampeón 2026.',
      details: {
        provider: 'hotmart',
        originCandidates,
        buyerEmail: buyerEmail || null,
        webhookBuyerName,
      },
    });
  }

  // Hotmart migration is a single product only (NO order bumps)
  const items = {
    main: true,
    whatsapp: false,
    credencial: false,
    chance10x: false,
    bundle: false,
  };

  const issuedDate = formatDateEsMx(new Date());
  const deliveryDir = resolveSafeDeliveryDir(orderId);
  const tStart = Date.now();
  const cleanBaseUrl = baseUrl.replace(/\/+$/, '');
  const certificatePdfUrl = `${cleanBaseUrl}/api/deliveries/${encodeURIComponent(orderId)}/certificate.pdf`;

  // Pre-warm model & mascot assets once (local disk WebP, zero duplicate remote fetches)
  const tAssetsStart = Date.now();
  const modelSpec = getModelById(modelId);
  await Promise.all([
    fetchAllowlistedAsset(modelSpec.assetKey),
    fetchAllowlistedAsset('mascot'),
  ]);
  const assetLoadMs = Date.now() - tAssetsStart;

  const tGenStart = Date.now();
  const [certificatePdf, wallpaperBuffers] = await Promise.all([
    generateCertificatePdf({
      name: buyerName,
      dateText: issuedDate,
      certificateNumber,
      modelId,
    }),
    Promise.all(
      [1, 2, 3, 4, 5].map((index) =>
        generateBonusWallpaperPng({
          index,
          name: buyerName,
          certificateNumber,
        }).then((buffer): WallpaperAttachment => ({ index, buffer }))
      )
    ),
  ]);
  const genMs = Date.now() - tGenStart;
  const certPdfKB = Math.round(certificatePdf.length / 1024);
  const wallpapersKB = Math.round(
    wallpaperBuffers.reduce((sum, wp) => sum + wp.buffer.length, 0) / 1024
  );

  const tDiskStart = Date.now();
  try {
    fs.writeFileSync(path.resolve(deliveryDir, 'certificate.pdf'), certificatePdf);
  } catch (err) {
    console.warn('[webhook/hotmart] Could not cache certificate.pdf to disk:', err);
  }
  for (const wp of wallpaperBuffers) {
    try {
      fs.writeFileSync(path.resolve(deliveryDir, `wallpaper-${wp.index}.png`), wp.buffer);
    } catch (err) {
      console.warn(`[webhook/hotmart] Could not cache wallpaper-${wp.index}.png to disk:`, err);
    }
  }
  const diskCacheMs = Date.now() - tDiskStart;

  const wallpaperUrls = [1, 2, 3, 4, 5].map(
    (idx) => `${cleanBaseUrl}/api/deliveries/${encodeURIComponent(orderId)}/wallpaper/${idx}.png`
  );

  const targetEmail = buyerEmail || session?.email || 'sin-correo@ejemplo.com';
  const nowIso = new Date().toISOString();

  // Send same Brevo email (certificate PDF + 5 bonus wallpapers; zero raffle info in email)
  const tEmailStart = Date.now();
  const emailResult = await sendDeliveryEmail({
    orderId,
    toEmail: targetEmail,
    buyerName,
    modelId,
    certificateNumber,
    aficionadoDesde,
    issuedDate,
    items,
    raffleNumbers: [],
    certificatePdf,
    wallpapers: wallpaperBuffers,
    certificatePdfUrl,
    wallpaperUrls,
    deliveryDir,
  });
  const brevoSendMs = Date.now() - tEmailStart;
  const totalMs = Date.now() - tStart;
  console.info(
    `[webhook/hotmart] Timing tx=${orderId} assets=${assetLoadMs}ms gen=${genMs}ms (pdf=${certPdfKB}KB wps=${wallpapersKB}KB) disk=${diskCacheMs}ms brevo=${brevoSendMs}ms total=${totalMs}ms email=${emailResult.status}`
  );

  if (emailResult.status !== 'sent') {
    const reason =
      emailResult.error ||
      (emailResult.status === 'queued_preview'
        ? 'BREVO_API_KEY não configurada (e-mail não enviado via Brevo)'
        : `Status de e-mail inesperado: ${emailResult.status}`);
    console.error(
      `[webhook/hotmart] Email NOT sent for tx=${orderId} (status=${emailResult.status}): ${reason}. Transaction will NOT be marked as processed so webhook retries can deliver.`
    );
    await recordAlert({
      type: 'email_error',
      orderId,
      message: 'Error al enviar correo con Brevo (Hotmart, no marcado como procesado)',
      details: {
        provider: 'hotmart',
        emailStatus: emailResult.status,
        error: reason,
        toEmail: targetEmail,
      },
    });
    return {
      status: 'email_failed_retryable',
      message: `Email delivery failed for transaction ${orderId}; not marked as processed`,
    };
  }

  const delivery: DeliveryRecord = {
    orderId,
    sessionId: session?.id ?? null,
    fallbackUsed,
    buyerName,
    buyerEmail: targetEmail,
    buyerPhone: buyerPhone || undefined,
    modelId,
    certificateNumber,
    aficionadoDesde,
    issuedDate,
    items,
    raffleTicketCount: 0,
    raffleNumbers: [],
    emailSubject: emailResult.subject,
    emailStatus: emailResult.status,
    brevoMessageId: emailResult.brevoMessageId,
    emailError: emailResult.error,
    whatsappStatus: 'not_purchased',
    certificatePdfUrl,
    wallpaperUrls,
    emailPreviewPath: `/api/deliveries/${encodeURIComponent(orderId)}/email-preview`,
    createdAt: nowIso,
  };

  await saveDelivery(delivery);

  if (session) {
    await updateSession(session.id, {
      purchasedOrderId: orderId,
      ...(buyerPhone ? { whatsappPhone: buyerPhone } : {}),
    });
  }

  console.info(
    `[webhook/hotmart] Processed tx=${orderId} session=${session?.id ?? 'fallback'} origin=${matchedOrigin ?? 'none'} email=${emailResult.status}`
  );

  return {
    status: 'processed',
    message: `Delivery generated for Hotmart transaction ${orderId}`,
    delivery,
  };
}
