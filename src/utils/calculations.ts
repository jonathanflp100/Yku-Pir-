import type {
  AllocationRule,
  Biometric,
  CurrencyCode,
  CycleModel,
  CycleScenarios,
  CycleTankAllocation,
  Expense,
  ExpenseCategory,
  PayoutPortion,
  Sale,
  Tank,
  TankShape,
} from '@/src/types';

export interface ScenarioCalculationInput {
  model: CycleModel;
  quotasSold: number;
  quotaPriceUsd: number;
  expectedKg: number;
  pricePerKgUsd: number;
  companyShare: number;
  structureFeeUsdPerKg?: number;
  budgetUsd?: number;
}

export interface ScenarioCalculationResult {
  raisedUsd: number;
  grossRevenueUsd: number;
  investorsTotalUsd: number;
  companyTotalUsd: number;
  valuePerQuotaUsd: number;
  returnRatio: number;
  netProfitUsd: number;
}

export function calculateTankArea(
  shape: TankShape,
  diameterM?: number,
  lengthM?: number,
  widthM?: number
): number {
  if (shape === 'circular') {
    const d = Math.max(0, Number(diameterM) || 0);
    const radius = d / 2;
    return Number((Math.PI * radius * radius).toFixed(2));
  }
  const l = Math.max(0, Number(lengthM) || 0);
  const w = Math.max(0, Number(widthM) || 0);
  return Number((l * w).toFixed(2));
}

export function calculateCycleRaised(quotasSold: number, quotaPriceUsd: number): number {
  return Math.max(0, quotasSold) * Math.max(0, quotaPriceUsd);
}

export function calculateScenarioOutcome(
  input: ScenarioCalculationInput
): ScenarioCalculationResult {
  const quotas = Math.max(0, input.quotasSold);
  const quotaPrice = Math.max(0, input.quotaPriceUsd);
  const kg = Math.max(0, input.expectedKg);
  const pricePerKg = Math.max(0, input.pricePerKgUsd);
  const companyShare = Math.min(1, Math.max(0, input.companyShare));
  const structureFee = Math.max(0, input.structureFeeUsdPerKg || 0);
  const budgetUsd = Math.max(0, input.budgetUsd || 0);

  const raisedUsd = calculateCycleRaised(quotas, quotaPrice);
  const grossRevenueUsd = kg * pricePerKg;

  let investorsTotalUsd = 0;
  let companyTotalUsd = 0;
  let netProfitUsd = 0;

  if (input.model === 'lote') {
    netProfitUsd = grossRevenueUsd - raisedUsd - kg * structureFee;
    investorsTotalUsd = Math.max(0, raisedUsd + netProfitUsd * (1 - companyShare));
    companyTotalUsd = netProfitUsd > 0 ? netProfitUsd * companyShare : 0;
  } else {
    // Modelo Projeto (cascata)
    const availableUsd = grossRevenueUsd - (budgetUsd - raisedUsd);
    if (availableUsd <= raisedUsd) {
      investorsTotalUsd = Math.max(0, availableUsd);
      companyTotalUsd = 0;
      netProfitUsd = investorsTotalUsd - raisedUsd;
    } else {
      const surplus = availableUsd - raisedUsd;
      investorsTotalUsd = raisedUsd + surplus * (1 - companyShare);
      companyTotalUsd = surplus * companyShare;
      netProfitUsd = surplus;
    }
  }

  const valuePerQuotaUsd = quotas > 0 ? investorsTotalUsd / quotas : 0;
  const returnRatio =
    quotas > 0 && quotaPrice > 0 ? valuePerQuotaUsd / quotaPrice - 1 : 0;

  return {
    raisedUsd: Number(raisedUsd.toFixed(2)),
    grossRevenueUsd: Number(grossRevenueUsd.toFixed(2)),
    investorsTotalUsd: Number(investorsTotalUsd.toFixed(2)),
    companyTotalUsd: Number(companyTotalUsd.toFixed(2)),
    valuePerQuotaUsd: Number(valuePerQuotaUsd.toFixed(2)),
    returnRatio,
    netProfitUsd: Number(netProfitUsd.toFixed(2)),
  };
}

export function calculateAllScenarios(params: {
  model: CycleModel;
  totalQuotas: number;
  quotaPriceUsd: number;
  expectedKg: number;
  scenarios: CycleScenarios;
  companyShare: number;
  structureFeeUsdPerKg?: number;
  budgetUsd?: number;
}) {
  return {
    ruim: calculateScenarioOutcome({
      ...params,
      quotasSold: params.totalQuotas,
      pricePerKgUsd: params.scenarios.ruim,
    }),
    medio: calculateScenarioOutcome({
      ...params,
      quotasSold: params.totalQuotas,
      pricePerKgUsd: params.scenarios.medio,
    }),
    bom: calculateScenarioOutcome({
      ...params,
      quotasSold: params.totalQuotas,
      pricePerKgUsd: params.scenarios.bom,
    }),
  };
}

export function calculateCycleProgress(startDate: string, endDate: string, now = new Date()) {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    return { elapsedDays: 0, totalDays: 0, percentage: 0 };
  }
  const msPerDay = 1000 * 60 * 60 * 24;
  const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / msPerDay));
  const rawElapsed = Math.floor((now.getTime() - start.getTime()) / msPerDay);
  const elapsedDays = Math.min(totalDays, Math.max(0, rawElapsed));
  const percentage = Math.min(100, Math.max(0, Math.round((elapsedDays / totalDays) * 100)));
  return { elapsedDays, totalDays, percentage };
}

export function isCapOverBudget(maxCapUsd: number, budgetUsd: number): boolean {
  if (budgetUsd <= 0) return false;
  return maxCapUsd > budgetUsd * 1.1;
}

// ====================================================
// PHASE 3: Realized Financial Results, Rateio, Payouts
// ====================================================

export function convertCurrencyToUsd(
  amount: number,
  currency: CurrencyCode,
  usdToPyg: number
): { amountUsd: number; rateUsed: number } {
  const safeAmount = Math.max(0, Number(amount) || 0);
  if (currency === 'USD') {
    return { amountUsd: Number(safeAmount.toFixed(2)), rateUsed: 1 };
  }
  const rate = Math.max(1, Number(usdToPyg) || 7800);
  return {
    amountUsd: Number((safeAmount / rate).toFixed(2)),
    rateUsed: rate,
  };
}

export function getExpenseAmortization(
  amountUsd: number,
  category?: Pick<ExpenseCategory, 'isInvestment' | 'usefulLifeCycles'>
): { cycleCostUsd: number; unamortizedUsd: number } {
  const amt = Math.max(0, Number(amountUsd) || 0);
  if (category?.isInvestment) {
    const life = Math.max(1, Math.round(Number(category.usefulLifeCycles) || 1));
    const cycleCostUsd = Number((amt / life).toFixed(2));
    const unamortizedUsd = Number(Math.max(0, amt - cycleCostUsd).toFixed(2));
    return { cycleCostUsd, unamortizedUsd };
  }
  return { cycleCostUsd: Number(amt.toFixed(2)), unamortizedUsd: 0 };
}

export interface TankAllocationShare {
  tankId: string;
  weight: number;
  percentage: number;
  allocatedUsd: number;
}

export function allocateGeneralExpenses(params: {
  rule: AllocationRule;
  allocations: CycleTankAllocation[];
  tanksMap: Record<string, Pick<Tank, 'areaM2'>>;
  manualAllocation?: Record<string, number>;
  generalExpensesCycleUsd: number;
}): Record<string, TankAllocationShare> {
  const { rule, allocations, tanksMap, manualAllocation = {}, generalExpensesCycleUsd } = params;
  const result: Record<string, TankAllocationShare> = {};
  if (allocations.length === 0) return result;

  const rawWeights = allocations.map((alloc) => {
    if (rule === 'por_area') {
      return Math.max(0, Number(tanksMap[alloc.tankId]?.areaM2) || 0);
    }
    if (rule === 'manual') {
      return Math.max(0, Number(manualAllocation[alloc.tankId]) || 0);
    }
    // por_cotas
    return Math.max(0, Number(alloc.quotasSold) || 0);
  });

  let totalWeight = rawWeights.reduce((acc, w) => acc + w, 0);

  // Fallback if quotasSold is 0 on all tanks or weights sum to 0
  const effectiveWeights =
    totalWeight > 0
      ? rawWeights
      : allocations.map((a) => (rule === 'por_cotas' && a.quotaLimit > 0 ? a.quotaLimit : 1));

  totalWeight = effectiveWeights.reduce((acc, w) => acc + w, 0);

  let allocatedAccumulator = 0;
  allocations.forEach((alloc, idx) => {
    const w = effectiveWeights[idx];
    const ratio = totalWeight > 0 ? w / totalWeight : 0;
    const isLast = idx === allocations.length - 1;
    const allocatedUsd = isLast
      ? Number(Math.max(0, generalExpensesCycleUsd - allocatedAccumulator).toFixed(2))
      : Number((generalExpensesCycleUsd * ratio).toFixed(2));
    if (!isLast) allocatedAccumulator += allocatedUsd;

    result[alloc.tankId] = {
      tankId: alloc.tankId,
      weight: w,
      percentage: Number((ratio * 100).toFixed(2)),
      allocatedUsd,
    };
  });

  return result;
}

export interface RealizedCycleInput {
  model: CycleModel;
  raisedUsd: number;
  soldQuotas: number;
  revenueUsd: number;
  kgSold: number;
  totalCycleExpensesUsd: number;
  companyShare: number;
  structureFeeUsdPerKg?: number;
}

export interface RealizedCycleResult {
  raisedUsd: number;
  revenueUsd: number;
  kgSold: number;
  totalCycleExpensesUsd: number;
  netProfitUsd: number;
  investorsTotalUsd: number;
  companyTotalUsd: number;
  valuePerQuotaUsd: number;
  returnRatio: number;
}

export function calculateRealizedCycleOutcome(input: RealizedCycleInput): RealizedCycleResult {
  const raisedUsd = Math.max(0, Number(input.raisedUsd) || 0);
  const soldQuotas = Math.max(0, Number(input.soldQuotas) || 0);
  const revenueUsd = Math.max(0, Number(input.revenueUsd) || 0);
  const kgSold = Math.max(0, Number(input.kgSold) || 0);
  const expenses = Math.max(0, Number(input.totalCycleExpensesUsd) || 0);
  const companyShare = Math.min(1, Math.max(0, Number(input.companyShare) || 0));
  const structureFee = Math.max(0, Number(input.structureFeeUsdPerKg) || 0);

  let netProfitUsd = 0;
  let investorsTotalUsd = 0;
  let companyTotalUsd = 0;

  if (input.model === 'lote') {
    netProfitUsd = revenueUsd - expenses - kgSold * structureFee;
    investorsTotalUsd = Math.max(0, raisedUsd + netProfitUsd * (1 - companyShare));
    companyTotalUsd = netProfitUsd > 0 ? netProfitUsd * companyShare : 0;
  } else {
    // Projeto (cascata)
    const unfundedExpenses = Math.max(0, expenses - raisedUsd);
    const availableUsd = revenueUsd - unfundedExpenses;
    if (availableUsd <= raisedUsd) {
      investorsTotalUsd = Math.max(0, availableUsd);
      companyTotalUsd = 0;
      netProfitUsd = investorsTotalUsd - raisedUsd;
    } else {
      const surplus = availableUsd - raisedUsd;
      investorsTotalUsd = raisedUsd + surplus * (1 - companyShare);
      companyTotalUsd = surplus * companyShare;
      netProfitUsd = surplus;
    }
  }

  const valuePerQuotaUsd = soldQuotas > 0 ? investorsTotalUsd / soldQuotas : 0;
  const returnRatio = raisedUsd > 0 ? investorsTotalUsd / raisedUsd - 1 : 0;

  return {
    raisedUsd: Number(raisedUsd.toFixed(2)),
    revenueUsd: Number(revenueUsd.toFixed(2)),
    kgSold: Number(kgSold.toFixed(2)),
    totalCycleExpensesUsd: Number(expenses.toFixed(2)),
    netProfitUsd: Number(netProfitUsd.toFixed(2)),
    investorsTotalUsd: Number(investorsTotalUsd.toFixed(2)),
    companyTotalUsd: Number(companyTotalUsd.toFixed(2)),
    valuePerQuotaUsd: Number(valuePerQuotaUsd.toFixed(2)),
    returnRatio,
  };
}

export function calculateRemainingCycleProjections(params: {
  model: CycleModel;
  raisedUsd: number;
  soldQuotas: number;
  realizedRevenueUsd: number;
  realizedKgSold: number;
  realizedExpensesUsd: number;
  expectedKgTotal: number;
  budgetUsd: number;
  scenarios: CycleScenarios;
  companyShare: number;
  structureFeeUsdPerKg?: number;
}) {
  const remainingKg = Math.max(0, params.expectedKgTotal - params.realizedKgSold);
  const projectedTotalExpenses = Math.max(params.budgetUsd, params.realizedExpensesUsd);
  const totalKgAtEnd = params.realizedKgSold + remainingKg;

  const projectFor = (pricePerKg: number) =>
    calculateRealizedCycleOutcome({
      model: params.model,
      raisedUsd: params.raisedUsd,
      soldQuotas: params.soldQuotas,
      revenueUsd: params.realizedRevenueUsd + remainingKg * pricePerKg,
      kgSold: totalKgAtEnd,
      totalCycleExpensesUsd: projectedTotalExpenses,
      companyShare: params.companyShare,
      structureFeeUsdPerKg: params.structureFeeUsdPerKg,
    });

  return {
    ruim: projectFor(params.scenarios.ruim),
    medio: projectFor(params.scenarios.medio),
    bom: projectFor(params.scenarios.bom),
  };
}

export interface TankFinancialSummary {
  tankId: string;
  salesUsd: number;
  kgSold: number;
  directExpensesUsd: number;
  allocatedGeneralUsd: number;
  equipmentCycleCostUsd: number;
  totalExpensesUsd: number;
  netResultUsd: number;
}

export function buildCycleFinancialBreakdown(params: {
  allocations: CycleTankAllocation[];
  tanksMap: Record<string, Pick<Tank, 'areaM2'>>;
  allocationRule: AllocationRule;
  manualAllocation?: Record<string, number>;
  expenses: Expense[];
  sales: Sale[];
  categoriesMap: Record<string, ExpenseCategory>;
}) {
  let totalCashExpensesUsd = 0;
  let totalCycleExpensesUsd = 0;
  let totalUnamortizedUsd = 0;
  let generalPoolCycleUsd = 0;

  const directByTank: Record<string, number> = {};
  const equipByTank: Record<string, number> = {};

  for (const exp of params.expenses) {
    totalCashExpensesUsd += exp.amountUsd;
    const cat = params.categoriesMap[exp.categoryId];
    const { cycleCostUsd, unamortizedUsd } = getExpenseAmortization(exp.amountUsd, cat);
    totalCycleExpensesUsd += cycleCostUsd;
    totalUnamortizedUsd += unamortizedUsd;

    if (!exp.tankId) {
      generalPoolCycleUsd += cycleCostUsd;
    } else {
      directByTank[exp.tankId] = (directByTank[exp.tankId] || 0) + cycleCostUsd;
      if (cat?.isInvestment) {
        equipByTank[exp.tankId] = (equipByTank[exp.tankId] || 0) + cycleCostUsd;
      }
    }
  }

  const rateio = allocateGeneralExpenses({
    rule: params.allocationRule,
    allocations: params.allocations,
    tanksMap: params.tanksMap,
    manualAllocation: params.manualAllocation,
    generalExpensesCycleUsd: generalPoolCycleUsd,
  });

  const tankSummaries: TankFinancialSummary[] = params.allocations.map((alloc) => {
    const tankSales = params.sales.filter((s) => s.tankId === alloc.tankId);
    const salesUsd = Number(tankSales.reduce((a, b) => a + b.totalUsd, 0).toFixed(2));
    const kgSold = Number(tankSales.reduce((a, b) => a + b.kg, 0).toFixed(2));
    const directExpensesUsd = Number((directByTank[alloc.tankId] || 0).toFixed(2));
    const allocatedGeneralUsd = Number((rateio[alloc.tankId]?.allocatedUsd || 0).toFixed(2));
    const totalExpensesUsd = Number((directExpensesUsd + allocatedGeneralUsd).toFixed(2));
    const netResultUsd = Number((salesUsd - totalExpensesUsd).toFixed(2));

    return {
      tankId: alloc.tankId,
      salesUsd,
      kgSold,
      directExpensesUsd,
      allocatedGeneralUsd,
      equipmentCycleCostUsd: Number((equipByTank[alloc.tankId] || 0).toFixed(2)),
      totalExpensesUsd,
      netResultUsd,
    };
  });

  const totalSalesUsd = Number(params.sales.reduce((a, b) => a + b.totalUsd, 0).toFixed(2));
  const totalKgSold = Number(params.sales.reduce((a, b) => a + b.kg, 0).toFixed(2));

  return {
    totalCashExpensesUsd: Number(totalCashExpensesUsd.toFixed(2)),
    totalCycleExpensesUsd: Number(totalCycleExpensesUsd.toFixed(2)),
    totalUnamortizedUsd: Number(totalUnamortizedUsd.toFixed(2)),
    generalPoolCycleUsd: Number(generalPoolCycleUsd.toFixed(2)),
    totalSalesUsd,
    totalKgSold,
    rateio,
    tankSummaries,
  };
}

export function calculateAvailableForPartialPayout(params: {
  salesReceivedUsd: number;
  expensesLaunchedUsd: number;
  companyShareOwedUsd: number;
  payoutsAlreadyMadeUsd: number;
  cycleAdvancesUsd?: number;
  reservePct?: number;
}) {
  const sales = Math.max(0, Number(params.salesReceivedUsd) || 0);
  const advances = Math.max(0, Number(params.cycleAdvancesUsd) || 0);
  const expenses = Math.max(0, Number(params.expensesLaunchedUsd) || 0);
  const companyShare = Math.max(0, Number(params.companyShareOwedUsd) || 0);
  const alreadyPaid = Math.max(0, Number(params.payoutsAlreadyMadeUsd) || 0);
  const reservePct = Math.max(0, Math.min(100, params.reservePct ?? 5));

  const minReserveUsd = Number(((sales * reservePct) / 100).toFixed(2));
  const rawAvailable = sales + advances - expenses - companyShare - alreadyPaid - minReserveUsd;
  const availableUsd = Number(Math.max(0, rawAvailable).toFixed(2));

  return {
    salesReceivedUsd: Number(sales.toFixed(2)),
    cycleAdvancesUsd: Number(advances.toFixed(2)),
    expensesLaunchedUsd: Number(expenses.toFixed(2)),
    companyShareOwedUsd: Number(companyShare.toFixed(2)),
    payoutsAlreadyMadeUsd: Number(alreadyPaid.toFixed(2)),
    minReserveUsd,
    availableUsd,
  };
}

export interface InvestorPayoutDistributionInput {
  userId: string;
  quotas: number;
  investedUsd: number;
  previouslyReturnedCapitalUsd: number;
}

export interface InvestorPayoutDistributionOutput {
  userId: string;
  quotas: number;
  amountUsd: number;
  capitalUsd: number;
  profitUsd: number;
  portion: PayoutPortion;
}

export function buildProportionalPayoutDistribution(
  totalToDistributeUsd: number,
  investors: InvestorPayoutDistributionInput[]
): InvestorPayoutDistributionOutput[] {
  const totalUsd = Math.max(0, Number(totalToDistributeUsd) || 0);
  const totalQuotas = investors.reduce((acc, i) => acc + Math.max(0, i.quotas), 0);
  if (investors.length === 0 || totalQuotas <= 0 || totalUsd <= 0) {
    return investors.map((inv) => ({
      userId: inv.userId,
      quotas: inv.quotas,
      amountUsd: 0,
      capitalUsd: 0,
      profitUsd: 0,
      portion: 'capital',
    }));
  }

  let runningSum = 0;
  return investors.map((inv, idx) => {
    const isLast = idx === investors.length - 1;
    const share = inv.quotas / totalQuotas;
    const amountUsd = isLast
      ? Number(Math.max(0, totalUsd - runningSum).toFixed(2))
      : Number((totalUsd * share).toFixed(2));
    if (!isLast) runningSum += amountUsd;

    const remainingCapital = Math.max(0, inv.investedUsd - inv.previouslyReturnedCapitalUsd);
    const capitalUsd = Number(Math.min(amountUsd, remainingCapital).toFixed(2));
    const profitUsd = Number(Math.max(0, amountUsd - capitalUsd).toFixed(2));
    const portion: PayoutPortion = capitalUsd > 0 ? 'capital' : 'lucro';

    return {
      userId: inv.userId,
      quotas: inv.quotas,
      amountUsd,
      capitalUsd,
      profitUsd,
      portion,
    };
  });
}

export function calculateBiometricFCR(
  biometrics: Pick<Biometric, 'date' | 'avgWeightG' | 'estimatedCount' | 'feedKg'>[]
) {
  if (biometrics.length === 0) {
    return {
      totalFeedKg: 0,
      currentBiomassKg: 0,
      biomassGainKg: 0,
      fcr: null as number | null,
    };
  }
  const sorted = [...biometrics].sort((a, b) => a.date.localeCompare(b.date));
  const totalFeedKg = Number(sorted.reduce((acc, b) => acc + (Number(b.feedKg) || 0), 0).toFixed(2));
  const last = sorted[sorted.length - 1];
  const currentBiomassKg = Number(((last.avgWeightG / 1000) * last.estimatedCount).toFixed(2));
  const first = sorted[0];
  const initialBiomassKg =
    sorted.length > 1 ? Number(((first.avgWeightG / 1000) * first.estimatedCount).toFixed(2)) : 0;
  const biomassGainKg = Number(Math.max(0, currentBiomassKg - initialBiomassKg).toFixed(2));
  const fcr = biomassGainKg > 0 ? Number((totalFeedKg / biomassGainKg).toFixed(2)) : null;

  return {
    totalFeedKg,
    currentBiomassKg,
    biomassGainKg,
    fcr,
  };
}

// ====================================================
// PHASE 5: Unidades Internas, Caixa da Empresa, Audit & Visitas
// ====================================================

export const INTERNAL_UNIT_BLOCK_MSG =
  'Unidades internas são financiadas apenas pelo Caixa da Empresa.';

export function assertCycleFinanceTargetNotInternal(unitVisibility?: string | null) {
  if (unitVisibility === 'interna') {
    throw new Error(INTERNAL_UNIT_BLOCK_MSG);
  }
}

export function formatCurrencyUsd(value: number): string {
  const num = Number(value) || 0;
  return `US$ ${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function calculateEggMetrics(
  productions: Array<{ date: string; collected: number; broken: number; sold: number }>,
  totalActiveBirds: number
) {
  const totalCollected = productions.reduce((acc, p) => acc + Math.max(0, Number(p.collected) || 0), 0);
  const totalBroken = productions.reduce((acc, p) => acc + Math.max(0, Number(p.broken) || 0), 0);
  const totalSold = productions.reduce((acc, p) => acc + Math.max(0, Number(p.sold) || 0), 0);

  const avgDailyCollected =
    productions.length > 0 ? Number((totalCollected / productions.length).toFixed(1)) : 0;
  const layingRatePct =
    totalActiveBirds > 0 && productions.length > 0
      ? Number(((avgDailyCollected / totalActiveBirds) * 100).toFixed(1))
      : 0;
  const brokenRatePct =
    totalCollected > 0 ? Number(((totalBroken / totalCollected) * 100).toFixed(1)) : 0;

  const byDate: Record<string, { collected: number; broken: number; sold: number }> = {};
  for (const p of productions) {
    const key = p.date || '';
    if (!byDate[key]) byDate[key] = { collected: 0, broken: 0, sold: 0 };
    byDate[key].collected += Math.max(0, Number(p.collected) || 0);
    byDate[key].broken += Math.max(0, Number(p.broken) || 0);
    byDate[key].sold += Math.max(0, Number(p.sold) || 0);
  }

  const dailySeries = Object.entries(byDate)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, row]) => ({
      date,
      collected: row.collected,
      broken: row.broken,
      sold: row.sold,
      layingRatePct:
        totalActiveBirds > 0 ? Number(((row.collected / totalActiveBirds) * 100).toFixed(1)) : 0,
      brokenPct:
        row.collected > 0 ? Number(((row.broken / row.collected) * 100).toFixed(1)) : 0,
    }));

  return {
    totalCollected,
    totalBroken,
    totalSold,
    avgDailyCollected,
    layingRatePct,
    brokenRatePct,
    avgLayingRatePct: layingRatePct,
    avgBrokenPct: brokenRatePct,
    dailySeries,
  };
}

export function calculateCompanyLedgerSummary(
  entries: Array<{
    date: string;
    type: 'entrada' | 'saida';
    origin: string;
    unitId?: string | null;
    amountUsd: number;
  }>
) {
  let totalInflowsUsd = 0;
  let totalOutflowsUsd = 0;
  const byOrigin: Record<string, { inflowsUsd: number; outflowsUsd: number }> = {};
  const byUnit: Record<string, { inflowsUsd: number; outflowsUsd: number; netUsd: number }> = {};
  const byMonth: Record<string, { month: string; inflowsUsd: number; outflowsUsd: number }> = {};

  for (const entry of entries) {
    const amt = Math.max(0, Number(entry.amountUsd) || 0);
    if (entry.type === 'entrada') totalInflowsUsd += amt;
    else totalOutflowsUsd += amt;

    if (!byOrigin[entry.origin]) {
      byOrigin[entry.origin] = { inflowsUsd: 0, outflowsUsd: 0 };
    }
    if (entry.type === 'entrada') byOrigin[entry.origin].inflowsUsd += amt;
    else byOrigin[entry.origin].outflowsUsd += amt;

    if (entry.unitId) {
      if (!byUnit[entry.unitId]) {
        byUnit[entry.unitId] = { inflowsUsd: 0, outflowsUsd: 0, netUsd: 0 };
      }
      if (entry.type === 'entrada') byUnit[entry.unitId].inflowsUsd += amt;
      else byUnit[entry.unitId].outflowsUsd += amt;
      byUnit[entry.unitId].netUsd = Number(
        (byUnit[entry.unitId].inflowsUsd - byUnit[entry.unitId].outflowsUsd).toFixed(2)
      );
    }

    const month = (entry.date || '').slice(0, 7) || '0000-00';
    if (!byMonth[month]) {
      byMonth[month] = { month, inflowsUsd: 0, outflowsUsd: 0 };
    }
    if (entry.type === 'entrada') byMonth[month].inflowsUsd += amt;
    else byMonth[month].outflowsUsd += amt;
  }

  return {
    totalInflowsUsd: Number(totalInflowsUsd.toFixed(2)),
    totalOutflowsUsd: Number(totalOutflowsUsd.toFixed(2)),
    balanceUsd: Number((totalInflowsUsd - totalOutflowsUsd).toFixed(2)),
    byOrigin,
    byUnit,
    monthlySeries: Object.values(byMonth)
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((m) => ({
        month: m.month,
        inflowsUsd: Number(m.inflowsUsd.toFixed(2)),
        outflowsUsd: Number(m.outflowsUsd.toFixed(2)),
      })),
  };
}

export interface AuditDiffItem {
  field: string;
  before: unknown;
  after: unknown;
}

export function computeAuditDiff(
  beforeObj?: Record<string, unknown> | null,
  afterObj?: Record<string, unknown> | null
): AuditDiffItem[] {
  const b = beforeObj || {};
  const a = afterObj || {};
  const keys = Array.from(new Set([...Object.keys(b), ...Object.keys(a)])).filter(
    (k) => !['createdAt', 'updatedAt', 'participantIds'].includes(k)
  );
  const diffs: AuditDiffItem[] = [];
  for (const key of keys) {
    const bv = b[key];
    const av = a[key];
    if (JSON.stringify(bv) !== JSON.stringify(av)) {
      diffs.push({ field: key, before: bv ?? null, after: av ?? null });
    }
  }
  return diffs;
}

export function buildVisitCalendarLinks(params: {
  date: string;
  startTime: string;
  endTime: string;
  title: string;
  description: string;
  location: string;
}) {
  const cleanDate = params.date.replace(/-/g, '');
  const cleanStart = `${params.startTime.replace(/:/g, '')}00`;
  const cleanEnd = `${params.endTime.replace(/:/g, '')}00`;
  const dtStart = `${cleanDate}T${cleanStart}`;
  const dtEnd = `${cleanDate}T${cleanEnd}`;

  const googleParams = new URLSearchParams({
    action: 'TEMPLATE',
    text: params.title,
    dates: `${dtStart}/${dtEnd}`,
    details: params.description,
    location: params.location,
  });

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ykua Pira//Visita Fazenda//PT',
    'BEGIN:VEVENT',
    `UID:visita-${cleanDate}-${cleanStart}@ykuapira.com`,
    `DTSTAMP:${cleanDate}T000000Z`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${params.title.replace(/\r?\n/g, ' ')}`,
    `DESCRIPTION:${params.description.replace(/\r?\n/g, ' ')}`,
    `LOCATION:${params.location.replace(/\r?\n/g, ' ')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  return {
    googleCalendarUrl: `https://calendar.google.com/calendar/render?${googleParams.toString()}`,
    icsContent,
  };
}

// ====================================================
// CORREÇÃO 1: Saldo a recuperar (Prejuízo / Cobertura pela empresa)
// ====================================================

export const RECOVERY_COMPANY_ONLY_MSG =
  'Saldo a recuperar só pode ser pago com recursos da empresa (parte da empresa ou Caixa da Empresa).';

export function assertRecoverySourceIsCompanyOnly(source: string) {
  if (source !== 'parte_empresa_ciclo' && source !== 'caixa_empresa') {
    throw new Error(RECOVERY_COMPANY_ONLY_MSG);
  }
}

export interface InvestorShortfallInput {
  userId: string;
  investedUsd: number;
  receivedUsd: number;
}

export interface InvestorShortfallResult {
  userId: string;
  investedUsd: number;
  receivedUsd: number;
  shortfallUsd: number;
}

export function calculateRecoveryShortfalls(
  investors: InvestorShortfallInput[]
): InvestorShortfallResult[] {
  const results: InvestorShortfallResult[] = [];
  for (const inv of investors) {
    const invested = Math.max(0, Number(inv.investedUsd) || 0);
    const received = Math.max(0, Number(inv.receivedUsd) || 0);
    const diff = Number((invested - received).toFixed(2));
    if (diff > 0.005) {
      results.push({
        userId: inv.userId,
        investedUsd: Number(invested.toFixed(2)),
        receivedUsd: Number(received.toFixed(2)),
        shortfallUsd: diff,
      });
    }
  }
  return results;
}

export interface OpenRecoveryCreditItem {
  id: string;
  userId: string;
  originCycleId: string;
  originCycleName: string;
  amountUsd: number;
  paidUsd: number;
  createdAtMs?: number;
}

export interface RecoveryAllocationSuggestion {
  creditId: string;
  userId: string;
  originCycleId: string;
  originCycleName: string;
  remainingBeforeUsd: number;
  applyUsd: number;
  remainingAfterUsd: number;
}

export function suggestRecoveryAllocations(
  availableCompanyUsd: number,
  openCredits: OpenRecoveryCreditItem[]
): {
  allocations: RecoveryAllocationSuggestion[];
  totalAppliedUsd: number;
  leftoverCompanyUsd: number;
} {
  let remainingBudget = Math.max(0, Number(availableCompanyUsd) || 0);
  const sorted = [...openCredits].sort(
    (a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0)
  );

  const allocations: RecoveryAllocationSuggestion[] = [];
  let totalApplied = 0;

  for (const credit of sorted) {
    const owed = Number(Math.max(0, credit.amountUsd - credit.paidUsd).toFixed(2));
    if (owed <= 0 || remainingBudget <= 0) continue;
    const applyUsd = Number(Math.min(remainingBudget, owed).toFixed(2));
    if (applyUsd <= 0) continue;

    remainingBudget = Number(Math.max(0, remainingBudget - applyUsd).toFixed(2));
    totalApplied = Number((totalApplied + applyUsd).toFixed(2));
    allocations.push({
      creditId: credit.id,
      userId: credit.userId,
      originCycleId: credit.originCycleId,
      originCycleName: credit.originCycleName,
      remainingBeforeUsd: owed,
      applyUsd,
      remainingAfterUsd: Number(Math.max(0, owed - applyUsd).toFixed(2)),
    });
  }

  return {
    allocations,
    totalAppliedUsd: totalApplied,
    leftoverCompanyUsd: Number(Math.max(0, availableCompanyUsd - totalApplied).toFixed(2)),
  };
}

