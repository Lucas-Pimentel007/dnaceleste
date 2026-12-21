import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Award, Volume2, VolumeX } from 'lucide-react';
import {
  CHECKOUT_PRICING,
  LOCAL_ASSET_URLS,
  PROFILE_BY_P1,
  buildCheckoutUrlForProvider,
  formatDateEsMx,
  generateCertificateNumber,
  generateSessionShortCode,
  getCheckoutProvider,
  getRecommendedModelId,
  resolveValidCheckoutUrl,
  type CheckoutConfig,
  type ModelId,
  type P1Answer,
  type P2Answer,
  type P3Answer,
  type QuizAnswers,
} from '../shared/constants';
import { SafeImage } from './components/SafeImage';

// Lazy-loaded funnel steps so the initial home payload stays minimal
const QuizStep = lazy(() => import('./components/steps/QuizStep'));
const ResultStep = lazy(() => import('./components/steps/ResultStep'));
const ModelsStep = lazy(() => import('./components/steps/ModelsStep'));
const LoadingStep = lazy(() => import('./components/steps/LoadingStep'));
const OfferStep = lazy(() => import('./components/steps/OfferStep'));
const PenaltyGameModal = lazy(() =>
  import('./components/PenaltyGameModal').then((m) => ({ default: m.PenaltyGameModal }))
);

type FunnelStep = 'home' | 'quiz' | 'result' | 'models' | 'loading' | 'offer';

const ANTHEM_AUDIO_URL = '/audio/hino-cruz-azul.m4a';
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

function readLocalSession(): Record<string, unknown> {
  try {
    const raw = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    localStorage.removeItem(LOCAL_SESSION_KEY);
    return {};
  } catch {
    try {
      localStorage.removeItem(LOCAL_SESSION_KEY);
    } catch {
      // ignore storage cleanup errors
    }
    return {};
  }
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
  try {
    const params = new URLSearchParams(window.location.search);
    params.forEach((val, key) => {
      const cleanKey = key.trim();
      const cleanVal = val.trim();
      if (cleanKey.length > 0 && cleanVal.length > 0) {
        captured[cleanKey] = cleanVal;
      }
    });
  } catch {
    // ignore malformed location.search
  }
  return captured;
}

function getMergedTrackingParams(base: Record<string, string>): Record<string, string> {
  const merged: Record<string, string> = { ...base };
  if (typeof window === 'undefined') return merged;
  try {
    const live = new URLSearchParams(window.location.search);
    live.forEach((val, key) => {
      const cleanKey = key.trim();
      const cleanVal = val.trim();
      if (cleanKey.length > 0 && cleanVal.length > 0) {
        merged[cleanKey] = cleanVal;
      }
    });
  } catch {
    // ignore malformed location.search
  }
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

function StepFallback() {
  return (
    <div className="flex-1 flex items-center justify-center bg-[#061126]">
      <div className="w-8 h-8 rounded-full border-3 border-[#26a9e0]/25 border-t-[#f0c75e] animate-spin" />
    </div>
  );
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
  const [sessionShortCode, setSessionShortCode] = useState<string>(() =>
    generateSessionShortCode()
  );
  const [certificateNumber, setCertificateNumber] = useState<string>(() =>
    generateCertificateNumber()
  );
  const [selectedModelId, setSelectedModelId] = useState<ModelId>('cementero-corazon');
  const [savingModel, setSavingModel] = useState(false);

  const [loadingStage, setLoadingStage] = useState(0);
  const [showPenalty, setShowPenalty] = useState(false);

  // Offer timer (12:00)
  const [secondsLeft, setSecondsLeft] = useState(12 * 60);

  const [checkoutConfig, setCheckoutConfig] = useState<CheckoutConfig>(CHECKOUT_PRICING.cakto);

  // Background anthem audio state — src is attached lazily only on first user gesture
  const [isMuted, setIsMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioStartedRef = useRef(false);
  const audioStoppedByCheckoutRef = useRef(false);
  const isMutedRef = useRef(false);

  const trackingRef = useRef<Record<string, string>>(captureInitialTrackingParams());
  const toastTimerRef = useRef<number | null>(null);
  const issuedDate = useMemo(() => formatDateEsMx(new Date()), []);

  // Validate any existing localStorage entry once on mount so stale/corrupted data never causes issues
  useEffect(() => {
    readLocalSession();
  }, []);

  // Load single atomic checkout config (provider, price, anchor, checkoutUrl) from backend
  useEffect(() => {
    fetch('/api/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || typeof data !== 'object') return;
        const provider = getCheckoutProvider(data.provider);
        const defaults = CHECKOUT_PRICING[provider];
        setCheckoutConfig({
          provider,
          checkoutUrl: resolveValidCheckoutUrl(data.checkoutUrl, defaults.checkoutUrl),
          priceUsd:
            typeof data.priceUsd === 'number' && Number.isFinite(data.priceUsd)
              ? data.priceUsd
              : defaults.priceUsd,
          anchorPriceUsd:
            typeof data.anchorPriceUsd === 'number' && Number.isFinite(data.anchorPriceUsd)
              ? data.anchorPriceUsd
              : defaults.anchorPriceUsd,
          discountPercent:
            typeof data.discountPercent === 'number' && Number.isFinite(data.discountPercent)
              ? data.discountPercent
              : defaults.discountPercent,
        });
      })
      .catch(() => {
        // Keep default Cakto config atomically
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

  const ensureAudioSource = (audio: HTMLAudioElement) => {
    if (!audio.getAttribute('src')) {
      audio.setAttribute('src', ANTHEM_AUDIO_URL);
    }
  };

  const startAnthem = () => {
    if (audioStoppedByCheckoutRef.current || isMutedRef.current) return;
    const audio = audioRef.current;
    if (!audio) return;
    ensureAudioSource(audio);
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
        ensureAudioSource(audio);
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
    const clientShortCode = sessionShortCode || generateSessionShortCode();
    const fallbackModelId = recommendedModelId;
    const fallbackCertNumber = certificateNumber || generateCertificateNumber();
    const nowIso = new Date().toISOString();

    const localSessionRecord = {
      id: fallbackId,
      shortCode: clientShortCode,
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
            shortCode: clientShortCode,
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
      setSessionShortCode(session.shortCode || clientShortCode);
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
      setSessionShortCode(clientShortCode);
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
    const existing = readLocalSession();
    saveLocalSession({
      ...existing,
      id: sessionId || (typeof existing.id === 'string' ? existing.id : generateClientUuid()),
      shortCode:
        sessionShortCode ||
        (typeof existing.shortCode === 'string' ? existing.shortCode : generateSessionShortCode()),
      name: name.trim() || (typeof existing.name === 'string' ? existing.name : ''),
      quizAnswers: activeAnswers,
      modelId: selectedModelId,
      certificateNumber,
      trackingParams: trackingRef.current,
      updatedAt: new Date().toISOString(),
    });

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
    return buildCheckoutUrlForProvider(
      checkoutConfig.provider,
      checkoutConfig.checkoutUrl,
      callbackId,
      sessionShortCode,
      merged
    );
  }, [checkoutConfig, sessionId, sessionShortCode, step]);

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
      {/* Background Cruz Azul Anthem Audio — preload=none & no src until first user interaction */}
      <audio ref={audioRef} loop preload="none" className="hidden" />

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
        {/* STEP 1: HOME — Renders immediately with zero lazy delay */}
        {step === 'home' && (
          <section className="flex-1 min-h-0 w-full flex flex-col justify-between bg-gradient-to-b from-[#0b234d] via-[#061126] to-[#061126] animate-fade-up overflow-hidden">
            <div className="flex-1 min-h-0 w-full max-w-5xl mx-auto px-4 sm:px-6 flex flex-col lg:grid lg:grid-cols-12 items-center justify-center gap-4 sm:gap-6 lg:gap-10 py-3">
              {/* Hero Fan Image (LCP) */}
              <div className="w-full max-w-[340px] sm:max-w-[420px] lg:max-w-none lg:col-span-6 lg:order-2 flex items-center justify-center">
                <div className="relative w-full max-h-[38dvh] lg:max-h-[60dvh] flex items-center justify-center">
                  <SafeImage
                    src={LOCAL_ASSET_URLS.hero}
                    alt="Colección de 4 modelos de certificados conmemorativos DNA Celeste Edición Bicampeón 2026"
                    loading="eager"
                    decoding="async"
                    fetchPriority="high"
                    width={920}
                    height={693}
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

        {/* Lazy-loaded subsequent funnel steps */}
        {step !== 'home' && (
          <Suspense fallback={<StepFallback />}>
            {step === 'quiz' && (
              <QuizStep
                quizIndex={quizIndex}
                p1={p1}
                p2={p2}
                p3={p3}
                onBack={handleQuizBack}
                onAnswer={handleQuizAnswer}
              />
            )}

            {step === 'result' && (
              <ResultStep
                activeAnswers={activeAnswers}
                name={name}
                formError={formError}
                savingSession={savingSession}
                onNameChange={setName}
                onSubmit={handleCreateSession}
              />
            )}

            {step === 'models' && (
              <ModelsStep
                name={name}
                issuedDate={issuedDate}
                certificateNumber={certificateNumber}
                selectedModelId={selectedModelId}
                recommendedModelId={recommendedModelId}
                savingModel={savingModel}
                onSelectModel={setSelectedModelId}
                onEditName={() => {
                  setStep('result');
                  scrollToTop();
                }}
                onConfirmModel={handleConfirmModel}
              />
            )}

            {step === 'loading' && (
              <LoadingStep
                selectedModelId={selectedModelId}
                name={name}
                certificateNumber={certificateNumber}
                loadingStage={loadingStage}
              />
            )}

            {step === 'offer' && (
              <OfferStep
                selectedModelId={selectedModelId}
                name={name}
                issuedDate={issuedDate}
                certificateNumber={certificateNumber}
                timerMinutes={timerMinutes}
                timerSeconds={timerSeconds}
                checkoutHref={checkoutHref}
                anchorPriceUsd={checkoutConfig.anchorPriceUsd}
                priceUsd={checkoutConfig.priceUsd}
                discountPercent={checkoutConfig.discountPercent}
                onCheckoutClick={stopAnthem}
                onChooseOtherModel={() => {
                  setStep('models');
                  scrollToTop();
                }}
              />
            )}
          </Suspense>
        )}
      </main>

      {/* Penalty Minigame Modal (lazy-loaded only when triggered) */}
      {showPenalty && (
        <Suspense fallback={null}>
          <PenaltyGameModal
            onClaimPrize={handleClaimPenaltyPrize}
            anchorPriceUsd={checkoutConfig.anchorPriceUsd}
            priceUsd={checkoutConfig.priceUsd}
            discountPercent={checkoutConfig.discountPercent}
          />
        </Suspense>
      )}
    </div>
  );
}
