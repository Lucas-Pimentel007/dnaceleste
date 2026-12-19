import fs from 'fs';
import path from 'path';
import {
  DISCLAIMER_TEXT,
  SORTEO_PRIZE_TEXT,
  escapeHtml,
  getModelById,
  type ModelId,
  type PurchasedItems,
} from '../shared/constants.ts';

export interface EmailDeliveryInput {
  orderId: string;
  toEmail: string;
  buyerName: string;
  modelId: ModelId;
  certificateNumber: string;
  aficionadoDesde: string;
  issuedDate: string;
  items: PurchasedItems;
  raffleNumbers: string[];
  certificatePdf: Buffer;
  credencialPdf?: Buffer;
  certificatePdfUrl: string;
  credencialPdfUrl?: string;
  wallpaperUrls: string[];
  deliveryDir: string;
}

export interface EmailDeliveryResult {
  subject: string;
  status: 'sent' | 'queued_preview' | 'error';
  resendId?: string;
  error?: string;
  htmlPath: string;
}

export function buildDeliveryEmailHtml(input: EmailDeliveryInput): string {
  const model = getModelById(input.modelId);
  const safeName = escapeHtml(input.buyerName);
  const safeModel = escapeHtml(model.title);
  const safeNumber = escapeHtml(input.certificateNumber);
  const safeDesde = escapeHtml(input.aficionadoDesde);
  const safeDate = escapeHtml(input.issuedDate);

  const raffleBlock = input.items.chance10x
    ? `<div style="background:#0d2c5a;border:1px solid #d4a43a;border-radius:10px;padding:18px;margin:20px 0;">
        <p style="margin:0 0 6px;color:#f0c75e;font-size:13px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;">CHANCE TURBINADA 10X ACTIVADA</p>
        <p style="margin:0 0 10px;color:#f8fafc;font-size:15px;">¡Tus números de la suerte para el <strong>Sorteo Bicampeón</strong> (${escapeHtml(SORTEO_PRIZE_TEXT)}) fueron multiplicados por 10!</p>
        <p style="margin:0;color:#90d8f7;font-family:monospace;font-size:14px;line-height:1.7;">${input.raffleNumbers.map(escapeHtml).join(' · ')}</p>
      </div>`
    : `<div style="background:#0b2247;border:1px solid #26a9e0;border-radius:10px;padding:18px;margin:20px 0;">
        <p style="margin:0 0 6px;color:#66c9f0;font-size:13px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;">PARTICIPACIÓN EN EL SORTEO BICAMPEÓN</p>
        <p style="margin:0 0 8px;color:#f8fafc;font-size:15px;">Ya estás participando por la <strong>${escapeHtml(SORTEO_PRIZE_TEXT)}</strong> con tu número de la suerte:</p>
        <p style="margin:0;color:#f0c75e;font-family:monospace;font-size:16px;font-weight:700;">${escapeHtml(input.raffleNumbers[0] ?? 'SB-2026-0001')}</p>
      </div>`;

  const credencialBlock = input.items.credencial && input.credencialPdfUrl
    ? `<div style="background:#0b2247;border:1px solid #d4a43a;border-radius:10px;padding:16px;margin:16px 0;">
        <p style="margin:0 0 6px;color:#f0c75e;font-weight:700;font-size:15px;">Credencial Cementera incluida</p>
        <p style="margin:0 0 10px;color:#cbd5e1;font-size:14px;">Aficionado desde: <strong>${safeDesde}</strong> · Adjunta en PDF de alta calidad junto con tu certificado.</p>
        <a href="${escapeHtml(input.credencialPdfUrl)}" style="display:inline-block;background:#d4a43a;color:#061126;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:700;font-size:14px;">Descargar Credencial PDF</a>
      </div>`
    : '';

  const whatsappBlock = input.items.whatsapp
    ? `<p style="background:#08203e;border:1px solid #22c55e;border-radius:8px;padding:12px 16px;color:#dcfce7;font-size:14px;margin:16px 0;">
        <strong>Entrega prioritaria por WhatsApp activada:</strong> tu paquete también fue registrado para envío directo a tu WhatsApp.
      </p>`
    : '';

  const wallpapersHtml = input.wallpaperUrls
    .map(
      (url, i) =>
        `<a href="${escapeHtml(url)}" style="display:inline-block;margin:6px 8px 6px 0;background:#112a52;color:#f8fafc;border:1px solid #26a9e0;text-decoration:none;padding:9px 14px;border-radius:6px;font-size:13px;font-weight:600;">Wallpaper 0${i + 1} (1080×1920)</a>`
    )
    .join('');

  return `<!doctype html>
<html lang="es-MX">
<head>
  <meta charset="UTF-8" />
  <title>Tu certificado DNA Celeste está listo</title>
</head>
<body style="margin:0;padding:0;background:#040b18;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#f8fafc;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#040b18;padding:28px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#061126;border:1px solid #1e3a6d;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="background:linear-gradient(135deg,#061126 0%,#0b2859 60%,#0066ad 100%);padding:30px 28px;border-bottom:2px solid #d4a43a;">
              <p style="margin:0 0 6px;color:#f0c75e;font-size:12px;font-weight:700;letter-spacing:2px;">EDICIÓN BICAMPEÓN 2026</p>
              <h1 style="margin:0;color:#ffffff;font-size:28px;line-height:1.15;">¡Felicidades, ${safeName}!</h1>
              <p style="margin:10px 0 0;color:#dbeafe;font-size:15px;">Tu certificado personalizado <strong>DNA Celeste</strong> está listo en alta calidad y sin marca de agua.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px;">
              <p style="margin:0 0 14px;color:#e2e8f0;font-size:15px;line-height:1.6;">
                Aquí tienes tu <strong>Certificado de Cruzazulino de Corazón</strong> listo para imprimir, enmarcar o compartir con orgullo:
              </p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#0b1e3d;border-radius:10px;border:1px solid #1e3a6d;margin-bottom:18px;">
                <tr>
                  <td style="padding:14px 18px;font-size:14px;color:#cbd5e1;line-height:1.8;">
                    <strong>Modelo:</strong> ${safeModel}<br/>
                    <strong>Numeración exclusiva:</strong> <span style="font-family:monospace;color:#f0c75e;">Nº ${safeNumber}</span><br/>
                    <strong>Fecha de emisión:</strong> ${safeDate}
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 22px;">
                <a href="${escapeHtml(input.certificatePdfUrl)}" style="display:inline-block;background:#0077c8;color:#ffffff;text-decoration:none;padding:13px 24px;border-radius:8px;font-weight:700;font-size:15px;">Descargar Certificado PDF</a>
              </p>

              ${credencialBlock}
              ${whatsappBlock}
              ${raffleBlock}

              <div style="background:#091d3b;border:1px dashed #d4a43a;border-radius:10px;padding:18px;margin:22px 0;">
                <p style="margin:0 0 6px;color:#f0c75e;font-size:13px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;">BONO SECRETO REVELADO</p>
                <p style="margin:0 0 12px;color:#f8fafc;font-size:15px;">¡Gracias por ser parte de esta historia! Desbloqueaste el <strong>Pack exclusivo de 5 wallpapers del bicampeonato para celular (1080×1920)</strong> personalizados con tu nombre:</p>
                <div>${wallpapersHtml}</div>
              </div>

              <p style="margin:18px 0 0;color:#94a3b8;font-size:13px;line-height:1.6;">
                Si tienes cualquier duda con tu descarga, responde a este correo indicando tu número <strong style="color:#e2e8f0;">Nº ${safeNumber}</strong>.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#040b18;padding:18px 28px;border-top:1px solid #162c54;text-align:center;">
              <p style="margin:0;color:#94a3b8;font-size:12px;">${escapeHtml(DISCLAIMER_TEXT)}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendDeliveryEmail(
  input: EmailDeliveryInput
): Promise<EmailDeliveryResult> {
  const subject = 'Tu certificado DNA Celeste está listo 🏆';
  const html = buildDeliveryEmailHtml(input);
  const htmlPath = path.resolve(input.deliveryDir, 'email.html');
  try {
    fs.writeFileSync(htmlPath, html, 'utf8');
  } catch (err) {
    console.warn('[emailService] Could not write email preview HTML:', err);
  }

  const textLines = [
    `¡Felicidades, ${input.buyerName}!`,
    `Tu certificado DNA Celeste (${input.certificateNumber}) está listo sin marca de agua.`,
    `Descarga tu certificado PDF: ${input.certificatePdfUrl}`,
    input.credencialPdfUrl ? `Descarga tu Credencial Cementera PDF: ${input.credencialPdfUrl}` : '',
    input.items.chance10x
      ? `Chance Turbinada 10X activada. Tus números del Sorteo Bicampeón (${SORTEO_PRIZE_TEXT}): ${input.raffleNumbers.join(', ')}`
      : `Participas en el Sorteo Bicampeón (${SORTEO_PRIZE_TEXT}) con el número: ${input.raffleNumbers[0]}`,
    `Bono secreto revelado: 5 wallpapers 1080×1920 para celular:`,
    ...input.wallpaperUrls.map((u, i) => `  Wallpaper 0${i + 1}: ${u}`),
    '',
    DISCLAIMER_TEXT,
  ].filter(Boolean);

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.EMAIL_FROM?.trim() || 'DNA Celeste <certificados@tudominio.com>';

  if (!apiKey) {
    return {
      subject,
      status: 'queued_preview',
      htmlPath,
    };
  }

  try {
    const attachments: Array<{ filename: string; content: string }> = [
      {
        filename: `certificado-dna-celeste-${input.certificateNumber}.pdf`,
        content: input.certificatePdf.toString('base64'),
      },
    ];

    if (input.credencialPdf) {
      attachments.push({
        filename: `credencial-cementera-${input.certificateNumber}.pdf`,
        content: input.credencialPdf.toString('base64'),
      });
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [input.toEmail],
        subject,
        html,
        text: textLines.join('\n'),
        attachments,
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      const errBody = await res.text();
      return {
        subject,
        status: 'error',
        error: `Resend HTTP ${res.status}: ${errBody.slice(0, 300)}`,
        htmlPath,
      };
    }

    const data = (await res.json()) as { id?: string };
    return {
      subject,
      status: 'sent',
      resendId: data.id,
      htmlPath,
    };
  } catch (err) {
    return {
      subject,
      status: 'error',
      error: err instanceof Error ? err.message : 'Unknown email error',
      htmlPath,
    };
  }
}
