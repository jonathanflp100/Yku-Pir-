import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Download,
  Edit3,
  ExternalLink,
  Info,
  Lock,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AllocationRule,
  CurrencyCode,
  Cycle,
  CycleTankAllocation,
  Expense,
  ExpenseCategory,
  GlobalSettings,
  Payout,
  Sale,
  Tank,
} from '@/src/types';
import { DEFAULT_GLOBAL_SETTINGS } from '@/src/data/phase2Demo';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { listCycles, listCycleTanks, updateCycleAllocationRule } from '@/src/services/firebase/cycles';
import { listTanks } from '@/src/services/firebase/tanks';
import { getGlobalSettings } from '@/src/services/firebase/settings';
import {
  createExpense,
  createSale,
  deleteExpense,
  deleteSale,
  listExpenseCategories,
  listExpensesForAdmin,
  listSalesForAdmin,
  updateExpense,
  updateSale,
  uploadExpenseReceipt,
  uploadSaleInvoice,
} from '@/src/services/firebase/finance';
import { listPayoutsForAdmin } from '@/src/services/firebase/payouts';
import { listAllHoldingsForAdmin } from '@/src/services/firebase/quotas';
import { listCompanyLedger, listEggProduction } from '@/src/services/firebase/units';
import {
  buildCycleFinancialBreakdown,
  calculateCompanyLedgerSummary,
  convertCurrencyToUsd,
  getExpenseAmortization,
  INTERNAL_UNIT_BLOCK_MSG,
} from '@/src/utils/calculations';
import { exportFarmConsolidatedReportPdf, exportRowsToCsv } from '@/src/utils/pdfExport';

function matchBudgetCategoryKey(label: string): string {
  const norm = label.toLowerCase();
  if (norm.includes('alevin')) return 'alevinos';
  if (norm.includes('raç') || norm.includes('rac') || norm.includes('alimento')) return 'racao';
  if (norm.includes('funcion') || norm.includes('pessoal') || norm.includes('mano')) return 'funcionarios';
  if (norm.includes('arrenda')) return 'arrendamento';
  if (norm.includes('energ') || norm.includes('oxig') || norm.includes('combust')) return 'energia';
  if (norm.includes('manut')) return 'manutencao';
  if (norm.includes('medic') || norm.includes('água') || norm.includes('agua')) return 'medicamentos';
  if (norm.includes('despesca') || norm.includes('gelo')) return 'despesca';
  if (norm.includes('equip')) return 'equipamentos';
  return norm;
}

export function AdminFinancePage() {
  const { firebaseUser } = useAuth();
  const { t } = useI18n();

  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState<string>('');
  const [tanksMap, setTanksMap] = useState<Record<string, Tank>>({});
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_GLOBAL_SETTINGS);

  const [allocations, setAllocations] = useState<CycleTankAllocation[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);

  const [activeTab, setActiveTab] = useState<'dashboard' | 'entries'>('dashboard');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Rateio rule controls
  const [ruleDraft, setRuleDraft] = useState<AllocationRule>('por_cotas');
  const [manualDraft, setManualDraft] = useState<Record<string, number>>({});

  // Quick Expense Form
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expTankId, setExpTankId] = useState<string>('');
  const [expCategoryId, setExpCategoryId] = useState<string>('racao');
  const [expDesc, setExpDesc] = useState('');
  const [expCurrency, setExpCurrency] = useState<CurrencyCode>('USD');
  const [expAmount, setExpAmount] = useState<number>(0);
  const [expFile, setExpFile] = useState<File | null>(null);
  const [expReceiptUrl, setExpReceiptUrl] = useState<string>('');
  const [expReceiptFileName, setExpReceiptFileName] = useState<string>('');

  // Quick Sale Form
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [saleDate, setSaleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saleTankId, setSaleTankId] = useState<string>('');
  const [saleBuyerName, setSaleBuyerName] = useState('');
  const [saleKg, setSaleKg] = useState<number>(0);
  const [salePricePerKg, setSalePricePerKg] = useState<number>(2.4);
  const [saleCurrency, setSaleCurrency] = useState<CurrencyCode>('USD');
  const [saleFile, setSaleFile] = useState<File | null>(null);
  const [saleInvoiceUrl, setSaleInvoiceUrl] = useState<string>('');
  const [saleInvoiceFileName, setSaleInvoiceFileName] = useState<string>('');

  // Filters & 2-click delete confirm
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTank, setFilterTank] = useState<'all' | 'general' | string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expPage, setExpPage] = useState(1);
  const [salePage, setSalePage] = useState(1);
  const [exportingConsolidated, setExportingConsolidated] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([listCycles(), listTanks(), listExpenseCategories(), getGlobalSettings()])
      .then(([cList, tList, catList, gSettings]) => {
        if (!active) return;
        setCycles(cList);
        setTanksMap(Object.fromEntries(tList.filter((tk) => tk.id).map((tk) => [tk.id!, tk])));
        setCategories(catList);
        setSettings(gSettings);
        if (catList.length > 0) setExpCategoryId(catList[0].id || 'racao');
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

  const loadCycleFinancials = async (cycleId: string) => {
    if (!cycleId) return;
    setErrorMsg(null);
    try {
      const [allocList, expList, saleList, payoutList] = await Promise.all([
        listCycleTanks(cycleId),
        listExpensesForAdmin(cycleId),
        listSalesForAdmin(cycleId),
        listPayoutsForAdmin(cycleId),
      ]);
      setAllocations(allocList);
      setExpenses(expList);
      setSales(saleList);
      setPayouts(payoutList);
      if (allocList.length > 0 && !saleTankId) {
        setSaleTankId(allocList[0].tankId);
      }
      const cyc = cycles.find((c) => c.id === cycleId);
      setRuleDraft(cyc?.allocationRule || 'por_cotas');
      setManualDraft(cyc?.manualAllocation || {});
    } catch {
      setErrorMsg(t.common.genericError);
    }
  };

  useEffect(() => {
    if (selectedCycleId) {
      void loadCycleFinancials(selectedCycleId);
    }
  }, [selectedCycleId]);

  const selectedCycle = useMemo(
    () => cycles.find((c) => c.id === selectedCycleId) || null,
    [cycles, selectedCycleId]
  );

  const isLocked = selectedCycle?.status === 'pago';

  const categoriesMap = useMemo(
    () => Object.fromEntries(categories.filter((c) => c.id).map((c) => [c.id!, c])),
    [categories]
  );

  const breakdown = useMemo(() => {
    return buildCycleFinancialBreakdown({
      allocations,
      tanksMap,
      allocationRule: ruleDraft,
      manualAllocation: manualDraft,
      expenses,
      sales,
      categoriesMap,
    });
  }, [allocations, tanksMap, ruleDraft, manualDraft, expenses, sales, categoriesMap]);

  const raisedUsd = useMemo(() => {
    if (!selectedCycle) return 0;
    const soldQuotas = allocations.reduce((acc, a) => acc + a.quotasSold, 0);
    return soldQuotas * selectedCycle.quotaPriceUsd;
  }, [allocations, selectedCycle]);

  const payoutsPaidTotal = useMemo(
    () => payouts.filter((p) => p.status === 'pago').reduce((acc, p) => acc + p.totalUsd, 0),
    [payouts]
  );

  const cashBalanceUsd = Number(
    (raisedUsd + breakdown.totalSalesUsd - breakdown.totalCashExpensesUsd - payoutsPaidTotal).toFixed(2)
  );

  const capitalReturnedPct =
    raisedUsd > 0 ? Math.min(100, Number(((payoutsPaidTotal / raisedUsd) * 100).toFixed(1))) : 0;

  const equipmentCycleStats = useMemo(() => {
    let cycleCost = 0;
    for (const exp of expenses) {
      const cat = categoriesMap[exp.categoryId];
      if (cat?.isInvestment) {
        cycleCost += getExpenseAmortization(exp.amountUsd, cat).cycleCostUsd;
      }
    }
    return {
      cycleCost: Number(cycleCost.toFixed(2)),
      unamortized: breakdown.totalUnamortizedUsd,
    };
  }, [expenses, categoriesMap, breakdown.totalUnamortizedUsd]);

  // Previsto x Realizado
  const budgetComparison = useMemo(() => {
    const realizedByCatId: Record<string, number> = {};
    for (const exp of expenses) {
      const { cycleCostUsd } = getExpenseAmortization(exp.amountUsd, categoriesMap[exp.categoryId]);
      realizedByCatId[exp.categoryId] = (realizedByCatId[exp.categoryId] || 0) + cycleCostUsd;
    }

    const usedCatIds = new Set<string>();
    const rows: Array<{ category: string; planned: number; realized: number; diff: number }> = [];

    for (const bi of selectedCycle?.budgetItems || []) {
      const key = matchBudgetCategoryKey(bi.category);
      const matchedCat = categories.find((c) => c.id === key);
      let realized = 0;
      if (matchedCat?.id && !usedCatIds.has(matchedCat.id)) {
        realized = realizedByCatId[matchedCat.id] || 0;
        usedCatIds.add(matchedCat.id);
      }
      rows.push({
        category: bi.category,
        planned: bi.amountUsd,
        realized: Number(realized.toFixed(2)),
        diff: Number((realized - bi.amountUsd).toFixed(2)),
      });
    }

    for (const [catId, amt] of Object.entries(realizedByCatId)) {
      if (!usedCatIds.has(catId)) {
        rows.push({
          category: categoriesMap[catId]?.name || catId,
          planned: 0,
          realized: Number(amt.toFixed(2)),
          diff: Number(amt.toFixed(2)),
        });
      }
    }
    return rows;
  }, [expenses, categoriesMap, categories, selectedCycle]);

  // Cash flow timeline for AreaChart
  const cashFlowSeries = useMemo(() => {
    const events: Array<{ date: string; inflow: number; outflow: number }> = [];
    if (selectedCycle?.startDate && raisedUsd > 0) {
      events.push({ date: selectedCycle.startDate, inflow: raisedUsd, outflow: 0 });
    }
    for (const e of expenses) {
      events.push({ date: e.date, inflow: 0, outflow: e.amountUsd });
    }
    for (const s of sales) {
      events.push({ date: s.date, inflow: s.totalUsd, outflow: 0 });
    }
    for (const p of payouts.filter((x) => x.status === 'pago')) {
      events.push({ date: p.date, inflow: 0, outflow: p.totalUsd });
    }
    events.sort((a, b) => a.date.localeCompare(b.date));

    const byDate: Record<string, { inflow: number; outflow: number }> = {};
    for (const ev of events) {
      if (!byDate[ev.date]) byDate[ev.date] = { inflow: 0, outflow: 0 };
      byDate[ev.date].inflow += ev.inflow;
      byDate[ev.date].outflow += ev.outflow;
    }

    let accIn = 0;
    let accOut = 0;
    return Object.entries(byDate)
      .sort(([d1], [d2]) => d1.localeCompare(d2))
      .map(([date, val]) => {
        accIn += val.inflow;
        accOut += val.outflow;
        return {
          date,
          entradas: Number(accIn.toFixed(2)),
          saidas: Number(accOut.toFixed(2)),
          saldo: Number((accIn - accOut).toFixed(2)),
        };
      });
  }, [selectedCycle, raisedUsd, expenses, sales, payouts]);

  const handleSaveRule = async () => {
    if (!selectedCycleId) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    if (ruleDraft === 'manual') {
      const sum = allocations.reduce((acc, a) => acc + (Number(manualDraft[a.tankId]) || 0), 0);
      if (Math.round(sum) !== 100) {
        setErrorMsg(t.phase3.allocationRules.manualSumError);
        return;
      }
    }
    setBusy(true);
    try {
      await updateCycleAllocationRule(selectedCycleId, ruleDraft, manualDraft);
      setCycles((prev) =>
        prev.map((c) =>
          c.id === selectedCycleId
            ? { ...c, allocationRule: ruleDraft, manualAllocation: manualDraft }
            : c
        )
      );
      setSuccessMsg(t.phase3.allocationRules.savedSuccess);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const resetExpenseForm = () => {
    setEditingExpenseId(null);
    setExpDesc('');
    setExpAmount(0);
    setExpFile(null);
    setExpReceiptUrl('');
    setExpReceiptFileName('');
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCycleId || !firebaseUser || isLocked) return;
    if (!expDesc.trim() || expAmount <= 0) {
      setErrorMsg(t.common.requiredField);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      let receiptUrl = expReceiptUrl;
      let receiptFileName = expReceiptFileName;
      if (expFile) {
        const up = await uploadExpenseReceipt(selectedCycleId, expFile);
        receiptUrl = up.url;
        receiptFileName = up.fileName;
      }

      const payload = {
        date: expDate,
        cycleId: selectedCycleId,
        tankId: expTankId || null,
        categoryId: expCategoryId,
        description: expDesc,
        amount: expAmount,
        currency: expCurrency,
        usdToPyg: settings.usdToPyg,
        receiptUrl,
        receiptFileName,
        createdBy: firebaseUser.uid,
      };

      if (editingExpenseId) {
        await updateExpense(editingExpenseId, payload);
      } else {
        await createExpense(payload);
      }
      resetExpenseForm();
      await loadCycleFinancials(selectedCycleId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message === INTERNAL_UNIT_BLOCK_MSG
          ? err.message
          : t.common.genericError
      );
    } finally {
      setBusy(false);
    }
  };

  const resetSaleForm = () => {
    setEditingSaleId(null);
    setSaleBuyerName('');
    setSaleKg(0);
    setSaleFile(null);
    setSaleInvoiceUrl('');
    setSaleInvoiceFileName('');
  };

  const handleSaveSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCycleId || !firebaseUser || isLocked) return;
    const targetTank = saleTankId || allocations[0]?.tankId || '';
    if (!targetTank || !saleBuyerName.trim() || saleKg <= 0 || salePricePerKg <= 0) {
      setErrorMsg(t.common.requiredField);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      let invoiceUrl = saleInvoiceUrl;
      let invoiceFileName = saleInvoiceFileName;
      if (saleFile) {
        const up = await uploadSaleInvoice(selectedCycleId, saleFile);
        invoiceUrl = up.url;
        invoiceFileName = up.fileName;
      }

      const payload = {
        date: saleDate,
        cycleId: selectedCycleId,
        tankId: targetTank,
        buyerName: saleBuyerName,
        kg: saleKg,
        pricePerKg: salePricePerKg,
        currency: saleCurrency,
        usdToPyg: settings.usdToPyg,
        invoiceUrl,
        invoiceFileName,
        createdBy: firebaseUser.uid,
      };

      if (editingSaleId) {
        await updateSale(editingSaleId, payload);
      } else {
        await createSale(payload);
      }
      resetSaleForm();
      await loadCycleFinancials(selectedCycleId);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const filteredExpenses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return expenses.filter((exp) => {
      if (filterTank === 'general' && exp.tankId !== null) return false;
      if (filterTank !== 'all' && filterTank !== 'general' && exp.tankId !== filterTank) return false;
      if (filterCategory !== 'all' && exp.categoryId !== filterCategory) return false;
      if (dateFrom && exp.date < dateFrom) return false;
      if (dateTo && exp.date > dateTo) return false;
      if (q) {
        const catName = categoriesMap[exp.categoryId]?.name.toLowerCase() || '';
        const tankName = exp.tankId ? tanksMap[exp.tankId]?.name.toLowerCase() || '' : 'geral';
        if (
          !exp.description.toLowerCase().includes(q) &&
          !catName.includes(q) &&
          !tankName.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [expenses, filterTank, filterCategory, dateFrom, dateTo, searchQuery, categoriesMap, tanksMap]);

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sales.filter((s) => {
      if (filterTank === 'general') return false;
      if (filterTank !== 'all' && s.tankId !== filterTank) return false;
      if (dateFrom && s.date < dateFrom) return false;
      if (dateTo && s.date > dateTo) return false;
      if (q) {
        const tankName = tanksMap[s.tankId]?.name.toLowerCase() || '';
        if (!s.buyerName.toLowerCase().includes(q) && !tankName.includes(q)) return false;
      }
      return true;
    });
  }, [sales, filterTank, dateFrom, dateTo, searchQuery, tanksMap]);

  const expUsdPreview = convertCurrencyToUsd(expAmount, expCurrency, settings.usdToPyg);
  const saleUsdPreview = convertCurrencyToUsd(saleKg * salePricePerKg, saleCurrency, settings.usdToPyg);

  const PAGE_SIZE = 20;
  const expTotalPages = Math.max(1, Math.ceil(filteredExpenses.length / PAGE_SIZE));
  const paginatedExpenses = useMemo(() => {
    const start = (expPage - 1) * PAGE_SIZE;
    return filteredExpenses.slice(start, start + PAGE_SIZE);
  }, [filteredExpenses, expPage]);

  const saleTotalPages = Math.max(1, Math.ceil(filteredSales.length / PAGE_SIZE));
  const paginatedSales = useMemo(() => {
    const start = (salePage - 1) * PAGE_SIZE;
    return filteredSales.slice(start, start + PAGE_SIZE);
  }, [filteredSales, salePage]);

  const publicAllocations = useMemo(
    () => allocations.filter((a) => tanksMap[a.tankId]?.visibility !== 'interna'),
    [allocations, tanksMap]
  );

  const handleExportConsolidated = async (kind: 'pdf' | 'csv') => {
    setExportingConsolidated(true);
    setErrorMsg(null);
    try {
      const [allSales, ledgerEntries, allEggs, allHoldings] = await Promise.all([
        listSalesForAdmin(),
        listCompanyLedger(),
        listEggProduction(),
        listAllHoldingsForAdmin(),
      ]);

      const cycleRows = cycles.map((c) => {
        const cHoldings = allHoldings.filter((h) => h.cycleId === c.id);
        const cSales = allSales.filter((s) => s.cycleId === c.id);
        const cRaised = c.closing?.raisedUsd ?? cHoldings.reduce((acc, h) => acc + (h.amountUsd || 0), 0);
        const cSalesUsd = c.closing?.totalSalesUsd ?? cSales.reduce((acc, s) => acc + (s.totalUsd || 0), 0);
        const cReturnPct =
          c.closing?.returnPct ?? (cRaised > 0 ? ((cSalesUsd - cRaised) / cRaised) * 100 : 0);
        return {
          name: c.name,
          status: c.status,
          raisedUsd: Number(cRaised.toFixed(2)),
          receivedUsd: Number(cSalesUsd.toFixed(2)),
          returnPct: Number(cReturnPct.toFixed(2)),
        };
      });

      const ledgerSummary = calculateCompanyLedgerSummary(ledgerEntries);
      const productionTotals = {
        totalFishKgSold: allSales.reduce((acc, s) => acc + (Number(s.kg) || 0), 0),
        totalEggsCollected: allEggs.reduce((acc, e) => acc + (Number(e.collected) || 0), 0),
        totalEggsBroken: allEggs.reduce((acc, e) => acc + (Number(e.broken) || 0), 0),
        totalEggsSold: allEggs.reduce((acc, e) => acc + (Number(e.sold) || 0), 0),
      };

      if (kind === 'pdf') {
        exportFarmConsolidatedReportPdf({
          cycles: cycleRows,
          ledgerSummary,
          productionTotals,
        });
      } else {
        exportRowsToCsv(
          `relatorio-geral-fazenda-${new Date().toISOString().slice(0, 10)}.csv`,
          ['Secao', 'Item', 'Status/Detalhe', 'Entradas/Captado (USD)', 'Saidas/Vendas (USD)', 'Extra'],
          [
            ...cycleRows.map((c) => [
              'Ciclo',
              c.name,
              c.status,
              c.raisedUsd.toFixed(2),
              c.receivedUsd.toFixed(2),
              `${c.returnPct.toFixed(1)}% retorno`,
            ]),
            [
              'Caixa da Empresa',
              'Consolidado',
              `Saldo US$ ${ledgerSummary.balanceUsd.toFixed(2)}`,
              ledgerSummary.totalInflowsUsd.toFixed(2),
              ledgerSummary.totalOutflowsUsd.toFixed(2),
              '-',
            ],
            [
              'Producao',
              'Peixes & Ovos',
              `${productionTotals.totalFishKgSold} kg peixe`,
              `${productionTotals.totalEggsCollected} ovos coletados`,
              `${productionTotals.totalEggsSold} ovos vendidos`,
              `${productionTotals.totalEggsBroken} quebrados`,
            ],
          ]
        );
      }
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setExportingConsolidated(false);
    }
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
      {/* Header + Cycle selector */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
            {t.phase3.adminFinance.title}
          </h1>
          <p className="text-sm text-[#08324A]/70">{t.phase3.adminFinance.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <button
            type="button"
            disabled={exportingConsolidated}
            onClick={() => void handleExportConsolidated('pdf')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {t.phase5.financeReports.consolidatedPdfBtn}
          </button>
          <button
            type="button"
            disabled={exportingConsolidated}
            onClick={() => void handleExportConsolidated('csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#0E7C86]/25 text-xs font-semibold text-[#0E7C86] hover:bg-[#F5FAFA] disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {t.phase5.financeReports.consolidatedCsvBtn}
          </button>
          <div className="w-full sm:w-72 space-y-1 shrink-0">
            <label className="block text-xs font-semibold text-[#08324A]/70">
              {t.phase3.adminFinance.selectCycle}
            </label>
            <select
              value={selectedCycleId}
              onChange={(e) => {
                setSelectedCycleId(e.target.value);
                setExpPage(1);
                setSalePage(1);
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
      </div>

      {/* Sub-tabs */}
      <div className="inline-flex rounded-2xl bg-white border border-[#0E7C86]/15 p-1 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab('dashboard')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'dashboard'
              ? 'bg-[#08324A] text-white'
              : 'text-[#08324A]/75 hover:bg-[#F5FAFA]'
          }`}
        >
          {t.phase3.adminFinance.tabDashboard}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('entries')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            activeTab === 'entries'
              ? 'bg-[#08324A] text-white'
              : 'text-[#08324A]/75 hover:bg-[#F5FAFA]'
          }`}
        >
          {t.phase3.adminFinance.tabEntries}
        </button>
      </div>

      {isLocked && (
        <div className="rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/35 p-4 flex items-center gap-3 text-sm text-[#08324A]">
          <Lock className="w-4 h-4 text-[#F28C28] shrink-0" />
          <span className="font-medium">{t.phase3.adminFinance.cycleLockedNotice}</span>
        </div>
      )}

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

      {/* TAB 1: DASHBOARD FINANCEIRO */}
      {activeTab === 'dashboard' && selectedCycle && (
        <div className="space-y-6">
          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-1">
              <p className="text-xs text-[#08324A]/65">{t.phase3.adminFinance.kpiRaised}</p>
              <p className="font-display text-2xl font-bold text-[#08324A] tabular-nums">
                US$ {raisedUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
            </div>
            <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-1">
              <p className="text-xs text-[#08324A]/65">{t.phase3.adminFinance.kpiExpensesCycle}</p>
              <p className="font-display text-2xl font-bold text-[#E85D4A] tabular-nums">
                US$ {breakdown.totalCycleExpensesUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-[#08324A]/55 tabular-nums">
                {t.phase3.adminFinance.kpiExpensesCash}: US${' '}
                {breakdown.totalCashExpensesUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
            </div>
            <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-1">
              <p className="text-xs text-[#08324A]/65">{t.phase3.adminFinance.kpiSales}</p>
              <p className="font-display text-2xl font-bold text-[#2BB673] tabular-nums">
                US$ {breakdown.totalSalesUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
              <p className="text-[11px] text-[#08324A]/55 tabular-nums">
                {breakdown.totalKgSold.toLocaleString('pt-BR')} kg
              </p>
            </div>
            <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-1">
              <p className="text-xs text-[#08324A]/65">{t.phase3.adminFinance.kpiCashBalance}</p>
              <p
                className={`font-display text-2xl font-bold tabular-nums ${
                  cashBalanceUsd >= 0 ? 'text-[#0E7C86]' : 'text-[#E85D4A]'
                }`}
              >
                US$ {cashBalanceUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
            </div>
            <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-1">
              <p className="text-xs text-[#08324A]/65">{t.phase3.adminFinance.kpiCapitalReturned}</p>
              <p className="font-display text-2xl font-bold text-[#08324A] tabular-nums">
                {capitalReturnedPct}%
              </p>
              <p className="text-[11px] text-[#08324A]/55 tabular-nums">
                US$ {payoutsPaidTotal.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </p>
            </div>
          </div>

          {/* Equipment Unamortized Notice */}
          {equipmentCycleStats.unamortized > 0 && (
            <div className="rounded-2xl bg-[#0E7C86]/8 border border-[#0E7C86]/20 p-4 flex items-start gap-3 text-sm text-[#08324A]">
              <Info className="w-4 h-4 text-[#0E7C86] shrink-0 mt-0.5" />
              <span className="tabular-nums">
                {t.phase3.adminFinance.unamortizedBanner
                  .replace('{cycleCost}', equipmentCycleStats.cycleCost.toFixed(2))
                  .replace('{unamortized}', equipmentCycleStats.unamortized.toFixed(2))}
              </span>
            </div>
          )}

          {/* Budget vs Realized */}
          <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-5">
            <h2 className="font-display text-lg font-bold text-[#08324A]">
              {t.phase3.adminFinance.budgetVsRealizedTitle}
            </h2>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={budgetComparison} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEF" />
                  <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#08324A' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#08324A' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="planned" name={t.phase3.adminFinance.plannedCol} fill="#3EC1C9" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="realized" name={t.phase3.adminFinance.realizedCol} fill="#08324A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#0E7C86]/15 text-xs text-[#08324A]/65">
                    <th className="py-2.5 pr-4">{t.phase3.adminFinance.categoryCol}</th>
                    <th className="py-2.5 px-4 text-right">{t.phase3.adminFinance.plannedCol}</th>
                    <th className="py-2.5 px-4 text-right">{t.phase3.adminFinance.realizedCol}</th>
                    <th className="py-2.5 pl-4 text-right">{t.phase3.adminFinance.diffCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0E7C86]/10 tabular-nums">
                  {budgetComparison.map((row) => (
                    <tr key={row.category}>
                      <td className="py-2.5 pr-4 font-medium text-[#08324A]">{row.category}</td>
                      <td className="py-2.5 px-4 text-right">
                        US$ {row.planned.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold">
                        US$ {row.realized.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td
                        className={`py-2.5 pl-4 text-right font-semibold ${
                          row.diff > 0 ? 'text-[#E85D4A]' : 'text-[#2BB673]'
                        }`}
                      >
                        {row.diff >= 0 ? `+US$ ${row.diff.toFixed(2)}` : `-US$ ${Math.abs(row.diff).toFixed(2)}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Rateio Rule & Tank Breakdown */}
          <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <h2 className="font-display text-lg font-bold text-[#08324A]">
                {t.phase3.adminFinance.tankBreakdownTitle}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={ruleDraft}
                  disabled={isLocked}
                  onChange={(e) => setRuleDraft(e.target.value as AllocationRule)}
                  className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A] bg-[#F5FAFA]"
                >
                  <option value="por_cotas">{t.phase3.allocationRules.por_cotas}</option>
                  <option value="por_area">{t.phase3.allocationRules.por_area}</option>
                  <option value="manual">{t.phase3.allocationRules.manual}</option>
                </select>
                <button
                  type="button"
                  disabled={busy || isLocked}
                  onClick={handleSaveRule}
                  className="px-3.5 py-2 rounded-xl bg-[#0E7C86] text-white text-xs font-semibold hover:bg-[#08324A] disabled:opacity-50 cursor-pointer"
                >
                  {t.phase3.allocationRules.saveRuleBtn}
                </button>
              </div>
            </div>

            {ruleDraft === 'manual' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3 bg-[#F5FAFA] p-4 rounded-2xl border border-[#0E7C86]/15">
                {allocations.map((a) => (
                  <div key={a.tankId} className="space-y-1">
                    <label className="block text-[11px] font-medium text-[#08324A] truncate">
                      {tanksMap[a.tankId]?.name || a.tankId}
                    </label>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        disabled={isLocked}
                        value={manualDraft[a.tankId] ?? 0}
                        onChange={(e) =>
                          setManualDraft((prev) => ({
                            ...prev,
                            [a.tankId]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/25 bg-white text-xs tabular-nums"
                      />
                      <span className="text-xs text-[#08324A]/60">%</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#0E7C86]/15 text-xs text-[#08324A]/65">
                    <th className="py-2.5 pr-4">{t.phase3.adminFinance.tankCol}</th>
                    <th className="py-2.5 px-4 text-right">{t.phase3.adminFinance.salesCol}</th>
                    <th className="py-2.5 px-4 text-right">{t.phase3.adminFinance.directCol}</th>
                    <th className="py-2.5 px-4 text-right">{t.phase3.adminFinance.rateioCol}</th>
                    <th className="py-2.5 pl-4 text-right">{t.phase3.adminFinance.resultCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0E7C86]/10 tabular-nums">
                  {breakdown.tankSummaries.map((ts) => {
                    const pct = breakdown.rateio[ts.tankId]?.percentage ?? 0;
                    return (
                      <tr key={ts.tankId}>
                        <td className="py-2.5 pr-4 font-semibold text-[#08324A]">
                          {tanksMap[ts.tankId]?.name || ts.tankId}
                        </td>
                        <td className="py-2.5 px-4 text-right text-[#2BB673] font-medium">
                          US$ {ts.salesUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          <span className="block text-[11px] text-[#08324A]/55">
                            {ts.kgSold.toLocaleString('pt-BR')} kg
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          US$ {ts.directExpensesUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          US$ {ts.allocatedGeneralUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                          <span className="block text-[11px] text-[#08324A]/55">{pct}%</span>
                        </td>
                        <td
                          className={`py-2.5 pl-4 text-right font-bold ${
                            ts.netResultUsd >= 0 ? 'text-[#2BB673]' : 'text-[#E85D4A]'
                          }`}
                        >
                          US$ {ts.netResultUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Cash Flow Chart */}
          {cashFlowSeries.length > 0 && (
            <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
              <h2 className="font-display text-lg font-bold text-[#08324A]">
                {t.phase3.adminFinance.cashFlowChartTitle}
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={cashFlowSeries} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEF" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#08324A' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#08324A' }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Area type="monotone" dataKey="entradas" name="Entradas (US$)" stroke="#2BB673" fill="#2BB673" fillOpacity={0.18} />
                    <Area type="monotone" dataKey="saidas" name="Saídas (US$)" stroke="#E85D4A" fill="#E85D4A" fillOpacity={0.14} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: LANÇAMENTOS */}
      {activeTab === 'entries' && (
        <div className="space-y-6">
          {/* Quick Forms */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Quick Expense Form */}
            <form
              onSubmit={handleSaveExpense}
              className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#08324A]">
                  {t.phase3.adminFinance.addExpenseTitle}
                </h2>
                {editingExpenseId && (
                  <button
                    type="button"
                    onClick={resetExpenseForm}
                    className="text-xs font-semibold text-[#E85D4A] cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase3.adminFinance.dateLabel}
                  </label>
                  <input
                    type="date"
                    value={expDate}
                    disabled={isLocked}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase3.adminFinance.tankOrGeneralLabel}
                  </label>
                  <select
                    value={expTankId}
                    disabled={isLocked}
                    onChange={(e) => setExpTankId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                  >
                    <option value="">{t.phase3.adminFinance.generalCycleOption}</option>
                    {publicAllocations.map((a) => (
                      <option key={a.tankId} value={a.tankId}>
                        {tanksMap[a.tankId]?.name || a.tankId}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase3.adminFinance.categoryLabel}
                </label>
                <select
                  value={expCategoryId}
                  disabled={isLocked}
                  onChange={(e) => setExpCategoryId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase3.adminFinance.descriptionLabel}
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={expDesc}
                  disabled={isLocked}
                  onChange={(e) => setExpDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase3.adminFinance.currencyLabel}
                  </label>
                  <select
                    value={expCurrency}
                    disabled={isLocked}
                    onChange={(e) => setExpCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                  >
                    <option value="USD">USD (US$)</option>
                    <option value="PYG">PYG (Guaraní · 1 USD = {settings.usdToPyg})</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase3.adminFinance.amountLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={expAmount || ''}
                    disabled={isLocked}
                    onChange={(e) => setExpAmount(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                  />
                </div>
              </div>

              {expAmount > 0 && (
                <p className="text-xs text-[#0E7C86] font-semibold tabular-nums">
                  {t.phase3.adminFinance.autoUsdPreview}: US$ {expUsdPreview.amountUsd.toFixed(2)} (cotação{' '}
                  {expUsdPreview.rateUsed})
                </p>
              )}

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase3.adminFinance.receiptLabel}
                </label>
                <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-[#0E7C86]/35 text-xs text-[#0E7C86] cursor-pointer hover:bg-[#F5FAFA]">
                  <Upload className="w-4 h-4 shrink-0" />
                  <span className="truncate">{expFile?.name || expReceiptFileName || t.phase2.adminTanks.uploadCover}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    disabled={isLocked}
                    className="hidden"
                    onChange={(e) => setExpFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={busy || isLocked}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {editingExpenseId
                  ? t.phase3.adminFinance.updateExpenseBtn
                  : t.phase3.adminFinance.saveExpenseBtn}
              </button>
            </form>

            {/* Quick Sale Form */}
            <form
              onSubmit={handleSaveSale}
              className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#08324A]">
                  {t.phase3.adminFinance.addSaleTitle}
                </h2>
                {editingSaleId && (
                  <button
                    type="button"
                    onClick={resetSaleForm}
                    className="text-xs font-semibold text-[#E85D4A] cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase3.adminFinance.dateLabel}
                  </label>
                  <input
                    type="date"
                    value={saleDate}
                    disabled={isLocked}
                    onChange={(e) => setSaleDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase3.adminFinance.tankCol}
                  </label>
                  <select
                    value={saleTankId}
                    disabled={isLocked}
                    onChange={(e) => setSaleTankId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                  >
                    {publicAllocations.map((a) => (
                      <option key={a.tankId} value={a.tankId}>
                        {tanksMap[a.tankId]?.name || a.tankId}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase3.adminFinance.buyerNameLabel}
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={saleBuyerName}
                  disabled={isLocked}
                  onChange={(e) => setSaleBuyerName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase3.adminFinance.kgLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={saleKg || ''}
                    disabled={isLocked}
                    onChange={(e) => setSaleKg(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase3.adminFinance.pricePerKgLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={salePricePerKg || ''}
                    disabled={isLocked}
                    onChange={(e) => setSalePricePerKg(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase3.adminFinance.currencyLabel}
                  </label>
                  <select
                    value={saleCurrency}
                    disabled={isLocked}
                    onChange={(e) => setSaleCurrency(e.target.value as CurrencyCode)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                  >
                    <option value="USD">USD</option>
                    <option value="PYG">PYG</option>
                  </select>
                </div>
              </div>

              {saleKg > 0 && salePricePerKg > 0 && (
                <p className="text-xs text-[#2BB673] font-semibold tabular-nums">
                  {t.phase3.adminFinance.autoUsdPreview}: US$ {saleUsdPreview.amountUsd.toFixed(2)}
                </p>
              )}

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase3.adminFinance.invoiceLabel}
                </label>
                <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-[#0E7C86]/35 text-xs text-[#0E7C86] cursor-pointer hover:bg-[#F5FAFA]">
                  <Upload className="w-4 h-4 shrink-0" />
                  <span className="truncate">{saleFile?.name || saleInvoiceFileName || t.phase2.adminTanks.uploadCover}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    disabled={isLocked}
                    className="hidden"
                    onChange={(e) => setSaleFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={busy || isLocked}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E7C86] text-white text-sm font-semibold hover:bg-[#08324A] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {editingSaleId
                  ? t.phase3.adminFinance.updateSaleBtn
                  : t.phase3.adminFinance.saveSaleBtn}
              </button>
            </form>
          </div>

          {/* Filter Bar */}
          <div className="bg-white rounded-3xl p-4 border border-[#0E7C86]/12 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#08324A]/45 absolute left-3 top-3" />
              <input
                type="text"
                placeholder={t.common.search}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#0E7C86]/20 text-xs"
              />
            </div>
            <select
              value={filterTank}
              onChange={(e) => setFilterTank(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/20 text-xs"
            >
              <option value="all">{t.phase3.adminFinance.filterAllTanks}</option>
              <option value="general">{t.phase3.adminFinance.filterGeneralOnly}</option>
              {allocations.map((a) => (
                <option key={a.tankId} value={a.tankId}>
                  {tanksMap[a.tankId]?.name || a.tankId}
                </option>
              ))}
            </select>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/20 text-xs"
            >
              <option value="all">{t.phase3.adminFinance.filterAllCategories}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              aria-label={t.phase3.adminFinance.periodFrom}
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/20 text-xs tabular-nums"
            />
            <input
              type="date"
              aria-label={t.phase3.adminFinance.periodTo}
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/20 text-xs tabular-nums"
            />
          </div>

          {/* Expenses Table */}
          <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-[#08324A]">
                {t.phase3.adminFinance.expensesListTitle} ({filteredExpenses.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    `gastos-${selectedCycleId}.csv`,
                    ['Data', 'Tanque', 'Categoria', 'Descricao', 'Moeda', 'Valor Original', 'Cotacao', 'USD'],
                    filteredExpenses.map((e) => [
                      e.date,
                      e.tankId ? tanksMap[e.tankId]?.name || e.tankId : 'Geral do ciclo',
                      categoriesMap[e.categoryId]?.name || e.categoryId,
                      e.description,
                      e.currency,
                      e.amount,
                      e.rateUsed,
                      e.amountUsd.toFixed(2),
                    ])
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#0E7C86] hover:bg-[#F5FAFA] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {t.phase3.adminFinance.exportCsv}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left">
                <thead>
                  <tr className="border-b border-[#0E7C86]/15 text-xs text-[#08324A]/65">
                    <th className="py-2 pr-3">{t.phase3.adminFinance.dateLabel}</th>
                    <th className="py-2 px-3">{t.phase3.adminFinance.tankCol}</th>
                    <th className="py-2 px-3">{t.phase3.adminFinance.categoryCol}</th>
                    <th className="py-2 px-3">{t.phase3.adminFinance.descriptionLabel}</th>
                    <th className="py-2 px-3 text-right">USD</th>
                    <th className="py-2 pl-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0E7C86]/10">
                  {paginatedExpenses.map((exp) => (
                    <tr key={exp.id}>
                      <td className="py-2.5 pr-3 tabular-nums whitespace-nowrap">{exp.date}</td>
                      <td className="py-2.5 px-3">
                        {exp.tankId ? tanksMap[exp.tankId]?.name || exp.tankId : 'Geral do ciclo'}
                      </td>
                      <td className="py-2.5 px-3">
                        {categoriesMap[exp.categoryId]?.name || exp.categoryId}
                      </td>
                      <td className="py-2.5 px-3">{exp.description}</td>
                      <td className="py-2.5 px-3 text-right font-semibold tabular-nums whitespace-nowrap">
                        US$ {exp.amountUsd.toFixed(2)}
                        {exp.currency === 'PYG' && (
                          <span className="block text-[10px] text-[#08324A]/55">
                            Gs {exp.amount.toLocaleString('es-PY')}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {exp.receiptUrl && (
                            <a
                              href={exp.receiptUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded-lg text-[#0E7C86] hover:bg-[#F5FAFA]"
                              title={t.phase3.adminFinance.viewDoc}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {!isLocked && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingExpenseId(exp.id || null);
                                  setExpDate(exp.date);
                                  setExpTankId(exp.tankId || '');
                                  setExpCategoryId(exp.categoryId);
                                  setExpDesc(exp.description);
                                  setExpCurrency(exp.currency);
                                  setExpAmount(exp.amount);
                                  setExpReceiptUrl(exp.receiptUrl || '');
                                  setExpReceiptFileName(exp.receiptFileName || '');
                                }}
                                className="p-1.5 rounded-lg text-[#08324A] hover:bg-[#F5FAFA] cursor-pointer"
                                title={t.phase3.adminFinance.edit}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!exp.id) return;
                                  if (confirmDeleteId !== `exp_${exp.id}`) {
                                    setConfirmDeleteId(`exp_${exp.id}`);
                                    return;
                                  }
                                  setConfirmDeleteId(null);
                                  await deleteExpense(exp.id);
                                  await loadCycleFinancials(selectedCycleId);
                                }}
                                className={`p-1.5 rounded-lg cursor-pointer ${
                                  confirmDeleteId === `exp_${exp.id}`
                                    ? 'bg-[#E85D4A] text-white'
                                    : 'text-[#E85D4A] hover:bg-[#E85D4A]/10'
                                }`}
                                title={
                                  confirmDeleteId === `exp_${exp.id}`
                                    ? t.phase3.adminFinance.confirmDelete
                                    : t.phase3.adminFinance.remove
                                }
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {expTotalPages > 1 && (
              <div className="flex items-center justify-end gap-2 pt-2 text-xs">
                <button
                  type="button"
                  disabled={expPage <= 1}
                  onClick={() => setExpPage((p) => p - 1)}
                  className="px-3 py-1.5 rounded-lg border border-[#0E7C86]/20 disabled:opacity-40 cursor-pointer"
                >
                  Anterior
                </button>
                <span className="tabular-nums">
                  {expPage} / {expTotalPages}
                </span>
                <button
                  type="button"
                  disabled={expPage >= expTotalPages}
                  onClick={() => setExpPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-lg border border-[#0E7C86]/20 disabled:opacity-40 cursor-pointer"
                >
                  Próxima
                </button>
              </div>
            )}
          </div>

          {/* Sales Table */}
          <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-[#08324A]">
                {t.phase3.adminFinance.salesListTitle} ({filteredSales.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    `vendas-${selectedCycleId}.csv`,
                    ['Data', 'Tanque', 'Comprador', 'Kg', 'Preco/kg', 'Moeda', 'Total USD'],
                    filteredSales.map((s) => [
                      s.date,
                      tanksMap[s.tankId]?.name || s.tankId,
                      s.buyerName,
                      s.kg,
                      s.pricePerKg,
                      s.currency,
                      s.totalUsd.toFixed(2),
                    ])
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#0E7C86] hover:bg-[#F5FAFA] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {t.phase3.adminFinance.exportCsv}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left">
                <thead>
                  <tr className="border-b border-[#0E7C86]/15 text-xs text-[#08324A]/65">
                    <th className="py-2 pr-3">{t.phase3.adminFinance.dateLabel}</th>
                    <th className="py-2 px-3">{t.phase3.adminFinance.tankCol}</th>
                    <th className="py-2 px-3">Comprador</th>
                    <th className="py-2 px-3 text-right">Kg</th>
                    <th className="py-2 px-3 text-right">USD</th>
                    <th className="py-2 pl-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0E7C86]/10">
                  {paginatedSales.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3 tabular-nums whitespace-nowrap">{s.date}</td>
                      <td className="py-2.5 px-3">{tanksMap[s.tankId]?.name || s.tankId}</td>
                      <td className="py-2.5 px-3">{s.buyerName}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {s.kg.toLocaleString('pt-BR')} kg
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#2BB673] tabular-nums whitespace-nowrap">
                        US$ {s.totalUsd.toFixed(2)}
                      </td>
                      <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {s.invoiceUrl && (
                            <a
                              href={s.invoiceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded-lg text-[#0E7C86] hover:bg-[#F5FAFA]"
                              title={t.phase3.adminFinance.viewDoc}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {!isLocked && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSaleId(s.id || null);
                                  setSaleDate(s.date);
                                  setSaleTankId(s.tankId);
                                  setSaleBuyerName(s.buyerName);
                                  setSaleKg(s.kg);
                                  setSalePricePerKg(s.pricePerKg);
                                  setSaleCurrency(s.currency);
                                  setSaleInvoiceUrl(s.invoiceUrl || '');
                                  setSaleInvoiceFileName(s.invoiceFileName || '');
                                }}
                                className="p-1.5 rounded-lg text-[#08324A] hover:bg-[#F5FAFA] cursor-pointer"
                                title={t.phase3.adminFinance.edit}
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!s.id) return;
                                  if (confirmDeleteId !== `sale_${s.id}`) {
                                    setConfirmDeleteId(`sale_${s.id}`);
                                    return;
                                  }
                                  setConfirmDeleteId(null);
                                  await deleteSale(s.id);
                                  await loadCycleFinancials(selectedCycleId);
                                }}
                                className={`p-1.5 rounded-lg cursor-pointer ${
                                  confirmDeleteId === `sale_${s.id}`
                                    ? 'bg-[#E85D4A] text-white'
                                    : 'text-[#E85D4A] hover:bg-[#E85D4A]/10'
                                }`}
                                title={
                                  confirmDeleteId === `sale_${s.id}`
                                    ? t.phase3.adminFinance.confirmDelete
                                    : t.phase3.adminFinance.remove
                                }
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {saleTotalPages > 1 && (
              <div className="flex items-center justify-end gap-2 pt-2 text-xs">
                <button
                  type="button"
                  disabled={salePage <= 1}
                  onClick={() => setSalePage((p) => p - 1)}
                  className="px-3 py-1.5 rounded-lg border border-[#0E7C86]/20 disabled:opacity-40 cursor-pointer"
                >
                  Anterior
                </button>
                <span className="tabular-nums">
                  {salePage} / {saleTotalPages}
                </span>
                <button
                  type="button"
                  disabled={salePage >= saleTotalPages}
                  onClick={() => setSalePage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-lg border border-[#0E7C86]/20 disabled:opacity-40 cursor-pointer"
                >
                  Próxima
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
