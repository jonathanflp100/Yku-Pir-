import type {
  Contact,
  ContactSource,
  ContactType,
  CrmTask,
  Cycle,
  Deal,
  Holding,
  Order,
  PayoutItem,
  Pipeline,
  Sale,
  Tank,
} from '@/src/types';

export function normalizePhoneDigits(raw: string | undefined | null): string {
  return String(raw || '').replace(/\D/g, '');
}

export function buildWhatsappUrl(whatsappOrPhone: string | undefined | null, message?: string): string | null {
  const digits = normalizePhoneDigits(whatsappOrPhone);
  if (digits.length < 6) return null;
  if (message && message.trim().length > 0) {
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  }
  return `https://wa.me/${digits}`;
}

export interface TemplateVarValues {
  nome?: string;
  ciclo?: string;
  tanque?: string;
  valor?: string;
  data?: string;
}

export function interpolateTemplateVars(body: string, vars: TemplateVarValues): string {
  return body
    .replace(/\{nome\}/gi, vars.nome || '')
    .replace(/\{ciclo\}/gi, vars.ciclo || '')
    .replace(/\{tanque\}/gi, vars.tanque || '')
    .replace(/\{valor\}/gi, vars.valor || '')
    .replace(/\{data\}/gi, vars.data || '');
}

export function findDuplicateContact(
  candidate: {
    id?: string;
    whatsapp?: string;
    phone?: string;
    email?: string;
    userId?: string | null;
  },
  existing: Contact[]
): Contact | null {
  const emailNorm = (candidate.email || '').trim().toLowerCase();
  const waDigits = normalizePhoneDigits(candidate.whatsapp);
  const phDigits = normalizePhoneDigits(candidate.phone);
  const waTail = waDigits.length >= 8 ? waDigits.slice(-8) : waDigits;
  const phTail = phDigits.length >= 8 ? phDigits.slice(-8) : phDigits;

  for (const c of existing) {
    if (candidate.id && c.id === candidate.id) continue;
    if (candidate.userId && c.userId && candidate.userId === c.userId) return c;
    const cEmail = (c.email || '').trim().toLowerCase();
    if (emailNorm && cEmail && emailNorm === cEmail) return c;

    const cWa = normalizePhoneDigits(c.whatsapp);
    const cPh = normalizePhoneDigits(c.phone);
    const cWaTail = cWa.length >= 8 ? cWa.slice(-8) : cWa;
    const cPhTail = cPh.length >= 8 ? cPh.slice(-8) : cPh;

    if (waTail && ((cWaTail && waTail === cWaTail) || (cPhTail && waTail === cPhTail))) {
      return c;
    }
    if (phTail && ((cWaTail && phTail === cWaTail) || (cPhTail && phTail === cPhTail))) {
      return c;
    }
  }
  return null;
}

export function findDuplicateGroups(contacts: Contact[]): Contact[][] {
  const visited = new Set<string>();
  const groups: Contact[][] = [];

  for (const c of contacts) {
    if (!c.id || visited.has(c.id)) continue;
    const matches = contacts.filter((other) => {
      if (!other.id || other.id === c.id) return false;
      const emailMatch =
        c.email && other.email && c.email.trim().toLowerCase() === other.email.trim().toLowerCase();
      const wa1 = normalizePhoneDigits(c.whatsapp || c.phone).slice(-8);
      const wa2 = normalizePhoneDigits(other.whatsapp || other.phone).slice(-8);
      const waMatch = wa1.length >= 8 && wa2.length >= 8 && wa1 === wa2;
      return Boolean(emailMatch || waMatch);
    });
    if (matches.length > 0) {
      const group = [c, ...matches];
      group.forEach((item) => item.id && visited.add(item.id));
      groups.push(group);
    }
  }
  return groups;
}

const VALID_CONTACT_TYPES: ContactType[] = ['lead', 'investidor', 'comprador', 'fornecedor', 'parceiro'];
const VALID_SOURCES: ContactSource[] = [
  'site',
  'whatsapp',
  'visita',
  'instagram',
  'facebook',
  'feira',
  'indicacao_espontanea',
  'outro',
];

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseContactsCsv(csvText: string): Array<Omit<Contact, 'id' | 'createdAt' | 'ownerId'>> {
  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const delimiter = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const headers = splitCsvLine(lines[0], delimiter).map((h) => h.toLowerCase().trim());

  const idx = (aliases: string[]) => headers.findIndex((h) => aliases.includes(h));
  const iName = idx(['nome', 'name', 'contato']);
  const iTypes = idx(['tipos', 'types', 'tipo', 'type']);
  const iPhone = idx(['telefone', 'phone', 'tel']);
  const iWhatsapp = idx(['whatsapp', 'wa', 'celular']);
  const iEmail = idx(['email', 'e-mail']);
  const iCountry = idx(['pais', 'país', 'country']);
  const iCity = idx(['cidade', 'ciudad', 'city']);
  const iDoc = idx(['documento', 'document', 'ci', 'cpf', 'ruc']);
  const iCompany = idx(['empresa', 'company']);
  const iSource = idx(['origem', 'source']);
  const iTags = idx(['tags', 'etiquetas']);
  const iNotes = idx(['notas', 'notes', 'observacoes']);

  const rows: Array<Omit<Contact, 'id' | 'createdAt' | 'ownerId'>> = [];

  for (let r = 1; r < lines.length; r++) {
    const cols = splitCsvLine(lines[r], delimiter);
    const get = (i: number) => (i >= 0 && i < cols.length ? cols[i].trim() : '');
    const name = get(iName);
    if (!name) continue;

    const rawTypes = get(iTypes)
      .split(/[|/]/)
      .map((t) => t.trim().toLowerCase())
      .filter((t): t is ContactType => VALID_CONTACT_TYPES.includes(t as ContactType));

    const rawSource = get(iSource).toLowerCase() as ContactSource;
    const source: ContactSource = VALID_SOURCES.includes(rawSource) ? rawSource : 'outro';

    const tags = get(iTags)
      .split(/[|/]/)
      .map((t) => t.trim())
      .filter(Boolean);

    rows.push({
      name: name.slice(0, 140),
      types: rawTypes.length > 0 ? rawTypes : ['lead'],
      phone: get(iPhone).slice(0, 40),
      whatsapp: (get(iWhatsapp) || get(iPhone)).slice(0, 40),
      email: get(iEmail).slice(0, 254),
      country: (get(iCountry) || 'Paraguai').slice(0, 80),
      city: get(iCity).slice(0, 100),
      document: get(iDoc).slice(0, 40),
      company: get(iCompany).slice(0, 140),
      source,
      tags,
      notes: get(iNotes).slice(0, 4000),
    });
  }
  return rows;
}

export function timestampToMs(val: unknown): number | null {
  if (!val) return null;
  if (typeof val === 'number') return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return null;
}

export function daysSinceValue(val: unknown, nowMs = Date.now()): number | null {
  const ms = timestampToMs(val);
  if (ms === null) return null;
  return Math.max(0, Math.floor((nowMs - ms) / (1000 * 60 * 60 * 24)));
}

export function computeInvestorPortfolioForUser(
  userId: string | null | undefined,
  holdings: Holding[],
  payoutItemsByPayout: Record<string, PayoutItem[]>
): {
  quotas: number;
  cyclesCount: number;
  investedUsd: number;
  receivedUsd: number;
  capitalReturnedPct: number;
  userHoldings: Holding[];
} {
  if (!userId) {
    return {
      quotas: 0,
      cyclesCount: 0,
      investedUsd: 0,
      receivedUsd: 0,
      capitalReturnedPct: 0,
      userHoldings: [],
    };
  }
  const userHoldings = holdings.filter((h) => h.userId === userId);
  const quotas = userHoldings.reduce((acc, h) => acc + h.quotas, 0);
  const investedUsd = userHoldings.reduce((acc, h) => acc + h.amountUsd, 0);
  const cyclesCount = new Set(userHoldings.map((h) => h.cycleId)).size;

  let receivedUsd = 0;
  let capitalReceivedUsd = 0;
  Object.values(payoutItemsByPayout).forEach((items) => {
    items.forEach((item) => {
      if (item.userId === userId && item.status === 'pago') {
        receivedUsd += item.amountUsd;
        capitalReceivedUsd += item.capitalUsd;
      }
    });
  });

  const capitalReturnedPct =
    investedUsd > 0 ? Math.min(100, Number(((capitalReceivedUsd / investedUsd) * 100).toFixed(1))) : 0;

  return {
    quotas,
    cyclesCount,
    investedUsd,
    receivedUsd,
    capitalReturnedPct,
    userHoldings,
  };
}

export interface CrmReportsData {
  leadsByOrigin: Array<{ source: string; count: number }>;
  leadsByMonth: Array<{ month: string; count: number }>;
  funnelConversion: Array<{
    stageId: string;
    stageName: string;
    count: number;
    pctFromStart: number;
  }>;
  avgDaysLeadToActiveInvestor: number | null;
  investorsByCountry: Array<{ country: string; count: number; investedUsd: number }>;
  avgTicketQuotas: number;
  avgTicketUsd: number;
  recurrenceRatePct: number;
  topBuyers: Array<{
    contactId: string;
    buyerName: string;
    ordersCount: number;
    kgTotal: number;
    totalUsd: number;
  }>;
  salesByMonth: Array<{ month: string; kg: number; totalUsd: number }>;
  salesBySpecies: Array<{ species: string; kg: number; totalUsd: number }>;
  lossReasons: Array<{ reason: string; count: number }>;
}

export function computeCrmReports(params: {
  contacts: Contact[];
  pipelines: Pipeline[];
  deals: Deal[];
  holdings: Holding[];
  orders: Order[];
  sales: Sale[];
  tanks: Tank[];
  nowMs?: number;
}): CrmReportsData {
  const { contacts, pipelines, deals, holdings, orders, sales, tanks } = params;
  const tanksMap: Record<string, Tank> = {};
  tanks.forEach((t) => {
    if (t.id) tanksMap[t.id] = t;
  });
  const contactsMap: Record<string, Contact> = {};
  contacts.forEach((c) => {
    if (c.id) contactsMap[c.id] = c;
  });

  // 1. Leads / contacts by origin
  const originCounts: Record<string, number> = {};
  contacts.forEach((c) => {
    const src = c.source || 'outro';
    originCounts[src] = (originCounts[src] || 0) + 1;
  });
  const leadsByOrigin = Object.entries(originCounts)
    .map(([source, count]) => ({ source, count }))
    .sort((a, b) => b.count - a.count);

  // 2. Contacts created by month
  const leadMonthMap: Record<string, number> = {};
  contacts.forEach((c) => {
    const ms = timestampToMs(c.createdAt);
    const month = ms ? new Date(ms).toISOString().slice(0, 7) : '2026-09';
    leadMonthMap[month] = (leadMonthMap[month] || 0) + 1;
  });
  const leadsByMonth = Object.entries(leadMonthMap)
    .map(([month, count]) => ({ month, count }))
    .sort((a, b) => a.month.localeCompare(b.month));

  // 3. Funnel conversion (Investor pipeline)
  const investorPipeline = pipelines.find((p) => p.kind === 'investidores') || pipelines[0];
  const investorDeals = investorPipeline
    ? deals.filter((d) => d.pipelineId === investorPipeline.id)
    : [];
  const totalInvDeals = Math.max(1, investorDeals.length);
  const funnelConversion = (investorPipeline?.stages || [])
    .slice()
    .sort((a, b) => a.ordem - b.ordem)
    .map((stage) => {
      const count = investorDeals.filter((d) => d.stageId === stage.id).length;
      return {
        stageId: stage.id,
        stageName: stage.nome,
        count,
        pctFromStart: Number(((count / totalInvDeals) * 100).toFixed(1)),
      };
    });

  // 4. Average time lead -> active investor (in days)
  const holdingByUser: Record<string, { firstMs: number | null; quotas: number; usd: number; count: number }> = {};
  holdings.forEach((h) => {
    const hMs = timestampToMs(h.createdAt);
    if (!holdingByUser[h.userId]) {
      holdingByUser[h.userId] = { firstMs: hMs, quotas: 0, usd: 0, count: 0 };
    }
    const bucket = holdingByUser[h.userId];
    bucket.quotas += h.quotas;
    bucket.usd += h.amountUsd;
    bucket.count += 1;
    if (hMs !== null && (bucket.firstMs === null || hMs < bucket.firstMs)) {
      bucket.firstMs = hMs;
    }
  });

  const conversionDays: number[] = [];
  contacts.forEach((c) => {
    if (!c.userId || !holdingByUser[c.userId]) return;
    const cMs = timestampToMs(c.createdAt);
    const hMs = holdingByUser[c.userId].firstMs;
    if (cMs !== null && hMs !== null && hMs >= cMs) {
      conversionDays.push((hMs - cMs) / (1000 * 60 * 60 * 24));
    }
  });
  const avgDaysLeadToActiveInvestor =
    conversionDays.length > 0
      ? Number((conversionDays.reduce((a, b) => a + b, 0) / conversionDays.length).toFixed(1))
      : null;

  // 5. Investors by country
  const countryMap: Record<string, { count: number; investedUsd: number }> = {};
  contacts
    .filter((c) => c.types.includes('investidor'))
    .forEach((c) => {
      const country = c.country || 'Não informado';
      if (!countryMap[country]) countryMap[country] = { count: 0, investedUsd: 0 };
      countryMap[country].count += 1;
      if (c.userId && holdingByUser[c.userId]) {
        countryMap[country].investedUsd += holdingByUser[c.userId].usd;
      }
    });
  const investorsByCountry = Object.entries(countryMap)
    .map(([country, data]) => ({ country, ...data }))
    .sort((a, b) => b.investedUsd - a.investedUsd || b.count - a.count);

  // 6. Average ticket & recurrence rate
  const investorUsers = Object.values(holdingByUser);
  const avgTicketQuotas =
    investorUsers.length > 0
      ? Number(
          (investorUsers.reduce((acc, u) => acc + u.quotas, 0) / investorUsers.length).toFixed(1)
        )
      : 0;
  const avgTicketUsd =
    investorUsers.length > 0
      ? Number(
          (investorUsers.reduce((acc, u) => acc + u.usd, 0) / investorUsers.length).toFixed(2)
        )
      : 0;
  const recurrentCount = investorUsers.filter((u) => u.count >= 2).length;
  const recurrenceRatePct =
    investorUsers.length > 0
      ? Number(((recurrentCount / investorUsers.length) * 100).toFixed(1))
      : 0;

  // 7. Top buyers (combining Orders and linked Sales cleanly)
  const buyerAgg: Record<string, { buyerName: string; ordersCount: number; kgTotal: number; totalUsd: number }> = {};
  orders
    .filter((o) => o.status !== 'cancelado')
    .forEach((o) => {
      const contact = contactsMap[o.contactId];
      const key = o.contactId;
      if (!buyerAgg[key]) {
        buyerAgg[key] = {
          buyerName: contact?.company || contact?.name || o.contactId,
          ordersCount: 0,
          kgTotal: 0,
          totalUsd: 0,
        };
      }
      buyerAgg[key].ordersCount += 1;
      buyerAgg[key].totalUsd += o.totalUsd;
      o.items.forEach((it) => {
        if (it.unidade === 'kg') buyerAgg[key].kgTotal += Number(it.quantidade) || 0;
      });
    });

  const linkedSaleIds = new Set(orders.map((o) => o.saleId).filter(Boolean));
  sales.forEach((s) => {
    if (s.id && linkedSaleIds.has(s.id)) return;
    const key = s.buyerId || `sale:${s.buyerName}`;
    if (!buyerAgg[key]) {
      buyerAgg[key] = {
        buyerName: s.buyerName,
        ordersCount: 0,
        kgTotal: 0,
        totalUsd: 0,
      };
    }
    buyerAgg[key].ordersCount += 1;
    buyerAgg[key].kgTotal += s.kg;
    buyerAgg[key].totalUsd += s.totalUsd;
  });

  const topBuyers = Object.entries(buyerAgg)
    .map(([contactId, data]) => ({ contactId, ...data }))
    .sort((a, b) => b.totalUsd - a.totalUsd);

  // 8. Sales by month & by species
  const salesMonthMap: Record<string, { kg: number; totalUsd: number }> = {};
  const speciesMap: Record<string, { kg: number; totalUsd: number }> = {};

  sales.forEach((s) => {
    const month = (s.date || '').slice(0, 7) || '2027-01';
    if (!salesMonthMap[month]) salesMonthMap[month] = { kg: 0, totalUsd: 0 };
    salesMonthMap[month].kg += s.kg;
    salesMonthMap[month].totalUsd += s.totalUsd;

    const sp = tanksMap[s.tankId]?.species || 'tilapia';
    if (!speciesMap[sp]) speciesMap[sp] = { kg: 0, totalUsd: 0 };
    speciesMap[sp].kg += s.kg;
    speciesMap[sp].totalUsd += s.totalUsd;
  });

  const salesByMonth = Object.entries(salesMonthMap)
    .map(([month, data]) => ({ month, ...data }))
    .sort((a, b) => a.month.localeCompare(b.month));
  const salesBySpecies = Object.entries(speciesMap)
    .map(([species, data]) => ({ species, ...data }))
    .sort((a, b) => b.totalUsd - a.totalUsd);

  // 9. Loss reasons
  const reasonMap: Record<string, number> = {};
  deals
    .filter((d) => d.status === 'perdido')
    .forEach((d) => {
      const r = (d.lostReason || 'Sem motivo informado').trim();
      reasonMap[r] = (reasonMap[r] || 0) + 1;
    });
  const lossReasons = Object.entries(reasonMap)
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count);

  return {
    leadsByOrigin,
    leadsByMonth,
    funnelConversion,
    avgDaysLeadToActiveInvestor,
    investorsByCountry,
    avgTicketQuotas,
    avgTicketUsd,
    recurrenceRatePct,
    topBuyers,
    salesByMonth,
    salesBySpecies,
    lossReasons,
  };
}

export function isTaskOverdue(task: Pick<CrmTask, 'dueDate' | 'done'>, todayIso?: string): boolean {
  if (task.done) return false;
  const today = todayIso || new Date().toISOString().slice(0, 10);
  return task.dueDate < today;
}

export function isDealStalled(deal: Pick<Deal, 'status' | 'updatedAt' | 'createdAt'>, days = 7, nowMs = Date.now()): boolean {
  if (deal.status !== 'aberto') return false;
  const refMs = timestampToMs(deal.updatedAt) ?? timestampToMs(deal.createdAt);
  if (refMs === null) return false;
  return nowMs - refMs > days * 24 * 60 * 60 * 1000;
}
