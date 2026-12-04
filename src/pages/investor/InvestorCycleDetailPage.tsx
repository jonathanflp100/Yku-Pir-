import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  FileText,
  Info,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import type {
  Cycle,
  CycleTankAllocation,
  GlobalSettings,
  Tank,
  TermAcceptance,
} from '@/src/types';
import { DEFAULT_GLOBAL_SETTINGS } from '@/src/data/farmConfig';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { getCycle, listCycleTanks } from '@/src/services/firebase/cycles';
import { listPublicTanks } from '@/src/services/firebase/tanks';
import { getGlobalSettings } from '@/src/services/firebase/settings';
import {
  callCreateReservationAndOrder,
  getTermAcceptance,
  listMyHoldings,
  listMyReservations,
} from '@/src/services/firebase/quotas';
import { calculateAllScenarios } from '@/src/utils/calculations';
import { ImageWithFallback } from '@/src/components/ImageWithFallback';

const PIE_COLORS = ['#0E7C86', '#F28C28', '#3EC1C9', '#2BB673', '#08324A'];

export function InvestorCycleDetailPage() {
  const { cycleId } = useParams<{ cycleId: string }>();
  const navigate = useNavigate();
  const { firebaseUser: user, profile } = useAuth();
  const { t } = useI18n();

  const [cycle, setCycle] = useState<Cycle | null>(null);
  const [allocations, setAllocations] = useState<CycleTankAllocation[]>([]);
  const [tanksMap, setTanksMap] = useState<Record<string, Tank>>({});
  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_GLOBAL_SETTINGS);
  const [termAcceptance, setTermAcceptance] = useState<TermAcceptance | null>(null);
  const [userQuotasInCycle, setUserQuotasInCycle] = useState(0);

  const [selectedTankId, setSelectedTankId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [acceptTermsChecked, setAcceptTermsChecked] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!cycleId) return;
    let active = true;
    setLoading(true);
    setErrorMsg(null);

    Promise.all([
      getCycle(cycleId),
      listCycleTanks(cycleId),
      listPublicTanks(),
      getGlobalSettings(),
      user ? getTermAcceptance(user.uid, cycleId) : Promise.resolve(null),
      user ? listMyHoldings(user.uid) : Promise.resolve([]),
      user ? listMyReservations(user.uid) : Promise.resolve([]),
    ])
      .then(([c, allocs, tanksList, g, term, myHoldings, myReservations]) => {
        if (!active) return;
        setCycle(c);
        setAllocations(allocs);
        setTanksMap(Object.fromEntries(tanksList.filter((tk) => tk.id).map((tk) => [tk.id!, tk])));
        setSettings(g);
        setTermAcceptance(term);
        if (term) setAcceptTermsChecked(true);

        const nowMs = Date.now();
        const held = myHoldings
          .filter((h) => h.cycleId === cycleId)
          .reduce((acc, h) => acc + h.quotas, 0);
        const reserved = myReservations
          .filter(
            (r) =>
              r.cycleId === cycleId &&
              (r.status === 'comprovante_enviado' ||
                (r.status === 'aguardando_pagamento' &&
                  (!r.expiresAt || r.expiresAt.toMillis() > nowMs)))
          )
          .reduce((acc, r) => acc + r.quotas, 0);
        setUserQuotasInCycle(held + reserved);

        const firstAvailable = allocs.find(
          (a) => a.quotaLimit - a.quotasSold - a.quotasReserved > 0
        );
        if (firstAvailable) {
          setSelectedTankId(firstAvailable.tankId);
        } else if (allocs[0]) {
          setSelectedTankId(allocs[0].tankId);
        }
      })
      .catch(() => {
        if (active) setErrorMsg(t.common.genericError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [cycleId, user, t.common.genericError]);

  if (loading) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-[#0E7C86]/12 text-sm text-[#08324A]/65">
        {t.common.loading}
      </div>
    );
  }

  if (!cycle) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-[#0E7C86]/12 space-y-4">
        <p className="text-sm text-[#08324A]">{t.common.noResults}</p>
        <Link
          to="/investidor/onde-investir"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#0E7C86]"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.common.back}
        </Link>
      </div>
    );
  }

  const totalQuotas = allocations.reduce((acc, a) => acc + a.quotaLimit, 0);
  const totalExpectedKg = allocations.reduce((acc, a) => acc + a.expectedKg, 0);

  const scenarios = calculateAllScenarios({
    model: cycle.model,
    totalQuotas: Math.max(1, totalQuotas),
    quotaPriceUsd: cycle.quotaPriceUsd,
    expectedKg: totalExpectedKg,
    scenarios: cycle.scenarios,
    companyShare: cycle.companyShare,
    structureFeeUsdPerKg: cycle.structureFeeUsdPerKg,
    budgetUsd: cycle.budgetUsd,
  });

  const selectedAlloc = allocations.find((a) => a.tankId === selectedTankId);
  const selectedAvailable = selectedAlloc
    ? Math.max(0, selectedAlloc.quotaLimit - selectedAlloc.quotasSold - selectedAlloc.quotasReserved)
    : 0;
  const investorRemainingLimit = Math.max(0, cycle.maxQuotasPerInvestor - userQuotasInCycle);
  const maxSelectable = Math.min(selectedAvailable, investorRemainingLimit);

  const clampedQty = maxSelectable > 0 ? Math.min(Math.max(1, quantity), maxSelectable) : 0;
  const totalAmountUsd = clampedQty * cycle.quotaPriceUsd;
  const isApproved = profile?.status === 'aprovado';
  const programClosed = settings.programClosed === true;
  const canReserve =
    !programClosed &&
    isApproved &&
    cycle.status === 'captando' &&
    maxSelectable > 0 &&
    clampedQty >= 1 &&
    (Boolean(termAcceptance) || acceptTermsChecked);

  const handleReserve = async () => {
    if (!user || !cycle.id || !selectedTankId || !canReserve) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await callCreateReservationAndOrder({
        cycleId: cycle.id,
        tankId: selectedTankId,
        quotas: clampedQty,
        acceptTermsNow: !termAcceptance,
        termsVersion: 'v1',
      });
      if (result.checkoutUrl && result.checkoutUrl.startsWith('https://')) {
        window.location.assign(result.checkoutUrl);
      } else {
        navigate(`/investidor/pagamento/${result.reservationId}`);
      }
    } catch (err) {
      if (err instanceof Error && (err.message === 'PROGRAM_CLOSED' || err.message === 'CYCLE_NOT_CAPTANDO')) {
        setErrorMsg(t.phase2.publicTanks.programClosedBanner);
      } else if (err instanceof Error && err.message === 'USER_NOT_APPROVED') {
        setErrorMsg(t.phase2.investorInvest.blockedPending);
      } else if (err instanceof Error && err.message === 'MAX_QUOTAS_EXCEEDED') {
        setErrorMsg(
          `${t.phase2.adminCycles.maxPerInvestor}: ${cycle.maxQuotasPerInvestor}`
        );
      } else if (err instanceof Error && err.message === 'INSUFFICIENT_QUOTAS') {
        setErrorMsg(t.phase2.publicTanks.soldOutLabel);
      } else {
        setErrorMsg(t.common.genericError);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Link
        to="/investidor/onde-investir"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0E7C86] hover:underline"
      >
        <ArrowLeft className="w-4 h-4" />
        {t.phase2.investorInvest.title}
      </Link>

      {/* Cycle Header */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 border border-[#0E7C86]/12 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#2BB673]/15 text-[#2BB673]">
            {t.phase2.cycleStatus[cycle.status]}
          </span>
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#0E7C86]/10 text-[#0E7C86]">
            {t.phase2.cycleModel[cycle.model]}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-[#08324A]/65 ml-auto tabular-nums">
            <Calendar className="w-3.5 h-3.5 text-[#0E7C86]" />
            {cycle.startDate} → {cycle.endDate}
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
            {cycle.name}
          </h1>
          <p className="text-sm text-[#08324A]/80 leading-relaxed">{cycle.description}</p>
        </div>

        <div className="rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/10 p-4 flex items-start gap-3">
          <Info className="w-4 h-4 text-[#0E7C86] shrink-0 mt-0.5" />
          <p className="text-xs text-[#08324A]/80 leading-relaxed">
            <strong>{t.phase2.cycleModel[cycle.model]}:</strong>{' '}
            {cycle.model === 'lote'
              ? t.phase2.cycleModel.loteDesc
              : t.phase2.cycleModel.projetoDesc}
          </p>
        </div>

        {cycle.capOverBudgetJustification && (
          <div className="rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/35 p-4 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-[#F28C28] shrink-0 mt-0.5" />
            <div className="text-xs text-[#08324A] space-y-1">
              <p className="font-semibold">{t.phase2.adminCycles.justificationLabel}</p>
              <p className="leading-relaxed">{cycle.capOverBudgetJustification}</p>
            </div>
          </div>
        )}
      </section>

      {/* Fund Allocation & Budget */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase2.investorInvest.fundAllocationTitle}
          </h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={cycle.fundAllocation}
                  dataKey="percentage"
                  nameKey="item"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={2}
                >
                  {cycle.fundAllocation.map((entry, idx) => (
                    <Cell
                      key={entry.item}
                      fill={PIE_COLORS[idx % PIE_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip formatter={(val) => [`${val ?? 0}%`, '']} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {cycle.fundAllocation.map((entry, idx) => (
              <div
                key={entry.item}
                className="flex items-center justify-between text-xs bg-[#F5FAFA] rounded-xl px-3 py-2"
              >
                <span className="flex items-center gap-2 text-[#08324A] truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                  />
                  <span className="truncate">{entry.item}</span>
                </span>
                <span className="font-semibold text-[#08324A] tabular-nums shrink-0 ml-2">
                  {entry.percentage}%
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#08324A]">
              {t.phase2.investorInvest.budgetTitle}
            </h2>
            <span className="font-display text-lg font-bold text-[#0E7C86] tabular-nums">
              US$ {cycle.budgetUsd.toLocaleString('en-US')}
            </span>
          </div>

          <div className="divide-y divide-[#0E7C86]/10">
            {cycle.budgetItems.map((b, idx) => (
              <div
                key={`${b.category}-${idx}`}
                className="py-2.5 flex items-center justify-between text-sm"
              >
                <span className="text-[#08324A]/85">{b.category}</span>
                <span className="font-semibold text-[#08324A] tabular-nums">
                  US$ {b.amountUsd.toLocaleString('en-US')}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-[#0E7C86]/10 flex items-center justify-between text-xs text-[#08324A]/65">
            <span>{t.phase2.adminCycles.maxPerInvestor}</span>
            <span className="font-semibold text-[#08324A] tabular-nums">
              {cycle.maxQuotasPerInvestor}
            </span>
          </div>
        </section>
      </div>

      {/* 3-Scenario Projection for 1 Quota */}
      <section className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase2.investorInvest.projectionTitle}
          </h2>
          <span className="text-xs font-semibold text-[#F28C28] bg-[#FFF6E6] px-3 py-1 rounded-full">
            {t.phase2.investorInvest.simulationNote}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(
            [
              {
                key: 'ruim',
                label: t.calculator.scenarios[0].label,
                price: cycle.scenarios.ruim,
                res: scenarios.ruim,
                tone: 'border-[#E85D4A]/25 bg-[#E85D4A]/5 text-[#E85D4A]',
              },
              {
                key: 'medio',
                label: t.calculator.scenarios[1].label,
                price: cycle.scenarios.medio,
                res: scenarios.medio,
                tone: 'border-[#0E7C86]/25 bg-[#0E7C86]/5 text-[#0E7C86]',
              },
              {
                key: 'bom',
                label: t.calculator.scenarios[2].label,
                price: cycle.scenarios.bom,
                res: scenarios.bom,
                tone: 'border-[#2BB673]/25 bg-[#2BB673]/5 text-[#2BB673]',
              },
            ] as const
          ).map((item) => {
            const pct = (item.res.returnRatio * 100).toFixed(1);
            return (
              <div
                key={item.key}
                className={`rounded-2xl border p-4 space-y-2 ${item.tone}`}
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>{item.label}</span>
                  <span className="tabular-nums">US$ {item.price.toFixed(2)}/kg</span>
                </div>
                <p className="font-display text-2xl font-bold text-[#08324A] tabular-nums">
                  US$ {item.res.valuePerQuotaUsd.toFixed(2)}
                </p>
                <p className="text-xs font-semibold tabular-nums">
                  {Number(pct) >= 0 ? `+${pct}%` : `${pct}%`}
                </p>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-[#08324A]/60">{t.calculator.riskFootnote}</p>
      </section>

      {/* Tanks Grid */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-bold text-[#08324A]">
          {t.phase2.investorInvest.tanksGridTitle}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {allocations.map((alloc) => {
            const tank = tanksMap[alloc.tankId];
            const available = Math.max(
              0,
              alloc.quotaLimit - alloc.quotasSold - alloc.quotasReserved
            );
            const isSelected = selectedTankId === alloc.tankId;
            const soldPct =
              alloc.quotaLimit > 0
                ? Math.min(100, Math.round((alloc.quotasSold / alloc.quotaLimit) * 100))
                : 0;
            const resPct =
              alloc.quotaLimit > 0
                ? Math.min(100 - soldPct, Math.round((alloc.quotasReserved / alloc.quotaLimit) * 100))
                : 0;

            return (
              <button
                key={alloc.tankId}
                type="button"
                disabled={available === 0}
                onClick={() => {
                  if (available > 0) setSelectedTankId(alloc.tankId);
                }}
                className={`text-left bg-white rounded-3xl overflow-hidden border transition-all flex flex-col ${
                  isSelected
                    ? 'border-[#F28C28] ring-2 ring-[#F28C28]/25 shadow-md'
                    : 'border-[#0E7C86]/12 shadow-sm hover:border-[#0E7C86]/35'
                } ${available === 0 ? 'opacity-75 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <div className="aspect-[16/9] bg-[#08324A] relative overflow-hidden">
                  <ImageWithFallback
                    src={tank?.coverUrl || ''}
                    alt={tank?.name || alloc.tankId}
                    className="w-full h-full object-cover"
                    fallbackTitle={tank?.name || alloc.tankId}
                  />
                  {available === 0 && (
                    <span className="absolute top-3 right-3 px-3 py-1 rounded-full text-xs font-bold bg-[#E85D4A] text-white">
                      {t.phase2.publicTanks.soldOutLabel}
                    </span>
                  )}
                </div>

                <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-[#08324A]">
                        {tank?.name || alloc.tankId}
                      </h3>
                      {tank && (
                        <span className="text-xs font-semibold text-[#0E7C86] bg-[#0E7C86]/10 px-2.5 py-0.5 rounded-full">
                          {t.phase2.species[tank.species]}
                        </span>
                      )}
                    </div>
                    {tank && (
                      <p className="text-xs text-[#08324A]/70">
                        {t.phase2.publicTanks.areaLabel}: {tank.areaM2} m² ·{' '}
                        {t.phase2.adminCycles.expectedKg}:{' '}
                        {alloc.expectedKg.toLocaleString('en-US')} kg
                      </p>
                    )}
                    {tank?.equipment && tank.equipment.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {tank.equipment.map((eq) => (
                          <span
                            key={eq}
                            className="text-[11px] px-2 py-0.5 rounded-lg bg-[#F5FAFA] text-[#08324A]/75 border border-[#0E7C86]/10"
                          >
                            {eq}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 pt-2">
                    <div className="flex items-center justify-between text-xs text-[#08324A]/80 tabular-nums">
                      <span>
                        {alloc.quotasSold} / {alloc.quotaLimit} {t.phase2.publicTanks.soldLabel}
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
                        style={{ width: `${resPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Purchase / Reserve Box */}
      <section className="bg-white rounded-3xl p-6 sm:p-8 border border-[#0E7C86]/15 shadow-sm space-y-5">
        <h2 className="font-display text-xl font-bold text-[#08324A]">
          {t.phase2.investorInvest.buyTitle}
        </h2>

        {programClosed ? (
          <div className="rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/35 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
            <p className="text-sm font-medium text-[#08324A]">
              {t.phase2.publicTanks.programClosedBanner}
            </p>
          </div>
        ) : !isApproved ? (
          <div className="rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/35 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
            <p className="text-sm font-medium text-[#08324A]">
              {t.phase2.investorInvest.blockedPending}
            </p>
          </div>
        ) : (
          <>
            {errorMsg && (
              <div className="rounded-2xl bg-[#E85D4A]/10 border border-[#E85D4A]/30 p-3.5 text-sm text-[#E85D4A]">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium text-[#08324A] mb-1.5">
                  {t.phase2.investorInvest.selectTank}
                </label>
                <select
                  value={selectedTankId}
                  onChange={(e) => {
                    setSelectedTankId(e.target.value);
                    setQuantity(1);
                  }}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/20 bg-[#F5FAFA] text-sm text-[#08324A]"
                >
                  {allocations.map((a) => {
                    const avail = Math.max(0, a.quotaLimit - a.quotasSold - a.quotasReserved);
                    return (
                      <option key={a.tankId} value={a.tankId} disabled={avail === 0}>
                        {tanksMap[a.tankId]?.name || a.tankId} ({avail}{' '}
                        {avail === 0 ? t.phase2.publicTanks.soldOutLabel : 'disp.'})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#08324A] mb-1.5">
                  {t.phase2.investorInvest.quantity}
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={clampedQty <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="w-10 h-10 rounded-xl border border-[#0E7C86]/20 flex items-center justify-center text-[#08324A] disabled:opacity-40 cursor-pointer"
                    aria-label="Minus"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, maxSelectable)}
                    value={clampedQty}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 1;
                      setQuantity(Math.min(Math.max(1, val), Math.max(1, maxSelectable)));
                    }}
                    className="w-24 text-center px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-[#F5FAFA] font-display font-bold text-[#08324A] tabular-nums"
                  />
                  <button
                    type="button"
                    disabled={clampedQty >= maxSelectable}
                    onClick={() => setQuantity((q) => Math.min(maxSelectable, q + 1))}
                    className="w-10 h-10 rounded-xl border border-[#0E7C86]/20 flex items-center justify-center text-[#08324A] disabled:opacity-40 cursor-pointer"
                    aria-label="Plus"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-[#08324A]/65 mt-1.5 tabular-nums">
                  {t.phase2.investorInvest.maxAllowedHint}: {selectedAvailable} /{' '}
                  {investorRemainingLimit}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-sm font-medium text-[#08324A]">
                {t.phase2.investorInvest.amountDue}
              </span>
              <div className="text-right">
                <p className="font-display text-2xl font-bold text-[#08324A] tabular-nums">
                  US$ {totalAmountUsd.toLocaleString('en-US')}
                </p>
                <p className="text-xs text-[#08324A]/65 tabular-nums">
                  ≈ Gs {Math.round(totalAmountUsd * settings.usdToPyg).toLocaleString('es-PY')} · R${' '}
                  {(totalAmountUsd * settings.usdToBrl).toFixed(2)}
                </p>
              </div>
            </div>

            {/* Terms Acceptance */}
            <div className="space-y-2">
              {termAcceptance ? (
                <div className="flex items-center justify-between text-xs text-[#2BB673] font-medium bg-[#2BB673]/10 px-4 py-2.5 rounded-xl">
                  <span className="inline-flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    {t.phase2.investorInvest.acceptTermsLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTermsModalOpen(true)}
                    className="underline text-[#0E7C86] cursor-pointer"
                  >
                    {t.phase2.investorInvest.readTermsBtn}
                  </button>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FFF6E6]/70 border border-[#F28C28]/25 rounded-xl p-3.5">
                  <label className="flex items-start gap-2.5 text-sm text-[#08324A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptTermsChecked}
                      onChange={(e) => setAcceptTermsChecked(e.target.checked)}
                      className="mt-1 rounded border-[#0E7C86]/40"
                    />
                    <span>{t.phase2.investorInvest.acceptTermsLabel}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setTermsModalOpen(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E7C86] hover:underline shrink-0 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {t.phase2.investorInvest.readTermsBtn}
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!canReserve || submitting}
              onClick={handleReserve}
              className="w-full sm:w-auto px-7 py-3.5 rounded-xl bg-[#F28C28] text-white font-semibold text-sm hover:bg-[#dc7a1a] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {submitting
                ? t.phase2.investorInvest.creatingOrderLabel
                : t.phase2.investorInvest.reserveBtn}
            </button>
          </>
        )}
      </section>

      {/* Terms Modal */}
      {termsModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-[#0E7C86]/10 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#08324A]">
                {t.phase2.adminCycles.termsTitle}
              </h3>
              <button
                type="button"
                onClick={() => setTermsModalOpen(false)}
                className="p-1.5 rounded-lg text-[#08324A]/60 hover:bg-[#F5FAFA] cursor-pointer"
                aria-label={t.common.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto text-sm text-[#08324A]/85 whitespace-pre-wrap leading-relaxed">
              {cycle.termsText}
            </div>
            <div className="px-6 py-4 border-t border-[#0E7C86]/10 flex justify-end gap-3">
              {!termAcceptance && (
                <button
                  type="button"
                  onClick={() => {
                    setAcceptTermsChecked(true);
                    setTermsModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0E7C86] text-white text-xs font-semibold cursor-pointer"
                >
                  {t.common.confirm}
                </button>
              )}
              <button
                type="button"
                onClick={() => setTermsModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#0E7C86]/20 text-xs font-semibold text-[#08324A] cursor-pointer"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
