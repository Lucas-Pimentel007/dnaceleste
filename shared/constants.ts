export const DISCLAIMER_TEXT = 'Producto conmemorativo independiente, sin valor oficial';

export const SORTEO_PRIZE_TEXT =
  'camiseta oficial del Cruz Azul + vaso térmico + taza + llavero';

export const DEFAULT_CHECKOUT_URL = 'https://pay.cakto.com.br/392vquc_1499806';
export const DEFAULT_HOTMART_CHECKOUT_URL = 'https://pay.hotmart.com/F109106408R';

export type CheckoutProvider = 'cakto' | 'hotmart';

export interface CheckoutConfig {
  provider: CheckoutProvider;
  checkoutUrl: string;
  priceUsd: number;
  anchorPriceUsd: number;
  discountPercent: number;
}

export const CHECKOUT_PRICING: Record<CheckoutProvider, CheckoutConfig> = {
  cakto: {
    provider: 'cakto',
    checkoutUrl: DEFAULT_CHECKOUT_URL,
    priceUsd: 4.9,
    anchorPriceUsd: 24.5,
    discountPercent: 80,
  },
  hotmart: {
    provider: 'hotmart',
    checkoutUrl: DEFAULT_HOTMART_CHECKOUT_URL,
    priceUsd: 7.0,
    anchorPriceUsd: 35.0,
    discountPercent: 80,
  },
};

export function getCheckoutProvider(raw?: string | null): CheckoutProvider {
  return (raw || '').trim().toLowerCase() === 'hotmart' ? 'hotmart' : 'cakto';
}

/**
 * Ensures a checkout URL is a valid absolute http(s) URL.
 * Falls back safely if an env var is missing, malformed, or accidentally contains a non-URL value.
 */
export function resolveValidCheckoutUrl(raw: unknown, fallbackUrl: string): string {
  if (typeof raw !== 'string') return fallbackUrl;
  const trimmed = raw.trim();
  if (!trimmed) return fallbackUrl;
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      parsed.hostname.length > 0 &&
      parsed.hostname.includes('.')
    ) {
      return parsed.toString();
    }
  } catch {
    // Fall through to safe default
  }
  return fallbackUrl;
}

export const TRACKING_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'sck',
  'fbc',
  'fbp',
] as const;

export const ASSET_URLS = {
  hero: 'https://i.ibb.co/Yq3bxsv/FILE-5.webp',
  quizPain: 'https://i.ibb.co/xqWpZ5TV/FILE-1.webp',
  quizGlory: 'https://i.ibb.co/B56XxZdR/FILE.webp',
  mascot: 'https://i.ibb.co/FtTRccQ/FILE-4.webp',
  model01: 'https://i.ibb.co/k2LtWt6q/FILE.webp',
  model02: 'https://i.ibb.co/9mR2tvsT/FILE-2.webp',
  model03: 'https://i.ibb.co/xK4LZgTF/FILE-3.webp',
  model04: 'https://i.ibb.co/Z1GD58Ys/FILE-1.webp',
  raffleShirt: 'https://i.ibb.co/SXmXL4Nx/FILE-6.webp',
  raffleCup: 'https://i.ibb.co/tp0q1qYq/FILE-7.webp',
} as const;

export type AssetKey = keyof typeof ASSET_URLS;

/** Optimized self-hosted WebP assets served directly from /public/images */
export const LOCAL_ASSET_URLS = {
  hero: '/images/hero.webp',
  quizQ1: '/images/quiz-q1.webp',
  quizPain: '/images/quiz-pain.webp',
  quizGlory: '/images/quiz-glory.webp',
  mascot: '/images/mascot.webp',
  model01: '/images/model-01.webp',
  model02: '/images/model-02.webp',
  model03: '/images/model-03.webp',
  model04: '/images/model-04.webp',
  raffleShirt: '/images/raffle-shirt.webp',
  raffleCup: '/images/raffle-cup.webp',
  goalkeeper: '/images/goalkeeper.webp',
} as const;

export function getProxyAssetUrl(key: AssetKey): string {
  return `/api/assets/image/${key}`;
}

export const CAKTO_PRODUCTS = {
  main: {
    id: 'eba7d173-9525-493f-be31-fac966ac91b3',
    name: 'Certificado DNA Celeste — Edición Bicampeón 2026',
    priceUsd: 4.9,
    anchorPriceUsd: 24.5,
  },
  whatsapp: {
    id: 'fa17edc0-6326-421a-b5f4-d487b2290655',
    name: 'Entrega por WhatsApp',
    priceUsd: 2.9,
  },
  credencial: {
    id: 'cd6f0043-633d-4472-8a9d-3e6d23e1405f',
    name: 'Credencial Cementera',
    priceUsd: 4.9,
  },
  chance10x: {
    id: '5463bc5a-df6e-4407-9b9a-dc0c622e1b33',
    name: 'Chance Turbinada 10X',
    description:
      'Multiplica por 10 tus números de la suerte en el Sorteo Bicampeón (1 de enero de 2027): camiseta oficial del Cruz Azul + vaso térmico + taza + llavero.',
    priceUsd: 6.9,
  },
  bundle: {
    id: '54cc44b9-0e30-4da0-a699-58b71c0fe45e',
    name: '¡Llévate todo!',
    priceUsd: 9.9,
    separateTotalUsd: 14.7,
    savingsUsd: 4.8,
  },
} as const;

export type ModelId = 'bicampeon-2026' | 'cementero-corazon' | 'maquina-eterna' | 'orgullo-celeste';

export interface CertificateLayoutSpec {
  id: ModelId;
  code: string;
  title: string;
  subtitle: string;
  description: string;
  assetKey: AssetKey;
  imageUrl: string;
  /** Normalized coordinates (0..1) on the 1536x1024 template */
  nameBox: {
    cx: number;
    cy: number;
    maxWidth: number;
    maxFontSize: number; // relative to image width
    minFontSize: number;
    color: string;
  };
  dateBox: {
    cx: number;
    cy: number;
    patchX: number;
    patchY: number;
    patchW: number;
    patchH: number;
    patchFill: string;
    fontSize: number;
    color: string;
  };
  numberBox: {
    cx: number;
    cy: number;
    patchX: number;
    patchY: number;
    patchW: number;
    patchH: number;
    patchFill: string;
    fontSize: number;
    color: string;
    fullLabel: boolean; // true = rewrite full "Nº DC-2026-XXXXXX"
  };
}

export const CERTIFICATE_MODELS: CertificateLayoutSpec[] = [
  {
    id: 'bicampeon-2026',
    code: '01',
    title: 'Bicampeón 2026',
    subtitle: 'Edición Estadio y Trofeo',
    description: 'Estadio iluminado, trofeo dorado y la energía histórica del bicampeonato.',
    assetKey: 'model01',
    imageUrl: ASSET_URLS.model01,
    nameBox: {
      cx: 0.5,
      cy: 0.583,
      maxWidth: 0.56,
      maxFontSize: 0.046,
      minFontSize: 0.02,
      color: '#071b3d',
    },
    dateBox: {
      cx: 0.195,
      cy: 0.855,
      patchX: 0.11,
      patchY: 0.832,
      patchW: 0.172,
      patchH: 0.042,
      patchFill: '#f7efd9',
      fontSize: 0.017,
      color: '#0b2247',
    },
    numberBox: {
      cx: 0.808,
      cy: 0.864,
      patchX: 0.722,
      patchY: 0.844,
      patchW: 0.178,
      patchH: 0.036,
      patchFill: '#f8f0dc',
      fontSize: 0.0155,
      color: '#0b2247',
      fullLabel: true,
    },
  },
  {
    id: 'cementero-corazon',
    code: '02',
    title: 'Cementero de Corazón',
    subtitle: '¡Soy Celeste!',
    description: 'Las cualidades comprobadas del verdadero aficionado con diseño vibrante.',
    assetKey: 'model02',
    imageUrl: ASSET_URLS.model02,
    nameBox: {
      cx: 0.5,
      cy: 0.402,
      maxWidth: 0.39,
      maxFontSize: 0.038,
      minFontSize: 0.018,
      color: '#061c3f',
    },
    dateBox: {
      cx: 0.181,
      cy: 0.875,
      patchX: 0.088,
      patchY: 0.849,
      patchW: 0.186,
      patchH: 0.046,
      patchFill: '#f7eed6',
      fontSize: 0.017,
      color: '#0b2247',
    },
    numberBox: {
      cx: 0.834,
      cy: 0.831,
      patchX: 0.742,
      patchY: 0.812,
      patchW: 0.184,
      patchH: 0.035,
      patchFill: '#faf3e0',
      fontSize: 0.015,
      color: '#0b2247',
      fullLabel: true,
    },
  },
  {
    id: 'maquina-eterna',
    code: '03',
    title: 'La Máquina Eterna',
    subtitle: '¡Vamos, Máquina!',
    description: 'Una pasión que pasa de generación en generación con vista a la tribuna celeste.',
    assetKey: 'model03',
    imageUrl: ASSET_URLS.model03,
    nameBox: {
      cx: 0.5,
      cy: 0.466,
      maxWidth: 0.43,
      maxFontSize: 0.042,
      minFontSize: 0.019,
      color: '#061a3b',
    },
    dateBox: {
      cx: 0.295,
      cy: 0.793,
      patchX: 0.205,
      patchY: 0.77,
      patchW: 0.178,
      patchH: 0.042,
      patchFill: '#f4ebd2',
      fontSize: 0.0165,
      color: '#0b2247',
    },
    numberBox: {
      cx: 0.295,
      cy: 0.838,
      patchX: 0.208,
      patchY: 0.818,
      patchW: 0.174,
      patchH: 0.036,
      patchFill: '#f4ebd2',
      fontSize: 0.0145,
      color: '#0b2247',
      fullLabel: true,
    },
  },
  {
    id: 'orgullo-celeste',
    code: '04',
    title: 'Orgullo Celeste',
    subtitle: 'Edición Clásica de Colección',
    description: 'Marco dorado solemne y listones azul celeste ideal para enmarcar.',
    assetKey: 'model04',
    imageUrl: ASSET_URLS.model04,
    nameBox: {
      cx: 0.5,
      cy: 0.493,
      maxWidth: 0.53,
      maxFontSize: 0.046,
      minFontSize: 0.02,
      color: '#071b3d',
    },
    dateBox: {
      cx: 0.188,
      cy: 0.824,
      patchX: 0.092,
      patchY: 0.801,
      patchW: 0.192,
      patchH: 0.046,
      patchFill: '#f7efd9',
      fontSize: 0.017,
      color: '#0b2247',
    },
    numberBox: {
      cx: 0.79,
      cy: 0.824,
      patchX: 0.695,
      patchY: 0.802,
      patchW: 0.19,
      patchH: 0.042,
      patchFill: '#f7efd9',
      fontSize: 0.0155,
      color: '#0b2247',
      fullLabel: true,
    },
  },
];

export type P1Answer =
  | 'herencia_padres'
  | 'herencia_abuelos'
  | 'eleccion_infancia'
  | 'nueva_era';

export type P2Answer =
  | 'orgullo_pecho'
  | 'tradicion_familia'
  | 'emocion_inexplicable'
  | 'victoria_derrota';

export type P3Answer =
  | 'en_estadio'
  | 'con_familia'
  | 'con_amigos'
  | 'llorando_alegria';

export interface QuizAnswers {
  p1: P1Answer;
  p2: P2Answer;
  p3: P3Answer;
}

export interface QuizOption<T extends string> {
  value: T;
  label: string;
  toast: string;
}

export const QUIZ_P1_OPTIONS: QuizOption<P1Answer>[] = [
  {
    value: 'herencia_padres',
    label: 'Por herencia de mi papá o mamá',
    toast: 'Logro desbloqueado: Sangre Celeste',
  },
  {
    value: 'herencia_abuelos',
    label: 'Por tradición de mis abuelos',
    toast: 'Logro desbloqueado: Legado Eterno',
  },
  {
    value: 'eleccion_infancia',
    label: 'Lo elegí yo mismo desde niño',
    toast: 'Logro desbloqueado: Fiel por Elección',
  },
  {
    value: 'nueva_era',
    label: 'Pasión reciente, por el bicampeonato',
    toast: 'Logro desbloqueado: Generación Campeona',
  },
];

export const QUIZ_P2_OPTIONS: QuizOption<P2Answer>[] = [
  {
    value: 'orgullo_pecho',
    label: 'Un orgullo que llevo en el pecho',
    toast: 'Logro desbloqueado: Pecho Azul',
  },
  {
    value: 'tradicion_familia',
    label: 'Una tradición que une a mi familia',
    toast: 'Logro desbloqueado: Familia Cementera',
  },
  {
    value: 'emocion_inexplicable',
    label: 'Una emoción que no se puede explicar',
    toast: 'Logro desbloqueado: Corazón que Late Celeste',
  },
  {
    value: 'victoria_derrota',
    label: 'Estar siempre, en la victoria o en la derrota',
    toast: 'Logro desbloqueado: Lealtad Inquebrantable',
  },
];

export const QUIZ_P3_OPTIONS: QuizOption<P3Answer>[] = [
  {
    value: 'en_estadio',
    label: 'En el estadio alentando hasta el final',
    toast: 'Logro desbloqueado: Testigo de la Gloria',
  },
  {
    value: 'con_familia',
    label: 'Con mi familia celebrando juntos',
    toast: 'Logro desbloqueado: Abrazo de Campeón',
  },
  {
    value: 'con_amigos',
    label: 'Con amigos gritando cada gol',
    toast: 'Logro desbloqueado: Fiesta Celeste',
  },
  {
    value: 'llorando_alegria',
    label: 'Llorando de alegría frente a la pantalla',
    toast: 'Logro desbloqueado: Lágrimas de Bicampeón',
  },
];

export interface FanProfile {
  p1: P1Answer;
  title: string;
  aficionadoDesde: string;
  recommendedModelId: ModelId;
  summary: (answers: QuizAnswers) => string;
}

const P2_TEXT: Record<P2Answer, string> = {
  orgullo_pecho: 'un orgullo que se lleva en el pecho cada día',
  tradicion_familia: 'una tradición familiar que nunca se apaga',
  emocion_inexplicable: 'una emoción imposible de explicar con palabras',
  victoria_derrota: 'una lealtad firme en las buenas y en las malas',
};

const P3_TEXT: Record<P3Answer, string> = {
  en_estadio: 'alentando desde el estadio',
  con_familia: 'abrazando a tu familia',
  con_amigos: 'gritando cada gol con tus amigos',
  llorando_alegria: 'llorando de pura alegría',
};

export const PROFILE_BY_P1: Record<P1Answer, FanProfile> = {
  herencia_padres: {
    p1: 'herencia_padres',
    title: 'Cementero de Cuna',
    aficionadoDesde: 'Herencia familiar',
    recommendedModelId: 'cementero-corazon',
    summary: (a) =>
      `Tu pasión nació en casa gracias a tus padres y hoy vive como ${P2_TEXT[a.p2]}. Cuando llegó la final del bicampeonato contra Chivas, estuviste ${P3_TEXT[a.p3]}, honrando la historia celeste.`,
  },
  herencia_abuelos: {
    p1: 'herencia_abuelos',
    title: 'Cementero de Generaciones',
    aficionadoDesde: 'Tradición de generaciones',
    recommendedModelId: 'orgullo-celeste',
    summary: (a) =>
      `Llevas el legado de tus abuelos en cada partido. Para ti el Cruz Azul es ${P2_TEXT[a.p2]}, y celebraste el bicampeonato ${P3_TEXT[a.p3]} como manda la tradición.`,
  },
  eleccion_infancia: {
    p1: 'eleccion_infancia',
    title: 'Cementero de Corazón',
    aficionadoDesde: 'Desde la infancia',
    recommendedModelId: 'cementero-corazon',
    summary: (a) =>
      `Tú mismo elegiste estos colores desde niño y jamás te bajaste del barco. Hoy sientes al club como ${P2_TEXT[a.p2]}, y viviste la final contra Chivas ${P3_TEXT[a.p3]}.`,
  },
  nueva_era: {
    p1: 'nueva_era',
    title: 'Cementero de la Nueva Era',
    aficionadoDesde: 'Nueva Era Bicampeón',
    recommendedModelId: 'bicampeon-2026',
    summary: (a) =>
      `El bicampeonato encendió en ti una pasión imparable. Vives La Máquina como ${P2_TEXT[a.p2]}, y te sumaste a esta historia ${P3_TEXT[a.p3]} en la final contra Chivas.`,
  },
};

export function getAficionadoDesde(p1?: P1Answer | null): string {
  if (!p1) return 'Herencia familiar';
  return PROFILE_BY_P1[p1]?.aficionadoDesde ?? 'Herencia familiar';
}

export function getRecommendedModelId(p1?: P1Answer | null): ModelId {
  if (!p1) return 'cementero-corazon';
  return PROFILE_BY_P1[p1]?.recommendedModelId ?? 'cementero-corazon';
}

export function getModelById(modelId?: string | null): CertificateLayoutSpec {
  const found = CERTIFICATE_MODELS.find((m) => m.id === modelId);
  return found ?? CERTIFICATE_MODELS[0];
}

export function formatUsd(amount: number): string {
  return `US$ ${amount.toFixed(2).replace('.', ',')}`;
}

export function formatDateEsMx(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function generateCertificateNumber(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `DC-2026-${num}`;
}

export function generateSessionShortCode(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const length = 16;
  let suffix = '';
  const gCrypto = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (gCrypto && typeof gCrypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(length);
    gCrypto.getRandomValues(bytes);
    for (let i = 0; i < length; i++) {
      suffix += chars[bytes[i] % chars.length];
    }
  } else {
    for (let i = 0; i < length; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  // 18 chars total, strictly lowercase alphanumeric, zero underscores or hyphens
  return `dc${suffix}`;
}

export function buildCheckoutUrl(
  baseCheckoutUrl: string,
  sessionId: string,
  trackingParams: Record<string, string>
): string {
  const safeBase = resolveValidCheckoutUrl(baseCheckoutUrl, DEFAULT_CHECKOUT_URL);
  const url = new URL(safeBase);
  for (const [rawKey, rawValue] of Object.entries(trackingParams)) {
    const key = rawKey.trim();
    const value = typeof rawValue === 'string' ? rawValue.trim() : '';
    if (key.length > 0 && value.length > 0 && !url.searchParams.has(key)) {
      url.searchParams.set(key, value);
    }
  }
  url.searchParams.set('callback', sessionId);
  return url.toString();
}

export function buildCheckoutUrlForProvider(
  provider: CheckoutProvider,
  baseCheckoutUrl: string,
  sessionId: string,
  sessionShortCode: string,
  trackingParams: Record<string, string>
): string {
  if (provider !== 'hotmart') {
    return buildCheckoutUrl(baseCheckoutUrl, sessionId, trackingParams);
  }
  const safeBase = resolveValidCheckoutUrl(baseCheckoutUrl, DEFAULT_HOTMART_CHECKOUT_URL);
  const url = new URL(safeBase);
  for (const [rawKey, rawValue] of Object.entries(trackingParams)) {
    const key = rawKey.trim();
    const value = typeof rawValue === 'string' ? rawValue.trim() : '';
    if (key.length > 0 && value.length > 0 && !url.searchParams.has(key)) {
      url.searchParams.set(key, value);
    }
  }
  // Pass short alphanumeric session code (max 30 chars, no underscores) in free Hotmart param `xcod`
  // without overwriting LowTrack/Meta tracking params (`utm_*`, `sck`, `fbc`, `fbp`).
  const safeCode = (sessionShortCode || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 30);
  if (safeCode.length > 0) {
    url.searchParams.set('xcod', safeCode);
  }
  return url.toString();
}

export function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(str: string): string {
  return escapeHtml(str);
}

export interface PurchasedItems {
  main: boolean;
  whatsapp: boolean;
  credencial: boolean;
  chance10x: boolean;
  bundle: boolean;
}

export function resolvePurchasedItemsFromProductIds(productIds: string[]): PurchasedItems {
  const set = new Set(productIds.filter(Boolean));
  const bundle = set.has(CAKTO_PRODUCTS.bundle.id);
  return {
    main: set.has(CAKTO_PRODUCTS.main.id) || bundle || set.size > 0,
    whatsapp: bundle || set.has(CAKTO_PRODUCTS.whatsapp.id),
    credencial: bundle || set.has(CAKTO_PRODUCTS.credencial.id),
    chance10x: bundle || set.has(CAKTO_PRODUCTS.chance10x.id),
    bundle,
  };
}
