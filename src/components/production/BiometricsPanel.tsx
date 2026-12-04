import React, { useMemo, useState } from 'react';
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
import { Plus, Trash2, Upload } from 'lucide-react';
import type { Biometric } from '@/src/types';
import { useI18n } from '@/src/i18n';
import {
  createBiometric,
  deleteBiometric,
  uploadProductionMedia,
} from '@/src/services/firebase/production';
import { calculateBiometricFCR } from '@/src/utils/calculations';
import { ImageWithFallback } from '@/src/components/ImageWithFallback';

interface BiometricsPanelProps {
  cycleId: string;
  tankId: string;
  tankName: string;
  biometrics: Biometric[];
  createdBy: string;
  onChanged: () => Promise<void> | void;
  allowDelete?: boolean;
  hideCharts?: boolean;
  compact?: boolean;
}

export function BiometricsPanel({
  cycleId,
  tankId,
  tankName,
  biometrics,
  createdBy,
  onChanged,
  allowDelete = true,
  hideCharts = false,
  compact = false,
}: BiometricsPanelProps) {
  const { t } = useI18n();

  const [bioDate, setBioDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [avgWeightG, setAvgWeightG] = useState(250);
  const [estimatedCount, setEstimatedCount] = useState(12000);
  const [feedKg, setFeedKg] = useState(800);
  const [mortalityPct, setMortalityPct] = useState(1.0);
  const [bioNotes, setBioNotes] = useState('');
  const [bioFiles, setBioFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const sortedBiometrics = useMemo(
    () =>
      biometrics
        .filter((b) => b.tankId === tankId)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [biometrics, tankId]
  );

  const fcrStats = useMemo(
    () => calculateBiometricFCR(sortedBiometrics),
    [sortedBiometrics]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cycleId || !tankId || !createdBy) return;
    setBusy(true);
    setErrorMsg(null);
    setSavedNotice(false);
    try {
      const photoUrls: string[] = [];
      for (const file of bioFiles.slice(0, 4)) {
        const up = await uploadProductionMedia(cycleId, tankId, file);
        photoUrls.push(up.url);
      }
      await createBiometric({
        cycleId,
        tankId,
        tankName,
        date: bioDate,
        avgWeightG,
        estimatedCount,
        feedKg,
        mortalityPct,
        notes: bioNotes,
        photos: photoUrls,
        createdBy,
      });
      setBioNotes('');
      setBioFiles([]);
      setSavedNotice(true);
      await onChanged();
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
          {errorMsg}
        </div>
      )}
      {savedNotice && (
        <div className="p-3 rounded-xl bg-[#2BB673]/10 border border-[#2BB673]/25 text-xs font-semibold text-[#2BB673]">
          Biometria registrada com sucesso!
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#0E7C86]/12 shadow-sm space-y-1">
          <p className="text-xs text-[#08324A]/65">{t.phase3.adminProduction.fcrLabel}</p>
          <p className="font-display text-2xl font-bold text-[#0E7C86] tabular-nums">
            {fcrStats.fcr !== null ? fcrStats.fcr.toFixed(2) : '—'}
          </p>
        </div>
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#0E7C86]/12 shadow-sm space-y-1">
          <p className="text-xs text-[#08324A]/65">
            {t.phase3.adminProduction.currentBiomassLabel}
          </p>
          <p className="font-display text-2xl font-bold text-[#08324A] tabular-nums">
            {fcrStats.currentBiomassKg.toLocaleString('pt-BR')} kg
          </p>
        </div>
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#0E7C86]/12 shadow-sm space-y-1">
          <p className="text-xs text-[#08324A]/65">{t.phase3.adminProduction.totalFeedLabel}</p>
          <p className="font-display text-2xl font-bold text-[#08324A] tabular-nums">
            {fcrStats.totalFeedKg.toLocaleString('pt-BR')} kg
          </p>
        </div>
      </div>

      {/* Charts */}
      {!hideCharts && sortedBiometrics.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-3">
            <h3 className="font-display text-base font-bold text-[#08324A]">
              {t.phase3.adminProduction.weightChartTitle}
            </h3>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sortedBiometrics} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEF" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#08324A' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#08324A' }} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="avgWeightG"
                    name="Peso médio (g)"
                    stroke="#0E7C86"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-3">
            <h3 className="font-display text-base font-bold text-[#08324A]">
              {t.phase3.adminProduction.feedChartTitle}
            </h3>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sortedBiometrics} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEF" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#08324A' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#08324A' }} />
                  <Tooltip />
                  <Bar dataKey="feedKg" name="Ração (kg)" fill="#F28C28" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      <div className={compact ? 'space-y-5' : 'grid grid-cols-1 lg:grid-cols-2 gap-6'}>
        {/* Biometric Form */}
        <form
          onSubmit={handleSave}
          className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4"
        >
          <h3 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase3.adminProduction.newBiometricTitle}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.phase3.adminFinance.dateLabel}
              </label>
              <input
                type="date"
                value={bioDate}
                onChange={(e) => setBioDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.phase3.adminProduction.avgWeightG}
              </label>
              <input
                type="number"
                min={1}
                step="0.1"
                value={avgWeightG}
                onChange={(e) => setAvgWeightG(Number(e.target.value) || 0)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.phase3.adminProduction.estimatedCount}
              </label>
              <input
                type="number"
                min={0}
                value={estimatedCount}
                onChange={(e) => setEstimatedCount(Number(e.target.value) || 0)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.phase3.adminProduction.feedKg}
              </label>
              <input
                type="number"
                min={0}
                step="0.1"
                value={feedKg}
                onChange={(e) => setFeedKg(Number(e.target.value) || 0)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.phase3.adminProduction.mortalityPct}
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={mortalityPct}
                onChange={(e) => setMortalityPct(Number(e.target.value) || 0)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.phase3.adminProduction.notesLabel}
            </label>
            <textarea
              rows={2}
              maxLength={1000}
              value={bioNotes}
              onChange={(e) => setBioNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.phase3.adminProduction.photosLabel}
            </label>
            <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-[#0E7C86]/35 text-xs text-[#0E7C86] cursor-pointer hover:bg-[#F5FAFA]">
              <Upload className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {bioFiles.length > 0
                  ? `${bioFiles.length} arquivo(s)`
                  : t.phase2.adminTanks.uploadCover}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => setBioFiles(Array.from(e.target.files || []))}
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={busy || !tankId}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E7C86] text-white text-sm font-semibold hover:bg-[#08324A] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.phase3.adminProduction.saveBiometricBtn}
          </button>
        </form>

        {/* Biometric History */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <h3 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase3.adminProduction.biometricsHistoryTitle} ({sortedBiometrics.length})
          </h3>
          {sortedBiometrics.length === 0 ? (
            <p className="text-sm text-[#08324A]/60">{t.phase3.investorTabs.noBiometricsYet}</p>
          ) : (
            <div className="space-y-3 max-h-[30rem] overflow-y-auto pr-1">
              {[...sortedBiometrics].reverse().map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl bg-[#F5FAFA] p-4 border border-[#0E7C86]/10 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0E7C86] tabular-nums">{b.date}</span>
                    {allowDelete && b.id && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteBiometric(b.id!);
                          await onChanged();
                        }}
                        className="p-1 text-[#E85D4A] hover:bg-[#E85D4A]/10 rounded-lg cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-xs tabular-nums">
                    <div>
                      <span className="text-[#08324A]/60 block">Peso</span>
                      <strong>{b.avgWeightG} g</strong>
                    </div>
                    <div>
                      <span className="text-[#08324A]/60 block">Peixes</span>
                      <strong>{b.estimatedCount.toLocaleString('pt-BR')}</strong>
                    </div>
                    <div>
                      <span className="text-[#08324A]/60 block">Ração</span>
                      <strong>{b.feedKg} kg</strong>
                    </div>
                    <div>
                      <span className="text-[#08324A]/60 block">Mortalidade</span>
                      <strong>{b.mortalityPct}%</strong>
                    </div>
                  </div>
                  {b.notes && <p className="text-xs text-[#08324A]/75">{b.notes}</p>}
                  {b.photos && b.photos.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {b.photos.map((url, idx) => (
                        <div key={idx} className="w-20 h-16 rounded-xl overflow-hidden bg-[#08324A]">
                          <ImageWithFallback
                            src={url}
                            alt={`bio-${idx}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
