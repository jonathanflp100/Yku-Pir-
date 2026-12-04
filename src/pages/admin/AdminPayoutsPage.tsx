import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileDown,
  Lock,
  Plus,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import type {
  Cycle,
  CycleAdvance,
  CycleTankAllocation,
  Expense,
  ExpenseCategory,
  Holding,
  Payout,
  PayoutItem,
  RecoveryCredit,
  Sale,
  Tank,
  UserProfile,
} from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { listCycles, listCycleTanks } from '@/src/services/firebase/cycles';
import { listTanks } from '@/src/services/firebase/tanks';
import {
  listExpenseCategories,
  listExpensesForAdmin,
  listSalesForAdmin,
} from '@/src/services/firebase/finance';
import { listHoldingsByCycleForAdmin } from '@/src/services/firebase/quotas';
import { listUsersForAdmin } from '@/src/services/firebase/users';
import {
  closeCycleByAdmin,
  createPayoutWithItems,
  listPayoutItemsForAdmin,
  listPayoutsForAdmin,
  markPayoutItemPaid,
} from '@/src/services/firebase/payouts';
import { listOpenRecoveryCreditsForAdmin } from '@/src/services/firebase/recovery';
import { listCycleAdvancesForAdmin } from '@/src/services/firebase/units';
import {
  buildCycleFinancialBreakdown,
  buildProportionalPayoutDistribution,
  calculateAvailableForPartialPayout,
  calculateRealizedCycleOutcome,
  suggestRecoveryAllocations,
} from '@/src/utils/calculations';
import { exportCycleClosingPdf } from '@/src/utils/pdfExport';

export function AdminPayoutsPage() {
  const { firebaseUser } = useAuth();
  const { t } = useI18n();

  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState('');
  const [selectedTankScope, setSelectedTankScope] = useState(''); // '' = whole cycle
  const [tanksMap, setTanksMap] = useState<Record<string, Tank>>({});
  const [usersMap, setUsersMap] = useState<Record<string, UserProfile>>({});
  const [categoriesMap, setCategoriesMap] = useState<Record<string, ExpenseCategory>>({});

  const [allocations, setAllocations] = useState<CycleTankAllocation[]>([]);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [cycleAdvances, setCycleAdvances] = useState<CycleAdvance[]>([]);
  const [payoutItemsMap, setPayoutItemsMap] = useState<Record<string, PayoutItem[]>>({});
  const [openRecoveryCredits, setOpenRecoveryCredits] = useState<RecoveryCredit[]>([]);
  const [recoveryOverrideUsd, setRecoveryOverrideUsd] = useState<Record<string, number>>({});
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);

  const [minReservePct, setMinReservePct] = useState(5);
  const [payoutAmountUsd, setPayoutAmountUsd] = useState(0);
  const [payoutDate, setPayoutDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payoutNote, setPayoutNote] = useState('');
  const [proofFilesByKey, setProofFilesByKey] = useState<Record<string, File>>({});

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([listCycles(), listTanks(), listExpenseCategories(), listUsersForAdmin()])
      .then(([cList, tList, catList, uList]) => {
        if (!active) return;
        setCycles(cList);
        setTanksMap(Object.fromEntries(tList.filter((tk) => tk.id).map((tk) => [tk.id!, tk])));
        setCategoriesMap(Object.fromEntries(catList.filter((c) => c.id).map((c) => [c.id!, c])));
        setUsersMap(Object.fromEntries(uList.map((u) => [u.uid, u])));
        if (cList.length > 0) {
          const preferred = cList.find((c) => c.status === 'andamento') || cList[0];
          setSelectedCycleId(preferred.id || '');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadCyclePayoutData = async (cycleId: string) => {
    if (!cycleId) return;
    setErrorMsg(null);
    try {
      const [cycleList, allocList, holdList, expList, saleList, payoutList, advList, recCredits] =
        await Promise.all([
          listCycles(),
          listCycleTanks(cycleId),
          listHoldingsByCycleForAdmin(cycleId),
          listExpensesForAdmin(cycleId),
          listSalesForAdmin(cycleId),
          listPayoutsForAdmin(cycleId),
          listCycleAdvancesForAdmin(cycleId),
          listOpenRecoveryCreditsForAdmin().catch(() => [] as RecoveryCredit[]),
        ]);
      setCycles(cycleList);
      setAllocations(allocList);
      setHoldings(holdList);
      setExpenses(expList);
      setSales(saleList);
      setPayouts(payoutList);
      setCycleAdvances(advList);
      setOpenRecoveryCredits(recCredits);
      setRecoveryOverrideUsd({});

      const itemsEntries = await Promise.all(
        payoutList
          .filter((p) => p.id)
          .map(async (p) => [p.id!, await listPayoutItemsForAdmin(p.id!)] as const)
      );
      setPayoutItemsMap(Object.fromEntries(itemsEntries));
    } catch {
      setErrorMsg(t.common.genericError);
    }
  };

  useEffect(() => {
    if (selectedCycleId) {
      void loadCyclePayoutData(selectedCycleId);
    }
  }, [selectedCycleId]);

  const selectedCycle = useMemo(
    () => cycles.find((c) => c.id === selectedCycleId) || null,
    [cycles, selectedCycleId]
  );

  const soldQuotasCycle = useMemo(
    () => allocations.reduce((a, b) => a + b.quotasSold, 0),
    [allocations]
  );

  const raisedUsd = useMemo(
    () => (selectedCycle ? soldQuotasCycle * selectedCycle.quotaPriceUsd : 0),
    [soldQuotasCycle, selectedCycle]
  );

  const breakdown = useMemo(
    () =>
      buildCycleFinancialBreakdown({
        allocations,
        tanksMap,
        allocationRule: selectedCycle?.allocationRule || 'por_cotas',
        manualAllocation: selectedCycle?.manualAllocation,
        expenses,
        sales,
        categoriesMap,
      }),
    [allocations, tanksMap, selectedCycle, expenses, sales, categoriesMap]
  );

  const realizedOutcome = useMemo(() => {
    if (!selectedCycle) {
      return {
        raisedUsd: 0,
        revenueUsd: 0,
        kgSold: 0,
        totalCycleExpensesUsd: 0,
        netProfitUsd: 0,
        investorsTotalUsd: 0,
        companyTotalUsd: 0,
        valuePerQuotaUsd: 0,
        returnRatio: 0,
      };
    }
    return calculateRealizedCycleOutcome({
      model: selectedCycle.model,
      raisedUsd,
      soldQuotas: soldQuotasCycle,
      revenueUsd: breakdown.totalSalesUsd,
      kgSold: breakdown.totalKgSold,
      totalCycleExpensesUsd: breakdown.totalCycleExpensesUsd,
      companyShare: selectedCycle.companyShare,
      structureFeeUsdPerKg: selectedCycle.structureFeeUsdPerKg,
    });
  }, [selectedCycle, raisedUsd, soldQuotasCycle, breakdown]);

  const payoutsAlreadyMadeUsd = useMemo(
    () => payouts.reduce((acc, p) => acc + p.totalUsd, 0),
    [payouts]
  );

  const cycleAdvancesUsd = useMemo(
    () => cycleAdvances.reduce((acc, a) => acc + a.amountUsd, 0),
    [cycleAdvances]
  );

  const availableInfo = useMemo(
    () =>
      calculateAvailableForPartialPayout({
        salesReceivedUsd: breakdown.totalSalesUsd,
        expensesLaunchedUsd: breakdown.totalCashExpensesUsd,
        companyShareOwedUsd: realizedOutcome.companyTotalUsd,
        payoutsAlreadyMadeUsd,
        cycleAdvancesUsd,
        reservePct: minReservePct,
      }),
    [breakdown, realizedOutcome.companyTotalUsd, payoutsAlreadyMadeUsd, cycleAdvancesUsd, minReservePct]
  );

  // Aggregate previously returned capital by userId across existing payouts
  const returnedCapitalByUser = useMemo(() => {
    const map: Record<string, number> = {};
    for (const items of Object.values(payoutItemsMap)) {
      for (const it of items) {
        map[it.userId] = (map[it.userId] || 0) + (it.capitalUsd || 0);
      }
    }
    return map;
  }, [payoutItemsMap]);

  // Group holdings by userId (optionally filtered by selectedTankScope)
  const scopedInvestorsInput = useMemo(() => {
    const scopedHoldings = selectedTankScope
      ? holdings.filter((h) => h.tankId === selectedTankScope)
      : holdings;

    const byUser: Record<string, { quotas: number; investedUsd: number }> = {};
    for (const h of scopedHoldings) {
      if (!byUser[h.userId]) byUser[h.userId] = { quotas: 0, investedUsd: 0 };
      byUser[h.userId].quotas += h.quotas;
      byUser[h.userId].investedUsd += h.amountUsd;
    }

    return Object.entries(byUser).map(([userId, val]) => ({
      userId,
      quotas: val.quotas,
      investedUsd: val.investedUsd,
      previouslyReturnedCapitalUsd: returnedCapitalByUser[userId] || 0,
    }));
  }, [holdings, selectedTankScope, returnedCapitalByUser]);

  const scopeSoldQuotas = useMemo(() => {
    if (!selectedTankScope) return soldQuotasCycle;
    return allocations.find((a) => a.tankId === selectedTankScope)?.quotasSold || 0;
  }, [selectedTankScope, allocations, soldQuotasCycle]);

  const registeredQuotas = useMemo(
    () => scopedInvestorsInput.reduce((a, b) => a + b.quotas, 0),
    [scopedInvestorsInput]
  );

  const computeProportionalItems = (totalAmountUsd: number) => {
    if (scopedInvestorsInput.length === 0 || totalAmountUsd <= 0) return [];
    const effectiveRatio =
      scopeSoldQuotas > registeredQuotas && registeredQuotas > 0
        ? registeredQuotas / scopeSoldQuotas
        : 1;
    const targetForRegisteredUsd = Number((totalAmountUsd * effectiveRatio).toFixed(2));
    return buildProportionalPayoutDistribution(targetForRegisteredUsd, scopedInvestorsInput);
  };

  const previewDistribution = useMemo(
    () => computeProportionalItems(payoutAmountUsd),
    [payoutAmountUsd, scopedInvestorsInput, scopeSoldQuotas, registeredQuotas]
  );

  const exceedsAvailable = payoutAmountUsd > availableInfo.availableUsd;
  const isCycleClosedOrPaid =
    selectedCycle?.status === 'fechamento' || selectedCycle?.status === 'pago';

  const handleCreatePartialPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedCycleId || !selectedCycle || isCycleClosedOrPaid) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (payoutAmountUsd <= 0) {
      setErrorMsg(t.common.requiredField);
      return;
    }
    if (exceedsAvailable) {
      setErrorMsg(
        t.phase3.adminPayouts.overLimitError.replace(
          '{available}',
          `US$ ${availableInfo.availableUsd.toFixed(2)}`
        )
      );
      return;
    }

    setBusy(true);
    try {
      const items = computeProportionalItems(payoutAmountUsd);
      await createPayoutWithItems({
        cycleId: selectedCycleId,
        tankId: selectedTankScope || null,
        type: 'parcial',
        totalUsd: payoutAmountUsd,
        date: payoutDate,
        note: payoutNote,
        createdBy: firebaseUser.uid,
        items,
      });
      setPayoutAmountUsd(0);
      setPayoutNote('');
      await loadCyclePayoutData(selectedCycleId);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleMarkItemPaid = async (payoutId: string, userId: string) => {
    if (!selectedCycle) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const proofFile = proofFilesByKey[`${payoutId}_${userId}`];
      await markPayoutItemPaid({
        payoutId,
        cycleId: selectedCycleId,
        cycleName: selectedCycle.name,
        userId,
        proofFile,
      });
      await loadCyclePayoutData(selectedCycleId);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const partialPaidTotal = useMemo(
    () => payouts.filter((p) => p.type === 'parcial').reduce((a, b) => a + b.totalUsd, 0),
    [payouts]
  );

  const closingFinalPayoutUsd = Math.max(
    0,
    Number((realizedOutcome.investorsTotalUsd - partialPaidTotal).toFixed(2))
  );

  const suggestedRecovery = useMemo(
    () =>
      suggestRecoveryAllocations(
        realizedOutcome.companyTotalUsd,
        openRecoveryCredits
          .filter((c) => Boolean(c.id))
          .map((c) => ({
            id: c.id!,
            userId: c.userId,
            originCycleId: c.originCycleId,
            originCycleName: c.originCycleName,
            amountUsd: c.amountUsd,
            paidUsd: c.paidUsd,
            createdAtMs: c.createdAt?.toMillis?.() ?? 0,
          }))
      ),
    [realizedOutcome.companyTotalUsd, openRecoveryCredits]
  );

  const effectiveRecoveryAllocations = useMemo(() => {
    const suggestedMap = new Map(suggestedRecovery.allocations.map((a) => [a.creditId, a.applyUsd]));
    let budgetLeft = Math.max(0, realizedOutcome.companyTotalUsd);
    return openRecoveryCredits
      .filter((c) => Boolean(c.id))
      .map((c) => {
        const creditId = c.id!;
        const owed = Number(Math.max(0, c.amountUsd - c.paidUsd).toFixed(2));
        const requested =
          recoveryOverrideUsd[creditId] !== undefined
            ? Math.max(0, Number(recoveryOverrideUsd[creditId]) || 0)
            : suggestedMap.get(creditId) ?? 0;
        const applyUsd = Number(Math.min(owed, requested, budgetLeft).toFixed(2));
        budgetLeft = Number(Math.max(0, budgetLeft - applyUsd).toFixed(2));
        return {
          credit: c,
          owedUsd: owed,
          applyUsd,
        };
      });
  }, [openRecoveryCredits, recoveryOverrideUsd, suggestedRecovery, realizedOutcome.companyTotalUsd]);

  const totalAllocatedToRecoveryUsd = useMemo(
    () =>
      Number(
        effectiveRecoveryAllocations.reduce((sum, item) => sum + item.applyUsd, 0).toFixed(2)
      ),
    [effectiveRecoveryAllocations]
  );

  const companyLeftoverToLedgerUsd = Number(
    Math.max(0, realizedOutcome.companyTotalUsd - totalAllocatedToRecoveryUsd).toFixed(2)
  );

  const handleCloseCycle = async () => {
    if (!firebaseUser || !selectedCycle || isCycleClosedOrPaid) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      // Final closing distribution over entire cycle holdings
      const byUserAll: Record<string, { quotas: number; investedUsd: number }> = {};
      for (const h of holdings) {
        if (!byUserAll[h.userId]) byUserAll[h.userId] = { quotas: 0, investedUsd: 0 };
        byUserAll[h.userId].quotas += h.quotas;
        byUserAll[h.userId].investedUsd += h.amountUsd;
      }
      const allInvestorsInput = Object.entries(byUserAll).map(([userId, val]) => ({
        userId,
        quotas: val.quotas,
        investedUsd: val.investedUsd,
        previouslyReturnedCapitalUsd: returnedCapitalByUser[userId] || 0,
      }));
      const totalReg = allInvestorsInput.reduce((a, b) => a + b.quotas, 0);
      const ratio =
        soldQuotasCycle > totalReg && totalReg > 0 ? totalReg / soldQuotasCycle : 1;
      const finalItems = buildProportionalPayoutDistribution(
        Number((closingFinalPayoutUsd * ratio).toFixed(2)),
        allInvestorsInput
      );

      // Compute total realized payout per investor (existing partials + final closing item)
      const receivedByUser: Record<string, number> = {};
      for (const items of Object.values(payoutItemsMap)) {
        for (const it of items) {
          receivedByUser[it.userId] = (receivedByUser[it.userId] || 0) + (it.amountUsd || 0);
        }
      }
      for (const fi of finalItems) {
        receivedByUser[fi.userId] = (receivedByUser[fi.userId] || 0) + (fi.amountUsd || 0);
      }

      const investorOutcomes = Object.entries(byUserAll).map(([userId, val]) => ({
        userId,
        investedUsd: val.investedUsd,
        receivedUsd: Number((receivedByUser[userId] || 0).toFixed(2)),
      }));

      const recoveryAllocations = effectiveRecoveryAllocations
        .filter((item) => item.applyUsd > 0 && item.credit.id)
        .map((item) => ({
          creditId: item.credit.id!,
          applyUsd: item.applyUsd,
        }));

      const returnPct = Number((realizedOutcome.returnRatio * 100).toFixed(2));

      await closeCycleByAdmin({
        cycleId: selectedCycle.id!,
        cycleName: selectedCycle.name,
        closingSummary: {
          closedBy: firebaseUser.uid,
          raisedUsd,
          totalSalesUsd: breakdown.totalSalesUsd,
          totalKgSold: breakdown.totalKgSold,
          totalExpensesUsd: breakdown.totalCycleExpensesUsd,
          totalUnamortizedUsd: breakdown.totalUnamortizedUsd,
          investorsTotalUsd: realizedOutcome.investorsTotalUsd,
          companyTotalUsd: realizedOutcome.companyTotalUsd,
          partialPaidUsd: partialPaidTotal,
          finalPayoutUsd: closingFinalPayoutUsd,
          returnPct,
          tankSummaries: breakdown.tankSummaries,
        },
        finalItems,
        closedBy: firebaseUser.uid,
        date: payoutDate,
        investorOutcomes,
        recoveryAllocations,
      });
      setCloseConfirmOpen(false);
      await loadCyclePayoutData(selectedCycle.id!);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!selectedCycle) return;
    exportCycleClosingPdf({
      cycle: selectedCycle,
      tanksMap,
      categoriesMap,
      expenses,
      sales,
      tankSummaries: breakdown.tankSummaries,
      raisedUsd,
      totalSalesUsd: breakdown.totalSalesUsd,
      totalCycleExpensesUsd: breakdown.totalCycleExpensesUsd,
      investorsTotalUsd: realizedOutcome.investorsTotalUsd,
      companyTotalUsd: realizedOutcome.companyTotalUsd,
      partialPaidUsd: partialPaidTotal,
      finalPayoutUsd: selectedCycle.closing?.finalPayoutUsd ?? closingFinalPayoutUsd,
    });
  };

  if (loading) {
    return (
      <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#08324A]/65 border border-[#0E7C86]/10">
        {t.common.loading}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
            {t.phase3.adminPayouts.title}
          </h1>
          <p className="text-sm text-[#08324A]/70">{t.phase3.adminPayouts.subtitle}</p>
        </div>

        <div className="w-full lg:w-80 space-y-1 shrink-0">
          <label className="block text-xs font-semibold text-[#08324A]/70">
            {t.phase3.adminPayouts.cycleLabel}
          </label>
          <select
            value={selectedCycleId}
            onChange={(e) => {
              setSelectedCycleId(e.target.value);
              setSelectedTankScope('');
            }}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-white text-sm font-medium text-[#08324A]"
          >
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({t.phase2.cycleStatus[c.status]})
              </option>
            ))}
          </select>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-[#2BB673]/10 border border-[#2BB673]/25 text-sm text-[#2BB673] font-medium">
          {successMsg}
        </div>
      )}

      {/* Partial Payout Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Available Cash Formula Card */}
        <div className="lg:col-span-5 bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase3.adminPayouts.availableFormulaTitle}
          </h2>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]/70">
              {t.phase3.adminPayouts.minReservePctLabel}
            </label>
            <input
              type="number"
              min={0}
              max={50}
              step="1"
              value={minReservePct}
              onChange={(e) =>
                setMinReservePct(Math.max(0, Math.min(50, Number(e.target.value) || 0)))
              }
              className="w-28 px-3 py-1.5 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
            />
          </div>

          <div className="space-y-2.5 text-sm tabular-nums pt-2 border-t border-[#0E7C86]/10">
            <div className="flex justify-between">
              <span className="text-[#08324A]/75">+ {t.phase3.adminPayouts.formulaSales}</span>
              <span className="font-semibold text-[#2BB673]">
                US$ {availableInfo.salesReceivedUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
            {cycleAdvancesUsd > 0 && (
              <div className="flex justify-between">
                <span className="text-[#08324A]/75">+ {t.phase5.financeReports.advanceLabel}</span>
                <span className="font-semibold text-[#2BB673]">
                  US$ {cycleAdvancesUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-[#08324A]/75">− {t.phase3.adminPayouts.formulaExpenses}</span>
              <span className="font-semibold text-[#E85D4A]">
                US$ {availableInfo.expensesLaunchedUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#08324A]/75">− {t.phase3.adminPayouts.formulaCompany}</span>
              <span className="font-semibold text-[#08324A]">
                US$ {availableInfo.companyShareOwedUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#08324A]/75">− {t.phase3.adminPayouts.formulaPreviousPayouts}</span>
              <span className="font-semibold text-[#08324A]">
                US$ {availableInfo.payoutsAlreadyMadeUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#08324A]/75">− {t.phase3.adminPayouts.formulaReserve} ({minReservePct}%)</span>
              <span className="font-semibold text-[#08324A]">
                US$ {availableInfo.minReserveUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="pt-2.5 border-t border-[#0E7C86]/15 flex justify-between items-center">
              <span className="font-bold text-[#08324A]">
                {t.phase3.adminPayouts.formulaAvailable}
              </span>
              <span className="font-display text-xl font-bold text-[#0E7C86]">
                US$ {availableInfo.availableUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>

        {/* Create Partial Payout Form */}
        <form
          onSubmit={handleCreatePartialPayout}
          className="lg:col-span-7 bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase3.adminPayouts.partialTitle}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.phase3.adminFinance.dateLabel}
              </label>
              <input
                type="date"
                disabled={isCycleClosedOrPaid}
                value={payoutDate}
                onChange={(e) => setPayoutDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.phase3.adminPayouts.tankScopeLabel}
              </label>
              <select
                disabled={isCycleClosedOrPaid}
                value={selectedTankScope}
                onChange={(e) => setSelectedTankScope(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              >
                <option value="">{t.phase3.adminPayouts.wholeCycleOption}</option>
                {allocations.map((a) => (
                  <option key={a.tankId} value={a.tankId}>
                    {tanksMap[a.tankId]?.name || a.tankId}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.phase3.adminPayouts.amountToPayLabel}
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                disabled={isCycleClosedOrPaid}
                value={payoutAmountUsd || ''}
                onChange={(e) => setPayoutAmountUsd(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.phase3.adminPayouts.noteLabel}
            </label>
            <input
              type="text"
              maxLength={400}
              disabled={isCycleClosedOrPaid}
              value={payoutNote}
              onChange={(e) => setPayoutNote(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
            />
          </div>

          {exceedsAvailable && (
            <div className="rounded-2xl bg-[#E85D4A]/10 border border-[#E85D4A]/30 p-3.5 flex items-start gap-2.5 text-xs text-[#E85D4A] font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {t.phase3.adminPayouts.overLimitError.replace(
                  '{available}',
                  `US$ ${availableInfo.availableUsd.toFixed(2)}`
                )}
              </span>
            </div>
          )}

          {scopeSoldQuotas > registeredQuotas && registeredQuotas > 0 && (
            <p className="text-xs text-[#08324A]/65 tabular-nums">
              {t.phase3.adminPayouts.registeredNote
                .replace('{held}', String(registeredQuotas))
                .replace('{sold}', String(scopeSoldQuotas))}
            </p>
          )}

          {payoutAmountUsd > 0 && previewDistribution.length > 0 && (
            <div className="rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/15 p-4 space-y-2">
              <p className="text-xs font-bold text-[#08324A]">
                {t.phase3.adminPayouts.previewDistributionTitle}
              </p>
              <div className="max-h-40 overflow-y-auto divide-y divide-[#0E7C86]/10 text-xs tabular-nums">
                {previewDistribution.map((row) => (
                  <div key={row.userId} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="font-medium text-[#08324A] truncate">
                      {usersMap[row.userId]?.fullName || row.userId} ({row.quotas} cotas)
                    </span>
                    <span className="text-[#08324A]/70">
                      {t.phase3.portionLabels[row.portion]} ·{' '}
                      <strong className="text-[#08324A]">US$ {row.amountUsd.toFixed(2)}</strong>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || isCycleClosedOrPaid || exceedsAvailable || payoutAmountUsd <= 0}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.phase3.adminPayouts.createPayoutBtn}
          </button>
        </form>
      </div>

      {/* Cycle Closing Card */}
      {selectedCycle && (
        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 shadow-sm space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-[#08324A]">
                {t.phase3.adminPayouts.closingTitle}
              </h2>
              <p className="text-xs sm:text-sm text-[#08324A]/70">
                {t.phase3.adminPayouts.closingSubtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#0E7C86]/30 text-xs font-semibold text-[#0E7C86] hover:bg-[#F5FAFA] cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                {t.phase3.adminPayouts.downloadClosingPdf}
              </button>
              {!isCycleClosedOrPaid && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    openRecoveryCredits.length > 0 && realizedOutcome.companyTotalUsd > 0
                      ? setCloseConfirmOpen(true)
                      : void handleCloseCycle()
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] disabled:opacity-50 cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  {t.phase3.adminPayouts.closeCycleBtn}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 text-xs sm:text-sm tabular-nums">
            <div className="rounded-2xl bg-[#F5FAFA] p-3.5">
              <span className="text-[#08324A]/65 block">Vendas reais</span>
              <strong className="font-display text-base text-[#08324A]">
                US$ {breakdown.totalSalesUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </strong>
            </div>
            <div className="rounded-2xl bg-[#F5FAFA] p-3.5">
              <span className="text-[#08324A]/65 block">Gastos no ciclo</span>
              <strong className="font-display text-base text-[#08324A]">
                US$ {breakdown.totalCycleExpensesUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </strong>
            </div>
            <div className="rounded-2xl bg-[#F5FAFA] p-3.5">
              <span className="text-[#08324A]/65 block">Total dos cotistas</span>
              <strong className="font-display text-base text-[#0E7C86]">
                US$ {realizedOutcome.investorsTotalUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </strong>
            </div>
            <div className="rounded-2xl bg-[#F5FAFA] p-3.5">
              <span className="text-[#08324A]/65 block">Parciais já lançados</span>
              <strong className="font-display text-base text-[#08324A]">
                US$ {partialPaidTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </strong>
            </div>
            <div className="rounded-2xl bg-[#0E7C86]/10 p-3.5">
              <span className="text-[#0E7C86] font-semibold block">Saldo final a pagar</span>
              <strong className="font-display text-base text-[#08324A]">
                US$ {closingFinalPayoutUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </strong>
            </div>
          </div>

          {!isCycleClosedOrPaid &&
            openRecoveryCredits.length > 0 &&
            realizedOutcome.companyTotalUsd > 0 && (
              <div className="rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/35 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#08324A]">
                    <Wallet className="w-4 h-4 text-[#F28C28] shrink-0" />
                    <span className="text-xs sm:text-sm font-bold">
                      Prioridade: Recuperação de Ciclos Anteriores (parte da empresa)
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-[#08324A] tabular-nums">
                    Parte da empresa disponível: US$ {realizedOutcome.companyTotalUsd.toFixed(2)}
                  </span>
                </div>
                <p className="text-xs text-[#08324A]/75 leading-relaxed">
                  A parte dos cotistas deste ciclo nunca é reduzida. A empresa pode destinar sua
                  própria parcela (do mais antigo para o mais novo) para abater saldos a recuperar
                  antes de enviar o excedente ao Caixa da Empresa.
                </p>

                <div className="space-y-2">
                  {effectiveRecoveryAllocations.map(({ credit, owedUsd, applyUsd }) => (
                    <div
                      key={credit.id}
                      className="bg-white rounded-xl p-3 border border-[#F28C28]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-semibold text-[#08324A]">
                          {usersMap[credit.userId]?.fullName || credit.userId}
                        </p>
                        <p className="text-[#08324A]/65 tabular-nums">
                          {credit.originCycleName} · Saldo em aberto: US$ {owedUsd.toFixed(2)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="text-[11px] text-[#08324A]/70">Aplicar (US$)</label>
                        <input
                          type="number"
                          min={0}
                          max={Math.min(owedUsd, realizedOutcome.companyTotalUsd)}
                          step="0.01"
                          value={applyUsd}
                          onChange={(e) => {
                            if (!credit.id) return;
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setRecoveryOverrideUsd((prev) => ({ ...prev, [credit.id!]: val }));
                          }}
                          className="w-28 px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/25 text-xs text-right tabular-nums"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs font-semibold text-[#08324A] tabular-nums">
                  <span>
                    Aplicado em recuperação: US$ {totalAllocatedToRecoveryUsd.toFixed(2)}
                  </span>
                  <span>
                    Saldo restante para Caixa da Empresa: US$ {companyLeftoverToLedgerUsd.toFixed(2)}
                  </span>
                </div>
              </div>
            )}

          {selectedCycle.status === 'pago' && (
            <div className="rounded-2xl bg-[#2BB673]/10 border border-[#2BB673]/25 p-3.5 flex items-center gap-2 text-xs font-semibold text-[#2BB673]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{t.phase3.adminPayouts.cyclePaidDone}</span>
            </div>
          )}
        </div>
      )}

      {closeConfirmOpen && selectedCycle && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#08324A]">
                Confirmar fechamento e recuperação
              </h3>
              <button
                type="button"
                onClick={() => setCloseConfirmOpen(false)}
                className="p-1.5 rounded-lg text-[#08324A]/60 hover:bg-[#F5FAFA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#08324A]/75 leading-relaxed">
              Ao fechar <strong>{selectedCycle.name}</strong>, serão destinados{' '}
              <strong>US$ {totalAllocatedToRecoveryUsd.toFixed(2)}</strong> da parte da empresa para
              abater saldos a recuperar de ciclos anteriores e{' '}
              <strong>US$ {companyLeftoverToLedgerUsd.toFixed(2)}</strong> para o Caixa da Empresa.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setCloseConfirmOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#08324A]/20 text-xs font-semibold text-[#08324A] cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCloseCycle()}
                className="px-4 py-2 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] disabled:opacity-50 cursor-pointer"
              >
                Confirmar fechamento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Payouts History + Item Confirmation */}
      <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
        <h2 className="font-display text-lg font-bold text-[#08324A]">
          {t.phase3.adminPayouts.payoutsHistoryTitle} ({payouts.length})
        </h2>

        {payouts.length === 0 ? (
          <p className="text-sm text-[#08324A]/60">{t.phase3.investorTabs.noPayoutsYet}</p>
        ) : (
          <div className="space-y-4">
            {payouts.map((p) => {
              const items = p.id ? payoutItemsMap[p.id] || [] : [];
              return (
                <div key={p.id} className="rounded-2xl border border-[#0E7C86]/15 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-bold uppercase text-[#0E7C86]">{p.type}</span>
                        <span className="text-[#08324A]/40">·</span>
                        <span className="tabular-nums text-[#08324A]/70">{p.date}</span>
                        <span className="text-[#08324A]/40">·</span>
                        <span
                          className={`font-semibold ${
                            p.status === 'pago' ? 'text-[#2BB673]' : 'text-[#F28C28]'
                          }`}
                        >
                          {p.status === 'pago'
                            ? t.phase3.adminPayouts.statusPaid
                            : t.phase3.adminPayouts.statusPending}
                        </span>
                      </div>
                      {p.note && <p className="text-xs text-[#08324A]/80 mt-1">{p.note}</p>}
                    </div>
                    <strong className="font-display text-lg text-[#08324A] tabular-nums">
                      US$ {p.totalUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </strong>
                  </div>

                  {items.length > 0 && (
                    <div className="divide-y divide-[#0E7C86]/10 border-t border-[#0E7C86]/10 pt-2">
                      {items.map((it) => {
                        const key = `${p.id}_${it.userId}`;
                        return (
                          <div
                            key={it.userId}
                            className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div className="space-y-0.5">
                              <span className="font-semibold text-[#08324A]">
                                {usersMap[it.userId]?.fullName || it.userId}
                              </span>
                              <p className="text-[#08324A]/65 tabular-nums">
                                {it.quotas} cotas · {t.phase3.portionLabels[it.portion]} ·{' '}
                                <strong>US$ {it.amountUsd.toFixed(2)}</strong>
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {it.proofUrl && (
                                <a
                                  href={it.proofUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#0E7C86]/20 text-[#0E7C86] font-semibold"
                                >
                                  {t.phase3.investorTabs.viewProof}
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}

                              {it.status === 'pago' ? (
                                <span className="inline-flex items-center gap-1 text-[#2BB673] font-semibold">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {t.phase3.adminPayouts.statusPaid}
                                </span>
                              ) : (
                                <>
                                  <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-dashed border-[#0E7C86]/35 text-[#0E7C86] cursor-pointer">
                                    <Upload className="w-3 h-3" />
                                    <span className="max-w-[140px] truncate">
                                      {proofFilesByKey[key]?.name || t.phase3.adminPayouts.uploadProofPrompt}
                                    </span>
                                    <input
                                      type="file"
                                      accept="image/*,.pdf"
                                      className="hidden"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) {
                                          setProofFilesByKey((prev) => ({ ...prev, [key]: file }));
                                        }
                                      }}
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => p.id && handleMarkItemPaid(p.id, it.userId)}
                                    className="px-3 py-1.5 rounded-lg bg-[#2BB673] text-white font-semibold hover:bg-[#239c61] disabled:opacity-50 cursor-pointer"
                                  >
                                    {t.phase3.adminPayouts.markPaidBtn}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
