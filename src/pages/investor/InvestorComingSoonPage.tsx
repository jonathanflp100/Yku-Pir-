import React from 'react';
import { Link } from 'react-router-dom';
import { Layers, User } from 'lucide-react';
import { useI18n } from '@/src/i18n';

interface InvestorComingSoonPageProps {
  section: 'home' | 'invest' | 'myInvestments' | 'statement';
}

export function InvestorComingSoonPage({ section }: InvestorComingSoonPageProps) {
  const { t } = useI18n();

  const titles: Record<InvestorComingSoonPageProps['section'], string> = {
    home: t.investor.nav.home,
    invest: t.investor.nav.invest,
    myInvestments: t.investor.nav.myInvestments,
    statement: t.investor.nav.statement,
  };

  return (
    <div className="bg-white rounded-3xl p-8 sm:p-12 shadow-sm border border-[#0E7C86]/12 text-center space-y-5">
      <div className="w-14 h-14 rounded-2xl bg-[#0E7C86]/10 text-[#0E7C86] flex items-center justify-center mx-auto">
        <Layers className="w-7 h-7" />
      </div>
      <div className="space-y-2 max-w-lg mx-auto">
        <p className="text-xs font-semibold text-[#F28C28]">{t.common.comingSoonBadge}</p>
        <h1 className="font-display text-2xl font-bold text-[#08324A]">{titles[section]}</h1>
        <p className="text-sm sm:text-base text-[#08324A]/75 leading-relaxed">
          {t.investor.comingSoonDescriptions[section]}
        </p>
      </div>
      <div className="pt-2">
        <Link
          to="/investidor/perfil"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#08324A] text-white text-sm font-semibold hover:bg-[#0E7C86] transition-colors"
        >
          <User className="w-4 h-4" />
          {t.investor.nav.profile}
        </Link>
      </div>
    </div>
  );
}
