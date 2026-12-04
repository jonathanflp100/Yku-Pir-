import type {
  AuditAction,
  Biometric,
  CompanyLedgerEntry,
  CycleAdvance,
  EggProduction,
  FarmUnit,
  HenHouse,
  InternalBatch,
  OperatorExpense,
  PublicUpdate,
  RateHistoryEntry,
  SiteShowcaseContent,
  Tank,
  VisitBooking,
  VisitSlot,
} from '@/src/types';
import { DEFAULT_SITE_CONTENT } from '@/src/services/firebase/showcase';

const svgPhoto = (title: string, subtitle: string, accent: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#08324A"/>
          <stop offset="100%" stop-color="${accent}"/>
        </linearGradient>
      </defs>
      <rect width="640" height="400" fill="url(#bg)"/>
      <path d="M0 300 Q160 250 320 300 T640 290 L640 400 L0 400 Z" fill="#F5FAFA" opacity="0.22"/>
      <text x="40" y="175" font-family="Arial, sans-serif" font-size="26" font-weight="bold" fill="#FFFFFF">${title}</text>
      <text x="40" y="215" font-family="Arial, sans-serif" font-size="16" fill="#D7EAEA">${subtitle}</text>
      <text x="40" y="360" font-family="Arial, sans-serif" font-size="13" fill="#FFF6E6">Fazenda Ykuá Pirá · Nexora Acuicultura</text>
    </svg>`
  )}`;

export const DEMO_OP_RECEIPT_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300" viewBox="0 0 480 300">
    <rect width="480" height="300" fill="#F5FAFA"/>
    <rect x="20" y="20" width="440" height="260" rx="14" fill="#FFFFFF" stroke="#F28C28" stroke-width="2"/>
    <text x="40" y="60" font-family="Arial, sans-serif" font-size="17" font-weight="bold" fill="#08324A">NOTA DE CAMPO · FORNECEDOR LOCAL</text>
    <text x="40" y="102" font-family="Arial, sans-serif" font-size="14" fill="#08324A">Item: Ração Postura 18% + Calcário (12 sacos)</text>
    <text x="40" y="136" font-family="Arial, sans-serif" font-size="14" fill="#08324A">Unidade: Granja Ykuá Ryguasu (Interna)</text>
    <text x="40" y="174" font-family="Arial, sans-serif" font-size="19" font-weight="bold" fill="#F28C28">Total: PYG 2.184.000 (~US$ 280,00)</text>
    <text x="40" y="242" font-family="Arial, sans-serif" font-size="12" fill="#0E7C86">Foto tirada pelo operador em campo · Pendente de aprovação</text>
  </svg>`
)}`;

export const DEMO_UNITS: Array<Omit<FarmUnit, 'createdAt'> & { id: string }> = [
  {
    id: 'unit-piscicultura',
    name: 'Piscicultura',
    kind: 'piscicultura',
    visibility: 'publica',
    description: 'Tanques principais alimentados por nascentes abertos aos ciclos de cotistas.',
    active: true,
  },
  {
    id: 'unit-granja',
    name: 'Granja Ykuá Ryguasu',
    kind: 'granja',
    visibility: 'interna',
    description: 'Galpões internos de galinhas poedeiras financiados exclusivamente pelo Caixa da Empresa.',
    active: true,
  },
  {
    id: 'unit-engorda-curta',
    name: 'Engorda curta de juvenis',
    kind: 'engorda_curta',
    visibility: 'interna',
    description: 'Unidade interna de engorda rápida de juvenis (~500 g) sem participação de cotistas.',
    active: true,
  },
];

export const DEMO_INTERNAL_TANK: Omit<Tank, 'createdAt'> & { id: string } = {
  id: 'tanque-interno-j1',
  name: 'Tanque Interno J-01 (Juvenis)',
  species: 'tilapia',
  coverUrl: svgPhoto('Tanque Interno J-01', 'Unidade interna de engorda curta (500 g -> 1.2 kg)', '#0E7C86'),
  description: 'Tanque exclusivo da empresa para engorda curta de juvenis. Nunca entra em ciclos de cotistas.',
  shape: 'retangular',
  diameterM: 0,
  lengthM: 25,
  widthM: 12,
  areaM2: 300,
  equipment: ['1 Aerador 2 CV', 'Oxímetro portátil'],
  status: 'ativo',
  unitId: 'unit-engorda-curta',
  unit: 'engorda_curta',
  visibility: 'interna',
};

export const DEMO_HEN_HOUSES: Array<Omit<HenHouse, 'createdAt'> & { id: string }> = [
  {
    id: 'galpao-ryguasu-1',
    unitId: 'unit-granja',
    name: 'Galpão Poedeiras 01',
    birds: 500,
    breed: 'Hy-Line Brown',
    housedAt: '2025-11-10',
    phase: 'postura',
    equipment: ['Bebedouros automáticos', 'Ninhos coletivos', 'Iluminação 16h/dia'],
    active: true,
  },
];

function buildDayOffset(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function buildFutureSaturday(weeksAhead: number): string {
  const d = new Date();
  const day = d.getDay();
  const diffToSaturday = (6 - day + 7) % 7 || 7;
  d.setDate(d.getDate() + diffToSaturday + (weeksAhead - 1) * 7);
  return d.toISOString().slice(0, 10);
}

export const DEMO_EGG_PRODUCTION: Array<Omit<EggProduction, 'createdAt'> & { id: string }> =
  Array.from({ length: 30 }, (_, idx) => {
    const daysAgo = 29 - idx;
    const wave = Math.round(Math.sin(idx / 3) * 14);
    const collected = 415 + wave + (idx % 5);
    const broken = 4 + (idx % 4);
    const sold = collected - broken - (idx % 6);
    return {
      id: `demo-egg-${String(idx + 1).padStart(2, '0')}`,
      henHouseId: 'galpao-ryguasu-1',
      date: buildDayOffset(daysAgo),
      collected,
      broken,
      sold,
      notes: idx === 29 ? 'Lote com postura estável acima de 84%.' : '',
      createdBy: 'demo-operator-1',
    };
  });

export const DEMO_INTERNAL_BATCHES: Array<Omit<InternalBatch, 'createdAt'> & { id: string }> = [
  {
    id: 'lote-interno-j1',
    unitId: 'unit-engorda-curta',
    tankId: 'tanque-interno-j1',
    name: 'Engorda Curta Lote J-01',
    startDate: buildDayOffset(45),
    initialCount: 1200,
    initialWeightG: 500,
    juvenilePriceUsd: 1920,
    targetWeightG: 1250,
    status: 'ativo',
    notes: 'Juvenis comprados com ~500 g para entrega direta em restaurantes locais.',
  },
];

export const DEMO_INTERNAL_BIOMETRICS: Array<Omit<Biometric, 'createdAt'> & { id: string }> = [
  {
    id: 'bio-interno-1',
    cycleId: 'lote-interno-j1',
    tankId: 'tanque-interno-j1',
    date: buildDayOffset(40),
    avgWeightG: 545,
    estimatedCount: 1192,
    feedKg: 110,
    mortalityPct: 0.7,
    notes: 'Boa adaptação pós-transferência.',
    photos: [],
    participantIds: [],
    createdBy: 'demo-operator-1',
  },
  {
    id: 'bio-interno-2',
    cycleId: 'lote-interno-j1',
    tankId: 'tanque-interno-j1',
    date: buildDayOffset(22),
    avgWeightG: 790,
    estimatedCount: 1185,
    feedKg: 380,
    mortalityPct: 1.25,
    notes: 'Ganho diário dentro da meta.',
    photos: [],
    participantIds: [],
    createdBy: 'demo-operator-1',
  },
  {
    id: 'bio-interno-3',
    cycleId: 'lote-interno-j1',
    tankId: 'tanque-interno-j1',
    date: buildDayOffset(5),
    avgWeightG: 1060,
    estimatedCount: 1180,
    feedKg: 420,
    mortalityPct: 1.67,
    notes: 'Próximo ao peso alvo de despesca (1.250 g).',
    photos: [],
    participantIds: [],
    createdBy: 'demo-operator-1',
  },
];

export const DEMO_COMPANY_LEDGER: Array<Omit<CompanyLedgerEntry, 'createdAt'> & { id: string }> = [
  {
    id: 'ledger-1-capital',
    date: buildDayOffset(120),
    type: 'entrada',
    origin: 'capital_proprio',
    unitId: null,
    cycleId: null,
    amountUsd: 18000,
    description: 'Capital de giro inicial da Nexora Acuicultura S.A.',
    createdBy: 'admin',
  },
  {
    id: 'ledger-2-granja-aves',
    date: buildDayOffset(95),
    type: 'saida',
    origin: 'gasto_unidade_interna',
    unitId: 'unit-granja',
    cycleId: null,
    amountUsd: 4200,
    description: 'Aquisição de 500 poedeiras Hy-Line Brown + adaptação de ninhos',
    createdBy: 'admin',
  },
  {
    id: 'ledger-3-granja-racao',
    date: buildDayOffset(32),
    type: 'saida',
    origin: 'gasto_unidade_interna',
    unitId: 'unit-granja',
    cycleId: null,
    amountUsd: 1150,
    description: 'Ração postura mensal + suplemento mineral',
    createdBy: 'admin',
  },
  {
    id: 'ledger-4-granja-ovos',
    date: buildDayOffset(12),
    type: 'entrada',
    origin: 'venda_unidade_interna',
    unitId: 'unit-granja',
    cycleId: null,
    amountUsd: 2680,
    description: 'Venda recorrente de ovos caipiras para mercados regionais',
    createdBy: 'admin',
  },
  {
    id: 'ledger-5-engorda-juvenis',
    date: buildDayOffset(45),
    type: 'saida',
    origin: 'gasto_unidade_interna',
    unitId: 'unit-engorda-curta',
    cycleId: null,
    amountUsd: 2490,
    description: 'Compra de 1.200 juvenis (~500 g) + ração inicial Lote J-01',
    createdBy: 'admin',
  },
  {
    id: 'ledger-6-engorda-venda',
    date: buildDayOffset(8),
    type: 'entrada',
    origin: 'venda_unidade_interna',
    unitId: 'unit-engorda-curta',
    cycleId: null,
    amountUsd: 1640,
    description: 'Pré-venda de lote anterior de engorda curta',
    createdBy: 'admin',
  },
  {
    id: 'ledger-7-parte-ciclo1',
    date: buildDayOffset(6),
    type: 'entrada',
    origin: 'parte_empresa_ciclo',
    unitId: 'unit-piscicultura',
    cycleId: 'ciclo-1',
    amountUsd: 4850,
    description: 'Parte operacional da empresa no fechamento do Ciclo 1',
    createdBy: 'admin',
  },
  {
    id: 'ledger-8-aporte-ciclo1',
    date: buildDayOffset(25),
    type: 'saida',
    origin: 'aporte_empresa_ao_ciclo',
    unitId: null,
    cycleId: 'ciclo-1',
    amountUsd: 1500,
    description: 'Aporte da empresa ao ciclo (Ciclo 1): Reforço de ração de acabamento antes da despesca',
    createdBy: 'admin',
  },
];

export const DEMO_CYCLE_ADVANCES: Array<Omit<CycleAdvance, 'createdAt'> & { id: string }> = [
  {
    id: 'advance-ciclo1-1',
    cycleId: 'ciclo-1',
    date: buildDayOffset(25),
    amountUsd: 1500,
    description: 'Reforço temporário de caixa da empresa para compra antecipada de ração de engorda.',
    ledgerEntryId: 'ledger-8-aporte-ciclo1',
    participantIds: ['demo-investor-1', 'demo-investor-2', 'demo-investor-3'],
    createdBy: 'admin',
  },
];

export const DEMO_OPERATOR_USER = {
  uid: 'demo-operator-1',
  email: 'joao.operador@ykuapira.py',
  fullName: 'João Benítez (Operador)',
  documentType: 'CI' as const,
  documentNumber: '3.902.441',
  country: 'Paraguai',
  city: 'Alto Paraná',
  whatsapp: '+595 983 551 220',
  payoutDetails: '',
  role: 'operador' as const,
  status: 'aprovado' as const,
  active: true,
  preferredLang: 'pt' as const,
};

export const DEMO_OPERATOR_EXPENSES: Array<Omit<OperatorExpense, 'createdAt'> & { id: string }> = [
  {
    id: 'op-exp-1',
    date: buildDayOffset(1),
    targetKind: 'unidade_interna',
    cycleId: null,
    tankId: null,
    unitId: 'unit-granja',
    categoryId: null,
    description: 'Ração Postura 18% + Calcário (12 sacos) - entrega na Granja',
    amount: 2184000,
    currency: 'PYG',
    amountUsd: 280,
    rateUsed: 7800,
    receiptUrl: DEMO_OP_RECEIPT_SVG,
    receiptFileName: 'nota_racao_granja.svg',
    status: 'pendente',
    createdBy: 'demo-operator-1',
    createdByName: 'João Benítez (Operador)',
  },
  {
    id: 'op-exp-2',
    date: buildDayOffset(7),
    targetKind: 'ciclo',
    cycleId: 'ciclo-2',
    tankId: 'tanque-f',
    unitId: null,
    categoryId: 'racao',
    description: 'Sacos emergenciais de ração 32% proteína para Tanque F',
    amount: 340,
    currency: 'USD',
    amountUsd: 340,
    rateUsed: 7800,
    receiptUrl: DEMO_OP_RECEIPT_SVG,
    receiptFileName: 'nota_tanque_f.svg',
    status: 'aprovado',
    reviewedBy: 'admin',
    createdBy: 'demo-operator-1',
    createdByName: 'João Benítez (Operador)',
  },
];

export const DEMO_VISIT_SLOTS: Array<Omit<VisitSlot, 'createdAt'> & { id: string }> = [
  {
    id: 'slot-past-1',
    date: buildDayOffset(14),
    startTime: '09:00',
    endTime: '11:30',
    capacity: 6,
    booked: 2,
    meetingPoint: 'Portaria Principal · Fazenda Ykuá Pirá, km 18',
    mapsUrl: 'https://maps.google.com/?q=-25.5163,-54.6111',
    notes: 'Roteiro matinal pelos tanques A, B e nascente.',
    active: true,
  },
  {
    id: 'slot-past-2',
    date: buildDayOffset(7),
    startTime: '09:00',
    endTime: '11:30',
    capacity: 6,
    booked: 3,
    meetingPoint: 'Portaria Principal · Fazenda Ykuá Pirá, km 18',
    mapsUrl: 'https://maps.google.com/?q=-25.5163,-54.6111',
    notes: 'Acompanhamento de biometria em campo.',
    active: true,
  },
  {
    id: 'slot-next-1',
    date: buildFutureSaturday(1),
    startTime: '09:00',
    endTime: '11:30',
    capacity: 8,
    booked: 2,
    meetingPoint: 'Portaria Principal · Fazenda Ykuá Pirá, km 18',
    mapsUrl: 'https://maps.google.com/?q=-25.5163,-54.6111',
    notes: 'Visita guiada aberta para investidores e futuros cotistas.',
    active: true,
  },
  {
    id: 'slot-next-2',
    date: buildFutureSaturday(2),
    startTime: '09:00',
    endTime: '11:30',
    capacity: 8,
    booked: 0,
    meetingPoint: 'Portaria Principal · Fazenda Ykuá Pirá, km 18',
    mapsUrl: 'https://maps.google.com/?q=-25.5163,-54.6111',
    notes: 'Sábado técnico com demonstração de qualidade de água.',
    active: true,
  },
  {
    id: 'slot-next-3',
    date: buildFutureSaturday(3),
    startTime: '09:00',
    endTime: '11:30',
    capacity: 8,
    booked: 0,
    meetingPoint: 'Portaria Principal · Fazenda Ykuá Pirá, km 18',
    mapsUrl: 'https://maps.google.com/?q=-25.5163,-54.6111',
    notes: 'Sábado de visita à nascente e tanques.',
    active: true,
  },
  {
    id: 'slot-next-4',
    date: buildFutureSaturday(4),
    startTime: '09:00',
    endTime: '11:30',
    capacity: 8,
    booked: 0,
    meetingPoint: 'Portaria Principal · Fazenda Ykuá Pirá, km 18',
    mapsUrl: 'https://maps.google.com/?q=-25.5163,-54.6111',
    notes: 'Visita técnica mensal.',
    active: true,
  },
];

export const DEMO_VISITS: Array<Omit<VisitBooking, 'createdAt'> & { id: string }> = [
  {
    id: 'visit-realizada-1',
    slotId: 'slot-past-1',
    slotDate: buildDayOffset(14),
    slotStartTime: '09:00',
    slotEndTime: '11:30',
    contactId: 'contact-1',
    userId: 'demo-investor-1',
    name: 'Carlos Mendoza',
    whatsapp: '+595 981 234 567',
    people: 2,
    peopleNames: ['Carlos Mendoza', 'Lucía Mendoza'],
    interests: ['tanque-a', 'tanque-b'],
    notes: 'Quer conhecer os aeradores e o sistema de nascente.',
    status: 'realizada',
    photos: [
      svgPhoto('Visita Realizada · Carlos Mendoza', 'Vistoria no Tanque A e nascente principal', '#0E7C86'),
    ],
  },
  {
    id: 'visit-realizada-2',
    slotId: 'slot-past-2',
    slotDate: buildDayOffset(7),
    slotStartTime: '09:00',
    slotEndTime: '11:30',
    contactId: 'contact-2',
    userId: 'demo-investor-2',
    name: 'Fernanda Ribeiro Silva',
    whatsapp: '+55 45 99912-3344',
    people: 3,
    peopleNames: ['Fernanda Silva', 'Rafael Silva', 'Clara Silva'],
    interests: ['tanque-h'],
    notes: 'Acompanhando ciclo em captação.',
    status: 'realizada',
    photos: [
      svgPhoto('Visita Realizada · Fernanda Silva', 'Conferência do Tanque H com equipe técnica', '#2BB673'),
    ],
  },
  {
    id: 'visit-agendada-3',
    slotId: 'slot-next-1',
    slotDate: buildFutureSaturday(1),
    slotStartTime: '09:00',
    slotEndTime: '11:30',
    contactId: 'contact-3',
    userId: 'demo-investor-3',
    name: 'Mateo Villalba',
    whatsapp: '+595 971 445 889',
    people: 2,
    peopleNames: ['Mateo Villalba', 'Diego Villalba'],
    interests: ['tanque-f'],
    notes: 'Confirmado para sábado de manhã.',
    status: 'confirmada',
    photos: [],
  },
];

export const DEMO_SITE_CONTENT: Omit<SiteShowcaseContent, 'updatedAt'> = {
  ...DEFAULT_SITE_CONTENT,
};

export const DEMO_PUBLIC_UPDATES: Array<Omit<PublicUpdate, 'createdAt'> & { id: string }> = [
  {
    id: 'pub-upd-1',
    date: buildDayOffset(18),
    titlePt: 'Povoamento completo dos Tanques F e G para o Ciclo 2',
    titleEs: 'Poblamiento completo de los Tanques F y G para el Ciclo 2',
    bodyPt:
      'Recebemos novos lotes de alevinos selecionados de Tilápia Gift e Pacu, com aclimatação acompanhada por oxímetros em tempo real.',
    bodyEs:
      'Recibimos nuevos lotes de alevinos seleccionados de Tilapia Gift y Pacú, con aclimatación monitoreada por oxímetros en tiempo real.',
    type: 'povoamento',
    media: [
      svgPhoto('Povoamento Ciclo 2', 'Aclimatação dos alevinos no Tanque F', '#0E7C86'),
    ],
    createdBy: 'admin',
  },
  {
    id: 'pub-upd-2',
    date: buildDayOffset(9),
    titlePt: 'Instalação de novos refletores solares e aeradores reserva',
    titleEs: 'Instalación de nuevos reflectores solares y aireadores de respaldo',
    bodyPt:
      'Reforçamos a segurança noturna e a redundância de oxigenação ao redor dos tanques principais da Piscicultura.',
    bodyEs:
      'Reforzamos la seguridad nocturna y la redundancia de oxigenación alrededor de los tanques principales de la Piscicultura.',
    type: 'melhoria',
    media: [
      svgPhoto('Melhoria na Infraestrutura', 'Novos aeradores e iluminação solar instalados', '#F28C28'),
    ],
    createdBy: 'admin',
  },
  {
    id: 'pub-upd-3',
    date: buildDayOffset(3),
    titlePt: 'Despesca final do Ciclo 1 superou a meta de peso médio',
    titleEs: 'Cosecha final del Ciclo 1 superó la meta de peso promedio',
    bodyPt:
      'As entregas aos restaurantes parceiros foram concluídas com excelente conversão alimentar e transparência total no extrato dos cotistas.',
    bodyEs:
      'Las entregas a restaurantes aliados concluyeron con excelente conversión alimenticia y transparencia total en el extracto de los participantes.',
    type: 'despesca',
    media: [
      svgPhoto('Despesca Ciclo 1', 'Peso médio final de 1,18 kg · Qualidade premium', '#2BB673'),
    ],
    createdBy: 'admin',
  },
];

export const DEMO_RATE_HISTORY: Array<{
  id: string;
  usdToPyg: number;
  usdToBrl: number;
  changedBy: string;
  changedByName: string;
}> = [
  {
    id: 'rate-hist-1',
    usdToPyg: 7650,
    usdToBrl: 5.72,
    changedBy: 'admin',
    changedByName: 'Admin Ykuá Pirá',
  },
  {
    id: 'rate-hist-2',
    usdToPyg: 7740,
    usdToBrl: 5.8,
    changedBy: 'admin',
    changedByName: 'Admin Ykuá Pirá',
  },
  {
    id: 'rate-hist-3',
    usdToPyg: 7800,
    usdToBrl: 5.85,
    changedBy: 'admin',
    changedByName: 'Admin Ykuá Pirá',
  },
];

export interface DemoAuditSeed {
  id: string;
  userId: string;
  userName: string;
  action: AuditAction;
  entity: string;
  entityId: string;
  cycleId: string | null;
  visibleToParticipantIds: string[];
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  justification?: string;
}

const CICLO1_PARTICIPANTS = ['demo-investor-1', 'demo-investor-2', 'demo-investor-3'];
const CICLO2_PARTICIPANTS = ['demo-investor-2'];

export const DEMO_AUDIT_LOGS: DemoAuditSeed[] = [
  {
    id: 'audit-01',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'create',
    entity: 'unit',
    entityId: 'unit-piscicultura',
    cycleId: null,
    visibleToParticipantIds: [],
    before: null,
    after: { name: 'Piscicultura', visibility: 'publica' },
  },
  {
    id: 'audit-02',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'create',
    entity: 'unit',
    entityId: 'unit-granja',
    cycleId: null,
    visibleToParticipantIds: [],
    before: null,
    after: { name: 'Granja Ykuá Ryguasu', visibility: 'interna' },
  },
  {
    id: 'audit-03',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'create',
    entity: 'cycle',
    entityId: 'ciclo-1',
    cycleId: 'ciclo-1',
    visibleToParticipantIds: CICLO1_PARTICIPANTS,
    before: null,
    after: { name: 'Ciclo 1 · Safra Outono', status: 'captando', quotaPriceUsd: 200 },
  },
  {
    id: 'audit-04',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'update',
    entity: 'cycle',
    entityId: 'ciclo-1',
    cycleId: 'ciclo-1',
    visibleToParticipantIds: CICLO1_PARTICIPANTS,
    before: { budgetUsd: 28000, status: 'captando' },
    after: { budgetUsd: 30000, status: 'andamento' },
    justification: 'Inclusão de sistema reserva de aeração para os tanques A e B durante onda de calor.',
  },
  {
    id: 'audit-05',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'update',
    entity: 'cycleTank',
    entityId: 'ciclo-1_tanque-a',
    cycleId: 'ciclo-1',
    visibleToParticipantIds: CICLO1_PARTICIPANTS,
    before: { expectedKg: 4800 },
    after: { expectedKg: 5200 },
    justification: 'Ajuste de projeção após primeira biometria positiva de sobrevivência (98,5%).',
  },
  {
    id: 'audit-06',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'create',
    entity: 'cycleAdvance',
    entityId: 'advance-ciclo1-1',
    cycleId: 'ciclo-1',
    visibleToParticipantIds: CICLO1_PARTICIPANTS,
    before: null,
    after: { amountUsd: 1500, description: 'Aporte da empresa para compra antecipada de ração' },
  },
  {
    id: 'audit-07',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'update',
    entity: 'cycle',
    entityId: 'ciclo-1',
    cycleId: 'ciclo-1',
    visibleToParticipantIds: CICLO1_PARTICIPANTS,
    before: { status: 'despesca' },
    after: { status: 'pago', allocationRule: 'por_cotas' },
    justification: 'Fechamento oficial e liquidação integral aos participantes do Ciclo 1.',
  },
  {
    id: 'audit-08',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'create',
    entity: 'cycle',
    entityId: 'ciclo-2',
    cycleId: 'ciclo-2',
    visibleToParticipantIds: CICLO2_PARTICIPANTS,
    before: null,
    after: { name: 'Ciclo 2 · Safra Inverno', quotaPriceUsd: 200, status: 'captando' },
  },
  {
    id: 'audit-09',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'update',
    entity: 'cycle',
    entityId: 'ciclo-2',
    cycleId: 'ciclo-2',
    visibleToParticipantIds: CICLO2_PARTICIPANTS,
    before: { maxQuotasPerInvestor: 20 },
    after: { maxQuotasPerInvestor: 25 },
    justification: 'Ampliação do limite máximo por investidor a pedido dos participantes recorrentes.',
  },
  {
    id: 'audit-10',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'update',
    entity: 'settings',
    entityId: 'global',
    cycleId: null,
    visibleToParticipantIds: [],
    before: { usdToPyg: 7740, usdToBrl: 5.8 },
    after: { usdToPyg: 7800, usdToBrl: 5.85 },
  },
  {
    id: 'audit-11',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'create',
    entity: 'user',
    entityId: 'demo-operator-1',
    cycleId: null,
    visibleToParticipantIds: [],
    before: null,
    after: { fullName: 'João Benítez (Operador)', role: 'operador', active: true },
  },
  {
    id: 'audit-12',
    userId: 'demo-operator-1',
    userName: 'João Benítez (Operador)',
    action: 'create',
    entity: 'eggProduction',
    entityId: 'demo-egg-30',
    cycleId: null,
    visibleToParticipantIds: [],
    before: null,
    after: { henHouseId: 'galpao-ryguasu-1', collected: 428, broken: 5 },
  },
  {
    id: 'audit-13',
    userId: 'demo-operator-1',
    userName: 'João Benítez (Operador)',
    action: 'create',
    entity: 'operatorExpense',
    entityId: 'op-exp-2',
    cycleId: 'ciclo-2',
    visibleToParticipantIds: [],
    before: null,
    after: { amountUsd: 340, targetKind: 'ciclo', tankId: 'tanque-f' },
  },
  {
    id: 'audit-14',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'update',
    entity: 'operatorExpense',
    entityId: 'op-exp-2',
    cycleId: 'ciclo-2',
    visibleToParticipantIds: [],
    before: { status: 'pendente' },
    after: { status: 'aprovado', targetKind: 'ciclo' },
  },
  {
    id: 'audit-15',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'create',
    entity: 'companyLedger',
    entityId: 'ledger-4-granja-ovos',
    cycleId: null,
    visibleToParticipantIds: [],
    before: null,
    after: { type: 'entrada', origin: 'venda_unidade_interna', amountUsd: 2680 },
  },
  {
    id: 'audit-16',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'create',
    entity: 'visitSlot',
    entityId: 'slot-next-1',
    cycleId: null,
    visibleToParticipantIds: [],
    before: null,
    after: { date: buildFutureSaturday(1), capacity: 8 },
  },
  {
    id: 'audit-17',
    userId: 'demo-operator-1',
    userName: 'João Benítez (Operador)',
    action: 'update',
    entity: 'visit',
    entityId: 'visit-realizada-1',
    cycleId: null,
    visibleToParticipantIds: [],
    before: { status: 'confirmada' },
    after: { status: 'realizada', photosCount: 1 },
  },
  {
    id: 'audit-18',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'update',
    entity: 'siteContent',
    entityId: 'public',
    cycleId: null,
    visibleToParticipantIds: [],
    before: { heroTitlePt: 'Versão anterior' },
    after: { heroTitlePt: DEFAULT_SITE_CONTENT.heroTitlePt },
  },
  {
    id: 'audit-19',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'create',
    entity: 'publicUpdate',
    entityId: 'pub-upd-3',
    cycleId: null,
    visibleToParticipantIds: [],
    before: null,
    after: { type: 'despesca', titlePt: 'Despesca final do Ciclo 1 superou a meta de peso médio' },
  },
  {
    id: 'audit-20',
    userId: 'admin',
    userName: 'Diretoria Ykuá Pirá',
    action: 'update',
    entity: 'reservation',
    entityId: 'demo-res-confirmed-3',
    cycleId: 'ciclo-2',
    visibleToParticipantIds: [],
    before: { status: 'comprovante_enviado' },
    after: { status: 'confirmada', quotas: 12, amountUsd: 2400 },
  },
];
