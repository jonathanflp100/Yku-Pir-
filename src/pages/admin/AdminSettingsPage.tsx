import React, { useEffect, useState } from 'react';
import { Save, CheckCircle2, Sparkles, Lock, AlertTriangle, X, Copy } from 'lucide-react';
import {
  DEFAULT_GLOBAL_SETTINGS,
  DEFAULT_PUBLIC_STATS,
  PAGOPAR_WEBHOOK_URL,
} from '@/src/data/farmConfig';
import { useI18n } from '@/src/i18n';
import { getPublicStats, updatePublicStatsByAdmin } from '@/src/services/firebase/publicData';
import {
  getGlobalSettings,
  getProgramTerminationStatus,
  listRateHistory,
  terminateProgramByAdmin,
  updateGlobalSettings,
  type ProgramTerminationStatus,
} from '@/src/services/firebase/settings';
import { seedPhase2DemoData } from '@/src/services/firebase/seedPhase2';
import type { PublicStats, RateHistoryEntry } from '@/src/types';

export function AdminSettingsPage() {
  const { t } = useI18n();
  const [defaultQuotaPriceUsd, setDefaultQuotaPriceUsd] = useState(
    DEFAULT_GLOBAL_SETTINGS.defaultQuotaPriceUsd
  );
  const [usdToPyg, setUsdToPyg] = useState(DEFAULT_GLOBAL_SETTINGS.usdToPyg);
  const [usdToBrl, setUsdToBrl] = useState(DEFAULT_GLOBAL_SETTINGS.usdToBrl);
  const [reservationHours, setReservationHours] = useState(
    DEFAULT_GLOBAL_SETTINGS.reservationHours
  );
  const [companySharePct, setCompanySharePct] = useState(
    Math.round(DEFAULT_GLOBAL_SETTINGS.defaultCompanyShare * 100)
  );
  const [bankInstructions, setBankInstructions] = useState(
    DEFAULT_GLOBAL_SETTINGS.bankInstructions
  );
  const [whatsapp, setWhatsapp] = useState(DEFAULT_GLOBAL_SETTINGS.whatsapp);
  const [pagoparMode, setPagoparMode] = useState<'sandbox' | 'producao'>('sandbox');
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const [stats, setStats] = useState<PublicStats>(DEFAULT_PUBLIC_STATS);
  const [rateHistory, setRateHistory] = useState<RateHistoryEntry[]>([]);
  const [terminationStatus, setTerminationStatus] = useState<ProgramTerminationStatus | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingStats, setSavingStats] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedConfirmOpen, setSeedConfirmOpen] = useState(false);
  const [terminateConfirmOpen, setTerminateConfirmOpen] = useState(false);
  const [terminating, setTerminating] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const reloadData = async () => {
    const [g, s, rh, term] = await Promise.all([
      getGlobalSettings(),
      getPublicStats(),
      listRateHistory().catch(() => []),
      getProgramTerminationStatus().catch(() => null),
    ]);
    setDefaultQuotaPriceUsd(g.defaultQuotaPriceUsd);
    setUsdToPyg(g.usdToPyg);
    setUsdToBrl(g.usdToBrl);
    setReservationHours(g.reservationHours);
    setCompanySharePct(Math.round(g.defaultCompanyShare * 100));
    setBankInstructions(g.bankInstructions);
    setWhatsapp(g.whatsapp);
    setPagoparMode(g.pagoparMode === 'producao' ? 'producao' : 'sandbox');
    setStats(s);
    setRateHistory(rh);
    setTerminationStatus(term);
  };

  useEffect(() => {
    void reloadData();
  }, []);

  const handleSaveGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSavedNotice(null);
    setErrorMsg(null);
    try {
      await updateGlobalSettings({
        defaultQuotaPriceUsd,
        usdToPyg,
        usdToBrl,
        reservationHours,
        defaultCompanyShare: companySharePct / 100,
        bankInstructions,
        whatsapp,
        pagoparMode,
      });
      await reloadData();
      setSavedNotice(t.investor.profileSaved);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveStats = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStats(true);
    setSavedNotice(null);
    setErrorMsg(null);
    try {
      await updatePublicStatsByAdmin(stats);
      setSavedNotice(t.investor.profileSaved);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setSavingStats(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    setSavedNotice(null);
    setErrorMsg(null);
    try {
      await seedPhase2DemoData();
      setSeedConfirmOpen(false);
      setSavedNotice(t.phase2.adminTanks.seedSuccess);
      await reloadData();
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setSeeding(false);
    }
  };

  const handleTerminateProgram = async () => {
    setTerminating(true);
    setSavedNotice(null);
    setErrorMsg(null);
    try {
      await terminateProgramByAdmin();
      setTerminateConfirmOpen(false);
      setSavedNotice('Programa Ykuá Pirá encerrado formalmente.');
      await reloadData();
    } catch {
      setErrorMsg('Não foi possível encerrar: verifique as 3 condições obrigatórias.');
    } finally {
      setTerminating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
          {t.phase2.adminSettings.title}
        </h1>
        <p className="text-sm text-[#08324A]/70">{t.phase2.adminSettings.subtitle}</p>
      </div>

      {savedNotice && (
        <div className="p-3.5 rounded-xl bg-[#2BB673]/10 border border-[#2BB673]/25 text-sm text-[#2BB673] font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{savedNotice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
          {errorMsg}
        </div>
      )}

      {/* settings/global */}
      <form
        onSubmit={handleSaveGlobal}
        className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-[#0E7C86]/12 space-y-5"
      >
        <h2 className="font-display text-lg font-bold text-[#08324A]">settings/global</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.phase2.adminSettings.defaultQuotaPrice}
            </label>
            <input
              type="number"
              min={1}
              step={1}
              value={defaultQuotaPriceUsd}
              onChange={(e) =>
                setDefaultQuotaPriceUsd(Math.max(1, Math.round(Number(e.target.value) || 200)))
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.phase2.adminSettings.usdToPyg}
            </label>
            <input
              type="number"
              min={1}
              value={usdToPyg}
              onChange={(e) => setUsdToPyg(Number(e.target.value) || 7800)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.phase2.adminSettings.usdToBrl}
            </label>
            <input
              type="number"
              step="0.01"
              min={0.1}
              value={usdToBrl}
              onChange={(e) => setUsdToBrl(Number(e.target.value) || 5.85)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.phase2.adminSettings.reservationHours}
            </label>
            <input
              type="number"
              min={1}
              max={720}
              value={reservationHours}
              onChange={(e) => setReservationHours(Number(e.target.value) || 48)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.phase2.adminSettings.defaultCompanyShare}
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={companySharePct}
              onChange={(e) =>
                setCompanySharePct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.phase2.adminSettings.whatsapp}
            </label>
            <input
              type="text"
              maxLength={30}
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.phase2.adminSettings.pagoparModeLabel}
            </label>
            <select
              value={pagoparMode}
              onChange={(e) =>
                setPagoparMode(e.target.value === 'producao' ? 'producao' : 'sandbox')
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
            >
              <option value="sandbox">{t.phase2.adminSettings.pagoparModeSandbox}</option>
              <option value="producao">{t.phase2.adminSettings.pagoparModeProd}</option>
            </select>
          </div>
        </div>

        <div className="rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/15 p-4 space-y-2">
          <label className="block text-xs font-semibold text-[#08324A]">
            {t.phase2.adminSettings.pagoparWebhookUrlLabel}
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              readOnly
              value={PAGOPAR_WEBHOOK_URL}
              className="flex-1 px-3.5 py-2 rounded-xl border border-[#0E7C86]/20 bg-white text-xs font-mono text-[#08324A]"
            />
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(PAGOPAR_WEBHOOK_URL);
                setCopiedWebhook(true);
                setTimeout(() => setCopiedWebhook(false), 2500);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] cursor-pointer shrink-0"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedWebhook
                ? t.phase2.adminSettings.copiedNotice
                : t.phase2.adminSettings.copyUrlBtn}
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <label className="block text-xs font-medium text-[#08324A]">
            {t.phase2.adminSettings.bankInstructions}
          </label>
          <textarea
            rows={4}
            maxLength={3000}
            value={bankInstructions}
            onChange={(e) => setBankInstructions(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={savingSettings}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] disabled:opacity-50 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {savingSettings ? t.common.saving : t.common.save}
        </button>
      </form>

      {/* publicStats/farm */}
      <form
        onSubmit={handleSaveStats}
        className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-[#0E7C86]/12 space-y-5"
      >
        <h2 className="font-display text-lg font-bold text-[#08324A]">
          {t.home.statsTitle} (publicStats/farm)
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.home.statsLabels.hectares}
            </label>
            <input
              type="number"
              min={0}
              value={stats.hectares}
              onChange={(e) => setStats({ ...stats, hectares: Number(e.target.value) || 0 })}
              className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.home.statsLabels.activeTanks}
            </label>
            <input
              type="number"
              min={0}
              value={stats.activeTanks}
              onChange={(e) => setStats({ ...stats, activeTanks: Number(e.target.value) || 0 })}
              className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.home.statsLabels.kgProduced}
            </label>
            <input
              type="number"
              min={0}
              value={stats.kgProduced}
              onChange={(e) => setStats({ ...stats, kgProduced: Number(e.target.value) || 0 })}
              className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.home.statsLabels.visitsCompleted}
            </label>
            <input
              type="number"
              min={0}
              value={stats.visitsCompleted}
              onChange={(e) =>
                setStats({ ...stats, visitsCompleted: Number(e.target.value) || 0 })
              }
              className="w-full px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <button
            type="submit"
            disabled={savingStats}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#08324A] text-white text-sm font-semibold hover:bg-[#0E7C86] cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {savingStats ? t.common.saving : t.common.save}
          </button>

          <button
            type="button"
            disabled={seeding}
            onClick={() => setSeedConfirmOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFF6E6] border border-[#F28C28]/35 text-[#08324A] text-xs font-semibold hover:bg-[#F28C28]/15 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#F28C28]" />
            {seeding ? t.common.loading : t.phase2.adminTanks.seedBtn}
          </button>
        </div>
      </form>

      {/* Formal Program Termination */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-[#0E7C86]/12 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-[#08324A] flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#F28C28]" />
              Encerrar programa
            </h2>
            <p className="text-xs text-[#08324A]/70">
              Encerramento formal das captações e ciclos do programa de cotas Ykuá Pirá.
            </p>
          </div>
          {terminationStatus?.programClosed && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2BB673]">
              <CheckCircle2 className="w-4 h-4" />
              Programa formalmente encerrado
            </span>
          )}
        </div>

        {terminationStatus && !terminationStatus.programClosed && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div
                className={`rounded-2xl p-3.5 border ${
                  terminationStatus.allCyclesPaid
                    ? 'bg-[#2BB673]/10 border-[#2BB673]/25 text-[#08324A]'
                    : 'bg-[#FFF6E6] border-[#F28C28]/30 text-[#08324A]'
                }`}
              >
                <p className="font-semibold">1. Todos os ciclos com status &ldquo;Pago&rdquo;</p>
                <p className="text-[#08324A]/70 mt-1 tabular-nums">
                  {terminationStatus.allCyclesPaid
                    ? 'Condição atendida'
                    : `${terminationStatus.openCyclesCount} ciclo(s) ainda não pagos`}
                </p>
              </div>
              <div
                className={`rounded-2xl p-3.5 border ${
                  terminationStatus.pendingReservationsCount === 0
                    ? 'bg-[#2BB673]/10 border-[#2BB673]/25 text-[#08324A]'
                    : 'bg-[#FFF6E6] border-[#F28C28]/30 text-[#08324A]'
                }`}
              >
                <p className="font-semibold">2. Nenhuma reserva pendente</p>
                <p className="text-[#08324A]/70 mt-1 tabular-nums">
                  {terminationStatus.pendingReservationsCount === 0
                    ? 'Condição atendida'
                    : `${terminationStatus.pendingReservationsCount} reserva(s) pendente(s)`}
                </p>
              </div>
              <div
                className={`rounded-2xl p-3.5 border ${
                  terminationStatus.openRecoveryCreditsCount === 0
                    ? 'bg-[#2BB673]/10 border-[#2BB673]/25 text-[#08324A]'
                    : 'bg-[#FFF6E6] border-[#F28C28]/30 text-[#08324A]'
                }`}
              >
                <p className="font-semibold">3. Nenhum saldo a recuperar em aberto</p>
                <p className="text-[#08324A]/70 mt-1 tabular-nums">
                  {terminationStatus.openRecoveryCreditsCount === 0
                    ? 'Condição atendida'
                    : `${terminationStatus.openRecoveryCreditsCount} saldo(s) em aberto`}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={!terminationStatus.canCloseProgram || terminating}
              onClick={() => setTerminateConfirmOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E85D4A] text-white text-xs font-semibold hover:bg-[#d24c3a] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              Encerrar programa
            </button>
          </>
        )}
      </div>

      {/* FX Rate History */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-[#0E7C86]/12 space-y-4">
        <h2 className="font-display text-lg font-bold text-[#08324A]">
          Histórico de cotações FX (rateHistory)
        </h2>
        {rateHistory.length === 0 ? (
          <p className="text-xs text-[#08324A]/60">
            Nenhuma alteração de cotação registrada ainda. Ao atualizar PYG ou BRL acima, o histórico passa a ser gravado automaticamente.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#0E7C86]/15 text-[#08324A]/65">
                  <th className="py-2 pr-4">Data / Hora</th>
                  <th className="py-2 pr-4 text-right">USD → PYG</th>
                  <th className="py-2 pr-4 text-right">USD → BRL</th>
                  <th className="py-2">Alterado por</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0E7C86]/10">
                {rateHistory.slice(0, 20).map((rh) => (
                  <tr key={rh.id}>
                    <td className="py-2 pr-4 tabular-nums">
                      {rh.changedAt?.toDate?.().toLocaleString('pt-BR') || '—'}
                    </td>
                    <td className="py-2 pr-4 text-right font-semibold tabular-nums">
                      {rh.usdToPyg.toLocaleString('pt-BR')}
                    </td>
                    <td className="py-2 pr-4 text-right font-semibold tabular-nums">
                      {rh.usdToBrl.toFixed(2)}
                    </td>
                    <td className="py-2 text-[#08324A]/80">{rh.changedByName || rh.changedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Dev/Test Seed Confirmation Modal */}
      {seedConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#F28C28]">
                <AlertTriangle className="w-5 h-5" />
                <h3 className="font-display text-base font-bold text-[#08324A]">
                  Apenas para testes / desenvolvimento
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSeedConfirmOpen(false)}
                className="p-1.5 rounded-lg text-[#08324A]/60 hover:bg-[#F5FAFA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#08324A]/75 leading-relaxed">
              Esta ação grava tanques e ciclos fictícios no Firestore apenas para testes em ambiente
              de desenvolvimento. Nunca execute em produção com dados reais da fazenda.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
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
                onClick={() => void handleSeed()}
                className="px-4 py-2 rounded-xl bg-[#F28C28] text-white text-xs font-semibold hover:bg-[#dc7a1a] disabled:opacity-50 cursor-pointer"
              >
                {seeding ? t.common.loading : 'Confirmar (ambiente de teste)'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Program Termination Confirmation Modal */}
      {terminateConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#08324A]">
                Confirmar encerramento formal do programa
              </h3>
              <button
                type="button"
                onClick={() => setTerminateConfirmOpen(false)}
                className="p-1.5 rounded-lg text-[#08324A]/60 hover:bg-[#F5FAFA] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#08324A]/75 leading-relaxed">
              O site público e a área do investidor exibirão que o programa foi encerrado
              formalmente, bloqueando novos cadastros, novos ciclos e novas reservas. Os extratos e
              históricos continuarão disponíveis para consulta.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setTerminateConfirmOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#08324A]/20 text-xs font-semibold text-[#08324A] cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={terminating}
                onClick={() => void handleTerminateProgram()}
                className="px-4 py-2 rounded-xl bg-[#E85D4A] text-white text-xs font-semibold hover:bg-[#d24c3a] disabled:opacity-50 cursor-pointer"
              >
                {terminating ? t.common.saving : 'Confirmar encerramento'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
