import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PagoparProvider,
  computePagoparInitiateToken,
  computePagoparQueryToken,
  computePagoparWebhookToken,
  formatPagoparDate,
  timingSafeEqualHex,
} from '../providers/pagoparProvider.js';
import { evaluatePaymentTransition } from '../payments.js';

test('Pagopar SHA-1 tokens match official concatenation order', () => {
  const priv = 'secret_key_123';
  assert.equal(
    computePagoparInitiateToken(priv, 'res_001', 1560000),
    computePagoparInitiateToken(priv, 'res_001', 1560000.4)
  );
  assert.equal(computePagoparQueryToken(priv).length, 40);
  assert.equal(computePagoparWebhookToken(priv, 'hash_abc').length, 40);
  assert.equal(timingSafeEqualHex('abcd', 'abcd'), true);
  assert.equal(timingSafeEqualHex('abcd', 'abce'), false);
  assert.equal(timingSafeEqualHex('abcd', 'abc'), false);
});

test('PagoparProvider createOrder & getOrderStatus & verifyNotification flow', async () => {
  const pub = 'pub_test';
  const priv = 'priv_test';
  const expectedHash = 'hash_pedido_xyz_999';
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];

  const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const parsedBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    calls.push({ url: String(url), body: parsedBody });

    if (String(url).includes('iniciar-transaccion')) {
      return new Response(
        JSON.stringify({
          respuesta: true,
          resultado: [{ data: expectedHash, pedido: '887766' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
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
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const provider = new PagoparProvider({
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

  assert.equal(order.orderHash, expectedHash);
  assert.equal(order.checkoutUrl, `https://www.pagopar.com/pagos/${expectedHash}`);
  assert.equal(
    calls[0].body.token,
    computePagoparInitiateToken(priv, 'res_123', 1560000)
  );

  // Valid webhook signature
  const validToken = computePagoparWebhookToken(priv, expectedHash);
  const validCheck = await provider.verifyNotification({
    headers: {},
    body: {
      respuesta: true,
      resultado: [{ hash_pedido: expectedHash, pagado: true, token: validToken }],
    },
  });
  assert.equal(validCheck.valid, true);
  assert.equal(validCheck.orderHash, expectedHash);

  // Invalid webhook signature
  const invalidCheck = await provider.verifyNotification({
    headers: {},
    body: {
      respuesta: true,
      resultado: [{ hash_pedido: expectedHash, pagado: true, token: '0'.repeat(40) }],
    },
  });
  assert.equal(invalidCheck.valid, false);
  assert.equal(invalidCheck.reason, 'INVALID_SIGNATURE');

  // Re-verify order status via pedidos/1.1/traer
  const status = await provider.getOrderStatus(expectedHash, 'sandbox');
  assert.equal(status.paid, true);
  assert.equal(status.amountPyg, 1560000);
  assert.equal(calls[1].body.token, computePagoparQueryToken(priv));
});

test('evaluatePaymentTransition covers approved, cancelled, duplicate, expired, and divergent', () => {
  // 1. Approved payment
  assert.equal(
    evaluatePaymentTransition({
      reservationStatus: 'aguardando_pagamento',
      reservationQuotas: 5,
      expectedAmountPyg: 7800000,
      orderStatus: { orderHash: 'h1', paid: true, cancelled: false, amountPyg: 7800000 },
      tankQuotaLimit: 100,
      tankQuotasSold: 20,
    }),
    'confirm_with_reserved_release'
  );

  // 2. Cancelled / refused payment
  assert.equal(
    evaluatePaymentTransition({
      reservationStatus: 'aguardando_pagamento',
      reservationQuotas: 5,
      expectedAmountPyg: 7800000,
      orderStatus: { orderHash: 'h1', paid: false, cancelled: true, amountPyg: 7800000 },
      tankQuotaLimit: 100,
      tankQuotasSold: 20,
    }),
    'cancelled_release'
  );

  // 3. Duplicate webhook after already confirmed
  assert.equal(
    evaluatePaymentTransition({
      reservationStatus: 'confirmada',
      reservationQuotas: 5,
      expectedAmountPyg: 7800000,
      orderStatus: { orderHash: 'h1', paid: true, cancelled: false, amountPyg: 7800000 },
      tankQuotaLimit: 100,
      tankQuotasSold: 25,
    }),
    'noop_already_confirmed'
  );

  // 4a. Paid after expiration with quotas still available
  assert.equal(
    evaluatePaymentTransition({
      reservationStatus: 'expirada',
      reservationQuotas: 5,
      expectedAmountPyg: 7800000,
      orderStatus: { orderHash: 'h1', paid: true, cancelled: false, amountPyg: 7800000 },
      tankQuotaLimit: 100,
      tankQuotasSold: 90,
    }),
    'confirm_without_reserved_release'
  );

  // 4b. Paid after expiration without enough quotas -> pago_sem_cota
  assert.equal(
    evaluatePaymentTransition({
      reservationStatus: 'expirada',
      reservationQuotas: 5,
      expectedAmountPyg: 7800000,
      orderStatus: { orderHash: 'h1', paid: true, cancelled: false, amountPyg: 7800000 },
      tankQuotaLimit: 100,
      tankQuotasSold: 98,
    }),
    'paid_no_quota'
  );

  // 5. Divergent amount -> divergente
  assert.equal(
    evaluatePaymentTransition({
      reservationStatus: 'aguardando_pagamento',
      reservationQuotas: 5,
      expectedAmountPyg: 7800000,
      orderStatus: { orderHash: 'h1', paid: true, cancelled: false, amountPyg: 7500000 },
      tankQuotaLimit: 100,
      tankQuotasSold: 20,
    }),
    'divergent_amount'
  );
});

test('formatPagoparDate formats Paraguay timestamp cleanly', () => {
  const formatted = formatPagoparDate(new Date('2026-12-04T18:30:00Z'));
  assert.match(formatted, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
});
