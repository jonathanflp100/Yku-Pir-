"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PagoparProvider = void 0;
exports.sha1Hex = sha1Hex;
exports.timingSafeEqualHex = timingSafeEqualHex;
exports.computePagoparInitiateToken = computePagoparInitiateToken;
exports.computePagoparQueryToken = computePagoparQueryToken;
exports.computePagoparWebhookToken = computePagoparWebhookToken;
exports.formatPagoparDate = formatPagoparDate;
exports.extractPagoparNotificationItem = extractPagoparNotificationItem;
const node_crypto_1 = __importDefault(require("node:crypto"));
function sha1Hex(value) {
    return node_crypto_1.default.createHash('sha1').update(value, 'utf8').digest('hex');
}
function timingSafeEqualHex(a, b) {
    const cleanA = String(a || '').trim().toLowerCase();
    const cleanB = String(b || '').trim().toLowerCase();
    if (!cleanA || !cleanB || cleanA.length !== cleanB.length) {
        return false;
    }
    const bufA = Buffer.from(cleanA, 'utf8');
    const bufB = Buffer.from(cleanB, 'utf8');
    return node_crypto_1.default.timingSafeEqual(bufA, bufB);
}
/**
 * Pagopar SHA-1 token for `iniciar-transaccion`:
 * sha1(privateKey + id_pedido_comercio + String(monto_total))
 */
function computePagoparInitiateToken(privateKey, orderId, amountPyg) {
    return sha1Hex(`${privateKey}${orderId}${String(Math.round(amountPyg))}`);
}
/**
 * Pagopar SHA-1 token for `pedidos/1.1/traer`:
 * sha1(privateKey + "CONSULTA")
 */
function computePagoparQueryToken(privateKey) {
    return sha1Hex(`${privateKey}CONSULTA`);
}
/**
 * Pagopar SHA-1 token sent in webhook notification:
 * sha1(privateKey + hash_pedido)
 */
function computePagoparWebhookToken(privateKey, orderHash) {
    return sha1Hex(`${privateKey}${orderHash}`);
}
/**
 * Formats a Date into `YYYY-MM-DD HH:mm:ss` in America/Asuncion timezone.
 */
function formatPagoparDate(date) {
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
    const get = (type) => parts.find((p) => p.type === type)?.value ?? '00';
    return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}:${get('second')}`;
}
function extractPagoparNotificationItem(body) {
    if (!body || typeof body !== 'object')
        return null;
    const parsed = body;
    if (!Array.isArray(parsed.resultado) || parsed.resultado.length === 0) {
        return null;
    }
    const first = parsed.resultado[0];
    if (!first || typeof first !== 'object')
        return null;
    return first;
}
class PagoparProvider {
    name = 'pagopar';
    publicKey;
    privateKey;
    apiBaseUrl;
    checkoutBaseUrl;
    fetchFn;
    constructor(config) {
        this.publicKey = config.publicKey.trim();
        this.privateKey = config.privateKey.trim();
        this.apiBaseUrl = (config.apiBaseUrl ||
            process.env.PAGOPAR_API_BASE_URL ||
            'https://api.pagopar.com').replace(/\/+$/, '');
        this.checkoutBaseUrl = (config.checkoutBaseUrl ||
            process.env.PAGOPAR_CHECKOUT_BASE_URL ||
            'https://www.pagopar.com').replace(/\/+$/, '');
        this.fetchFn = config.fetchFn || fetch;
    }
    async createOrder(input) {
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
        const res = await this.fetchFn(`${this.apiBaseUrl}/api/comercios/2.0/iniciar-transaccion`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        });
        const json = (await res.json().catch(() => null));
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
    async verifyNotification(input) {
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
    async getOrderStatus(orderHash, _mode) {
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
        const json = (await res.json().catch(() => null));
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
exports.PagoparProvider = PagoparProvider;
//# sourceMappingURL=pagoparProvider.js.map