import { ArrowRight, Check, Sparkles } from 'lucide-react';
import { CERTIFICATE_MODELS, type ModelId } from '../../../shared/constants';
import { CertificateCanvas } from '../CertificateCanvas';

interface ModelsStepProps {
  name: string;
  issuedDate: string;
  certificateNumber: string;
  selectedModelId: ModelId;
  recommendedModelId: ModelId;
  savingModel: boolean;
  onSelectModel: (id: ModelId) => void;
  onEditName: () => void;
  onConfirmModel: () => void;
}

export default function ModelsStep({
  name,
  issuedDate,
  certificateNumber,
  selectedModelId,
  recommendedModelId,
  savingModel,
  onSelectModel,
  onEditName,
  onConfirmModel,
}: ModelsStepProps) {
  return (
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
            onClick={onEditName}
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
                onClick={() => onSelectModel(m.id)}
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
            onClick={onConfirmModel}
            className="w-full min-h-[54px] px-8 rounded-xl bg-gradient-to-r from-[#d4a43a] to-[#f0c75e] text-[#061126] font-extrabold text-sm sm:text-base tracking-wide flex items-center justify-center gap-2 shadow-[0_6px_24px_rgba(240,199,94,0.3)] hover:brightness-105 active:scale-[0.99] transition cursor-pointer disabled:opacity-60"
          >
            <span>{savingModel ? 'GUARDANDO…' : 'CONTINUAR CON ESTE MODELO'}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </>
  );
}
