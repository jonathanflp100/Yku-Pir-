import crypto from 'node:crypto';
import type {
  CreatePaymentOrderInput,
  CreatePaymentOrderResult,
  PaymentMode,
  PaymentOrderStatus,
  PaymentProvider,
  VerifiedNotificationResult,
  VerifyNotificationInput,
} from './paymentProvider.js';

export function sha1Hex(value: string): string {
  return crypto.createHash('sha1').update(value, 'utf8').digest('hex');
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const cleanA = String(a || '').trim().toLowerCase();
  const cleanB = String(b || '').trim().toLowerCase();
  if (!cleanA || !cleanB || cleanA.length !== cleanB.length) {
    return false;
  }
  const bufA = Buffer.from(cleanA, 'utf8');
  const bufB = Buffer.from(cleanB, 'utf8');
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Pagopar SHA-1 token for `iniciar-transaccion`:
 * sha1(privateKey + id_pedido_comercio + String(monto_total))
 */
export function computePagoparInitiateToken(
  privateKey: string,
  orderId: string,
  amountPyg: number
): string {
  return sha1Hex(`${privateKey}${orderId}${String(Math.round(amountPyg))}`);
}

/**
 * Pagopar SHA-1 token for `pedidos/1.1/traer`:
 * sha1(privateKey + "CONSULTA")
 */
export function computePagoparQueryToken(privateKey: string): string {
  return sha1Hex(`${privateKey}CONSULTA`);
}

/**
 * Pagopar SHA-1 token sent in webhook notification:
 * sha1(privateKey + hash_pedido)
 */
export function computePagoparWebhookToken(privateKey: string, orderHash: string): string {
  return sha1Hex(`${privateKey}${orderHash}`);
}

/**
 * Formats a Date into `YYYY-MM-DD HH:mm:ss` in America/Asuncion timezone.
 */
export function formatPagoparDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Asuncion',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

export interface PagoparWebhookItem {
  hash_pedido?: string;
  pagado?: boolean;
  cancelado?: boolean;
  monto?: string | number;
  fecha_pago?: string | null;
  forma_pago?: string | null;
  forma_pago_identificador?: string | number;
  numero_pedido?: string | number;
  token?: string;
  [key: string]: unknown;
}

export interface PagoparWebhookBody {
  respuesta?: boolean;
  resultado?: PagoparWebhookItem[];
}

export function extractPagoparNotificationItem(body: unknown): PagoparWebhookItem | null {
  if (!body || typeof body !== 'object') return null;
  const parsed = body as PagoparWebhookBody;
  if (!Array.isArray(parsed.resultado) || parsed.resultado.length === 0) {
    return null;
  }
  const first = parsed.resultado[0];
  if (!first || typeof first !== 'object') return null;
  return first;
}

export interface PagoparProviderConfig {
  publicKey: string;
  privateKey: string;
  apiBaseUrl?: string;
  checkoutBaseUrl?: string;
  fetchFn?: typeof fetch;
}

export class PagoparProvider implements PaymentProvider {
  public readonly name = 'pagopar';
  private readonly publicKey: string;
  private readonly privateKey: string;
  private readonly apiBaseUrl: string;
  private readonly checkoutBaseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(config: PagoparProviderConfig) {
    this.publicKey = config.publicKey.trim();
    this.privateKey = config.privateKey.trim();
    this.apiBaseUrl = (
      config.apiBaseUrl ||
      process.env.PAGOPAR_API_BASE_URL ||
      'https://api.pagopar.com'
    ).replace(/\/+$/, '');
    this.checkoutBaseUrl = (
      config.checkoutBaseUrl ||
      process.env.PAGOPAR_CHECKOUT_BASE_URL ||
      'https://www.pagopar.com'
    ).replace(/\/+$/, '');
    this.fetchFn = config.fetchFn || fetch;
  }

  async createOrder(input: CreatePaymentOrderInput): Promise<CreatePaymentOrderResult> {
    if (!this.publicKey || !this.privateKey) {
      throw new Error('PAGOPAR_KEYS_NOT_CONFIGURED');
    }

    const amountPyg = Math.max(1, Math.round(input.amountPyg));
    const token = computePagoparInitiateToken(this.privateKey, input.reservationId, amountPyg);

    const payload = {
      token,
      comprador: {
        ruc: input.buyer.document || '0',
        email: input.buyer.email,
        ciudad: null,
        nombre: input.buyer.name.slice(0, 120),
        telefono: input.buyer.phone.slice(0, 30),
        direccion: (input.buyer.city || 'Paraguay').slice(0, 150),
        documento: (input.buyer.document || '0').slice(0, 40),
        coordenadas: '',
        razon_social: input.buyer.name.slice(0, 120),
        tipo_documento: input.buyer.documentType === 'CPF' ? 'CPF' : 'CI',
        direccion_referencia: null,
      },
      public_key: this.publicKey,
      monto_total: amountPyg,
      tipo_pedido: 'VENTA-COMERCIO',
      compras_items: [
        {
          ciudad: '1',
          nombre: input.description.slice(0, 140),
          cantidad: Math.max(1, Math.round(input.quotas)),
          categoria: '909',
          public_key: this.publicKey,
          url_imagen: '',
          descripcion: input.description.slice(0, 200),
          id_producto: 1,
          precio_total: amountPyg,
          vendedor_telefono: '',
          vendedor_direccion: '',
          vendedor_direccion_referencia: '',
          vendedor_coordenadas: '',
        },
      ],
      fecha_maxima_pago: formatPagoparDate(input.expiresAt),
      id_pedido_comercio: input.reservationId,
      descripcion_resumen: input.description.slice(0, 200),
      ...(input.returnUrl ? { url_respuesta: input.returnUrl } : {}),
    };

    const res = await this.fetchFn(
      `${this.apiBaseUrl}/api/comercios/2.0/iniciar-transaccion`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }
    );

    const json = (await res.json().catch(() => null)) as {
      respuesta?: boolean;
      resultado?: Array<{ data?: string; pedido?: string }>;
      mensaje?: string;
    } | null;

    if (!res.ok || !json || json.respuesta !== true || !Array.isArray(json.resultado) || !json.resultado[0]?.data) {
      const msg = json?.mensaje || `Pagopar iniciar-transaccion failed (${res.status})`;
      throw new Error(`PAGOPAR_CREATE_ORDER_FAILED: ${msg}`);
    }

    const orderHash = String(json.resultado[0].data);
    const orderNumber = json.resultado[0].pedido ? String(json.resultado[0].pedido) : undefined;
    const checkoutUrl = `${this.checkoutBaseUrl}/pagos/${encodeURIComponent(orderHash)}`;

    return {
      provider: this.name,
      orderHash,
      orderNumber,
      checkoutUrl,
      raw: json,
    };
  }

  async verifyNotification(input: VerifyNotificationInput): Promise<VerifiedNotificationResult> {
    if (!this.privateKey) {
      return { valid: false, reason: 'MISSING_PRIVATE_KEY', orderHash: '' };
    }

    const item = extractPagoparNotificationItem(input.body);
    if (!item || typeof item.hash_pedido !== 'string' || !item.hash_pedido.trim()) {
      return { valid: false, reason: 'MISSING_HASH_PEDIDO', orderHash: '' };
    }

    const orderHash = item.hash_pedido.trim();
    const receivedToken = typeof item.token === 'string' ? item.token.trim() : '';
    if (!receivedToken) {
      return { valid: false, reason: 'MISSING_TOKEN', orderHash };
    }

    const expectedToken = computePagoparWebhookToken(this.privateKey, orderHash);
    if (!timingSafeEqualHex(receivedToken, expectedToken)) {
      return { valid: false, reason: 'INVALID_SIGNATURE', orderHash, eventToken: receivedToken };
    }

    return {
      valid: true,
      orderHash,
      eventToken: receivedToken,
      payloadSummary: {
        pagado: Boolean(item.pagado),
        cancelado: Boolean(item.cancelado),
        monto: item.monto ?? null,
        numero_pedido: item.numero_pedido ?? null,
        forma_pago: item.forma_pago ?? null,
      },
    };
  }

  async getOrderStatus(orderHash: string, _mode: PaymentMode): Promise<PaymentOrderStatus> {
    if (!this.publicKey || !this.privateKey) {
      throw new Error('PAGOPAR_KEYS_NOT_CONFIGURED');
    }

    const res = await this.fetchFn(`${this.apiBaseUrl}/api/pedidos/1.1/traer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hash_pedido: orderHash,
        token_publico: this.publicKey,
        token: computePagoparQueryToken(this.privateKey),
      }),
    });

    const json = (await res.json().catch(() => null)) as {
      respuesta?: boolean;
      resultado?: PagoparWebhookItem[];
      mensaje?: string;
    } | null;

    if (!res.ok || !json || json.respuesta !== true || !Array.isArray(json.resultado) || !json.resultado[0]) {
      const msg = json?.mensaje || `Pagopar traer failed (${res.status})`;
      throw new Error(`PAGOPAR_GET_ORDER_STATUS_FAILED: ${msg}`);
    }

    const item = json.resultado[0];
    return {
      orderHash: String(item.hash_pedido || orderHash),
      orderNumber: item.numero_pedido ? String(item.numero_pedido) : undefined,
      paid: item.pagado === true,
      cancelled: item.cancelado === true,
      amountPyg: Math.round(Number(item.monto || 0)),
      paidAt: item.fecha_pago ? String(item.fecha_pago) : null,
      paymentMethod: item.forma_pago ? String(item.forma_pago) : null,
      raw: json,
    };
  }
}
