import React, { useEffect, useState } from 'react';
import {
  Plus,
  LayoutGrid,
  Table as TableIcon,
  Edit3,
  Upload,
  Sparkles,
  CheckCircle2,
  X,
} from 'lucide-react';
import type { FarmUnit, Tank, TankShape, TankSpecies, TankStatus } from '@/src/types';
import { useI18n } from '@/src/i18n';
import { FARM_CONFIG } from '@/src/data/farmConfig';
import { calculateTankArea } from '@/src/utils/calculations';
import { createTank, listTanks, updateTank, uploadTankCover } from '@/src/services/firebase/tanks';
import { listUnits } from '@/src/services/firebase/units';
import { seedPhase2DemoData } from '@/src/services/firebase/seedPhase2';
import { ImageWithFallback } from '@/src/components/ImageWithFallback';

const DEFAULT_EQUIPMENT_OPTIONS = [
  'aeradores',
  'respiradores',
  'sensores',
  'refletores',
  'alimentadores',
  'bombas',
];

export function AdminTanksPage() {
  const { t } = useI18n();
  const [tanks, setTanks] = useState<Tank[]>([]);
  const [units, setUnits] = useState<FarmUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [statusFilter, setStatusFilter] = useState<'all' | TankStatus>('all');
  const [seeding, setSeeding] = useState(false);
  const [seedConfirmOpen, setSeedConfirmOpen] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTank, setEditingTank] = useState<Tank | null>(null);
  const [name, setName] = useState('');
  const [species, setSpecies] = useState<TankSpecies>('tilapia');
  const [unitId, setUnitId] = useState('unit-piscicultura');
  const [coverUrl, setCoverUrl] = useState(FARM_CONFIG.images.aerators);
  const [description, setDescription] = useState('');
  const [shape, setShape] = useState<TankShape>('retangular');
  const [diameterM, setDiameterM] = useState<number>(20);
  const [lengthM, setLengthM] = useState<number>(50);
  const [widthM, setWidthM] = useState<number>(25);
  const [equipment, setEquipment] = useState<string[]>(['aeradores']);
  const [customEquip, setCustomEquip] = useState('');
  const [status, setStatus] = useState<TankStatus>('ativo');
  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [list, unitsList] = await Promise.all([listTanks(), listUnits()]);
      setTanks(list);
      setUnits(unitsList);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openCreate = () => {
    setEditingTank(null);
    setName('');
    setSpecies('tilapia');
    setUnitId('unit-piscicultura');
    setCoverUrl(FARM_CONFIG.images.aerators);
    setDescription('');
    setShape('retangular');
    setDiameterM(20);
    setLengthM(50);
    setWidthM(25);
    setEquipment(['aeradores']);
    setCustomEquip('');
    setStatus('ativo');
    setModalOpen(true);
  };

  const openEdit = (tank: Tank) => {
    setEditingTank(tank);
    setName(tank.name);
    setSpecies(tank.species);
    setUnitId(tank.unitId || (tank.visibility === 'interna' ? 'unit-engorda-curta' : 'unit-piscicultura'));
    setCoverUrl(tank.coverUrl);
    setDescription(tank.description);
    setShape(tank.shape);
    setDiameterM(tank.diameterM || 20);
    setLengthM(tank.lengthM || 50);
    setWidthM(tank.widthM || 25);
    setEquipment(tank.equipment || []);
    setCustomEquip('');
    setStatus(tank.status);
    setModalOpen(true);
  };

  const computedArea = calculateTankArea(shape, diameterM, lengthM, widthM);

  const handleToggleEquipment = (item: string) => {
    setEquipment((prev) =>
      prev.includes(item) ? prev.filter((e) => e !== item) : [...prev, item]
    );
  };

  const handleAddCustomEquipment = () => {
    const clean = customEquip.trim().toLowerCase();
    if (!clean) return;
    if (!equipment.includes(clean)) {
      setEquipment((prev) => [...prev, clean]);
    }
    setCustomEquip('');
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    try {
      const id = editingTank?.id || `new_${Date.now()}`;
      const url = await uploadTankCover(id, file);
      setCoverUrl(url);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || computedArea <= 0) {
      setErrorMsg(t.common.requiredField);
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const selectedUnit = units.find((u) => u.id === unitId);
      const payload = {
        name,
        species,
        coverUrl,
        description,
        shape,
        diameterM: shape === 'circular' ? diameterM : undefined,
        lengthM: shape === 'retangular' ? lengthM : undefined,
        widthM: shape === 'retangular' ? widthM : undefined,
        equipment,
        status,
        unitId,
        unit: selectedUnit?.kind || 'piscicultura',
        visibility: selectedUnit?.visibility || 'publica',
      };
      if (editingTank?.id) {
        await updateTank(editingTank.id, payload);
      } else {
        await createTank(payload);
      }
      setModalOpen(false);
      await load();
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setSaving(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      await seedPhase2DemoData();
      setBannerMsg(t.phase2.adminTanks.seedSuccess);
      await load();
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setSeeding(false);
    }
  };

  const filtered = tanks.filter((tank) =>
    statusFilter === 'all' ? true : tank.status === statusFilter
  );

  const statusColor = (s: TankStatus) => {
    if (s === 'ativo') return 'text-[#2BB673]';
    if (s === 'preparacao') return 'text-[#F28C28]';
    if (s === 'manutencao') return 'text-[#E85D4A]';
    return 'text-[#08324A]/50';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
            {t.phase2.adminTanks.title}
          </h1>
          <p className="text-sm text-[#08324A]/70">{t.phase2.adminTanks.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {t.phase2.adminTanks.newTank}
        </button>
      </div>

      {/* Seed CTA when empty */}
      {!loading && tanks.length === 0 && (
        <div className="rounded-3xl bg-[#FFF6E6] border border-[#F28C28]/30 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-display text-base font-bold text-[#08324A]">
              {t.phase2.adminTanks.seedBtn}
            </p>
            <p className="text-xs text-[#08324A]/75">{t.phase2.adminTanks.onlyActiveNote}</p>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={() => setSeedConfirmOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] disabled:opacity-50 shrink-0 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {seeding ? t.common.loading : t.phase2.adminTanks.seedBtn}
          </button>
        </div>
      )}

      {bannerMsg && (
        <div className="p-3.5 rounded-xl bg-[#2BB673]/10 border border-[#2BB673]/25 text-sm text-[#2BB673] font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{bannerMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
          {errorMsg}
        </div>
      )}

      {/* Filters & View Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white border border-[#0E7C86]/15">
          {(['all', 'ativo', 'preparacao', 'manutencao', 'inativo'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === s
                  ? 'bg-[#08324A] text-white'
                  : 'text-[#08324A]/70 hover:text-[#08324A]'
              }`}
            >
              {s === 'all' ? t.phase2.adminTanks.filterAll : t.phase2.tankStatus[s]}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-[#0E7C86]/15 self-start">
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              viewMode === 'cards' ? 'bg-[#0E7C86] text-white' : 'text-[#08324A]/70'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            {t.phase2.adminTanks.viewCards}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              viewMode === 'table' ? 'bg-[#0E7C86] text-white' : 'text-[#08324A]/70'
            }`}
          >
            <TableIcon className="w-3.5 h-3.5" />
            {t.phase2.adminTanks.viewTable}
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#08324A]/65 border border-[#0E7C86]/10">
          {t.common.loading}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center text-sm text-[#08324A]/65 border border-[#0E7C86]/10">
          {t.common.noResults}
        </div>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((tank) => (
            <div
              key={tank.id}
              className="bg-white rounded-3xl overflow-hidden shadow-sm border border-[#0E7C86]/12 flex flex-col"
            >
              <div className="aspect-[16/10] overflow-hidden bg-[#08324A]">
                <ImageWithFallback
                  src={tank.coverUrl}
                  alt={tank.name}
                  className="w-full h-full object-cover"
                  fallbackTitle={tank.name}
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className={`font-semibold ${statusColor(tank.status)}`}>
                      {t.phase2.tankStatus[tank.status]}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        tank.visibility === 'interna'
                          ? 'bg-[#FFF6E6] text-[#F28C28]'
                          : 'bg-[#2BB673]/12 text-[#2BB673]'
                      }`}
                    >
                      {tank.visibility === 'interna' ? 'Interna' : 'Pública'}
                    </span>
                    <span className="text-[#08324A]/60 tabular-nums">
                      {tank.areaM2.toLocaleString('pt-BR')} m²
                    </span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-[#08324A]">{tank.name}</h2>
                  <p className="text-xs text-[#0E7C86] font-medium">
                    {t.phase2.species[tank.species]} ·{' '}
                    {tank.shape === 'circular'
                      ? `${t.phase2.publicTanks.circular} (Ø ${tank.diameterM || 0}m)`
                      : `${t.phase2.publicTanks.retangular} (${tank.lengthM || 0}×${tank.widthM || 0}m)`}
                  </p>
                  <p className="text-xs text-[#08324A]/70 line-clamp-2">{tank.description}</p>
                </div>

                <div className="pt-3 border-t border-[#0E7C86]/10 flex items-center justify-between gap-3">
                  <p className="text-xs text-[#08324A]/60 truncate">
                    {tank.equipment.join(' · ')}
                  </p>
                  <button
                    type="button"
                    onClick={() => openEdit(tank)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#0E7C86] hover:bg-[#0E7C86]/5 shrink-0 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Editar
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-3xl shadow-sm border border-[#0E7C86]/12 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#0E7C86]/15 text-xs text-[#08324A]/65">
                <th className="py-3.5 px-5 font-semibold">{t.phase2.adminTanks.name}</th>
                <th className="py-3.5 px-4 font-semibold">{t.phase2.adminTanks.species}</th>
                <th className="py-3.5 px-4 font-semibold">{t.phase2.adminTanks.shape}</th>
                <th className="py-3.5 px-4 font-semibold text-right">m²</th>
                <th className="py-3.5 px-4 font-semibold">{t.phase2.adminTanks.status}</th>
                <th className="py-3.5 px-5 font-semibold text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0E7C86]/10">
              {filtered.map((tank) => (
                <tr key={tank.id} className="hover:bg-[#F5FAFA]/60">
                  <td className="py-3.5 px-5 font-semibold text-[#08324A]">{tank.name}</td>
                  <td className="py-3.5 px-4">{t.phase2.species[tank.species]}</td>
                  <td className="py-3.5 px-4">
                    {tank.shape === 'circular'
                      ? t.phase2.publicTanks.circular
                      : t.phase2.publicTanks.retangular}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums">
                    {tank.areaM2.toLocaleString('pt-BR')}
                  </td>
                  <td className={`py-3.5 px-4 font-semibold ${statusColor(tank.status)}`}>
                    {t.phase2.tankStatus[tank.status]}
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(tank)}
                      className="text-xs font-semibold text-[#0E7C86] hover:underline cursor-pointer"
                    >
                      Editar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/55 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-xl my-8 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#08324A]">
                {editingTank ? t.phase2.adminTanks.editTank : t.phase2.adminTanks.newTank}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl text-[#08324A]/60 hover:bg-[#F5FAFA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase2.adminTanks.name}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase2.adminTanks.species}
                  </label>
                  <select
                    value={species}
                    onChange={(e) => setSpecies(e.target.value as TankSpecies)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
                  >
                    {(['tilapia', 'pacu', 'carpa', 'camarao', 'policultivo'] as TankSpecies[]).map(
                      (sp) => (
                        <option key={sp} value={sp}>
                          {t.phase2.species[sp]}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  Unidade produtiva
                </label>
                <select
                  value={unitId}
                  onChange={(e) => setUnitId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
                >
                  {units.length === 0 ? (
                    <option value="unit-piscicultura">Piscicultura (Pública)</option>
                  ) : (
                    units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({t.phase5.units.visibilities[u.visibility]})
                      </option>
                    ))
                  )}
                </select>
                {units.find((u) => u.id === unitId)?.visibility === 'interna' && (
                  <p className="text-[11px] font-semibold text-[#F28C28] pt-0.5">
                    Unidade interna: este tanque fica oculto para investidores e nunca entra em ciclos de cotistas.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase2.adminTanks.shape}
                  </label>
                  <select
                    value={shape}
                    onChange={(e) => setShape(e.target.value as TankShape)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
                  >
                    <option value="retangular">{t.phase2.publicTanks.retangular}</option>
                    <option value="circular">{t.phase2.publicTanks.circular}</option>
                  </select>
                </div>

                {shape === 'circular' ? (
                  <div className="sm:col-span-2 space-y-1">
                    <label className="block text-xs font-medium text-[#08324A]">
                      {t.phase2.adminTanks.diameter}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min={1}
                      value={diameterM}
                      onChange={(e) => setDiameterM(Number(e.target.value) || 0)}
                      className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
                    />
                  </div>
                ) : (
                  <>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-[#08324A]">
                        {t.phase2.adminTanks.length}
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min={1}
                        value={lengthM}
                        onChange={(e) => setLengthM(Number(e.target.value) || 0)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-[#08324A]">
                        {t.phase2.adminTanks.width}
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min={1}
                        value={widthM}
                        onChange={(e) => setWidthM(Number(e.target.value) || 0)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
                      />
                    </div>
                  </>
                )}

                <div className="rounded-xl bg-[#F5FAFA] px-3.5 py-2 border border-[#0E7C86]/15">
                  <span className="block text-[11px] text-[#08324A]/60">
                    {t.phase2.adminTanks.areaCalculated}
                  </span>
                  <span className="font-display text-sm font-bold text-[#0E7C86] tabular-nums">
                    {computedArea.toLocaleString('pt-BR')} m²
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase2.adminTanks.status}
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TankStatus)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
                  >
                    {(['ativo', 'preparacao', 'manutencao', 'inativo'] as TankStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {t.phase2.tankStatus[st]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[#08324A]">
                    {t.phase2.adminTanks.coverPhoto}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={coverUrl}
                      onChange={(e) => setCoverUrl(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-xs"
                    />
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#08324A] text-white text-xs font-semibold cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingCover ? '...' : t.phase2.adminTanks.uploadCover}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleCoverUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase2.adminTanks.description}
                </label>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
                />
              </div>

              {/* Equipment */}
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#08324A]">
                  {t.phase2.adminTanks.equipment}
                </label>
                <div className="flex flex-wrap gap-2">
                  {Array.from(new Set([...DEFAULT_EQUIPMENT_OPTIONS, ...equipment])).map((eq) => {
                    const active = equipment.includes(eq);
                    return (
                      <button
                        key={eq}
                        type="button"
                        onClick={() => handleToggleEquipment(eq)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0E7C86] text-white border-[#0E7C86]'
                            : 'bg-[#F5FAFA] text-[#08324A]/75 border-[#0E7C86]/20'
                        }`}
                      >
                        {eq}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    placeholder={t.phase2.adminTanks.addEquipment}
                    value={customEquip}
                    onChange={(e) => setCustomEquip(e.target.value)}
                    className="flex-1 px-3 py-1.5 rounded-xl border border-[#0E7C86]/25 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomEquipment}
                    className="px-3 py-1.5 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#0E7C86] cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#0E7C86]/10">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#08324A]/20 text-xs font-semibold text-[#08324A] cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingCover}
                  className="px-5 py-2 rounded-xl bg-[#F28C28] text-white text-xs font-semibold hover:bg-[#dc7a1a] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? t.common.saving : t.common.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Seed Demo Data Confirmation Modal (Dev / Test Only) */}
      {seedConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#08324A]">
                Apenas para testes / dev
              </h2>
              <button
                type="button"
                onClick={() => setSeedConfirmOpen(false)}
                className="p-1.5 rounded-lg text-[#08324A]/60 hover:bg-[#F5FAFA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs sm:text-sm text-[#08324A]/80 leading-relaxed">
              Esta ação grava tanques e ciclos fictícios de demonstração no Firestore e deve ser usada apenas em ambiente de desenvolvimento ou testes. Deseja continuar?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSeedConfirmOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#08324A]/20 text-xs font-semibold text-[#08324A] cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={seeding}
                onClick={async () => {
                  setSeedConfirmOpen(false);
                  await handleSeed();
                }}
                className="px-4 py-2 rounded-xl bg-[#F28C28] text-white text-xs font-semibold hover:bg-[#dc7a1a] disabled:opacity-50 cursor-pointer"
              >
                {t.common.confirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
