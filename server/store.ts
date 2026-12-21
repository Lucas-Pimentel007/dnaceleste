import fs from 'fs';
import os from 'os';
import path from 'path';
import { Pool } from 'pg';
import type { ModelId, PurchasedItems, QuizAnswers } from '../shared/constants.ts';

export interface SessionRecord {
  id: string;
  shortCode?: string;
  name: string;
  email?: string;
  quizAnswers: QuizAnswers;
  profileTitle: string;
  aficionadoDesde: string;
  certificateNumber: string;
  modelId: ModelId;
  trackingParams: Record<string, string>;
  whatsappPhone?: string;
  selectedBumps?: {
    whatsapp: boolean;
    credencial: boolean;
    chance10x: boolean;
    bundle: boolean;
  };
  createdAt: string;
  updatedAt: string;
  purchasedOrderId?: string;
}

export interface DeliveryRecord {
  orderId: string;
  sessionId: string | null;
  fallbackUsed: boolean;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string;
  modelId: ModelId;
  certificateNumber: string;
  aficionadoDesde: string;
  issuedDate: string;
  items: PurchasedItems;
  raffleTicketCount: number;
  raffleNumbers: string[];
  emailSubject: string;
  emailStatus: 'sent' | 'queued_preview' | 'error';
  brevoMessageId?: string;
  emailError?: string;
  whatsappStatus: 'not_purchased' | 'sent' | 'pending_manual' | 'failed';
  whatsappError?: string;
  certificatePdfUrl: string;
  credencialPdfUrl?: string;
  wallpaperUrls: string[];
  emailPreviewPath: string;
  createdAt: string;
}

export interface RaffleParticipantRecord {
  orderId: string;
  name: string;
  email: string;
  phone?: string;
  certificateNumber: string;
  ticketCount: number; // 1 base, 10 with Chance 10X or bundle
  raffleNumbers: string[];
  chance10x: boolean;
  createdAt: string;
}

export interface WhatsAppQueueRecord {
  orderId: string;
  phone: string;
  buyerName: string;
  buyerEmail: string;
  certificateNumber: string;
  certificatePdfUrl: string;
  credencialPdfUrl?: string;
  status: 'pending_manual' | 'sent' | 'failed';
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AlertLogEntry {
  id: string;
  type:
    | 'missing_session_fallback'
    | 'webhook_signature_rejected'
    | 'email_error'
    | 'whatsapp_pending_manual';
  orderId?: string;
  message: string;
  details: Record<string, unknown>;
  createdAt: string;
}

interface StoreShape {
  sessions: Record<string, SessionRecord>;
  deliveries: Record<string, DeliveryRecord>;
  raffleParticipants: Record<string, RaffleParticipantRecord>;
  whatsappQueue: Record<string, WhatsAppQueueRecord>;
  alerts: AlertLogEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
export const DELIVERIES_DIR = path.resolve(DATA_DIR, 'deliveries');

let pgPool: Pool | null = null;
let pgInitialized = false;
let pgRetryAfter = 0;

function getPgPool(): Pool | null {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) return null;
  if (!pgPool) {
    const isRemote =
      !/localhost|127\.0\.0\.1/i.test(databaseUrl) || /sslmode=require/i.test(databaseUrl);
    pgPool = new Pool({
      connectionString: databaseUrl,
      max: 5,
      connectionTimeoutMillis: 4000,
      idleTimeoutMillis: 15000,
      ...(isRemote ? { ssl: { rejectUnauthorized: false } } : {}),
    });
    pgPool.on('error', (err) => {
      console.error('[store] PostgreSQL idle pool error:', err.message);
    });
  }
  return pgPool;
}

export function isPostgresActive(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

async function ensurePgTables(): Promise<Pool | null> {
  const pool = getPgPool();
  if (!pool) return null;
  if (pgInitialized) return pool;
  if (Date.now() < pgRetryAfter) return null;

  try {
    await pool.query(`
    CREATE TABLE IF NOT EXISTS dna_sessions (
      id TEXT PRIMARY KEY,
      email_lower TEXT NOT NULL,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_dna_sessions_email ON dna_sessions (email_lower);
    CREATE INDEX IF NOT EXISTS idx_dna_sessions_shortcode ON dna_sessions ((payload->>'shortCode'));

    CREATE TABLE IF NOT EXISTS dna_deliveries (
      order_id TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS dna_raffle_participants (
      order_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      certificate_number TEXT NOT NULL,
      ticket_count INTEGER NOT NULL,
      raffle_numbers JSONB NOT NULL,
      chance_10x BOOLEAN NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS dna_whatsapp_queue (
      order_id TEXT PRIMARY KEY,
      phone TEXT NOT NULL,
      buyer_name TEXT NOT NULL,
      buyer_email TEXT NOT NULL,
      certificate_number TEXT NOT NULL,
      certificate_pdf_url TEXT NOT NULL,
      credencial_pdf_url TEXT,
      status TEXT NOT NULL,
      error TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS dna_alert_logs (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      order_id TEXT,
      message TEXT NOT NULL,
      details JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  pgInitialized = true;
  pgRetryAfter = 0;
  return pool;
  } catch (err) {
    pgRetryAfter = Date.now() + 15_000;
    console.error(
      '[store] Failed to initialize PostgreSQL tables, falling back to local/memory store:',
      err
    );
    return null;
  }
}

function ensureDirs(): boolean {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DELIVERIES_DIR)) {
      fs.mkdirSync(DELIVERIES_DIR, { recursive: true });
    }
    return true;
  } catch (err) {
    console.warn('[store] Data directory unavailable (read-only fs?), using memory store:', err);
    return false;
  }
}

let memoryStore: StoreShape | null = null;

function loadLocalStore(): StoreShape {
  if (memoryStore) return memoryStore;
  const dirOk = ensureDirs();
  if (dirOk) {
    try {
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as Partial<StoreShape>;
        memoryStore = {
          sessions: parsed.sessions ?? {},
          deliveries: parsed.deliveries ?? {},
          raffleParticipants: parsed.raffleParticipants ?? {},
          whatsappQueue: parsed.whatsappQueue ?? {},
          alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
        };
        return memoryStore;
      }
    } catch (err) {
      console.error('[store] Failed to read store.json, starting fresh in memory:', err);
    }
  }
  memoryStore = {
    sessions: {},
    deliveries: {},
    raffleParticipants: {},
    whatsappQueue: {},
    alerts: [],
  };
  return memoryStore;
}

function persistLocalStore(store: StoreShape): void {
  if (!ensureDirs()) return;
  try {
    const tmpPath = path.resolve(DATA_DIR, `store.${Date.now()}.tmp.json`);
    fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.warn('[store] Failed to persist store.json (keeping data in memory):', err);
  }
}

export async function createSession(record: SessionRecord): Promise<SessionRecord> {
  const pool = await ensurePgTables();
  if (pool) {
    try {
      await pool.query(
        `INSERT INTO dna_sessions (id, email_lower, payload, updated_at)
         VALUES ($1, $2, $3::jsonb, $4)
         ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at`,
        [record.id, (record.email || '').trim().toLowerCase(), JSON.stringify(record), record.updatedAt]
      );
      return record;
    } catch (err) {
      console.error('[store] PostgreSQL createSession error, using fallback:', err);
    }
  }

  const store = loadLocalStore();
  store.sessions[record.id] = record;
  persistLocalStore(store);
  return record;
}

export async function getSessionById(id: string): Promise<SessionRecord | undefined> {
  const pool = await ensurePgTables();
  if (pool) {
    try {
      const res = await pool.query(`SELECT payload FROM dna_sessions WHERE id = $1 LIMIT 1`, [id]);
      const found = res.rows[0]?.payload as SessionRecord | undefined;
      if (found) return found;
    } catch (err) {
      console.error('[store] PostgreSQL getSessionById error, using fallback:', err);
    }
  }
  return loadLocalStore().sessions[id];
}

export async function findSessionByShortCode(
  shortCode: string
): Promise<SessionRecord | undefined> {
  const normalized = shortCode.trim().toLowerCase();
  if (!normalized || !/^[a-z0-9]{6,30}$/.test(normalized)) return undefined;

  const pool = await ensurePgTables();
  if (pool) {
    try {
      const res = await pool.query(
        `SELECT payload FROM dna_sessions WHERE LOWER(payload->>'shortCode') = $1 ORDER BY updated_at DESC LIMIT 1`,
        [normalized]
      );
      const found = res.rows[0]?.payload as SessionRecord | undefined;
      if (found) return found;
    } catch (err) {
      console.error('[store] PostgreSQL findSessionByShortCode error, using fallback:', err);
    }
  }

  const matches = Object.values(loadLocalStore().sessions).filter(
    (s) => typeof s.shortCode === 'string' && s.shortCode.trim().toLowerCase() === normalized
  );
  if (matches.length === 0) return undefined;
  matches.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return matches[0];
}

export async function findLatestSessionByEmail(email: string): Promise<SessionRecord | undefined> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return undefined;

  const pool = await ensurePgTables();
  if (pool) {
    try {
      const res = await pool.query(
        `SELECT payload FROM dna_sessions WHERE email_lower = $1 ORDER BY updated_at DESC LIMIT 1`,
        [normalized]
      );
      const found = res.rows[0]?.payload as SessionRecord | undefined;
      if (found) return found;
    } catch (err) {
      console.error('[store] PostgreSQL findLatestSessionByEmail error, using fallback:', err);
    }
  }

  const matches = Object.values(loadLocalStore().sessions).filter(
    (s) => Boolean(s.email) && s.email!.trim().toLowerCase() === normalized
  );
  if (matches.length === 0) return undefined;
  matches.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return matches[0];
}

export async function updateSession(
  id: string,
  patch: Partial<
    Pick<SessionRecord, 'modelId' | 'whatsappPhone' | 'selectedBumps' | 'purchasedOrderId'>
  >
): Promise<SessionRecord | undefined> {
  const existing = await getSessionById(id);
  if (!existing) return undefined;
  const updated: SessionRecord = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  const pool = await ensurePgTables();
  if (pool) {
    try {
      await pool.query(
        `UPDATE dna_sessions SET payload = $2::jsonb, updated_at = $3 WHERE id = $1`,
        [id, JSON.stringify(updated), updated.updatedAt]
      );
      return updated;
    } catch (err) {
      console.error('[store] PostgreSQL updateSession error, using fallback:', err);
    }
  }

  const store = loadLocalStore();
  store.sessions[id] = updated;
  persistLocalStore(store);
  return updated;
}

export async function getDeliveryByOrderId(orderId: string): Promise<DeliveryRecord | undefined> {
  const pool = await ensurePgTables();
  if (pool) {
    try {
      const res = await pool.query(
        `SELECT payload FROM dna_deliveries WHERE order_id = $1 LIMIT 1`,
        [orderId]
      );
      const found = res.rows[0]?.payload as DeliveryRecord | undefined;
      if (found) return found;
    } catch (err) {
      console.error('[store] PostgreSQL getDeliveryByOrderId error, using fallback:', err);
    }
  }
  return loadLocalStore().deliveries[orderId];
}

export async function saveDelivery(delivery: DeliveryRecord): Promise<DeliveryRecord> {
  const pool = await ensurePgTables();
  if (pool) {
    try {
      await pool.query(
        `INSERT INTO dna_deliveries (order_id, payload, created_at)
         VALUES ($1, $2::jsonb, $3)
         ON CONFLICT (order_id) DO UPDATE
           SET payload = EXCLUDED.payload
           WHERE (dna_deliveries.payload->>'emailStatus') IS DISTINCT FROM 'sent'`,
        [delivery.orderId, JSON.stringify(delivery), delivery.createdAt]
      );
      return delivery;
    } catch (err) {
      console.error('[store] PostgreSQL saveDelivery error, using fallback:', err);
    }
  }

  const store = loadLocalStore();
  store.deliveries[delivery.orderId] = delivery;
  persistLocalStore(store);
  return delivery;
}

export async function saveRaffleParticipant(
  participant: RaffleParticipantRecord
): Promise<RaffleParticipantRecord> {
  const pool = await ensurePgTables();
  if (pool) {
    try {
      await pool.query(
        `INSERT INTO dna_raffle_participants
         (order_id, name, email, phone, certificate_number, ticket_count, raffle_numbers, chance_10x, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)
         ON CONFLICT (order_id) DO NOTHING`,
        [
          participant.orderId,
          participant.name,
          participant.email,
          participant.phone ?? null,
          participant.certificateNumber,
          participant.ticketCount,
          JSON.stringify(participant.raffleNumbers),
          participant.chance10x,
          participant.createdAt,
        ]
      );
      return participant;
    } catch (err) {
      console.error('[store] PostgreSQL saveRaffleParticipant error, using fallback:', err);
    }
  }

  const store = loadLocalStore();
  store.raffleParticipants[participant.orderId] = participant;
  persistLocalStore(store);
  return participant;
}

export async function saveWhatsAppQueueItem(
  item: WhatsAppQueueRecord
): Promise<WhatsAppQueueRecord> {
  const pool = await ensurePgTables();
  if (pool) {
    try {
      await pool.query(
        `INSERT INTO dna_whatsapp_queue
         (order_id, phone, buyer_name, buyer_email, certificate_number, certificate_pdf_url, credencial_pdf_url, status, error, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (order_id) DO UPDATE SET
           status = EXCLUDED.status,
           error = EXCLUDED.error,
           updated_at = EXCLUDED.updated_at`,
        [
          item.orderId,
          item.phone,
          item.buyerName,
          item.buyerEmail,
          item.certificateNumber,
          item.certificatePdfUrl,
          item.credencialPdfUrl ?? null,
          item.status,
          item.error ?? null,
          item.createdAt,
          item.updatedAt,
        ]
      );
      return item;
    } catch (err) {
      console.error('[store] PostgreSQL saveWhatsAppQueueItem error, using fallback:', err);
    }
  }

  const store = loadLocalStore();
  store.whatsappQueue[item.orderId] = item;
  persistLocalStore(store);
  return item;
}

export async function recordAlert(
  entry: Omit<AlertLogEntry, 'id' | 'createdAt'>
): Promise<AlertLogEntry> {
  const full: AlertLogEntry = {
    ...entry,
    id: `alt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };

  const pool = await ensurePgTables();
  if (pool) {
    try {
      await pool.query(
        `INSERT INTO dna_alert_logs (id, type, order_id, message, details, created_at)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
        [
          full.id,
          full.type,
          full.orderId ?? null,
          full.message,
          JSON.stringify(full.details),
          full.createdAt,
        ]
      );
      return full;
    } catch (err) {
      console.error('[store] PostgreSQL recordAlert error, using fallback:', err);
    }
  }

  const store = loadLocalStore();
  store.alerts.unshift(full);
  if (store.alerts.length > 200) {
    store.alerts.length = 200;
  }
  persistLocalStore(store);
  return full;
}

export async function listWhatsAppQueue(
  statusFilter?: 'pending' | 'pending_manual' | 'sent' | 'failed'
): Promise<WhatsAppQueueRecord[]> {
  const pool = await ensurePgTables();
  let records: WhatsAppQueueRecord[] | null = null;

  if (pool) {
    try {
      const res = await pool.query(
        `SELECT order_id, phone, buyer_name, buyer_email, certificate_number, certificate_pdf_url, credencial_pdf_url, status, error, created_at, updated_at
         FROM dna_whatsapp_queue ORDER BY created_at DESC LIMIT 200`
      );
      records = res.rows.map((r) => ({
        orderId: r.order_id,
        phone: r.phone,
        buyerName: r.buyer_name,
        buyerEmail: r.buyer_email,
        certificateNumber: r.certificate_number,
        certificatePdfUrl: r.certificate_pdf_url,
        credencialPdfUrl: r.credencial_pdf_url ?? undefined,
        status: r.status,
        error: r.error ?? undefined,
        createdAt: new Date(r.created_at).toISOString(),
        updatedAt: new Date(r.updated_at).toISOString(),
      }));
    } catch (err) {
      console.error('[store] PostgreSQL listWhatsAppQueue error, using fallback:', err);
    }
  }

  if (!records) {
    records = Object.values(loadLocalStore().whatsappQueue).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  if (!statusFilter) return records;
  if (statusFilter === 'pending') {
    return records.filter((r) => r.status === 'pending_manual' || r.status === 'failed');
  }
  return records.filter((r) => r.status === statusFilter);
}

export async function updateWhatsAppQueueStatus(
  orderId: string,
  status: WhatsAppQueueRecord['status'],
  error?: string
): Promise<WhatsAppQueueRecord | undefined> {
  const nowIso = new Date().toISOString();
  const pool = await ensurePgTables();

  if (pool) {
    try {
      const res = await pool.query(
        `UPDATE dna_whatsapp_queue
         SET status = $2, error = $3, updated_at = $4
         WHERE order_id = $1
         RETURNING order_id, phone, buyer_name, buyer_email, certificate_number, certificate_pdf_url, credencial_pdf_url, status, error, created_at, updated_at`,
        [orderId, status, error ?? null, nowIso]
      );
      const r = res.rows[0];
      if (!r) {
        // Fallback to local store if it wasn't saved in Postgres
        const localExisting = loadLocalStore().whatsappQueue[orderId];
        if (!localExisting) return undefined;
      } else {
        const delivery = await getDeliveryByOrderId(orderId);
        if (delivery) {
          await pool.query(`UPDATE dna_deliveries SET payload = $2::jsonb WHERE order_id = $1`, [
            orderId,
            JSON.stringify({ ...delivery, whatsappStatus: status, whatsappError: error }),
          ]);
        }
        return {
          orderId: r.order_id,
          phone: r.phone,
          buyerName: r.buyer_name,
          buyerEmail: r.buyer_email,
          certificateNumber: r.certificate_number,
          certificatePdfUrl: r.certificate_pdf_url,
          credencialPdfUrl: r.credencial_pdf_url ?? undefined,
          status: r.status,
          error: r.error ?? undefined,
          createdAt: new Date(r.created_at).toISOString(),
          updatedAt: new Date(r.updated_at).toISOString(),
        };
      }
    } catch (err) {
      console.error('[store] PostgreSQL updateWhatsAppQueueStatus error, using fallback:', err);
    }
  }

  const store = loadLocalStore();
  const existing = store.whatsappQueue[orderId];
  if (!existing) return undefined;
  const updated: WhatsAppQueueRecord = {
    ...existing,
    status,
    error,
    updatedAt: nowIso,
  };
  store.whatsappQueue[orderId] = updated;
  if (store.deliveries[orderId]) {
    store.deliveries[orderId] = {
      ...store.deliveries[orderId],
      whatsappStatus: status,
      whatsappError: error,
    };
  }
  persistLocalStore(store);
  return updated;
}

export async function listRaffleParticipants(): Promise<RaffleParticipantRecord[]> {
  const pool = await ensurePgTables();
  if (pool) {
    try {
      const res = await pool.query(
        `SELECT order_id, name, email, phone, certificate_number, ticket_count, raffle_numbers, chance_10x, created_at
         FROM dna_raffle_participants ORDER BY created_at DESC LIMIT 200`
      );
      return res.rows.map((r) => ({
        orderId: r.order_id,
        name: r.name,
        email: r.email,
        phone: r.phone ?? undefined,
        certificateNumber: r.certificate_number,
        ticketCount: r.ticket_count,
        raffleNumbers: r.raffle_numbers,
        chance10x: r.chance_10x,
        createdAt: new Date(r.created_at).toISOString(),
      }));
    } catch (err) {
      console.error('[store] PostgreSQL listRaffleParticipants error, using fallback:', err);
    }
  }
  return Object.values(loadLocalStore().raffleParticipants).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

export async function getOverview() {
  const pool = await ensurePgTables();
  if (pool) {
    try {
      const [sessionsRes, deliveriesRes, raffleRes, waRes, alertsRes] = await Promise.all([
        pool.query(`SELECT payload FROM dna_sessions ORDER BY updated_at DESC LIMIT 50`),
        pool.query(`SELECT payload FROM dna_deliveries ORDER BY created_at DESC LIMIT 50`),
        listRaffleParticipants(),
        listWhatsAppQueue(),
        pool.query(
          `SELECT id, type, order_id, message, details, created_at FROM dna_alert_logs ORDER BY created_at DESC LIMIT 50`
        ),
      ]);
      const sessionsCountRes = await pool.query(`SELECT COUNT(*)::int AS c FROM dna_sessions`);
      const deliveriesCountRes = await pool.query(`SELECT COUNT(*)::int AS c FROM dna_deliveries`);
      const raffleTicketsRes = await pool.query(
        `SELECT COALESCE(SUM(ticket_count), 0)::int AS t FROM dna_raffle_participants`
      );

      return {
        storageEngine: 'postgresql',
        sessionsCount: sessionsCountRes.rows[0]?.c ?? 0,
        deliveriesCount: deliveriesCountRes.rows[0]?.c ?? 0,
        raffleParticipantsCount: raffleRes.length,
        totalRaffleTickets: raffleTicketsRes.rows[0]?.t ?? 0,
        whatsappPendingCount: waRes.filter((w) => w.status !== 'sent').length,
        alertsCount: alertsRes.rowCount ?? 0,
        sessions: sessionsRes.rows.map((r) => r.payload as SessionRecord),
        deliveries: deliveriesRes.rows.map((r) => r.payload as DeliveryRecord),
        raffleParticipants: raffleRes.slice(0, 50),
        whatsappQueue: waRes.slice(0, 50),
        alerts: alertsRes.rows.map((r) => ({
          id: r.id,
          type: r.type,
          orderId: r.order_id ?? undefined,
          message: r.message,
          details: r.details,
          createdAt: new Date(r.created_at).toISOString(),
        })),
      };
    } catch (err) {
      console.error('[store] PostgreSQL getOverview error, using fallback:', err);
    }
  }

  const store = loadLocalStore();
  const sessions = Object.values(store.sessions)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 50);
  const deliveries = Object.values(store.deliveries)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 50);
  const raffleParticipants = Object.values(store.raffleParticipants).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  const whatsappQueue = Object.values(store.whatsappQueue).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  return {
    storageEngine: 'local_json',
    sessionsCount: Object.keys(store.sessions).length,
    deliveriesCount: Object.keys(store.deliveries).length,
    raffleParticipantsCount: raffleParticipants.length,
    totalRaffleTickets: raffleParticipants.reduce((sum, p) => sum + p.ticketCount, 0),
    whatsappPendingCount: whatsappQueue.filter((w) => w.status !== 'sent').length,
    alertsCount: store.alerts.length,
    sessions,
    deliveries,
    raffleParticipants: raffleParticipants.slice(0, 50),
    whatsappQueue: whatsappQueue.slice(0, 50),
    alerts: store.alerts.slice(0, 50),
  };
}

export function resolveSafeDeliveryDir(orderId: string): string {
  const sanitized = orderId.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!sanitized) {
    throw new Error('Invalid order ID');
  }
  const useTmpOnly = process.env.VERCEL === '1';
  if (!useTmpOnly) {
    const resolved = path.resolve(DELIVERIES_DIR, sanitized);
    if (!resolved.startsWith(DELIVERIES_DIR + path.sep)) {
      throw new Error('Unsafe path resolution');
    }
    try {
      if (!fs.existsSync(resolved)) {
        fs.mkdirSync(resolved, { recursive: true });
      }
      return resolved;
    } catch (err) {
      console.warn('[store] Falling back to tmpdir for delivery assets:', err);
    }
  }
  const tmpBase = path.resolve(os.tmpdir(), 'dna-celeste-deliveries');
  const tmpResolved = path.resolve(tmpBase, sanitized);
  if (!tmpResolved.startsWith(tmpBase + path.sep)) {
    throw new Error('Unsafe path resolution');
  }
  if (!fs.existsSync(tmpResolved)) {
    fs.mkdirSync(tmpResolved, { recursive: true });
  }
  return tmpResolved;
}
