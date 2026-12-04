import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Check,
  Egg,
  ExternalLink,
  Fish,
  Landmark,
  Layers,
  Pencil,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { BiometricsPanel } from '@/src/components/production/BiometricsPanel';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { listCycles } from '@/src/services/firebase/cycles';
import { listExpenseCategories } from '@/src/services/firebase/finance';
import { listBiometricsForAdmin } from '@/src/services/firebase/production';
import {
  listOpenRecoveryCreditsForAdmin,
  payRecoveryCreditsFromCompanyLedger,
} from '@/src/services/firebase/recovery';
import { getGlobalSettings } from '@/src/services/firebase/settings';
import { listTanks } from '@/src/services/firebase/tanks';
import {
  approveOperatorExpense,
  createCompanyLedgerEntry,
  createCycleAdvanceFromLedger,
  createEggProduction,
  createHenHouse,
  createInternalBatch,
  createUnit,
  deleteCompanyLedgerEntry,
  deleteEggProduction,
  listAllOperatorExpenses,
  listCompanyLedger,
  listEggProduction,
  listHenHouses,
  listInternalBatches,
  listUnits,
  rejectOperatorExpense,
  updateHenHouse,
  updateInternalBatch,
  updateUnit,
  uploadCompanyLedgerReceipt,
} from '@/src/services/firebase/units';
import type {
  Biometric,
  CompanyLedgerEntry,
  Cycle,
  EggProduction,
  ExpenseCategory,
  FarmUnit,
  GlobalSettings,
  HenHouse,
  HenPhase,
  InternalBatch,
  InternalBatchStatus,
  LedgerEntryType,
  LedgerOrigin,
  OperatorExpense,
  RecoveryCredit,
  Tank,
  UnitKind,
  UnitVisibility,
} from '@/src/types';
import {
  calculateCompanyLedgerSummary,
  calculateEggMetrics,
  formatCurrencyUsd,
  INTERNAL_UNIT_BLOCK_MSG,
  suggestRecoveryAllocations,
} from '@/src/utils/calculations';

type UnitsTab = 'units' | 'granja' | 'engorda' | 'ledger' | 'opExpenses';

const PAGE_SIZE = 20;

export function AdminUnitsPage() {
  const { firebaseUser } = useAuth();
  const { t } = useI18n();

  const [tab, setTab] = useState<UnitsTab>('units');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [units, setUnits] = useState<FarmUnit[]>([]);
  const [henHouses, setHenHouses] = useState<HenHouse[]>([]);
  const [eggs, setEggs] = useState<EggProduction[]>([]);
  const [batches, setBatches] = useState<InternalBatch[]>([]);
  const [ledger, setLedger] = useState<CompanyLedgerEntry[]>([]);
  const [opExpenses, setOpExpenses] = useState<OperatorExpense[]>([]);
  const [tanks, setTanks] = useState<Tank[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [settings, setSettings] = useState<GlobalSettings | null>(null);

  // Tab 1: Units form
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [unitName, setUnitName] = useState('');
  const [unitKind, setUnitKind] = useState<UnitKind>('granja');
  const [unitVisibility, setUnitVisibility] = useState<UnitVisibility>('interna');
  const [unitDesc, setUnitDesc] = useState('');
  const [unitActive, setUnitActive] = useState(true);

  // Tab 2: Granja
  const [editingHhId, setEditingHhId] = useState<string | null>(null);
  const [hhName, setHhName] = useState('');
  const [hhBirds, setHhBirds] = useState(200);
  const [hhBreed, setHhBreed] = useState('Isa Brown');
  const [hhHousedAt, setHhHousedAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [hhPhase, setHhPhase] = useState<HenPhase>('postura');
  const [hhEquipment, setHhEquipment] = useState('Comedouros automáticos, Bebedouros nipple');
  const [hhActive, setHhActive] = useState(true);

  const [eggHenHouseId, setEggHenHouseId] = useState('');
  const [eggDate, setEggDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [eggCollected, setEggCollected] = useState(0);
  const [eggBroken, setEggBroken] = useState(0);
  const [eggSold, setEggSold] = useState(0);
  const [eggNotes, setEggNotes] = useState('');

  // Tab 3: Engorda Curta
  const [batchName, setBatchName] = useState('');
  const [batchTankId, setBatchTankId] = useState('');
  const [batchStartDate, setBatchStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [batchInitialCount, setBatchInitialCount] = useState(1500);
  const [batchInitialWeightG, setBatchInitialWeightG] = useState(500);
  const [batchJuvenileCost, setBatchJuvenileCost] = useState(1200);
  const [batchTargetWeightG, setBatchTargetWeightG] = useState(1200);
  const [batchStatus, setBatchStatus] = useState<InternalBatchStatus>('ativo');
  const [batchNotes, setBatchNotes] = useState('');
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [batchBiometrics, setBatchBiometrics] = useState<Biometric[]>([]);

  // Tab 4: Company Ledger
  const [ledgerFilterUnit, setLedgerFilterUnit] = useState('all');
  const [ledgerPage, setLedgerPage] = useState(1);
  const [ledDate, setLedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [ledType, setLedType] = useState<LedgerEntryType>('entrada');
  const [ledOrigin, setLedOrigin] = useState<LedgerOrigin>('capital_proprio');
  const [ledUnitId, setLedUnitId] = useState<string>('');
  const [ledAmountUsd, setLedAmountUsd] = useState(0);
  const [ledDesc, setLedDesc] = useState('');
  const [ledFile, setLedFile] = useState<File | null>(null);

  const [advCycleId, setAdvCycleId] = useState('');
  const [advDate, setAdvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [advAmountUsd, setAdvAmountUsd] = useState(0);
  const [advDesc, setAdvDesc] = useState('');

  const [openRecoveryCredits, setOpenRecoveryCredits] = useState<RecoveryCredit[]>([]);
  const [recoveryPayUsd, setRecoveryPayUsd] = useState<Record<string, number>>({});
  const [recoveryPayDate, setRecoveryPayDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Tab 5: Operator Expenses Queue
  const [opFilter, setOpFilter] = useState<'pendente' | 'all'>('pendente');
  const [approvalTargets, setApprovalTargets] = useState<
    Record<
      string,
      {
        targetKind: 'ciclo' | 'unidade_interna';
        cycleId: string;
        tankId: string;
        unitId: string;
        categoryId: string;
      }
    >
  >({});
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [u, hh, eg, bt, lg, op, tks, cy, cats, st, recCredits] = await Promise.all([
        listUnits(),
        listHenHouses(),
        listEggProduction(),
        listInternalBatches(),
        listCompanyLedger(),
        listAllOperatorExpenses(),
        listTanks(),
        listCycles(),
        listExpenseCategories(),
        getGlobalSettings(),
        listOpenRecoveryCreditsForAdmin().catch(() => [] as RecoveryCredit[]),
      ]);
      setUnits(u);
      setHenHouses(hh);
      setEggs(eg);
      setBatches(bt);
      setLedger(lg);
      setOpExpenses(op);
      setTanks(tks);
      setCycles(cy);
      setCategories(cats);
      setSettings(st);
      setOpenRecoveryCredits(recCredits);

      const lgSummary = calculateCompanyLedgerSummary(lg);
      const suggested = suggestRecoveryAllocations(
        lgSummary.balanceUsd,
        recCredits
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
      );
      const nextPayMap: Record<string, number> = {};
      for (const s of suggested.allocations) {
        nextPayMap[s.creditId] = s.applyUsd;
      }
      setRecoveryPayUsd(nextPayMap);

      if (!eggHenHouseId && hh[0]?.id) setEggHenHouseId(hh[0].id);
      const internalTanks = tks.filter((tk) => tk.visibility === 'interna');
      if (!batchTankId && internalTanks[0]?.id) setBatchTankId(internalTanks[0].id);
      if (!selectedBatchId && bt[0]?.id) setSelectedBatchId(bt[0].id);
      if (!advCycleId && cy[0]?.id) setAdvCycleId(cy[0].id);

      const defaultCycleId = cy[0]?.id || '';
      const defaultCatId = cats[0]?.id || 'outros';
      setApprovalTargets((prev) => {
        const next = { ...prev };
        for (const item of op) {
          if (item.id && !next[item.id]) {
            next[item.id] = {
              targetKind: item.targetKind || 'ciclo',
              cycleId: item.cycleId || defaultCycleId,
              tankId: item.tankId || '',
              unitId: item.unitId || 'unit-granja',
              categoryId: item.categoryId || defaultCatId,
            };
          }
        }
        return next;
      });
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    if (!selectedBatchId) {
      setBatchBiometrics([]);
      return;
    }
    listBiometricsForAdmin(selectedBatchId)
      .then(setBatchBiometrics)
      .catch(() => setBatchBiometrics([]));
  }, [selectedBatchId]);

  const unitMap = useMemo(() => new Map(units.map((u) => [u.id || '', u])), [units]);
  const tankMap = useMemo(() => new Map(tanks.map((tk) => [tk.id || '', tk])), [tanks]);
  const cycleMap = useMemo(() => new Map(cycles.map((c) => [c.id || '', c])), [cycles]);
  const hhMap = useMemo(() => new Map(henHouses.map((h) => [h.id || '', h])), [henHouses]);

  const internalTanks = useMemo(() => tanks.filter((tk) => tk.visibility === 'interna'), [tanks]);
  const publicTanks = useMemo(() => tanks.filter((tk) => tk.visibility !== 'interna'), [tanks]);
  const internalUnits = useMemo(() => units.filter((u) => u.visibility === 'interna'), [units]);

  const totalActiveBirds = useMemo(
    () => henHouses.filter((h) => h.active).reduce((acc, h) => acc + (h.birds || 0), 0),
    [henHouses]
  );

  const eggMetrics = useMemo(
    () => calculateEggMetrics(eggs, totalActiveBirds),
    [eggs, totalActiveBirds]
  );

  const ledgerSummary = useMemo(() => calculateCompanyLedgerSummary(ledger), [ledger]);

  const byUnitChartData = useMemo(
    () =>
      Object.entries(ledgerSummary.byUnit).map(([unitId, vals]) => ({
        name: unitMap.get(unitId)?.name || unitId,
        entradas: vals.inflowsUsd,
        saidas: vals.outflowsUsd,
        resultado: vals.netUsd,
      })),
    [ledgerSummary.byUnit, unitMap]
  );

  const filteredLedger = useMemo(() => {
    return ledger.filter((e) =>
      ledgerFilterUnit === 'all' ? true : (e.unitId || 'sem_unidade') === ledgerFilterUnit
    );
  }, [ledger, ledgerFilterUnit]);

  const ledgerTotalPages = Math.max(1, Math.ceil(filteredLedger.length / PAGE_SIZE));
  const paginatedLedger = useMemo(() => {
    const start = (ledgerPage - 1) * PAGE_SIZE;
    return filteredLedger.slice(start, start + PAGE_SIZE);
  }, [filteredLedger, ledgerPage]);

  const selectedBatch = useMemo(
    () => batches.find((b) => b.id === selectedBatchId) || null,
    [batches, selectedBatchId]
  );

  const engordaLedgerTotals = useMemo(() => {
    const engEntries = ledger.filter((l) => l.unitId === 'unit-engorda-curta');
    const inflows = engEntries.filter((l) => l.type === 'entrada').reduce((a, b) => a + b.amountUsd, 0);
    const outflows = engEntries.filter((l) => l.type === 'saida').reduce((a, b) => a + b.amountUsd, 0);
    return { inflows, outflows, net: inflows - outflows };
  }, [ledger]);

  const filteredOpExpenses = useMemo(
    () => (opFilter === 'pendente' ? opExpenses.filter((o) => o.status === 'pendente') : opExpenses),
    [opExpenses, opFilter]
  );

  const pendingOpCount = useMemo(
    () => opExpenses.filter((o) => o.status === 'pendente').length,
    [opExpenses]
  );

  const notifyOk = (msg: string) => {
    setSuccessMsg(msg);
    setTimeout(() => setSuccessMsg(null), 4000);
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitName.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const payload = {
        name: unitName,
        kind: unitKind,
        visibility: unitKind === 'piscicultura' ? unitVisibility : ('interna' as UnitVisibility),
        description: unitDesc,
        active: unitActive,
      };
      if (editingUnitId) {
        await updateUnit(editingUnitId, payload);
      } else {
        await createUnit(payload);
      }
      setEditingUnitId(null);
      setUnitName('');
      setUnitDesc('');
      setUnitKind('granja');
      setUnitVisibility('interna');
      setUnitActive(true);
      notifyOk('Unidade produtiva salva com sucesso.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveHenHouse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hhName.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const payload = {
        unitId: 'unit-granja',
        name: hhName,
        birds: hhBirds,
        breed: hhBreed,
        housedAt: hhHousedAt,
        phase: hhPhase,
        equipment: hhEquipment
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        active: hhActive,
      };
      if (editingHhId) {
        await updateHenHouse(editingHhId, payload);
      } else {
        await createHenHouse(payload);
      }
      setEditingHhId(null);
      setHhName('');
      notifyOk('Galpão salvo com sucesso.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEggLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !eggHenHouseId) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await createEggProduction({
        henHouseId: eggHenHouseId,
        date: eggDate,
        collected: eggCollected,
        broken: eggBroken,
        sold: eggSold,
        notes: eggNotes,
        createdBy: firebaseUser.uid,
      });
      setEggCollected(0);
      setEggBroken(0);
      setEggSold(0);
      setEggNotes('');
      notifyOk('Coleta de ovos registrada.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchName.trim() || !batchTankId) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const newId = await createInternalBatch({
        unitId: 'unit-engorda-curta',
        tankId: batchTankId,
        name: batchName,
        startDate: batchStartDate,
        initialCount: batchInitialCount,
        initialWeightG: batchInitialWeightG,
        juvenilePriceUsd: batchJuvenileCost,
        targetWeightG: batchTargetWeightG,
        status: batchStatus,
        notes: batchNotes,
      });
      setBatchName('');
      setBatchNotes('');
      setSelectedBatchId(newId);
      notifyOk('Lote interno criado.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || ledAmountUsd <= 0 || !ledDesc.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      let receiptUrl: string | undefined;
      let receiptFileName: string | undefined;
      if (ledFile) {
        const up = await uploadCompanyLedgerReceipt(ledFile);
        receiptUrl = up.url;
        receiptFileName = up.fileName;
      }
      await createCompanyLedgerEntry({
        date: ledDate,
        type: ledType,
        origin: ledOrigin,
        unitId: ledUnitId || null,
        cycleId: null,
        amountUsd: ledAmountUsd,
        description: ledDesc,
        receiptUrl,
        receiptFileName,
        createdBy: firebaseUser.uid,
      });
      setLedAmountUsd(0);
      setLedDesc('');
      setLedFile(null);
      notifyOk('Lançamento adicionado ao Caixa da Empresa.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleSendAdvance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !advCycleId || advAmountUsd <= 0) return;
    const cycle = cycleMap.get(advCycleId);
    if (!cycle) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await createCycleAdvanceFromLedger({
        cycleId: advCycleId,
        cycleName: cycle.name,
        date: advDate,
        amountUsd: advAmountUsd,
        description: advDesc || 'Aporte complementar da Nexora',
        createdBy: firebaseUser.uid,
      });
      setAdvAmountUsd(0);
      setAdvDesc('');
      notifyOk('Aporte enviado ao ciclo e registrado no Caixa da Empresa.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handlePayRecoveryFromLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const allocations = openRecoveryCredits
      .filter((c) => Boolean(c.id))
      .map((c) => ({
        creditId: c.id!,
        applyUsd: Math.max(0, Number(recoveryPayUsd[c.id!] ?? 0)),
      }))
      .filter((a) => a.applyUsd > 0);
    if (allocations.length === 0) return;

    setBusy(true);
    setErrorMsg(null);
    try {
      const paid = await payRecoveryCreditsFromCompanyLedger({
        allocations,
        date: recoveryPayDate,
        createdBy: firebaseUser.uid,
      });
      notifyOk(`Pagamento de US$ ${paid.toFixed(2)} em saldos a recuperar registrado no Caixa.`);
      await loadAll();
    } catch (err) {
      if (err instanceof Error && err.message === 'INSUFFICIENT_COMPANY_BALANCE') {
        setErrorMsg('Saldo insuficiente no Caixa da Empresa para este pagamento.');
      } else {
        setErrorMsg(err instanceof Error ? err.message : t.common.genericError);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleApproveOpExpense = async (item: OperatorExpense) => {
    if (!firebaseUser || !item.id) return;
    const cfg = approvalTargets[item.id];
    if (!cfg) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      if (cfg.targetKind === 'ciclo' && cfg.tankId) {
        const chosenTank = tankMap.get(cfg.tankId);
        if (chosenTank?.visibility === 'interna') {
          setErrorMsg(INTERNAL_UNIT_BLOCK_MSG);
          setBusy(false);
          return;
        }
      }
      await approveOperatorExpense({
        expense: item,
        targetKind: cfg.targetKind,
        cycleId: cfg.cycleId || null,
        tankId: cfg.tankId || null,
        unitId: cfg.unitId || null,
        categoryId: cfg.categoryId || 'outros',
        adminUid: firebaseUser.uid,
        usdToPyg: settings?.usdToPyg || 7800,
      });
      notifyOk('Gasto aprovado e contabilizado.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleRejectOpExpense = async (expenseId: string) => {
    if (!firebaseUser || !rejectReason.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await rejectOperatorExpense({
        expenseId,
        adminUid: firebaseUser.uid,
        rejectReason,
      });
      setRejectingId(null);
      setRejectReason('');
      notifyOk('Gasto recusado.');
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="h-64 bg-white rounded-3xl border border-[#0E7C86]/10 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
            {t.phase5.units.title}
          </h1>
          <p className="text-sm text-[#08324A]/70 mt-1">{t.phase5.units.subtitle}</p>
        </div>
      </div>

      {/* Blindagem Banner */}
      <div className="p-4 rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/35 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm font-semibold text-[#08324A]">
          {t.phase5.units.internalRuleBanner}
        </p>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-[#2BB673]/10 border border-[#2BB673]/25 text-sm text-[#2BB673] font-medium flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: 'units', label: t.phase5.units.tabs.units, icon: Layers },
            { key: 'granja', label: t.phase5.units.tabs.granja, icon: Egg },
            { key: 'engorda', label: t.phase5.units.tabs.engorda, icon: Fish },
            { key: 'ledger', label: t.phase5.units.tabs.ledger, icon: Landmark },
            {
              key: 'opExpenses',
              label: `${t.phase5.units.tabs.opExpenses}${pendingOpCount > 0 ? ` (${pendingOpCount})` : ''}`,
              icon: Building2,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#08324A] text-white shadow-sm'
                  : 'bg-white text-[#08324A]/75 border border-[#0E7C86]/15 hover:bg-[#F5FAFA]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: UNITS */}
      {tab === 'units' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleSaveUnit}
            className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4 h-fit"
          >
            <h2 className="font-display text-lg font-bold text-[#08324A]">
              {editingUnitId ? 'Editar unidade' : t.phase5.units.newUnitBtn}
            </h2>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.phase5.units.unitNameLabel}
              </label>
              <input
                required
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase5.units.unitKindLabel}
                </label>
                <select
                  value={unitKind}
                  onChange={(e) => {
                    const k = e.target.value as UnitKind;
                    setUnitKind(k);
                    setUnitVisibility(k === 'piscicultura' ? 'publica' : 'interna');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm bg-white"
                >
                  {(['piscicultura', 'granja', 'engorda_curta', 'outro'] as UnitKind[]).map((k) => (
                    <option key={k} value={k}>
                      {t.phase5.units.unitKinds[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase5.units.unitVisibilityLabel}
                </label>
                <select
                  value={unitKind === 'piscicultura' ? unitVisibility : 'interna'}
                  disabled={unitKind !== 'piscicultura'}
                  onChange={(e) => setUnitVisibility(e.target.value as UnitVisibility)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm bg-white disabled:bg-[#F5FAFA]"
                >
                  <option value="publica">{t.phase5.units.visibilities.publica}</option>
                  <option value="interna">{t.phase5.units.visibilities.interna}</option>
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Descrição</label>
              <textarea
                rows={3}
                value={unitDesc}
                onChange={(e) => setUnitDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#08324A] cursor-pointer">
              <input
                type="checkbox"
                checked={unitActive}
                onChange={(e) => setUnitActive(e.target.checked)}
                className="rounded accent-[#0E7C86]"
              />
              Unidade ativa
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E7C86] text-white text-sm font-semibold hover:bg-[#08324A] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {t.common.save}
              </button>
              {editingUnitId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingUnitId(null);
                    setUnitName('');
                    setUnitDesc('');
                  }}
                  className="px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A] cursor-pointer"
                >
                  {t.common.cancel}
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 h-fit">
            {units.map((u) => (
              <div
                key={u.id}
                className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-lg font-bold text-[#08324A]">{u.name}</h3>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        u.visibility === 'publica'
                          ? 'bg-[#2BB673]/12 text-[#2BB673]'
                          : 'bg-[#FFF6E6] text-[#F28C28] border border-[#F28C28]/25'
                      }`}
                    >
                      {t.phase5.units.visibilities[u.visibility]}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#0E7C86]">
                    {t.phase5.units.unitKinds[u.kind]}
                  </p>
                  <p className="text-xs text-[#08324A]/70 leading-relaxed">{u.description}</p>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-[#0E7C86]/10 text-xs">
                  <span className={u.active ? 'text-[#2BB673] font-semibold' : 'text-[#08324A]/50'}>
                    {u.active ? 'Ativa' : 'Inativa'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingUnitId(u.id || null);
                      setUnitName(u.name);
                      setUnitKind(u.kind);
                      setUnitVisibility(u.visibility);
                      setUnitDesc(u.description);
                      setUnitActive(u.active);
                    }}
                    className="inline-flex items-center gap-1 text-[#0E7C86] font-semibold hover:underline cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    {t.common.edit}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: GRANJA */}
      {tab === 'granja' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#0E7C86]/12 shadow-sm">
                <p className="text-xs text-[#08324A]/65">{t.phase5.units.totalCollected30d}</p>
                <p className="font-display text-2xl font-bold text-[#08324A] tabular-nums">
                  {eggMetrics.totalCollected.toLocaleString('pt-BR')}
                </p>
              </div>
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#0E7C86]/12 shadow-sm">
                <p className="text-xs text-[#08324A]/65">{t.phase5.units.layingRateLabel}</p>
                <p className="font-display text-2xl font-bold text-[#0E7C86] tabular-nums">
                  {eggMetrics.avgLayingRatePct.toFixed(1)}%
                </p>
              </div>
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#0E7C86]/12 shadow-sm">
                <p className="text-xs text-[#08324A]/65">{t.phase5.units.brokenPctLabel}</p>
                <p className="font-display text-2xl font-bold text-[#E85D4A] tabular-nums">
                  {eggMetrics.avgBrokenPct.toFixed(1)}%
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setLedgerFilterUnit('unit-granja');
                setLedUnitId('unit-granja');
                setTab('ledger');
              }}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-[#F28C28] text-white text-xs sm:text-sm font-semibold hover:bg-[#e07d1d] cursor-pointer"
            >
              <Landmark className="w-4 h-4" />
              Abrir Caixa da Granja
            </button>
          </div>

          {eggMetrics.dailySeries.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-2">
                <h3 className="font-display text-sm font-bold text-[#08324A]">
                  {t.phase5.units.eggDailyChart}
                </h3>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={eggMetrics.dailySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEF" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="collected" name="Coletados" fill="#0E7C86" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-2">
                <h3 className="font-display text-sm font-bold text-[#08324A]">
                  {t.phase5.units.layingRateChart}
                </h3>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={eggMetrics.dailySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEF" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="layingRatePct"
                        name="Postura (%)"
                        stroke="#2BB673"
                        strokeWidth={2.5}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-2">
                <h3 className="font-display text-sm font-bold text-[#08324A]">
                  {t.phase5.units.brokenRateChart}
                </h3>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={eggMetrics.dailySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEF" />
                      <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="brokenPct"
                        name="Quebras (%)"
                        stroke="#E85D4A"
                        strokeWidth={2.5}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Galpão CRUD */}
            <form
              onSubmit={handleSaveHenHouse}
              className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4"
            >
              <h2 className="font-display text-lg font-bold text-[#08324A]">
                {editingHhId ? 'Editar galpão' : t.phase5.units.newHenHouseBtn}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase5.units.henHouseName}
                  </label>
                  <input
                    required
                    value={hhName}
                    onChange={(e) => setHhName(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase5.units.birdsCount}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={hhBirds}
                    onChange={(e) => setHhBirds(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase5.units.breedLabel}
                  </label>
                  <input
                    value={hhBreed}
                    onChange={(e) => setHhBreed(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase5.units.housedAtLabel}
                  </label>
                  <input
                    type="date"
                    value={hhHousedAt}
                    onChange={(e) => setHhHousedAt(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase5.units.phaseLabel}
                  </label>
                  <select
                    value={hhPhase}
                    onChange={(e) => setHhPhase(e.target.value as HenPhase)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm bg-white"
                  >
                    {(['cria', 'recria', 'postura'] as HenPhase[]).map((p) => (
                      <option key={p} value={p}>
                        {t.phase5.units.phases[p]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  Equipamentos (separados por vírgula)
                </label>
                <input
                  value={hhEquipment}
                  onChange={(e) => setHhEquipment(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#08324A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={hhActive}
                  onChange={(e) => setHhActive(e.target.checked)}
                  className="rounded accent-[#0E7C86]"
                />
                Galpão ativo
              </label>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-[#0E7C86] text-white text-sm font-semibold hover:bg-[#08324A] cursor-pointer"
                >
                  {t.common.save}
                </button>
                {editingHhId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingHhId(null);
                      setHhName('');
                    }}
                    className="px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A] cursor-pointer"
                  >
                    {t.common.cancel}
                  </button>
                )}
              </div>

              <div className="pt-3 border-t border-[#0E7C86]/10 space-y-2">
                {henHouses.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between p-3 rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/10 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#08324A]">
                        {h.name} · {h.birds} aves ({t.phase5.units.phases[h.phase]})
                      </p>
                      <p className="text-[#08324A]/65">
                        {h.breed} · Alojadas: {h.housedAt}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingHhId(h.id || null);
                        setHhName(h.name);
                        setHhBirds(h.birds);
                        setHhBreed(h.breed);
                        setHhHousedAt(h.housedAt);
                        setHhPhase(h.phase);
                        setHhEquipment(h.equipment.join(', '));
                        setHhActive(h.active);
                      }}
                      className="text-[#0E7C86] font-semibold hover:underline cursor-pointer"
                    >
                      {t.common.edit}
                    </button>
                  </div>
                ))}
              </div>
            </form>

            {/* Daily Egg Log */}
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
              <h2 className="font-display text-lg font-bold text-[#08324A]">
                {t.phase5.units.eggLogTitle}
              </h2>
              <form onSubmit={handleSaveEggLog} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    required
                    value={eggHenHouseId}
                    onChange={(e) => setEggHenHouseId(e.target.value)}
                    className="px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm bg-white"
                  >
                    {henHouses.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="date"
                    required
                    value={eggDate}
                    onChange={(e) => setEggDate(e.target.value)}
                    className="px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                  />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-[#08324A]">
                      {t.phase5.units.collectedLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={eggCollected}
                      onChange={(e) => setEggCollected(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-[#08324A]">
                      {t.phase5.units.brokenLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={eggBroken}
                      onChange={(e) => setEggBroken(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-[#08324A]">
                      {t.phase5.units.soldEggsLabel}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={eggSold}
                      onChange={(e) => setEggSold(Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                    />
                  </div>
                </div>
                <input
                  value={eggNotes}
                  onChange={(e) => setEggNotes(e.target.value)}
                  placeholder="Observações..."
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                />
                <button
                  type="submit"
                  disabled={busy || !eggHenHouseId}
                  className="w-full px-4 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#e07d1d] disabled:opacity-50 cursor-pointer"
                >
                  Registrar coleta
                </button>
              </form>

              <div className="space-y-2 max-h-80 overflow-y-auto pr-1 pt-2 border-t border-[#0E7C86]/10">
                {eggs.slice(0, 25).map((eg) => (
                  <div
                    key={eg.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F5FAFA] text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#08324A] tabular-nums">
                        {eg.date} · {hhMap.get(eg.henHouseId)?.name || eg.henHouseId}
                      </p>
                      <p className="text-[#08324A]/70 tabular-nums">
                        Coletados: {eg.collected} · Quebrados: {eg.broken} · Vendidos: {eg.sold}
                      </p>
                    </div>
                    {eg.id && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteEggProduction(eg.id!);
                          await loadAll();
                        }}
                        className="p-1.5 text-[#E85D4A] hover:bg-[#E85D4A]/10 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ENGORDA CURTA */}
      {tab === 'engorda' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleCreateBatch}
              className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4 h-fit"
            >
              <h2 className="font-display text-lg font-bold text-[#08324A]">
                {t.phase5.units.newBatchBtn}
              </h2>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase5.units.batchNameLabel}
                </label>
                <input
                  required
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  Tanque interno (exclusivo da empresa)
                </label>
                <select
                  required
                  value={batchTankId}
                  onChange={(e) => setBatchTankId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm bg-white"
                >
                  {internalTanks.length === 0 ? (
                    <option value="">Cadastre um tanque na unidade Engorda Curta</option>
                  ) : (
                    internalTanks.map((tk) => (
                      <option key={tk.id} value={tk.id}>
                        {tk.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">Data inicial</label>
                  <input
                    type="date"
                    value={batchStartDate}
                    onChange={(e) => setBatchStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase5.units.batchStatusLabel}
                  </label>
                  <select
                    value={batchStatus}
                    onChange={(e) => setBatchStatus(e.target.value as InternalBatchStatus)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm bg-white"
                  >
                    <option value="ativo">Ativo</option>
                    <option value="despesca">Despesca</option>
                    <option value="encerrado">Encerrado</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase5.units.initialCountLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={batchInitialCount}
                    onChange={(e) => setBatchInitialCount(Number(e.target.value) || 1)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase5.units.initialWeightGLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={batchInitialWeightG}
                    onChange={(e) => setBatchInitialWeightG(Number(e.target.value) || 500)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase5.units.juvenileCostUsdLabel}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={batchJuvenileCost}
                    onChange={(e) => setBatchJuvenileCost(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase5.units.targetWeightGLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={batchTargetWeightG}
                    onChange={(e) => setBatchTargetWeightG(Number(e.target.value) || 1200)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                  />
                </div>
              </div>
              <input
                value={batchNotes}
                onChange={(e) => setBatchNotes(e.target.value)}
                placeholder="Notas do lote..."
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              />
              <button
                type="submit"
                disabled={busy || internalTanks.length === 0}
                className="w-full px-4 py-2.5 rounded-xl bg-[#0E7C86] text-white text-sm font-semibold hover:bg-[#08324A] disabled:opacity-50 cursor-pointer"
              >
                {t.phase5.units.newBatchBtn}
              </button>
            </form>

            <div className="lg:col-span-2 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white rounded-3xl p-4 border border-[#0E7C86]/12 shadow-sm">
                  <p className="text-xs text-[#08324A]/65">Entradas da unidade (Caixa)</p>
                  <p className="font-display text-xl font-bold text-[#2BB673] tabular-nums">
                    {formatCurrencyUsd(engordaLedgerTotals.inflows)}
                  </p>
                </div>
                <div className="bg-white rounded-3xl p-4 border border-[#0E7C86]/12 shadow-sm">
                  <p className="text-xs text-[#08324A]/65">Saídas da unidade (Caixa)</p>
                  <p className="font-display text-xl font-bold text-[#E85D4A] tabular-nums">
                    {formatCurrencyUsd(engordaLedgerTotals.outflows)}
                  </p>
                </div>
                <div className="bg-white rounded-3xl p-4 border border-[#0E7C86]/12 shadow-sm">
                  <p className="text-xs text-[#08324A]/65">Resultado Engorda Curta</p>
                  <p className="font-display text-xl font-bold text-[#08324A] tabular-nums">
                    {formatCurrencyUsd(engordaLedgerTotals.net)}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-3">
                <h3 className="font-display text-base font-bold text-[#08324A]">Lotes cadastrados</h3>
                {batches.length === 0 ? (
                  <p className="text-sm text-[#08324A]/60">Nenhum lote de engorda curta cadastrado.</p>
                ) : (
                  <div className="space-y-2">
                    {batches.map((b) => (
                      <div
                        key={b.id}
                        className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 cursor-pointer ${
                          selectedBatchId === b.id
                            ? 'bg-[#0E7C86]/8 border-[#0E7C86]'
                            : 'bg-[#F5FAFA] border-[#0E7C86]/12'
                        }`}
                        onClick={() => setSelectedBatchId(b.id || '')}
                      >
                        <div>
                          <p className="font-display font-bold text-sm text-[#08324A]">{b.name}</p>
                          <p className="text-xs text-[#08324A]/70 tabular-nums">
                            {tankMap.get(b.tankId)?.name || b.tankId} · {b.initialCount} juvenis ({b.initialWeightG}g → {b.targetWeightG}g) · Custo {formatCurrencyUsd(b.juvenilePriceUsd)}
                          </p>
                        </div>
                        <select
                          value={b.status}
                          onClick={(e) => e.stopPropagation()}
                          onChange={async (e) => {
                            if (!b.id) return;
                            await updateInternalBatch(b.id, {
                              status: e.target.value as InternalBatchStatus,
                            });
                            await loadAll();
                          }}
                          className="px-2.5 py-1.5 rounded-xl border border-[#0E7C86]/25 text-xs bg-white font-semibold"
                        >
                          <option value="ativo">Ativo</option>
                          <option value="despesca">Despesca</option>
                          <option value="encerrado">Encerrado</option>
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {selectedBatch && firebaseUser && (
                <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-3">
                  <h3 className="font-display text-base font-bold text-[#08324A]">
                    Biometrias do lote: {selectedBatch.name}
                  </h3>
                  <BiometricsPanel
                    cycleId={selectedBatch.id!}
                    tankId={selectedBatch.tankId}
                    tankName={tankMap.get(selectedBatch.tankId)?.name || selectedBatch.name}
                    biometrics={batchBiometrics}
                    createdBy={firebaseUser.uid}
                    onChanged={async () => {
                      const updated = await listBiometricsForAdmin(selectedBatch.id!);
                      setBatchBiometrics(updated);
                    }}
                    allowDelete
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: CAIXA DA EMPRESA */}
      {tab === 'ledger' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm">
              <p className="text-xs text-[#08324A]/65">{t.phase5.units.ledgerBalanceLabel}</p>
              <p
                className={`font-display text-2xl font-bold tabular-nums mt-1 ${
                  ledgerSummary.balanceUsd >= 0 ? 'text-[#08324A]' : 'text-[#E85D4A]'
                }`}
              >
                {formatCurrencyUsd(ledgerSummary.balanceUsd)}
              </p>
            </div>
            <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm">
              <p className="text-xs text-[#08324A]/65">{t.phase5.units.ledgerInflowsLabel}</p>
              <p className="font-display text-2xl font-bold text-[#2BB673] tabular-nums mt-1">
                {formatCurrencyUsd(ledgerSummary.totalInflowsUsd)}
              </p>
            </div>
            <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm">
              <p className="text-xs text-[#08324A]/65">{t.phase5.units.ledgerOutflowsLabel}</p>
              <p className="font-display text-2xl font-bold text-[#E85D4A] tabular-nums mt-1">
                {formatCurrencyUsd(ledgerSummary.totalOutflowsUsd)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {ledgerSummary.monthlySeries.length > 0 && (
              <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-2">
                <h3 className="font-display text-sm font-bold text-[#08324A]">
                  {t.phase5.units.monthlyLedgerChart}
                </h3>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={ledgerSummary.monthlySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEF" />
                      <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="inflowsUsd" name="Entradas" fill="#2BB673" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="outflowsUsd" name="Saídas" fill="#E85D4A" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {byUnitChartData.length > 0 && (
              <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-2">
                <h3 className="font-display text-sm font-bold text-[#08324A]">
                  {t.phase5.units.unitResultChart}
                </h3>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={byUnitChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEF" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="entradas" name="Entradas" fill="#0E7C86" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="saidas" name="Saídas" fill="#F28C28" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* New Company Ledger Entry */}
            <form
              onSubmit={handleSaveLedger}
              className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-3"
            >
              <h2 className="font-display text-lg font-bold text-[#08324A]">
                {t.phase5.units.newLedgerEntryTitle}
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="date"
                  required
                  value={ledDate}
                  onChange={(e) => setLedDate(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                />
                <select
                  value={ledType}
                  onChange={(e) => setLedType(e.target.value as LedgerEntryType)}
                  className="px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm bg-white"
                >
                  <option value="entrada">Entrada (+)</option>
                  <option value="saida">Saída (-)</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={ledOrigin}
                  onChange={(e) => setLedOrigin(e.target.value as LedgerOrigin)}
                  className="px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm bg-white"
                >
                  {(Object.keys(t.phase5.units.ledgerOrigins) as LedgerOrigin[]).map((orig) => (
                    <option key={orig} value={orig}>
                      {t.phase5.units.ledgerOrigins[orig]}
                    </option>
                  ))}
                </select>
                <select
                  value={ledUnitId}
                  onChange={(e) => setLedUnitId(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm bg-white"
                >
                  <option value="">Geral da empresa</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  required
                  min={0.01}
                  step="0.01"
                  value={ledAmountUsd || ''}
                  onChange={(e) => setLedAmountUsd(Number(e.target.value) || 0)}
                  placeholder="Valor (US$)"
                  className="px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                />
                <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-[#0E7C86]/35 text-xs text-[#0E7C86] cursor-pointer">
                  <Upload className="w-4 h-4 shrink-0" />
                  <span className="truncate">{ledFile ? ledFile.name : 'Comprovante (opcional)'}</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => setLedFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
              <input
                required
                value={ledDesc}
                onChange={(e) => setLedDesc(e.target.value)}
                placeholder="Descrição do lançamento..."
                className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full px-4 py-2.5 rounded-xl bg-[#0E7C86] text-white text-sm font-semibold hover:bg-[#08324A] cursor-pointer"
              >
                Lançar no Caixa da Empresa
              </button>
            </form>

            {/* Aporte da empresa ao ciclo */}
            <form
              onSubmit={handleSendAdvance}
              className="bg-[#FFF6E6] rounded-3xl p-5 sm:p-6 border border-[#F28C28]/30 shadow-sm space-y-3 h-fit"
            >
              <h2 className="font-display text-lg font-bold text-[#08324A]">
                {t.phase5.units.advanceToCycleTitle}
              </h2>
              <p className="text-xs text-[#08324A]/75 leading-relaxed">
                Registra uma saída no Caixa da Empresa e adiciona um aporte transparente visível aos cotistas do ciclo selecionado.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  required
                  value={advCycleId}
                  onChange={(e) => setAdvCycleId(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm bg-white"
                >
                  {cycles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  required
                  value={advDate}
                  onChange={(e) => setAdvDate(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm bg-white tabular-nums"
                />
              </div>
              <input
                type="number"
                required
                min={0.01}
                step="0.01"
                value={advAmountUsd || ''}
                onChange={(e) => setAdvAmountUsd(Number(e.target.value) || 0)}
                placeholder="Valor do aporte (US$)"
                className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm bg-white tabular-nums"
              />
              <input
                required
                value={advDesc}
                onChange={(e) => setAdvDesc(e.target.value)}
                placeholder="Motivo (ex: Adiantamento emergencial de ração)"
                className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm bg-white"
              />
              <button
                type="submit"
                disabled={busy || !advCycleId}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#e07d1d] cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {t.phase5.units.advanceToCycleBtn}
              </button>
            </form>
          </div>

          {openRecoveryCredits.length > 0 && (
            <form
              onSubmit={handlePayRecoveryFromLedger}
              className="bg-[#FFF6E6] rounded-3xl p-5 sm:p-6 border border-[#F28C28]/35 shadow-sm space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-[#F28C28]" />
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#08324A]">
                      Pagar saldo a recuperar (Caixa da Empresa)
                    </h2>
                    <p className="text-xs text-[#08324A]/75">
                      Ordem do mais antigo para o mais novo. Saldo disponível:{' '}
                      <strong>{formatCurrencyUsd(ledgerSummary.balanceUsd)}</strong>
                    </p>
                  </div>
                </div>
                <input
                  type="date"
                  required
                  value={recoveryPayDate}
                  onChange={(e) => setRecoveryPayDate(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs bg-white tabular-nums"
                />
              </div>

              <div className="space-y-2">
                {openRecoveryCredits.map((credit) => {
                  const owed = Number(Math.max(0, credit.amountUsd - credit.paidUsd).toFixed(2));
                  const val = credit.id ? recoveryPayUsd[credit.id] ?? 0 : 0;
                  return (
                    <div
                      key={credit.id}
                      className="bg-white rounded-2xl p-3.5 border border-[#F28C28]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-semibold text-[#08324A]">
                          {credit.originCycleName} · Investidor {credit.userId}
                        </p>
                        <p className="text-[#08324A]/65 tabular-nums">
                          Saldo em aberto: US$ {owed.toFixed(2)} (total US$ {credit.amountUsd.toFixed(2)} · já pago US$ {credit.paidUsd.toFixed(2)})
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <label className="text-[11px] text-[#08324A]/70">Pagar (US$)</label>
                        <input
                          type="number"
                          min={0}
                          max={owed}
                          step="0.01"
                          value={val}
                          onChange={(e) => {
                            if (!credit.id) return;
                            const nextVal = Math.max(0, Math.min(owed, Number(e.target.value) || 0));
                            setRecoveryPayUsd((prev) => ({ ...prev, [credit.id!]: nextVal }));
                          }}
                          className="w-28 px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/25 text-xs text-right tabular-nums"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={busy || ledgerSummary.balanceUsd <= 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] disabled:opacity-45 cursor-pointer"
              >
                <Wallet className="w-4 h-4" />
                Pagar com Caixa da Empresa
              </button>
            </form>
          )}

          {/* Ledger Table */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-[#08324A]">
                Extrato do Caixa da Empresa ({filteredLedger.length})
              </h3>
              <select
                value={ledgerFilterUnit}
                onChange={(e) => {
                  setLedgerFilterUnit(e.target.value);
                  setLedgerPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs bg-white font-semibold"
              >
                <option value="all">Todas as unidades</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#0E7C86]/12 text-[#08324A]/60">
                    <th className="py-2 pr-3">Data</th>
                    <th className="py-2 pr-3">Tipo / Origem</th>
                    <th className="py-2 pr-3">Unidade</th>
                    <th className="py-2 pr-3">Descrição</th>
                    <th className="py-2 pr-3 text-right">Valor</th>
                    <th className="py-2 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0E7C86]/10">
                  {paginatedLedger.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-2.5 pr-3 tabular-nums whitespace-nowrap">{entry.date}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            entry.type === 'entrada' ? 'text-[#2BB673]' : 'text-[#E85D4A]'
                          }`}
                        >
                          {entry.type === 'entrada' ? (
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          )}
                          {t.phase5.units.ledgerOrigins[entry.origin] || entry.origin}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        {entry.unitId ? unitMap.get(entry.unitId)?.name || entry.unitId : 'Geral'}
                      </td>
                      <td className="py-2.5 pr-3">{entry.description}</td>
                      <td className="py-2.5 pr-3 text-right font-bold tabular-nums whitespace-nowrap">
                        {entry.type === 'entrada' ? '+' : '-'} {formatCurrencyUsd(entry.amountUsd)}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {entry.receiptUrl && (
                            <a
                              href={entry.receiptUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#0E7C86] hover:underline"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {entry.id && (
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteCompanyLedgerEntry(entry.id!);
                                await loadAll();
                              }}
                              className="text-[#E85D4A] hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {ledgerTotalPages > 1 && (
              <div className="flex items-center justify-end gap-2 pt-2 text-xs">
                <button
                  type="button"
                  disabled={ledgerPage <= 1}
                  onClick={() => setLedgerPage((p) => p - 1)}
                  className="px-3 py-1.5 rounded-lg border border-[#0E7C86]/20 disabled:opacity-40 cursor-pointer"
                >
                  Anterior
                </button>
                <span className="tabular-nums">
                  {ledgerPage} / {ledgerTotalPages}
                </span>
                <button
                  type="button"
                  disabled={ledgerPage >= ledgerTotalPages}
                  onClick={() => setLedgerPage((p) => p + 1)}
                  className="px-3 py-1.5 rounded-lg border border-[#0E7C86]/20 disabled:opacity-40 cursor-pointer"
                >
                  Próxima
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: OPERATOR EXPENSES */}
      {tab === 'opExpenses' && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-[#08324A]">
              {t.phase5.units.pendingOpExpensesTitle}
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOpFilter('pendente')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  opFilter === 'pendente' ? 'bg-[#08324A] text-white' : 'bg-[#F5FAFA] text-[#08324A]'
                }`}
              >
                Pendentes ({pendingOpCount})
              </button>
              <button
                type="button"
                onClick={() => setOpFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                  opFilter === 'all' ? 'bg-[#08324A] text-white' : 'bg-[#F5FAFA] text-[#08324A]'
                }`}
              >
                Todos ({opExpenses.length})
              </button>
            </div>
          </div>

          {filteredOpExpenses.length === 0 ? (
            <p className="text-sm text-[#08324A]/60 py-6 text-center">
              Nenhum gasto enviado pelo operador neste filtro.
            </p>
          ) : (
            <div className="space-y-4">
              {filteredOpExpenses.map((item) => {
                const cfg = (item.id && approvalTargets[item.id]) || {
                  targetKind: item.targetKind,
                  cycleId: item.cycleId || cycles[0]?.id || '',
                  tankId: item.tankId || '',
                  unitId: item.unitId || 'unit-granja',
                  categoryId: item.categoryId || 'outros',
                };
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-[#F5FAFA] p-4 border border-[#0E7C86]/12 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-[#0E7C86] tabular-nums">
                            {item.date}
                          </span>
                          <span className="text-xs font-semibold text-[#08324A]">
                            Operador: {item.createdByName || item.createdBy}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              item.status === 'aprovado'
                                ? 'bg-[#2BB673]/15 text-[#2BB673]'
                                : item.status === 'recusado'
                                  ? 'bg-[#E85D4A]/15 text-[#E85D4A]'
                                  : 'bg-[#FFF6E6] text-[#F28C28]'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-[#08324A]">{item.description}</p>
                        <p className="text-xs text-[#08324A]/70 tabular-nums">
                          {item.currency} {item.amount.toLocaleString('pt-BR')} (~
                          {formatCurrencyUsd(item.amountUsd)})
                        </p>
                        {item.rejectReason && (
                          <p className="text-xs text-[#E85D4A]">Motivo: {item.rejectReason}</p>
                        )}
                      </div>

                      {item.receiptUrl && (
                        <a
                          href={item.receiptUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#0E7C86]/20 text-xs font-semibold text-[#0E7C86] hover:bg-[#0E7C86]/5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Ver nota/comprovante
                        </a>
                      )}
                    </div>

                    {item.status === 'pendente' && item.id && (
                      <div className="pt-3 border-t border-[#0E7C86]/12 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          <select
                            value={cfg.targetKind}
                            onChange={(e) =>
                              setApprovalTargets((prev) => ({
                                ...prev,
                                [item.id!]: {
                                  ...cfg,
                                  targetKind: e.target.value as 'ciclo' | 'unidade_interna',
                                },
                              }))
                            }
                            className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs bg-white font-semibold"
                          >
                            <option value="ciclo">{t.phase5.units.targetCycle}</option>
                            <option value="unidade_interna">
                              {t.phase5.units.targetInternalUnit}
                            </option>
                          </select>

                          {cfg.targetKind === 'ciclo' ? (
                            <>
                              <select
                                value={cfg.cycleId}
                                onChange={(e) =>
                                  setApprovalTargets((prev) => ({
                                    ...prev,
                                    [item.id!]: { ...cfg, cycleId: e.target.value },
                                  }))
                                }
                                className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs bg-white"
                              >
                                <option value="">Selecione o ciclo</option>
                                {cycles.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={cfg.tankId}
                                onChange={(e) =>
                                  setApprovalTargets((prev) => ({
                                    ...prev,
                                    [item.id!]: { ...cfg, tankId: e.target.value },
                                  }))
                                }
                                className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs bg-white"
                              >
                                <option value="">Geral do ciclo</option>
                                {publicTanks.map((tk) => (
                                  <option key={tk.id} value={tk.id}>
                                    {tk.name}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={cfg.categoryId}
                                onChange={(e) =>
                                  setApprovalTargets((prev) => ({
                                    ...prev,
                                    [item.id!]: { ...cfg, categoryId: e.target.value },
                                  }))
                                }
                                className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs bg-white"
                              >
                                {categories.map((cat) => (
                                  <option key={cat.id} value={cat.id}>
                                    {cat.name}
                                  </option>
                                ))}
                              </select>
                            </>
                          ) : (
                            <select
                              value={cfg.unitId}
                              onChange={(e) =>
                                setApprovalTargets((prev) => ({
                                  ...prev,
                                  [item.id!]: { ...cfg, unitId: e.target.value },
                                }))
                              }
                              className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs bg-white sm:col-span-3"
                            >
                              {internalUnits.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>

                        {rejectingId === item.id ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              placeholder="Motivo da recusa..."
                              className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-[#E85D4A]/40 text-xs bg-white"
                            />
                            <button
                              type="button"
                              onClick={() => void handleRejectOpExpense(item.id!)}
                              disabled={busy || !rejectReason.trim()}
                              className="px-3 py-2 rounded-xl bg-[#E85D4A] text-white text-xs font-semibold cursor-pointer"
                            >
                              Confirmar recusa
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingId(null);
                                setRejectReason('');
                              }}
                              className="px-3 py-2 rounded-xl bg-white border border-[#0E7C86]/20 text-xs cursor-pointer"
                            >
                              {t.common.cancel}
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleApproveOpExpense(item)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2BB673] text-white text-xs font-semibold hover:bg-[#239c62] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              {t.phase5.units.approveBtn}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setRejectingId(item.id!);
                                setRejectReason('');
                              }}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E85D4A]/10 text-[#E85D4A] text-xs font-semibold hover:bg-[#E85D4A]/15 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              {t.phase5.units.rejectBtn}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
