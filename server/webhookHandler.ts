import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  formatDateEsMx,
  generateCertificateNumber,
  resolvePurchasedItemsFromProductIds,
  type ModelId,
} from '../shared/constants.ts';
import { sendDeliveryEmail } from './emailService.ts';
import {
  generateBonusWallpaperPng,
  generateCertificatePdf,
  generateCredencialPdf,
} from './pdfGenerator.ts';
import {
  findLatestSessionByEmail,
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
  data?: CaktoOrderItem | CaktoOrderItem[];
}

export interface VerifySignatureResult {
  valid: boolean;
  reason?: string;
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

  const tsNum = Number(timestampHeader.trim());
  if (!Number.isFinite(tsNum) || tsNum <= 0) {
    return { valid: false, reason: 'Invalid X-Cakto-Timestamp header' };
  }

  // Handle both seconds and milliseconds timestamps safely
  const tsSeconds = tsNum > 1e12 ? Math.floor(tsNum / 1000) : Math.floor(tsNum);
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - tsSeconds) > 300) {
    return { valid: false, reason: 'Webhook timestamp outside 5-minute window' };
  }

  const providedHex = signatureHeader.trim().replace(/^sha256=/i, '');
  if (!/^[a-f0-9]{64}$/i.test(providedHex)) {
    return { valid: false, reason: 'Malformed X-Cakto-Signature format' };
  }

  const signedPayload = Buffer.concat([
    Buffer.from(`${timestampHeader.trim()}.`, 'utf8'),
    rawBody,
  ]);

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(signedPayload)
    .digest('hex');

  const a = Buffer.from(providedHex.toLowerCase(), 'hex');
  const b = Buffer.from(expectedHex.toLowerCase(), 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Invalid HMAC-SHA256 signature' };
  }

  return { valid: true };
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
  status: 'processed' | 'already_processed' | 'ignored';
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

  // Strict idempotency by approved order ID
  const existing = await getDeliveryByOrderId(orderId);
  if (existing) {
    return {
      status: 'already_processed',
      message: `Order ${orderId} was already processed`,
      delivery: existing,
    };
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

  // High-resolution Certificate PDF WITHOUT watermark
  const certificatePdf = await generateCertificatePdf({
    name: buyerName,
    dateText: issuedDate,
    certificateNumber,
    modelId,
  });
  try {
    fs.writeFileSync(path.resolve(deliveryDir, 'certificate.pdf'), certificatePdf);
  } catch (err) {
    console.warn('[webhookHandler] Could not cache certificate.pdf to disk:', err);
  }

  const cleanBaseUrl = baseUrl.replace(/\/+$/, '');
  const certificatePdfUrl = `${cleanBaseUrl}/api/deliveries/${encodeURIComponent(orderId)}/certificate.pdf`;

  let credencialPdf: Buffer | undefined;
  let credencialPdfUrl: string | undefined;
  if (items.credencial) {
    credencialPdf = await generateCredencialPdf({
      name: buyerName,
      certificateNumber,
      aficionadoDesde,
      profileTitle,
      dateText: issuedDate,
    });
    try {
      fs.writeFileSync(path.resolve(deliveryDir, 'credencial.pdf'), credencialPdf);
    } catch (err) {
      console.warn('[webhookHandler] Could not cache credencial.pdf to disk:', err);
    }
    credencialPdfUrl = `${cleanBaseUrl}/api/deliveries/${encodeURIComponent(orderId)}/credencial.pdf`;
  }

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

  // Always send email delivery (never blocked by WhatsApp)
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
    certificatePdfUrl,
    credencialPdfUrl,
    wallpaperUrls,
    deliveryDir,
  });

  if (emailResult.status === 'error') {
    await recordAlert({
      type: 'email_error',
      orderId,
      message: 'Error al enviar correo con Resend',
      details: {
        error: emailResult.error,
        toEmail: targetEmail,
      },
    });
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

  // Pre-generate wallpaper 1 PNG (non-fatal cache)
  try {
    const wp1 = await generateBonusWallpaperPng({
      index: 1,
      name: buyerName,
      certificateNumber,
    });
    fs.writeFileSync(path.resolve(deliveryDir, 'wallpaper-1.png'), wp1);
  } catch (err) {
    console.warn('[webhookHandler] Could not pre-generate wallpaper 1:', err);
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
    resendId: emailResult.resendId,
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
