import { ArrowRight } from 'lucide-react';
import {
  LOCAL_ASSET_URLS,
  PROFILE_BY_P1,
  type QuizAnswers,
} from '../../../shared/constants';
import { SafeImage } from '../SafeImage';

interface ResultStepProps {
  activeAnswers: QuizAnswers;
  name: string;
  formError: string | null;
  savingSession: boolean;
  onNameChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export default function ResultStep({
  activeAnswers,
  name,
  formError,
  savingSession,
  onNameChange,
  onSubmit,
}: ResultStepProps) {
  const profile = PROFILE_BY_P1[activeAnswers.p1];

  return (
    <form
      onSubmit={onSubmit}
      className="flex-1 min-h-0 w-full max-w-xl mx-auto px-4 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col justify-between overflow-hidden animate-fade-up"
    >
      <div className="flex-1 min-h-0 flex flex-col justify-center gap-3 sm:gap-4">
        <div className="rounded-2xl border border-[#d4a43a]/40 bg-gradient-to-b from-[#0d2754] to-[#0b1e3d] p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-3.5 sm:gap-5 text-center sm:text-left">
          <div className="w-24 sm:w-28 aspect-square shrink-0 rounded-xl overflow-hidden border-2 border-[#d4a43a] bg-[#061126] shadow-lg">
            <SafeImage
              src={LOCAL_ASSET_URLS.mascot}
              alt="Sello y mascota original Cruzazulino de Corazón"
              loading="lazy"
              decoding="async"
              width={260}
              height={260}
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
              onChange={(e) => onNameChange(e.target.value)}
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
  );
}
