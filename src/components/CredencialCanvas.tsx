import { useEffect, useRef } from 'react';
import {
  DISCLAIMER_TEXT,
  getProxyAssetUrl,
} from '../../shared/constants';

interface CredencialCanvasProps {
  name: string;
  certificateNumber: string;
  aficionadoDesde: string;
  profileTitle: string;
  dateText: string;
  className?: string;
}

export function CredencialCanvas({
  name,
  certificateNumber,
  aficionadoDesde,
  profileTitle,
  dateText,
  className = '',
}: CredencialCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 1040;
    const h = 650;
    canvas.width = w;
    canvas.height = h;

    const drawCard = (mascotImg?: HTMLImageElement) => {
      // Deep navy to celeste card background
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, '#040e21');
      bg.addColorStop(0.55, '#0b2859');
      bg.addColorStop(1, '#0066ad');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 34);
      ctx.fill();

      // Diagonal celeste sheen
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 34);
      ctx.clip();
      const sheen = ctx.createLinearGradient(0, 0, 480, 0);
      sheen.addColorStop(0, 'rgba(38,169,224,0.22)');
      sheen.addColorStop(1, 'rgba(38,169,224,0)');
      ctx.fillStyle = sheen;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(460, 0);
      ctx.lineTo(220, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Gold metallic borders
      const gold = ctx.createLinearGradient(0, 0, w, 0);
      gold.addColorStop(0, '#b8871f');
      gold.addColorStop(0.5, '#f7dc8d');
      gold.addColorStop(1, '#c9952a');

      ctx.strokeStyle = gold;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(16, 16, w - 32, h - 32, 24);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(102,201,240,0.32)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(28, 28, w - 56, h - 56, 18);
      ctx.stroke();

      // Header bar rule
      ctx.fillStyle = gold;
      ctx.fillRect(0, 112, w, 3);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f7dc8d';
      ctx.font = '800 32px "Barlow Condensed", sans-serif';
      ctx.fillText('CREDENCIAL CEMENTERA', 56, 70);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#90d8f7';
      ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('DNA CELESTE · 2026', w - 56, 70);

      // Mascot photo gold frame
      const mSize = 248;
      const mx = 56;
      const my = 166;
      ctx.fillStyle = '#071936';
      ctx.strokeStyle = gold;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(mx - 6, my - 6, mSize + 12, mSize + 12, 26);
      ctx.fill();
      ctx.stroke();

      if (mascotImg) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(mx, my, mSize, mSize, 22);
        ctx.clip();
        ctx.drawImage(mascotImg, mx, my, mSize, mSize);
        ctx.restore();
      } else {
        ctx.fillStyle = '#0d3169';
        ctx.beginPath();
        ctx.roundRect(mx, my, mSize, mSize, 22);
        ctx.fill();
      }

      // Holder info
      const tx = 354;
      const maxTW = w - tx - 56;

      ctx.textAlign = 'left';
      ctx.fillStyle = '#90d8f7';
      ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('TITULAR', tx, 188);

      const cleanName = name.trim() || 'Tu Nombre Aquí';
      let nameSize = 44;
      while (nameSize > 22) {
        ctx.font = `700 ${nameSize}px Georgia, serif`;
        if (ctx.measureText(cleanName).width <= maxTW) break;
        nameSize -= 1;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillText(cleanName, tx, 236);

      ctx.fillStyle = gold;
      ctx.globalAlpha = 0.65;
      ctx.fillRect(tx, 268, maxTW, 2);
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#90d8f7';
      ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('PERFIL IDENTITARIO', tx, 310);
      ctx.fillStyle = '#f7dc8d';
      ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(profileTitle, tx, 344);

      ctx.fillStyle = '#90d8f7';
      ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('AFICIONADO DESDE', tx, 396);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(aficionadoDesde, tx, 428);

      // Bottom credentials box
      ctx.fillStyle = 'rgba(4, 16, 36, 0.72)';
      ctx.strokeStyle = 'rgba(102, 201, 240, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(56, 476, w - 112, 96, 14);
      ctx.fill();
      ctx.stroke();

      const fullNumber = certificateNumber.startsWith('Nº ')
        ? certificateNumber
        : `Nº ${certificateNumber}`;

      ctx.textAlign = 'left';
      ctx.fillStyle = '#90d8f7';
      ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('NUMERACIÓN EXCLUSIVA', 86, 508);
      ctx.fillStyle = '#f7dc8d';
      ctx.font = '700 25px "JetBrains Mono", monospace';
      ctx.fillText(fullNumber, 86, 542);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#90d8f7';
      ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('EMITIDA EL', w - 86, 508);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 23px "JetBrains Mono", monospace';
      ctx.fillText(dateText, w - 86, 542);

      // Disclaimer
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(203,213,225,0.85)';
      ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(DISCLAIMER_TEXT, w / 2, 608);
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) drawCard(img);
    };
    img.onerror = () => {
      if (!cancelled) drawCard();
    };
    img.src = getProxyAssetUrl('mascot');

    return () => {
      cancelled = true;
    };
  }, [name, certificateNumber, aficionadoDesde, profileTitle, dateText]);

  return (
    <canvas
      ref={canvasRef}
      className={`w-full aspect-[16/10] block rounded-xl shadow-xl ${className}`}
      aria-label={`Vista previa de la Credencial Cementera de ${name || 'aficionado'}`}
    />
  );
}
