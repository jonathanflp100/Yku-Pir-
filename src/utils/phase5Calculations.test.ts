import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertCycleFinanceTargetNotInternal,
  buildVisitCalendarLinks,
  calculateAvailableForPartialPayout,
  calculateCompanyLedgerSummary,
  calculateEggMetrics,
  computeAuditDiff,
  INTERNAL_UNIT_BLOCK_MSG,
} from './calculations';

test('assertCycleFinanceTargetNotInternal blocks internal units with exact required message', () => {
  assert.doesNotThrow(() => assertCycleFinanceTargetNotInternal('publica'));
  assert.throws(
    () => assertCycleFinanceTargetNotInternal('interna'),
    (err: unknown) => err instanceof Error && err.message === INTERNAL_UNIT_BLOCK_MSG
  );
});

test('calculateEggMetrics computes daily avg, laying rate, and breakage rate', () => {
  const res = calculateEggMetrics(
    [
      { date: '2025-05-01', collected: 400, broken: 8, sold: 360 },
      { date: '2025-05-02', collected: 450, broken: 9, sold: 420 },
    ],
    500
  );
  assert.equal(res.totalCollected, 850);
  assert.equal(res.totalBroken, 17);
  assert.equal(res.totalSold, 780);
  assert.equal(res.avgDailyCollected, 425);
  assert.equal(res.layingRatePct, 85);
  assert.equal(res.brokenRatePct, 2);
});

test('calculateCompanyLedgerSummary totals balance, origins, units, and monthly series', () => {
  const summary = calculateCompanyLedgerSummary([
    {
      date: '2025-04-01',
      type: 'entrada',
      origin: 'capital_proprio',
      unitId: null,
      amountUsd: 10000,
    },
    {
      date: '2025-04-10',
      type: 'saida',
      origin: 'gasto_unidade_interna',
      unitId: 'granja',
      amountUsd: 1800,
    },
    {
      date: '2025-05-05',
      type: 'entrada',
      origin: 'venda_unidade_interna',
      unitId: 'granja',
      amountUsd: 2400,
    },
    {
      date: '2025-05-12',
      type: 'saida',
      origin: 'aporte_empresa_ao_ciclo',
      unitId: null,
      amountUsd: 1500,
    },
  ]);

  assert.equal(summary.totalInflowsUsd, 12400);
  assert.equal(summary.totalOutflowsUsd, 3300);
  assert.equal(summary.balanceUsd, 9100);
  assert.equal(summary.byUnit['granja'].netUsd, 600);
  assert.equal(summary.monthlySeries.length, 2);
});

test('calculateAvailableForPartialPayout includes cycleAdvancesUsd cleanly', () => {
  const res = calculateAvailableForPartialPayout({
    salesReceivedUsd: 4000,
    cycleAdvancesUsd: 1500,
    expensesLaunchedUsd: 3000,
    companyShareOwedUsd: 600,
    payoutsAlreadyMadeUsd: 0,
    reservePct: 5,
  });
  // minReserve = 5% of 4000 = 200. Available = 4000 + 1500 - 3000 - 600 - 200 = 1700
  assert.equal(res.cycleAdvancesUsd, 1500);
  assert.equal(res.minReserveUsd, 200);
  assert.equal(res.availableUsd, 1700);
});

test('computeAuditDiff ignores metadata and reports changed fields', () => {
  const diffs = computeAuditDiff(
    { quotaPriceUsd: 200, status: 'captando', updatedAt: 'x' },
    { quotaPriceUsd: 220, status: 'captando', updatedAt: 'y' }
  );
  assert.equal(diffs.length, 1);
  assert.equal(diffs[0].field, 'quotaPriceUsd');
  assert.equal(diffs[0].before, 200);
  assert.equal(diffs[0].after, 220);
});

test('buildVisitCalendarLinks builds valid Google Calendar and ICS strings', () => {
  const links = buildVisitCalendarLinks({
    date: '2025-06-14',
    startTime: '09:00',
    endTime: '11:00',
    title: 'Visita Fazenda Ykua Pira',
    description: 'Ponto de encontro portaria principal',
    location: 'Alto Parana, Paraguay',
  });
  assert.ok(links.googleCalendarUrl.includes('20250614T090000'));
  assert.ok(links.icsContent.includes('BEGIN:VCALENDAR'));
  assert.ok(links.icsContent.includes('END:VEVENT'));
});
