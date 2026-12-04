import type { Timestamp } from 'firebase/firestore';

export type Language = 'pt' | 'es';

export type UserRole = 'investor' | 'admin' | 'operador';

export type UserStatus = 'em_analise' | 'aprovado' | 'recusado';

export type DocumentType = 'CI' | 'CPF' | 'PASSPORT';

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  documentType: DocumentType;
  documentNumber: string;
  country: string;
  city: string;
  whatsapp: string;
  payoutDetails: string;
  photoURL?: string;
  role: UserRole;
  status: UserStatus;
  active?: boolean;
  rejectionReason?: string;
  preferredLang?: Language;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Lead {
  id?: string;
  name: string;
  whatsapp: string;
  email: string;
  message: string;
  language?: Language;
  status: 'novo' | 'contatado';
  createdAt?: Timestamp;
}

export interface VisitRequest {
  id?: string;
  name: string;
  whatsapp: string;
  preferredDate: string;
  peopleCount: number;
  notes?: string;
  language?: Language;
  status: 'pendente' | 'confirmada' | 'cancelada';
  createdAt?: Timestamp;
}

export interface PublicStats {
  hectares: number;
  activeTanks: number;
  kgProduced: number;
  visitsCompleted: number;
  concludedCycles?: number;
  hiddenMetrics?: {
    hectares?: boolean;
    activeTanks?: boolean;
    kgProduced?: boolean;
    visitsCompleted?: boolean;
    concludedCycles?: boolean;
  };
  updatedAt?: Timestamp;
}

export interface TankExample {
  id: string;
  namePt: string;
  nameEs: string;
  speciesPt: string;
  speciesEs: string;
  scientificName: string;
  statusPt: string;
  statusEs: string;
  statusTone: 'open' | 'growing' | 'almost_full';
  quotasSold: number;
  quotasLimit: number;
  quotaValueUsd: number;
  cycleMonths: number;
  image: string;
  springFedNotePt: string;
  springFedNoteEs: string;
}

// ==========================================
// PHASE 2: Settings, Tanks, Cycles & Quotas
// ==========================================

export interface GlobalSettings {
  defaultQuotaPriceUsd: number;
  usdToPyg: number;
  usdToBrl: number;
  ratesUpdatedAt?: Timestamp;
  reservationHours: number;
  defaultCompanyShare: number;
  bankInstructions: string;
  whatsapp: string;
  pagoparMode?: 'sandbox' | 'producao';
  programClosed?: boolean;
  programClosedAt?: Timestamp | null;
  updatedAt?: Timestamp;
}

export type UnitKind = 'piscicultura' | 'granja' | 'engorda_curta' | 'outro';
export type UnitVisibility = 'publica' | 'interna';

export type TankSpecies = 'tilapia' | 'pacu' | 'carpa' | 'camarao' | 'policultivo';
export type TankShape = 'circular' | 'retangular';
export type TankStatus = 'ativo' | 'preparacao' | 'manutencao' | 'inativo';

export interface Tank {
  id?: string;
  name: string;
  species: TankSpecies;
  coverUrl: string;
  description: string;
  shape: TankShape;
  diameterM?: number;
  lengthM?: number;
  widthM?: number;
  areaM2: number;
  equipment: string[];
  status: TankStatus;
  unitId?: string;
  unit: UnitKind;
  visibility: UnitVisibility;
  createdAt?: Timestamp;
}

export type CycleModel = 'lote' | 'projeto';
export type CycleStatus =
  | 'rascunho'
  | 'captando'
  | 'andamento'
  | 'despesca'
  | 'fechamento'
  | 'pago';

export type AllocationRule = 'por_cotas' | 'por_area' | 'manual';

export interface BudgetItem {
  category: string;
  amountUsd: number;
}

export interface FundAllocationItem {
  item: string;
  percentage: number;
}

export interface CycleScenarios {
  ruim: number;
  medio: number;
  bom: number;
}

export interface CycleTankClosingSummary {
  tankId: string;
  salesUsd: number;
  kgSold: number;
  directExpensesUsd: number;
  allocatedGeneralUsd: number;
  equipmentCycleCostUsd: number;
  netResultUsd: number;
}

export interface CycleClosingSummary {
  closedAt?: Timestamp;
  closedBy?: string;
  raisedUsd: number;
  totalSalesUsd: number;
  totalKgSold: number;
  totalExpensesUsd: number;
  totalUnamortizedUsd: number;
  investorsTotalUsd: number;
  companyTotalUsd: number;
  partialPaidUsd: number;
  finalPayoutUsd: number;
  returnPct: number;
  finalPayoutId?: string;
  tankSummaries?: CycleTankClosingSummary[];
}

export interface Cycle {
  id?: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  quotaPriceUsd: number;
  model: CycleModel;
  companyShare: number;
  structureFeeUsdPerKg: number;
  budgetUsd: number;
  budgetItems: BudgetItem[];
  fundAllocation: FundAllocationItem[];
  scenarios: CycleScenarios;
  maxQuotasPerInvestor: number;
  status: CycleStatus;
  publishedAt?: Timestamp | null;
  termsText: string;
  capOverBudgetJustification?: string;
  allocationRule?: AllocationRule;
  manualAllocation?: Record<string, number>;
  closing?: CycleClosingSummary;
  participantIds?: string[];
  createdAt?: Timestamp;
}

export interface CycleTankAllocation {
  tankId: string;
  quotaLimit: number;
  quotasSold: number;
  quotasReserved: number;
  expectedKg: number;
  lastReservationId?: string;
}

export type ReservationStatus =
  | 'aguardando_pagamento'
  | 'comprovante_enviado'
  | 'confirmada'
  | 'recusada'
  | 'expirada'
  | 'pago_sem_cota'
  | 'divergente';

export interface Reservation {
  id?: string;
  userId: string;
  cycleId: string;
  tankId: string;
  quotas: number;
  amountUsd: number;
  amountPyg?: number;
  rateUsed?: number;
  provider?: string;
  providerMode?: 'sandbox' | 'producao';
  providerOrderHash?: string;
  providerPaymentId?: string;
  checkoutUrl?: string;
  status: ReservationStatus;
  paidAt?: Timestamp | null;
  manualJustification?: string;
  refundMarkedAt?: Timestamp | null;
  refundMarkedBy?: string | null;
  proofUrl?: string;
  proofFileName?: string;
  expiresAt?: Timestamp;
  createdAt?: Timestamp;
  confirmedAt?: Timestamp;
  rejectReason?: string;
}

export interface PaymentEvent {
  id?: string;
  provider: string;
  orderHash: string;
  reservationId?: string | null;
  signatureValid: boolean;
  processed: boolean;
  outcome?: string;
  reason?: string;
  paid?: boolean;
  amountPyg?: number;
  paymentMethod?: string | null;
  createdAt?: Timestamp;
}

export interface Holding {
  id?: string;
  userId: string;
  cycleId: string;
  tankId: string;
  quotas: number;
  amountUsd: number;
  reservationId: string;
  closed?: boolean;
  receivedUsd?: number;
  returnPct?: number;
  closedAt?: Timestamp;
  createdAt?: Timestamp;
}

export interface TermAcceptance {
  id?: string;
  userId: string;
  cycleId: string;
  acceptedAt?: Timestamp;
  termsVersion: string;
}

// ==========================================
// PHASE 3: Finance, Production & Payouts
// ==========================================

export type CurrencyCode = 'USD' | 'PYG';

export interface ExpenseCategory {
  id?: string;
  name: string;
  isInvestment: boolean;
  usefulLifeCycles: number;
  active: boolean;
}

export interface Expense {
  id?: string;
  date: string;
  cycleId: string;
  tankId: string | null;
  categoryId: string;
  description: string;
  amount: number;
  currency: CurrencyCode;
  amountUsd: number;
  rateUsed: number;
  receiptUrl?: string;
  receiptFileName?: string;
  participantIds: string[];
  createdBy: string;
  createdAt?: Timestamp;
}

export interface Sale {
  id?: string;
  date: string;
  cycleId: string;
  tankId: string;
  buyerName: string;
  buyerId?: string; // Reserved for Phase 4 CRM
  product: 'peixe';
  kg: number;
  pricePerKg: number;
  currency: CurrencyCode;
  totalUsd: number;
  rateUsed: number;
  invoiceUrl?: string;
  invoiceFileName?: string;
  participantIds: string[];
  createdBy: string;
  createdAt?: Timestamp;
}

export interface Biometric {
  id?: string;
  cycleId: string;
  tankId: string;
  date: string;
  avgWeightG: number;
  estimatedCount: number;
  feedKg: number;
  mortalityPct: number;
  notes?: string;
  photos: string[];
  participantIds: string[];
  createdBy: string;
  createdAt?: Timestamp;
}

export type TankPostType = 'povoamento' | 'biometria' | 'despesca' | 'aviso';

export interface TankPostMediaItem {
  url: string;
  kind: 'image' | 'video';
  name?: string;
}

export interface TankPost {
  id?: string;
  cycleId: string;
  tankId: string;
  date: string;
  title: string;
  text: string;
  media: TankPostMediaItem[];
  type: TankPostType;
  participantIds: string[];
  createdBy: string;
  createdAt?: Timestamp;
}

export type PayoutType = 'parcial' | 'final';
export type PayoutStatus = 'rascunho' | 'pago';
export type PayoutPortion = 'capital' | 'lucro';

export interface Payout {
  id?: string;
  cycleId: string;
  tankId: string | null;
  type: PayoutType;
  totalUsd: number;
  date: string;
  status: PayoutStatus;
  note?: string;
  participantIds: string[];
  createdBy: string;
  createdAt?: Timestamp;
}

export interface PayoutItem {
  id?: string;
  userId: string;
  quotas: number;
  amountUsd: number;
  capitalUsd: number;
  profitUsd: number;
  portion: PayoutPortion;
  status: 'pendente' | 'pago';
  proofUrl?: string;
  proofFileName?: string;
  paidAt?: Timestamp | null;
}

export type NotificationType =
  | 'reserva_confirmada'
  | 'novo_post'
  | 'nova_biometria'
  | 'pagamento_realizado'
  | 'ciclo_fechado'
  | 'recuperacao_credito'
  | 'comunicado';

export interface AppNotification {
  id?: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string;
  cycleId?: string;
  tankId?: string;
  read: boolean;
  createdAt?: Timestamp;
}

// ==========================================
// PHASE 4: CRM Completo
// ==========================================

export type ContactType = 'lead' | 'investidor' | 'comprador' | 'fornecedor' | 'parceiro';
export type BuyerKind = 'restaurante' | 'mercado' | 'feira' | 'consumidor' | 'outro';
export type SupplierKind = 'racao' | 'alevinos' | 'equipamentos' | 'servicos' | 'outro';
export type ContactSource =
  | 'site'
  | 'whatsapp'
  | 'visita'
  | 'instagram'
  | 'facebook'
  | 'feira'
  | 'indicacao_espontanea'
  | 'outro';

export interface ContactAttachment {
  url: string;
  name: string;
  uploadedAt?: string;
}

export interface Contact {
  id?: string;
  name: string;
  types: ContactType[];
  phone: string;
  whatsapp: string;
  email: string;
  country: string;
  city: string;
  document: string;
  company?: string;
  buyerKind?: BuyerKind | '';
  supplierKind?: SupplierKind | '';
  source: ContactSource;
  tags: string[];
  ownerId: string;
  userId?: string | null;
  leadId?: string | null;
  visitId?: string | null;
  notes?: string;
  attachments?: ContactAttachment[];
  createdAt?: Timestamp;
  lastInteractionAt?: Timestamp | null;
}

export type InteractionType =
  | 'ligacao'
  | 'whatsapp'
  | 'email'
  | 'reuniao'
  | 'visita'
  | 'nota'
  | 'etapa';

export interface Interaction {
  id?: string;
  type: InteractionType;
  date: string;
  summary: string;
  createdBy: string;
  attachments: ContactAttachment[];
  createdAt?: Timestamp;
}

export type PipelineKind = 'investidores' | 'vendas' | 'personalizado';

export interface PipelineStage {
  id: string;
  nome: string;
  cor: string;
  ordem: number;
  isWon?: boolean;
  isLost?: boolean;
}

export interface Pipeline {
  id?: string;
  name: string;
  kind: PipelineKind;
  stages: PipelineStage[];
  createdAt?: Timestamp;
}

export type DealStatus = 'aberto' | 'ganho' | 'perdido';

export interface Deal {
  id?: string;
  pipelineId: string;
  stageId: string;
  contactId: string;
  title: string;
  valueUsd: number;
  expectedDate: string;
  ownerId: string;
  status: DealStatus;
  lostReason?: string;
  position: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type TaskPriority = 'baixa' | 'media' | 'alta';

export interface CrmTask {
  id?: string;
  title: string;
  description?: string;
  contactId?: string | null;
  dealId?: string | null;
  dueDate: string;
  priority: TaskPriority;
  ownerId: string;
  done: boolean;
  doneAt?: Timestamp | null;
  createdAt?: Timestamp;
}

export interface MessageTemplate {
  id?: string;
  name: string;
  language: Language;
  body: string;
  updatedAt?: Timestamp;
}

export interface Announcement {
  id?: string;
  title: string;
  body: string;
  segment: string;
  sentAt?: Timestamp;
  sentBy: string;
  recipientsCount: number;
}

export type OrderStatus = 'novo' | 'separando' | 'entregue' | 'pago' | 'cancelado';
export type OrderUnit = 'kg' | 'un' | 'cx' | 'dz' | 'bandeja';
export type OrderDestination = 'ciclo_cotistas' | 'unidade_interna';

export interface OrderItem {
  produto: string;
  especie: TankSpecies | string;
  quantidade: number;
  unidade: OrderUnit;
  preco: number;
}

export interface Order {
  id?: string;
  contactId: string;
  items: OrderItem[];
  totalUsd: number;
  currency: CurrencyCode;
  deliveryDate: string;
  status: OrderStatus;
  destino?: OrderDestination;
  unitId?: string | null;
  cycleId: string;
  tankId: string;
  saleId?: string | null;
  ledgerEntryId?: string | null;
  notes?: string;
  createdAt?: Timestamp;
}

// ==========================================
// PHASE 5: Unidades Internas, Caixa da Empresa, Operador, Visitas, Auditoria & Vitrine
// ==========================================

export interface FarmUnit {
  id?: string;
  name: string;
  kind: UnitKind;
  visibility: UnitVisibility;
  description: string;
  active: boolean;
  createdAt?: Timestamp;
}

export type HenPhase = 'cria' | 'recria' | 'postura';

export interface HenHouse {
  id?: string;
  unitId: string;
  name: string;
  birds: number;
  breed: string;
  housedAt: string;
  phase: HenPhase;
  equipment: string[];
  active: boolean;
  createdAt?: Timestamp;
}

export interface EggProduction {
  id?: string;
  henHouseId: string;
  date: string;
  collected: number;
  broken: number;
  sold: number;
  notes?: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export type InternalBatchStatus = 'ativo' | 'finalizado';

export interface InternalBatch {
  id?: string;
  unitId: string;
  tankId: string;
  name: string;
  startDate: string;
  initialCount: number;
  initialWeightG: number;
  juvenilePriceUsd: number;
  targetWeightG: number;
  status: InternalBatchStatus;
  notes?: string;
  createdAt?: Timestamp;
}

export type LedgerEntryType = 'entrada' | 'saida';
export type LedgerOrigin =
  | 'capital_proprio'
  | 'parte_empresa_ciclo'
  | 'venda_unidade_interna'
  | 'gasto_unidade_interna'
  | 'aporte_empresa_ao_ciclo'
  | 'recuperacao_credito'
  | 'outro';

export interface CompanyLedgerEntry {
  id?: string;
  date: string;
  type: LedgerEntryType;
  origin: LedgerOrigin;
  unitId?: string | null;
  cycleId?: string | null;
  amountUsd: number;
  description: string;
  receiptUrl?: string;
  receiptFileName?: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface CycleAdvance {
  id?: string;
  cycleId: string;
  date: string;
  amountUsd: number;
  description: string;
  ledgerEntryId: string;
  participantIds: string[];
  createdBy: string;
  createdAt?: Timestamp;
}

export type OperatorExpenseStatus = 'pendente' | 'aprovado' | 'recusado';

export interface OperatorExpense {
  id?: string;
  date: string;
  targetKind: 'ciclo' | 'unidade_interna';
  cycleId?: string | null;
  tankId?: string | null;
  unitId?: string | null;
  categoryId?: string | null;
  description: string;
  amount: number;
  currency: CurrencyCode;
  amountUsd: number;
  rateUsed: number;
  receiptUrl?: string;
  receiptFileName?: string;
  status: OperatorExpenseStatus;
  rejectReason?: string;
  reviewedBy?: string;
  createdBy: string;
  createdByName?: string;
  createdAt?: Timestamp;
}

export interface VisitSlot {
  id?: string;
  date: string;
  startTime: string;
  endTime: string;
  capacity: number;
  booked: number;
  meetingPoint: string;
  mapsUrl: string;
  notes?: string;
  active: boolean;
  createdAt?: Timestamp;
}

export type VisitBookingStatus =
  | 'agendada'
  | 'confirmada'
  | 'realizada'
  | 'cancelada'
  | 'nao_compareceu';

export interface VisitBooking {
  id?: string;
  slotId: string;
  slotDate: string;
  slotStartTime: string;
  slotEndTime: string;
  contactId?: string | null;
  userId?: string | null;
  name: string;
  whatsapp: string;
  people: number;
  peopleNames: string[];
  interests: string[];
  notes?: string;
  status: VisitBookingStatus;
  photos: string[];
  createdAt?: Timestamp;
}

export type AuditAction = 'create' | 'update' | 'delete';

export interface AuditLogEntry {
  id?: string;
  at?: Timestamp;
  userId: string;
  userName: string;
  action: AuditAction;
  entity: string;
  entityId: string;
  cycleId?: string | null;
  visibleToParticipantIds?: string[];
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  justification?: string;
}

export interface ShowcaseCommitment {
  titlePt: string;
  titleEs: string;
  descriptionPt: string;
  descriptionEs: string;
}

export interface ShowcaseFaqItem {
  questionPt: string;
  questionEs: string;
  answerPt: string;
  answerEs: string;
}

export interface SiteShowcaseContent {
  heroEyebrowPt: string;
  heroEyebrowEs: string;
  heroTitlePt: string;
  heroTitleEs: string;
  heroSubtitlePt: string;
  heroSubtitleEs: string;
  heroImageUrl: string;
  springImageUrl: string;
  aeratorsImageUrl: string;
  farmStoryTitlePt: string;
  farmStoryTitleEs: string;
  farmStoryBodyPt: string;
  farmStoryBodyEs: string;
  commitments: ShowcaseCommitment[];
  faqItems: ShowcaseFaqItem[];
  legalDisclaimerPt: string;
  legalDisclaimerEs: string;
  instagramUrl: string;
  youtubeUrl: string;
  whatsappNumber: string;
  whatsappDisplay: string;
  mapLat: number;
  mapLng: number;
  mapZoom: number;
  updatedAt?: Timestamp;
}

export type PublicUpdateType = 'povoamento' | 'despesca' | 'melhoria';

export interface PublicUpdate {
  id?: string;
  date: string;
  titlePt: string;
  titleEs: string;
  bodyPt: string;
  bodyEs: string;
  type: PublicUpdateType;
  media: string[];
  createdBy: string;
  createdAt?: Timestamp;
}

export interface RateHistoryEntry {
  id?: string;
  usdToPyg: number;
  usdToBrl: number;
  changedBy: string;
  changedByName: string;
  changedAt?: Timestamp;
}

// ==========================================
// CORREÇÃO 1: Créditos de Recuperação (Saldo a recuperar)
// ==========================================

export type RecoveryCreditStatus = 'aberto' | 'quitado';
export type RecoveryPaymentSource = 'parte_empresa_ciclo' | 'caixa_empresa';

export interface RecoveryCreditPayment {
  id: string;
  date: string;
  amountUsd: number;
  source: RecoveryPaymentSource;
  cycleId?: string | null;
  cycleName?: string | null;
  ledgerEntryId?: string | null;
  note: string;
  createdBy: string;
}

export interface RecoveryCredit {
  id?: string;
  userId: string;
  originCycleId: string;
  originCycleName: string;
  amountUsd: number;
  paidUsd: number;
  status: RecoveryCreditStatus;
  payments: RecoveryCreditPayment[];
  lastPaymentSource?: RecoveryPaymentSource | null;
  createdAt?: Timestamp;
  settledAt?: Timestamp | null;
}
