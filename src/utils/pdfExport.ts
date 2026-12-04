import { jsPDF } from 'jspdf';
import type { Cycle, Expense, ExpenseCategory, Sale, Tank } from '@/src/types';
import type { TankFinancialSummary } from './calculations';

function sanitizeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: unknown[][]) {
  const csvLines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((r) => r.map(sanitizeCsvCell).join(',')),
  ].join('\n');

  const blob = new Blob([`\uFEFF${csvLines}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportCycleClosingPdf(params: {
  cycle: Cycle;
  tanksMap: Record<string, Tank>;
  categoriesMap: Record<string, ExpenseCategory>;
  expenses: Expense[];
  sales: Sale[];
  tankSummaries: TankFinancialSummary[];
  raisedUsd: number;
  totalSalesUsd: number;
  totalCycleExpensesUsd: number;
  investorsTotalUsd: number;
  companyTotalUsd: number;
  partialPaidUsd: number;
  finalPayoutUsd: number;
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 44;

  const line = (text: string, opts?: { bold?: boolean; size?: number; color?: [number, number, number] }) => {
    if (y > 780) {
      doc.addPage();
      y = 44;
    }
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(opts?.size ?? 10);
    if (opts?.color) doc.setTextColor(...opts.color);
    else doc.setTextColor(8, 50, 74);
    doc.text(text, 40, y);
    y += (opts?.size ?? 10) + 6;
  };

  line('YKUA PIRA - RELATORIO DE FECHAMENTO DE CICLO', { bold: true, size: 15, color: [14, 124, 134] });
  line(`${params.cycle.name} (${params.cycle.startDate} -> ${params.cycle.endDate})`, { bold: true, size: 12 });
  line(`Modelo: ${params.cycle.model.toUpperCase()} | % Empresa: ${Math.round(params.cycle.companyShare * 100)}%`);
  y += 6;

  line('1. RESUMO FINANCEIRO', { bold: true, size: 12, color: [14, 124, 134] });
  line(`Captado dos cotistas: US$ ${params.raisedUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  line(`Receita bruta de vendas: US$ ${params.totalSalesUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  line(`Gastos considerados no ciclo (c/ amortizacao): US$ ${params.totalCycleExpensesUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  line(`Total dos cotistas: US$ ${params.investorsTotalUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  line(`Participacao da empresa: US$ ${params.companyTotalUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  line(`Pagamentos parciais ja realizados: US$ ${params.partialPaidUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  line(`Saldo final a distribuir: US$ ${params.finalPayoutUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, { bold: true });
  y += 8;

  line('2. PREVISTO (ORCAMENTO) x REALIZADO', { bold: true, size: 12, color: [14, 124, 134] });
  line(`Orcamento total previsto: US$ ${params.cycle.budgetUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
  for (const bi of params.cycle.budgetItems) {
    line(`  - ${bi.category}: US$ ${bi.amountUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}`, { size: 9 });
  }
  y += 8;

  line('3. RESULTADO POR TANQUE (COM RATEIO)', { bold: true, size: 12, color: [14, 124, 134] });
  for (const ts of params.tankSummaries) {
    const name = params.tanksMap[ts.tankId]?.name || ts.tankId;
    line(
      `${name} | Vendas: US$ ${ts.salesUsd.toFixed(2)} (${ts.kgSold} kg) | Dir: US$ ${ts.directExpensesUsd.toFixed(2)} | Rateio: US$ ${ts.allocatedGeneralUsd.toFixed(2)} | Res: US$ ${ts.netResultUsd.toFixed(2)}`,
      { size: 9 }
    );
  }
  y += 8;

  line(`4. VENDAS (${params.sales.length})`, { bold: true, size: 12, color: [14, 124, 134] });
  for (const s of params.sales.slice(0, 40)) {
    const tkName = params.tanksMap[s.tankId]?.name || s.tankId;
    line(`${s.date} | ${tkName} | ${s.buyerName} | ${s.kg} kg | US$ ${s.totalUsd.toFixed(2)}`, { size: 9 });
  }
  y += 8;

  line(`5. GASTOS (${params.expenses.length})`, { bold: true, size: 12, color: [14, 124, 134] });
  for (const e of params.expenses.slice(0, 60)) {
    const tkName = e.tankId ? params.tanksMap[e.tankId]?.name || e.tankId : 'Geral do ciclo';
    const catName = params.categoriesMap[e.categoryId]?.name || e.categoryId;
    line(`${e.date} | ${tkName} | ${catName} | ${e.description} | US$ ${e.amountUsd.toFixed(2)}`, { size: 9 });
  }

  doc.save(`fechamento-${params.cycle.id || 'ciclo'}.pdf`);
}

export interface InvestorStatementEntry {
  date: string;
  kind: 'aporte' | 'pagamento';
  cycleName: string;
  detail: string;
  portion?: string;
  amountUsd: number;
}

export function exportInvestorStatementPdf(params: {
  investorName: string;
  investorEmail: string;
  entries: InvestorStatementEntry[];
  totalInvestedUsd: number;
  totalReceivedCapitalUsd: number;
  totalReceivedProfitUsd: number;
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 44;

  const line = (text: string, opts?: { bold?: boolean; size?: number; color?: [number, number, number] }) => {
    if (y > 780) {
      doc.addPage();
      y = 44;
    }
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(opts?.size ?? 10);
    if (opts?.color) doc.setTextColor(...opts.color);
    else doc.setTextColor(8, 50, 74);
    doc.text(text, 40, y);
    y += (opts?.size ?? 10) + 6;
  };

  line('YKUA PIRA - EXTRATO DO PARTICIPANTE', { bold: true, size: 15, color: [14, 124, 134] });
  line(`Titular: ${params.investorName} (${params.investorEmail})`, { bold: true, size: 11 });
  y += 6;
  line(`Total aportado: US$ ${params.totalInvestedUsd.toFixed(2)}`);
  line(`Capital devolvido: US$ ${params.totalReceivedCapitalUsd.toFixed(2)}`);
  line(`Lucro recebido: US$ ${params.totalReceivedProfitUsd.toFixed(2)}`);
  line(
    `Total recebido: US$ ${(params.totalReceivedCapitalUsd + params.totalReceivedProfitUsd).toFixed(2)}`,
    { bold: true }
  );
  y += 10;

  line('MOVIMENTACOES CRONOLOGICAS', { bold: true, size: 12, color: [14, 124, 134] });
  for (const e of params.entries) {
    const sign = e.kind === 'aporte' ? '-' : '+';
    const tag = e.kind === 'aporte' ? 'APORTE' : `PAGAMENTO (${e.portion || 'capital'})`;
    line(`${e.date} | ${tag} | ${e.cycleName} | ${e.detail} | ${sign} US$ ${e.amountUsd.toFixed(2)}`, {
      size: 9,
    });
  }

  doc.save(`extrato-ykua-pira.pdf`);
}

export function exportOrderReceiptPdf(params: {
  order: import('@/src/types').Order;
  buyerName: string;
  buyerDocument?: string;
  buyerCity?: string;
  buyerPhone?: string;
  cycleName: string;
  tankName: string;
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 44;

  const line = (
    text: string,
    opts?: { bold?: boolean; size?: number; color?: [number, number, number] }
  ) => {
    if (y > 780) {
      doc.addPage();
      y = 44;
    }
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(opts?.size ?? 10);
    if (opts?.color) doc.setTextColor(...opts.color);
    else doc.setTextColor(8, 50, 74);
    doc.text(text, 40, y);
    y += (opts?.size ?? 10) + 6;
  };

  line('YKUA PIRA · NEXORA ACUICULTURA', { bold: true, size: 15, color: [14, 124, 134] });
  line(`RECIBO DE PEDIDO #${params.order.id || 'NOVO'}`, { bold: true, size: 12 });
  line(`Do nascente ao seu prato - com transparencia.`, { size: 9, color: [90, 110, 120] });
  y += 8;

  line('COMPRADOR', { bold: true, size: 11, color: [14, 124, 134] });
  line(`Nome / Empresa: ${params.buyerName}`, { bold: true });
  if (params.buyerDocument) line(`Documento: ${params.buyerDocument}`);
  if (params.buyerCity) line(`Cidade: ${params.buyerCity}`);
  if (params.buyerPhone) line(`Contato: ${params.buyerPhone}`);
  y += 8;

  line('ORIGEM E ENTREGA', { bold: true, size: 11, color: [14, 124, 134] });
  line(`Ciclo de origem: ${params.cycleName}`);
  line(`Tanque de origem: ${params.tankName}`);
  line(`Data de entrega: ${params.order.deliveryDate}`);
  line(`Status do pedido: ${params.order.status.toUpperCase()}`);
  y += 8;

  line('ITENS DO PEDIDO', { bold: true, size: 11, color: [14, 124, 134] });
  for (const item of params.order.items) {
    const subtotal = (Number(item.quantidade) || 0) * (Number(item.preco) || 0);
    line(
      `- ${item.produto} (${item.especie}) | ${item.quantidade} ${item.unidade} x ${params.order.currency} ${Number(item.preco).toFixed(2)} = ${params.order.currency} ${subtotal.toFixed(2)}`,
      { size: 9 }
    );
  }
  y += 8;

  line(
    `TOTAL EQUIVALENTE EM USD: US$ ${params.order.totalUsd.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`,
    { bold: true, size: 13, color: [14, 124, 134] }
  );

  if (params.order.notes) {
    y += 6;
    line(`Observacoes: ${params.order.notes}`, { size: 9 });
  }

  doc.save(`recibo-pedido-${params.order.id || 'ykua-pira'}.pdf`);
}

export function exportFarmConsolidatedReportPdf(params: {
  cycles: Array<{
    name: string;
    status: string;
    raisedUsd: number;
    receivedUsd: number;
    returnPct: number;
  }>;
  ledgerSummary: {
    balanceUsd: number;
    totalInflowsUsd: number;
    totalOutflowsUsd: number;
    byOrigin: Record<string, { inflowsUsd: number; outflowsUsd: number }>;
  };
  productionTotals: {
    totalFishKgSold: number;
    totalEggsCollected: number;
    totalEggsBroken: number;
    totalEggsSold: number;
  };
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 44;

  const line = (
    text: string,
    opts?: { bold?: boolean; size?: number; color?: [number, number, number] }
  ) => {
    if (y > 780) {
      doc.addPage();
      y = 44;
    }
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(opts?.size ?? 10);
    if (opts?.color) doc.setTextColor(...opts.color);
    else doc.setTextColor(8, 50, 74);
    doc.text(text, 40, y);
    y += (opts?.size ?? 10) + 6;
  };

  line('YKUA PIRA · RELATORIO GERAL CONSOLIDADO DA FAZENDA', {
    bold: true,
    size: 14,
    color: [14, 124, 134],
  });
  line(`Gerado em: ${new Date().toISOString().slice(0, 10)}`, { size: 9, color: [90, 110, 120] });
  y += 8;

  line('1. CICLOS DE COTISTAS', { bold: true, size: 12, color: [14, 124, 134] });
  let sumRaised = 0;
  let sumReceived = 0;
  for (const c of params.cycles) {
    sumRaised += c.raisedUsd;
    sumReceived += c.receivedUsd;
    line(
      `- ${c.name} [${c.status}] | Captado: US$ ${c.raisedUsd.toFixed(2)} | Recebido/Vendas: US$ ${c.receivedUsd.toFixed(2)} | Retorno: ${c.returnPct.toFixed(1)}%`,
      { size: 9 }
    );
  }
  line(
    `TOTAL CICLOS -> Captado: US$ ${sumRaised.toFixed(2)} | Vendas/Recebido: US$ ${sumReceived.toFixed(2)}`,
    { bold: true, size: 10 }
  );
  y += 10;

  line('2. CAIXA DA EMPRESA (UNIDADES INTERNAS & EMPRESA)', {
    bold: true,
    size: 12,
    color: [14, 124, 134],
  });
  line(`Entradas acumuladas: US$ ${params.ledgerSummary.totalInflowsUsd.toFixed(2)}`);
  line(`Saidas acumuladas: US$ ${params.ledgerSummary.totalOutflowsUsd.toFixed(2)}`);
  line(`Saldo atual do Caixa da Empresa: US$ ${params.ledgerSummary.balanceUsd.toFixed(2)}`, {
    bold: true,
  });
  for (const [origin, totals] of Object.entries(params.ledgerSummary.byOrigin)) {
    line(
      `  * ${origin}: Entradas US$ ${totals.inflowsUsd.toFixed(2)} | Saidas US$ ${totals.outflowsUsd.toFixed(2)}`,
      { size: 9 }
    );
  }
  y += 10;

  line('3. PRODUCAO CONSOLIDADA', { bold: true, size: 12, color: [14, 124, 134] });
  line(`Peixes comercializados nos ciclos: ${params.productionTotals.totalFishKgSold.toLocaleString('en-US')} kg`);
  line(`Ovos coletados na Granja: ${params.productionTotals.totalEggsCollected.toLocaleString('en-US')} un`);
  line(`Ovos vendidos: ${params.productionTotals.totalEggsSold.toLocaleString('en-US')} un`);
  line(`Ovos quebrados/perdas: ${params.productionTotals.totalEggsBroken.toLocaleString('en-US')} un`);

  doc.save(`relatorio-geral-ykua-pira-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportQuotaReceiptPdf(params: {
  reservation: import('@/src/types').Reservation;
  investorName: string;
  investorEmail: string;
  cycleName: string;
  tankName: string;
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = 48;

  const line = (
    text: string,
    opts?: { bold?: boolean; size?: number; color?: [number, number, number] }
  ) => {
    if (y > 780) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(opts?.size ?? 10);
    if (opts?.color) doc.setTextColor(...opts.color);
    else doc.setTextColor(8, 50, 74);
    doc.text(text, 40, y);
    y += (opts?.size ?? 10) + 7;
  };

  const r = params.reservation;
  const confirmedStr =
    r.confirmedAt?.toDate?.()?.toLocaleString('pt-BR') ||
    r.paidAt?.toDate?.()?.toLocaleString('pt-BR') ||
    new Date().toLocaleString('pt-BR');

  line('YKUA PIRA · NEXORA ACUICULTURA', { bold: true, size: 15, color: [14, 124, 134] });
  line('COMPROVANTE DE AQUISICAO DE COTAS', { bold: true, size: 13 });
  line('Do nascente ao seu prato - com transparencia.', { size: 9, color: [90, 110, 120] });
  y += 10;

  line('DADOS DO PARTICIPANTE', { bold: true, size: 11, color: [14, 124, 134] });
  line(`Nome: ${params.investorName}`, { bold: true });
  line(`E-mail: ${params.investorEmail}`);
  y += 8;

  line('DETALHES DA PARTICIPACAO', { bold: true, size: 11, color: [14, 124, 134] });
  line(`Reserva ID: ${r.id || '-'}`);
  line(`Ciclo: ${params.cycleName}`);
  line(`Tanque: ${params.tankName}`);
  line(`Quantidade de cotas: ${r.quotas}`);
  line(`Status: ${r.status.toUpperCase()}`);
  line(`Data da confirmacao: ${confirmedStr}`);
  y += 8;

  line('DADOS DO PAGAMENTO E CAMBIO', { bold: true, size: 11, color: [14, 124, 134] });
  line(`Gateway: ${(r.provider || 'pagopar').toUpperCase()} (${r.providerMode || 'producao'})`);
  line(`Pedido Pagopar (Nº / Hash): ${r.providerPaymentId || '-'} / ${r.providerOrderHash || '-'}`);
  line(
    `Valor em Dolar (USD): US$ ${r.amountUsd.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`,
    { bold: true, size: 11 }
  );
  if (typeof r.amountPyg === 'number' && r.amountPyg > 0) {
    line(`Valor em Guaranis (PYG): Gs ${Math.round(r.amountPyg).toLocaleString('es-PY')}`, {
      bold: true,
    });
  }
  if (typeof r.rateUsed === 'number' && r.rateUsed > 0) {
    line(`Cotacao aplicada: 1 USD = Gs ${r.rateUsed.toLocaleString('es-PY')}`);
  }
  if (r.manualJustification) {
    line(`Observacao / Justificativa manual: ${r.manualJustification}`, { size: 9 });
  }

  doc.save(`recibo-cotas-${r.id || 'ykua-pira'}.pdf`);
}



