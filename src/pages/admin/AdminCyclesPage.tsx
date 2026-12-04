import React, { useEffect, useState } from 'react';
import {
  Plus,
  Copy,
  Edit3,
  Rocket,
  Lock,
  AlertTriangle,
  X,
  Trash2,
  Check,
} from 'lucide-react';
import type {
  AllocationRule,
  BudgetItem,
  Cycle,
  CycleModel,
  CycleStatus,
  CycleTankAllocation,
  FundAllocationItem,
  Tank,
} from '@/src/types';
import { useI18n } from '@/src/i18n';
import { DEFAULT_CYCLE_TERMS_TEXT, MAX_QUOTAS_PER_TANK } from '@/src/data/farmConfig';
import {
  calculateAllScenarios,
  isCapOverBudget,
} from '@/src/utils/calculations';
import {
  duplicateCycle,
  listCycles,
  listCycleTanks,
  saveCycleWithTanks,
  updateCycleStatus,
} from '@/src/services/firebase/cycles';
import { listTanks } from '@/src/services/firebase/tanks';
import { getGlobalSettings } from '@/src/services/firebase/settings';

interface CycleWithAllocations {
  cycle: Cycle;
  tanks: CycleTankAllocation[];
}

export function AdminCyclesPage() {
  const { t } = useI18n();
  const [cyclesData, setCyclesData] = useState<CycleWithAllocations[]>([]);
  const [activeTanks, setActiveTanks] = useState<Tank[]>([]);
  const [defaultPrice, setDefaultPrice] = useState(200);
  const [defaultCompanyShare, setDefaultCompanyShare] = useState(0.6);
  const [programClosed, setProgramClosed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Wizard Modal State
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [editingCycle, setEditingCycle] = useState<Cycle | null>(null);

  // Step 1: Dados
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState('2027-01-15');
  const [endDate, setEndDate] = useState('2027-09-15');
  // Step 2: Cota e modelo
  const [quotaPriceUsd, setQuotaPriceUsd] = useState(200);
  const [model, setModel] = useState<CycleModel>('lote');
  const [companySharePct, setCompanySharePct] = useState(60);
  const [structureFeeUsdPerKg, setStructureFeeUsdPerKg] = useState(0.2);
  const [maxQuotasPerInvestor, setMaxQuotasPerInvestor] = useState(30);
  // Step 3: Tanques & rateio
  const [selectedTanks, setSelectedTanks] = useState<CycleTankAllocation[]>([]);
  const [allocationRule, setAllocationRule] = useState<AllocationRule>('por_cotas');
  const [manualAllocation, setManualAllocation] = useState<Record<string, number>>({});
  // Step 4: Orçamento & destinação
  const [budgetUsd, setBudgetUsd] = useState(50000);
  const [budgetItems, setBudgetItems] = useState<BudgetItem[]>([
    { category: 'Ração balanceada', amountUsd: 32000 },
    { category: 'Alevinos', amountUsd: 10000 },
    { category: 'Energia e manejo', amountUsd: 8000 },
  ]);
  const [fundAllocation, setFundAllocation] = useState<FundAllocationItem[]>([
    { item: 'Ração balanceada', percentage: 64 },
    { item: 'Alevinos', percentage: 20 },
    { item: 'Energia e manejo', percentage: 16 },
  ]);
  // Step 5: Cenários
  const [ruimPrice, setRuimPrice] = useState(1.5);
  const [medioPrice, setMedioPrice] = useState(2.2);
  const [bomPrice, setBomPrice] = useState(2.65);
  // Step 6: Termo & trava
  const [termsText, setTermsText] = useState(DEFAULT_CYCLE_TERMS_TEXT);
  const [capOverBudgetJustification, setCapOverBudgetJustification] = useState('');
  const [auditJustification, setAuditJustification] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [cyclesList, allTanks, settings] = await Promise.all([
        listCycles(),
        listTanks(),
        getGlobalSettings(),
      ]);
      setActiveTanks(allTanks.filter((tk) => tk.status === 'ativo' && tk.visibility !== 'interna'));
      setDefaultPrice(settings.defaultQuotaPriceUsd);
      setDefaultCompanyShare(settings.defaultCompanyShare);
      setProgramClosed(settings.programClosed === true);

      const withTanks = await Promise.all(
        cyclesList.map(async (c) => ({
          cycle: c,
          tanks: c.id ? await listCycleTanks(c.id) : [],
        }))
      );
      setCyclesData(withTanks);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const openNewWizard = () => {
    if (programClosed) return;
    setEditingCycle(null);
    setStep(0);
    setName('');
    setDescription('');
    setStartDate('2027-01-15');
    setEndDate('2027-09-15');
    setQuotaPriceUsd(defaultPrice);
    setModel('lote');
    setCompanySharePct(Math.round(defaultCompanyShare * 100));
    setStructureFeeUsdPerKg(0.2);
    setMaxQuotasPerInvestor(30);
    setSelectedTanks([]);
    setAllocationRule('por_cotas');
    setManualAllocation({});
    setBudgetUsd(50000);
    setBudgetItems([
      { category: 'Ração balanceada', amountUsd: 32000 },
      { category: 'Alevinos', amountUsd: 10000 },
      { category: 'Energia e manejo', amountUsd: 8000 },
    ]);
    setFundAllocation([
      { item: 'Ração balanceada', percentage: 64 },
      { item: 'Alevinos', percentage: 20 },
      { item: 'Energia e manejo', percentage: 16 },
    ]);
    setRuimPrice(1.5);
    setMedioPrice(2.2);
    setBomPrice(2.65);
    setTermsText(DEFAULT_CYCLE_TERMS_TEXT);
    setCapOverBudgetJustification('');
    setAuditJustification('');
    setErrorMsg(null);
    setWizardOpen(true);
  };

  const openEditWizard = (item: CycleWithAllocations) => {
    const c = item.cycle;
    setEditingCycle(c);
    setStep(0);
    setName(c.name);
    setDescription(c.description);
    setStartDate(c.startDate);
    setEndDate(c.endDate);
    setQuotaPriceUsd(Math.max(1, Math.round(Number(c.quotaPriceUsd) || 200)));
    setModel(c.model);
    setCompanySharePct(Math.round(c.companyShare * 100));
    setStructureFeeUsdPerKg(c.structureFeeUsdPerKg || 0);
    setMaxQuotasPerInvestor(c.maxQuotasPerInvestor);
    setSelectedTanks(item.tanks);
    setAllocationRule(c.allocationRule || 'por_cotas');
    setManualAllocation(c.manualAllocation || {});
    setBudgetUsd(c.budgetUsd);
    setBudgetItems(c.budgetItems?.length ? c.budgetItems : []);
    setFundAllocation(c.fundAllocation?.length ? c.fundAllocation : []);
    setRuimPrice(c.scenarios.ruim);
    setMedioPrice(c.scenarios.medio);
    setBomPrice(c.scenarios.bom);
    setTermsText(c.termsText || DEFAULT_CYCLE_TERMS_TEXT);
    setCapOverBudgetJustification(c.capOverBudgetJustification || '');
    setAuditJustification('');
    setErrorMsg(null);
    setWizardOpen(true);
  };

  const totalQuotas = selectedTanks.reduce((acc, tk) => acc + (Number(tk.quotaLimit) || 0), 0);
  const totalExpectedKg = selectedTanks.reduce((acc, tk) => acc + (Number(tk.expectedKg) || 0), 0);
  const maxCapUsd = totalQuotas * quotaPriceUsd;
  const allocationPctSum = fundAllocation.reduce((acc, f) => acc + (Number(f.percentage) || 0), 0);
  const overBudget = isCapOverBudget(maxCapUsd, budgetUsd);
  const hasTankOverMax = selectedTanks.some((tk) => tk.quotaLimit > MAX_QUOTAS_PER_TANK);
  const hasTankBelowCommitted = Boolean(
    editingCycle &&
      editingCycle.status !== 'rascunho' &&
      selectedTanks.some((tk) => tk.quotaLimit < tk.quotasSold + tk.quotasReserved)
  );

  const previewScenarios = calculateAllScenarios({
    model,
    totalQuotas: Math.max(1, totalQuotas),
    quotaPriceUsd,
    expectedKg: totalExpectedKg,
    scenarios: { ruim: ruimPrice, medio: medioPrice, bom: bomPrice },
    companyShare: companySharePct / 100,
    structureFeeUsdPerKg,
    budgetUsd,
  });

  const toggleTankInCycle = (tankId: string) => {
    const existing = selectedTanks.find((s) => s.tankId === tankId);
    if (existing) {
      if (existing.quotasSold + existing.quotasReserved > 0) return;
      setSelectedTanks((prev) => prev.filter((s) => s.tankId !== tankId));
    } else {
      setSelectedTanks((prev) => [
        ...prev,
        { tankId, quotaLimit: 50, quotasSold: 0, quotasReserved: 0, expectedKg: 8000 },
      ]);
    }
  };

  const updateTankAllocationField = (
    tankId: string,
    field: 'quotaLimit' | 'expectedKg',
    value: number
  ) => {
    setSelectedTanks((prev) =>
      prev.map((item) => {
        if (item.tankId !== tankId) return item;
        if (field === 'quotaLimit' && editingCycle && editingCycle.status !== 'rascunho') {
          const minAllowed = item.quotasSold + item.quotasReserved;
          return { ...item, quotaLimit: Math.max(minAllowed, value) };
        }
        return { ...item, [field]: Math.max(0, value) };
      })
    );
  };

  const handleSaveWizard = async (targetStatus: CycleStatus) => {
    setErrorMsg(null);
    if (!name.trim() || !description.trim() || selectedTanks.length === 0) {
      setErrorMsg(t.common.requiredField);
      return;
    }
    if (hasTankOverMax) {
      setErrorMsg(t.phase2.adminCycles.maxQuotasTankHint);
      setStep(2);
      return;
    }
    if (hasTankBelowCommitted) {
      setErrorMsg(t.phase2.adminCycles.limitLockHint);
      setStep(2);
      return;
    }
    if (Math.round(allocationPctSum) !== 100) {
      setErrorMsg(t.phase2.adminCycles.allocationSumError);
      setStep(3);
      return;
    }
    if (allocationRule === 'manual') {
      const manualSum = selectedTanks.reduce(
        (acc, tk) => acc + (Number(manualAllocation[tk.tankId]) || 0),
        0
      );
      if (Math.round(manualSum) !== 100) {
        setErrorMsg(t.phase3.allocationRules.manualSumError);
        setStep(2);
        return;
      }
    }
    if (
      targetStatus === 'captando' &&
      overBudget &&
      capOverBudgetJustification.trim().length < 5
    ) {
      setErrorMsg(t.phase2.adminCycles.overBudgetAlertBody);
      setStep(5);
      return;
    }

    setSaving(true);
    try {
      await saveCycleWithTanks(
        editingCycle?.id || null,
        {
          name,
          description,
          startDate,
          endDate,
          quotaPriceUsd: Math.max(1, Math.round(Number(quotaPriceUsd) || 200)),
          model,
          companyShare: companySharePct / 100,
          structureFeeUsdPerKg: model === 'lote' ? structureFeeUsdPerKg : 0,
          budgetUsd,
          budgetItems,
          fundAllocation,
          scenarios: { ruim: ruimPrice, medio: medioPrice, bom: bomPrice },
          maxQuotasPerInvestor,
          status: targetStatus,
          termsText,
          capOverBudgetJustification,
          auditJustification,
          allocationRule,
          manualAllocation,
        },
        selectedTanks
      );
      setWizardOpen(false);
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.common.genericError;
      if (msg === 'PROGRAM_CLOSED') {
        setErrorMsg(t.phase2.publicTanks.programClosedBanner);
      } else if (msg === 'QUOTA_LIMIT_MAX_100') {
        setErrorMsg(t.phase2.adminCycles.maxQuotasTankHint);
        setStep(2);
      } else {
        setErrorMsg(msg);
        if (msg.toLowerCase().includes('justificativa')) {
          setStep(5);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (cycleId: string) => {
    setBusyId(cycleId);
    try {
      await duplicateCycle(cycleId);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickStatus = async (item: CycleWithAllocations, nextStatus: CycleStatus) => {
    if (!item.cycle.id) return;
    if (nextStatus === 'captando') {
      const cap = item.tanks.reduce((a, b) => a + b.quotaLimit, 0) * item.cycle.quotaPriceUsd;
      if (isCapOverBudget(cap, item.cycle.budgetUsd) && !item.cycle.capOverBudgetJustification) {
        openEditWizard(item);
        setStep(5);
        setErrorMsg(t.phase2.adminCycles.overBudgetAlertBody);
        return;
      }
    }
    setBusyId(item.cycle.id);
    try {
      await updateCycleStatus(item.cycle.id, nextStatus);
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
            {t.phase2.adminCycles.title}
          </h1>
          <p className="text-sm text-[#08324A]/70">{t.phase2.adminCycles.subtitle}</p>
        </div>
        <button
          type="button"
          disabled={programClosed}
          onClick={openNewWizard}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {t.phase2.adminCycles.newCycle}
        </button>
      </div>

      {programClosed && (
        <div className="p-3.5 rounded-xl bg-[#FFF6E6] border border-[#F28C28]/35 text-sm text-[#08324A] font-medium flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#F28C28] shrink-0" />
          <span>{t.phase2.publicTanks.programClosedBanner}</span>
        </div>
      )}

      {errorMsg && !wizardOpen && (
        <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#08324A]/65 border border-[#0E7C86]/10">
          {t.common.loading}
        </div>
      ) : cyclesData.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center text-sm text-[#08324A]/65 border border-[#0E7C86]/10">
          {t.common.noResults}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {cyclesData.map((item) => {
            const { cycle, tanks } = item;
            const totalLimit = tanks.reduce((a, b) => a + b.quotaLimit, 0);
            const totalSold = tanks.reduce((a, b) => a + b.quotasSold, 0);
            const totalReserved = tanks.reduce((a, b) => a + b.quotasReserved, 0);
            const raisedUsd = totalSold * cycle.quotaPriceUsd;
            const goalUsd = totalLimit * cycle.quotaPriceUsd;

            return (
              <div
                key={cycle.id}
                className="bg-white rounded-3xl p-6 shadow-sm border border-[#0E7C86]/12 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    <span className="font-bold text-[#0E7C86]">
                      {t.phase2.cycleStatus[cycle.status]}
                    </span>
                    <span className="text-[#08324A]/40">·</span>
                    <span className="font-semibold text-[#08324A]">
                      {t.phase2.cycleModel[cycle.model]}
                    </span>
                    <span className="text-[#08324A]/40">·</span>
                    <span className="text-[#08324A]/70 tabular-nums">
                      {cycle.startDate} → {cycle.endDate}
                    </span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-[#08324A]">{cycle.name}</h2>
                  <p className="text-sm text-[#08324A]/75 tabular-nums">
                    {t.phase2.adminCycles.raisedVsGoal}:{' '}
                    <strong>US$ {raisedUsd.toLocaleString('pt-BR')}</strong> / US${' '}
                    {goalUsd.toLocaleString('pt-BR')} ({totalSold} vendidas · {totalReserved}{' '}
                    reservadas / {totalLimit} cotas)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditWizard(item)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#0E7C86] hover:bg-[#0E7C86]/5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    disabled={busyId === cycle.id || programClosed}
                    onClick={() => cycle.id && handleDuplicate(cycle.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#08324A]/20 text-xs font-semibold text-[#08324A] hover:bg-[#F5FAFA] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {t.phase2.adminCycles.duplicate}
                  </button>
                  {cycle.status === 'rascunho' && (
                    <button
                      type="button"
                      disabled={busyId === cycle.id}
                      onClick={() => handleQuickStatus(item, 'captando')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2BB673] text-white text-xs font-semibold hover:bg-[#239c61] cursor-pointer"
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      {t.phase2.adminCycles.publish}
                    </button>
                  )}
                  {cycle.status === 'captando' && (
                    <button
                      type="button"
                      disabled={busyId === cycle.id}
                      onClick={() => handleQuickStatus(item, 'andamento')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      {t.phase2.adminCycles.closeFundraising}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Multi-step Wizard Modal */}
      {wizardOpen && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full p-6 sm:p-8 shadow-xl my-6 space-y-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#0E7C86]/10 pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-[#08324A]">
                  {editingCycle ? t.phase2.adminCycles.editCycle : t.phase2.adminCycles.newCycle}
                </h2>
                <p className="text-xs text-[#08324A]/60 mt-0.5">
                  {step + 1} / {t.phase2.adminCycles.steps.length}:{' '}
                  {t.phase2.adminCycles.steps[step]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWizardOpen(false)}
                className="p-2 rounded-xl text-[#08324A]/60 hover:bg-[#F5FAFA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step Pills */}
            <div className="flex flex-wrap gap-1.5">
              {t.phase2.adminCycles.steps.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setStep(idx)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    step === idx
                      ? 'bg-[#08324A] text-white'
                      : idx < step
                      ? 'bg-[#2BB673]/15 text-[#2BB673]'
                      : 'bg-[#F5FAFA] text-[#08324A]/65'
                  }`}
                >
                  {idx + 1}. {label}
                </button>
              ))}
            </div>

            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-xs sm:text-sm text-[#E85D4A] font-medium">
                {errorMsg}
              </div>
            )}

            {/* Step 0: Dados */}
            {step === 0 && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase2.adminCycles.cycleName}
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase2.adminCycles.description}
                  </label>
                  <textarea
                    rows={3}
                    maxLength={3000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[#08324A]">
                      {t.phase2.adminCycles.startDate}
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[#08324A]">
                      {t.phase2.adminCycles.endDate}
                    </label>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Step 1: Cota e modelo */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[#08324A]">
                      {t.phase2.adminCycles.quotaPrice}
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={quotaPriceUsd}
                      onChange={(e) =>
                        setQuotaPriceUsd(Math.max(1, Math.round(Number(e.target.value) || 200)))
                      }
                      className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
                    />
                    <span className="block text-[11px] text-[#08324A]/60">
                      Número inteiro em US$ (ex.: 200), sem centavos
                    </span>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[#08324A]">
                      {t.phase2.adminCycles.companyShare}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={companySharePct}
                      onChange={(e) =>
                        setCompanySharePct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                      }
                      className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[#08324A]">
                      {t.phase2.adminCycles.maxPerInvestor}
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={maxQuotasPerInvestor}
                      onChange={(e) =>
                        setMaxQuotasPerInvestor(Math.max(1, Number(e.target.value) || 1))
                      }
                      className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase2.adminCycles.model}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(['lote', 'projeto'] as CycleModel[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setModel(m)}
                        className={`p-4 rounded-2xl border text-left transition-colors cursor-pointer ${
                          model === m
                            ? 'border-[#0E7C86] bg-[#0E7C86]/8'
                            : 'border-[#0E7C86]/20 bg-[#F5FAFA]/60'
                        }`}
                      >
                        <p className="font-display text-sm font-bold text-[#08324A]">
                          {t.phase2.cycleModel[m]}
                        </p>
                        <p className="text-xs text-[#08324A]/70 mt-1">
                          {m === 'lote'
                            ? t.phase2.cycleModel.loteDesc
                            : t.phase2.cycleModel.projetoDesc}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                {model === 'lote' && (
                  <div className="sm:w-1/2 space-y-1">
                    <label className="block text-xs font-medium text-[#08324A]">
                      {t.phase2.adminCycles.structureFee}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={structureFeeUsdPerKg}
                      onChange={(e) =>
                        setStructureFeeUsdPerKg(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Step 2: Tanques do ciclo */}
            {step === 2 && (
              <div className="space-y-4">
                <p className="text-xs text-[#08324A]/75">
                  {t.phase2.adminCycles.selectActiveTanks} ·{' '}
                  <strong className="text-[#0E7C86]">{t.phase2.adminCycles.maxQuotasTankHint}</strong>
                </p>
                {editingCycle && editingCycle.status !== 'rascunho' && (
                  <p className="text-xs font-medium text-[#F28C28]">
                    {t.phase2.adminCycles.limitLockHint}
                  </p>
                )}
                {hasTankOverMax && (
                  <p className="text-xs font-semibold text-[#E85D4A]">
                    {t.phase2.adminCycles.maxQuotasTankHint}
                  </p>
                )}

                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {activeTanks.map((tank) => {
                    const alloc = selectedTanks.find((s) => s.tankId === tank.id);
                    const checked = Boolean(alloc);
                    const locked = alloc ? alloc.quotasSold + alloc.quotasReserved > 0 : false;
                    return (
                      <div
                        key={tank.id}
                        className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          checked ? 'border-[#0E7C86] bg-[#0E7C86]/5' : 'border-[#0E7C86]/15'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => tank.id && toggleTankInCycle(tank.id)}
                          disabled={locked}
                          className="flex items-center gap-3 text-left cursor-pointer disabled:cursor-not-allowed"
                        >
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                              checked
                                ? 'bg-[#0E7C86] border-[#0E7C86] text-white'
                                : 'border-[#08324A]/30'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-[#08324A]">{tank.name}</p>
                            <p className="text-xs text-[#08324A]/60 tabular-nums">
                              {t.phase2.species[tank.species]} · {tank.areaM2} m²
                              {alloc && ` · ${alloc.quotasSold} vendidas / ${alloc.quotasReserved} reservadas`}
                            </p>
                          </div>
                        </button>

                        {alloc && (
                          <div className="flex items-center gap-3">
                            <div>
                              <label className="block text-[11px] text-[#08324A]/60">
                                {t.phase2.adminCycles.quotaLimit}
                              </label>
                              <input
                                type="number"
                                min={
                                  editingCycle && editingCycle.status !== 'rascunho'
                                    ? alloc.quotasSold + alloc.quotasReserved
                                    : 1
                                }
                                max={MAX_QUOTAS_PER_TANK}
                                value={alloc.quotaLimit}
                                onChange={(e) =>
                                  tank.id &&
                                  updateTankAllocationField(
                                    tank.id,
                                    'quotaLimit',
                                    Number(e.target.value) || 1
                                  )
                                }
                                className={`w-24 px-2.5 py-1.5 rounded-lg border text-xs tabular-nums ${
                                  alloc.quotaLimit > MAX_QUOTAS_PER_TANK
                                    ? 'border-[#E85D4A] bg-[#E85D4A]/10 text-[#E85D4A]'
                                    : 'border-[#0E7C86]/25'
                                }`}
                              />
                              {alloc.quotaLimit > MAX_QUOTAS_PER_TANK && (
                                <span className="block text-[10px] font-semibold text-[#E85D4A] mt-0.5">
                                  Max {MAX_QUOTAS_PER_TANK}
                                </span>
                              )}
                            </div>
                            <div>
                              <label className="block text-[11px] text-[#08324A]/60">
                                {t.phase2.adminCycles.expectedKg}
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={alloc.expectedKg}
                                onChange={(e) =>
                                  tank.id &&
                                  updateTankAllocationField(
                                    tank.id,
                                    'expectedKg',
                                    Number(e.target.value) || 0
                                  )
                                }
                                className="w-24 px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/25 text-xs tabular-nums"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-2xl bg-[#08324A] text-white p-4 flex flex-wrap items-center justify-between gap-4 text-sm tabular-nums">
                  <span>
                    {t.phase2.adminCycles.totalCycleQuotas}: <strong>{totalQuotas}</strong>
                  </span>
                  <span>
                    {t.phase2.adminCycles.maxCapUsd}:{' '}
                    <strong className="text-[#3EC1C9]">
                      US$ {maxCapUsd.toLocaleString('pt-BR')}
                    </strong>
                  </span>
                </div>

                {/* Phase 3: General Expenses Allocation Rule */}
                <div className="rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/15 p-4 space-y-3">
                  <label className="block text-xs font-bold text-[#08324A]">
                    {t.phase3.allocationRules.label}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(['por_cotas', 'por_area', 'manual'] as AllocationRule[]).map((rule) => (
                      <button
                        key={rule}
                        type="button"
                        onClick={() => setAllocationRule(rule)}
                        className={`px-3 py-2 rounded-xl border text-xs font-semibold text-left cursor-pointer transition-colors ${
                          allocationRule === rule
                            ? 'bg-[#0E7C86] text-white border-[#0E7C86]'
                            : 'bg-white text-[#08324A] border-[#0E7C86]/20'
                        }`}
                      >
                        {t.phase3.allocationRules[rule]}
                      </button>
                    ))}
                  </div>
                  {allocationRule === 'manual' && selectedTanks.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                      {selectedTanks.map((st) => {
                        const tk = activeTanks.find((a) => a.id === st.tankId);
                        return (
                          <div key={st.tankId} className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-[#0E7C86]/15">
                            <span className="text-xs font-medium text-[#08324A] truncate">
                              {tk?.name || st.tankId}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={manualAllocation[st.tankId] ?? 0}
                                onChange={(e) =>
                                  setManualAllocation((prev) => ({
                                    ...prev,
                                    [st.tankId]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                                  }))
                                }
                                className="w-16 px-2 py-1 rounded-lg border border-[#0E7C86]/25 text-xs text-right tabular-nums"
                              />
                              <span className="text-xs text-[#08324A]/60">%</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Step 3: Orçamento e destinação */}
            {step === 3 && (
              <div className="space-y-6">
                <div className="sm:w-1/2 space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase2.adminCycles.budgetTotal}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={budgetUsd}
                    onChange={(e) => setBudgetUsd(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Budget Items */}
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-bold text-[#08324A]">
                      {t.phase2.adminCycles.budgetItems}
                    </h3>
                    {budgetItems.map((bi, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={bi.category}
                          onChange={(e) =>
                            setBudgetItems((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, category: e.target.value } : x))
                            )
                          }
                          className="flex-1 px-3 py-1.5 rounded-lg border border-[#0E7C86]/25 text-xs"
                        />
                        <input
                          type="number"
                          min={0}
                          value={bi.amountUsd}
                          onChange={(e) =>
                            setBudgetItems((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, amountUsd: Number(e.target.value) || 0 } : x
                              )
                            )
                          }
                          className="w-24 px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/25 text-xs tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setBudgetItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1.5 text-[#E85D4A] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setBudgetItems((prev) => [...prev, { category: 'Novo item', amountUsd: 0 }])
                      }
                      className="text-xs font-semibold text-[#0E7C86] hover:underline cursor-pointer"
                    >
                      + {t.phase2.adminCycles.addBudgetItem}
                    </button>
                  </div>

                  {/* Fund Allocation */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-[#08324A]">
                        {t.phase2.adminCycles.fundAllocation}
                      </h3>
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          Math.round(allocationPctSum) === 100
                            ? 'text-[#2BB673]'
                            : 'text-[#E85D4A]'
                        }`}
                      >
                        {allocationPctSum}%
                      </span>
                    </div>
                    {fundAllocation.map((fa, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={fa.item}
                          onChange={(e) =>
                            setFundAllocation((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, item: e.target.value } : x))
                            )
                          }
                          className="flex-1 px-3 py-1.5 rounded-lg border border-[#0E7C86]/25 text-xs"
                        />
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={fa.percentage}
                          onChange={(e) =>
                            setFundAllocation((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, percentage: Number(e.target.value) || 0 } : x
                              )
                            )
                          }
                          className="w-20 px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/25 text-xs tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setFundAllocation((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1.5 text-[#E85D4A] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setFundAllocation((prev) => [...prev, { item: 'Outro item', percentage: 0 }])
                      }
                      className="text-xs font-semibold text-[#0E7C86] hover:underline cursor-pointer"
                    >
                      + {t.phase2.adminCycles.addAllocationItem}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Step 4: Cenários */}
            {step === 4 && (
              <div className="space-y-5">
                <p className="text-xs font-semibold text-[#08324A]">
                  {t.phase2.adminCycles.scenarioPricesTitle}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[#E85D4A]">Ruim (US$/kg)</label>
                    <input
                      type="number"
                      step="0.05"
                      min={0}
                      value={ruimPrice}
                      onChange={(e) => setRuimPrice(Number(e.target.value) || 0)}
                      className="w-full px-3.5 py-2 rounded-xl border border-[#E85D4A]/30 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[#0E7C86]">Médio (US$/kg)</label>
                    <input
                      type="number"
                      step="0.05"
                      min={0}
                      value={medioPrice}
                      onChange={(e) => setMedioPrice(Number(e.target.value) || 0)}
                      className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/30 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-[#2BB673]">Bom (US$/kg)</label>
                    <input
                      type="number"
                      step="0.05"
                      min={0}
                      value={bomPrice}
                      onChange={(e) => setBomPrice(Number(e.target.value) || 0)}
                      className="w-full px-3.5 py-2 rounded-xl border border-[#2BB673]/30 text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div className="rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/15 p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#08324A]">
                    {t.phase2.adminCycles.previewOneQuota} (US$ {quotaPriceUsd})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm tabular-nums">
                    {(['ruim', 'medio', 'bom'] as const).map((key) => {
                      const res = previewScenarios[key];
                      const pct = (res.returnRatio * 100).toFixed(1);
                      return (
                        <div key={key} className="bg-white rounded-xl p-3.5 border border-[#0E7C86]/10">
                          <p className="text-xs text-[#08324A]/60 capitalize">{key}</p>
                          <p className="font-display text-lg font-bold text-[#08324A]">
                            US$ {res.valuePerQuotaUsd.toFixed(2)}
                          </p>
                          <p
                            className={`text-xs font-semibold ${
                              res.returnRatio < 0 ? 'text-[#E85D4A]' : 'text-[#2BB673]'
                            }`}
                          >
                            {res.returnRatio >= 0 ? `+${pct}%` : `${pct}%`}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Step 5: Termo e Trava de captação */}
            {step === 5 && (
              <div className="space-y-4">
                {overBudget && (
                  <div className="rounded-2xl bg-[#E85D4A]/10 border border-[#E85D4A]/35 p-4 space-y-3">
                    <div className="flex items-start gap-2.5 text-[#E85D4A]">
                      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-bold">
                          {t.phase2.adminCycles.overBudgetAlertTitle}
                        </p>
                        <p className="text-xs mt-0.5">{t.phase2.adminCycles.overBudgetAlertBody}</p>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-[#08324A]">
                        {t.phase2.adminCycles.justificationLabel}
                      </label>
                      <textarea
                        rows={2}
                        maxLength={1500}
                        value={capOverBudgetJustification}
                        onChange={(e) => setCapOverBudgetJustification(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#E85D4A]/35 bg-white text-sm"
                      />
                    </div>
                  </div>
                )}

                {editingCycle && editingCycle.status !== 'rascunho' && (
                  <div className="rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/35 p-4 space-y-2">
                    <p className="text-xs font-semibold text-[#08324A]">
                      {t.phase5.audit.cycleEditWarning}
                    </p>
                    <label className="block text-xs font-semibold text-[#08324A]">
                      {t.phase5.audit.cycleEditJustificationLabel}
                    </label>
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={auditJustification}
                      onChange={(e) => setAuditJustification(e.target.value)}
                      placeholder="Descreva o motivo caso tenha alterado cotas, orçamento, taxa ou prazos..."
                      className="w-full px-3.5 py-2 rounded-xl border border-[#F28C28]/35 bg-white text-sm"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase2.adminCycles.termsTitle}
                  </label>
                  <textarea
                    rows={8}
                    maxLength={15000}
                    value={termsText}
                    onChange={(e) => setTermsText(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-xs leading-relaxed"
                  />
                </div>
              </div>
            )}

            {/* Wizard Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#0E7C86]/10">
              <button
                type="button"
                disabled={step === 0}
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="px-4 py-2 rounded-xl border border-[#08324A]/20 text-xs font-semibold text-[#08324A] disabled:opacity-40 cursor-pointer"
              >
                {t.phase2.adminCycles.prevStep}
              </button>

              <div className="flex flex-wrap items-center gap-2.5">
                {step < t.phase2.adminCycles.steps.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => s + 1)}
                    className="px-5 py-2.5 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] cursor-pointer"
                  >
                    {t.phase2.adminCycles.nextStep}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={
                        saving ||
                        hasTankOverMax ||
                        hasTankBelowCommitted ||
                        (programClosed && !editingCycle)
                      }
                      onClick={() =>
                        handleSaveWizard(editingCycle ? editingCycle.status : 'rascunho')
                      }
                      className="px-4 py-2.5 rounded-xl border border-[#0E7C86]/30 text-[#0E7C86] text-xs font-semibold hover:bg-[#0E7C86]/5 disabled:opacity-45 cursor-pointer"
                    >
                      {saving ? t.common.saving : t.phase2.adminCycles.saveDraft}
                    </button>
                    {(!editingCycle || editingCycle.status === 'rascunho') && (
                      <button
                        type="button"
                        disabled={
                          saving ||
                          hasTankOverMax ||
                          hasTankBelowCommitted ||
                          (programClosed && !editingCycle)
                        }
                        onClick={() => handleSaveWizard('captando')}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#F28C28] text-white text-xs font-semibold hover:bg-[#dc7a1a] disabled:opacity-45 cursor-pointer"
                      >
                        <Rocket className="w-3.5 h-3.5" />
                        {t.phase2.adminCycles.publish}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
