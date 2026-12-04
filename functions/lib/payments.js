"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.expireReservations = exports.pagoparWebhook = exports.createReservationAndOrder = exports.publicSiteUrl = exports.pagoparPrivateKey = exports.pagoparPublicKey = void 0;
exports.evaluatePaymentTransition = evaluatePaymentTransition;
const firestore_1 = require("firebase-admin/firestore");
const params_1 = require("firebase-functions/params");
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebaseAdmin_js_1 = require("./firebaseAdmin.js");
const pagoparProvider_js_1 = require("./providers/pagoparProvider.js");
exports.pagoparPublicKey = (0, params_1.defineSecret)('PAGOPAR_PUBLIC_KEY');
exports.pagoparPrivateKey = (0, params_1.defineSecret)('PAGOPAR_PRIVATE_KEY');
exports.publicSiteUrl = (0, params_1.defineString)('PUBLIC_SITE_URL', { default: '' });
const REGION = 'southamerica-east1';
const MAX_QUOTAS_PER_TANK = 100;
const SYSTEM_ACTOR_ID = 'system_pagopar';
const SYSTEM_ACTOR_NAME = 'Pagopar Webhook';
const SCHEDULER_ACTOR_ID = 'system_scheduler';
const SCHEDULER_ACTOR_NAME = 'Expiracao Automatica';
function isValidDocId(val) {
    return typeof val === 'string' && val.length >= 1 && val.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(val);
}
function evaluatePaymentTransition(params) {
    const { reservationStatus, reservationQuotas, expectedAmountPyg, orderStatus, tankQuotaLimit, tankQuotasSold, } = params;
    if (reservationStatus === 'confirmada') {
        return 'noop_already_confirmed';
    }
    if (!orderStatus.paid) {
        if (orderStatus.cancelled && reservationStatus === 'aguardando_pagamento') {
            return 'cancelled_release';
        }
        return 'not_paid_pending';
    }
    if (Math.round(orderStatus.amountPyg) !== Math.round(expectedAmountPyg)) {
        return 'divergent_amount';
    }
    const effectiveLimit = Math.min(MAX_QUOTAS_PER_TANK, tankQuotaLimit);
    if (tankQuotasSold + reservationQuotas > effectiveLimit) {
        return 'paid_no_quota';
    }
    if (reservationStatus === 'aguardando_pagamento' || reservationStatus === 'comprovante_enviado') {
        return 'confirm_with_reserved_release';
    }
    // Expired or previously released reservation, but quota is still available:
    return 'confirm_without_reserved_release';
}
async function notifyAllAdmins(payload) {
    try {
        const adminsSnap = await firebaseAdmin_js_1.adminDb.collection('users').where('role', '==', 'admin').get();
        for (const adminDoc of adminsSnap.docs) {
            await firebaseAdmin_js_1.adminDb
                .collection('notifications')
                .doc(adminDoc.id)
                .collection('items')
                .add({
                type: payload.type,
                title: payload.title.slice(0, 160),
                body: payload.body.slice(0, 500),
                ...(payload.link ? { link: payload.link.slice(0, 300) } : {}),
                ...(payload.cycleId ? { cycleId: payload.cycleId } : {}),
                ...(payload.tankId ? { tankId: payload.tankId } : {}),
                read: false,
                createdAt: firestore_1.FieldValue.serverTimestamp(),
            });
        }
    }
    catch {
        // Best-effort notification
    }
}
async function writeSystemAuditLog(params) {
    try {
        await firebaseAdmin_js_1.adminDb.collection('auditLog').add({
            at: firestore_1.FieldValue.serverTimestamp(),
            userId: params.userId || SYSTEM_ACTOR_ID,
            userName: params.userName || SYSTEM_ACTOR_NAME,
            action: params.action,
            entity: params.entity,
            entityId: params.entityId,
            cycleId: params.cycleId ?? null,
            visibleToParticipantIds: [],
            before: params.before,
            after: params.after,
            ...(params.justification ? { justification: params.justification.slice(0, 1000) } : {}),
        });
    }
    catch {
        // Non-blocking audit write
    }
}
async function syncConfirmedPurchaseSideEffects(params) {
    const { userId, cycleId, tankId, quotas, amountUsd } = params;
    // 1. Add participantId to cycle & Phase 3 documents
    try {
        await firebaseAdmin_js_1.adminDb
            .collection('cycles')
            .doc(cycleId)
            .update({ participantIds: firestore_1.FieldValue.arrayUnion(userId) });
        const phase3Cols = ['expenses', 'sales', 'biometrics', 'tankPosts', 'payouts'];
        for (const colName of phase3Cols) {
            const snap = await firebaseAdmin_js_1.adminDb.collection(colName).where('cycleId', '==', cycleId).get();
            for (const docSnap of snap.docs) {
                await docSnap.ref.update({ participantIds: firestore_1.FieldValue.arrayUnion(userId) });
            }
        }
    }
    catch {
        // Best-effort sync
    }
    // 2. Notify investor
    try {
        await firebaseAdmin_js_1.adminDb
            .collection('notifications')
            .doc(userId)
            .collection('items')
            .add({
            type: 'reserva_confirmada',
            title: 'Cotas confirmadas!',
            body: `${quotas} cotas (US$ ${amountUsd.toFixed(2)}) confirmadas automaticamente via Pagopar.`,
            link: '/investidor/meus-investimentos',
            cycleId,
            tankId,
            read: false,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
    }
    catch {
        // Best-effort notification
    }
    // 3. CRM sync: mark contact & move investor pipeline deal to Ganho (inv-ativo / inv-recorrente)
    try {
        const contactsSnap = await firebaseAdmin_js_1.adminDb
            .collection('contacts')
            .where('userId', '==', userId)
            .limit(1)
            .get();
        const holdingsSnap = await firebaseAdmin_js_1.adminDb.collection('holdings').where('userId', '==', userId).get();
        const isRecurrent = holdingsSnap.size >= 2;
        const totalInvested = holdingsSnap.docs.reduce((acc, d) => acc + Number(d.data()?.amountUsd || 0), 0);
        let contactId = contactsSnap.docs[0]?.id;
        let contactName = String(contactsSnap.docs[0]?.data()?.name || 'Investidor');
        if (!contactId) {
            const userDoc = await firebaseAdmin_js_1.adminDb.collection('users').doc(userId).get();
            if (userDoc.exists) {
                const u = userDoc.data();
                contactName = String(u.fullName || 'Investidor');
                const created = await firebaseAdmin_js_1.adminDb.collection('contacts').add({
                    name: contactName,
                    types: ['investidor'],
                    phone: String(u.whatsapp || ''),
                    whatsapp: String(u.whatsapp || ''),
                    email: String(u.email || ''),
                    country: String(u.country || 'Paraguay'),
                    city: String(u.city || ''),
                    document: `${u.documentType || 'CI'} ${u.documentNumber || ''}`.trim(),
                    source: 'site',
                    tags: isRecurrent ? ['recorrente'] : [],
                    ownerId: SYSTEM_ACTOR_ID,
                    userId,
                    notes: 'Contato criado automaticamente na confirmação Pagopar.',
                    createdAt: firestore_1.FieldValue.serverTimestamp(),
                    lastInteractionAt: firestore_1.FieldValue.serverTimestamp(),
                });
                contactId = created.id;
            }
        }
        else if (isRecurrent) {
            await firebaseAdmin_js_1.adminDb
                .collection('contacts')
                .doc(contactId)
                .update({
                tags: firestore_1.FieldValue.arrayUnion('recorrente'),
                types: firestore_1.FieldValue.arrayUnion('investidor'),
                lastInteractionAt: firestore_1.FieldValue.serverTimestamp(),
            });
        }
        if (contactId) {
            const targetStageId = isRecurrent ? 'inv-recorrente' : 'inv-ativo';
            const dealsSnap = await firebaseAdmin_js_1.adminDb
                .collection('deals')
                .where('contactId', '==', contactId)
                .where('pipelineId', '==', 'pipeline-investidores')
                .limit(1)
                .get();
            if (dealsSnap.empty) {
                await firebaseAdmin_js_1.adminDb.collection('deals').add({
                    pipelineId: 'pipeline-investidores',
                    stageId: targetStageId,
                    contactId,
                    title: `Investidor · ${contactName}`,
                    valueUsd: totalInvested || amountUsd,
                    expectedDate: new Date().toISOString().slice(0, 10),
                    ownerId: SYSTEM_ACTOR_ID,
                    status: 'ganho',
                    position: Date.now(),
                    createdAt: firestore_1.FieldValue.serverTimestamp(),
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
            }
            else {
                await dealsSnap.docs[0].ref.update({
                    stageId: targetStageId,
                    status: 'ganho',
                    valueUsd: totalInvested || amountUsd,
                    updatedAt: firestore_1.FieldValue.serverTimestamp(),
                });
            }
            await firebaseAdmin_js_1.adminDb
                .collection('contacts')
                .doc(contactId)
                .collection('interactions')
                .add({
                type: 'nota',
                date: new Date().toISOString().slice(0, 10),
                summary: `Pagamento confirmado automaticamente via Pagopar (${quotas} cotas · US$ ${amountUsd.toFixed(2)} no ciclo ${cycleId}).`,
                createdBy: SYSTEM_ACTOR_ID,
                attachments: [],
                createdAt: firestore_1.FieldValue.serverTimestamp(),
            });
        }
    }
    catch {
        // Non-blocking CRM sync
    }
}
exports.createReservationAndOrder = (0, https_1.onCall)({
    region: REGION,
    secrets: [exports.pagoparPublicKey, exports.pagoparPrivateKey],
}, async (request) => {
    const uid = request.auth?.uid;
    if (!uid) {
        throw new https_1.HttpsError('unauthenticated', 'Autenticação obrigatória.');
    }
    const body = (request.data || {});
    if (!isValidDocId(body.cycleId) || !isValidDocId(body.tankId)) {
        throw new https_1.HttpsError('invalid-argument', 'Ciclo ou tanque inválido.');
    }
    const cycleId = body.cycleId;
    const tankId = body.tankId;
    const qty = Math.round(Number(body.quotas));
    if (!Number.isFinite(qty) || qty < 1 || qty > MAX_QUOTAS_PER_TANK) {
        throw new https_1.HttpsError('invalid-argument', 'Quantidade de cotas inválida (1 a 100).');
    }
    const acceptTermsNow = body.acceptTermsNow === true;
    const termsVersion = typeof body.termsVersion === 'string' && body.termsVersion.trim()
        ? body.termsVersion.trim().slice(0, 64)
        : 'v1';
    const reservationRef = firebaseAdmin_js_1.adminDb.collection('reservations').doc();
    const reservationId = reservationRef.id;
    let amountUsd = 0;
    let amountPyg = 0;
    let rateUsed = 7800;
    let expiresAtDate = new Date(Date.now() + 48 * 3600 * 1000);
    let pagoparMode = 'sandbox';
    let buyerProfile = {
        name: 'Investidor',
        email: '',
        phone: '',
        document: '',
        documentType: 'CI',
        city: '',
    };
    let cycleName = cycleId;
    let tankName = tankId;
    let settingsPublicUrl = '';
    await firebaseAdmin_js_1.adminDb.runTransaction(async (tx) => {
        const userRef = firebaseAdmin_js_1.adminDb.collection('users').doc(uid);
        const settingsRef = firebaseAdmin_js_1.adminDb.collection('settings').doc('global');
        const cycleRef = firebaseAdmin_js_1.adminDb.collection('cycles').doc(cycleId);
        const cycleTankRef = cycleRef.collection('tanks').doc(tankId);
        const tankRef = firebaseAdmin_js_1.adminDb.collection('tanks').doc(tankId);
        const termRef = firebaseAdmin_js_1.adminDb.collection('termAcceptances').doc(`${uid}_${cycleId}`);
        const myHoldingsQuery = firebaseAdmin_js_1.adminDb
            .collection('holdings')
            .where('userId', '==', uid)
            .where('cycleId', '==', cycleId);
        const myReservationsQuery = firebaseAdmin_js_1.adminDb
            .collection('reservations')
            .where('userId', '==', uid)
            .where('cycleId', '==', cycleId);
        const [userSnap, settingsSnap, cycleSnap, cycleTankSnap, tankSnap, termSnap, myHoldingsSnap, myReservationsSnap,] = await Promise.all([
            tx.get(userRef),
            tx.get(settingsRef),
            tx.get(cycleRef),
            tx.get(cycleTankRef),
            tx.get(tankRef),
            tx.get(termRef),
            tx.get(myHoldingsQuery),
            tx.get(myReservationsQuery),
        ]);
        if (!userSnap.exists) {
            throw new https_1.HttpsError('failed-precondition', 'USER_NOT_APPROVED');
        }
        const u = userSnap.data();
        if (u.active === false || u.status !== 'aprovado') {
            throw new https_1.HttpsError('permission-denied', 'USER_NOT_APPROVED');
        }
        buyerProfile = {
            name: String(u.fullName || 'Investidor'),
            email: String(u.email || request.auth?.token?.email || ''),
            phone: String(u.whatsapp || ''),
            document: String(u.documentNumber || ''),
            documentType: String(u.documentType || 'CI'),
            city: String(u.city || ''),
        };
        const settings = settingsSnap.exists ? settingsSnap.data() : {};
        if (settings.programClosed === true) {
            throw new https_1.HttpsError('failed-precondition', 'PROGRAM_CLOSED');
        }
        rateUsed = Math.max(1, Number(settings.usdToPyg) || 7800);
        const reservationHours = Math.max(1, Math.min(720, Math.floor(Number(settings.reservationHours) || 48)));
        pagoparMode = settings.pagoparMode === 'producao' ? 'producao' : 'sandbox';
        if (typeof settings.publicSiteUrl === 'string' && settings.publicSiteUrl.startsWith('https://')) {
            settingsPublicUrl = settings.publicSiteUrl.replace(/\/+$/, '');
        }
        if (!cycleSnap.exists) {
            throw new https_1.HttpsError('not-found', 'CYCLE_NOT_CAPTANDO');
        }
        const cycle = cycleSnap.data();
        if (cycle.status !== 'captando') {
            throw new https_1.HttpsError('failed-precondition', 'CYCLE_NOT_CAPTANDO');
        }
        cycleName = String(cycle.name || cycleId);
        if (!tankSnap.exists || tankSnap.data()?.visibility !== 'publica') {
            throw new https_1.HttpsError('failed-precondition', 'TANK_NOT_IN_CYCLE');
        }
        tankName = String(tankSnap.data()?.name || tankId);
        if (!cycleTankSnap.exists) {
            throw new https_1.HttpsError('not-found', 'TANK_NOT_IN_CYCLE');
        }
        const ct = cycleTankSnap.data();
        const quotaLimit = Math.min(MAX_QUOTAS_PER_TANK, Number(ct.quotaLimit || 0));
        const quotasSold = Number(ct.quotasSold || 0);
        const quotasReserved = Number(ct.quotasReserved || 0);
        if (quotasSold + quotasReserved + qty > quotaLimit) {
            throw new https_1.HttpsError('failed-precondition', 'INSUFFICIENT_QUOTAS');
        }
        const nowMs = Date.now();
        const heldInCycle = myHoldingsSnap.docs.reduce((acc, d) => acc + Number(d.data()?.quotas || 0), 0);
        const activeReservedInCycle = myReservationsSnap.docs
            .filter((d) => {
            const r = d.data();
            if (r.status === 'comprovante_enviado')
                return true;
            if (r.status === 'aguardando_pagamento') {
                const exp = r.expiresAt?.toMillis?.() ?? 0;
                return exp === 0 || exp > nowMs;
            }
            return false;
        })
            .reduce((acc, d) => acc + Number(d.data()?.quotas || 0), 0);
        const maxPerInvestor = Number(cycle.maxQuotasPerInvestor || MAX_QUOTAS_PER_TANK);
        if (heldInCycle + activeReservedInCycle + qty > maxPerInvestor) {
            throw new https_1.HttpsError('failed-precondition', 'MAX_QUOTAS_EXCEEDED');
        }
        if (!termSnap.exists) {
            if (!acceptTermsNow) {
                throw new https_1.HttpsError('failed-precondition', 'TERMS_NOT_ACCEPTED');
            }
            tx.set(termRef, {
                userId: uid,
                cycleId,
                acceptedAt: firestore_1.FieldValue.serverTimestamp(),
                termsVersion,
            });
        }
        const quotaPriceUsd = Math.max(1, Math.round(Number(cycle.quotaPriceUsd || 200)));
        amountUsd = qty * quotaPriceUsd;
        amountPyg = Math.round(amountUsd * rateUsed);
        expiresAtDate = new Date(nowMs + reservationHours * 3600 * 1000);
        tx.update(cycleTankRef, {
            quotasReserved: quotasReserved + qty,
            lastReservationId: reservationId,
        });
        tx.set(reservationRef, {
            userId: uid,
            cycleId,
            tankId,
            quotas: qty,
            amountUsd,
            amountPyg,
            rateUsed,
            provider: 'pagopar',
            providerMode: pagoparMode,
            status: 'aguardando_pagamento',
            expiresAt: firestore_1.Timestamp.fromDate(expiresAtDate),
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
    });
    // Outside transaction: create order on Pagopar; roll back reservation cleanly on error.
    try {
        const provider = new pagoparProvider_js_1.PagoparProvider({
            publicKey: exports.pagoparPublicKey.value(),
            privateKey: exports.pagoparPrivateKey.value(),
        });
        const safeOrigin = typeof body.originUrl === 'string' && body.originUrl.startsWith('https://')
            ? body.originUrl.replace(/\/+$/, '')
            : '';
        const envSiteUrl = exports.publicSiteUrl.value().startsWith('https://')
            ? exports.publicSiteUrl.value().replace(/\/+$/, '')
            : '';
        const resolvedSiteUrl = safeOrigin || settingsPublicUrl || envSiteUrl;
        const returnUrl = resolvedSiteUrl
            ? `${resolvedSiteUrl}/investidor/pagamento/${reservationId}`
            : undefined;
        const order = await provider.createOrder({
            reservationId,
            amountPyg,
            amountUsd,
            quotas: qty,
            description: `Ykuá Pirá · ${cycleName} · ${tankName} (${qty} cotas)`,
            expiresAt: expiresAtDate,
            buyer: buyerProfile,
            mode: pagoparMode,
            returnUrl,
        });
        await reservationRef.update({
            providerOrderHash: order.orderHash,
            checkoutUrl: order.checkoutUrl,
            ...(order.orderNumber ? { providerPaymentId: order.orderNumber } : {}),
        });
        return {
            reservationId,
            checkoutUrl: order.checkoutUrl,
            providerOrderHash: order.orderHash,
            amountUsd,
            amountPyg,
            rateUsed,
            mode: pagoparMode,
        };
    }
    catch (err) {
        // Compensating rollback: release reserved quotas & delete orphan reservation
        try {
            await firebaseAdmin_js_1.adminDb.runTransaction(async (tx) => {
                const resSnap = await tx.get(reservationRef);
                if (!resSnap.exists)
                    return;
                const resData = resSnap.data();
                if (resData.status !== 'aguardando_pagamento')
                    return;
                const ctRef = firebaseAdmin_js_1.adminDb.collection('cycles').doc(cycleId).collection('tanks').doc(tankId);
                const ctSnap = await tx.get(ctRef);
                if (ctSnap.exists) {
                    const ctData = ctSnap.data();
                    tx.update(ctRef, {
                        quotasReserved: Math.max(0, Number(ctData.quotasReserved || 0) - qty),
                    });
                }
                tx.delete(reservationRef);
            });
        }
        catch {
            // Leave cleanup to scheduler if rollback failed
        }
        const detail = err instanceof Error ? err.message : 'PAGOPAR_ERROR';
        throw new https_1.HttpsError('internal', detail);
    }
});
exports.pagoparWebhook = (0, https_1.onRequest)({
    region: REGION,
    secrets: [exports.pagoparPublicKey, exports.pagoparPrivateKey],
}, async (req, res) => {
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method Not Allowed' });
        return;
    }
    const provider = new pagoparProvider_js_1.PagoparProvider({
        publicKey: exports.pagoparPublicKey.value(),
        privateKey: exports.pagoparPrivateKey.value(),
    });
    const verified = await provider.verifyNotification({
        headers: req.headers,
        body: req.body,
        rawBody: req.rawBody,
    });
    if (!verified.valid || !verified.orderHash) {
        try {
            await firebaseAdmin_js_1.adminDb.collection('paymentEvents').add({
                provider: 'pagopar',
                orderHash: verified.orderHash || 'unknown',
                signatureValid: false,
                processed: false,
                reason: verified.reason || 'INVALID_SIGNATURE',
                payload: req.body && typeof req.body === 'object' ? req.body : { raw: String(req.body || '') },
                createdAt: firestore_1.FieldValue.serverTimestamp(),
            });
        }
        catch {
            // Non-blocking error log
        }
        res.status(401).json({ respuesta: false, error: verified.reason || 'Unauthorized' });
        return;
    }
    const hashPedido = verified.orderHash;
    // Look up reservation by providerOrderHash first to determine mode
    const resQuery = await firebaseAdmin_js_1.adminDb
        .collection('reservations')
        .where('providerOrderHash', '==', hashPedido)
        .limit(1)
        .get();
    const reservationDoc = resQuery.docs[0] ?? null;
    const mode = reservationDoc?.data()?.providerMode === 'producao' ? 'producao' : 'sandbox';
    // Always re-verify status directly against Pagopar API before updating state
    let orderStatus;
    try {
        orderStatus = await provider.getOrderStatus(hashPedido, mode);
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : 'PAGOPAR_QUERY_FAILED';
        res.status(502).json({ respuesta: false, error: msg });
        return;
    }
    const statusTag = orderStatus.paid
        ? 'paid'
        : orderStatus.cancelled
            ? 'cancelled'
            : 'pending';
    const providerEventId = `${hashPedido}_${statusTag}_${Math.round(orderStatus.amountPyg)}`
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 128);
    const eventRef = firebaseAdmin_js_1.adminDb.collection('paymentEvents').doc(providerEventId);
    const existingEventSnap = await eventRef.get();
    if (existingEventSnap.exists && existingEventSnap.data()?.processed === true) {
        const bodyResult = req.body?.resultado;
        res.status(200).json(Array.isArray(bodyResult) ? bodyResult : [{ hash_pedido: hashPedido }]);
        return;
    }
    if (!reservationDoc) {
        await eventRef.set({
            provider: 'pagopar',
            orderHash: hashPedido,
            reservationId: null,
            signatureValid: true,
            processed: true,
            outcome: 'reservation_not_found',
            paid: orderStatus.paid,
            amountPyg: orderStatus.amountPyg,
            payload: verified.payloadSummary || {},
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
        const bodyResult = req.body?.resultado;
        res.status(200).json(Array.isArray(bodyResult) ? bodyResult : [{ hash_pedido: hashPedido }]);
        return;
    }
    const reservationId = reservationDoc.id;
    let outcome = 'not_paid_pending';
    let confirmedPayload = null;
    let notifyAdminsPayload = null;
    await firebaseAdmin_js_1.adminDb.runTransaction(async (tx) => {
        const freshEvent = await tx.get(eventRef);
        if (freshEvent.exists && freshEvent.data()?.processed === true) {
            outcome = 'noop_already_confirmed';
            return;
        }
        const freshResSnap = await tx.get(reservationDoc.ref);
        if (!freshResSnap.exists)
            return;
        const r = freshResSnap.data();
        const cycleId = String(r.cycleId);
        const tankId = String(r.tankId);
        const userId = String(r.userId);
        const quotas = Number(r.quotas || 0);
        const amountUsd = Number(r.amountUsd || 0);
        const expectedAmountPyg = Number(r.amountPyg || 0);
        const previousStatus = String(r.status || '');
        const ctRef = firebaseAdmin_js_1.adminDb.collection('cycles').doc(cycleId).collection('tanks').doc(tankId);
        const ctSnap = await tx.get(ctRef);
        const ct = ctSnap.exists ? ctSnap.data() : { quotaLimit: 0, quotasSold: 0, quotasReserved: 0 };
        outcome = evaluatePaymentTransition({
            reservationStatus: previousStatus,
            reservationQuotas: quotas,
            expectedAmountPyg,
            orderStatus,
            tankQuotaLimit: Number(ct.quotaLimit || 0),
            tankQuotasSold: Number(ct.quotasSold || 0),
        });
        if (outcome === 'noop_already_confirmed') {
            tx.set(eventRef, {
                provider: 'pagopar',
                orderHash: hashPedido,
                reservationId,
                signatureValid: true,
                processed: true,
                outcome,
                paid: orderStatus.paid,
                amountPyg: orderStatus.amountPyg,
                createdAt: firestore_1.FieldValue.serverTimestamp(),
            });
            return;
        }
        if (outcome === 'cancelled_release') {
            if (ctSnap.exists) {
                tx.update(ctRef, {
                    quotasReserved: Math.max(0, Number(ct.quotasReserved || 0) - quotas),
                });
            }
            tx.update(reservationDoc.ref, {
                status: 'recusada',
                rejectReason: 'Pagamento não aprovado / cancelado na Pagopar',
                ...(orderStatus.orderNumber ? { providerPaymentId: orderStatus.orderNumber } : {}),
            });
        }
        else if (outcome === 'divergent_amount') {
            tx.update(reservationDoc.ref, {
                status: 'divergente',
                ...(orderStatus.orderNumber ? { providerPaymentId: orderStatus.orderNumber } : {}),
                paidAt: firestore_1.FieldValue.serverTimestamp(),
                rejectReason: `Valor pago na Pagopar (Gs ${orderStatus.amountPyg}) difere da reserva (Gs ${expectedAmountPyg}).`,
            });
            notifyAdminsPayload = {
                title: 'Pagamento divergente na Pagopar',
                body: `Reserva ${reservationId}: esperado Gs ${expectedAmountPyg}, recebido Gs ${orderStatus.amountPyg}. Verificar estorno/ajuste.`,
                cycleId,
                tankId,
            };
        }
        else if (outcome === 'paid_no_quota') {
            tx.update(reservationDoc.ref, {
                status: 'pago_sem_cota',
                ...(orderStatus.orderNumber ? { providerPaymentId: orderStatus.orderNumber } : {}),
                paidAt: firestore_1.FieldValue.serverTimestamp(),
                rejectReason: 'Pagamento recebido após expiração sem cotas disponíveis — necessário estorno.',
            });
            notifyAdminsPayload = {
                title: 'Pago após expiração sem cotas disponíveis',
                body: `Reserva ${reservationId} (${quotas} cotas · Gs ${orderStatus.amountPyg}) foi paga após expirar e o tanque já atingiu o limite. Realizar estorno.`,
                cycleId,
                tankId,
            };
        }
        else if (outcome === 'confirm_with_reserved_release' ||
            outcome === 'confirm_without_reserved_release') {
            if (ctSnap.exists) {
                const nextReserved = outcome === 'confirm_with_reserved_release'
                    ? Math.max(0, Number(ct.quotasReserved || 0) - quotas)
                    : Number(ct.quotasReserved || 0);
                tx.update(ctRef, {
                    quotasReserved: nextReserved,
                    quotasSold: Number(ct.quotasSold || 0) + quotas,
                });
            }
            tx.update(reservationDoc.ref, {
                status: 'confirmada',
                confirmedAt: firestore_1.FieldValue.serverTimestamp(),
                paidAt: firestore_1.FieldValue.serverTimestamp(),
                ...(orderStatus.orderNumber ? { providerPaymentId: orderStatus.orderNumber } : {}),
            });
            const holdingRef = firebaseAdmin_js_1.adminDb.collection('holdings').doc();
            tx.set(holdingRef, {
                userId,
                cycleId,
                tankId,
                quotas,
                amountUsd,
                reservationId,
                createdAt: firestore_1.FieldValue.serverTimestamp(),
            });
            confirmedPayload = { userId, cycleId, tankId, quotas, amountUsd, previousStatus };
        }
        tx.set(eventRef, {
            provider: 'pagopar',
            orderHash: hashPedido,
            reservationId,
            signatureValid: true,
            processed: true,
            outcome,
            paid: orderStatus.paid,
            amountPyg: orderStatus.amountPyg,
            paymentMethod: orderStatus.paymentMethod || null,
            payload: verified.payloadSummary || {},
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
    });
    if (confirmedPayload) {
        const cp = confirmedPayload;
        await syncConfirmedPurchaseSideEffects(cp);
        await writeSystemAuditLog({
            action: 'update',
            entity: 'reservation',
            entityId: reservationId,
            cycleId: cp.cycleId,
            before: { status: cp.previousStatus },
            after: {
                status: 'confirmada',
                provider: 'pagopar',
                providerOrderHash: hashPedido,
                providerPaymentId: orderStatus.orderNumber || null,
                quotas: cp.quotas,
                amountUsd: cp.amountUsd,
                amountPyg: orderStatus.amountPyg,
            },
            justification: 'Confirmação automática via webhook Pagopar',
        });
    }
    else if (notifyAdminsPayload) {
        const na = notifyAdminsPayload;
        await notifyAllAdmins({
            type: 'comunicado',
            title: na.title,
            body: na.body,
            link: '/admin/reservas',
            cycleId: na.cycleId,
            tankId: na.tankId,
        });
        await writeSystemAuditLog({
            action: 'update',
            entity: 'reservation',
            entityId: reservationId,
            cycleId: na.cycleId,
            before: { status: reservationDoc.data()?.status || 'desconhecido' },
            after: { status: outcome, amountPyg: orderStatus.amountPyg },
            justification: na.title,
        });
    }
    const bodyResult = req.body?.resultado;
    res.status(200).json(Array.isArray(bodyResult) ? bodyResult : [{ hash_pedido: hashPedido }]);
});
exports.expireReservations = (0, scheduler_1.onSchedule)({
    schedule: 'every 15 minutes',
    region: REGION,
}, async () => {
    const nowTs = firestore_1.Timestamp.now();
    const snap = await firebaseAdmin_js_1.adminDb
        .collection('reservations')
        .where('status', '==', 'aguardando_pagamento')
        .where('expiresAt', '<=', nowTs)
        .get();
    for (const resDoc of snap.docs) {
        const data = resDoc.data();
        const cycleId = String(data.cycleId);
        const tankId = String(data.tankId);
        const quotas = Number(data.quotas || 0);
        let expired = false;
        await firebaseAdmin_js_1.adminDb.runTransaction(async (tx) => {
            const freshRes = await tx.get(resDoc.ref);
            if (!freshRes.exists)
                return;
            const freshData = freshRes.data();
            if (freshData.status !== 'aguardando_pagamento')
                return;
            const expMs = freshData.expiresAt?.toMillis?.() ?? 0;
            if (expMs > Date.now())
                return;
            const ctRef = firebaseAdmin_js_1.adminDb.collection('cycles').doc(cycleId).collection('tanks').doc(tankId);
            const ctSnap = await tx.get(ctRef);
            if (ctSnap.exists) {
                const ct = ctSnap.data();
                tx.update(ctRef, {
                    quotasReserved: Math.max(0, Number(ct.quotasReserved || 0) - quotas),
                });
            }
            tx.update(resDoc.ref, { status: 'expirada' });
            expired = true;
        });
        if (expired) {
            await writeSystemAuditLog({
                userId: SCHEDULER_ACTOR_ID,
                userName: SCHEDULER_ACTOR_NAME,
                action: 'update',
                entity: 'reservation',
                entityId: resDoc.id,
                cycleId,
                before: { status: 'aguardando_pagamento' },
                after: { status: 'expirada', quotasReleased: quotas },
                justification: 'Expiração automática após prazo limite da reserva',
            });
        }
    }
});
//# sourceMappingURL=payments.js.map