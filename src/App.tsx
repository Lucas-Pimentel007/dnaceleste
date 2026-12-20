import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  Lock,
  Mail,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ASSET_URLS,
  CERTIFICATE_MODELS,
  DEFAULT_CHECKOUT_URL,
  DISCLAIMER_TEXT,
  PROFILE_BY_P1,
  QUIZ_P1_OPTIONS,
  QUIZ_P2_OPTIONS,
  QUIZ_P3_OPTIONS,
  SORTEO_PRIZE_TEXT,
  buildCheckoutUrl,
  formatDateEsMx,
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
import { PenaltyGameModal } from './components/PenaltyGameModal';
import { SafeImage } from './components/SafeImage';

type FunnelStep = 'home' | 'quiz' | 'result' | 'models' | 'loading' | 'offer';

const ANTHEM_AUDIO_URL =
  '/assets/aistudio/YTSave.to_YouTube_Media_ESf9P_ZROR0_Hino-do-Cruz-Azul-Legendado_008_128k_0693cee7.m4a';
const ANTHEM_VOLUME = 0.18;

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
  const captured: Record<string, string> = {};
  if (typeof window === 'undefined') return captured;
  const params = new URLSearchParams(window.location.search);
  params.forEach((val, key) => {
    const cleanKey = key.trim();
    const cleanVal = val.trim();
    if (cleanKey.length > 0 && cleanVal.length > 0) {
      captured[cleanKey] = cleanVal;
    }
  });
  return captured;
}

function getMergedTrackingParams(base: Record<string, string>): Record<string, string> {
  const merged: Record<string, string> = { ...base };
  if (typeof window === 'undefined') return merged;
  const live = new URLSearchParams(window.location.search);
  live.forEach((val, key) => {
    const cleanKey = key.trim();
    const cleanVal = val.trim();
    if (cleanKey.length > 0 && cleanVal.length > 0) {
      merged[cleanKey] = cleanVal;
    }
  });
  return merged;
}

function appendParamsPreservingDestination(
  rawUrl: string,
  params: Record<string, string>
): string {
  try {
    const url = new URL(rawUrl, window.location.href);
    for (const [key, value] of Object.entries(params)) {
      if (key && value && !url.searchParams.has(key)) {
        url.searchParams.set(key, value);
      }
    }
    return url.toString();
  } catch {
    return rawUrl;
  }
}

function isExternalCheckoutUrl(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl, window.location.href);
    return (
      parsed.origin !== window.location.origin &&
      /cakto|checkout|pay\.|hotmart|kiwify|eduzz|monetizze|braip|stripe/i.test(parsed.href)
    );
  } catch {
    return false;
  }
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

  // Offer timer (12:00)
  const [secondsLeft, setSecondsLeft] = useState(12 * 60);

  const [checkoutBaseUrl, setCheckoutBaseUrl] = useState(DEFAULT_CHECKOUT_URL);

  // Background anthem audio state
  const [isMuted, setIsMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioStartedRef = useRef(false);
  const audioStoppedByCheckoutRef = useRef(false);
  const isMutedRef = useRef(false);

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

  const startAnthem = () => {
    if (audioStoppedByCheckoutRef.current || isMutedRef.current) return;
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = ANTHEM_VOLUME;
    audio.loop = true;
    audioStartedRef.current = true;
    if (audio.paused) {
      audio.play().catch(() => {
        // Autoplay blocked until next gesture
      });
    }
  };

  const stopAnthem = () => {
    audioStoppedByCheckoutRef.current = true;
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      audio.pause();
    }
  };

  const handleToggleMute = () => {
    const audio = audioRef.current;
    if (isMutedRef.current) {
      isMutedRef.current = false;
      setIsMuted(false);
      if (audio && !audioStoppedByCheckoutRef.current) {
        audio.volume = ANTHEM_VOLUME;
        audio.loop = true;
        audioStartedRef.current = true;
        audio.play().catch(() => {});
      }
    } else {
      isMutedRef.current = true;
      setIsMuted(true);
      if (audio && !audio.paused) {
        audio.pause();
      }
    }
  };

  // Start Cruz Azul anthem on the user's first tap/click anywhere in the funnel
  useEffect(() => {
    const onFirstGesture = (event: Event) => {
      if (audioStartedRef.current || audioStoppedByCheckoutRef.current || isMutedRef.current) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target?.closest?.('[data-mute-toggle="true"]') ||
        target?.closest?.('[data-checkout-link="true"]')
      ) {
        return;
      }
      startAnthem();
    };
    document.addEventListener('pointerdown', onFirstGesture, true);
    document.addEventListener('click', onFirstGesture, true);
    return () => {
      document.removeEventListener('pointerdown', onFirstGesture, true);
      document.removeEventListener('click', onFirstGesture, true);
    };
  }, []);

  const handleStartQuiz = () => {
    startAnthem();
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
    setSecondsLeft(12 * 60);
    setStep('offer');
    scrollToTop();
  };

  const checkoutHref = useMemo(() => {
    const callbackId = sessionId || 'preview-session';
    const merged = getMergedTrackingParams(trackingRef.current);
    return buildCheckoutUrl(checkoutBaseUrl, callbackId, merged);
  }, [checkoutBaseUrl, sessionId, step]);

  // Force all current URL params onto any external checkout links, forms, or iframes
  // without blocking native <a href> navigation so LowTrack pixel fires InitiateCheckout.
  useEffect(() => {
    const syncCheckoutTargets = () => {
      const merged = getMergedTrackingParams(trackingRef.current);
      if (Object.keys(merged).length === 0) return;

      document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((anchor) => {
        const href = anchor.getAttribute('href') || '';
        if (anchor.dataset.checkoutLink === 'true' || isExternalCheckoutUrl(href)) {
          const updated = appendParamsPreservingDestination(href, merged);
          if (updated !== anchor.href) {
            anchor.setAttribute('href', updated);
          }
        }
      });

      document.querySelectorAll<HTMLFormElement>('form[action]').forEach((form) => {
        const action = form.getAttribute('action') || '';
        if (isExternalCheckoutUrl(action)) {
          const updated = appendParamsPreservingDestination(action, merged);
          if (updated !== action) {
            form.setAttribute('action', updated);
          }
        }
      });

      document.querySelectorAll<HTMLIFrameElement>('iframe[src]').forEach((iframe) => {
        const src = iframe.getAttribute('src') || '';
        if (isExternalCheckoutUrl(src)) {
          const updated = appendParamsPreservingDestination(src, merged);
          if (updated !== src) {
            iframe.setAttribute('src', updated);
          }
        }
      });
    };

    syncCheckoutTargets();

    const handleBeforeClick = (event: Event) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute('href') || '';
      if (anchor.dataset.checkoutLink === 'true' || isExternalCheckoutUrl(href)) {
        const merged = getMergedTrackingParams(trackingRef.current);
        const updated = appendParamsPreservingDestination(href, merged);
        if (updated !== anchor.href) {
          anchor.setAttribute('href', updated);
        }
      }
    };

    document.addEventListener('pointerdown', handleBeforeClick, true);
    document.addEventListener('focusin', handleBeforeClick, true);
    return () => {
      document.removeEventListener('pointerdown', handleBeforeClick, true);
      document.removeEventListener('focusin', handleBeforeClick, true);
    };
  }, [step, checkoutHref]);

  const timerMinutes = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const timerSeconds = String(secondsLeft % 60).padStart(2, '0');

  const isScrollableStep = step === 'offer' || step === 'models';

  return (
    <div
      className={
        isScrollableStep
          ? 'min-h-screen w-full flex flex-col bg-[#061126] text-slate-100'
          : 'h-[100dvh] w-full flex flex-col overflow-hidden bg-[#061126] text-slate-100'
      }
    >
      {/* Background Cruz Azul Anthem Audio (looping low volume until checkout click) */}
      <audio ref={audioRef} src={ANTHEM_AUDIO_URL} loop preload="auto" className="hidden" />

      {/* Fixed Mute / Unmute Button — top-right corner of ALL funnel screens */}
      <button
        type="button"
        data-mute-toggle="true"
        onClick={handleToggleMute}
        aria-label={isMuted ? 'Activar música del himno' : 'Silenciar música del himno'}
        title={isMuted ? 'Activar sonido' : 'Silenciar'}
        className="fixed top-2 right-3 sm:top-2.5 sm:right-4 z-[70] w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-[#f0c75e]/45 bg-[#061126]/88 backdrop-blur-md text-[#f0c75e] flex items-center justify-center shadow-lg hover:border-[#f0c75e] hover:bg-[#0b1e3d] active:scale-95 transition cursor-pointer"
      >
        {isMuted ? <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" /> : <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />}
      </button>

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

      {/* Minimal Header (quiz screens) / "Tu oferta" progress header (offer screen) */}
      {step === 'offer' ? (
        <header className="shrink-0 z-30 sticky top-0 bg-[#040b18]/94 backdrop-blur-md border-b border-white/10">
          <div className="max-w-lg mx-auto px-4 pr-16 h-13 sm:h-14 flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[11px] font-bold tracking-[0.16em] text-[#f0c75e] uppercase">
                  Tu oferta
                </span>
                <span className="text-[11px] font-semibold text-slate-300 tabular-nums">95%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/12 overflow-hidden">
                <div className="h-full w-[95%] rounded-full bg-gradient-to-r from-[#26a9e0] to-[#f0c75e]" />
              </div>
            </div>
          </div>
        </header>
      ) : (
        <header
          className={`shrink-0 z-30 h-12 sm:h-14 bg-[#040b18]/92 backdrop-blur-md border-b border-white/10 ${
            step === 'models' ? 'sticky top-0' : ''
          }`}
        >
          <div className="max-w-5xl mx-auto h-full px-14 flex items-center justify-center">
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
      )}

      {/* Main Content */}
      <main
        className={
          isScrollableStep
            ? 'flex-1 w-full flex flex-col'
            : 'flex-1 min-h-0 w-full flex flex-col overflow-hidden'
        }
      >
        {/* STEP 1: HOME — Exact 100dvh, zero scroll, CTA pinned at bottom, zero footer/text below CTA */}
        {step === 'home' && (
          <section className="flex-1 min-h-0 w-full flex flex-col justify-between bg-gradient-to-b from-[#0b234d] via-[#061126] to-[#061126] animate-fade-up overflow-hidden">
            <div className="flex-1 min-h-0 w-full max-w-5xl mx-auto px-4 sm:px-6 flex flex-col lg:grid lg:grid-cols-12 items-center justify-center gap-4 sm:gap-6 lg:gap-10 py-3">
              {/* Hero Fan Image */}
              <div className="w-full max-w-[340px] sm:max-w-[420px] lg:max-w-none lg:col-span-6 lg:order-2 flex items-center justify-center">
                <div className="relative w-full max-h-[38dvh] lg:max-h-[60dvh] flex items-center justify-center">
                  <SafeImage
                    src={ASSET_URLS.hero}
                    alt="Colección de 4 modelos de certificados conmemorativos DNA Celeste Edición Bicampeón 2026"
                    loading="eager"
                    fetchPriority="high"
                    width={2703}
                    height={2035}
                    className="w-full h-full max-h-[38dvh] lg:max-h-[60dvh] object-contain"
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
                <div className="rounded-2xl border border-white/12 bg-[#0b1e3d] p-4 sm:p-6 flex flex-col max-h-full overflow-hidden">
                  <div className="w-full aspect-video max-h-[24dvh] rounded-xl overflow-hidden bg-[#061126] mb-3 shrink-0">
                    <SafeImage
                      src="https://i.ibb.co/wZfyxtRT/FILE-2.webp"
                      alt="Origen de tu pasión por el Cruz Azul"
                      loading="eager"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="text-[11px] font-bold tracking-[0.2em] text-[#66c9f0] mb-1">
                    ORIGEN DE TU PASIÓN
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight mb-3 text-balance">
                    ¿Cómo nació tu pasión por el Cruz Azul?
                  </h2>
                  <div className="space-y-2">
                    {QUIZ_P1_OPTIONS.map((opt) => {
                      const active = p1 === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleQuizAnswer(0, opt.value, opt.toast)}
                          className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl border text-left font-semibold text-xs sm:text-sm flex items-center justify-between gap-3 transition cursor-pointer ${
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

        {/* STEP 4: MODEL SELECTION — Scrollable vertical stack of 4 large full-width cards with fixed bottom CTA */}
        {step === 'models' && (
          <>
            <section className="w-full max-w-lg mx-auto px-3 sm:px-5 pt-4 pb-28 animate-fade-up">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="min-w-0">
                  <p className="text-[11px] sm:text-xs font-bold tracking-[0.18em] text-[#f0c75e] truncate">
                    VISTA PREVIA · {certificateNumber}
                  </p>
                  <h2 className="font-display text-3xl sm:text-4xl font-extrabold text-white leading-tight truncate">
                    Elige tu modelo favorito
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStep('result');
                    scrollToTop();
                  }}
                  className="text-xs font-semibold text-[#90d8f7] hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Editar nombre
                </button>
              </div>

              <div className="flex flex-col gap-5">
                {CERTIFICATE_MODELS.map((m) => {
                  const isSelected = selectedModelId === m.id;
                  const isRecommended = recommendedModelId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedModelId(m.id)}
                      aria-pressed={isSelected}
                      className={`relative w-full text-left rounded-2xl overflow-hidden border-2 transition cursor-pointer flex flex-col ${
                        isSelected
                          ? isRecommended
                            ? 'border-[#f0c75e] bg-[#103063] shadow-[0_0_32px_rgba(240,199,94,0.52)] ring-2 ring-[#f7dc8d]/70'
                            : 'border-[#f0c75e] bg-[#0e2a59] shadow-[0_0_26px_rgba(240,199,94,0.4)] ring-2 ring-[#f0c75e]/60'
                          : isRecommended
                            ? 'border-[#f0c75e] bg-[#0d254f] shadow-[0_0_24px_rgba(240,199,94,0.38)]'
                            : 'border-white/15 bg-[#0b1e3d] hover:border-[#26a9e0]'
                      }`}
                    >
                      <div className="relative p-2 sm:p-2.5 bg-[#061126]">
                        {isRecommended && (
                          <div className="absolute top-3.5 left-3.5 z-10 inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 bg-gradient-to-r from-[#b8871f] via-[#f7dc8d] to-[#d4a43a] text-[#040b18] font-extrabold text-[11px] sm:text-xs tracking-wider uppercase animate-gold-shimmer pointer-events-none">
                            <Sparkles className="w-3.5 h-3.5 shrink-0 fill-[#040b18]" />
                            <span>COMBINA CONTIGO</span>
                          </div>
                        )}
                        <CertificateCanvas
                          modelId={m.id}
                          name={name}
                          dateText={issuedDate}
                          certificateNumber={certificateNumber}
                          showWatermark={true}
                        />
                      </div>
                      <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs leading-tight">
                            <span className="font-mono text-[#66c9f0]">Modelo {m.code}</span>
                            {isRecommended && (
                              <span className="font-bold text-[#f0c75e]"> · Recomendado</span>
                            )}
                          </p>
                          <h3 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight mt-0.5">
                            {m.title}
                          </h3>
                        </div>
                        <div
                          className={`w-8 h-8 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                            isSelected
                              ? 'border-[#f0c75e] bg-[#f0c75e] text-[#061126] shadow-[0_0_12px_rgba(240,199,94,0.6)]'
                              : 'border-white/35 bg-[#061126]/60'
                          }`}
                        >
                          {isSelected && <Check className="w-4.5 h-4.5 stroke-[3]" />}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Fixed bottom Continue bar — always visible during scroll without covering content */}
            <div className="fixed bottom-0 inset-x-0 z-30 bg-[#040b18]/94 backdrop-blur-md border-t border-white/10 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
              <div className="max-w-lg mx-auto">
                <button
                  type="button"
                  disabled={savingModel}
                  onClick={handleConfirmModel}
                  className="w-full min-h-[54px] px-8 rounded-xl bg-gradient-to-r from-[#d4a43a] to-[#f0c75e] text-[#061126] font-extrabold text-sm sm:text-base tracking-wide flex items-center justify-center gap-2 shadow-[0_6px_24px_rgba(240,199,94,0.3)] hover:brightness-105 active:scale-[0.99] transition cursor-pointer disabled:opacity-60"
                >
                  <span>{savingModel ? 'GUARDANDO…' : 'CONTINUAR CON ESTE MODELO'}</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </>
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
                  En unos segundos te espera un desafío de penalti para ganar un descuento exclusivo y participar por la {SORTEO_PRIZE_TEXT}.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* STEP 7: OFFER — Quiz-result style vertical layout (NOT a sales page, no FAQ/guarantee/testimonials/footer) */}
        {step === 'offer' && (
          <section className="w-full max-w-lg mx-auto px-4 pt-4 pb-8 animate-fade-up space-y-4">
            {/* Large Personalized Watermarked Certificate Preview */}
            <div className="rounded-2xl border-2 border-[#d4a43a]/55 bg-[#0b1e3d] p-2 sm:p-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
              <CertificateCanvas
                modelId={selectedModelId}
                name={name}
                dateText={issuedDate}
                certificateNumber={certificateNumber}
                showWatermark={true}
              />
            </div>

            {/* Celebration Heading */}
            <div className="text-center pt-1">
              <h1 className="font-display text-[clamp(2.2rem,9.5vw,3.1rem)] font-extrabold tracking-tight text-white leading-[0.98] text-balance">
                ¡FELICIDADES, CAMPEÓN!
              </h1>
              <p className="mt-1.5 text-base sm:text-lg font-semibold text-[#90d8f7]">
                ¡Tu certificado está listo!
              </p>
            </div>

            {/* Price Card — USD only */}
            <div className="relative rounded-2xl border-2 border-[#f0c75e]/70 bg-gradient-to-b from-[#0e2a59] to-[#0b1e3d] px-5 py-4 text-center shadow-[0_8px_28px_rgba(240,199,94,0.18)]">
              <span className="inline-block mb-2 rounded-md bg-gradient-to-r from-[#d4a43a] to-[#f0c75e] px-3 py-0.5 text-[11px] font-extrabold tracking-[0.14em] text-[#061126] uppercase">
                50% OFF
              </span>
              <p className="text-base sm:text-lg font-bold text-slate-200 tabular-nums">
                De{' '}
                <span className="line-through text-slate-400 font-semibold">US$ 14</span>{' '}
                por solo{' '}
                <span className="font-display text-4xl sm:text-5xl font-extrabold text-white align-middle ml-1">
                  US$ 7
                </span>
              </p>
            </div>

            {/* Claimed Prize Card with live countdown */}
            <div className="rounded-2xl border border-[#d4a43a]/50 bg-[#091b3a] px-4 py-3.5 text-center space-y-1.5">
              <div className="flex items-center justify-center gap-2 text-sm font-extrabold text-[#f7dc8d]">
                <Trophy className="w-4 h-4 shrink-0 text-[#f0c75e]" />
                <span>Premio rescatado: 50% OFF + Bono Secreto</span>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-slate-200 tabular-nums">
                Tu Bono Secreto expira en:{' '}
                <span className="font-mono font-extrabold text-[#f0c75e]">
                  {timerMinutes}:{timerSeconds}
                </span>
              </p>
            </div>

            {/* Checklist: Lo que recibirás */}
            <div className="rounded-2xl border border-white/12 bg-[#0b1e3d] p-5 space-y-3">
              <h2 className="font-display text-2xl font-extrabold text-white leading-none">
                Lo que recibirás:
              </h2>
              <ul className="space-y-2.5 text-sm text-slate-100">
                {[
                  'certificado personalizado con tu nombre',
                  'archivo digital en alta calidad, listo para imprimir y enmarcar',
                  'numeración conmemorativa individual',
                  'Bono Secreto, premio de tu penal',
                  'participación en el Sorteo Bicampeón, según reglamento',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="w-4.5 h-4.5 text-[#f0c75e] shrink-0 mt-0.5 stroke-[2.8]" />
                    <span className="leading-snug">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Sorteo Bicampeón Preview Card */}
            <div className="rounded-2xl border border-[#26a9e0]/40 bg-gradient-to-b from-[#0b234d] to-[#061126] p-4 sm:p-5 space-y-3">
              <h2 className="font-display text-2xl font-extrabold text-white text-center leading-none">
                También podrás concursar por:
              </h2>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
                <div className="space-y-1.5 text-center">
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
                  <p className="text-[11px] font-semibold text-slate-200 leading-tight">
                    camiseta oficial del Cruz Azul
                  </p>
                </div>

                <span
                  aria-hidden="true"
                  className="font-display text-3xl font-extrabold text-[#f0c75e] -mt-5"
                >
                  +
                </span>

                <div className="space-y-1.5 text-center">
                  <div className="rounded-xl overflow-hidden border border-white/15 aspect-[4/3] bg-[#061126]">
                    <SafeImage
                      src={ASSET_URLS.raffleCup}
                      alt="Vaso térmico, taza y llavero conmemorativos"
                      loading="lazy"
                      width={1448}
                      height={1086}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <p className="text-[11px] font-semibold text-slate-200 leading-tight">
                    vaso térmico + taza + llavero
                  </p>
                </div>
              </div>
            </div>

            {/* Email Delivery Line */}
            <p className="text-xs sm:text-sm text-slate-200 text-center leading-relaxed px-2 flex items-start justify-center gap-2">
              <Mail className="w-4 h-4 text-[#66c9f0] shrink-0 mt-0.5" />
              <span>
                Recibe tu certificado personalizado directamente en tu correo.
              </span>
            </p>

            {/* Primary Gold Checkout CTA — real <a href> so LowTrack fires InitiateCheckout; stops anthem passively */}
            <div className="pt-1 space-y-3">
              <a
                href={checkoutHref}
                target="_blank"
                rel="noopener noreferrer"
                data-checkout-link="true"
                onClick={stopAnthem}
                className="w-full min-h-[58px] px-6 rounded-xl bg-gradient-to-r from-[#d4a43a] to-[#f0c75e] text-[#061126] font-extrabold text-base sm:text-lg tracking-wide flex items-center justify-center gap-2 shadow-[0_8px_28px_rgba(240,199,94,0.34)] hover:brightness-105 active:scale-[0.99] transition"
              >
                <span>RECIBIR MI CERTIFICADO</span>
                <ArrowRight className="w-5 h-5" />
              </a>

              <p className="flex items-center justify-center gap-1.5 text-xs font-medium text-slate-300">
                <Lock className="w-3.5 h-3.5 text-[#66c9f0]" />
                <span>Pago seguro · Entrega digital</span>
              </p>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setStep('models');
                    scrollToTop();
                  }}
                  className="text-xs font-semibold text-slate-400 hover:text-white underline underline-offset-4 transition cursor-pointer"
                >
                  Elegir otro modelo
                </button>
              </div>
            </div>

            {/* Small legal notice (no footer anywhere) */}
            <p className="text-[11px] text-slate-400 text-center pt-2 leading-snug">
              {DISCLAIMER_TEXT}
            </p>
          </section>
        )}
      </main>

      {/* Penalty Minigame Modal */}
      {showPenalty && <PenaltyGameModal onClaimPrize={handleClaimPenaltyPrize} />}
    </div>
  );
}
