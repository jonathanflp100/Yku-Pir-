import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, AlertTriangle, Calendar, Compass, Layers } from 'lucide-react';
import type { Cycle, CycleTankAllocation, GlobalSettings } from '@/src/types';
import { DEFAULT_GLOBAL_SETTINGS } from '@/src/data/farmConfig';
import { useI18n } from '@/src/i18n';
import { listCycles, listCycleTanks } from '@/src/services/firebase/cycles';
import { getGlobalSettings } from '@/src/services/firebase/settings';

interface OpenCycleCard {
  cycle: Cycle;
  tanks: CycleTankAllocation[];
}

export function InvestorInvestPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<OpenCycleCard[]>([]);
  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_GLOBAL_SETTINGS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([listCycles(), getGlobalSettings()])
      .then(async ([allCycles, g]) => {
        if (!active) return;
        setSettings(g);
        const openCycles = allCycles.filter((c) => c.status === 'captando' && c.id);
        const withTanks = await Promise.all(
          openCycles.map(async (cycle) => ({
            cycle,
            tanks: await listCycleTanks(cycle.id!),
          }))
        );
        if (active) setItems(withTanks);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-[#0E7C86]/12 text-sm text-[#08324A]/65">
        {t.common.loading}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
          {t.phase2.investorInvest.title}
        </h1>
        <p className="text-sm text-[#08324A]/70 mt-1">{t.phase2.investorInvest.subtitle}</p>
      </div>

      {settings.programClosed ? (
        <div className="bg-white rounded-3xl p-10 border border-[#F28C28]/35 shadow-sm text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF6E6] text-[#F28C28] flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <p className="font-display text-lg font-bold text-[#08324A]">
            {t.phase2.publicTanks.programClosedBanner}
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 border border-[#0E7C86]/12 shadow-sm text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[#0E7C86]/10 text-[#0E7C86] flex items-center justify-center mx-auto">
            <Compass className="w-6 h-6" />
          </div>
          <p className="font-display text-lg font-bold text-[#08324A]">
            {t.phase2.investorInvest.noCycles}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {items.map(({ cycle, tanks }) => {
            const totalLimit = tanks.reduce((acc, x) => acc + x.quotaLimit, 0);
            const totalSold = tanks.reduce((acc, x) => acc + x.quotasSold, 0);
            const totalReserved = tanks.reduce((acc, x) => acc + x.quotasReserved, 0);
            const filled = totalSold + totalReserved;
            const pct = totalLimit > 0 ? Math.min(100, Math.round((filled / totalLimit) * 100)) : 0;

            return (
              <article
                key={cycle.id}
                className="bg-white rounded-3xl p-6 sm:p-7 border border-[#0E7C86]/12 shadow-sm flex flex-col justify-between space-y-6"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-[#2BB673]/15 text-[#2BB673]">
                      {t.phase2.cycleStatus[cycle.status]}
                    </span>
                    <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-[#0E7C86]/10 text-[#0E7C86]">
                      {t.phase2.cycleModel[cycle.model]}
                    </span>
                  </div>

                  <div>
                    <h2 className="font-display text-xl font-bold text-[#08324A]">
                      {cycle.name}
                    </h2>
                    <p className="text-sm text-[#08324A]/75 mt-2 line-clamp-3 leading-relaxed">
                      {cycle.description}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div className="rounded-2xl bg-[#F5FAFA] p-3.5 border border-[#0E7C86]/10">
                      <span className="block text-xs text-[#08324A]/60">
                        {t.tanks.quotaValueLabel}
                      </span>
                      <span className="font-display text-lg font-bold text-[#08324A] tabular-nums">
                        US$ {cycle.quotaPriceUsd}
                      </span>
                      <span className="block text-[11px] text-[#08324A]/55 tabular-nums mt-0.5">
                        ≈ Gs {Math.round(cycle.quotaPriceUsd * settings.usdToPyg).toLocaleString('es-PY')} · R${' '}
                        {(cycle.quotaPriceUsd * settings.usdToBrl).toFixed(2)}
                      </span>
                    </div>

                    <div className="rounded-2xl bg-[#F5FAFA] p-3.5 border border-[#0E7C86]/10">
                      <span className="block text-xs text-[#08324A]/60 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#0E7C86]" />
                        {t.phase2.adminCycles.dates}
                      </span>
                      <span className="font-display text-sm font-bold text-[#08324A] tabular-nums block mt-1">
                        {cycle.startDate}
                      </span>
                      <span className="text-xs text-[#08324A]/65 tabular-nums">
                        → {cycle.endDate}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-4 pt-4 border-t border-[#0E7C86]/10">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-medium text-[#08324A]/80">
                      <span className="flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#0E7C86]" />
                        {t.phase2.investorInvest.totalProgress} ({tanks.length})
                      </span>
                      <span className="font-semibold text-[#08324A] tabular-nums">
                        {filled} / {totalLimit} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#F5FAFA] border border-[#0E7C86]/15 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#0E7C86] to-[#3EC1C9]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <Link
                    to={`/investidor/onde-investir/${cycle.id}`}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] transition-colors"
                  >
                    {t.phase2.investorInvest.viewCycle}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
