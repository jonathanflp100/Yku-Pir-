import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocateGeneralExpenses,
  buildProportionalPayoutDistribution,
  calculateAllScenarios,
  calculateAvailableForPartialPayout,
  calculateBiometricFCR,
  calculateCycleRaised,
  calculateRealizedCycleOutcome,
  calculateRemainingCycleProjections,
  calculateScenarioOutcome,
  calculateTankArea,
  convertCurrencyToUsd,
  getExpenseAmortization,
  isCapOverBudget,
} from './calculations.ts';

test('calculateTankArea computes circular and rectangular areas accurately', () => {
  const rect = calculateTankArea('retangular', undefined, 50, 20);
  assert.equal(rect, 1000);

  const circ = calculateTankArea('circular', 10);
  assert.equal(circ, 78.54);
});

test('calculateCycleRaised computes sold quotas * quotaPriceUsd', () => {
  assert.equal(calculateCycleRaised(150, 200), 30000);
});

test('Modelo Lote calculates net profit and investor/company split', () => {
  const res = calculateScenarioOutcome({
    model: 'lote',
    quotasSold: 100,
    quotaPriceUsd: 200,
    expectedKg: 15000,
    pricePerKgUsd: 2.2,
    companyShare: 0.6,
    structureFeeUsdPerKg: 0.2,
  });

  assert.equal(res.raisedUsd, 20000);
  assert.equal(res.grossRevenueUsd, 33000);
  assert.equal(res.netProfitUsd, 10000);
  assert.equal(res.investorsTotalUsd, 24000);
  assert.equal(res.companyTotalUsd, 6000);
  assert.equal(res.valuePerQuotaUsd, 240);
  assert.ok(Math.abs(res.returnRatio - 0.2) < 1e-6);
});

test('Modelo Projeto (cascata) pays investors first when available <= raised', () => {
  const res = calculateScenarioOutcome({
    model: 'projeto',
    quotasSold: 200,
    quotaPriceUsd: 200,
    expectedKg: 20000,
    pricePerKgUsd: 2.2,
    companyShare: 0.6,
    budgetUsd: 50000,
  });

  assert.equal(res.investorsTotalUsd, 34000);
  assert.equal(res.companyTotalUsd, 0);
  assert.equal(res.valuePerQuotaUsd, 170);
  assert.ok(Math.abs(res.returnRatio - -0.15) < 1e-6);
});

test('Modelo Projeto (cascata) splits surplus when available > raised', () => {
  const res = calculateScenarioOutcome({
    model: 'projeto',
    quotasSold: 200,
    quotaPriceUsd: 200,
    expectedKg: 30000,
    pricePerKgUsd: 2.5,
    companyShare: 0.6,
    budgetUsd: 50000,
  });

  assert.equal(res.investorsTotalUsd, 50000);
  assert.equal(res.companyTotalUsd, 15000);
  assert.equal(res.valuePerQuotaUsd, 250);
  assert.ok(Math.abs(res.returnRatio - 0.25) < 1e-6);
});

test('calculateAllScenarios returns ruim, medio, and bom ordered', () => {
  const all = calculateAllScenarios({
    model: 'lote',
    totalQuotas: 100,
    quotaPriceUsd: 200,
    expectedKg: 15000,
    scenarios: { ruim: 1.4, medio: 2.2, bom: 2.7 },
    companyShare: 0.6,
    structureFeeUsdPerKg: 0.2,
  });

  assert.ok(all.ruim.valuePerQuotaUsd < all.medio.valuePerQuotaUsd);
  assert.ok(all.medio.valuePerQuotaUsd < all.bom.valuePerQuotaUsd);
});

test('isCapOverBudget detects > budget + 10%', () => {
  assert.equal(isCapOverBudget(55000, 50000), false);
  assert.equal(isCapOverBudget(55001, 50000), true);
});

// Phase 3 Tests
test('convertCurrencyToUsd converts PYG to USD saving exact rateUsed', () => {
  const pyg = convertCurrencyToUsd(7800000, 'PYG', 7800);
  assert.equal(pyg.amountUsd, 1000);
  assert.equal(pyg.rateUsed, 7800);

  const usd = convertCurrencyToUsd(250, 'USD', 7800);
  assert.equal(usd.amountUsd, 250);
  assert.equal(usd.rateUsed, 1);
});

test('getExpenseAmortization splits investment equipment across usefulLifeCycles', () => {
  const res = getExpenseAmortization(2000, { isInvestment: true, usefulLifeCycles: 5 });
  assert.equal(res.cycleCostUsd, 400);
  assert.equal(res.unamortizedUsd, 1600);

  const regular = getExpenseAmortization(1500, { isInvestment: false, usefulLifeCycles: 1 });
  assert.equal(regular.cycleCostUsd, 1500);
  assert.equal(regular.unamortizedUsd, 0);
});

test('allocateGeneralExpenses distributes proportionally by por_cotas, por_area, and manual', () => {
  const allocations = [
    { tankId: 't1', quotaLimit: 50, quotasSold: 40, quotasReserved: 0, expectedKg: 5000 },
    { tankId: 't2', quotaLimit: 70, quotasSold: 60, quotasReserved: 0, expectedKg: 7000 },
  ];
  const tanksMap = {
    t1: { areaM2: 1000 },
    t2: { areaM2: 3000 },
  };

  const byQuotas = allocateGeneralExpenses({
    rule: 'por_cotas',
    allocations,
    tanksMap,
    generalExpensesCycleUsd: 1000,
  });
  assert.equal(byQuotas.t1.allocatedUsd, 400);
  assert.equal(byQuotas.t2.allocatedUsd, 600);

  const byArea = allocateGeneralExpenses({
    rule: 'por_area',
    allocations,
    tanksMap,
    generalExpensesCycleUsd: 1000,
  });
  assert.equal(byArea.t1.allocatedUsd, 250);
  assert.equal(byArea.t2.allocatedUsd, 750);

  const byManual = allocateGeneralExpenses({
    rule: 'manual',
    allocations,
    tanksMap,
    manualAllocation: { t1: 30, t2: 70 },
    generalExpensesCycleUsd: 1000,
  });
  assert.equal(byManual.t1.allocatedUsd, 300);
  assert.equal(byManual.t2.allocatedUsd, 700);
});

test('calculateRealizedCycleOutcome handles Lote and Projeto (cascata) with real expenses', () => {
  // Lote: raised 52,000 (260 quotas), revenue 93,700, expenses 34,800, 38,000kg * $0.22 = $8,360
  // netProfit = 93,700 - 34,800 - 8,360 = 50,540
  // investors = 52,000 + 50,540 * 0.40 = 72,216
  // company = 50,540 * 0.60 = 30,324
  const lote = calculateRealizedCycleOutcome({
    model: 'lote',
    raisedUsd: 52000,
    soldQuotas: 260,
    revenueUsd: 93700,
    kgSold: 38000,
    totalCycleExpensesUsd: 34800,
    companyShare: 0.6,
    structureFeeUsdPerKg: 0.22,
  });
  assert.equal(lote.netProfitUsd, 50540);
  assert.equal(lote.investorsTotalUsd, 72216);
  assert.equal(lote.companyTotalUsd, 30324);

  // Projeto: raised 40,000, totalExpenses 50,000 (unfunded 10,000), revenue 75,000
  // available = 75,000 - 10,000 = 65,000 -> surplus 25,000 -> investors 50,000, company 15,000
  const proj = calculateRealizedCycleOutcome({
    model: 'projeto',
    raisedUsd: 40000,
    soldQuotas: 200,
    revenueUsd: 75000,
    kgSold: 30000,
    totalCycleExpensesUsd: 50000,
    companyShare: 0.6,
  });
  assert.equal(proj.investorsTotalUsd, 50000);
  assert.equal(proj.companyTotalUsd, 15000);
  assert.equal(proj.valuePerQuotaUsd, 250);
});

test('calculateRemainingCycleProjections combines realized sales with remaining forecast', () => {
  const proj = calculateRemainingCycleProjections({
    model: 'lote',
    raisedUsd: 52000,
    soldQuotas: 260,
    realizedRevenueUsd: 50000,
    realizedKgSold: 22000,
    realizedExpensesUsd: 34800,
    expectedKgTotal: 44200,
    budgetUsd: 52000,
    scenarios: { ruim: 1.55, medio: 2.25, bom: 2.65 },
    companyShare: 0.6,
    structureFeeUsdPerKg: 0.22,
  });
  assert.ok(proj.ruim.valuePerQuotaUsd < proj.medio.valuePerQuotaUsd);
  assert.ok(proj.medio.valuePerQuotaUsd < proj.bom.valuePerQuotaUsd);
});

test('calculateAvailableForPartialPayout and buildProportionalPayoutDistribution classify capital vs lucro', () => {
  const avail = calculateAvailableForPartialPayout({
    salesReceivedUsd: 93700,
    expensesLaunchedUsd: 36000,
    companyShareOwedUsd: 30324,
    payoutsAlreadyMadeUsd: 18200,
    reservePct: 5,
  });
  // reserve = 4685 -> 93700 - 36000 - 30324 - 18200 - 4685 = 4491
  assert.equal(avail.minReserveUsd, 4685);
  assert.equal(avail.availableUsd, 4491);

  const dist = buildProportionalPayoutDistribution(1000, [
    { userId: 'u1', quotas: 5, investedUsd: 1000, previouslyReturnedCapitalUsd: 700 },
    { userId: 'u2', quotas: 5, investedUsd: 1000, previouslyReturnedCapitalUsd: 1000 },
  ]);
  // u1 gets $500 -> $300 capital (finishing 1000), $200 profit
  assert.equal(dist[0].amountUsd, 500);
  assert.equal(dist[0].capitalUsd, 300);
  assert.equal(dist[0].profitUsd, 200);
  assert.equal(dist[0].portion, 'capital');

  // u2 already got 100% capital -> all $500 is lucro
  assert.equal(dist[1].amountUsd, 500);
  assert.equal(dist[1].capitalUsd, 0);
  assert.equal(dist[1].profitUsd, 500);
  assert.equal(dist[1].portion, 'lucro');
});

test('calculateBiometricFCR computes feed conversion ratio accurately', () => {
  const fcrRes = calculateBiometricFCR([
    { date: '2026-09-15', avgWeightG: 50, estimatedCount: 10000, feedKg: 300 },
    { date: '2026-10-15', avgWeightG: 200, estimatedCount: 9800, feedKg: 1900 },
  ]);
  // initial biomass = 500kg, final biomass = 1960kg, gain = 1460kg, total feed = 2200kg
  assert.equal(fcrRes.totalFeedKg, 2200);
  assert.equal(fcrRes.biomassGainKg, 1460);
  assert.equal(fcrRes.fcr, 1.51);
});
