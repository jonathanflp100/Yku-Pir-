import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Calendar,
  Clock,
  Download,
  ExternalLink,
  History,
  MapPin,
} from 'lucide-react';
import type {
  AuditLogEntry,
  Biometric,
  Cycle,
  CycleTankAllocation,
  Expense,
  ExpenseCategory,
  GlobalSettings,
  Holding,
  Payout,
  PayoutItem,
  Reservation,
  Sale,
  Tank,
  TankPost,
} from '@/src/types';
import { DEFAULT_GLOBAL_SETTINGS } from '@/src/data/farmConfig';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { listMyHoldings, listMyReservations } from '@/src/services/firebase/quotas';
import { listCycles, listCycleTanks } from '@/src/services/firebase/cycles';
import { listPublicTanks } from '@/src/services/firebase/tanks';
import { getGlobalSettings } from '@/src/services/firebase/settings';
import {
  listExpenseCategories,
  listMyCycleExpenses,
  listMyCycleSales,
} from '@/src/services/firebase/finance';
import {
  listMyCycleBiometrics,
  listMyCycleTankPosts,
} from '@/src/services/firebase/production';
import { getMyPayoutItem, listMyCyclePayouts } from '@/src/services/firebase/payouts';
import { listCycleAuditLogsForInvestor } from '@/src/services/firebase/audit';
import {
  buildCycleFinancialBreakdown,
  calculateBiometricFCR,
  calculateCycleProgress,
  calculateRealizedCycleOutcome,
  calculateRemainingCycleProjections,
  computeAuditDiff,
} from '@/src/utils/calculations';
import { ImageWithFallback } from '@/src/components/ImageWithFallback';
import { exportQuotaReceiptPdf } from '@/src/utils/pdfExport';

type HoldingTab = 'resumo' | 'producao' | 'prestacao' | 'pagamentos' | 'historico';

export function InvestorHoldingsPage() {
  const { firebaseUser: user, profile } = useAuth();
  const { t } = useI18n();

  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [cyclesMap, setCyclesMap] = useState<Record<string, Cycle>>({});
  const [cycleAllocsMap, setCycleAllocsMap] = useState<Record<string, CycleTankAllocation[]>>({});
  const [tanksMap, setTanksMap] = useState<Record<string, Tank>>({});
  const [categoriesMap, setCategoriesMap] = useState<Record<string, ExpenseCategory>>({});
  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_GLOBAL_SETTINGS);

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [biometrics, setBiometrics] = useState<Biometric[]>([]);
  const [tankPosts, setTankPosts] = useState<TankPost[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [myPayoutItemsMap, setMyPayoutItemsMap] = useState<Record<string, PayoutItem | null>>({});
  const [auditLogsByCycle, setAuditLogsByCycle] = useState<Record<string, AuditLogEntry[]>>({});

  const [activeTabByHolding, setActiveTabByHolding] = useState<Record<string, HoldingTab>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      listMyHoldings(user.uid),
      listMyReservations(user.uid),
      listCycles(),
      listPublicTanks(),
      getGlobalSettings(),
      listExpenseCategories(),
      listMyCycleExpenses(user.uid),
      listMyCycleSales(user.uid),
      listMyCycleBiometrics(user.uid),
      listMyCycleTankPosts(user.uid),
      listMyCyclePayouts(user.uid),
    ])
      .then(
        async ([
          hList,
          rList,
          cList,
          tList,
          g,
          catList,
          expList,
          saleList,
          bioList,
          postList,
          payoutList,
        ]) => {
          if (!active) return;
          setHoldings(hList);
          setReservations(rList);
          setCyclesMap(Object.fromEntries(cList.filter((c) => c.id).map((c) => [c.id!, c])));
          setTanksMap(Object.fromEntries(tList.filter((tk) => tk.id).map((tk) => [tk.id!, tk])));
          setCategoriesMap(Object.fromEntries(catList.filter((c) => c.id).map((c) => [c.id!, c])));
          setSettings(g);
          setExpenses(expList);
          setSales(saleList);
          setBiometrics(bioList);
          setTankPosts(postList);
          setPayouts(payoutList);

          const heldCycleIds = Array.from(new Set(hList.map((h) => h.cycleId)));
          const [allocEntries, myItemEntries, auditEntries] = await Promise.all([
            Promise.all(
              heldCycleIds.map(async (cid) => [cid, await listCycleTanks(cid)] as const)
            ),
            Promise.all(
              payoutList
                .filter((p) => p.id)
                .map(async (p) => [p.id!, await getMyPayoutItem(p.id!, user.uid)] as const)
            ),
            Promise.all(
              heldCycleIds.map(
                async (cid) => [cid, await listCycleAuditLogsForInvestor(user.uid, cid)] as const
              )
            ),
          ]);
          if (active) {
            setCycleAllocsMap(Object.fromEntries(allocEntries));
            setMyPayoutItemsMap(Object.fromEntries(myItemEntries));
            setAuditLogsByCycle(Object.fromEntries(auditEntries));
          }
        }
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  if (loading) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-[#0E7C86]/12 text-sm text-[#08324A]/65">
        {t.common.loading}
      </div>
    );
  }

  const nowMs = Date.now();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
          {t.phase2.investorHoldings.title}
        </h1>
        <p className="text-sm text-[#08324A]/70 mt-1">{t.phase2.investorHoldings.subtitle}</p>
      </div>

      {holdings.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 border border-[#0E7C86]/12 shadow-sm text-center space-y-4">
          <p className="font-display text-lg font-bold text-[#08324A]">
            {t.phase2.investorHome.noHoldingsYet}
          </p>
          <Link
            to="/investidor/onde-investir"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] transition-colors"
          >
            {t.phase2.investorHome.exploreOpportunities}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {holdings.map((holding) => {
            const hKey = holding.id || `${holding.cycleId}_${holding.tankId}`;
            const activeTab = activeTabByHolding[hKey] || 'resumo';
            const cycle = cyclesMap[holding.cycleId];
            const tank = tanksMap[holding.tankId];
            const allocs = cycleAllocsMap[holding.cycleId] || [];

            const soldQuotas = Math.max(
              1,
              allocs.reduce((acc, a) => acc + a.quotasSold, 0)
            );
            const raisedUsd = cycle ? soldQuotas * cycle.quotaPriceUsd : 0;
            const totalExpectedKg = allocs.reduce((acc, a) => acc + a.expectedKg, 0);

            const progress = cycle
              ? calculateCycleProgress(cycle.startDate, cycle.endDate)
              : { elapsedDays: 0, totalDays: 0, percentage: 0 };

            const cycleExpenses = expenses.filter((e) => e.cycleId === holding.cycleId);
            const cycleSales = sales.filter((s) => s.cycleId === holding.cycleId);
            const cyclePayouts = payouts.filter((p) => p.cycleId === holding.cycleId);

            const breakdown = buildCycleFinancialBreakdown({
              allocations: allocs,
              tanksMap,
              allocationRule: cycle?.allocationRule || 'por_cotas',
              manualAllocation: cycle?.manualAllocation,
              expenses: cycleExpenses,
              sales: cycleSales,
              categoriesMap,
            });

            const realizedCycle = cycle
              ? calculateRealizedCycleOutcome({
                  model: cycle.model,
                  raisedUsd,
                  soldQuotas,
                  revenueUsd: breakdown.totalSalesUsd,
                  kgSold: breakdown.totalKgSold,
                  totalCycleExpensesUsd: breakdown.totalCycleExpensesUsd,
                  companyShare: cycle.companyShare,
                  structureFeeUsdPerKg: cycle.structureFeeUsdPerKg,
                })
              : null;

            const remainingScenarios = cycle
              ? calculateRemainingCycleProjections({
                  model: cycle.model,
                  raisedUsd,
                  soldQuotas,
                  realizedRevenueUsd: breakdown.totalSalesUsd,
                  realizedKgSold: breakdown.totalKgSold,
                  realizedExpensesUsd: breakdown.totalCycleExpensesUsd,
                  expectedKgTotal: totalExpectedKg,
                  budgetUsd: cycle.budgetUsd,
                  scenarios: cycle.scenarios,
                  companyShare: cycle.companyShare,
                  structureFeeUsdPerKg: cycle.structureFeeUsdPerKg,
                })
              : null;

            // User payouts in this cycle split proportionally if multiple holdings in cycle
            const userQuotasInCycle = Math.max(
              1,
              holdings
                .filter((h) => h.cycleId === holding.cycleId)
                .reduce((acc, h) => acc + h.quotas, 0)
            );
            const holdingShareInUserCycle = holding.quotas / userQuotasInCycle;

            let cyclePaidReceivedUsd = 0;
            let cycleCapitalReturnedUsd = 0;
            for (const p of cyclePayouts) {
              const item = p.id ? myPayoutItemsMap[p.id] : null;
              if (item && item.status === 'pago') {
                cyclePaidReceivedUsd += item.amountUsd;
                cycleCapitalReturnedUsd += item.capitalUsd;
              }
            }
            const holdingReceivedUsd = Number((cyclePaidReceivedUsd * holdingShareInUserCycle).toFixed(2));
            const holdingCapitalUsd = Number((cycleCapitalReturnedUsd * holdingShareInUserCycle).toFixed(2));
            const capitalReturnedPct =
              holding.amountUsd > 0
                ? Math.min(100, Math.round((holdingCapitalUsd / holding.amountUsd) * 100))
                : 0;

            const tankBiometrics = biometrics
              .filter((b) => b.cycleId === holding.cycleId && b.tankId === holding.tankId)
              .sort((a, b) => a.date.localeCompare(b.date));
            const tankFcr = calculateBiometricFCR(tankBiometrics);
            const thisTankPosts = tankPosts
              .filter((p) => p.cycleId === holding.cycleId && p.tankId === holding.tankId)
              .sort((a, b) => b.date.localeCompare(a.date));

            const tankDirectExpenses = cycleExpenses.filter((e) => e.tankId === holding.tankId);
            const cycleGeneralExpenses = cycleExpenses.filter((e) => e.tankId === null);
            const tankSales = cycleSales.filter((s) => s.tankId === holding.tankId);
            const tankRateioPct = breakdown.rateio[holding.tankId]?.percentage ?? 0;

            const dayLabel = t.phase2.investorHoldings.dayOfCycle
              .replace('{elapsed}', String(progress.elapsedDays))
              .replace('{total}', String(progress.totalDays));

            const projectionHeader = t.phase2.investorHoldings.yourProjection.replace(
              '{quotas}',
              String(holding.quotas)
            );

            return (
              <article
                key={hKey}
                className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-5"
              >
                {/* Top Summary Header */}
                <div className="flex flex-col sm:flex-row gap-5">
                  <div className="w-full sm:w-44 aspect-[4/3] rounded-2xl overflow-hidden bg-[#08324A] shrink-0">
                    <ImageWithFallback
                      src={tank?.coverUrl || ''}
                      alt={tank?.name || holding.tankId}
                      className="w-full h-full object-cover"
                      fallbackTitle={tank?.name || 'Tanque'}
                    />
                  </div>

                  <div className="flex-1 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display text-xl font-bold text-[#08324A]">
                          {tank?.name || holding.tankId}
                        </h2>
                        <p className="text-sm text-[#08324A]/70">
                          {cycle?.name || holding.cycleId}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/visita?tanque=${holding.tankId}`}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-[#FFF6E6] text-[#F28C28] hover:bg-[#F28C28]/15 transition-colors"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          {t.phase5.visits.seeTankInPerson}
                        </Link>
                        {cycle && (
                          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#0E7C86]/10 text-[#0E7C86]">
                            {t.phase2.cycleStatus[cycle.status]}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                      <div className="rounded-xl bg-[#F5FAFA] p-3">
                        <span className="block text-xs text-[#08324A]/60">
                          {t.phase2.investorHome.activeQuotas}
                        </span>
                        <span className="font-display font-bold text-[#08324A] tabular-nums">
                          {holding.quotas}
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#F5FAFA] p-3">
                        <span className="block text-xs text-[#08324A]/60">
                          {t.phase2.investorHome.totalInvested}
                        </span>
                        <span className="font-display font-bold text-[#08324A] tabular-nums">
                          US$ {holding.amountUsd.toLocaleString('en-US')}
                        </span>
                        <span className="block text-[10px] text-[#08324A]/55 tabular-nums">
                          ≈ R$ {(holding.amountUsd * settings.usdToBrl).toFixed(0)}
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#F5FAFA] p-3">
                        <span className="block text-xs text-[#08324A]/60">
                          {t.phase3.investorTabs.receivedSoFar}
                        </span>
                        <span className="font-display font-bold text-[#2BB673] tabular-nums">
                          US$ {holdingReceivedUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#F5FAFA] p-3">
                        <span className="block text-xs text-[#08324A]/60 flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-[#0E7C86]" />
                          {t.phase2.investorHoldings.expectedHarvest}
                        </span>
                        <span className="font-display font-bold text-[#08324A] tabular-nums">
                          {cycle?.endDate || '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Holding Navigation Tabs */}
                <div className="flex flex-wrap gap-1.5 border-b border-[#0E7C86]/12 pb-3">
                  {(
                    [
                      { id: 'resumo', label: t.phase3.investorTabs.resumo },
                      { id: 'producao', label: t.phase3.investorTabs.producao },
                      { id: 'prestacao', label: t.phase3.investorTabs.prestacao },
                      { id: 'pagamentos', label: t.phase3.investorTabs.pagamentos },
                      { id: 'historico', label: t.phase5.audit.investorTabTitle },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setActiveTabByHolding((prev) => ({ ...prev, [hKey]: tab.id }))
                      }
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        activeTab === tab.id
                          ? 'bg-[#08324A] text-white'
                          : 'bg-[#F5FAFA] text-[#08324A]/75 hover:bg-[#0E7C86]/10'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* TAB 1: RESUMO */}
                {activeTab === 'resumo' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {cycle && (
                        <div className="rounded-2xl bg-[#F5FAFA] p-4 space-y-2">
                          <div className="flex items-center justify-between text-xs font-semibold text-[#08324A] tabular-nums">
                            <span>{dayLabel}</span>
                            <span>{progress.percentage}%</span>
                          </div>
                          <div className="w-full h-2.5 rounded-full bg-white border border-[#0E7C86]/15 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#0E7C86] to-[#2BB673]"
                              style={{ width: `${progress.percentage}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="rounded-2xl bg-[#F5FAFA] p-4 space-y-2">
                        <div className="flex items-center justify-between text-xs font-semibold text-[#08324A] tabular-nums">
                          <span>
                            {t.phase3.investorTabs.capitalReturnedProgress.replace(
                              '{pct}',
                              String(capitalReturnedPct)
                            )}
                          </span>
                          <span>{capitalReturnedPct}%</span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-white border border-[#2BB673]/20 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#2BB673]"
                            style={{ width: `${capitalReturnedPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {realizedCycle && (
                      <div className="rounded-2xl bg-[#FFF6E6]/65 border border-[#F28C28]/25 p-4 space-y-2">
                        <p className="text-xs font-bold text-[#08324A]">
                          {t.phase3.investorTabs.realizedSoFarTitle}
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                          <div>
                            <span className="text-[#08324A]/65 block">Vendas do ciclo</span>
                            <strong className="text-[#2BB673]">
                              US$ {breakdown.totalSalesUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[#08324A]/65 block">Gastos no ciclo</span>
                            <strong className="text-[#E85D4A]">
                              US$ {breakdown.totalCycleExpensesUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[#08324A]/65 block">Sua cota realizada</span>
                            <strong className="text-[#08324A]">
                              US$ {(realizedCycle.valuePerQuotaUsd * holding.quotas).toFixed(2)}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[#08324A]/65 block">Despescado</span>
                            <strong className="text-[#08324A]">
                              {breakdown.totalKgSold.toLocaleString('pt-BR')} kg
                            </strong>
                          </div>
                        </div>
                      </div>
                    )}

                    {remainingScenarios && (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#08324A]">{projectionHeader}</p>
                          <span className="text-[11px] font-semibold text-[#F28C28]">
                            {t.phase3.investorTabs.projectionNotice}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {(
                            [
                              {
                                key: 'ruim',
                                label: t.calculator.scenarios[0].label,
                                val: remainingScenarios.ruim.valuePerQuotaUsd * holding.quotas,
                                tone: 'bg-[#E85D4A]/6 border-[#E85D4A]/20',
                              },
                              {
                                key: 'medio',
                                label: t.calculator.scenarios[1].label,
                                val: remainingScenarios.medio.valuePerQuotaUsd * holding.quotas,
                                tone: 'bg-[#0E7C86]/6 border-[#0E7C86]/20',
                              },
                              {
                                key: 'bom',
                                label: t.calculator.scenarios[2].label,
                                val: remainingScenarios.bom.valuePerQuotaUsd * holding.quotas,
                                tone: 'bg-[#2BB673]/6 border-[#2BB673]/20',
                              },
                            ] as const
                          ).map((sc) => (
                            <div key={sc.key} className={`rounded-2xl border p-3 ${sc.tone}`}>
                              <span className="block text-[11px] font-semibold text-[#08324A]/70">
                                {sc.label}
                              </span>
                              <span className="font-display text-lg font-bold text-[#08324A] tabular-nums">
                                US$ {sc.val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: PRODUÇÃO */}
                {activeTab === 'producao' && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums">
                      <div className="rounded-2xl bg-[#F5FAFA] p-3.5">
                        <span className="text-[#08324A]/65 block">
                          {t.phase3.adminProduction.fcrLabel}
                        </span>
                        <strong className="font-display text-lg text-[#0E7C86]">
                          {tankFcr.fcr !== null ? tankFcr.fcr.toFixed(2) : '—'}
                        </strong>
                      </div>
                      <div className="rounded-2xl bg-[#F5FAFA] p-3.5">
                        <span className="text-[#08324A]/65 block">
                          {t.phase3.adminProduction.currentBiomassLabel}
                        </span>
                        <strong className="font-display text-lg text-[#08324A]">
                          {tankFcr.currentBiomassKg.toLocaleString('pt-BR')} kg
                        </strong>
                      </div>
                      <div className="rounded-2xl bg-[#F5FAFA] p-3.5">
                        <span className="text-[#08324A]/65 block">
                          {t.phase3.adminProduction.totalFeedLabel}
                        </span>
                        <strong className="font-display text-lg text-[#08324A]">
                          {tankFcr.totalFeedKg.toLocaleString('pt-BR')} kg
                        </strong>
                      </div>
                    </div>

                    {tankBiometrics.length === 0 ? (
                      <p className="text-xs text-[#08324A]/60">
                        {t.phase3.investorTabs.noBiometricsYet}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="rounded-2xl bg-[#F5FAFA]/70 p-4 border border-[#0E7C86]/10 space-y-2">
                          <p className="text-xs font-bold text-[#08324A]">
                            {t.phase3.adminProduction.weightChartTitle}
                          </p>
                          <div className="h-44 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={tankBiometrics}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEF" />
                                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                                <YAxis tick={{ fontSize: 10 }} />
                                <Tooltip />
                                <Line type="monotone" dataKey="avgWeightG" stroke="#0E7C86" strokeWidth={2} />
                              </LineChart>
                            </ResponsiveContainer>
                          </div>
                        </div>

                        <div className="rounded-2xl bg-[#F5FAFA]/70 p-4 border border-[#0E7C86]/10 space-y-2">
                          <p className="text-xs font-bold text-[#08324A]">
                            {t.phase3.adminProduction.feedChartTitle}
                          </p>
                          <div className="h-44 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={tankBiometrics}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEF" />
                                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                                <YAxis tick={{ fontSize: 10 }} />
                                <Tooltip />
                                <Bar dataKey="feedKg" fill="#F28C28" radius={[4, 4, 0, 0]} />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Tank Posts Timeline */}
                    <div className="space-y-3">
                      <h3 className="font-display text-sm font-bold text-[#08324A]">
                        {t.phase3.adminProduction.postsTimelineTitle}
                      </h3>
                      {thisTankPosts.length === 0 ? (
                        <p className="text-xs text-[#08324A]/60">
                          {t.phase3.investorTabs.noPostsYet}
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {thisTankPosts.map((post) => (
                            <div
                              key={post.id}
                              className="rounded-2xl bg-[#F5FAFA] p-4 border border-[#0E7C86]/10 space-y-2"
                            >
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-bold text-[#0E7C86]">
                                  {t.phase3.postTypes[post.type]}
                                </span>
                                <span className="text-[#08324A]/40">·</span>
                                <span className="text-[#08324A]/65 tabular-nums">{post.date}</span>
                              </div>
                              <h4 className="font-display text-sm font-bold text-[#08324A]">
                                {post.title}
                              </h4>
                              <p className="text-xs text-[#08324A]/80 leading-relaxed">{post.text}</p>
                              {post.media && post.media.length > 0 && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                                  {post.media.map((m, idx) =>
                                    m.kind === 'video' ? (
                                      <video key={idx} src={m.url} controls className="w-full rounded-xl max-h-40 bg-black" />
                                    ) : (
                                      <div key={idx} className="aspect-[16/10] rounded-xl overflow-hidden bg-[#08324A]">
                                        <ImageWithFallback
                                          src={m.url}
                                          alt={post.title}
                                          className="w-full h-full object-cover"
                                        />
                                      </div>
                                    )
                                  )}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 3: PRESTAÇÃO DE CONTAS */}
                {activeTab === 'prestacao' && (
                  <div className="space-y-5">
                    {cycle && cycle.fundAllocation.length > 0 && (
                      <div className="rounded-2xl bg-[#F5FAFA] p-4 space-y-2">
                        <p className="text-xs font-bold text-[#08324A]">
                          {t.phase2.investorInvest.fundAllocationTitle}
                        </p>
                        <div className="flex flex-wrap gap-3 text-xs tabular-nums">
                          {cycle.fundAllocation.map((fa) => (
                            <span key={fa.item} className="bg-white px-3 py-1.5 rounded-xl border border-[#0E7C86]/15">
                              {fa.item}: <strong>{fa.percentage}%</strong>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Tank Direct Expenses */}
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold text-[#08324A]">
                        {t.phase3.investorTabs.directExpensesHeader} ({tankDirectExpenses.length})
                      </h3>
                      {tankDirectExpenses.length === 0 ? (
                        <p className="text-xs text-[#08324A]/60">{t.phase3.investorTabs.noExpensesYet}</p>
                      ) : (
                        <div className="divide-y divide-[#0E7C86]/10 rounded-2xl border border-[#0E7C86]/12">
                          {tankDirectExpenses.map((e) => (
                            <div key={e.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                              <div>
                                <span className="font-semibold text-[#08324A]">{e.description}</span>
                                <span className="block text-[#08324A]/60 tabular-nums">
                                  {e.date} · {categoriesMap[e.categoryId]?.name || e.categoryId}
                                </span>
                              </div>
                              <div className="flex items-center gap-3 shrink-0 tabular-nums">
                                <span className="font-bold text-[#08324A]">US$ {e.amountUsd.toFixed(2)}</span>
                                {e.receiptUrl && (
                                  <a
                                    href={e.receiptUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[#0E7C86] inline-flex items-center gap-1 font-semibold hover:underline"
                                  >
                                    {t.phase3.adminFinance.viewDoc}
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Allocated General Expenses */}
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold text-[#08324A]">
                        {t.phase3.investorTabs.generalAllocatedHeader.replace('{pct}', String(tankRateioPct))}
                      </h3>
                      {cycleGeneralExpenses.length === 0 ? (
                        <p className="text-xs text-[#08324A]/60">{t.phase3.investorTabs.noExpensesYet}</p>
                      ) : (
                        <div className="divide-y divide-[#0E7C86]/10 rounded-2xl border border-[#0E7C86]/12">
                          {cycleGeneralExpenses.map((e) => {
                            const tankShareUsd = Number(((e.amountUsd * tankRateioPct) / 100).toFixed(2));
                            return (
                              <div key={e.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                                <div>
                                  <span className="font-semibold text-[#08324A]">{e.description}</span>
                                  <span className="block text-[#08324A]/60 tabular-nums">
                                    {e.date} · Total ciclo: US$ {e.amountUsd.toFixed(2)}
                                  </span>
                                </div>
                                <div className="flex items-center gap-3 shrink-0 tabular-nums">
                                  <span className="font-bold text-[#08324A]">
                                    US$ {tankShareUsd.toFixed(2)}
                                  </span>
                                  {e.receiptUrl && (
                                    <a
                                      href={e.receiptUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-[#0E7C86] inline-flex items-center gap-1 font-semibold hover:underline"
                                    >
                                      {t.phase3.adminFinance.viewDoc}
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Tank Sales */}
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold text-[#08324A]">
                        {t.phase3.investorTabs.tankSalesHeader} ({tankSales.length})
                      </h3>
                      {tankSales.length === 0 ? (
                        <p className="text-xs text-[#08324A]/60">{t.common.noResults}</p>
                      ) : (
                        <div className="divide-y divide-[#0E7C86]/10 rounded-2xl border border-[#0E7C86]/12">
                          {tankSales.map((s) => (
                            <div key={s.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                              <div>
                                <span className="font-semibold text-[#08324A]">{s.buyerName}</span>
                                <span className="block text-[#08324A]/60 tabular-nums">
                                  {s.date} · {s.kg.toLocaleString('pt-BR')} kg @ US$ {s.pricePerKg.toFixed(2)}/kg
                                </span>
                              </div>
                              <div className="flex items-center gap-3 shrink-0 tabular-nums">
                                <span className="font-bold text-[#2BB673]">US$ {s.totalUsd.toFixed(2)}</span>
                                {s.invoiceUrl && (
                                  <a
                                    href={s.invoiceUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[#0E7C86] inline-flex items-center gap-1 font-semibold hover:underline"
                                  >
                                    {t.phase3.adminFinance.viewDoc}
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 4: PAGAMENTOS */}
                {activeTab === 'pagamentos' && (
                  <div className="space-y-3">
                    {cyclePayouts.length === 0 ? (
                      <p className="text-xs text-[#08324A]/60">{t.phase3.investorTabs.noPayoutsYet}</p>
                    ) : (
                      <div className="divide-y divide-[#0E7C86]/10 rounded-2xl border border-[#0E7C86]/12">
                        {cyclePayouts.map((p) => {
                          const myItem = p.id ? myPayoutItemsMap[p.id] : null;
                          if (!myItem) return null;
                          return (
                            <div
                              key={p.id}
                              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold uppercase text-[#0E7C86]">{p.type}</span>
                                  <span className="text-[#08324A]/40">·</span>
                                  <span className="tabular-nums text-[#08324A]/65">{p.date}</span>
                                  <span className="text-[#08324A]/40">·</span>
                                  <span className="font-semibold text-[#08324A]">
                                    {t.phase3.portionLabels[myItem.portion]}
                                  </span>
                                </div>
                                {p.note && <p className="text-[#08324A]/75">{p.note}</p>}
                              </div>

                              <div className="flex items-center gap-3 shrink-0 tabular-nums">
                                <strong className="font-display text-base text-[#08324A]">
                                  US$ {myItem.amountUsd.toFixed(2)}
                                </strong>
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                    myItem.status === 'pago'
                                      ? 'bg-[#2BB673]/15 text-[#2BB673]'
                                      : 'bg-[#FFF6E6] text-[#F28C28]'
                                  }`}
                                >
                                  {myItem.status === 'pago'
                                    ? t.phase3.investorTabs.paidBadge
                                    : t.phase3.investorTabs.pendingBadge}
                                </span>
                                {myItem.proofUrl && (
                                  <a
                                    href={myItem.proofUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[#0E7C86] font-semibold hover:underline"
                                  >
                                    {t.phase3.investorTabs.viewProof}
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 5: HISTÓRICO DE ALTERAÇÕES */}
                {activeTab === 'historico' && (
                  <div className="space-y-3">
                    <p className="text-xs text-[#08324A]/70">
                      {t.phase5.audit.investorTabSubtitle}
                    </p>
                    {(auditLogsByCycle[holding.cycleId] || []).length === 0 ? (
                      <p className="text-xs text-[#08324A]/60 py-2">
                        {t.phase5.audit.noInvestorLogs}
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {(auditLogsByCycle[holding.cycleId] || []).map((entry) => {
                          const diffs = computeAuditDiff(entry.before, entry.after);
                          const atStr = entry.at?.toDate
                            ? entry.at.toDate().toISOString().slice(0, 16).replace('T', ' ')
                            : '—';
                          return (
                            <div
                              key={entry.id}
                              className="rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/12 p-4 space-y-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 font-bold text-[#08324A]">
                                  <History className="w-3.5 h-3.5 text-[#0E7C86]" />
                                  {entry.entity} · {entry.action}
                                </span>
                                <span className="text-[#08324A]/65 tabular-nums">
                                  {atStr} · {entry.userName}
                                </span>
                              </div>
                              {entry.justification && (
                                <p className="text-[#08324A] bg-white rounded-xl px-3 py-2 border border-[#F28C28]/25">
                                  <strong className="text-[#F28C28]">
                                    {t.phase5.audit.justificationLabel}:
                                  </strong>{' '}
                                  {entry.justification}
                                </p>
                              )}
                              {diffs.length > 0 && (
                                <div className="space-y-1 pt-1">
                                  {diffs.map((d) => (
                                    <div
                                      key={d.field}
                                      className="flex flex-wrap items-center gap-2 bg-white rounded-lg px-2.5 py-1.5 border border-[#0E7C86]/10"
                                    >
                                      <span className="font-semibold text-[#08324A]">{d.field}:</span>
                                      <span className="text-[#E85D4A] line-through">
                                        {JSON.stringify(d.before)}
                                      </span>
                                      <span>→</span>
                                      <span className="text-[#2BB673] font-semibold">
                                        {JSON.stringify(d.after)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Reservations List */}
      {reservations.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold text-[#08324A]">
            {t.phase2.investorHoldings.reservationsSection}
          </h2>
          <div className="bg-white rounded-3xl border border-[#0E7C86]/12 shadow-sm divide-y divide-[#0E7C86]/10">
            {reservations.map((res) => {
              const isOverdue =
                res.status === 'aguardando_pagamento' &&
                res.expiresAt &&
                res.expiresAt.toMillis() <= nowMs;
              const cycle = cyclesMap[res.cycleId];
              const tank = tanksMap[res.tankId];

              return (
                <div
                  key={res.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display font-bold text-[#08324A]">
                        {cycle?.name || res.cycleId}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          res.status === 'confirmada'
                            ? 'bg-[#2BB673]/15 text-[#2BB673]'
                            : res.status === 'recusada' ||
                              isOverdue ||
                              res.status === 'expirada' ||
                              res.status === 'pago_sem_cota' ||
                              res.status === 'divergente'
                            ? 'bg-[#E85D4A]/15 text-[#E85D4A]'
                            : 'bg-[#FFF6E6] text-[#F28C28]'
                        }`}
                      >
                        {isOverdue
                          ? t.phase2.investorInvest.expiredLabel
                          : t.phase2.reservationStatus[res.status]}
                      </span>
                    </div>
                    <p className="text-xs text-[#08324A]/70 tabular-nums">
                      {tank?.name || res.tankId} · {res.quotas} cotas · US$ {res.amountUsd}
                      {typeof res.amountPyg === 'number' && res.amountPyg > 0
                        ? ` (Gs ${Math.round(res.amountPyg).toLocaleString('es-PY')})`
                        : ''}
                    </p>
                    {res.rejectReason && (
                      <p className="text-xs text-[#E85D4A]">{res.rejectReason}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {res.status === 'aguardando_pagamento' && !isOverdue && (
                      <Link
                        to={`/investidor/pagamento/${res.id}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F28C28] text-white text-xs font-semibold hover:bg-[#dc7a1a] transition-colors"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        {t.phase2.investorHoldings.sendProofAction}
                      </Link>
                    )}
                    {res.status === 'confirmada' && (
                      <button
                        type="button"
                        onClick={() =>
                          exportQuotaReceiptPdf({
                            reservation: res,
                            investorName:
                              profile?.fullName || user?.displayName || 'Investidor',
                            investorEmail: profile?.email || user?.email || '',
                            cycleName: cycle?.name || res.cycleId,
                            tankName: tank?.name || res.tankId,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] transition-colors cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {t.phase2.investorHoldings.downloadReceiptAction}
                      </button>
                    )}
                    {(res.status === 'divergente' || res.status === 'pago_sem_cota') && (
                      <Link
                        to={`/investidor/pagamento/${res.id}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E85D4A]/30 text-xs font-semibold text-[#E85D4A] hover:bg-[#E85D4A]/5"
                      >
                        {t.phase2.investorInvest.viewCycle}
                      </Link>
                    )}
                    {res.proofUrl && (
                      <a
                        href={res.proofUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0E7C86]/20 text-xs font-semibold text-[#0E7C86] hover:bg-[#F5FAFA]"
                      >
                        {t.phase2.adminReservations.viewProof}
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
