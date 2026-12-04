import React, { useEffect, useState } from 'react';
import { Layers, Save, CheckCircle2 } from 'lucide-react';
import { DEFAULT_PUBLIC_STATS } from '@/src/data/farmConfig';
import { useI18n } from '@/src/i18n';
import { getPublicStats, updatePublicStatsByAdmin } from '@/src/services/firebase/publicData';
import type { PublicStats } from '@/src/types';

type AdminModuleKey =
  | 'dashboard'
  | 'tanks'
  | 'cycles'
  | 'finance'
  | 'payouts'
  | 'crm'
  | 'visits'
  | 'showcase'
  | 'settings';

export function AdminComingSoonPage({ moduleKey }: { moduleKey: AdminModuleKey }) {
  const { t } = useI18n();
  const [stats, setStats] = useState<PublicStats>(DEFAULT_PUBLIC_STATS);
  const [savingStats, setSavingStats] = useState(false);
  const [savedStats, setSavedStats] = useState(false);

  useEffect(() => {
    if (moduleKey === 'settings') {
      getPublicStats().then(setStats);
    }
  }, [moduleKey]);

  const titleMap: Record<AdminModuleKey, string> = {
    dashboard: t.admin.nav.dashboard,
    tanks: t.admin.nav.tanks,
    cycles: t.admin.nav.cycles,
    finance: t.admin.nav.finance,
    payouts: t.admin.nav.payouts,
    crm: t.admin.nav.crm,
    visits: t.admin.nav.visits,
    showcase: t.admin.nav.showcase,
    settings: t.admin.nav.settings,
  };

  const handleSaveStats = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStats(true);
    setSavedStats(false);
    try {
      await updatePublicStatsByAdmin(stats);
      setSavedStats(true);
    } finally {
      setSavingStats(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl p-8 sm:p-12 shadow-sm border border-[#0E7C86]/12 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#0E7C86]/10 text-[#0E7C86] flex items-center justify-center mx-auto">
          <Layers className="w-7 h-7" />
        </div>
        <div className="space-y-2 max-w-lg mx-auto">
          <p className="text-xs font-semibold text-[#F28C28]">{t.common.comingSoonBadge}</p>
          <h1 className="font-display text-2xl font-bold text-[#08324A]">
            {titleMap[moduleKey]}
          </h1>
          <p className="text-sm sm:text-base text-[#08324A]/75 leading-relaxed">
            {t.admin.comingSoonModuleText}
          </p>
        </div>
      </div>

      {moduleKey === 'settings' && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-[#0E7C86]/12 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#08324A]">
              {t.home.statsTitle} (publicStats/farm)
            </h2>
            <p className="text-xs text-[#08324A]/65 mt-1">
              {t.home.statsSubtitle}
            </p>
          </div>

          {savedStats && (
            <div className="p-3 rounded-xl bg-[#2BB673]/10 border border-[#2BB673]/25 text-xs text-[#2BB673] font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              <span>{t.investor.profileSaved}</span>
            </div>
          )}

          <form onSubmit={handleSaveStats} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.home.statsLabels.hectares}
              </label>
              <input
                type="number"
                min={0}
                value={stats.hectares}
                onChange={(e) => setStats({ ...stats, hectares: Number(e.target.value) || 0 })}
                className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.home.statsLabels.activeTanks}
              </label>
              <input
                type="number"
                min={0}
                value={stats.activeTanks}
                onChange={(e) => setStats({ ...stats, activeTanks: Number(e.target.value) || 0 })}
                className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.home.statsLabels.kgProduced}
              </label>
              <input
                type="number"
                min={0}
                value={stats.kgProduced}
                onChange={(e) => setStats({ ...stats, kgProduced: Number(e.target.value) || 0 })}
                className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.home.statsLabels.visitsCompleted}
              </label>
              <input
                type="number"
                min={0}
                value={stats.visitsCompleted}
                onChange={(e) =>
                  setStats({ ...stats, visitsCompleted: Number(e.target.value) || 0 })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <button
                type="submit"
                disabled={savingStats}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {savingStats ? t.common.saving : t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
