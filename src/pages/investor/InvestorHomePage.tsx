import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Coins,
  Layers,
  RefreshCw,
  Calendar,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  AlertTriangle,
  Wallet,
} from 'lucide-react';
import type { Cycle, GlobalSettings, Holding, RecoveryCredit, Reservation, Tank } from '@/src/types';
import { DEFAULT_GLOBAL_SETTINGS } from '@/src/data/farmConfig';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { listMyHoldings, listMyReservations } from '@/src/services/firebase/quotas';
import { listCycles } from '@/src/services/firebase/cycles';
import { listPublicTanks } from '@/src/services/firebase/tanks';
import { getGlobalSettings } from '@/src/services/firebase/settings';
import { listMyRecoveryCredits } from '@/src/services/firebase/recovery';
import { ImageWithFallback } from '@/src/components/ImageWithFallback';

function formatUsd(val: number) {
  return `US$ ${val.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function InvestorHomePage() {
  const { firebaseUser: user } = useAuth();
  const { t } = useI18n();
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [cyclesMap, setCyclesMap] = useState<Record<string, Cycle>>({});
  const [tanksMap, setTanksMap] = useState<Record<string, Tank>>({});
  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_GLOBAL_SETTINGS);
  const [recoveryCredits, setRecoveryCredits] = useState<RecoveryCredit[]>([]);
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
      listMyRecoveryCredits(user.uid).catch(() => []),
    ])
      .then(([h, r, cList, tList, g, rcList]) => {
        if (!active) return;
        setHoldings(h);
        setReservations(r);
        setCyclesMap(Object.fromEntries(cList.filter((c) => c.id).map((c) => [c.id!, c])));
        setTanksMap(Object.fromEntries(tList.filter((tk) => tk.id).map((tk) => [tk.id!, tk])));
        setSettings(g);
        setRecoveryCredits(rcList);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const totalInvestedUsd = holdings.reduce((acc, h) => acc + h.amountUsd, 0);
  const activeQuotas = holdings.reduce((acc, h) => acc + h.quotas, 0);
  const uniqueActiveCycles = Array.from(
    new Set(
      holdings
        .map((h) => h.cycleId)
        .filter((cid) => cyclesMap[cid] && cyclesMap[cid].status !== 'pago')
    )
  );

  const upcomingHarvestDates = uniqueActiveCycles
    .map((cid) => cyclesMap[cid])
    .filter((c): c is Cycle => Boolean(c?.endDate))
    .sort((a, b) => a.endDate.localeCompare(b.endDate));

  const nearestHarvest = upcomingHarvestDates[0]?.endDate || '—';

  const nowMs = Date.now();
  const pendingPaymentRes = reservations.filter(
    (r) =>
      r.status === 'aguardando_pagamento' &&
      (!r.expiresAt || r.expiresAt.toMillis() > nowMs)
  );
  const hasConfirmedRes = reservations.some((r) => r.status === 'confirmada');

  const openRecoveryBalanceUsd = Number(
    recoveryCredits
      .filter((rc) => rc.status === 'aberto')
      .reduce((acc, rc) => acc + Math.max(0, rc.amountUsd - rc.paidUsd), 0)
      .toFixed(2)
  );

  if (loading) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-[#0E7C86]/12 text-sm text-[#08324A]/65">
        {t.common.loading}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
            {t.phase2.investorHome.title}
          </h1>
          <p className="text-sm text-[#08324A]/70 mt-1">{t.common.slogan}</p>
        </div>
        {!settings.programClosed && (
          <Link
            to="/investidor/onde-investir"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] transition-colors shrink-0"
          >
            <Compass className="w-4 h-4" />
            {t.phase2.investorHome.exploreOpportunities}
          </Link>
        )}
      </div>

      {settings.programClosed && (
        <div className="rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/40 p-4 flex items-center gap-3 text-sm font-semibold text-[#08324A]">
          <AlertTriangle className="w-5 h-5 text-[#F28C28] shrink-0" />
          <span>{t.phase2.publicTanks.programClosedBanner}</span>
        </div>
      )}

      {openRecoveryBalanceUsd > 0 && (
        <div className="rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/35 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Wallet className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
            <div className="text-sm text-[#08324A]">
              <p className="font-semibold">{t.phase2.investorHome.recoveryCreditTitle}</p>
              <p className="text-xs text-[#08324A]/80 mt-0.5">
                {t.phase2.investorHome.recoveryCreditText.replace(
                  '{amount}',
                  openRecoveryBalanceUsd.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })
                )}
              </p>
            </div>
          </div>
          <Link
            to="/investidor/extrato"
            className="text-xs font-semibold text-[#0E7C86] hover:underline shrink-0"
          >
            {t.investor.nav.statement} →
          </Link>
        </div>
      )}

      {/* Pending payment reservations alert */}
      {pendingPaymentRes.map((res) => (
        <div
          key={res.id}
          className="rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/40 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <Clock className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
            <div className="text-sm text-[#08324A]">
              <p className="font-semibold">
                {t.phase2.investorInvest.awaitingPaymentTitle} ·{' '}
                {cyclesMap[res.cycleId]?.name || res.cycleId}
              </p>
              <p className="text-xs text-[#08324A]/75 mt-0.5">
                {tanksMap[res.tankId]?.name || res.tankId} · {res.quotas} cotas ·{' '}
                {formatUsd(res.amountUsd)}
              </p>
            </div>
          </div>
          <Link
            to={`/investidor/pagamento/${res.id}`}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] transition-colors shrink-0"
          >
            {t.phase2.investorHoldings.sendProofAction}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ))}

      {/* Confirmed reservation notification */}
      {hasConfirmedRes && (
        <div className="rounded-2xl bg-[#2BB673]/10 border border-[#2BB673]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-medium text-[#08324A]">
            <CheckCircle2 className="w-5 h-5 text-[#2BB673] shrink-0" />
            <span>{t.phase2.investorHome.confirmedAlert}</span>
          </div>
          <Link
            to="/investidor/meus-investimentos"
            className="text-xs font-semibold text-[#0E7C86] hover:underline shrink-0"
          >
            {t.investor.nav.myInvestments} →
          </Link>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-2">
          <div className="w-10 h-10 rounded-xl bg-[#0E7C86]/10 text-[#0E7C86] flex items-center justify-center">
            <Coins className="w-5 h-5" />
          </div>
          <p className="text-xs font-medium text-[#08324A]/65">
            {t.phase2.investorHome.totalInvested}
          </p>
          <p className="font-display text-2xl font-bold text-[#08324A] tabular-nums">
            {formatUsd(totalInvestedUsd)}
          </p>
          <p className="text-[11px] text-[#08324A]/60 tabular-nums">
            ≈ Gs {Math.round(totalInvestedUsd * settings.usdToPyg).toLocaleString('es-PY')} · R${' '}
            {(totalInvestedUsd * settings.usdToBrl).toLocaleString('pt-BR', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}
          </p>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-2">
          <div className="w-10 h-10 rounded-xl bg-[#3EC1C9]/15 text-[#0E7C86] flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </div>
          <p className="text-xs font-medium text-[#08324A]/65">
            {t.phase2.investorHome.activeQuotas}
          </p>
          <p className="font-display text-2xl font-bold text-[#08324A] tabular-nums">
            {activeQuotas}
          </p>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-2">
          <div className="w-10 h-10 rounded-xl bg-[#2BB673]/15 text-[#2BB673] flex items-center justify-center">
            <RefreshCw className="w-5 h-5" />
          </div>
          <p className="text-xs font-medium text-[#08324A]/65">
            {t.phase2.investorHome.activeCycles}
          </p>
          <p className="font-display text-2xl font-bold text-[#08324A] tabular-nums">
            {uniqueActiveCycles.length}
          </p>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-2">
          <div className="w-10 h-10 rounded-xl bg-[#FFF6E6] text-[#F28C28] flex items-center justify-center">
            <Calendar className="w-5 h-5" />
          </div>
          <p className="text-xs font-medium text-[#08324A]/65">
            {t.phase2.investorHome.nextHarvests}
          </p>
          <p className="font-display text-xl font-bold text-[#08324A] tabular-nums">
            {nearestHarvest}
          </p>
        </div>
      </div>

      {/* Summary or Empty State */}
      {holdings.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 sm:p-10 border border-[#0E7C86]/12 shadow-sm text-center space-y-4">
          <p className="font-display text-lg font-bold text-[#08324A]">
            {t.phase2.investorHome.noHoldingsYet}
          </p>
          {!settings.programClosed && (
            <Link
              to="/investidor/onde-investir"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#08324A] text-white text-sm font-semibold hover:bg-[#0E7C86] transition-colors"
            >
              {t.phase2.investorHome.exploreOpportunities}
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#08324A]">
              {t.investor.nav.myInvestments}
            </h2>
            <Link
              to="/investidor/meus-investimentos"
              className="text-xs font-semibold text-[#0E7C86] hover:underline"
            >
              {t.phase2.investorInvest.viewCycle} →
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {holdings.slice(0, 4).map((h) => {
              const tank = tanksMap[h.tankId];
              const cycle = cyclesMap[h.cycleId];
              return (
                <div
                  key={h.id}
                  className="rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/10 p-4 flex items-center gap-4"
                >
                  <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#08324A] shrink-0">
                    <ImageWithFallback
                      src={tank?.coverUrl || ''}
                      alt={tank?.name || h.tankId}
                      className="w-full h-full object-cover"
                      fallbackTitle={tank?.name || 'Tanque'}
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-display text-sm font-bold text-[#08324A] truncate">
                      {tank?.name || h.tankId}
                    </p>
                    <p className="text-xs text-[#08324A]/70 truncate">
                      {cycle?.name || h.cycleId}
                    </p>
                    <p className="text-xs font-semibold text-[#0E7C86] tabular-nums">
                      {h.quotas} cotas · {formatUsd(h.amountUsd)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
