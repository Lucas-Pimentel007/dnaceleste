import { useState, useEffect } from 'react';
import {
  X,
  FileText,
  Mail,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ExternalLink,
  MessageCircle,
  Trophy,
} from 'lucide-react';
import type {
  DeliveryRecord,
  AlertLogEntry,
  RaffleParticipantRecord,
  SessionRecord,
  WhatsAppQueueRecord,
} from '../../server/store';

interface TestConsoleDrawerProps {
  open: boolean;
  onClose: () => void;
  activeSessionId: string | null;
  activeName: string;
  activeEmail: string;
}

interface OverviewResponse {
  storageEngine: string;
  sessionsCount: number;
  deliveriesCount: number;
  raffleParticipantsCount: number;
  totalRaffleTickets: number;
  whatsappPendingCount: number;
  alertsCount: number;
  sessions: SessionRecord[];
  deliveries: DeliveryRecord[];
  raffleParticipants: RaffleParticipantRecord[];
  whatsappQueue: WhatsAppQueueRecord[];
  alerts: AlertLogEntry[];
}

export function TestConsoleDrawer({
  open,
  onClose,
  activeSessionId,
  activeName,
  activeEmail,
}: TestConsoleDrawerProps) {
  const [phone, setPhone] = useState('+525512345678');
  const [includeWhatsapp, setIncludeWhatsapp] = useState(true);
  const [includeCredencial, setIncludeCredencial] = useState(true);
  const [includeChance10x, setIncludeChance10x] = useState(true);
  const [includeBundle, setIncludeBundle] = useState(true);
  const [simulateMissing, setSimulateMissing] = useState(false);
  const [running, setRunning] = useState(false);
  const [lastOrderId, setLastOrderId] = useState<string>('');
  const [lastResult, setLastResult] = useState<{
    status: string;
    message: string;
    delivery?: DeliveryRecord;
  } | null>(null);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOverview = async () => {
    try {
      const res = await fetch('/api/admin/overview');
      if (res.ok) {
        setOverview((await res.json()) as OverviewResponse);
      }
    } catch {
      // ignore fetch error
    }
  };

  useEffect(() => {
    if (open) {
      void loadOverview();
    }
  }, [open]);

  if (!open) return null;

  const runSimulation = async (reuseOrderId?: string) => {
    setRunning(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/dev/simulate-webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeSessionId || undefined,
          name: activeName || 'Carlos Hernández Morales',
          email: activeEmail || 'carlos.celeste@ejemplo.com',
          phone,
          includeWhatsapp,
          includeCredencial,
          includeChance10x,
          includeBundle,
          simulateMissingSession: simulateMissing,
          customOrderId: reuseOrderId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al simular webhook');
      }
      setLastResult(data);
      if (data.delivery?.orderId) {
        setLastOrderId(data.delivery.orderId);
      }
      await loadOverview();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error inesperado');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#040b18]/80 backdrop-blur-sm">
      <div className="w-full max-w-2xl h-full bg-[#061126] border-l border-white/15 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Simulador de Webhook y Entrega
            </h2>
            <p className="text-xs text-slate-400">
              Prueba <code className="font-mono text-[#66c9f0]">purchase_approved</code> (Cakto V2) → PDF → correo → fila WhatsApp → sorteio.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
            aria-label="Cerrar panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Controls */}
          <div className="rounded-xl border border-white/10 bg-[#0b1e3d] p-5 space-y-4">
            <div className="text-sm text-slate-200 space-y-1">
              <p>
                Sesión activa:{' '}
                <span className="font-mono text-xs text-[#f0c75e]">
                  {activeSessionId || 'Sin sesión creada (usará datos ficticios)'}
                </span>
              </p>
              <p>
                Comprador:{' '}
                <strong className="text-white">{activeName || 'Carlos Hernández Morales'}</strong> ·{' '}
                <span className="text-slate-300">{activeEmail || 'carlos.celeste@ejemplo.com'}</span>
              </p>
              <div className="pt-2">
                <label htmlFor="sim-phone" className="block text-xs text-slate-400 mb-1">
                  Teléfono WhatsApp (con DDI, simulando <code className="font-mono">customer.phone</code>)
                </label>
                <input
                  id="sim-phone"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full sm:w-64 min-h-[40px] px-3 rounded-lg bg-[#061126] border border-white/15 text-sm text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
              <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#061126] border border-white/10 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeBundle}
                  onChange={(e) => setIncludeBundle(e.target.checked)}
                  className="accent-[#d4a43a]"
                />
                <span>¡Llévate todo! (Bundle US$ 9,90)</span>
              </label>
              <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#061126] border border-white/10 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeWhatsapp}
                  disabled={includeBundle}
                  onChange={(e) => setIncludeWhatsapp(e.target.checked)}
                  className="accent-[#26a9e0]"
                />
                <span className={includeBundle ? 'opacity-50' : ''}>Entrega WhatsApp</span>
              </label>
              <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#061126] border border-white/10 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeCredencial}
                  disabled={includeBundle}
                  onChange={(e) => setIncludeCredencial(e.target.checked)}
                  className="accent-[#26a9e0]"
                />
                <span className={includeBundle ? 'opacity-50' : ''}>Credencial Cementera</span>
              </label>
              <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-[#061126] border border-white/10 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeChance10x}
                  disabled={includeBundle}
                  onChange={(e) => setIncludeChance10x(e.target.checked)}
                  className="accent-[#26a9e0]"
                />
                <span className={includeBundle ? 'opacity-50' : ''}>
                  Chance Turbinada 10X (camiseta + vaso térmico + taza + llavero)
                </span>
              </label>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={simulateMissing}
                onChange={(e) => setSimulateMissing(e.target.checked)}
                className="accent-amber-400"
              />
              <span>Simular sesión no encontrada (prueba fallback Modelo 01 + log de alerta)</span>
            </label>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                disabled={running}
                onClick={() => void runSimulation()}
                className="min-h-[44px] px-5 rounded-lg bg-[#0077c8] hover:bg-[#0086e0] text-white font-bold text-sm cursor-pointer disabled:opacity-50"
              >
                {running ? 'Procesando…' : 'Simular compra aprobada'}
              </button>

              {lastOrderId && (
                <button
                  type="button"
                  disabled={running}
                  onClick={() => void runSimulation(lastOrderId)}
                  className="min-h-[44px] px-4 rounded-lg border border-white/20 hover:bg-white/10 text-slate-100 font-semibold text-xs flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Probar idempotencia (reenviar ID)</span>
                </button>
              )}
            </div>

            {errorMsg && (
              <p className="text-xs text-rose-300 bg-rose-950/50 border border-rose-500/40 rounded-lg p-3">
                {errorMsg}
              </p>
            )}
          </div>

          {/* Last Simulation Output */}
          {lastResult && (
            <div className="rounded-xl border border-[#26a9e0]/40 bg-[#0b1e3d] p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#66c9f0]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Estado:{' '}
                  {lastResult.status === 'already_processed'
                    ? 'Duplicado bloqueado (Idempotente)'
                    : 'Procesado correctamente'}
                </span>
              </div>
              <p className="text-xs text-slate-300">{lastResult.message}</p>

              {lastResult.delivery && (
                <div className="space-y-3 pt-2 border-t border-white/10 text-xs text-slate-200">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-400">Pedido:</span>{' '}
                      <span className="font-mono">{lastResult.delivery.orderId}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Certificado:</span>{' '}
                      <span className="font-mono text-[#f0c75e]">
                        {lastResult.delivery.certificateNumber}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Boletos sorteo:</span>{' '}
                      <span className="font-mono font-bold text-white">
                        {lastResult.delivery.raffleTicketCount}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">WhatsApp:</span>{' '}
                      <span className="font-semibold text-[#f0c75e]">
                        {lastResult.delivery.whatsappStatus}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href={lastResult.delivery.certificatePdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0077c8] text-white font-semibold"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Ver Certificado PDF (sin marca)</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>

                    {lastResult.delivery.credencialPdfUrl && (
                      <a
                        href={lastResult.delivery.credencialPdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#d4a43a] text-[#061126] font-bold"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Ver Credencial PDF</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    <a
                      href={lastResult.delivery.emailPreviewPath}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/25 text-white font-semibold"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Vista previa del correo</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  <div className="pt-1">
                    <p className="text-slate-400 mb-1.5">Bono secreto (5 wallpapers 1080×1920):</p>
                    <div className="flex flex-wrap gap-1.5">
                      {lastResult.delivery.wallpaperUrls.map((u, idx) => (
                        <a
                          key={u}
                          href={u}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded bg-[#061126] border border-white/15 text-[#90d8f7] hover:border-[#66c9f0]"
                        >
                          Wallpaper 0{idx + 1}
                        </a>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Counts & Queues */}
          {overview && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  Base de datos:{' '}
                  <strong className="text-slate-200 font-mono">{overview.storageEngine}</strong>
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                <div className="rounded-lg bg-[#0b1e3d] border border-white/10 p-3">
                  <p className="text-xl font-bold tabular-nums text-white">
                    {overview.sessionsCount}
                  </p>
                  <p className="text-[11px] text-slate-400">Sesiones</p>
                </div>
                <div className="rounded-lg bg-[#0b1e3d] border border-white/10 p-3">
                  <p className="text-xl font-bold tabular-nums text-[#66c9f0]">
                    {overview.deliveriesCount}
                  </p>
                  <p className="text-[11px] text-slate-400">Entregas</p>
                </div>
                <div className="rounded-lg bg-[#0b1e3d] border border-white/10 p-3">
                  <p className="text-xl font-bold tabular-nums text-[#f0c75e]">
                    {overview.totalRaffleTickets}
                  </p>
                  <p className="text-[11px] text-slate-400">Boletos sorteo</p>
                </div>
                <div className="rounded-lg bg-[#0b1e3d] border border-white/10 p-3">
                  <p className="text-xl font-bold tabular-nums text-[#22c55e]">
                    {overview.whatsappPendingCount}
                  </p>
                  <p className="text-[11px] text-slate-400">WhatsApp pend.</p>
                </div>
              </div>

              {overview.whatsappQueue.length > 0 && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-4 space-y-2.5">
                  <p className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <MessageCircle className="w-4 h-4" />
                    <span>Fila de entregas WhatsApp pendientes / enviadas</span>
                  </p>
                  {overview.whatsappQueue.slice(0, 8).map((w) => {
                    const waDigits = w.phone.replace(/\D/g, '');
                    const waText = encodeURIComponent(
                      `¡Hola ${w.buyerName}! Tu Certificado DNA Celeste (Nº ${w.certificateNumber}) está listo: ${w.certificatePdfUrl}${
                        w.credencialPdfUrl ? ` | Credencial: ${w.credencialPdfUrl}` : ''
                      }`
                    );
                    const waHref = waDigits ? `https://wa.me/${waDigits}?text=${waText}` : '';
                    return (
                      <div key={w.orderId} className="text-xs text-slate-200 border-t border-white/10 pt-2.5 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold">
                            {w.buyerName} · <span className="font-mono">{w.phone}</span>
                          </p>
                          <span
                            className={`font-mono text-[11px] font-bold ${
                              w.status === 'sent' ? 'text-emerald-300' : 'text-[#f0c75e]'
                            }`}
                          >
                            {w.status}
                          </span>
                        </div>
                        {w.error && <p className="text-slate-400 text-[11px]">{w.error}</p>}
                        <div className="flex flex-wrap gap-2 pt-0.5">
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded bg-emerald-600/80 hover:bg-emerald-600 text-white font-semibold text-[11px]"
                            >
                              Enviar manual (WhatsApp)
                            </a>
                          )}
                          {w.status !== 'sent' && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  await fetch(`/api/admin/whatsapp-queue/${encodeURIComponent(w.orderId)}/mark-sent`, {
                                    method: 'POST',
                                  });
                                  await loadOverview();
                                }}
                                className="px-2.5 py-1 rounded border border-emerald-400/50 text-emerald-200 hover:bg-emerald-900/40 font-semibold text-[11px] cursor-pointer"
                              >
                                Marcar enviado
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await fetch(`/api/admin/whatsapp-queue/${encodeURIComponent(w.orderId)}/retry`, {
                                    method: 'POST',
                                  });
                                  await loadOverview();
                                }}
                                className="px-2.5 py-1 rounded border border-white/25 text-slate-200 hover:bg-white/10 font-semibold text-[11px] cursor-pointer"
                              >
                                Reintentar API
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {overview.raffleParticipants.length > 0 && (
                <div className="rounded-xl border border-[#26a9e0]/35 bg-[#0b1e3d] p-4 space-y-2">
                  <p className="text-xs font-bold text-[#90d8f7] flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-[#f0c75e]" />
                    <span>Participantes del Sorteo Bicampeón</span>
                  </p>
                  {overview.raffleParticipants.slice(0, 5).map((p) => (
                    <div key={p.orderId} className="text-xs text-slate-200 border-t border-white/10 pt-2">
                      <p className="font-semibold">
                        {p.name} ·{' '}
                        <span className="text-[#f0c75e] font-mono">
                          {p.ticketCount} {p.ticketCount === 1 ? 'número' : 'números (10X)'}
                        </span>
                      </p>
                      <p className="text-slate-400 font-mono text-[11px] truncate">
                        {p.raffleNumbers.slice(0, 4).join(', ')}
                        {p.raffleNumbers.length > 4 ? '…' : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {overview.alerts.length > 0 && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-950/25 p-4 space-y-2">
                  <p className="text-xs font-bold text-[#f0c75e] flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Log de alertas recientes</span>
                  </p>
                  {overview.alerts.slice(0, 5).map((a) => (
                    <div key={a.id} className="text-xs text-slate-200 border-t border-white/10 pt-2">
                      <p className="font-semibold">{a.message}</p>
                      <p className="text-slate-400 font-mono text-[11px]">
                        {a.orderId || 'sin-pedido'} · {new Date(a.createdAt).toLocaleString('es-MX')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
