import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import {
  DISCLAIMER_TEXT,
  escapeXml,
  getModelById,
  type ModelId,
} from '../shared/constants.ts';
import { fetchAllowlistedAsset } from './assets.ts';

let cachedMascotCirclePng: Buffer | null = null;
let cachedMascotRoundedPng: Buffer | null = null;

async function getMascotCirclePng(badgeSize: number): Promise<Buffer> {
  if (cachedMascotCirclePng) return cachedMascotCirclePng;
  const mascotAsset = await fetchAllowlistedAsset('mascot');
  const circleMask = Buffer.from(
    `<svg width="${badgeSize}" height="${badgeSize}" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${badgeSize / 2}" cy="${badgeSize / 2}" r="${badgeSize / 2}" fill="#fff"/>
    </svg>`
  );
  cachedMascotCirclePng = await sharp(mascotAsset.buffer)
    .resize(badgeSize, badgeSize, { fit: 'cover' })
    .composite([{ input: circleMask, blend: 'dest-in' }])
    .png({ compressionLevel: 1 })
    .toBuffer();
  return cachedMascotCirclePng;
}

async function getMascotRoundedPng(mascotSize: number): Promise<Buffer> {
  if (cachedMascotRoundedPng) return cachedMascotRoundedPng;
  const mascotAsset = await fetchAllowlistedAsset('mascot');
  const roundedMascotMask = Buffer.from(
    `<svg width="${mascotSize}" height="${mascotSize}" xmlns="http://www.w3.org/2000/svg">
      <rect width="${mascotSize}" height="${mascotSize}" rx="28" ry="28" fill="#ffffff"/>
    </svg>`
  );
  cachedMascotRoundedPng = await sharp(mascotAsset.buffer)
    .resize(mascotSize, mascotSize, { fit: 'cover' })
    .composite([{ input: roundedMascotMask, blend: 'dest-in' }])
    .png({ compressionLevel: 1 })
    .toBuffer();
  return cachedMascotRoundedPng;
}

function computeFittedFontSize(
  text: string,
  maxWidthPx: number,
  maxFontPx: number,
  minFontPx: number
): number {
  // Approximate uppercase/mixed serif character width ratio ~0.62
  const charCount = Math.max(1, text.length);
  const estimated = maxWidthPx / (charCount * 0.59);
  return Math.max(minFontPx, Math.min(maxFontPx, Math.round(estimated)));
}

/**
 * Generates the final high-resolution printable Certificate PDF
 * WITHOUT watermark, drawing client name, date, and certificate number
 * directly into the exact blank zones of the selected template.
 */
export async function generateCertificatePdf(params: {
  name: string;
  dateText: string;
  certificateNumber: string;
  modelId: ModelId;
}): Promise<Buffer> {
  const model = getModelById(params.modelId);
  const asset = await fetchAllowlistedAsset(model.assetKey);

  const meta = await sharp(asset.buffer).metadata();
  const width = meta.width ?? 1536;
  const height = meta.height ?? 1024;

  const cleanName = params.name.trim().slice(0, 60) || 'Aficionado Celeste';
  const fullNumber = params.certificateNumber.startsWith('Nº ')
    ? params.certificateNumber
    : `Nº ${params.certificateNumber}`;

  const nameFontSize = computeFittedFontSize(
    cleanName,
    width * model.nameBox.maxWidth,
    width * model.nameBox.maxFontSize,
    width * model.nameBox.minFontSize
  );

  const dateFontSize = Math.round(width * model.dateBox.fontSize);
  const numFontSize = Math.round(width * model.numberBox.fontSize);

  const overlaySvg = `
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <!-- Clean parchment patches over preprinted underscore blanks -->
  <rect
    x="${Math.round(width * model.dateBox.patchX)}"
    y="${Math.round(height * model.dateBox.patchY)}"
    width="${Math.round(width * model.dateBox.patchW)}"
    height="${Math.round(height * model.dateBox.patchH)}"
    rx="4"
    fill="${model.dateBox.patchFill}"
    opacity="0.96"
  />
  <rect
    x="${Math.round(width * model.numberBox.patchX)}"
    y="${Math.round(height * model.numberBox.patchY)}"
    width="${Math.round(width * model.numberBox.patchW)}"
    height="${Math.round(height * model.numberBox.patchH)}"
    rx="4"
    fill="${model.numberBox.patchFill}"
    opacity="0.96"
  />

  <!-- Personalized client name centered in parchment banner -->
  <text
    x="${Math.round(width * model.nameBox.cx)}"
    y="${Math.round(height * model.nameBox.cy)}"
    text-anchor="middle"
    dominant-baseline="central"
    font-family="Georgia, 'Times New Roman', serif"
    font-weight="700"
    font-style="italic"
    font-size="${nameFontSize}"
    fill="${model.nameBox.color}"
    letter-spacing="0.5"
  >${escapeXml(cleanName)}</text>

  <!-- Emission date -->
  <text
    x="${Math.round(width * model.dateBox.cx)}"
    y="${Math.round(height * model.dateBox.cy)}"
    text-anchor="middle"
    dominant-baseline="central"
    font-family="'DejaVu Sans', Arial, sans-serif"
    font-weight="700"
    font-size="${dateFontSize}"
    fill="${model.dateBox.color}"
  >${escapeXml(params.dateText)}</text>

  <!-- Underline beneath emission date for authentic certificate look -->
  <line
    x1="${Math.round(width * (model.dateBox.patchX + 0.014))}"
    y1="${Math.round(height * (model.dateBox.cy + 0.019))}"
    x2="${Math.round(width * (model.dateBox.patchX + model.dateBox.patchW - 0.014))}"
    y2="${Math.round(height * (model.dateBox.cy + 0.019))}"
    stroke="#0b2247"
    stroke-width="2"
    opacity="0.45"
  />

  <!-- Certificate numbering -->
  <text
    x="${Math.round(width * model.numberBox.cx)}"
    y="${Math.round(height * model.numberBox.cy)}"
    text-anchor="middle"
    dominant-baseline="central"
    font-family="'DejaVu Sans Mono', 'Courier New', monospace"
    font-weight="700"
    font-size="${numFontSize}"
    fill="${model.numberBox.color}"
  >${escapeXml(fullNumber)}</text>
</svg>`;

  const jpgBuffer = await sharp(asset.buffer)
    .composite([{ input: Buffer.from(overlaySvg), top: 0, left: 0 }])
    .jpeg({ quality: 84, mozjpeg: false })
    .toBuffer();

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`Certificado DNA Celeste — ${cleanName}`);
  pdfDoc.setAuthor('DNA Celeste');
  pdfDoc.setSubject('Certificado Conmemorativo Edición Bicampeón 2026');

  // Landscape A4-proportioned high-resolution page matching 3:2 template ratio
  const pageWidth = 842; // pt (A4 landscape width)
  const pageHeight = Math.round((height / width) * pageWidth); // 561 pt
  const page = pdfDoc.addPage([pageWidth, pageHeight]);

  const embedded = await pdfDoc.embedJpg(jpgBuffer);
  page.drawImage(embedded, {
    x: 0,
    y: 0,
    width: pageWidth,
    height: pageHeight,
  });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}

/**
 * Generates the horizontal blue-and-gold Credencial Cementera PDF
 * using the provided friendly mascot/seal artwork (NO new AI art).
 */
export async function generateCredencialPdf(params: {
  name: string;
  certificateNumber: string;
  aficionadoDesde: string;
  profileTitle: string;
  dateText: string;
}): Promise<Buffer> {
  const width = 1280;
  const height = 800;

  const mascotSize = 310;
  const mascotPng = await getMascotRoundedPng(mascotSize);

  const cleanName = params.name.trim().slice(0, 42) || 'Aficionado Celeste';
  const nameSize = computeFittedFontSize(cleanName, 740, 56, 28);
  const fullNumber = params.certificateNumber.startsWith('Nº ')
    ? params.certificateNumber
    : `Nº ${params.certificateNumber}`;

  const cardSvg = `
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#051026"/>
      <stop offset="52%" stop-color="#0b2859"/>
      <stop offset="100%" stop-color="#0066ad"/>
    </linearGradient>
    <linearGradient id="gold" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#b8871f"/>
      <stop offset="50%" stop-color="#f7dc8d"/>
      <stop offset="100%" stop-color="#c9952a"/>
    </linearGradient>
    <linearGradient id="stripe" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#26a9e0" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#26a9e0" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <rect width="${width}" height="${height}" rx="42" fill="url(#bg)"/>
  <rect x="20" y="20" width="${width - 40}" height="${height - 40}" rx="30" fill="none" stroke="url(#gold)" stroke-width="5"/>
  <rect x="34" y="34" width="${width - 68}" height="${height - 68}" rx="22" fill="none" stroke="#66c9f0" stroke-opacity="0.35" stroke-width="2"/>

  <!-- Diagonal decorative stadium bands -->
  <polygon points="0,0 560,0 260,800 0,800" fill="url(#stripe)"/>
  <rect x="0" y="138" width="${width}" height="4" fill="url(#gold)" opacity="0.7"/>

  <!-- Top header -->
  <text x="72" y="92" font-family="'DejaVu Sans', Arial, sans-serif" font-weight="800" font-size="38" fill="#f7dc8d" letter-spacing="3">CREDENCIAL CEMENTERA</text>
  <text x="${width - 72}" y="90" text-anchor="end" font-family="'DejaVu Sans', Arial, sans-serif" font-weight="700" font-size="22" fill="#90d8f7" letter-spacing="2">DNA CELESTE · 2026</text>

  <!-- Mascot photo gold frame -->
  <rect x="64" y="202" width="${mascotSize + 16}" height="${mascotSize + 16}" rx="32" fill="#071936" stroke="url(#gold)" stroke-width="4"/>

  <!-- Holder details -->
  <text x="440" y="236" font-family="'DejaVu Sans', Arial, sans-serif" font-weight="700" font-size="20" fill="#90d8f7" letter-spacing="3">TITULAR</text>
  <text x="440" y="302" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="${nameSize}" fill="#ffffff">${escapeXml(cleanName)}</text>
  <line x1="440" y1="332" x2="1198" y2="332" stroke="url(#gold)" stroke-width="2" opacity="0.6"/>

  <text x="440" y="388" font-family="'DejaVu Sans', Arial, sans-serif" font-weight="700" font-size="18" fill="#90d8f7" letter-spacing="2.5">PERFIL IDENTITARIO</text>
  <text x="440" y="430" font-family="'DejaVu Sans', Arial, sans-serif" font-weight="700" font-size="32" fill="#f7dc8d">${escapeXml(params.profileTitle)}</text>

  <text x="440" y="494" font-family="'DejaVu Sans', Arial, sans-serif" font-weight="700" font-size="18" fill="#90d8f7" letter-spacing="2.5">AFICIONADO DESDE</text>
  <text x="440" y="534" font-family="'DejaVu Sans', Arial, sans-serif" font-weight="700" font-size="30" fill="#ffffff">${escapeXml(params.aficionadoDesde)}</text>

  <!-- Bottom credentials bar -->
  <rect x="64" y="582" width="${width - 128}" height="118" rx="18" fill="#041024" fill-opacity="0.72" stroke="#66c9f0" stroke-opacity="0.35" stroke-width="1.5"/>

  <text x="104" y="626" font-family="'DejaVu Sans', Arial, sans-serif" font-weight="700" font-size="16" fill="#90d8f7" letter-spacing="2">NUMERACIÓN EXCLUSIVA</text>
  <text x="104" y="670" font-family="'DejaVu Sans Mono', monospace" font-weight="700" font-size="30" fill="#f7dc8d">${escapeXml(fullNumber)}</text>

  <text x="${width - 104}" y="626" text-anchor="end" font-family="'DejaVu Sans', Arial, sans-serif" font-weight="700" font-size="16" fill="#90d8f7" letter-spacing="2">EMITIDA EL</text>
  <text x="${width - 104}" y="670" text-anchor="end" font-family="'DejaVu Sans Mono', monospace" font-weight="700" font-size="28" fill="#ffffff">${escapeXml(params.dateText)}</text>

  <!-- Independent commemorative disclaimer -->
  <text x="${width / 2}" y="746" text-anchor="middle" font-family="'DejaVu Sans', Arial, sans-serif" font-weight="500" font-size="18" fill="#cbd5e1" opacity="0.88">${escapeXml(DISCLAIMER_TEXT)}</text>
</svg>`;

  const finalPng = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 6, g: 17, b: 38, alpha: 1 },
    },
  })
    .composite([
      { input: Buffer.from(cardSvg), top: 0, left: 0 },
      { input: mascotPng, top: 210, left: 72 },
    ])
    .jpeg({ quality: 84, mozjpeg: false })
    .toBuffer();

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`Credencial Cementera — ${cleanName}`);
  pdfDoc.setAuthor('DNA Celeste');

  // CR80-proportioned landscape card PDF
  const page = pdfDoc.addPage([640, 400]);
  const embedded = await pdfDoc.embedJpg(finalPng);
  page.drawImage(embedded, { x: 0, y: 0, width: 640, height: 400 });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

const WALLPAPER_THEMES = [
  {
    headline: 'BICAMPEÓN 2026',
    tagline: 'LA MÁQUINA ES ETERNA',
    accent1: '#0066ad',
    accent2: '#051026',
    gold: '#f0c75e',
  },
  {
    headline: 'SOY CELESTE',
    tagline: 'CRUZAZULINO DE CORAZÓN',
    accent1: '#0d3f7d',
    accent2: '#040b18',
    gold: '#f7dc8d',
  },
  {
    headline: 'ORGULLO AZUL',
    tagline: 'EN LA VICTORIA O LA DERROTA',
    accent1: '#0077c8',
    accent2: '#06142e',
    gold: '#e5b94c',
  },
  {
    headline: 'DNA CELESTE',
    tagline: 'SANGRE DE CAMPEÓN',
    accent1: '#092d5c',
    accent2: '#030916',
    gold: '#f0c75e',
  },
  {
    headline: 'VAMOS MÁQUINA',
    tagline: 'EDICIÓN CONMEMORATIVA 2026',
    accent1: '#155091',
    accent2: '#050e20',
    gold: '#ffd977',
  },
];

/**
 * Generates one of the 5 secret bonus mobile wallpapers delivered via email.
 * Uses SVG viewBox 1080x1920 scaled to crisp 720x1280 palette PNG (~85 KB each)
 * so all 5 attachments build fast and upload to Brevo well under webhook timeouts.
 */
export async function generateBonusWallpaperPng(params: {
  index: number; // 1..5
  name: string;
  certificateNumber: string;
}): Promise<Buffer> {
  const safeIdx = Math.max(1, Math.min(5, Math.floor(params.index))) - 1;
  const theme = WALLPAPER_THEMES[safeIdx];
  const width = 720;
  const height = 1280;
  const badgeSize = 280;

  const mascotCircle = await getMascotCirclePng(badgeSize);

  const cleanName = params.name.trim().slice(0, 32) || 'Aficionado Celeste';
  const svg = `
<svg width="${width}" height="${height}" viewBox="0 0 1080 1920" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="wbg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.accent2}"/>
      <stop offset="50%" stop-color="${theme.accent1}"/>
      <stop offset="100%" stop-color="${theme.accent2}"/>
    </linearGradient>
    <linearGradient id="wgold" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#b8871f"/>
      <stop offset="50%" stop-color="${theme.gold}"/>
      <stop offset="100%" stop-color="#b8871f"/>
    </linearGradient>
  </defs>
  <rect width="1080" height="1920" fill="url(#wbg)"/>
  <rect x="44" y="44" width="992" height="1832" rx="40" fill="none" stroke="url(#wgold)" stroke-width="4" opacity="0.72"/>
  <rect x="64" y="64" width="952" height="1792" rx="30" fill="none" stroke="#66c9f0" stroke-width="2" opacity="0.32"/>

  <!-- Geometric stadium rays -->
  <polygon points="0,340 1080,0 1080,240 0,580" fill="#26a9e0" opacity="0.14"/>
  <polygon points="0,1460 1080,1120 1080,1360 0,1700" fill="${theme.gold}" opacity="0.10"/>

  <!-- Gold ring behind mascot -->
  <circle cx="540" cy="860" r="230" fill="#041024" stroke="url(#wgold)" stroke-width="8"/>

  <text x="540" y="340" text-anchor="middle" font-family="'DejaVu Sans', Arial, sans-serif" font-weight="700" font-size="30" fill="#90d8f7" letter-spacing="8">WALLPAPER 0${safeIdx + 1} / 05</text>
  <text x="540" y="458" text-anchor="middle" font-family="'DejaVu Sans', Arial, sans-serif" font-weight="800" font-size="94" fill="#ffffff" letter-spacing="4">${escapeXml(theme.headline)}</text>
  <text x="540" y="534" text-anchor="middle" font-family="'DejaVu Sans', Arial, sans-serif" font-weight="700" font-size="32" fill="${theme.gold}" letter-spacing="6">${escapeXml(theme.tagline)}</text>

  <text x="540" y="1280" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-style="italic" font-size="54" fill="#ffffff">${escapeXml(cleanName)}</text>
  <line x1="280" y1="1324" x2="800" y2="1324" stroke="url(#wgold)" stroke-width="3"/>
  <text x="540" y="1394" text-anchor="middle" font-family="'DejaVu Sans Mono', monospace" font-weight="700" font-size="34" fill="${theme.gold}">Nº ${escapeXml(params.certificateNumber)}</text>

  <text x="540" y="1770" text-anchor="middle" font-family="'DejaVu Sans', Arial, sans-serif" font-weight="500" font-size="22" fill="#cbd5e1" opacity="0.8">${escapeXml(DISCLAIMER_TEXT)}</text>
</svg>`;

  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 6, g: 17, b: 38, alpha: 1 },
    },
  })
    .composite([
      { input: Buffer.from(svg), top: 0, left: 0 },
      {
        input: mascotCircle,
        top: Math.round(height * (860 / 1920) - badgeSize / 2),
        left: Math.round(width / 2 - badgeSize / 2),
      },
    ])
    .png({ compressionLevel: 4, palette: true, colors: 96, effort: 1 })
    .toBuffer();
}
