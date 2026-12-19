import { DISCLAIMER_TEXT } from '../shared/constants.ts';

export interface WhatsAppDeliveryInput {
  orderId: string;
  phone: string;
  buyerName: string;
  certificateNumber: string;
  certificatePdfUrl: string;
  credencialPdfUrl?: string;
}

export interface WhatsAppDeliveryResult {
  status: 'sent' | 'pending_manual' | 'failed';
  error?: string;
  providerResponse?: string;
}

/**
 * Sends personalized certificate PDFs via WhatsApp when WHATSAPP_API_URL and
 * WHATSAPP_API_TOKEN are configured. If missing or unavailable, never blocks
 * delivery: caller records the order in the pending WhatsApp queue for manual send.
 */
export async function sendWhatsAppDelivery(
  input: WhatsAppDeliveryInput
): Promise<WhatsAppDeliveryResult> {
  const apiUrl = process.env.WHATSAPP_API_URL?.trim();
  const apiToken = process.env.WHATSAPP_API_TOKEN?.trim();

  if (!apiUrl || !apiToken) {
    return {
      status: 'pending_manual',
      error: 'WHATSAPP_API_URL o WHATSAPP_API_TOKEN no configurados',
    };
  }

  const normalizedPhone = input.phone.replace(/[^\d+]/g, '').trim();
  if (!normalizedPhone) {
    return {
      status: 'pending_manual',
      error: 'El pedido no incluye customer.phone válido',
    };
  }

  // Only allow https/http endpoints for outbound webhook/API calls
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(apiUrl);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      return {
        status: 'pending_manual',
        error: 'Protocolo inválido en WHATSAPP_API_URL',
      };
    }
  } catch {
    return {
      status: 'pending_manual',
      error: 'WHATSAPP_API_URL inválida',
    };
  }

  const documents = [
    {
      filename: `certificado-dna-celeste-${input.certificateNumber}.pdf`,
      url: input.certificatePdfUrl,
      caption: `¡Felicidades, ${input.buyerName}! Aquí está tu Certificado DNA Celeste (Nº ${input.certificateNumber}) sin marca de agua. ${DISCLAIMER_TEXT}`,
    },
  ];

  if (input.credencialPdfUrl) {
    documents.push({
      filename: `credencial-cementera-${input.certificateNumber}.pdf`,
      url: input.credencialPdfUrl,
      caption: `Tu Credencial Cementera (Nº ${input.certificateNumber}).`,
    });
  }

  try {
    const res = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        orderId: input.orderId,
        to: normalizedPhone,
        name: input.buyerName,
        certificateNumber: input.certificateNumber,
        message: `¡Hola ${input.buyerName}! Tu certificado DNA Celeste (Nº ${input.certificateNumber}) está listo en alta calidad.`,
        documents,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const text = await res.text();
    if (!res.ok) {
      return {
        status: 'failed',
        error: `WhatsApp API HTTP ${res.status}: ${text.slice(0, 240)}`,
      };
    }

    return {
      status: 'sent',
      providerResponse: text.slice(0, 240),
    };
  } catch (err) {
    return {
      status: 'failed',
      error: err instanceof Error ? err.message : 'Error de red en WhatsApp API',
    };
  }
}
