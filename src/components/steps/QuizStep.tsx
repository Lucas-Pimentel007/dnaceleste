import { ArrowLeft, ArrowRight } from 'lucide-react';
import {
  LOCAL_ASSET_URLS,
  QUIZ_P1_OPTIONS,
  QUIZ_P2_OPTIONS,
  QUIZ_P3_OPTIONS,
  type P1Answer,
  type P2Answer,
  type P3Answer,
} from '../../../shared/constants';
import { SafeImage } from '../SafeImage';

interface QuizStepProps {
  quizIndex: 0 | 1 | 2;
  p1: P1Answer | null;
  p2: P2Answer | null;
  p3: P3Answer | null;
  onBack: () => void;
  onAnswer: (questionIdx: 0 | 1 | 2, value: string, toastMsg: string) => void;
}

export default function QuizStep({
  quizIndex,
  p1,
  p2,
  p3,
  onBack,
  onAnswer,
}: QuizStepProps) {
  return (
    <section className="flex-1 min-h-0 w-full max-w-xl mx-auto px-4 sm:px-6 py-3 sm:py-5 flex flex-col justify-between overflow-hidden animate-fade-up">
      <div className="shrink-0">
        <div className="flex items-center justify-between gap-4 mb-2">
          <button
            type="button"
            onClick={onBack}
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
                src={LOCAL_ASSET_URLS.quizQ1}
                alt="Origen de tu pasión por el Cruz Azul"
                loading="lazy"
                decoding="async"
                width={498}
                height={280}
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
                    onClick={() => onAnswer(0, opt.value, opt.toast)}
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
                src={LOCAL_ASSET_URLS.quizPain}
                alt="Los años de aguante y fidelidad al Cruz Azul"
                loading="lazy"
                decoding="async"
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
                      onClick={() => onAnswer(1, opt.value, opt.toast)}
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
                src={LOCAL_ASSET_URLS.quizGlory}
                alt="Celebración de la final del bicampeonato del Cruz Azul contra Chivas"
                loading="lazy"
                decoding="async"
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
                      onClick={() => onAnswer(2, opt.value, opt.toast)}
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
  );
}
