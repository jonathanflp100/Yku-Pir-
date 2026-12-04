export type PaymentMode = 'sandbox' | 'producao';

export interface PaymentBuyer {
  name: string;
  email: string;
  phone: string;
  document: string;
  documentType?: string;
  city?: string;
}

export interface CreatePaymentOrderInput {
  reservationId: string;
  amountPyg: number;
  amountUsd: number;
  quotas: number;
  description: string;
  expiresAt: Date;
  buyer: PaymentBuyer;
  mode: PaymentMode;
  returnUrl?: string;
}

export interface CreatePaymentOrderResult {
  provider: string;
  orderHash: string;
  orderNumber?: string;
  checkoutUrl: string;
  raw?: unknown;
}

export interface VerifyNotificationInput {
  headers: Record<string, string | string[] | undefined>;
  body: unknown;
  rawBody?: Buffer;
}

export interface VerifiedNotificationResult {
  valid: boolean;
  reason?: string;
  orderHash: string;
  eventToken?: string;
  payloadSummary?: Record<string, unknown>;
}

export interface PaymentOrderStatus {
  orderHash: string;
  orderNumber?: string;
  paid: boolean;
  cancelled: boolean;
  amountPyg: number;
  paidAt?: string | null;
  paymentMethod?: string | null;
  raw?: unknown;
}

export interface PaymentProvider {
  readonly name: string;
  createOrder(input: CreatePaymentOrderInput): Promise<CreatePaymentOrderResult>;
  verifyNotification(input: VerifyNotificationInput): Promise<VerifiedNotificationResult>;
  getOrderStatus(orderHash: string, mode: PaymentMode): Promise<PaymentOrderStatus>;
}
