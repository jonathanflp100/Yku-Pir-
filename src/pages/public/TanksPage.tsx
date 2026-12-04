import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, CheckCircle2, Flame, Layers, AlertTriangle } from 'lucide-react';
import type { Cycle, CycleTankAllocation, Tank } from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { listPublicTanks } from '@/src/services/firebase/tanks';
import { listCycles, listCycleTanks } from '@/src/services/firebase/cycles';
import { getGlobalSettings } from '@/src/services/firebase/settings';
import { WaveDivider } from '@/src/components/WaveDivider';
import { ImageWithFallback } from '@/src/components/ImageWithFallback';

interface CaptandoInfo {
  cycle: Cycle;
  allocation: CycleTankAllocation;
}

export function TanksPage() {
  const { firebaseUser: user } = useAuth();
  const { t } = useI18n();
  const [tanks, setTanks] = useState<Tank[]>([]);
  const [captandoByTank, setCaptandoByTank] = useState<Record<string, CaptandoInfo>>({});
  const [programClosed, setProgramClosed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([listPublicTanks(), listCycles(), getGlobalSettings()])
      .then(async ([allTanks, allCycles, globalSettings]) => {
        if (!active) return;

        setProgramClosed(globalSettings.programClosed === true);

        const activeTanks = allTanks.filter((tk) => tk.status === 'ativo');
        const captandoCycles = allCycles.filter((c) => c.status === 'captando' && c.id);

        const allocPairs = await Promise.all(
          captandoCycles.map(async (cycle) => ({
            cycle,
            allocations: await listCycleTanks(cycle.id!),
          }))
        );

        const map: Record<string, CaptandoInfo> = {};
        for (const pair of allocPairs) {
          for (const alloc of pair.allocations) {
            if (!map[alloc.tankId]) {
              map[alloc.tankId] = { cycle: pair.cycle, allocation: alloc };
            }
          }
        }

        if (active) {
          setTanks(activeTanks);
          setCaptandoByTank(map);
        }
      })
      .catch(() => {
        if (active) {
          setTanks([]);
          setCaptandoByTank({});
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="bg-[#F5FAFA]">
      <section className="bg-[#08324A] text-white pt-14 pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-balance">
            {t.tanks.pageTitle}
          </h1>
          <p className="text-base sm:text-lg text-white/80 max-w-3xl leading-relaxed">
            {t.phase2.publicTanks.liveSubtitle}
          </p>
        </div>
      </section>
      <WaveDivider fillColor="#F5FAFA" bgColor="#08324A" />

      <section className="py-12 sm:py-16 pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          {programClosed && (
            <div className="rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/40 p-4 sm:p-5 flex items-center gap-3 text-sm font-semibold text-[#08324A]">
              <AlertTriangle className="w-5 h-5 text-[#F28C28] shrink-0" />
              <span>{t.phase2.publicTanks.programClosedBanner}</span>
            </div>
          )}

          {loading ? (
            <div className="bg-white rounded-3xl p-8 border border-[#0E7C86]/12 text-sm text-[#08324A]/65">
              {t.common.loading}
            </div>
          ) : tanks.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 sm:p-14 border border-[#0E7C86]/12 shadow-sm text-center space-y-4">
              <p className="font-display text-xl sm:text-2xl font-bold text-[#08324A]">
                {t.phase2.publicTanks.emptyTitle}
              </p>
              <Link
                to="/visita"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] transition-colors shadow-sm"
              >
                <Calendar className="w-4 h-4" />
                {t.phase2.publicTanks.emptyCta}
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
              {tanks.map((tank) => {
                const tankId = tank.id || tank.name;
                const cap = tank.id ? captandoByTank[tank.id] : undefined;
                const alloc = cap?.allocation;
                const available = alloc
                  ? Math.max(0, alloc.quotaLimit - alloc.quotasSold - alloc.quotasReserved)
                  : 0;
                const soldPct =
                  alloc && alloc.quotaLimit > 0
                    ? Math.min(100, Math.round((alloc.quotasSold / alloc.quotaLimit) * 100))
                    : 0;
                const reservedPct =
                  alloc && alloc.quotaLimit > 0
                    ? Math.min(
                        100 - soldPct,
                        Math.round((alloc.quotasReserved / alloc.quotaLimit) * 100)
                      )
                    : 0;

                const speciesLabel = t.phase2.species[tank.species];
                const shapeLabel =
                  tank.shape === 'circular'
                    ? t.phase2.publicTanks.circular
                    : t.phase2.publicTanks.retangular;

                const targetLink =
                  user && cap?.cycle.id
                    ? `/investidor/onde-investir/${cap.cycle.id}`
                    : '/entrar?modo=cadastro';

                return (
                  <article
                    key={tankId}
                    className="bg-white rounded-3xl overflow-hidden shadow-sm border border-[#0E7C86]/12 flex flex-col"
                  >
                    <div className="aspect-[4/3] overflow-hidden bg-[#08324A] relative">
                      <ImageWithFallback
                        src={tank.coverUrl}
                        alt={`${tank.name} - ${speciesLabel}`}
                        className="w-full h-full object-cover"
                        fallbackTitle={tank.name}
                      />
                      {cap && (
                        <span
                          className={`absolute top-3 left-3 px-3 py-1 rounded-full text-xs font-semibold ${
                            available === 0
                              ? 'bg-[#E85D4A] text-white'
                              : 'bg-[#2BB673] text-white'
                          }`}
                        >
                          {available === 0
                            ? t.phase2.publicTanks.soldOutLabel
                            : t.phase2.publicTanks.captandoLabel}
                        </span>
                      )}
                    </div>

                    <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                      <div className="space-y-3">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2BB673]">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>{t.phase2.tankStatus[tank.status]}</span>
                        </div>

                        <div>
                          <h2 className="font-display text-xl font-bold text-[#08324A]">
                            {tank.name}
                          </h2>
                          <p className="text-sm text-[#08324A]/70 mt-0.5">
                            {t.tanks.speciesLabel}:{' '}
                            <strong className="font-semibold text-[#08324A]">{speciesLabel}</strong>
                          </p>
                        </div>

                        <p className="text-xs text-[#08324A]/75 leading-relaxed">
                          {tank.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#08324A]/75">
                          <span className="px-2.5 py-1 rounded-lg bg-[#F5FAFA] border border-[#0E7C86]/10 tabular-nums">
                            {t.phase2.publicTanks.areaLabel}: {tank.areaM2} m² ({shapeLabel})
                          </span>
                          {tank.equipment.slice(0, 3).map((eq) => (
                            <span
                              key={eq}
                              className="px-2.5 py-1 rounded-lg bg-[#F5FAFA] border border-[#0E7C86]/10"
                            >
                              {eq}
                            </span>
                          ))}
                        </div>
                      </div>

                      {cap && alloc ? (
                        <div className="space-y-4 pt-3 border-t border-[#0E7C86]/10">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#0E7C86] flex items-center gap-1.5">
                              <Flame className="w-3.5 h-3.5 text-[#F28C28]" />
                              {cap.cycle.name}
                            </span>
                            <span className="font-display font-bold text-[#08324A] tabular-nums">
                              US$ {cap.cycle.quotaPriceUsd}
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-medium text-[#08324A]/80 tabular-nums">
                              <span>
                                {alloc.quotasSold} / {alloc.quotaLimit}{' '}
                                {t.phase2.publicTanks.soldLabel}
                              </span>
                              <span>
                                {alloc.quotasReserved} {t.phase2.publicTanks.reservedLabel}
                              </span>
                            </div>
                            <div className="w-full h-2.5 rounded-full bg-[#F5FAFA] border border-[#0E7C86]/15 overflow-hidden flex">
                              <div
                                className="h-full bg-[#0E7C86]"
                                style={{ width: `${soldPct}%` }}
                              />
                              <div
                                className="h-full bg-[#F28C28]/70"
                                style={{ width: `${reservedPct}%` }}
                              />
                            </div>
                          </div>

                          {!programClosed && (
                            <Link
                              to={targetLink}
                              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] transition-colors"
                            >
                              {t.phase2.publicTanks.participateCta}
                              <ArrowRight className="w-4 h-4" />
                            </Link>
                          )}
                          <Link
                            to={`/visita?tanque=${encodeURIComponent(tankId)}`}
                            className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#0E7C86] hover:underline"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            {t.phase5.visits.seeTankInPerson}
                          </Link>
                        </div>
                      ) : (
                        <div className="pt-3 border-t border-[#0E7C86]/10 space-y-2.5 text-xs text-[#08324A]/65">
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5 text-[#0E7C86]" />
                              {t.phase2.tankStatus[tank.status]}
                            </span>
                            {!programClosed && (
                              <Link
                                to={user ? '/investidor/onde-investir' : '/entrar?modo=cadastro'}
                                className="font-semibold text-[#0E7C86] hover:underline"
                              >
                                {t.phase2.investorHome.exploreOpportunities} →
                              </Link>
                            )}
                          </div>
                          <Link
                            to={`/visita?tanque=${encodeURIComponent(tankId)}`}
                            className="inline-flex items-center gap-1.5 font-semibold text-[#0E7C86] hover:underline"
                          >
                            <Calendar className="w-3.5 h-3.5" />
                            {t.phase5.visits.seeTankInPerson}
                          </Link>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
