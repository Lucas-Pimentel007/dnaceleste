import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  ChevronDown,
  Clock,
  Gift,
  Lock,
  Mail,
  MessageCircle,
  ShieldCheck,
  Star,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  ASSET_URLS,
  CAKTO_PRODUCTS,
  CERTIFICATE_MODELS,
  DEFAULT_CHECKOUT_URL,
  DISCLAIMER_TEXT,
  PROFILE_BY_P1,
  QUIZ_P1_OPTIONS,
  QUIZ_P2_OPTIONS,
  QUIZ_P3_OPTIONS,
  TRACKING_PARAMS,
  buildCheckoutUrl,
  formatDateEsMx,
  formatUsd,
  generateCertificateNumber,
  getModelById,
  getRecommendedModelId,
  type ModelId,
  type P1Answer,
  type P2Answer,
  type P3Answer,
  type QuizAnswers,
} from '../shared/constants';
import { CertificateCanvas } from './components/CertificateCanvas';
import { CredencialCanvas } from './components/CredencialCanvas';
import { PenaltyGameModal } from './components/PenaltyGameModal';
import { SafeImage } from './components/SafeImage';
import { TestConsoleDrawer } from './components/TestConsoleDrawer';

type FunnelStep = 'home' | 'quiz' | 'result' | 'models' | 'loading' | 'offer';

const FAQ_ITEMS = [
  {
    q: '¿Cómo y cuándo recibo mi certificado?',
    a: 'En cuanto se confirme tu pago, te enviamos un correo electrónico con tu certificado en PDF de alta calidad, sin marca de agua y listo para imprimir o enmarcar.',
  },
  {
    q: '¿Qué pasa si pago en efectivo por OXXO?',
    a: 'Si eliges pagar por OXXO, recibirás tu certificado personalizado por correo electrónico una vez que se confirme el pago en el sistema.',
  },
  {
    q: '¿Cómo participo en el Sorteo Bicampeón?',
    a: 'Al garantizar tu certificado quedas registrado automáticamente con tu número de la suerte para el sorteo de la camiseta oficial del Cruz Azul y el vaso térmico.',
  },
  {
    q: '¿Puedo corregir mi nombre antes de comprar?',
    a: 'Sí. Puedes regresar a la pantalla anterior en cualquier momento antes de ir al pago para ajustar cómo aparecerá tu nombre en el certificado.',
  },
  {
    q: '¿Tiene garantía?',
    a: 'Cuentas con garantía de 7 días. Si tienes cualquier inconveniente con la descarga o personalización de tu archivo, te ayudamos de inmediato.',
  },
];

const LOCAL_SESSION_KEY = 'dna_celeste_session';

function generateClientUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function saveLocalSession(data: Record<string, unknown>): void {
  try {
    localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(data));
  } catch (err) {
    console.warn('[DNA Celeste] Could not write localStorage:', err);
  }
}

function captureInitialTrackingParams(): Record<string, string> {
  const params = new URLSearchParams(window.location.search);
  const captured: Record<string, string> = {};
  for (const key of TRACKING_PARAMS) {
    const val = params.get(key);
    if (val && val.trim().length > 0) {
      captured[key] = val.trim();
    }
  }
  return captured;
}

export default function App() {
  const [step, setStep] = useState<FunnelStep>('home');
  const [quizIndex, setQuizIndex] = useState<0 | 1 | 2>(0);
  const [p1, setP1] = useState<P1Answer | null>(null);
  const [p2, setP2] = useState<P2Answer | null>(null);
  const [p3, setP3] = useState<P3Answer | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savingSession, setSavingSession] = useState(false);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [certificateNumber, setCertificateNumber] = useState<string>(() =>
    generateCertificateNumber()
  );
  const [selectedModelId, setSelectedModelId] = useState<ModelId>('cementero-corazon');
  const [savingModel, setSavingModel] = useState(false);

  const [loadingStage, setLoadingStage] = useState(0);
  const [showPenalty, setShowPenalty] = useState(false);
  const [discountUnlocked, setDiscountUnlocked] = useState(false);

  // Offer timer (12:00)
  const [secondsLeft, setSecondsLeft] = useState(12 * 60);

  // Order bumps state
  const [bumpWhatsapp, setBumpWhatsapp] = useState(false);
  const [bumpCredencial, setBumpCredencial] = useState(false);
  const [bumpChance10x, setBumpChance10x] = useState(false);
  const [bumpBundle, setBumpBundle] = useState(false);

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [checkoutBaseUrl, setCheckoutBaseUrl] = useState(DEFAULT_CHECKOUT_URL);
  const [testDrawerOpen, setTestDrawerOpen] = useState(false);

  const trackingRef = useRef<Record<string, string>>(captureInitialTrackingParams());
  const toastTimerRef = useRef<number | null>(null);
  const issuedDate = useMemo(() => formatDateEsMx(new Date()), []);

  // Load public checkout URL from backend config
  useEffect(() => {
    fetch('/api/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.checkoutUrl) {
          setCheckoutBaseUrl(data.checkoutUrl);
        }
      })
      .catch(() => {
        // Keep default checkout URL
      });
  }, []);

  // Countdown timer on Offer screen
  useEffect(() => {
    if (step !== 'offer') return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [step]);

  // Loading animated checklist -> Penalty minigame modal
  useEffect(() => {
    if (step !== 'loading') return;
    setLoadingStage(0);
    const t1 = window.setTimeout(() => setLoadingStage(1), 850);
    const t2 = window.setTimeout(() => setLoadingStage(2), 1750);
    const t3 = window.setTimeout(() => setLoadingStage(3), 2650);
    const t4 = window.setTimeout(() => setShowPenalty(true), 3150);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [step]);

  // Sync bump choices to saved session
  useEffect(() => {
    if (!sessionId || step !== 'offer') return;
    const controller = new AbortController();
    fetch(`/api/sessions/${sessionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        selectedBumps: {
          whatsapp: bumpBundle || bumpWhatsapp,
          credencial: bumpBundle || bumpCredencial,
          chance10x: bumpBundle || bumpChance10x,
          bundle: bumpBundle,
        },
      }),
      signal: controller.signal,
    }).catch(() => {
      // non-fatal sync error
    });
    return () => controller.abort();
  }, [sessionId, step, bumpWhatsapp, bumpCredencial, bumpChance10x, bumpBundle]);

  const showAchievementToast = (message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 1600);
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartQuiz = () => {
    setQuizIndex(0);
    setStep('quiz');
    scrollToTop();
  };

  const handleQuizAnswer = (questionIdx: 0 | 1 | 2, value: string, toastMsg: string) => {
    showAchievementToast(toastMsg);
    if (questionIdx === 0) {
      setP1(value as P1Answer);
      setSelectedModelId(getRecommendedModelId(value as P1Answer));
      window.setTimeout(() => setQuizIndex(1), 520);
    } else if (questionIdx === 1) {
      setP2(value as P2Answer);
      window.setTimeout(() => setQuizIndex(2), 520);
    } else {
      setP3(value as P3Answer);
      window.setTimeout(() => {
        setStep('result');
        scrollToTop();
      }, 520);
    }
  };

  const handleQuizBack = () => {
    if (quizIndex === 0) {
      setStep('home');
    } else {
      setQuizIndex((prev) => (prev - 1) as 0 | 1 | 2);
    }
  };

  const activeAnswers: QuizAnswers = {
    p1: p1 ?? 'herencia_padres',
    p2: p2 ?? 'orgullo_pecho',
    p3: p3 ?? 'con_familia',
  };

  const profile = PROFILE_BY_P1[activeAnswers.p1];
  const recommendedModelId = getRecommendedModelId(activeAnswers.p1);
  const selectedModel = getModelById(selectedModelId);

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();

    if (cleanName.length < 2) {
      setFormError('Por favor escribe tu nombre completo como aparecerá en el certificado.');
      return;
    }

    setFormError(null);
    setSavingSession(true);

    const fallbackId = generateClientUuid();
    const fallbackModelId = recommendedModelId;
    const fallbackCertNumber = certificateNumber || generateCertificateNumber();
    const nowIso = new Date().toISOString();

    const localSessionRecord = {
      id: fallbackId,
      name: cleanName,
      quizAnswers: activeAnswers,
      profileTitle: profile.title,
      aficionadoDesde: profile.aficionadoDesde,
      certificateNumber: fallbackCertNumber,
      modelId: fallbackModelId,
      trackingParams: trackingRef.current,
      createdAt: nowIso,
      updatedAt: nowIso,
      storage: 'local_fallback',
    };

    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 6000);
      let res: Response;
      try {
        res = await fetch('/api/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: cleanName,
            quizAnswers: activeAnswers,
            trackingParams: trackingRef.current,
          }),
          signal: controller.signal,
        });
      } finally {
        window.clearTimeout(timeoutId);
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(`Unexpected content-type: ${contentType}`);
      }

      const session = await res.json();
      if (!session?.id) {
        throw new Error('Missing session id in API response');
      }

      setSessionId(session.id);
      setCertificateNumber(session.certificateNumber || fallbackCertNumber);
      setSelectedModelId(session.modelId || fallbackModelId);
      saveLocalSession({ ...session, storage: 'server' });
    } catch (err) {
      // Never block the funnel on database/API failure: persist in localStorage and advance!
      console.error(
        '[DNA Celeste] Session API failed, advancing with browser UUID & localStorage:',
        err
      );
      setSessionId(fallbackId);
      setCertificateNumber(fallbackCertNumber);
      setSelectedModelId(fallbackModelId);
      saveLocalSession(localSessionRecord);
    } finally {
      setSavingSession(false);
      setStep('models');
      scrollToTop();
    }
  };

  const handleConfirmModel = async () => {
    setSavingModel(true);
    try {
      const existingRaw = localStorage.getItem(LOCAL_SESSION_KEY);
      const existing = existingRaw ? JSON.parse(existingRaw) : {};
      saveLocalSession({
        ...existing,
        id: sessionId || existing.id || generateClientUuid(),
        name: name.trim() || existing.name,
        quizAnswers: activeAnswers,
        modelId: selectedModelId,
        certificateNumber,
        trackingParams: trackingRef.current,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // ignore localStorage read failure
    }

    if (sessionId) {
      try {
        await fetch(`/api/sessions/${sessionId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ modelId: selectedModelId }),
        });
      } catch (err) {
        console.warn('[DNA Celeste] Could not sync modelId to server:', err);
      }
    }
    setSavingModel(false);
    setStep('loading');
    scrollToTop();
  };

  const handleClaimPenaltyPrize = () => {
    setShowPenalty(false);
    setDiscountUnlocked(true);
    setSecondsLeft(12 * 60);
    setStep('offer');
    scrollToTop();
  };

  // Order bump pricing calculations (max ticket US$ 19,90)
  const totalUsd = useMemo(() => {
    const base = CAKTO_PRODUCTS.main.priceUsd;
    if (bumpBundle) return Number((base + CAKTO_PRODUCTS.bundle.priceUsd).toFixed(2));
    let extras = 0;
    if (bumpWhatsapp) extras += CAKTO_PRODUCTS.whatsapp.priceUsd;
    if (bumpCredencial) extras += CAKTO_PRODUCTS.credencial.priceUsd;
    if (bumpChance10x) extras += CAKTO_PRODUCTS.chance10x.priceUsd;
    // Automatically cap display at bundle if all 3 are checked individually
    if (bumpWhatsapp && bumpCredencial && bumpChance10x) {
      return Number((base + CAKTO_PRODUCTS.bundle.priceUsd).toFixed(2));
    }
    return Number((base + extras).toFixed(2));
  }, [bumpBundle, bumpWhatsapp, bumpCredencial, bumpChance10x]);

  const toggleIndividualBump = (which: 'whatsapp' | 'credencial' | 'chance10x') => {
    if (bumpBundle) {
      setBumpBundle(false);
      setBumpWhatsapp(which !== 'whatsapp');
      setBumpCredencial(which !== 'credencial');
      setBumpChance10x(which !== 'chance10x');
      return;
    }
    if (which === 'whatsapp') setBumpWhatsapp((v) => !v);
    if (which === 'credencial') setBumpCredencial((v) => !v);
    if (which === 'chance10x') setBumpChance10x((v) => !v);
  };

  const toggleBundle = () => {
    setBumpBundle((prev) => {
      const next = !prev;
      if (next) {
        setBumpWhatsapp(true);
        setBumpCredencial(true);
        setBumpChance10x(true);
      } else {
        setBumpWhatsapp(false);
        setBumpCredencial(false);
        setBumpChance10x(false);
      }
      return next;
    });
  };

  const checkoutHref = useMemo(() => {
    const callbackId = sessionId || 'preview-session';
    return buildCheckoutUrl(checkoutBaseUrl, callbackId, trackingRef.current);
  }, [checkoutBaseUrl, sessionId]);

  const timerMinutes = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const timerSeconds = String(secondsLeft % 60).padStart(2, '0');

  const isQuizFunnel = step !== 'offer';

  return (
    <div
      className={
        isQuizFunnel
          ? 'h-[100dvh] w-full flex flex-col overflow-hidden bg-[#061126] text-slate-100'
          : 'min-h-screen w-full flex flex-col bg-[#061126] text-slate-100'
      }
    >
      {/* Achievement Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-14 left-1/2 z-50 px-5 py-2.5 rounded-xl bg-[#0b1e3d] border border-[#f0c75e]/80 text-[#f7dc8d] text-xs sm:text-sm font-bold shadow-2xl flex items-center gap-2 whitespace-nowrap animate-toast-in"
        >
          <Award className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Minimal Header */}
      <header className="shrink-0 z-30 h-12 sm:h-14 bg-[#040b18]/92 backdrop-blur-md border-b border-white/10">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-center">
          <button
            type="button"
            onClick={() => {
              setStep('home');
              scrollToTop();
            }}
            className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            DNA CELESTE
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={
          isQuizFunnel
            ? 'flex-1 min-h-0 w-full flex flex-col overflow-hidden'
            : 'flex-1 w-full flex flex-col'
        }
      >
        {/* STEP 1: HOME — Exact 100dvh, zero scroll, CTA pinned at bottom, zero footer/text below CTA */}
        {step === 'home' && (
          <section className="flex-1 min-h-0 w-full flex flex-col justify-between bg-gradient-to-b from-[#0b234d] via-[#061126] to-[#061126] animate-fade-up overflow-hidden">
            <div className="flex-1 min-h-0 w-full max-w-5xl mx-auto px-4 sm:px-6 flex flex-col lg:grid lg:grid-cols-12 items-center justify-center gap-4 sm:gap-6 lg:gap-10 py-3">
              {/* Hero Fan Image */}
              <div className="w-full max-w-[340px] sm:max-w-[420px] lg:max-w-none lg:col-span-6 lg:order-2 flex items-center justify-center">
                <div className="relative w-full max-h-[38dvh] lg:max-h-[60dvh] rounded-2xl overflow-hidden border border-[#d4a43a]/35 bg-[#0b1e3d] shadow-[0_20px_60px_rgba(0,0,0,0.55)] aspect-[4/3]">
                  <SafeImage
                    src={ASSET_URLS.hero}
                    alt="Colección de 4 modelos de certificados conmemorativos DNA Celeste Edición Bicampeón 2026"
                    loading="eager"
                    fetchPriority="high"
                    width={2703}
                    height={2035}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              {/* Centered Copy */}
              <div className="lg:col-span-6 lg:order-1 text-center lg:text-left">
                <p className="text-[11px] sm:text-xs font-bold tracking-[0.22em] text-[#f0c75e] mb-1.5">
                  EDICIÓN BICAMPEÓN 2026
                </p>
                <h1 className="font-display text-[clamp(2.5rem,9vw,4.8rem)] font-extrabold leading-[0.92] tracking-tight text-white text-balance">
                  DNA CELESTE
                </h1>
                <p className="mt-2 text-base sm:text-xl font-semibold text-[#90d8f7] leading-snug text-balance">
                  Cruz Azul no es solo mi equipo. Es parte de quién soy.
                </p>
                <p className="mt-2.5 text-xs sm:text-sm text-slate-300 leading-relaxed max-w-md mx-auto lg:mx-0">
                  Responde 3 preguntas rápidas, descubre tu DNA Celeste y mira tu certificado exclusivo con tu nombre.
                </p>
                <p className="mt-2 text-[11px] sm:text-xs text-slate-400 font-medium">
                  3 preguntas · menos de 1 minuto
                </p>
              </div>
            </div>

            {/* Bottom-pinned CTA with nothing below */}
            <div className="shrink-0 w-full max-w-5xl mx-auto px-4 sm:px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2">
              <button
                type="button"
                onClick={handleStartQuiz}
                className="w-full lg:max-w-sm min-h-[54px] px-8 rounded-xl bg-gradient-to-r from-[#d4a43a] to-[#f0c75e] text-[#061126] font-extrabold text-base tracking-wide flex items-center justify-center gap-2.5 shadow-[0_8px_30px_rgba(212,164,58,0.28)] hover:brightness-105 active:scale-[0.99] transition cursor-pointer"
              >
                <span>HACER EL TEST GRATIS</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </section>
        )}

        {/* STEP 2: QUIZ — Exact 100dvh, zero scroll, zero footer */}
        {step === 'quiz' && (
          <section className="flex-1 min-h-0 w-full max-w-xl mx-auto px-4 sm:px-6 py-3 sm:py-5 flex flex-col justify-between overflow-hidden animate-fade-up">
            <div className="shrink-0">
              <div className="flex items-center justify-between gap-4 mb-2">
                <button
                  type="button"
                  onClick={handleQuizBack}
                  className="min-h-[40px] px-2 -ml-2 rounded-lg text-sm font-semibold text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Volver</span>
                </button>
                <p className="text-xs sm:text-sm font-bold text-[#f0c75e] tabular-nums">
                  Pregunta {quizIndex + 1} de 3
                </p>
              </div>
              <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#26a9e0] to-[#f0c75e] transition-all duration-300 ease-out"
                  style={{ width: `${((quizIndex + 1) / 3) * 100}%` }}
                />
              </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col justify-center py-2">
              {quizIndex === 0 && (
                <div className="rounded-2xl border border-white/12 bg-[#0b1e3d] p-5 sm:p-7">
                  <p className="text-[11px] font-bold tracking-[0.2em] text-[#66c9f0] mb-1.5">
                    ORIGEN DE TU PASIÓN
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white leading-tight mb-5 text-balance">
                    ¿Cómo nació tu pasión por el Cruz Azul?
                  </h2>
                  <div className="space-y-2.5">
                    {QUIZ_P1_OPTIONS.map((opt) => {
                      const active = p1 === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleQuizAnswer(0, opt.value, opt.toast)}
                          className={`w-full min-h-[52px] px-4 py-3 rounded-xl border text-left font-semibold text-sm sm:text-base flex items-center justify-between gap-3 transition cursor-pointer ${
                            active
                              ? 'border-[#f0c75e] bg-[#f0c75e]/15 text-white'
                              : 'border-white/12 bg-[#061126] text-slate-100 hover:border-[#26a9e0] hover:bg-[#092147]'
                          }`}
                        >
                          <span>{opt.label}</span>
                          <ArrowRight className="w-4 h-4 text-[#66c9f0] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {quizIndex === 1 && (
                <div className="rounded-2xl border border-white/12 bg-[#0b1e3d] overflow-hidden flex flex-col max-h-full">
                  <div className="h-[23dvh] max-h-[210px] w-full bg-[#061126] relative shrink-0">
                    <SafeImage
                      src={ASSET_URLS.quizPain}
                      alt="Los años de aguante y fidelidad al Cruz Azul"
                      loading="lazy"
                      width={498}
                      height={280}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b1e3d] via-transparent to-transparent" />
                    <p className="absolute bottom-2 left-4 right-4 text-[11px] font-semibold text-slate-200 leading-tight">
                      Después de tantos años de aguante, solo un celeste entiende este sentimiento.
                    </p>
                  </div>
                  <div className="p-4 sm:p-6">
                    <p className="text-[11px] font-bold tracking-[0.2em] text-[#66c9f0] mb-1">
                      AÑOS DE AGUANTE
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight mb-3.5 text-balance">
                      ¿Qué significa ser cementero para ti?
                    </h2>
                    <div className="space-y-2">
                      {QUIZ_P2_OPTIONS.map((opt) => {
                        const active = p2 === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleQuizAnswer(1, opt.value, opt.toast)}
                            className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl border text-left font-semibold text-xs sm:text-sm flex items-center justify-between gap-3 transition cursor-pointer ${
                              active
                                ? 'border-[#f0c75e] bg-[#f0c75e]/15 text-white'
                                : 'border-white/12 bg-[#061126] text-slate-100 hover:border-[#26a9e0] hover:bg-[#092147]'
                            }`}
                          >
                            <span>{opt.label}</span>
                            <ArrowRight className="w-4 h-4 text-[#66c9f0] shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {quizIndex === 2 && (
                <div className="rounded-2xl border border-white/12 bg-[#0b1e3d] overflow-hidden flex flex-col max-h-full">
                  <div className="h-[23dvh] max-h-[210px] w-full bg-[#061126] relative shrink-0">
                    <SafeImage
                      src={ASSET_URLS.quizGlory}
                      alt="Celebración de la final del bicampeonato del Cruz Azul contra Chivas"
                      loading="lazy"
                      width={498}
                      height={280}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b1e3d] via-transparent to-transparent" />
                    <p className="absolute bottom-2 left-4 right-4 text-[11px] font-semibold text-[#f7dc8d] leading-tight">
                      La noche histórica del bicampeonato frente a Chivas.
                    </p>
                  </div>
                  <div className="p-4 sm:p-6">
                    <p className="text-[11px] font-bold tracking-[0.2em] text-[#f0c75e] mb-1">
                      MOMENTO DE GLORIA
                    </p>
                    <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight mb-3.5 text-balance">
                      ¿Dónde estabas en la final del bicampeonato contra Chivas?
                    </h2>
                    <div className="space-y-2">
                      {QUIZ_P3_OPTIONS.map((opt) => {
                        const active = p3 === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleQuizAnswer(2, opt.value, opt.toast)}
                            className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl border text-left font-semibold text-xs sm:text-sm flex items-center justify-between gap-3 transition cursor-pointer ${
                              active
                                ? 'border-[#f0c75e] bg-[#f0c75e]/15 text-white'
                                : 'border-white/12 bg-[#061126] text-slate-100 hover:border-[#26a9e0] hover:bg-[#092147]'
                            }`}
                          >
                            <span>{opt.label}</span>
                            <ArrowRight className="w-4 h-4 text-[#f0c75e] shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="shrink-0 h-2" />
          </section>
        )}

        {/* STEP 3: RESULT + LEAD CAPTURE — Exact 100dvh, zero scroll, CTA pinned at bottom */}
        {step === 'result' && (
          <form
            onSubmit={handleCreateSession}
            className="flex-1 min-h-0 w-full max-w-xl mx-auto px-4 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col justify-between overflow-hidden animate-fade-up"
          >
            <div className="flex-1 min-h-0 flex flex-col justify-center gap-3 sm:gap-4">
              <div className="rounded-2xl border border-[#d4a43a]/40 bg-gradient-to-b from-[#0d2754] to-[#0b1e3d] p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-3.5 sm:gap-5 text-center sm:text-left">
                <div className="w-24 sm:w-28 aspect-square shrink-0 rounded-xl overflow-hidden border-2 border-[#d4a43a] bg-[#061126] shadow-lg">
                  <SafeImage
                    src={ASSET_URLS.mascot}
                    alt="Sello y mascota original Cruzazulino de Corazón"
                    loading="lazy"
                    width={1254}
                    height={1254}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold tracking-[0.22em] text-[#f0c75e] mb-1">
                    RESULTADO DEL TEST
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white leading-none text-balance">
                    {profile.title}
                  </h2>
                  <p className="mt-1 text-[11px] font-semibold text-[#90d8f7]">
                    Aficionado desde: {profile.aficionadoDesde}
                  </p>
                  <p className="mt-2 text-xs sm:text-sm text-slate-200 leading-snug line-clamp-3">
                    {profile.summary(activeAnswers)}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-white/12 bg-[#0b1e3d] p-4 sm:p-5 space-y-3">
                <div>
                  <label htmlFor="fan-name" className="block text-[11px] sm:text-xs font-bold text-slate-200 mb-1.5">
                    Tu nombre (como aparecerá en el certificado)
                  </label>
                  <input
                    id="fan-name"
                    type="text"
                    required
                    maxLength={60}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej. Carlos Hernández Morales"
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#040b18] border border-white/20 text-white placeholder:text-slate-500 text-sm focus:border-[#26a9e0] focus:outline-none"
                  />
                </div>
                {formError && (
                  <p className="text-[11px] font-semibold text-rose-300 bg-rose-950/50 border border-rose-500/40 rounded-lg px-3 py-2">
                    {formError}
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSession}
              className="shrink-0 mt-3 w-full min-h-[54px] px-8 rounded-xl bg-gradient-to-r from-[#d4a43a] to-[#f0c75e] text-[#061126] font-extrabold text-base tracking-wide flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.99] transition cursor-pointer disabled:opacity-60"
            >
              <span>{savingSession ? 'PREPARANDO…' : 'VER MI CERTIFICADO'}</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>
        )}

        {/* STEP 4: MODEL SELECTION — Exact 100dvh, 2x2 grid sized to fit, CTA pinned at bottom */}
        {step === 'models' && (
          <section className="flex-1 min-h-0 w-full max-w-4xl mx-auto px-3 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col justify-between overflow-hidden animate-fade-up">
            <div className="shrink-0 flex items-center justify-between gap-2 mb-2">
              <div className="min-w-0">
                <p className="text-[10px] sm:text-xs font-bold tracking-[0.18em] text-[#f0c75e] truncate">
                  VISTA PREVIA · {certificateNumber}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight truncate">
                  Elige tu modelo favorito
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setStep('result')}
                className="text-[11px] font-semibold text-[#90d8f7] hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Editar nombre
              </button>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-2 gap-2.5 sm:gap-4 content-center">
              {CERTIFICATE_MODELS.map((m) => {
                const isSelected = selectedModelId === m.id;
                const isRecommended = recommendedModelId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedModelId(m.id)}
                    className={`text-left rounded-xl overflow-hidden border-2 transition cursor-pointer flex flex-col ${
                      isSelected
                        ? 'border-[#f0c75e] bg-[#0e2a59] shadow-[0_0_24px_rgba(240,199,94,0.2)]'
                        : 'border-white/12 bg-[#0b1e3d] hover:border-[#26a9e0]'
                    }`}
                  >
                    <div className="p-1.5 sm:p-2 bg-[#061126]">
                      <CertificateCanvas
                        modelId={m.id}
                        name={name}
                        dateText={issuedDate}
                        certificateNumber={certificateNumber}
                        showWatermark={true}
                      />
                    </div>
                    <div className="px-2.5 py-2 sm:px-3 sm:py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] sm:text-[11px] leading-tight truncate">
                          <span className="font-mono text-[#66c9f0]">{m.code}</span>
                          {isRecommended && (
                            <span className="font-bold text-[#f0c75e]"> · Combina contigo</span>
                          )}
                        </p>
                        <h3 className="font-display text-base sm:text-xl font-bold text-white leading-tight truncate">
                          {m.title}
                        </h3>
                      </div>
                      <div
                        className={`w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'border-[#f0c75e] bg-[#f0c75e] text-[#061126]'
                            : 'border-white/30'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" />}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              disabled={savingModel}
              onClick={handleConfirmModel}
              className="shrink-0 mt-3 w-full min-h-[52px] px-8 rounded-xl bg-gradient-to-r from-[#d4a43a] to-[#f0c75e] text-[#061126] font-extrabold text-sm sm:text-base tracking-wide flex items-center justify-center gap-2 hover:brightness-105 transition cursor-pointer"
            >
              <span>{savingModel ? 'GUARDANDO…' : 'CONTINUAR CON ESTE MODELO'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </section>
        )}

        {/* STEP 5: LOADING — Exact 100dvh, centered, zero scroll, zero footer */}
        {step === 'loading' && (
          <section className="flex-1 min-h-0 w-full max-w-lg mx-auto px-4 sm:px-6 flex flex-col items-center justify-center text-center overflow-hidden animate-fade-up">
            <div className="w-14 h-14 rounded-full border-4 border-[#26a9e0]/25 border-t-[#f0c75e] animate-spin mb-5" />
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white">
              Personalizando tu certificado…
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1.5 mb-6">
              Modelo <strong className="text-white">{selectedModel.title}</strong> para{' '}
              <strong className="text-[#f0c75e]">{name}</strong>
            </p>

            <div className="w-full rounded-2xl border border-white/12 bg-[#0b1e3d] p-5 text-left space-y-3.5">
              {[
                'Aplicando nombre al diseño conmemorativo',
                `Generando numeración exclusiva (${certificateNumber})`,
                'Preparando edición conmemorativa de alta resolución',
              ].map((label, idx) => {
                const done = loadingStage > idx;
                return (
                  <div key={label} className="flex items-center gap-3">
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border ${
                        done
                          ? 'bg-[#22c55e] border-[#22c55e] text-[#061126]'
                          : 'border-white/25 bg-[#061126]'
                      }`}
                    >
                      {done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </div>
                    <span className={`text-xs sm:text-sm font-medium ${done ? 'text-white' : 'text-slate-400'}`}>
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 w-full rounded-xl border border-[#d4a43a]/35 bg-[#091b3a] p-3.5 flex items-center gap-3.5 text-left">
              <div className="w-16 shrink-0 aspect-[4/3] rounded-lg overflow-hidden border border-white/15">
                <SafeImage
                  src={ASSET_URLS.raffleShirt}
                  alt="Premio camiseta oficial del Sorteo Bicampeón"
                  loading="lazy"
                  width={1448}
                  height={1086}
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <p className="text-[11px] font-bold tracking-widest text-[#f0c75e]">
                  SORTEO BICAMPEÓN
                </p>
                <p className="text-xs text-slate-200 mt-0.5 leading-snug">
                  En unos segundos te espera un desafío de penalti para ganar un descuento exclusivo y participar por la camiseta oficial + vaso térmico.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* STEP 7: OFFER */}
        {step === 'offer' && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 animate-fade-up space-y-10">
            {/* Urgency Timer Banner */}
            <div className="rounded-xl border border-[#d4a43a]/50 bg-gradient-to-r from-[#0d2754] via-[#12356d] to-[#0d2754] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm font-bold text-[#f7dc8d]">
                <Trophy className="w-4 h-4 shrink-0" />
                <span>
                  {discountUnlocked
                    ? 'Premio del penalti aplicado: 50% OFF en tu certificado'
                    : 'Oferta especial Bicampeón 2026 activa'}
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono text-sm font-bold text-white tabular-nums">
                <Clock className="w-4 h-4 text-[#f0c75e]" />
                <span>
                  {timerMinutes}:{timerSeconds}
                </span>
              </div>
            </div>

            {/* Main Offer Split */}
            <div className="grid lg:grid-cols-12 gap-8 items-start">
              {/* Left: Large Watermarked Preview + Included */}
              <div className="lg:col-span-7 space-y-6">
                <div className="rounded-2xl border border-[#d4a43a]/40 bg-[#0b1e3d] p-3 sm:p-4 shadow-2xl">
                  <CertificateCanvas
                    modelId={selectedModelId}
                    name={name}
                    dateText={issuedDate}
                    certificateNumber={certificateNumber}
                    showWatermark={true}
                  />
                  <div className="mt-3 px-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                    <span>
                      Modelo: <strong className="text-white">{selectedModel.title}</strong>
                    </span>
                    <span className="font-mono text-[#f0c75e]">Nº {certificateNumber}</span>
                  </div>
                </div>

                {/* What's included */}
                <div className="rounded-2xl border border-white/12 bg-[#0b1e3d] p-6 space-y-4">
                  <h2 className="font-display text-3xl font-extrabold text-white">
                    ¿Qué incluye tu edición DNA Celeste?
                  </h2>
                  <ul className="space-y-3 text-sm text-slate-200">
                    <li className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-[#f0c75e] shrink-0 mt-0.5" />
                      <span>Certificado personalizado con tu nombre, fecha de emisión y numeración exclusiva</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-[#f0c75e] shrink-0 mt-0.5" />
                      <span>Archivo PDF en alta calidad, sin marca de agua</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-[#f0c75e] shrink-0 mt-0.5" />
                      <span>Entrega por correo electrónico en cuanto se confirme tu pago</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-[#f0c75e] shrink-0 mt-0.5" />
                      <span>Listo para imprimir, enmarcar o compartir con tu familia</span>
                    </li>
                  </ul>

                  {/* Secret bonus — do NOT reveal contents here */}
                  <div className="rounded-xl border border-dashed border-[#d4a43a]/60 bg-[#061126] p-4 flex items-center gap-3.5">
                    <Gift className="w-7 h-7 text-[#f0c75e] shrink-0" />
                    <div>
                      <p className="text-xs font-bold tracking-wider text-[#f0c75e]">
                        BONO SECRETO INCLUIDO
                      </p>
                      <p className="text-xs sm:text-sm text-slate-200 mt-0.5">
                        Al recibir tu correo de entrega se revelará un regalo conmemorativo exclusivo para aficionados bicampeones.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Sorteo Bicampeón Card */}
                <div className="rounded-2xl border border-[#26a9e0]/40 bg-gradient-to-br from-[#0b234d] to-[#061126] p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold tracking-[0.2em] text-[#66c9f0]">
                        SORTEO BICAMPEÓN
                      </p>
                      <h3 className="font-display text-3xl font-extrabold text-white">
                        Camiseta oficial + vaso térmico
                      </h3>
                    </div>
                    <p className="text-xs font-mono font-bold text-[#f0c75e] tabular-nums">
                      1,428 aficionados ya participan
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl overflow-hidden border border-white/15 aspect-[4/3] bg-[#061126]">
                      <SafeImage
                        src={ASSET_URLS.raffleShirt}
                        alt="Camiseta oficial del Cruz Azul"
                        loading="lazy"
                        width={1448}
                        height={1086}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="rounded-xl overflow-hidden border border-white/15 aspect-[4/3] bg-[#061126]">
                      <SafeImage
                        src={ASSET_URLS.raffleCup}
                        alt="Vaso térmico conmemorativo"
                        loading="lazy"
                        width={1448}
                        height={1086}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold mb-1.5 tabular-nums">
                      <span className="text-slate-300">Lugares disponibles del lote actual</span>
                      <span className="text-[#f0c75e]">Quedan 72 de 1,500</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full w-[95%] bg-gradient-to-r from-[#26a9e0] to-[#f0c75e]" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Right: Pricing Anchor + Ladder Order Bumps + Checkout CTA */}
              <div className="lg:col-span-5 space-y-5">
                <div className="rounded-2xl border border-[#d4a43a]/50 bg-[#0b1e3d] p-6 space-y-5 shadow-2xl">
                  <div className="text-center border-b border-white/10 pb-5">
                    <p className="text-xs font-bold tracking-[0.2em] text-[#f0c75e]">
                      DESCUENTO DEL 50% APLICADO
                    </p>
                    <div className="mt-2 flex items-baseline justify-center gap-3 tabular-nums">
                      <span className="text-lg text-slate-400 line-through">
                        {formatUsd(CAKTO_PRODUCTS.main.anchorPriceUsd)}
                      </span>
                      <span className="font-display text-5xl font-extrabold text-white">
                        {formatUsd(CAKTO_PRODUCTS.main.priceUsd)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1">
                      Pago único en dólares estadounidenses (USD)
                    </p>
                  </div>

                  {/* Order Bumps Ladder */}
                  <div className="space-y-3">
                    <p className="text-xs font-bold tracking-[0.16em] text-[#90d8f7]">
                      MEJORA TU EDICIÓN (OPCIONAL)
                    </p>

                    {/* Bump 1: WhatsApp */}
                    <button
                      type="button"
                      onClick={() => toggleIndividualBump('whatsapp')}
                      className={`w-full text-left p-4 rounded-xl border transition cursor-pointer ${
                        bumpBundle || bumpWhatsapp
                          ? 'border-[#26a9e0] bg-[#0e2d61]'
                          : 'border-white/15 bg-[#061126] hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          readOnly
                          checked={bumpBundle || bumpWhatsapp}
                          className="mt-1 accent-[#26a9e0] w-4 h-4 pointer-events-none"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-sm text-white flex items-center gap-1.5">
                              <MessageCircle className="w-4 h-4 text-[#22c55e] shrink-0" />
                              <span>Entrega por WhatsApp</span>
                            </span>
                            <span className="font-mono text-sm font-bold text-[#f0c75e] whitespace-nowrap tabular-nums">
                              + {formatUsd(CAKTO_PRODUCTS.whatsapp.priceUsd)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300 mt-1">
                            Recibe tu certificado también directo en tu WhatsApp con atención prioritaria.
                          </p>
                        </div>
                      </div>
                    </button>

                    {/* Bump 2: Credencial Cementera with live preview */}
                    <div
                      className={`rounded-xl border transition overflow-hidden ${
                        bumpBundle || bumpCredencial
                          ? 'border-[#d4a43a] bg-[#0e2d61]'
                          : 'border-white/15 bg-[#061126] hover:border-white/30'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleIndividualBump('credencial')}
                        className="w-full text-left p-4 cursor-pointer"
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            readOnly
                            checked={bumpBundle || bumpCredencial}
                            className="mt-1 accent-[#d4a43a] w-4 h-4 pointer-events-none"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-sm text-white">
                                Credencial Cementera
                              </span>
                              <span className="font-mono text-sm font-bold text-[#f0c75e] whitespace-nowrap tabular-nums">
                                + {formatUsd(CAKTO_PRODUCTS.credencial.priceUsd)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-300 mt-1">
                              Tarjeta horizontal azul y dorada con tu mascota, numeración y «{profile.aficionadoDesde}».
                            </p>
                          </div>
                        </div>
                      </button>
                      <div className="px-4 pb-4">
                        <CredencialCanvas
                          name={name}
                          certificateNumber={certificateNumber}
                          aficionadoDesde={profile.aficionadoDesde}
                          profileTitle={profile.title}
                          dateText={issuedDate}
                        />
                      </div>
                    </div>

                    {/* Bump 3: Chance Turbinada 10X */}
                    <button
                      type="button"
                      onClick={() => toggleIndividualBump('chance10x')}
                      className={`w-full text-left p-4 rounded-xl border transition cursor-pointer ${
                        bumpBundle || bumpChance10x
                          ? 'border-[#26a9e0] bg-[#0e2d61]'
                          : 'border-white/15 bg-[#061126] hover:border-white/30'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          readOnly
                          checked={bumpBundle || bumpChance10x}
                          className="mt-1 accent-[#26a9e0] w-4 h-4 pointer-events-none"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-sm text-white flex items-center gap-1.5">
                              <Zap className="w-4 h-4 text-[#f0c75e] shrink-0" />
                              <span>Chance Turbinada 10X</span>
                            </span>
                            <span className="font-mono text-sm font-bold text-[#f0c75e] whitespace-nowrap tabular-nums">
                              + {formatUsd(CAKTO_PRODUCTS.chance10x.priceUsd)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300 mt-1">
                            Multiplica por 10 tus números de la suerte en el Sorteo Bicampeón.
                          </p>
                        </div>
                      </div>
                    </button>

                    {/* Bump 4: ¡Llévate todo! Bundle */}
                    <button
                      type="button"
                      onClick={toggleBundle}
                      className={`w-full text-left p-4 rounded-xl border-2 transition cursor-pointer ${
                        bumpBundle
                          ? 'border-[#f0c75e] bg-gradient-to-br from-[#193b75] to-[#0b1e3d]'
                          : 'border-[#d4a43a]/60 bg-[#081933] hover:border-[#f0c75e]'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          readOnly
                          checked={bumpBundle}
                          className="mt-1 accent-[#f0c75e] w-4 h-4 pointer-events-none"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-sm text-[#f7dc8d] flex items-center gap-1.5">
                              <Star className="w-4 h-4 fill-[#f0c75e] text-[#f0c75e] shrink-0" />
                              <span>¡Llévate todo!</span>
                            </span>
                            <span className="font-mono text-sm font-bold text-white whitespace-nowrap tabular-nums">
                              + {formatUsd(CAKTO_PRODUCTS.bundle.priceUsd)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-200 mt-1 tabular-nums">
                            Los 3 extras juntos por{' '}
                            <strong>{formatUsd(CAKTO_PRODUCTS.bundle.priceUsd)}</strong> (por separado{' '}
                            <span className="line-through text-slate-400">
                              {formatUsd(CAKTO_PRODUCTS.bundle.separateTotalUsd)}
                            </span>
                            ). <strong className="text-[#f0c75e]">Ahorras {formatUsd(CAKTO_PRODUCTS.bundle.savingsUsd)}</strong>.
                          </p>
                        </div>
                      </div>
                    </button>
                  </div>

                  {/* Dynamic Total */}
                  <div className="border-t border-white/10 pt-4 flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-300">Total estimado</span>
                    <span className="font-display text-4xl font-extrabold text-white tabular-nums">
                      {formatUsd(totalUsd)}
                    </span>
                  </div>

                  {/* Checkout CTA Link (external Cakto with callback + tracking params preserved) */}
                  <a
                    href={checkoutHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[56px] px-6 rounded-xl bg-gradient-to-r from-[#d4a43a] to-[#f0c75e] text-[#061126] font-extrabold text-base tracking-wide flex items-center justify-center gap-2 shadow-[0_8px_28px_rgba(240,199,94,0.3)] hover:brightness-105 active:scale-[0.99] transition"
                  >
                    <span>GARANTIZAR MI CERTIFICADO</span>
                    <ArrowRight className="w-5 h-5" />
                  </a>

                  <div className="flex items-center justify-center gap-4 text-[11px] text-slate-300">
                    <span className="flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5 text-[#66c9f0]" />
                      Pago seguro
                    </span>
                    <span className="flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5 text-[#66c9f0]" />
                      Envío por correo
                    </span>
                    <span className="flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#f0c75e]" />
                      Garantía 7 días
                    </span>
                  </div>

                  <p className="text-[11px] text-center text-slate-400">
                    Todos los extras opcionales también se pueden agregar en la pantalla de pago seguro (ticket máximo {formatUsd(19.9)}).
                  </p>
                </div>

                {/* Guarantee Box */}
                <div className="rounded-xl border border-white/12 bg-[#0b1e3d] p-5 flex items-start gap-3.5">
                  <ShieldCheck className="w-8 h-8 text-[#f0c75e] shrink-0" />
                  <div>
                    <h3 className="font-display text-2xl font-bold text-white leading-none">
                      Garantía total de 7 días
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">
                      Tu compra está protegida. Si tienes algún problema con la recepción o personalización de tu certificado PDF, te damos soporte directo o reembolso dentro de los primeros 7 días.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* FAQ */}
            <div className="max-w-3xl mx-auto pt-4">
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white text-center mb-6">
                Preguntas frecuentes
              </h2>
              <div className="space-y-3">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div
                      key={item.q}
                      className="rounded-xl border border-white/12 bg-[#0b1e3d] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="w-full min-h-[54px] px-5 py-3.5 text-left flex items-center justify-between gap-4 font-semibold text-sm sm:text-base text-white cursor-pointer"
                      >
                        <span>{item.q}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#f0c75e] shrink-0 transition-transform ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="px-5 pb-4 text-xs sm:text-sm text-slate-300 leading-relaxed border-t border-white/8 pt-3">
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Penalty Minigame Modal */}
      {showPenalty && <PenaltyGameModal onClaimPrize={handleClaimPenaltyPrize} />}

      {/* Discreet Operator Test Drawer */}
      <TestConsoleDrawer
        open={testDrawerOpen}
        onClose={() => setTestDrawerOpen(false)}
        activeSessionId={sessionId}
        activeName={name}
        activeEmail=""
      />

      {/* Footer ONLY on Offer screen (never on quiz funnel steps) */}
      {step === 'offer' && (
        <footer className="border-t border-white/10 bg-[#040b18] py-8 px-4 sm:px-6 mt-auto">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
            <div>
              <p className="font-display text-lg font-bold tracking-wide text-white">
                DNA CELESTE · 2026
              </p>
              <p className="text-xs text-slate-400 mt-0.5">{DISCLAIMER_TEXT}</p>
            </div>
            <button
              type="button"
              onClick={() => setTestDrawerOpen(true)}
              className="text-xs text-slate-500 hover:text-slate-300 underline underline-offset-4 cursor-pointer"
            >
              Panel de pruebas
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
