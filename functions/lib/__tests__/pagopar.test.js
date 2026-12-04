"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const pagoparProvider_js_1 = require("../providers/pagoparProvider.js");
const payments_js_1 = require("../payments.js");
(0, node_test_1.default)('Pagopar SHA-1 tokens match official concatenation order', () => {
    const priv = 'secret_key_123';
    strict_1.default.equal((0, pagoparProvider_js_1.computePagoparInitiateToken)(priv, 'res_001', 1560000), (0, pagoparProvider_js_1.computePagoparInitiateToken)(priv, 'res_001', 1560000.4));
    strict_1.default.equal((0, pagoparProvider_js_1.computePagoparQueryToken)(priv).length, 40);
    strict_1.default.equal((0, pagoparProvider_js_1.computePagoparWebhookToken)(priv, 'hash_abc').length, 40);
    strict_1.default.equal((0, pagoparProvider_js_1.timingSafeEqualHex)('abcd', 'abcd'), true);
    strict_1.default.equal((0, pagoparProvider_js_1.timingSafeEqualHex)('abcd', 'abce'), false);
    strict_1.default.equal((0, pagoparProvider_js_1.timingSafeEqualHex)('abcd', 'abc'), false);
});
(0, node_test_1.default)('PagoparProvider createOrder & getOrderStatus & verifyNotification flow', async () => {
    const pub = 'pub_test';
    const priv = 'priv_test';
    const expectedHash = 'hash_pedido_xyz_999';
    const calls = [];
    const mockFetch = (async (url, init) => {
        const parsedBody = JSON.parse(String(init?.body || '{}'));
        calls.push({ url: String(url), body: parsedBody });
        if (String(url).includes('iniciar-transaccion')) {
            return new Response(JSON.stringify({
                respuesta: true,
                resultado: [{ data: expectedHash, pedido: '887766' }],
            }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify({
            respuesta: true,
            resultado: [
                {
                    hash_pedido: expectedHash,
                    numero_pedido: '887766',
                    pagado: true,
                    cancelado: false,
                    monto: '1560000.00',
                    fecha_pago: '2026-12-04 15:00:00',
                    forma_pago: 'Tarjeta',
                },
            ],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    const provider = new pagoparProvider_js_1.PagoparProvider({
        publicKey: pub,
        privateKey: priv,
        fetchFn: mockFetch,
    });
    const order = await provider.createOrder({
        reservationId: 'res_123',
        amountPyg: 1560000,
        amountUsd: 200,
        quotas: 1,
        description: 'Cota Ykua Pira',
        expiresAt: new Date('2026-12-06T12:00:00Z'),
        buyer: {
            name: 'Maria Silva',
            email: 'maria@example.com',
            phone: '+595981000000',
            document: '1234567',
            documentType: 'CI',
            city: 'Ciudad del Este',
        },
        mode: 'sandbox',
    });
    strict_1.default.equal(order.orderHash, expectedHash);
    strict_1.default.equal(order.checkoutUrl, `https://www.pagopar.com/pagos/${expectedHash}`);
    strict_1.default.equal(calls[0].body.token, (0, pagoparProvider_js_1.computePagoparInitiateToken)(priv, 'res_123', 1560000));
    // Valid webhook signature
    const validToken = (0, pagoparProvider_js_1.computePagoparWebhookToken)(priv, expectedHash);
    const validCheck = await provider.verifyNotification({
        headers: {},
        body: {
            respuesta: true,
            resultado: [{ hash_pedido: expectedHash, pagado: true, token: validToken }],
        },
    });
    strict_1.default.equal(validCheck.valid, true);
    strict_1.default.equal(validCheck.orderHash, expectedHash);
    // Invalid webhook signature
    const invalidCheck = await provider.verifyNotification({
        headers: {},
        body: {
            respuesta: true,
            resultado: [{ hash_pedido: expectedHash, pagado: true, token: '0'.repeat(40) }],
        },
    });
    strict_1.default.equal(invalidCheck.valid, false);
    strict_1.default.equal(invalidCheck.reason, 'INVALID_SIGNATURE');
    // Re-verify order status via pedidos/1.1/traer
    const status = await provider.getOrderStatus(expectedHash, 'sandbox');
    strict_1.default.equal(status.paid, true);
    strict_1.default.equal(status.amountPyg, 1560000);
    strict_1.default.equal(calls[1].body.token, (0, pagoparProvider_js_1.computePagoparQueryToken)(priv));
});
(0, node_test_1.default)('evaluatePaymentTransition covers approved, cancelled, duplicate, expired, and divergent', () => {
    // 1. Approved payment
    strict_1.default.equal((0, payments_js_1.evaluatePaymentTransition)({
        reservationStatus: 'aguardando_pagamento',
        reservationQuotas: 5,
        expectedAmountPyg: 7800000,
        orderStatus: { orderHash: 'h1', paid: true, cancelled: false, amountPyg: 7800000 },
        tankQuotaLimit: 100,
        tankQuotasSold: 20,
    }), 'confirm_with_reserved_release');
    // 2. Cancelled / refused payment
    strict_1.default.equal((0, payments_js_1.evaluatePaymentTransition)({
        reservationStatus: 'aguardando_pagamento',
        reservationQuotas: 5,
        expectedAmountPyg: 7800000,
        orderStatus: { orderHash: 'h1', paid: false, cancelled: true, amountPyg: 7800000 },
        tankQuotaLimit: 100,
        tankQuotasSold: 20,
    }), 'cancelled_release');
    // 3. Duplicate webhook after already confirmed
    strict_1.default.equal((0, payments_js_1.evaluatePaymentTransition)({
        reservationStatus: 'confirmada',
        reservationQuotas: 5,
        expectedAmountPyg: 7800000,
        orderStatus: { orderHash: 'h1', paid: true, cancelled: false, amountPyg: 7800000 },
        tankQuotaLimit: 100,
        tankQuotasSold: 25,
    }), 'noop_already_confirmed');
    // 4a. Paid after expiration with quotas still available
    strict_1.default.equal((0, payments_js_1.evaluatePaymentTransition)({
        reservationStatus: 'expirada',
        reservationQuotas: 5,
        expectedAmountPyg: 7800000,
        orderStatus: { orderHash: 'h1', paid: true, cancelled: false, amountPyg: 7800000 },
        tankQuotaLimit: 100,
        tankQuotasSold: 90,
    }), 'confirm_without_reserved_release');
    // 4b. Paid after expiration without enough quotas -> pago_sem_cota
    strict_1.default.equal((0, payments_js_1.evaluatePaymentTransition)({
        reservationStatus: 'expirada',
        reservationQuotas: 5,
        expectedAmountPyg: 7800000,
        orderStatus: { orderHash: 'h1', paid: true, cancelled: false, amountPyg: 7800000 },
        tankQuotaLimit: 100,
        tankQuotasSold: 98,
    }), 'paid_no_quota');
    // 5. Divergent amount -> divergente
    strict_1.default.equal((0, payments_js_1.evaluatePaymentTransition)({
        reservationStatus: 'aguardando_pagamento',
        reservationQuotas: 5,
        expectedAmountPyg: 7800000,
        orderStatus: { orderHash: 'h1', paid: true, cancelled: false, amountPyg: 7500000 },
        tankQuotaLimit: 100,
        tankQuotasSold: 20,
    }), 'divergent_amount');
});
(0, node_test_1.default)('formatPagoparDate formats Paraguay timestamp cleanly', () => {
    const formatted = (0, pagoparProvider_js_1.formatPagoparDate)(new Date('2026-12-04T18:30:00Z'));
    strict_1.default.match(formatted, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
});
//# sourceMappingURL=pagopar.test.js.map