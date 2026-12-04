import React from 'react';
import { MessageCircle } from 'lucide-react';
import { FARM_CONFIG } from '@/src/data/farmConfig';
import { useI18n } from '@/src/i18n';

export function WhatsAppButton() {
  const { t, lang } = useI18n();
  const message =
    lang === 'es'
      ? 'Hola, quiero conocer más sobre las cuotas y visitas en Fazenda Ykuá Pirá.'
      : 'Olá! Gostaria de saber mais sobre as cotas e visitas na Fazenda Ykuá Pirá.';

  const href = `https://wa.me/${FARM_CONFIG.contact.whatsappNumber}?text=${encodeURIComponent(
    message
  )}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t.common.whatsappLabel}
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 h-12 px-4 rounded-full bg-[#2BB673] text-white shadow-lg hover:bg-[#239c61] hover:-translate-y-0.5 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#08324A]"
    >
      <MessageCircle className="w-5 h-5 shrink-0" />
      <span className="hidden sm:inline text-sm font-semibold whitespace-nowrap">
        WhatsApp
      </span>
    </a>
  );
}
