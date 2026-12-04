import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import { useI18n } from '@/src/i18n';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const { lang } = useI18n();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-50 rounded-2xl bg-[#08324A] text-white px-4 py-3 shadow-lg border border-[#3EC1C9]/30 flex items-center gap-3"
    >
      <WifiOff className="w-4 h-4 text-[#F28C28] shrink-0" />
      <p className="text-xs sm:text-sm font-medium">
        {lang === 'es'
          ? 'Sin conexión. Mostrando datos guardados en caché.'
          : 'Sem conexão. Exibindo dados salvos no dispositivo.'}
      </p>
    </div>
  );
}
