import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import type { Contact, Deal, Holding, Order, Pipeline, Sale, Tank } from '@/src/types';
import { useI18n } from '@/src/i18n';
import { computeCrmReports } from '@/src/utils/crmHelpers';
import { exportRowsToCsv } from '@/src/utils/pdfExport';

interface CrmReportsTabProps {
  contacts: Contact[];
  pipelines: Pipeline[];
  deals: Deal[];
  holdings: Holding[];
  orders: Order[];
  sales: Sale[];
  tanks: Tank[];
}

const CHART_COLORS = ['#0E7C86', '#3EC1C9', '#F28C28', '#2BB673', '#08324A', '#E85D4A', '#8B5CF6'];

export function CrmReportsTab({
  contacts,
  pipelines,
  deals,
  holdings,
  orders,
  sales,
  tanks,
}: CrmReportsTabProps) {
  const { t } = useI18n();

  const reports = useMemo(
    () =>
      computeCrmReports({
        contacts,
        pipelines,
        deals,
        holdings,
        orders,
        sales,
        tanks,
      }),
    [contacts, pipelines, deals, holdings, orders, sales, tanks]
  );

  const exportAllCsv = () => {
    const rows: unknown[][] = [];
    reports.leadsByOrigin.forEach((r) => rows.push(['Origem', r.source, r.count, '']));
    reports.funnelConversion.forEach((f) =>
      rows.push(['Funil', f.stageName, f.count, `${f.pctFromStart}%`])
    );
    reports.investorsByCountry.forEach((c) =>
      rows.push(['Pais investidores', c.country, c.count, `US$ ${c.investedUsd}`])
    );
    reports.topBuyers.forEach((b) =>
      rows.push(['Comprador', b.buyerName, b.ordersCount, `US$ ${b.totalUsd}`])
    );
    reports.lossReasons.forEach((l) => rows.push(['Motivo perda', l.reason, l.count, '']));

    exportRowsToCsv(
      'relatorios-crm-ykua-pira.csv',
      ['Secao', 'Categoria', 'Quantidade', 'Valor / Percentual'],
      rows
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={exportAllCsv}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] cursor-pointer"
        >
          <Download className="w-4 h-4" />
          {t.phase4.crm.reportsModule.exportAllCsv}
        </button>
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/15 space-y-1">
          <p className="text-xs font-semibold text-[#0E7C86]">
            {t.phase4.crm.reportsModule.avgTimeCard}
          </p>
          <p className="font-display text-2xl font-bold text-[#08324A] tabular-nums">
            {reports.avgDaysLeadToActiveInvestor !== null
              ? `${reports.avgDaysLeadToActiveInvestor} ${t.phase4.crm.reportsModule.daysUnit}`
              : '—'}
          </p>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/15 space-y-1">
          <p className="text-xs font-semibold text-[#0E7C86]">
            {t.phase4.crm.reportsModule.avgTicketCard}
          </p>
          <p className="font-display text-2xl font-bold text-[#08324A] tabular-nums">
            {reports.avgTicketQuotas} cotas · US$ {reports.avgTicketUsd.toLocaleString('en-US')}
          </p>
        </div>

        <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/15 space-y-1">
          <p className="text-xs font-semibold text-[#0E7C86]">
            {t.phase4.crm.reportsModule.recurrenceCard}
          </p>
          <p className="font-display text-2xl font-bold text-[#2BB673] tabular-nums">
            {reports.recurrenceRatePct}%
          </p>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-4">
          <h3 className="font-display text-base font-bold text-[#08324A]">
            {t.phase4.crm.reportsModule.leadsOriginTitle}
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={reports.leadsByOrigin}
                  dataKey="count"
                  nameKey="source"
                  cx="50%"
                  cy="50%"
                  outerRadius={84}
                  label={({ name, value }) => `${name ?? ''} (${value ?? 0})`}
                >
                  {reports.leadsByOrigin.map((entry, index) => (
                    <Cell
                      key={entry.source}
                      fill={CHART_COLORS[index % CHART_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-4">
          <h3 className="font-display text-base font-bold text-[#08324A]">
            {t.phase4.crm.reportsModule.leadsMonthTitle}
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reports.leadsByMonth}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEF" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#0E7C86" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Funnel Conversion & Investors by Country */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-3">
          <h3 className="font-display text-base font-bold text-[#08324A]">
            {t.phase4.crm.reportsModule.funnelConversionTitle}
          </h3>
          <div className="space-y-2.5 text-xs">
            {reports.funnelConversion.map((st) => (
              <div key={st.stageId} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#08324A]">{st.stageName}</span>
                  <span className="tabular-nums font-bold text-[#0E7C86]">
                    {st.count} ({st.pctFromStart}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#F5FAFA] overflow-hidden">
                  <div
                    className="h-full bg-[#0E7C86]"
                    style={{ width: `${Math.min(100, st.pctFromStart)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-3">
          <h3 className="font-display text-base font-bold text-[#08324A]">
            {t.phase4.crm.reportsModule.investorsCountryTitle}
          </h3>
          <div className="divide-y divide-[#0E7C86]/10 text-xs">
            {reports.investorsByCountry.map((row) => (
              <div key={row.country} className="py-2.5 flex items-center justify-between">
                <span className="font-semibold text-[#08324A]">{row.country}</span>
                <span className="tabular-nums text-[#0E7C86] font-bold">
                  {row.count} inv. · US$ {row.investedUsd.toLocaleString('en-US')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top Buyers, Sales & Loss Reasons */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-3">
          <h3 className="font-display text-base font-bold text-[#08324A]">
            {t.phase4.crm.reportsModule.topBuyersTitle}
          </h3>
          <div className="divide-y divide-[#0E7C86]/10 text-xs">
            {reports.topBuyers.length === 0 ? (
              <p className="text-[#08324A]/60">{t.phase4.crm.reportsModule.noDataYet}</p>
            ) : (
              reports.topBuyers.slice(0, 6).map((b) => (
                <div key={b.contactId} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#08324A]">{b.buyerName}</p>
                    <p className="text-[11px] text-[#08324A]/60 tabular-nums">
                      {b.ordersCount} ped. · {b.kgTotal.toLocaleString('en-US')} kg
                    </p>
                  </div>
                  <span className="font-bold text-[#0E7C86] tabular-nums">
                    US$ {b.totalUsd.toLocaleString('en-US')}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-3">
          <h3 className="font-display text-base font-bold text-[#08324A]">
            {t.phase4.crm.reportsModule.salesMonthSpeciesTitle}
          </h3>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={reports.salesByMonth}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2EFEF" />
                <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="totalUsd" fill="#2BB673" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="divide-y divide-[#0E7C86]/10 text-xs pt-2">
            {reports.salesBySpecies.map((sp) => (
              <div key={sp.species} className="py-1.5 flex items-center justify-between">
                <span className="capitalize font-semibold text-[#08324A]">{sp.species}</span>
                <span className="tabular-nums">
                  {sp.kg.toLocaleString('en-US')} kg · US$ {sp.totalUsd.toLocaleString('en-US')}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-3">
          <h3 className="font-display text-base font-bold text-[#08324A]">
            {t.phase4.crm.reportsModule.lossReasonsTitle}
          </h3>
          <div className="divide-y divide-[#0E7C86]/10 text-xs">
            {reports.lossReasons.length === 0 ? (
              <p className="text-[#08324A]/60">{t.phase4.crm.reportsModule.noDataYet}</p>
            ) : (
              reports.lossReasons.map((lr) => (
                <div key={lr.reason} className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[#08324A]">{lr.reason}</span>
                  <span className="font-bold text-[#E85D4A] tabular-nums">{lr.count}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
