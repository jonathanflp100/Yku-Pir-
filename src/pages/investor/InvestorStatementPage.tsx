import React, { useEffect, useMemo, useState } from 'react';
import { Building2, ExternalLink, FileDown } from 'lucide-react';
import type { Cycle, CycleAdvance, Holding, Payout, PayoutItem, Tank } from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { listMyHoldings } from '@/src/services/firebase/quotas';
import { listCycles } from '@/src/services/firebase/cycles';
import { listPublicTanks } from '@/src/services/firebase/tanks';
import { getMyPayoutItem, listMyCyclePayouts } from '@/src/services/firebase/payouts';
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
    ])
      .then(async ([hList, cList, tList, pList, advList]) => {
        if (!active) return;
        setHoldings(hList);
        setCyclesMap(Object.fromEntries(cList.filter((c) => c.id).map((c) => [c.id!, c])));
        setTanksMap(Object.fromEntries(tList.filter((tk) => tk.id).map((tk) => [tk.id!, tk])));
        setPayouts(pList);
        setCycleAdvances(advList);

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
