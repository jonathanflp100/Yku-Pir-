import React, { useEffect, useMemo, useState } from 'react';
import { Building2, ExternalLink, FileDown, Wallet } from 'lucide-react';
import type {
  Cycle,
  CycleAdvance,
  Holding,
  Payout,
  PayoutItem,
  RecoveryCredit,
  Tank,
} from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { listMyHoldings } from '@/src/services/firebase/quotas';
import { listCycles } from '@/src/services/firebase/cycles';
import { listPublicTanks } from '@/src/services/firebase/tanks';
import { getMyPayoutItem, listMyCyclePayouts } from '@/src/services/firebase/payouts';
import { listMyRecoveryCredits } from '@/src/services/firebase/recovery';
import { listMyCycleAdvances } from '@/src/services/firebase/units';
import { exportInvestorStatementPdf, type InvestorStatementEntry } from '@/src/utils/pdfExport';

interface StatementRow extends InvestorStatementEntry {
  id: string;
  proofUrl?: string;
}

export function InvestorStatementPage() {
  const { firebaseUser: user, profile } = useAuth();
  const { t } = useI18n();

  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [cyclesMap, setCyclesMap] = useState<Record<string, Cycle>>({});
  const [tanksMap, setTanksMap] = useState<Record<string, Tank>>({});
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [itemsByPayout, setItemsByPayout] = useState<Record<string, PayoutItem | null>>({});
  const [cycleAdvances, setCycleAdvances] = useState<CycleAdvance[]>([]);
  const [recoveryCredits, setRecoveryCredits] = useState<RecoveryCredit[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      listMyHoldings(user.uid),
      listCycles(),
      listPublicTanks(),
      listMyCyclePayouts(user.uid),
      listMyCycleAdvances(user.uid),
      listMyRecoveryCredits(user.uid).catch(() => []),
    ])
      .then(async ([hList, cList, tList, pList, advList, rcList]) => {
        if (!active) return;
        setHoldings(hList);
        setCyclesMap(Object.fromEntries(cList.filter((c) => c.id).map((c) => [c.id!, c])));
        setTanksMap(Object.fromEntries(tList.filter((tk) => tk.id).map((tk) => [tk.id!, tk])));
        setPayouts(pList);
        setCycleAdvances(advList);
        setRecoveryCredits(rcList);

        const entries = await Promise.all(
          pList
            .filter((p) => p.id)
            .map(async (p) => [p.id!, await getMyPayoutItem(p.id!, user.uid)] as const)
        );
        if (active) setItemsByPayout(Object.fromEntries(entries));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const { rows, totalInvestedUsd, totalCapitalReturnedUsd, totalProfitReceivedUsd } = useMemo(() => {
    const list: StatementRow[] = [];
    let invested = 0;
    let capReturned = 0;
    let profitRecv = 0;

    for (const h of holdings) {
      const cycle = cyclesMap[h.cycleId];
      const tank = tanksMap[h.tankId];
      const dateStr = h.createdAt?.toDate
        ? h.createdAt.toDate().toISOString().slice(0, 10)
        : cycle?.startDate || '2026-09-01';
      invested += h.amountUsd;
      list.push({
        id: `hold_${h.id}`,
        date: dateStr,
        kind: 'aporte',
        cycleName: cycle?.name || h.cycleId,
        detail: `${tank?.name || h.tankId} · ${h.quotas} cotas`,
        amountUsd: h.amountUsd,
      });
    }

    for (const p of payouts) {
      const item = p.id ? itemsByPayout[p.id] : null;
      if (!item || item.status !== 'pago') continue;
      const cycle = cyclesMap[p.cycleId];
      capReturned += item.capitalUsd;
      profitRecv += item.profitUsd;
      list.push({
        id: `pay_${p.id}`,
        date: p.date,
        kind: 'pagamento',
        cycleName: cycle?.name || p.cycleId,
        detail: p.note || `${p.type.toUpperCase()} (${item.quotas} cotas)`,
        portion: item.portion,
        amountUsd: item.amountUsd,
        proofUrl: item.proofUrl,
      });
    }

    list.sort((a, b) => b.date.localeCompare(a.date));
    return {
      rows: list,
      totalInvestedUsd: Number(invested.toFixed(2)),
      totalCapitalReturnedUsd: Number(capReturned.toFixed(2)),
      totalProfitReceivedUsd: Number(profitRecv.toFixed(2)),
    };
  }, [holdings, payouts, itemsByPayout, cyclesMap, tanksMap]);

  const totalReceivedUsd = Number((totalCapitalReturnedUsd + totalProfitReceivedUsd).toFixed(2));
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
            {t.phase3.statement.title}
          </h1>
          <p className="text-sm text-[#08324A]/70 mt-1">{t.phase3.statement.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() =>
            exportInvestorStatementPdf({
              investorName: profile?.fullName || user?.email || 'Investidor',
              investorEmail: profile?.email || user?.email || '',
              entries: rows,
              totalInvestedUsd,
              totalReceivedCapitalUsd: totalCapitalReturnedUsd,
              totalReceivedProfitUsd: totalProfitReceivedUsd,
            })
          }
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#08324A] text-white text-xs sm:text-sm font-semibold hover:bg-[#0E7C86] shrink-0 cursor-pointer"
        >
          <FileDown className="w-4 h-4" />
          {t.phase3.statement.exportPdfBtn}
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-1">
          <p className="text-xs text-[#08324A]/65">{t.phase3.statement.totalInvested}</p>
          <p className="font-display text-2xl font-bold text-[#08324A]">
            US$ {totalInvestedUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-1">
          <p className="text-xs text-[#08324A]/65">{t.phase3.statement.capitalReturned}</p>
          <p className="font-display text-2xl font-bold text-[#0E7C86]">
            US$ {totalCapitalReturnedUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-1">
          <p className="text-xs text-[#08324A]/65">{t.phase3.statement.profitReceived}</p>
          <p className="font-display text-2xl font-bold text-[#2BB673]">
            US$ {totalProfitReceivedUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/12 shadow-sm space-y-1">
          <p className="text-xs text-[#08324A]/65">{t.phase3.statement.totalReceived}</p>
          <p className="font-display text-2xl font-bold text-[#08324A]">
            US$ {totalReceivedUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      {/* Recovery Credits (Saldo a recuperar) */}
      {recoveryCredits.length > 0 && (
        <div className="bg-white rounded-3xl p-6 border border-[#F28C28]/35 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="w-5 h-5 text-[#F28C28]" />
              <h2 className="font-display text-base font-bold text-[#08324A]">
                {t.phase2.investorHome.recoveryCreditTitle}
              </h2>
            </div>
            {openRecoveryBalanceUsd > 0 && (
              <span className="text-xs font-bold text-[#F28C28] bg-[#FFF6E6] px-3 py-1 rounded-full tabular-nums">
                US$ {openRecoveryBalanceUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
              </span>
            )}
          </div>

          {openRecoveryBalanceUsd > 0 && (
            <p className="text-xs sm:text-sm text-[#08324A]/80 bg-[#FFF6E6] border border-[#F28C28]/25 rounded-2xl px-4 py-3">
              {t.phase2.investorHome.recoveryCreditText.replace(
                '{amount}',
                openRecoveryBalanceUsd.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })
              )}
            </p>
          )}

          <div className="space-y-3">
            {recoveryCredits.map((rc) => {
              const remaining = Number(Math.max(0, rc.amountUsd - rc.paidUsd).toFixed(2));
              return (
                <div
                  key={rc.id}
                  className="rounded-2xl border border-[#0E7C86]/15 bg-[#F5FAFA]/70 p-4 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[#08324A]">
                      {rc.originCycleName}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-semibold ${
                        rc.status === 'quitado'
                          ? 'bg-[#2BB673]/15 text-[#2BB673]'
                          : 'bg-[#FFF6E6] text-[#F28C28]'
                      }`}
                    >
                      {rc.status === 'quitado' ? 'Quitado' : 'Em aberto'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 tabular-nums text-[#08324A]/80">
                    <div>
                      <span className="block text-[11px] text-[#08324A]/60">Valor original</span>
                      <strong>US$ {rc.amountUsd.toFixed(2)}</strong>
                    </div>
                    <div>
                      <span className="block text-[11px] text-[#08324A]/60">Já recuperado</span>
                      <strong className="text-[#2BB673]">US$ {rc.paidUsd.toFixed(2)}</strong>
                    </div>
                    <div>
                      <span className="block text-[11px] text-[#08324A]/60">Restante</span>
                      <strong className="text-[#08324A]">US$ {remaining.toFixed(2)}</strong>
                    </div>
                  </div>
                  {rc.payments && rc.payments.length > 0 && (
                    <div className="pt-2 border-t border-[#0E7C86]/10 divide-y divide-[#0E7C86]/10">
                      {rc.payments.map((p) => (
                        <div key={p.id} className="py-1.5 flex items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-[#08324A]">{p.note}</span>
                            <span className="block text-[11px] text-[#08324A]/60 tabular-nums">
                              {p.date} ·{' '}
                              {p.source === 'caixa_empresa'
                                ? 'Caixa da Empresa'
                                : 'Parte da empresa no ciclo'}
                            </span>
                          </div>
                          <span className="font-bold text-[#2BB673] tabular-nums shrink-0">
                            + US$ {p.amountUsd.toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Ledger Table */}
      <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm">
        {rows.length === 0 ? (
          <p className="text-sm text-[#08324A]/60 text-center py-6">
            {t.phase3.statement.empty}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm text-left">
              <thead>
                <tr className="border-b border-[#0E7C86]/15 text-xs text-[#08324A]/65">
                  <th className="py-2.5 pr-3">{t.phase3.statement.dateCol}</th>
                  <th className="py-2.5 px-3">{t.phase3.statement.typeCol}</th>
                  <th className="py-2.5 px-3">{t.phase3.statement.cycleCol}</th>
                  <th className="py-2.5 px-3">{t.phase3.statement.portionCol}</th>
                  <th className="py-2.5 px-3 text-right">{t.phase3.statement.amountCol}</th>
                  <th className="py-2.5 pl-3 text-right">{t.phase3.statement.proofCol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0E7C86]/10 tabular-nums">
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="py-3 pr-3 whitespace-nowrap">{row.date}</td>
                    <td className="py-3 px-3 font-semibold">
                      <span
                        className={
                          row.kind === 'pagamento' ? 'text-[#2BB673]' : 'text-[#08324A]'
                        }
                      >
                        {row.kind === 'pagamento'
                          ? t.phase3.statement.typePagamento
                          : t.phase3.statement.typeAporte}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-medium text-[#08324A] block">{row.cycleName}</span>
                      <span className="text-xs text-[#08324A]/65">{row.detail}</span>
                    </td>
                    <td className="py-3 px-3 text-xs">
                      {row.portion
                        ? t.phase3.portionLabels[row.portion as 'capital' | 'lucro'] || row.portion
                        : '—'}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-bold whitespace-nowrap ${
                        row.kind === 'pagamento' ? 'text-[#2BB673]' : 'text-[#08324A]'
                      }`}
                    >
                      {row.kind === 'pagamento' ? '+' : '-'} US$ {row.amountUsd.toFixed(2)}
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      {row.proofUrl ? (
                        <a
                          href={row.proofUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7C86] hover:underline"
                        >
                          {t.phase3.investorTabs.viewProof}
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <span className="text-xs text-[#08324A]/40">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Company Advances to Participated Cycles (Transparency) */}
      {cycleAdvances.length > 0 && (
        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#0E7C86]" />
            <h2 className="font-display text-base font-bold text-[#08324A]">
              {t.phase5.financeReports.advanceLabel}
            </h2>
          </div>
          <div className="divide-y divide-[#0E7C86]/10 rounded-2xl border border-[#0E7C86]/12">
            {cycleAdvances.map((adv) => (
              <div
                key={adv.id}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-[#08324A]">
                    {cyclesMap[adv.cycleId]?.name || adv.cycleId}
                  </span>
                  <span className="block text-[#08324A]/70">
                    {adv.date} · {adv.description}
                  </span>
                </div>
                <span className="font-bold text-[#0E7C86] tabular-nums shrink-0">
                  + US$ {adv.amountUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
