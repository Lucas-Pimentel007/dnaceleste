import { Check } from 'lucide-react';
import {
  LOCAL_ASSET_URLS,
  SORTEO_PRIZE_TEXT,
  getModelById,
  type ModelId,
} from '../../../shared/constants';
import { SafeImage } from '../SafeImage';

interface LoadingStepProps {
  selectedModelId: ModelId;
  name: string;
  certificateNumber: string;
  loadingStage: number;
}

export default function LoadingStep({
  selectedModelId,
  name,
  certificateNumber,
  loadingStage,
}: LoadingStepProps) {
  const selectedModel = getModelById(selectedModelId);

  return (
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
            src={LOCAL_ASSET_URLS.raffleShirt}
            alt="Premio camiseta oficial del Sorteo Bicampeón"
            loading="lazy"
            decoding="async"
            width={480}
            height={360}
            className="w-full h-full object-cover"
          />
        </div>
        <div>
          <p className="text-[11px] font-bold tracking-widest text-[#f0c75e]">
            SORTEO BICAMPEÓN
          </p>
          <p className="text-xs text-slate-200 mt-0.5 leading-snug">
            En unos segundos te espera un desafío de penalti para ganar un descuento exclusivo y participar por la {SORTEO_PRIZE_TEXT}. Sorteo el 1 de enero de 2027.
          </p>
        </div>
      </div>
    </section>
  );
}
