import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertCycleFinanceTargetNotInternal,
  assertRecoverySourceIsCompanyOnly,
  buildVisitCalendarLinks,
  calculateAvailableForPartialPayout,
  calculateCompanyLedgerSummary,
  calculateEggMetrics,
  calculateRecoveryShortfalls,
  computeAuditDiff,
  INTERNAL_UNIT_BLOCK_MSG,
  RECOVERY_COMPANY_ONLY_MSG,
  suggestRecoveryAllocations,
} from './calculations';
import { MAX_QUOTAS_PER_TANK } from '../data/farmConfig';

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

test('MAX_QUOTAS_PER_TANK is 100 and company-only guard blocks investor capital', () => {
  assert.equal(MAX_QUOTAS_PER_TANK, 100);
  assert.doesNotThrow(() => assertRecoverySourceIsCompanyOnly('parte_empresa_ciclo'));
  assert.doesNotThrow(() => assertRecoverySourceIsCompanyOnly('caixa_empresa'));
  assert.throws(
    () => assertRecoverySourceIsCompanyOnly('capital_outro_ciclo'),
    (err: unknown) => err instanceof Error && err.message === RECOVERY_COMPANY_ONLY_MSG
  );
});

test('calculateRecoveryShortfalls creates credits only when investor received less than invested', () => {
  const shortfalls = calculateRecoveryShortfalls([
    { userId: 'u1', investedUsd: 2000, receivedUsd: 1650 },
    { userId: 'u2', investedUsd: 1000, receivedUsd: 1000 },
    { userId: 'u3', investedUsd: 1500, receivedUsd: 1700 },
  ]);
  assert.equal(shortfalls.length, 1);
  assert.equal(shortfalls[0].userId, 'u1');
  assert.equal(shortfalls[0].shortfallUsd, 350);
});

test('suggestRecoveryAllocations settles oldest credits first and keeps exact company leftover', () => {
  const suggestion = suggestRecoveryAllocations(1000, [
    {
      id: 'rc-newer',
      userId: 'u2',
      originCycleId: 'c2',
      originCycleName: 'Ciclo 2',
      amountUsd: 500,
      paidUsd: 0,
      createdAtMs: 2000,
    },
    {
      id: 'rc-older',
      userId: 'u1',
      originCycleId: 'c1',
      originCycleName: 'Ciclo 1',
      amountUsd: 700,
      paidUsd: 100,
      createdAtMs: 1000,
    },
  ]);

  assert.equal(suggestion.allocations.length, 2);
  assert.equal(suggestion.allocations[0].creditId, 'rc-older');
  assert.equal(suggestion.allocations[0].applyUsd, 600);
  assert.equal(suggestion.allocations[0].remainingAfterUsd, 0);
  assert.equal(suggestion.allocations[1].creditId, 'rc-newer');
  assert.equal(suggestion.allocations[1].applyUsd, 400);
  assert.equal(suggestion.allocations[1].remainingAfterUsd, 100);
  assert.equal(suggestion.totalAppliedUsd, 1000);
  assert.equal(suggestion.leftoverCompanyUsd, 0);

  const excess = suggestRecoveryAllocations(1500, [
    {
      id: 'rc-1',
      userId: 'u1',
      originCycleId: 'c1',
      originCycleName: 'Ciclo 1',
      amountUsd: 300,
      paidUsd: 0,
      createdAtMs: 1000,
    },
  ]);
  assert.equal(excess.totalAppliedUsd, 300);
  assert.equal(excess.leftoverCompanyUsd, 1200);
});

