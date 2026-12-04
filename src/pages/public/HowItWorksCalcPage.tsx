import React from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { AlertCircle, TrendingDown, Minus, TrendingUp, ArrowRight } from 'lucide-react';
import { useI18n } from '@/src/i18n';
import { WaveDivider } from '@/src/components/WaveDivider';

export function HowItWorksCalcPage() {
  const { t } = useI18n();

  const chartData = t.calculator.scenarios.map((s) => ({
    name: s.label,
    total: s.finalValue,
    key: s.key,
  }));

  const getScenarioColor = (key: string) => {
    if (key === 'ruim') return '#E85D4A';
    if (key === 'bom') return '#2BB673';
    return '#0E7C86';
  };

  return (
    <div className="bg-[#F5FAFA]">
      <section className="bg-[#08324A] text-white pt-14 pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-balance">
            {t.calculator.pageTitle}
          </h1>
          <p className="text-base sm:text-lg text-white/80 max-w-3xl leading-relaxed">
            {t.calculator.pageSubtitle}
          </p>
        </div>
      </section>
      <WaveDivider fillColor="#F5FAFA" bgColor="#08324A" />

      <section className="py-12 sm:py-16 pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          {/* Disclaimer Banner */}
          <div className="rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/30 p-5 flex items-center gap-3.5">
            <AlertCircle className="w-6 h-6 text-[#F28C28] shrink-0" />
            <p className="font-display text-base sm:text-lg font-bold text-[#08324A]">
              {t.calculator.disclaimerBanner}
            </p>
          </div>

          {/* 4-step Model Explanation */}
          <div className="space-y-6">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
              {t.calculator.modelStepsTitle}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {t.calculator.modelSteps.map((step) => (
                <div
                  key={step.title}
                  className="bg-white rounded-3xl p-6 shadow-sm border border-[#0E7C86]/10 space-y-2.5"
                >
                  <h3 className="font-display text-base font-bold text-[#0E7C86]">
                    {step.title}
                  </h3>
                  <p className="text-sm text-[#08324A]/75 leading-relaxed">{step.text}</p>
                </div>
              ))}
            </div>
          </div>

          {/* 3 Scenarios for 1 Quota of US$ 200 */}
          <div className="space-y-8">
            <div className="space-y-2 max-w-2xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
                {t.calculator.scenariosTitle}
              </h2>
              <p className="text-base text-[#08324A]/75">
                {t.calculator.scenariosSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {t.calculator.scenarios.map((scenario) => {
                const isBad = scenario.key === 'ruim';
                const isGood = scenario.key === 'bom';
                const Icon = isBad ? TrendingDown : isGood ? TrendingUp : Minus;
                const accentText = isBad
                  ? 'text-[#E85D4A]'
                  : isGood
                  ? 'text-[#2BB673]'
                  : 'text-[#0E7C86]';

                return (
                  <div
                    key={scenario.key}
                    className="bg-white rounded-3xl p-7 shadow-sm border border-[#0E7C86]/12 flex flex-col justify-between space-y-5"
                  >
                    <div className="space-y-3">
                      <div className={`inline-flex items-center gap-2 text-sm font-semibold ${accentText}`}>
                        <Icon className="w-4 h-4" />
                        <span>{scenario.label}</span>
                      </div>
                      <div className="flex items-baseline justify-between border-b border-[#0E7C86]/10 pb-4">
                        <span className="font-display text-3xl font-bold text-[#08324A] tabular-nums">
                          US$ {scenario.finalValue}
                        </span>
                        <span className={`font-display text-base font-bold tabular-nums ${accentText}`}>
                          {scenario.percentLabel}
                        </span>
                      </div>
                      <p className="text-sm text-[#08324A]/75 leading-relaxed">
                        {scenario.notes}
                      </p>
                    </div>

                    <div className="text-xs text-[#08324A]/65 flex items-center justify-between pt-2 border-t border-[#0E7C86]/10 tabular-nums">
                      <span>{t.calculator.tableHeaders.capital}: US$ {scenario.capital}</span>
                      <span>
                        {t.calculator.tableHeaders.netReturn}:{' '}
                        {scenario.netReturn >= 0 ? `+US$ ${scenario.netReturn}` : `-US$ ${Math.abs(scenario.netReturn)}`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Chart + Table */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-5 bg-white rounded-3xl p-6 shadow-sm border border-[#0E7C86]/10">
                <h3 className="font-display text-base font-semibold text-[#08324A] mb-4">
                  {t.calculator.chartTitle}
                </h3>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2ECEE" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: '#08324A', fontSize: 12 }} />
                      <YAxis tick={{ fill: '#08324A', fontSize: 12 }} domain={[0, 300]} />
                      <Tooltip
                        formatter={(val) => [`US$ ${val ?? 0}`, t.calculator.tableHeaders.finalValue]}
                      />
                      <Bar dataKey="total" radius={[10, 10, 0, 0]}>
                        {chartData.map((entry) => (
                          <Cell key={entry.key} fill={getScenarioColor(entry.key)} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="lg:col-span-7 bg-white rounded-3xl p-6 shadow-sm border border-[#0E7C86]/10 overflow-x-auto flex flex-col justify-between">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#0E7C86]/15 text-xs text-[#08324A]/65">
                      <th className="py-3 pr-4 font-semibold">{t.calculator.tableHeaders.scenario}</th>
                      <th className="py-3 px-3 font-semibold text-right">{t.calculator.tableHeaders.capital}</th>
                      <th className="py-3 px-3 font-semibold text-right">{t.calculator.tableHeaders.netReturn}</th>
                      <th className="py-3 pl-3 font-semibold text-right">{t.calculator.tableHeaders.finalValue}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0E7C86]/10">
                    {t.calculator.scenarios.map((s) => (
                      <tr key={s.key}>
                        <td className="py-3.5 pr-4 font-semibold text-[#08324A]">{s.label}</td>
                        <td className="py-3.5 px-3 text-right tabular-nums">US$ {s.capital}</td>
                        <td
                          className={`py-3.5 px-3 text-right font-semibold tabular-nums ${
                            s.netReturn < 0 ? 'text-[#E85D4A]' : 'text-[#2BB673]'
                          }`}
                        >
                          {s.netReturn >= 0 ? `+US$ ${s.netReturn}` : `-US$ ${Math.abs(s.netReturn)}`}
                        </td>
                        <td className="py-3.5 pl-3 text-right font-bold text-[#08324A] tabular-nums">
                          US$ {s.finalValue}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="mt-6 pt-4 border-t border-[#0E7C86]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <p className="text-xs text-[#08324A]/70 leading-relaxed max-w-lg">
                    {t.calculator.riskFootnote}
                  </p>
                  <Link
                    to="/visita"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F28C28] text-white text-xs font-semibold hover:bg-[#dc7a1a] transition-colors whitespace-nowrap shrink-0"
                  >
                    {t.nav.visit}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
