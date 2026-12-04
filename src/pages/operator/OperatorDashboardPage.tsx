import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Egg,
  Plus,
  Receipt,
  Upload,
  Users,
} from 'lucide-react';
import type {
  Biometric,
  CurrencyCode,
  Cycle,
  CycleTankAllocation,
  EggProduction,
  ExpenseCategory,
  FarmUnit,
  HenHouse,
  InternalBatch,
  OperatorExpense,
  Tank,
  TankPostMediaItem,
  TankPostType,
  VisitBooking,
} from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { listCycles, listCycleTanks } from '@/src/services/firebase/cycles';
import { listTanks } from '@/src/services/firebase/tanks';
import { listExpenseCategories } from '@/src/services/firebase/finance';
import { getGlobalSettings } from '@/src/services/firebase/settings';
import {
  createTankPost,
  listBiometricsForAdmin,
  uploadProductionMedia,
} from '@/src/services/firebase/production';
import {
  createEggProduction,
  listEggProduction,
  listHenHouses,
  listInternalBatches,
  listOperatorExpensesForUser,
  listUnits,
  submitOperatorExpense,
  uploadOperatorReceipt,
} from '@/src/services/firebase/units';
import {
  listVisitsForStaff,
  updateVisitStatus,
  uploadVisitPhoto,
} from '@/src/services/firebase/visits';
import { BiometricsPanel } from '@/src/components/production/BiometricsPanel';
import { ImageWithFallback } from '@/src/components/ImageWithFallback';

type OperatorFlow = 'biometric' | 'post' | 'eggs' | 'expense' | 'visits';

export function OperatorDashboardPage() {
  const { firebaseUser, profile } = useAuth();
  const { t } = useI18n();

  const [activeFlow, setActiveFlow] = useState<OperatorFlow>('biometric');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [tanks, setTanks] = useState<Tank[]>([]);
  const [units, setUnits] = useState<FarmUnit[]>([]);
  const [batches, setBatches] = useState<InternalBatch[]>([]);
  const [henHouses, setHenHouses] = useState<HenHouse[]>([]);
  const [eggLogs, setEggLogs] = useState<EggProduction[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [myExpenses, setMyExpenses] = useState<OperatorExpense[]>([]);
  const [visits, setVisits] = useState<VisitBooking[]>([]);
  const [usdToPyg, setUsdToPyg] = useState(7800);

  // Flow 1: Biometrics (either Cycle+Tank or Internal Batch)
  const [bioTargetMode, setBioTargetMode] = useState<'cycle' | 'batch'>('cycle');
  const [bioCycleId, setBioCycleId] = useState('');
  const [bioCycleAllocs, setBioCycleAllocs] = useState<CycleTankAllocation[]>([]);
  const [bioTankId, setBioTankId] = useState('');
  const [bioBatchId, setBioBatchId] = useState('');
  const [biometrics, setBiometrics] = useState<Biometric[]>([]);

  // Flow 2: Tank Post
  const [postCycleId, setPostCycleId] = useState('');
  const [postCycleAllocs, setPostCycleAllocs] = useState<CycleTankAllocation[]>([]);
  const [postTankId, setPostTankId] = useState('');
  const [postDate, setPostDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [postType, setPostType] = useState<TankPostType>('biometria');
  const [postTitle, setPostTitle] = useState('');
  const [postText, setPostText] = useState('');
  const [postFiles, setPostFiles] = useState<File[]>([]);

  // Flow 3: Eggs
  const [eggHouseId, setEggHouseId] = useState('');
  const [eggDate, setEggDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [eggCollected, setEggCollected] = useState(400);
  const [eggBroken, setEggBroken] = useState(4);
  const [eggSold, setEggSold] = useState(380);
  const [eggNotes, setEggNotes] = useState('');

  // Flow 4: Operator Expense
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expTargetKind, setExpTargetKind] = useState<'ciclo' | 'unidade_interna'>('unidade_interna');
  const [expCycleId, setExpCycleId] = useState('');
  const [expTankId, setExpTankId] = useState('');
  const [expUnitId, setExpUnitId] = useState('unit-granja');
  const [expCategoryId, setExpCategoryId] = useState('');
  const [expDescription, setExpDescription] = useState('');
  const [expAmount, setExpAmount] = useState(0);
  const [expCurrency, setExpCurrency] = useState<CurrencyCode>('PYG');
  const [expFile, setExpFile] = useState<File | null>(null);

  // Flow 5: Visit Check-in
  const [visitPhotosById, setVisitPhotosById] = useState<Record<string, File | null>>({});

  const tanksMap = useMemo(
    () => Object.fromEntries(tanks.filter((tk) => tk.id).map((tk) => [tk.id!, tk])),
    [tanks]
  );

  const publicTanks = useMemo(
    () => tanks.filter((tk) => tk.visibility !== 'interna'),
    [tanks]
  );

  const internalUnits = useMemo(
    () => units.filter((u) => u.visibility === 'interna'),
    [units]
  );

  const loadAll = async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const [
        cList,
        tList,
        uList,
        bList,
        hhList,
        eList,
        catList,
        opExpList,
        vList,
        settings,
      ] = await Promise.all([
        listCycles(),
        listTanks(),
        listUnits(),
        listInternalBatches(),
        listHenHouses(),
        listEggProduction(),
        listExpenseCategories(),
        listOperatorExpensesForUser(firebaseUser.uid),
        listVisitsForStaff(),
        getGlobalSettings(),
      ]);

      setCycles(cList);
      setTanks(tList);
      setUnits(uList);
      setBatches(bList);
      setHenHouses(hhList);
      setEggLogs(eList);
      setCategories(catList);
      setMyExpenses(opExpList);
      setVisits(vList);
      setUsdToPyg(settings.usdToPyg);

      const activeCycle = cList.find((c) => c.status === 'andamento') || cList[0];
      if (activeCycle?.id) {
        setBioCycleId((prev) => prev || activeCycle.id!);
        setPostCycleId((prev) => prev || activeCycle.id!);
        setExpCycleId((prev) => prev || activeCycle.id!);
      }
      if (bList[0]?.id) {
        setBioBatchId((prev) => prev || bList[0].id!);
      }
      if (hhList[0]?.id) {
        setEggHouseId((prev) => prev || hhList[0].id!);
      }
      if (catList[0]?.id) {
        setExpCategoryId((prev) => prev || catList[0].id!);
      }
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [firebaseUser?.uid]);

  const loadBiometricsForSelection = async () => {
    if (bioTargetMode === 'cycle') {
      if (!bioCycleId) return;
      const [allocs, bios] = await Promise.all([
        listCycleTanks(bioCycleId),
        listBiometricsForAdmin(bioCycleId),
      ]);
      setBioCycleAllocs(allocs);
      setBiometrics(bios);
      if (allocs.length > 0 && !allocs.some((a) => a.tankId === bioTankId)) {
        setBioTankId(allocs[0].tankId);
      }
    } else {
      if (!bioBatchId) return;
      const bios = await listBiometricsForAdmin(bioBatchId);
      setBiometrics(bios);
    }
  };

  useEffect(() => {
    void loadBiometricsForSelection();
  }, [bioTargetMode, bioCycleId, bioBatchId]);

  useEffect(() => {
    if (!postCycleId) return;
    listCycleTanks(postCycleId)
      .then((allocs) => {
        setPostCycleAllocs(allocs);
        if (allocs.length > 0 && !allocs.some((a) => a.tankId === postTankId)) {
          setPostTankId(allocs[0].tankId);
        }
      })
      .catch(() => undefined);
  }, [postCycleId]);

  const activeBatch = useMemo(
    () => batches.find((b) => b.id === bioBatchId) || null,
    [batches, bioBatchId]
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const relevantVisits = useMemo(() => {
    return visits
      .filter((v) => v.status !== 'cancelada')
      .sort((a, b) => {
        const aIsToday = a.slotDate === todayIso ? 0 : 1;
        const bIsToday = b.slotDate === todayIso ? 0 : 1;
        if (aIsToday !== bIsToday) return aIsToday - bIsToday;
        return b.slotDate.localeCompare(a.slotDate);
      })
      .slice(0, 12);
  }, [visits, todayIso]);

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !postCycleId || !postTankId || !postTitle.trim() || !postText.trim()) {
      setErrorMsg(t.common.requiredField);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const mediaItems: TankPostMediaItem[] = [];
      for (const f of postFiles.slice(0, 4)) {
        const up = await uploadProductionMedia(postCycleId, postTankId, f);
        mediaItems.push(up);
      }
      await createTankPost({
        cycleId: postCycleId,
        tankId: postTankId,
        tankName: tanksMap[postTankId]?.name || postTankId,
        date: postDate,
        title: postTitle,
        text: postText,
        media: mediaItems,
        type: postType,
        createdBy: firebaseUser.uid,
      });
      setPostTitle('');
      setPostText('');
      setPostFiles([]);
      setSuccessMsg('Publicação do tanque enviada!');
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEggs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !eggHouseId) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await createEggProduction({
        henHouseId: eggHouseId,
        date: eggDate,
        collected: eggCollected,
        broken: eggBroken,
        sold: eggSold,
        notes: eggNotes,
        createdBy: firebaseUser.uid,
      });
      setEggNotes('');
      const refreshed = await listEggProduction();
      setEggLogs(refreshed);
      setSuccessMsg('Coleta diária de ovos salva!');
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !expDescription.trim() || expAmount <= 0) {
      setErrorMsg(t.common.requiredField);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      let receiptUrl: string | undefined;
      let receiptFileName: string | undefined;
      if (expFile) {
        const up = await uploadOperatorReceipt(firebaseUser.uid, expFile);
        receiptUrl = up.url;
        receiptFileName = up.fileName;
      }

      await submitOperatorExpense({
        date: expDate,
        targetKind: expTargetKind,
        cycleId: expTargetKind === 'ciclo' ? expCycleId || null : null,
        tankId: expTargetKind === 'ciclo' ? expTankId || null : null,
        unitId: expTargetKind === 'unidade_interna' ? expUnitId || null : null,
        categoryId: expCategoryId || null,
        description: expDescription,
        amount: expAmount,
        currency: expCurrency,
        usdToPyg,
        receiptUrl,
        receiptFileName,
        createdBy: firebaseUser.uid,
        createdByName: profile?.fullName || firebaseUser.email || 'Operador',
      });

      setExpDescription('');
      setExpAmount(0);
      setExpFile(null);
      const list = await listOperatorExpensesForUser(firebaseUser.uid);
      setMyExpenses(list);
      setSuccessMsg('Gasto enviado para aprovação do administrador!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleMarkVisitRealized = async (visit: VisitBooking) => {
    if (!visit.id) return;
    setBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const file = visitPhotosById[visit.id];
      const photos = [...(visit.photos || [])];
      if (file) {
        const url = await uploadVisitPhoto(visit.id, file);
        photos.push(url);
      }
      await updateVisitStatus({
        visit,
        status: 'realizada',
        photos,
        actorUid: firebaseUser?.uid,
      });
      setVisitPhotosById((prev) => ({ ...prev, [visit.id!]: null }));
      const refreshed = await listVisitsForStaff();
      setVisits(refreshed);
      setSuccessMsg(`Visita de ${visit.name} marcada como realizada!`);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const flowCards: Array<{
    key: OperatorFlow;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }> = [
    { key: 'biometric', label: t.phase5.operator.cards.biometric, icon: Activity, accent: '#0E7C86' },
    { key: 'post', label: t.phase5.operator.cards.tankPost, icon: Camera, accent: '#F28C28' },
    { key: 'eggs', label: t.phase5.operator.cards.eggs, icon: Egg, accent: '#2BB673' },
    { key: 'expense', label: t.phase5.operator.cards.expense, icon: Receipt, accent: '#08324A' },
    { key: 'visits', label: t.phase5.operator.cards.visits, icon: Users, accent: '#3EC1C9' },
  ];

  if (loading) {
    return (
      <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#08324A]/65 border border-[#0E7C86]/12">
        {t.common.loading}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold text-[#08324A]">
          {t.phase5.operator.title}
        </h1>
        <p className="text-sm text-[#08324A]/70">{t.phase5.operator.subtitle}</p>
      </div>

      {/* 5 Mobile-Friendly Action Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        {flowCards.map((card) => {
          const Icon = card.icon;
          const active = activeFlow === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => {
                setActiveFlow(card.key);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`min-h-[56px] p-3.5 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                active
                  ? 'bg-[#08324A] text-white border-[#08324A] shadow-sm'
                  : 'bg-white text-[#08324A] border-[#0E7C86]/15 hover:border-[#0E7C86]'
              }`}
            >
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: active ? 'rgba(255,255,255,0.14)' : `${card.accent}18`,
                  color: active ? '#3EC1C9' : card.accent,
                }}
              >
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-xs sm:text-sm font-semibold leading-snug">{card.label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 rounded-2xl bg-[#2BB673]/10 border border-[#2BB673]/25 text-sm text-[#2BB673] font-semibold">
          {successMsg}
        </div>
      )}

      {/* FLOW 1: BIOMETRIES */}
      {activeFlow === 'biometric' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#0E7C86]/12 shadow-sm space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setBioTargetMode('cycle')}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  bioTargetMode === 'cycle'
                    ? 'bg-[#0E7C86] text-white'
                    : 'bg-[#F5FAFA] text-[#08324A]'
                }`}
              >
                Ciclo de Cotistas (Tanques Públicos)
              </button>
              <button
                type="button"
                onClick={() => setBioTargetMode('batch')}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                  bioTargetMode === 'batch'
                    ? 'bg-[#0E7C86] text-white'
                    : 'bg-[#F5FAFA] text-[#08324A]'
                }`}
              >
                Engorda Curta (Lotes Internos)
              </button>
            </div>

            {bioTargetMode === 'cycle' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={bioCycleId}
                  onChange={(e) => setBioCycleId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                >
                  {cycles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={bioTankId}
                  onChange={(e) => setBioTankId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                >
                  {bioCycleAllocs.map((a) => (
                    <option key={a.tankId} value={a.tankId}>
                      {tanksMap[a.tankId]?.name || a.tankId}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <select
                value={bioBatchId}
                onChange={(e) => setBioBatchId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} · {tanksMap[b.tankId]?.name || b.tankId}
                  </option>
                ))}
              </select>
            )}
          </div>

          {firebaseUser &&
            ((bioTargetMode === 'cycle' && bioCycleId && bioTankId) ||
              (bioTargetMode === 'batch' && activeBatch?.id)) && (
              <BiometricsPanel
                cycleId={bioTargetMode === 'cycle' ? bioCycleId : activeBatch!.id!}
                tankId={bioTargetMode === 'cycle' ? bioTankId : activeBatch!.tankId}
                tankName={
                  bioTargetMode === 'cycle'
                    ? tanksMap[bioTankId]?.name || bioTankId
                    : activeBatch!.name
                }
                biometrics={biometrics}
                createdBy={firebaseUser.uid}
                onChanged={loadBiometricsForSelection}
                allowDelete={false}
                hideCharts
                compact
              />
            )}
        </div>
      )}

      {/* FLOW 2: TANK POST */}
      {activeFlow === 'post' && (
        <form
          onSubmit={handleSavePost}
          className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase5.operator.cards.tankPost}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={postCycleId}
              onChange={(e) => setPostCycleId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
            >
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={postTankId}
              onChange={(e) => setPostTankId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
            >
              {postCycleAllocs.map((a) => (
                <option key={a.tankId} value={a.tankId}>
                  {tanksMap[a.tankId]?.name || a.tankId}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="date"
              value={postDate}
              onChange={(e) => setPostDate(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
            />
            <select
              value={postType}
              onChange={(e) => setPostType(e.target.value as TankPostType)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
            >
              {(['povoamento', 'biometria', 'despesca', 'aviso'] as TankPostType[]).map((pt) => (
                <option key={pt} value={pt}>
                  {t.phase3.postTypes[pt]}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            placeholder={t.phase3.adminProduction.postTitleLabel}
            maxLength={160}
            value={postTitle}
            onChange={(e) => setPostTitle(e.target.value)}
            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
          />

          <textarea
            rows={3}
            placeholder={t.phase3.adminProduction.postTextLabel}
            maxLength={3000}
            value={postText}
            onChange={(e) => setPostText(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm"
          />

          <label className="min-h-[48px] flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-[#0E7C86]/35 text-xs font-semibold text-[#0E7C86] cursor-pointer hover:bg-[#F5FAFA]">
            <Upload className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {postFiles.length > 0
                ? `${postFiles.length} arquivo(s)`
                : t.phase3.adminProduction.postMediaLabel}
            </span>
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              className="hidden"
              onChange={(e) => setPostFiles(Array.from(e.target.files || []))}
            />
          </label>

          <button
            type="submit"
            disabled={busy || !postTankId}
            className="w-full min-h-[48px] rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] disabled:opacity-50 cursor-pointer"
          >
            {t.phase3.adminProduction.publishPostBtn}
          </button>
        </form>
      )}

      {/* FLOW 3: EGG COLLECTION */}
      {activeFlow === 'eggs' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveEggs}
            className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#08324A]">
              {t.phase5.units.eggLogTitle}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase5.units.henHouseName}
                </label>
                <select
                  value={eggHouseId}
                  onChange={(e) => setEggHouseId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                >
                  {henHouses.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.birds} aves)
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase3.adminFinance.dateLabel}
                </label>
                <input
                  type="date"
                  value={eggDate}
                  onChange={(e) => setEggDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase5.units.collectedLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  value={eggCollected}
                  onChange={(e) => setEggCollected(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase5.units.brokenLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  value={eggBroken}
                  onChange={(e) => setEggBroken(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase5.units.soldEggsLabel}
                </label>
                <input
                  type="number"
                  min={0}
                  value={eggSold}
                  onChange={(e) => setEggSold(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                />
              </div>
            </div>

            <input
              type="text"
              placeholder={t.phase3.adminProduction.notesLabel}
              value={eggNotes}
              onChange={(e) => setEggNotes(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
            />

            <button
              type="submit"
              disabled={busy || !eggHouseId}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2BB673] text-white text-sm font-semibold hover:bg-[#22985f] disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {t.common.save}
            </button>
          </form>

          <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-3">
            <h3 className="font-display text-base font-bold text-[#08324A]">
              Últimas coletas ({eggLogs.slice(0, 7).length})
            </h3>
            <div className="space-y-2">
              {eggLogs.slice(0, 7).map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between p-3 rounded-2xl bg-[#F5FAFA] text-xs tabular-nums"
                >
                  <span className="font-bold text-[#08324A]">{row.date}</span>
                  <span>Coletados: <strong>{row.collected}</strong></span>
                  <span className="text-[#E85D4A]">Quebras: {row.broken}</span>
                  <span className="text-[#2BB673]">Vendidos: {row.sold}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* FLOW 4: PENDING EXPENSE */}
      {activeFlow === 'expense' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSubmitExpense}
            className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#08324A]">
              {t.phase5.operator.cards.expense}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">Destino</label>
                <select
                  value={expTargetKind}
                  onChange={(e) =>
                    setExpTargetKind(e.target.value as 'ciclo' | 'unidade_interna')
                  }
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                >
                  <option value="unidade_interna">Unidade Interna (Granja / Engorda)</option>
                  <option value="ciclo">Ciclo de Cotistas (Tanque Público)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase3.adminFinance.dateLabel}
                </label>
                <input
                  type="date"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
                />
              </div>
            </div>

            {expTargetKind === 'unidade_interna' ? (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  Unidade Interna
                </label>
                <select
                  value={expUnitId}
                  onChange={(e) => setExpUnitId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                >
                  {internalUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={expCycleId}
                  onChange={(e) => setExpCycleId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                >
                  {cycles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={expTankId}
                  onChange={(e) => setExpTankId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                >
                  <option value="">Geral do ciclo</option>
                  {publicTanks.map((tk) => (
                    <option key={tk.id} value={tk.id}>
                      {tk.name}
                    </option>
                  ))}
                </select>
                <select
                  value={expCategoryId}
                  onChange={(e) => setExpCategoryId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <input
              type="text"
              placeholder={t.phase5.operator.expenseNotePlaceholder}
              value={expDescription}
              onChange={(e) => setExpDescription(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
            />

            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={0.01}
                step="0.01"
                placeholder="Valor"
                value={expAmount || ''}
                onChange={(e) => setExpAmount(Number(e.target.value) || 0)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
              />
              <select
                value={expCurrency}
                onChange={(e) => setExpCurrency(e.target.value as CurrencyCode)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              >
                <option value="PYG">PYG (Guarani)</option>
                <option value="USD">USD (Dólar)</option>
              </select>
            </div>

            <label className="min-h-[48px] flex items-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-[#0E7C86]/35 text-xs font-semibold text-[#0E7C86] cursor-pointer hover:bg-[#F5FAFA]">
              <Upload className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {expFile ? expFile.name : 'Fotografar / anexar nota fiscal'}
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                className="hidden"
                onChange={(e) => setExpFile(e.target.files?.[0] || null)}
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[48px] rounded-xl bg-[#08324A] text-white text-sm font-semibold hover:bg-[#0E7C86] disabled:opacity-50 cursor-pointer"
            >
              Enviar gasto para aprovação
            </button>
          </form>

          <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-3">
            <h3 className="font-display text-base font-bold text-[#08324A]">
              {t.phase5.operator.mySubmittedExpenses} ({myExpenses.length})
            </h3>
            <div className="space-y-2.5">
              {myExpenses.map((ex) => (
                <div
                  key={ex.id}
                  className="p-3.5 rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-[#08324A]">{ex.description}</p>
                    <p className="text-xs text-[#08324A]/65 tabular-nums">
                      {ex.date} · US$ {ex.amountUsd.toFixed(2)} ({ex.currency}{' '}
                      {ex.amount.toLocaleString('pt-BR')})
                    </p>
                    {ex.rejectReason && (
                      <p className="text-xs text-[#E85D4A]">Motivo: {ex.rejectReason}</p>
                    )}
                  </div>
                  <span
                    className={`text-xs font-bold uppercase ${
                      ex.status === 'aprovado'
                        ? 'text-[#2BB673]'
                        : ex.status === 'recusado'
                        ? 'text-[#E85D4A]'
                        : 'text-[#F28C28]'
                    }`}
                  >
                    {ex.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* FLOW 5: VISITS & CHECK-IN */}
      {activeFlow === 'visits' && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase5.operator.cards.visits}
          </h2>
          {relevantVisits.length === 0 ? (
            <p className="text-sm text-[#08324A]/65">{t.phase5.operator.todayVisitsEmpty}</p>
          ) : (
            <div className="space-y-3">
              {relevantVisits.map((v) => {
                const isToday = v.slotDate === todayIso;
                return (
                  <div
                    key={v.id}
                    className={`p-4 rounded-2xl border space-y-3 ${
                      isToday
                        ? 'bg-[#FFF6E6] border-[#F28C28]/35'
                        : 'bg-[#F5FAFA] border-[#0E7C86]/10'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-display font-bold text-sm text-[#08324A]">{v.name}</p>
                        <p className="text-xs text-[#08324A]/70 tabular-nums">
                          {v.slotDate} · {v.slotStartTime}–{v.slotEndTime} · {v.people} pessoa(s)
                        </p>
                      </div>
                      <span
                        className={`text-xs font-bold uppercase ${
                          v.status === 'realizada' ? 'text-[#2BB673]' : 'text-[#0E7C86]'
                        }`}
                      >
                        {t.phase5.visits.statuses[v.status]}
                      </span>
                    </div>

                    {v.peopleNames && v.peopleNames.length > 0 && (
                      <p className="text-xs text-[#08324A]/75">
                        Grupo: {v.peopleNames.join(', ')}
                      </p>
                    )}

                    {v.photos && v.photos.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {v.photos.map((url, idx) => (
                          <div key={idx} className="w-24 h-16 rounded-xl overflow-hidden bg-[#08324A]">
                            <ImageWithFallback src={url} alt={v.name} className="w-full h-full object-cover" />
                          </div>
                        ))}
                      </div>
                    )}

                    {v.status !== 'realizada' && (
                      <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                        <label className="min-h-[44px] flex-1 flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-[#0E7C86]/35 bg-white text-xs font-semibold text-[#0E7C86] cursor-pointer">
                          <Camera className="w-4 h-4 shrink-0" />
                          <span className="truncate">
                            {visitPhotosById[v.id!]?.name || t.phase5.operator.attachVisitPhoto}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={(e) =>
                              setVisitPhotosById((prev) => ({
                                ...prev,
                                [v.id!]: e.target.files?.[0] || null,
                              }))
                            }
                          />
                        </label>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleMarkVisitRealized(v)}
                          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#2BB673] text-white text-xs font-semibold hover:bg-[#22985f] disabled:opacity-50 cursor-pointer"
                        >
                          <ClipboardCheck className="w-4 h-4" />
                          {t.phase5.operator.markRealizedBtn}
                        </button>
                      </div>
                    )}

                    {v.status === 'realizada' && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2BB673]">
                        <CheckCircle2 className="w-4 h-4" />
                        Check-in concluído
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
