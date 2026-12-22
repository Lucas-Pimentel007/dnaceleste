import { ArrowRight, Check, Lock, Mail, Trophy } from 'lucide-react';
import {
  CHECKOUT_PRICING,
  DISCLAIMER_TEXT,
  LOCAL_ASSET_URLS,
  type ModelId,
} from '../../../shared/constants';
import { CertificateCanvas } from '../CertificateCanvas';
import { SafeImage } from '../SafeImage';

interface OfferStepProps {
  selectedModelId: ModelId;
  name: string;
  issuedDate: string;
  certificateNumber: string;
  timerMinutes: string;
  timerSeconds: string;
  checkoutHref: string;
  anchorPriceUsd?: number;
  priceUsd?: number;
  discountPercent?: number;
  onCheckoutClick: () => void;
  onChooseOtherModel: () => void;
}

export default function OfferStep({
  selectedModelId,
  name,
  issuedDate,
  certificateNumber,
  timerMinutes,
  timerSeconds,
  checkoutHref,
  discountPercent = CHECKOUT_PRICING.cakto.discountPercent,
  onCheckoutClick,
  onChooseOtherModel,
}: OfferStepProps) {
  return (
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

      {/* Price Card — Mexican pesos display */}
      <div className="relative rounded-2xl border-2 border-[#f0c75e]/70 bg-gradient-to-b from-[#0e2a59] to-[#0b1e3d] px-5 py-4 text-center shadow-[0_8px_28px_rgba(240,199,94,0.18)]">
        <span className="inline-block mb-2 rounded-md bg-gradient-to-r from-[#d4a43a] to-[#f0c75e] px-3 py-0.5 text-[11px] font-extrabold tracking-[0.14em] text-[#061126] uppercase">
          {discountPercent}% OFF
        </span>
        <p className="text-base sm:text-lg font-bold text-slate-200 tabular-nums">
          De{' '}
          <span className="line-through text-slate-400 font-semibold">$865</span>{' '}
          por solo{' '}
          <span className="font-display text-4xl sm:text-5xl font-extrabold text-white align-middle ml-1">
            $173
          </span>{' '}
          <span className="text-base sm:text-lg font-bold text-slate-200">pesos</span>
        </p>
        <p className="mt-1.5 text-[11px] sm:text-xs font-medium text-slate-300">
          Precio final con IVA incluido
        </p>
      </div>

      {/* Claimed Prize Card with live countdown */}
      <div className="rounded-2xl border border-[#d4a43a]/50 bg-[#091b3a] px-4 py-3.5 text-center space-y-1.5">
        <div className="flex items-center justify-center gap-2 text-sm font-extrabold text-[#f7dc8d]">
          <Trophy className="w-4 h-4 shrink-0 text-[#f0c75e]" />
          <span>Premio rescatado: {discountPercent}% OFF + Bono Secreto</span>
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
            'Participación en el Sorteo Bicampeón (1 de enero de 2027), según reglamento.',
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
        <div className="text-center">
          <h2 className="font-display text-2xl font-extrabold text-white leading-none">
            También podrás concursar por:
          </h2>
          <p className="mt-1 text-xs font-bold text-[#f0c75e]">
            Sorteo el 1 de enero de 2027
          </p>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
          <div className="space-y-1.5 text-center">
            <div className="rounded-xl overflow-hidden border border-white/15 aspect-[4/3] bg-[#061126]">
              <SafeImage
                src={LOCAL_ASSET_URLS.raffleShirt}
                alt="Camiseta oficial del Cruz Azul"
                loading="lazy"
                decoding="async"
                width={480}
                height={360}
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
                src={LOCAL_ASSET_URLS.raffleCup}
                alt="Vaso térmico, taza y llavero conmemorativos"
                loading="lazy"
                decoding="async"
                width={480}
                height={360}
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
          onClick={onCheckoutClick}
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
            onClick={onChooseOtherModel}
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
  );
}
