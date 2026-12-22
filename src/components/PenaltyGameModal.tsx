import { useMemo, useState, type CSSProperties } from 'react';
import { Trophy, ArrowRight } from 'lucide-react';
import { CHECKOUT_PRICING, LOCAL_ASSET_URLS } from '../../shared/constants';

interface PenaltyGameModalProps {
  onClaimPrize: () => void;
  anchorPriceUsd?: number;
  priceUsd?: number;
  discountPercent?: number;
}

type CornerId = 'tl' | 'tr' | 'bl' | 'br';

const CORNERS: Array<{
  id: CornerId;
  label: string;
  targetClass: string;
  ballPos: { left: string; top: string; scale: number };
  keeperDive: string;
}> = [
  {
    id: 'tl',
    label: 'Ángulo superior izquierdo',
    targetClass: 'left-[3%] top-[5%]',
    ballPos: { left: '16%', top: '20%', scale: 0.56 },
    // Realistic lateral dive right — stays fully inside the goal frame under the crossbar
    keeperDive: 'translate(18%, 2%) rotate(66deg) scale(0.84)',
  },
  {
    id: 'tr',
    label: 'Ángulo superior derecho',
    targetClass: 'right-[3%] top-[5%]',
    ballPos: { left: '84%', top: '20%', scale: 0.56 },
    // Realistic lateral dive left — stays fully inside the goal frame under the crossbar
    keeperDive: 'translate(-18%, 2%) rotate(-66deg) scale(0.84)',
  },
  {
    id: 'bl',
    label: 'Esquina inferior izquierda',
    targetClass: 'left-[3%] bottom-[6%]',
    ballPos: { left: '16%', top: '57%', scale: 0.6 },
    // Realistic low lateral dive right — stays fallen inside the goal line
    keeperDive: 'translate(22%, 6%) rotate(74deg) scale(0.82)',
  },
  {
    id: 'br',
    label: 'Esquina inferior derecha',
    targetClass: 'right-[3%] bottom-[6%]',
    ballPos: { left: '84%', top: '57%', scale: 0.6 },
    // Realistic low lateral dive left — stays fallen inside the goal line
    keeperDive: 'translate(-22%, 6%) rotate(-74deg) scale(0.82)',
  },
];

const CONFETTI_COLORS = ['#26a9e0', '#0077c8', '#ffffff', '#f0c75e', '#d4a43a', '#66c9f0'];

interface ConfettiPiece {
  id: number;
  left: string;
  width: number;
  height: number;
  color: string;
  delay: string;
  duration: string;
  drift: string;
  rot: string;
  round: boolean;
}

export function PenaltyGameModal({
  onClaimPrize,
  discountPercent = CHECKOUT_PRICING.cakto.discountPercent,
}: PenaltyGameModalProps) {
  const [chosenCorner, setChosenCorner] = useState<CornerId | null>(null);
  const [goalScored, setGoalScored] = useState(false);

  const activeCorner = CORNERS.find((c) => c.id === chosenCorner);

  const confettiPieces = useMemo<ConfettiPiece[]>(() => {
    return Array.from({ length: 56 }, (_, i) => {
      const leftPct = (i * 19 + (i % 7) * 11) % 98;
      const isStrip = i % 3 !== 0;
      const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      const delayMs = (i % 14) * 110;
      const durationMs = 2600 + (i % 9) * 240;
      const driftPx = (i % 2 === 0 ? 1 : -1) * (18 + (i % 6) * 14);
      const rotDeg = (i % 2 === 0 ? 1 : -1) * (420 + (i % 5) * 160);
      return {
        id: i,
        left: `${leftPct}%`,
        width: isStrip ? 8 + (i % 4) : 9,
        height: isStrip ? 14 + (i % 6) : 9,
        color,
        delay: `${delayMs}ms`,
        duration: `${durationMs}ms`,
        drift: `${driftPx}px`,
        rot: `${rotDeg}deg`,
        round: !isStrip,
      };
    });
  }, []);

  const handleShoot = (corner: CornerId) => {
    if (chosenCorner) return; // 1 chance only
    setChosenCorner(corner);
    window.setTimeout(() => {
      setGoalScored(true);
    }, 560);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040b18]/92 backdrop-blur-sm p-2 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="penalty-title"
    >
      {/* Blue, white, and gold falling confetti burst across the screen on goal */}
      {goalScored && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[60] pointer-events-none overflow-hidden"
        >
          {confettiPieces.map((piece) => (
            <span
              key={piece.id}
              className="absolute top-0 animate-confetti-fall"
              style={
                {
                  left: piece.left,
                  width: `${piece.width}px`,
                  height: `${piece.height}px`,
                  backgroundColor: piece.color,
                  borderRadius: piece.round ? '9999px' : '2px',
                  animationDelay: piece.delay,
                  animationDuration: piece.duration,
                  '--confetti-drift': piece.drift,
                  '--confetti-rot': piece.rot,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}

      <div className="relative z-10 w-full max-w-xl rounded-2xl border border-[#d4a43a]/55 bg-gradient-to-b from-[#0b1e3d] to-[#061126] shadow-2xl overflow-hidden animate-fade-up flex flex-col max-h-[94dvh]">
        <div className="px-4 sm:px-6 pt-5 pb-3.5 text-center border-b border-white/10 shrink-0">
          <p className="text-[11px] sm:text-xs font-bold tracking-[0.18em] text-[#f0c75e] mb-1">
            DESAFÍO PENALTI · 1 OPORTUNIDAD
          </p>
          <h2
            id="penalty-title"
            className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white leading-none text-balance"
          >
            Haz un gol y gana tu premio
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1.5">
            {goalScored
              ? '¡GOOOOOL! Acabas de desbloquear el descuento del bicampeón.'
              : 'Elige una de las 4 esquinas de la portería para patear.'}
          </p>
        </div>

        {/* Stadium Goal Scene — tall & wide on mobile for comfortable finger taps */}
        <div className="p-2.5 sm:p-5 flex-1 flex flex-col justify-center">
          <div
            className={`relative mx-auto w-full aspect-[5/4] sm:aspect-[16/10] min-h-[290px] sm:min-h-[340px] rounded-xl overflow-hidden border border-white/15 bg-gradient-to-b from-[#0a2347] via-[#0e3970] to-[#11643d] ${
              goalScored ? 'animate-net-shake' : ''
            }`}
          >
            {/* Stadium spotlight glow */}
            <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#66c9f0]/28 to-transparent pointer-events-none" />

            {/* Pitch grass stripes */}
            <div className="absolute inset-x-0 bottom-0 h-[34%] bg-gradient-to-b from-[#166534] to-[#0d4623]">
              <div className="w-full h-full opacity-20 bg-[repeating-linear-gradient(90deg,transparent,transparent_28px,#ffffff_28px,#ffffff_30px)]" />
              <div className="absolute inset-x-0 top-0 h-1 bg-white/80" />
            </div>

            {/* Goal Frame — wide frame clipped cleanly so goalkeeper never escapes past posts or crossbar */}
            <div className="absolute left-[4%] right-[4%] top-[10%] bottom-[32%] border-[5px] border-b-0 border-white/95 rounded-t-md overflow-hidden shadow-[0_0_24px_rgba(255,255,255,0.2)]">
              {/* Net mesh */}
              <div
                className="w-full h-full opacity-35"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
                  backgroundSize: '20px 20px',
                }}
              />

              {/* 4 Corner Targets — well separated & finger-friendly */}
              {CORNERS.map((corner) => (
                <button
                  key={corner.id}
                  type="button"
                  disabled={Boolean(chosenCorner)}
                  onClick={() => handleShoot(corner.id)}
                  aria-label={corner.label}
                  className={`absolute ${corner.targetClass} z-20 w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 border-[#f0c75e] bg-[#061126]/70 shadow-[0_0_16px_rgba(240,199,94,0.45)] flex items-center justify-center transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-[#f0c75e] ${
                    chosenCorner
                      ? chosenCorner === corner.id
                        ? 'scale-110 bg-[#f0c75e]/45'
                        : 'opacity-25'
                      : 'hover:scale-110 active:scale-95 hover:bg-[#f0c75e]/35 cursor-pointer'
                  }`}
                >
                  <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full border-2 border-white flex items-center justify-center">
                    <span className="w-2 h-2 rounded-full bg-[#f0c75e]" />
                  </span>
                </button>
              ))}

              {/* Goalkeeper — centered with inline transform only (no Tailwind -translate-x-1/2), stays fallen inside the goal */}
              <div
                className="absolute left-1/2 bottom-0 h-[88%] z-10 flex items-end justify-center pointer-events-none"
                style={{
                  transformOrigin: '50% 90%',
                  transform: activeCorner
                    ? `translateX(-50%) ${activeCorner.keeperDive}`
                    : 'translateX(-50%)',
                  transition: 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <img
                  src={LOCAL_ASSET_URLS.goalkeeper}
                  alt="Portero"
                  width={418}
                  height={460}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  className="h-full w-auto max-w-none object-contain object-bottom select-none"
                />
              </div>
            </div>

            {/* Soccer Ball — responsive percentage trajectory directly into chosen corner */}
            <div
              className="absolute z-15 pointer-events-none"
              style={{
                left: activeCorner ? activeCorner.ballPos.left : '50%',
                top: activeCorner ? activeCorner.ballPos.top : '84%',
                transform: `translate(-50%, -50%) scale(${activeCorner ? activeCorner.ballPos.scale : 1}) rotate(${
                  activeCorner ? (activeCorner.id === 'tl' || activeCorner.id === 'bl' ? -300 : 300) : 0
                }deg)`,
                transition:
                  'left 520ms cubic-bezier(0.22, 1, 0.36, 1), top 520ms cubic-bezier(0.22, 1, 0.36, 1), transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <svg width="46" height="46" viewBox="0 0 42 42" fill="none" aria-hidden="true">
                <circle cx="21" cy="21" r="19" fill="#f8fafc" stroke="#0f172a" strokeWidth="2.5" />
                <polygon points="21,12 28,17 25,25 17,25 14,17" fill="#061126" />
                <line x1="21" y1="12" x2="21" y2="3" stroke="#061126" strokeWidth="2" />
                <line x1="28" y1="17" x2="38" y2="14" stroke="#061126" strokeWidth="2" />
                <line x1="25" y1="25" x2="32" y2="35" stroke="#061126" strokeWidth="2" />
                <line x1="17" y1="25" x2="10" y2="35" stroke="#061126" strokeWidth="2" />
                <line x1="14" y1="17" x2="4" y2="14" stroke="#061126" strokeWidth="2" />
              </svg>
            </div>

            {/* Goal overlay reveal */}
            {goalScored && (
              <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#061126]/62 backdrop-blur-[1.5px] animate-fade-up px-4 text-center">
                <Trophy className="w-11 h-11 text-[#f0c75e] mb-1.5" />
                <p className="font-display text-5xl font-extrabold tracking-wide text-white leading-none">
                  ¡GOOOOOL!
                </p>
                <p className="text-sm sm:text-base font-bold text-[#f0c75e] mt-2">
                  Premio desbloqueado: {discountPercent}% OFF
                </p>
                <p className="text-xs sm:text-sm text-slate-200 mt-1 tabular-nums">
                  De <span className="line-through opacity-75">$865</span> por solo{' '}
                  <strong className="text-white">$173 pesos</strong>
                </p>
                <p className="text-[10px] sm:text-[11px] text-slate-300 mt-0.5">
                  Precio final con IVA incluido
                </p>
              </div>
            )}
          </div>

          {goalScored ? (
            <button
              type="button"
              onClick={onClaimPrize}
              className="mt-4 w-full min-h-[54px] rounded-xl bg-gradient-to-r from-[#d4a43a] to-[#f0c75e] text-[#061126] font-extrabold text-sm sm:text-base tracking-wide flex items-center justify-center gap-2 shadow-[0_6px_24px_rgba(240,199,94,0.35)] hover:brightness-105 active:scale-[0.99] transition cursor-pointer"
            >
              <span>RECLAMAR MI PREMIO</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <p className="text-center text-xs text-slate-300 mt-3.5">
              {chosenCorner
                ? '¡Gran disparo!'
                : 'Toca cualquiera de los 4 objetivos dorados en la portería'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
