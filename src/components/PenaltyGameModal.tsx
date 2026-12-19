import { useState } from 'react';
import { Trophy, ArrowRight } from 'lucide-react';

interface PenaltyGameModalProps {
  onClaimPrize: () => void;
}

type CornerId = 'tl' | 'tr' | 'bl' | 'br';

const CORNERS: Array<{
  id: CornerId;
  label: string;
  targetClass: string;
  ballStyle: string;
  keeperDive: string;
}> = [
  {
    id: 'tl',
    label: 'Ángulo superior izquierdo',
    targetClass: 'left-[10%] top-[14%]',
    ballStyle: 'translate(-128px, -118px) scale(0.55)',
    keeperDive: 'translate(78px, 8px) rotate(22deg)',
  },
  {
    id: 'tr',
    label: 'Ángulo superior derecho',
    targetClass: 'right-[10%] top-[14%]',
    ballStyle: 'translate(128px, -118px) scale(0.55)',
    keeperDive: 'translate(-78px, 8px) rotate(-22deg)',
  },
  {
    id: 'bl',
    label: 'Esquina inferior izquierda',
    targetClass: 'left-[10%] bottom-[16%]',
    ballStyle: 'translate(-128px, -48px) scale(0.58)',
    keeperDive: 'translate(76px, -28px) rotate(-20deg)',
  },
  {
    id: 'br',
    label: 'Esquina inferior derecha',
    targetClass: 'right-[10%] bottom-[16%]',
    ballStyle: 'translate(128px, -48px) scale(0.58)',
    keeperDive: 'translate(-76px, -28px) rotate(20deg)',
  },
];

export function PenaltyGameModal({ onClaimPrize }: PenaltyGameModalProps) {
  const [chosenCorner, setChosenCorner] = useState<CornerId | null>(null);
  const [goalScored, setGoalScored] = useState(false);

  const activeCorner = CORNERS.find((c) => c.id === chosenCorner);

  const handleShoot = (corner: CornerId) => {
    if (chosenCorner) return; // 1 chance only
    setChosenCorner(corner);
    setTimeout(() => {
      setGoalScored(true);
    }, 520);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#040b18]/90 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="penalty-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#d4a43a]/50 bg-gradient-to-b from-[#0b1e3d] to-[#061126] shadow-2xl overflow-hidden animate-fade-up">
        <div className="px-6 pt-6 pb-4 text-center border-b border-white/10">
          <p className="text-xs font-bold tracking-[0.18em] text-[#f0c75e] mb-1">
            DESAFÍO PENALTI · 1 OPORTUNIDAD
          </p>
          <h2
            id="penalty-title"
            className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white text-balance"
          >
            Haz un gol y gana tu premio
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            {goalScored
              ? '¡GOOOOOL! Acabas de desbloquear el descuento del bicampeón.'
              : 'Elige una de las 4 esquinas de la portería para patear.'}
          </p>
        </div>

        {/* Stadium Goal Scene */}
        <div className="p-5">
          <div
            className={`relative mx-auto w-full aspect-[16/10] rounded-xl overflow-hidden border border-white/15 bg-gradient-to-b from-[#0a2347] via-[#0e3970] to-[#11643d] ${
              goalScored ? 'animate-net-shake' : ''
            }`}
          >
            {/* Stadium spotlight glow */}
            <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#66c9f0]/25 to-transparent pointer-events-none" />

            {/* Pitch grass stripes */}
            <div className="absolute inset-x-0 bottom-0 h-[34%] bg-gradient-to-b from-[#166534] to-[#0d4623]">
              <div className="w-full h-full opacity-20 bg-[repeating-linear-gradient(90deg,transparent,transparent_28px,#ffffff_28px,#ffffff_30px)]" />
              <div className="absolute inset-x-0 top-0 h-1 bg-white/75" />
            </div>

            {/* Goal Frame */}
            <div className="absolute left-[8%] right-[8%] top-[12%] bottom-[32%] border-[5px] border-b-0 border-white/95 rounded-t-md shadow-[0_0_24px_rgba(255,255,255,0.2)]">
              {/* Net mesh */}
              <div
                className="w-full h-full opacity-35"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
                  backgroundSize: '20px 20px',
                }}
              />

              {/* 4 Corner Targets */}
              {CORNERS.map((corner) => (
                <button
                  key={corner.id}
                  type="button"
                  disabled={Boolean(chosenCorner)}
                  onClick={() => handleShoot(corner.id)}
                  aria-label={corner.label}
                  className={`absolute ${corner.targetClass} w-12 h-12 min-w-[44px] min-h-[44px] rounded-full border-2 border-[#f0c75e] bg-[#061126]/65 flex items-center justify-center transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-[#f0c75e] ${
                    chosenCorner
                      ? chosenCorner === corner.id
                        ? 'scale-110 bg-[#f0c75e]/40'
                        : 'opacity-25'
                      : 'hover:scale-110 hover:bg-[#f0c75e]/35 cursor-pointer'
                  }`}
                >
                  <span className="w-4 h-4 rounded-full border-2 border-white flex items-center justify-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#f0c75e]" />
                  </span>
                </button>
              ))}

              {/* Goalkeeper diving opposite way */}
              <div
                className="absolute left-1/2 bottom-0 -translate-x-1/2 transition-transform duration-500 ease-out pointer-events-none"
                style={{
                  transform: `translateX(-50%) ${activeCorner ? activeCorner.keeperDive : ''}`,
                }}
              >
                <svg width="64" height="92" viewBox="0 0 64 92" fill="none" aria-hidden="true">
                  {/* Gloves / Arms */}
                  <line x1="8" y1="30" x2="24" y2="38" stroke="#f59e0b" strokeWidth="7" strokeLinecap="round" />
                  <line x1="56" y1="30" x2="40" y2="38" stroke="#f59e0b" strokeWidth="7" strokeLinecap="round" />
                  <circle cx="7" cy="29" r="5" fill="#f8fafc" />
                  <circle cx="57" cy="29" r="5" fill="#f8fafc" />
                  {/* Jersey */}
                  <rect x="20" y="30" width="24" height="28" rx="6" fill="#e11d48" />
                  {/* Shorts */}
                  <rect x="21" y="56" width="22" height="13" rx="3" fill="#0f172a" />
                  {/* Legs */}
                  <line x1="26" y1="68" x2="24" y2="87" stroke="#f8fafc" strokeWidth="6" strokeLinecap="round" />
                  <line x1="38" y1="68" x2="40" y2="87" stroke="#f8fafc" strokeWidth="6" strokeLinecap="round" />
                  {/* Head */}
                  <circle cx="32" cy="18" r="10" fill="#fde68a" />
                  <path d="M23 16c0-5 4-9 9-9s9 4 9 9" fill="#1e293b" />
                </svg>
              </div>
            </div>

            {/* Soccer Ball */}
            <div
              className="absolute left-1/2 bottom-[10%] -translate-x-1/2 transition-transform duration-500 ease-out pointer-events-none"
              style={{
                transform: `translateX(-50%) ${activeCorner ? activeCorner.ballStyle : ''}`,
              }}
            >
              <svg width="42" height="42" viewBox="0 0 42 42" fill="none" aria-hidden="true">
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
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#061126]/72 backdrop-blur-[2px] animate-fade-up px-4 text-center">
                <Trophy className="w-10 h-10 text-[#f0c75e] mb-1.5" />
                <p className="font-display text-4xl font-extrabold tracking-wide text-white">
                  ¡GOOOOOL!
                </p>
                <p className="text-sm font-semibold text-[#f0c75e] mt-1">
                  Premio desbloqueado: 50% OFF
                </p>
                <p className="text-xs text-slate-200 mt-1 tabular-nums">
                  De <span className="line-through opacity-75">US$ 20,00</span> por{' '}
                  <strong className="text-white">US$ 10,00</strong>
                </p>
              </div>
            )}
          </div>

          {goalScored ? (
            <button
              type="button"
              onClick={onClaimPrize}
              className="mt-5 w-full min-h-[52px] rounded-xl bg-gradient-to-r from-[#d4a43a] to-[#f0c75e] text-[#061126] font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 hover:brightness-105 active:scale-[0.99] transition cursor-pointer"
            >
              <span>RECLAMAR MI PREMIO</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <p className="text-center text-xs text-slate-400 mt-4">
              {chosenCorner ? '¡Gran disparo!' : 'Toca cualquiera de los 4 objetivos dorados en la portería'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
