import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '@/src/hooks/usePWAInstall';
import { useI18n } from '@/src/i18n';

interface PWAInstallButtonProps {
  compact?: boolean;
  tone?: 'light' | 'dark';
}

export function PWAInstallButton({ compact = false, tone = 'dark' }: PWAInstallButtonProps) {
  const { canInstall, hasNativePrompt, isIOS, install } = usePWAInstall();
  const { lang } = useI18n();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (!canInstall) return null;

  const label = lang === 'es' ? 'Instalar app' : 'Instalar app';

  const handleClick = async () => {
    if (hasNativePrompt) {
      await install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className={`inline-flex items-center gap-1.5 rounded-xl font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs sm:text-sm'
        } ${
          tone === 'light'
            ? 'bg-white/15 text-white hover:bg-white/25 border border-white/20'
            : 'bg-[#0E7C86]/10 text-[#0E7C86] hover:bg-[#0E7C86]/15 border border-[#0E7C86]/25'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>{label}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={label}
        >
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-xl border border-[#0E7C86]/15 text-[#08324A]">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display font-bold text-base">
                {lang === 'es' ? 'Instalar Ykuá Pirá en iPhone/iPad' : 'Instalar Ykuá Pirá no iPhone/iPad'}
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Fechar"
                className="p-1.5 rounded-lg text-[#08324A]/60 hover:bg-[#F5FAFA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#08324A]/80 leading-relaxed flex items-start gap-2">
              <Share className="w-4 h-4 text-[#0E7C86] shrink-0 mt-0.5" />
              <span>
                {lang === 'es'
                  ? 'Toca el botón Compartir de Safari y selecciona "Agregar a pantalla de inicio".'
                  : 'Toque no botão Compartilhar do Safari e escolha "Adicionar à Tela de Início".'}
              </span>
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full py-2.5 rounded-xl bg-[#08324A] text-white text-sm font-semibold cursor-pointer"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </>
  );
}
