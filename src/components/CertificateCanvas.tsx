import { useEffect, useRef, useState } from 'react';
import {
  getModelById,
  getProxyAssetUrl,
  type ModelId,
} from '../../shared/constants';

interface CertificateCanvasProps {
  modelId: ModelId;
  name: string;
  dateText: string;
  certificateNumber: string;
  showWatermark?: boolean;
  className?: string;
}

const imgCache = new Map<string, Promise<HTMLImageElement>>();

function loadImage(url: string): Promise<HTMLImageElement> {
  const existing = imgCache.get(url);
  if (existing) return existing;
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      imgCache.delete(url);
      reject(new Error(`Failed to load ${url}`));
    };
    img.src = url;
  });
  imgCache.set(url, promise);
  return promise;
}

export function CertificateCanvas({
  modelId,
  name,
  dateText,
  certificateNumber,
  showWatermark = true,
  className = '',
}: CertificateCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loading, setLoading] = useState(true);
  const model = getModelById(modelId);

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 1200;
    const height = 800;
    canvas.width = width;
    canvas.height = height;

    const drawOverlayText = () => {
      const cleanName = name.trim() || 'Tu Nombre Aquí';
      const fullNumber = certificateNumber.startsWith('Nº ')
        ? certificateNumber
        : `Nº ${certificateNumber}`;

      // Soft parchment patches over preprinted blanks
      ctx.save();
      ctx.fillStyle = model.dateBox.patchFill;
      ctx.globalAlpha = 0.96;
      ctx.fillRect(
        width * model.dateBox.patchX,
        height * model.dateBox.patchY,
        width * model.dateBox.patchW,
        height * model.dateBox.patchH
      );
      ctx.fillStyle = model.numberBox.patchFill;
      ctx.fillRect(
        width * model.numberBox.patchX,
        height * model.numberBox.patchY,
        width * model.numberBox.patchW,
        height * model.numberBox.patchH
      );
      ctx.restore();

      // Auto-fit name inside central parchment banner
      const maxNameWidth = width * model.nameBox.maxWidth;
      let fontSize = Math.round(width * model.nameBox.maxFontSize);
      const minFont = Math.round(width * model.nameBox.minFontSize);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      while (fontSize > minFont) {
        ctx.font = `italic 700 ${fontSize}px Georgia, "Times New Roman", serif`;
        if (ctx.measureText(cleanName).width <= maxNameWidth) break;
        fontSize -= 1;
      }

      ctx.fillStyle = model.nameBox.color;
      ctx.fillText(cleanName, width * model.nameBox.cx, height * model.nameBox.cy);

      // Date text + subtle baseline underline
      const dateFontSize = Math.round(width * model.dateBox.fontSize);
      ctx.font = `700 ${dateFontSize}px "Plus Jakarta Sans", Arial, sans-serif`;
      ctx.fillStyle = model.dateBox.color;
      ctx.fillText(dateText, width * model.dateBox.cx, height * model.dateBox.cy);

      ctx.save();
      ctx.strokeStyle = '#0b2247';
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(width * (model.dateBox.patchX + 0.014), height * (model.dateBox.cy + 0.019));
      ctx.lineTo(
        width * (model.dateBox.patchX + model.dateBox.patchW - 0.014),
        height * (model.dateBox.cy + 0.019)
      );
      ctx.stroke();
      ctx.restore();

      // Certificate number
      const numFontSize = Math.round(width * model.numberBox.fontSize);
      ctx.font = `700 ${numFontSize}px "JetBrains Mono", monospace`;
      ctx.fillStyle = model.numberBox.color;
      ctx.fillText(fullNumber, width * model.numberBox.cx, height * model.numberBox.cy);

      // Strong diagonal repeated "VISTA PREVIA" watermark on preview only
      // High contrast light+dark layering so it stays unmistakable across light parchment and dark navy
      if (showWatermark) {
        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.rotate((-24 * Math.PI) / 180);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Subtle repeating diagonal stripe lines behind text to block easy cropping/inpainting
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = 2;
        for (let y = -height * 1.1; y <= height * 1.1; y += 92) {
          ctx.beginPath();
          ctx.moveTo(-width * 1.2, y);
          ctx.lineTo(width * 1.2, y);
          ctx.stroke();
        }

        // Dense edge-to-edge repeating VISTA PREVIA grid (covers name, date, and number directly)
        ctx.font = '900 58px "Barlow Condensed", Impact, Arial, sans-serif';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(6, 17, 38, 0.56)';
        ctx.lineWidth = 7;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.54)';

        const stepX = 300;
        const stepY = 122;
        for (let row = -7; row <= 7; row++) {
          const offsetX = row % 2 === 0 ? 0 : stepX / 2;
          for (let col = -4; col <= 4; col++) {
            const x = col * stepX + offsetX;
            const y = row * stepY;
            ctx.strokeText('VISTA PREVIA', x, y);
            ctx.fillText('VISTA PREVIA', x, y);
          }
        }
        ctx.restore();

        // Extra bold horizontal/angled stamp right across the central name band
        ctx.save();
        ctx.translate(width * model.nameBox.cx, height * model.nameBox.cy);
        ctx.rotate((-10 * Math.PI) / 180);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 68px "Barlow Condensed", Impact, Arial, sans-serif';
        ctx.strokeStyle = 'rgba(6, 17, 38, 0.52)';
        ctx.lineWidth = 8;
        ctx.fillStyle = 'rgba(247, 220, 141, 0.44)';
        ctx.strokeText('VISTA PREVIA', 0, 0);
        ctx.fillText('VISTA PREVIA', 0, 0);
        ctx.restore();
      }
    };

    const drawFallbackBackground = () => {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, '#071a3b');
      grad.addColorStop(0.5, '#0d3169');
      grad.addColorStop(1, '#071a3b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = '#d4a43a';
      ctx.lineWidth = 10;
      ctx.strokeRect(24, 24, width - 48, height - 48);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 52px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(model.title.toUpperCase(), width / 2, height * 0.26);
    };

    setLoading(true);
    const proxyUrl = getProxyAssetUrl(model.assetKey);

    loadImage(proxyUrl)
      .catch(() => loadImage(model.imageUrl))
      .then((img) => {
        if (cancelled) return;
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        drawOverlayText();
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        drawFallbackBackground();
        drawOverlayText();
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [model, name, dateText, certificateNumber, showWatermark]);

  return (
    <div className={`relative w-full aspect-[3/2] overflow-hidden rounded-lg bg-[#0b1e3d] ${className}`}>
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0b1e3d]/90 text-xs font-medium text-slate-300 z-10">
          Renderizando certificado…
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="w-full h-full block object-cover"
        aria-label={`Vista previa personalizada del certificado ${model.title} para ${name || 'aficionado'}`}
      />
    </div>
  );
}
