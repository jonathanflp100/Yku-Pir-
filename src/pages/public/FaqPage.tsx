import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, MessageCircle } from 'lucide-react';
import { useI18n } from '@/src/i18n';
import { DEFAULT_SITE_CONTENT, getSiteContent } from '@/src/services/firebase/showcase';
import type { SiteShowcaseContent } from '@/src/types';
import { WaveDivider } from '@/src/components/WaveDivider';

export function FaqPage() {
  const { t, lang } = useI18n();
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [siteContent, setSiteContent] = useState<SiteShowcaseContent>(DEFAULT_SITE_CONTENT);

  useEffect(() => {
    getSiteContent().then(setSiteContent).catch(() => undefined);
  }, []);

  const items =
    siteContent.faqItems && siteContent.faqItems.length > 0
      ? siteContent.faqItems.map((item) => ({
          question: lang === 'es' ? item.questionEs : item.questionPt,
          answer: lang === 'es' ? item.answerEs : item.answerPt,
        }))
      : t.faq.items;

  return (
    <div className="bg-[#F5FAFA]">
      <section className="bg-[#08324A] text-white pt-14 pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-balance">
            {t.faq.pageTitle}
          </h1>
          <p className="text-base sm:text-lg text-white/80 max-w-3xl leading-relaxed">
            {t.faq.pageSubtitle}
          </p>
        </div>
      </section>
      <WaveDivider fillColor="#F5FAFA" bgColor="#08324A" />

      <section className="py-12 sm:py-16 pb-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          {items.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div
                key={`${item.question}-${idx}`}
                className="bg-white rounded-3xl border border-[#0E7C86]/12 shadow-sm overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-6 py-5 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-[#F5FAFA]/60 transition-colors"
                >
                  <span className="font-display text-base sm:text-lg font-semibold text-[#08324A]">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`w-5 h-5 text-[#0E7C86] shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-6 pt-1 text-sm sm:text-base text-[#08324A]/80 leading-relaxed border-t border-[#0E7C86]/8">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}

          <div className="pt-8 text-center">
            <Link
              to="/contato"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#0E7C86] text-white text-sm font-semibold hover:bg-[#08324A] transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              {t.nav.contact}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
