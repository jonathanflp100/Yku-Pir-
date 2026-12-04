import { doc, serverTimestamp, setDoc, Timestamp } from 'firebase/firestore';
import {
  DEFAULT_GLOBAL_SETTINGS,
  DEMO_CYCLES,
  DEMO_TANKS,
} from '@/src/data/phase2Demo';
import {
  CICLO1_PARTICIPANTS,
  DEMO_BIOMETRICS_CICLO1,
  DEMO_EXPENSES_CICLO1,
  DEMO_NOTIFICATIONS_BY_USER,
  DEMO_PAYOUT_CICLO1,
  DEMO_PAYOUT_ITEMS_CICLO1,
  DEMO_SALES_CICLO1,
  DEMO_TANK_POSTS_CICLO1,
} from '@/src/data/phase3Demo';
import { ensureDefaultExpenseCategories } from './finance';
import { db } from './config';
import { handleFirestoreError, OperationType } from './errors';

const SAMPLE_RECEIPT_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="320" viewBox="0 0 520 320">
    <rect width="520" height="320" fill="#F5FAFA"/>
    <rect x="24" y="24" width="472" height="272" rx="16" fill="#FFFFFF" stroke="#0E7C86" stroke-width="2"/>
    <text x="48" y="68" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="#08324A">COMPROVANTE DE TRANSFERÊNCIA (EXEMPLO)</text>
    <line x1="48" y1="86" x2="472" y2="86" stroke="#D7EAEA" stroke-width="1.5"/>
    <text x="48" y="124" font-family="Arial, sans-serif" font-size="14" fill="#08324A">Favorecido: Nexora Acuicultura S.A. (Ykuá Pirá)</text>
    <text x="48" y="154" font-family="Arial, sans-serif" font-size="14" fill="#08324A">Pagador: Mateo Villalba</text>
    <text x="48" y="184" font-family="Arial, sans-serif" font-size="14" fill="#08324A">Ciclo: Ciclo 2 · Tanque F (5 cotas)</text>
    <text x="48" y="220" font-family="Arial, sans-serif" font-size="20" font-weight="bold" fill="#2BB673">Valor: US$ 1.000,00</text>
    <text x="48" y="262" font-family="Arial, sans-serif" font-size="12" fill="#0E7C86">Autenticação demo: YKP-2026-88412-PY</text>
  </svg>`
)}`;

export async function seedPhase2DemoData(): Promise<void> {
  try {
    // 1. Global settings
    await setDoc(doc(db, 'settings', 'global'), {
      ...DEFAULT_GLOBAL_SETTINGS,
      ratesUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2. Tanks A - J (8 ativo, 2 preparacao) linked to Piscicultura unit
    for (const tank of DEMO_TANKS) {
      const id = tank.id!;
      const { id: _ignored, ...rest } = tank;
      await setDoc(doc(db, 'tanks', id), {
        ...rest,
        unitId: 'unit-piscicultura',
        unit: 'piscicultura',
        visibility: 'publica',
        createdAt: serverTimestamp(),
      });
    }

    // 3. Public stats synced with 8 active tanks
    await setDoc(doc(db, 'publicStats', 'farm'), {
      hectares: 15,
      activeTanks: DEMO_TANKS.filter((t) => t.status === 'ativo').length,
      kgProduced: 42800,
      visitsCompleted: 128,
      concludedCycles: 1,
      hiddenMetrics: {},
      updatedAt: serverTimestamp(),
    });

    // 4. Cycles 1 & 2 + subcollection tanks (with Phase 3 allocationRule & participantIds)
    for (const item of DEMO_CYCLES) {
      const cycleId = item.cycle.id!;
      const { id: _ignored, ...cycleData } = item.cycle;
      const participantIds =
        cycleId === 'ciclo-1' ? CICLO1_PARTICIPANTS : ['demo-investor-2'];

      await setDoc(doc(db, 'cycles', cycleId), {
        ...cycleData,
        allocationRule: 'por_cotas',
        participantIds,
        publishedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });

      for (const allocation of item.tanks) {
        await setDoc(doc(db, 'cycles', cycleId, 'tanks', allocation.tankId), allocation);
      }
    }

    // 5. 3 Approved Demo Investors
    const demoInvestors = [
      {
        uid: 'demo-investor-1',
        email: 'carlos.mendoza@exemplo.py',
        fullName: 'Carlos Mendoza',
        documentType: 'CI',
        documentNumber: '4.128.904',
        country: 'Paraguai',
        city: 'Ciudad del Este',
        whatsapp: '+595 981 234 567',
        payoutDetails: 'Banco Itaú Paraguay · Conta USD 901234-1',
        role: 'investor',
        status: 'aprovado',
      },
      {
        uid: 'demo-investor-2',
        email: 'fernanda.silva@exemplo.br',
        fullName: 'Fernanda Ribeiro Silva',
        documentType: 'CPF',
        documentNumber: '345.678.901-22',
        country: 'Brasil',
        city: 'Foz do Iguaçu',
        whatsapp: '+55 45 99912-3344',
        payoutDetails: 'Chave PIX: fernanda.silva@exemplo.br',
        role: 'investor',
        status: 'aprovado',
      },
      {
        uid: 'demo-investor-3',
        email: 'mateo.villalba@exemplo.py',
        fullName: 'Mateo Villalba',
        documentType: 'CI',
        documentNumber: '5.672.119',
        country: 'Paraguai',
        city: 'Encarnación',
        whatsapp: '+595 971 445 889',
        payoutDetails: 'Banco Continental · Cuenta 12-44901-0',
        role: 'investor',
        status: 'aprovado',
      },
    ];

    for (const inv of demoInvestors) {
      await setDoc(doc(db, 'users', inv.uid), {
        ...inv,
        preferredLang: inv.country === 'Brasil' ? 'pt' : 'es',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 6. Term acceptances for demo investors
    await setDoc(doc(db, 'termAcceptances', 'demo-investor-1_ciclo-1'), {
      userId: 'demo-investor-1',
      cycleId: 'ciclo-1',
      acceptedAt: serverTimestamp(),
      termsVersion: 'v1',
    });
    await setDoc(doc(db, 'termAcceptances', 'demo-investor-2_ciclo-2'), {
      userId: 'demo-investor-2',
      cycleId: 'ciclo-2',
      acceptedAt: serverTimestamp(),
      termsVersion: 'v1',
    });
    await setDoc(doc(db, 'termAcceptances', 'demo-investor-3_ciclo-2'), {
      userId: 'demo-investor-3',
      cycleId: 'ciclo-2',
      acceptedAt: serverTimestamp(),
      termsVersion: 'v1',
    });

    // 7. Holdings for the 3 approved investors
    const demoHoldings = [
      {
        id: 'demo-holding-1',
        userId: 'demo-investor-1',
        cycleId: 'ciclo-1',
        tankId: 'tanque-a',
        quotas: 10,
        amountUsd: 2000,
        reservationId: 'demo-res-confirmed-1',
      },
      {
        id: 'demo-holding-2',
        userId: 'demo-investor-2',
        cycleId: 'ciclo-1',
        tankId: 'tanque-b',
        quotas: 15,
        amountUsd: 3000,
        reservationId: 'demo-res-confirmed-2',
      },
      {
        id: 'demo-holding-3',
        userId: 'demo-investor-2',
        cycleId: 'ciclo-2',
        tankId: 'tanque-h',
        quotas: 12,
        amountUsd: 2400,
        reservationId: 'demo-res-confirmed-3',
      },
      {
        id: 'demo-holding-4',
        userId: 'demo-investor-3',
        cycleId: 'ciclo-1',
        tankId: 'tanque-c',
        quotas: 8,
        amountUsd: 1600,
        reservationId: 'demo-res-confirmed-4',
      },
    ];

    for (const h of demoHoldings) {
      const { id, ...data } = h;
      await setDoc(doc(db, 'holdings', id), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    // 8. Two pending reservations (one awaiting payment, one with proof uploaded)
    const futureExpiry = Timestamp.fromMillis(Date.now() + 36 * 3600 * 1000);
    await setDoc(doc(db, 'reservations', 'demo-res-pending-1'), {
      userId: 'demo-investor-3',
      cycleId: 'ciclo-2',
      tankId: 'tanque-f',
      quotas: 5,
      amountUsd: 1000,
      status: 'comprovante_enviado',
      proofUrl: SAMPLE_RECEIPT_SVG,
      proofFileName: 'comprovante_mateo_ciclo2.svg',
      expiresAt: futureExpiry,
      createdAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'reservations', 'demo-res-pending-2'), {
      userId: 'demo-investor-1',
      cycleId: 'ciclo-2',
      tankId: 'tanque-g',
      quotas: 4,
      amountUsd: 800,
      status: 'aguardando_pagamento',
      expiresAt: futureExpiry,
      createdAt: serverTimestamp(),
    });

    // =========================================
    // PHASE 3 DEMO DATA
    // =========================================
    await ensureDefaultExpenseCategories();

    for (const exp of DEMO_EXPENSES_CICLO1) {
      const { id, ...data } = exp;
      await setDoc(doc(db, 'expenses', id!), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    for (const sale of DEMO_SALES_CICLO1) {
      const { id, ...data } = sale;
      await setDoc(doc(db, 'sales', id!), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    for (const bio of DEMO_BIOMETRICS_CICLO1) {
      const { id, ...data } = bio;
      await setDoc(doc(db, 'biometrics', id!), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    for (const post of DEMO_TANK_POSTS_CICLO1) {
      const { id, ...data } = post;
      await setDoc(doc(db, 'tankPosts', id!), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    const { id: payoutId, ...payoutData } = DEMO_PAYOUT_CICLO1;
    await setDoc(doc(db, 'payouts', payoutId!), {
      ...payoutData,
      createdAt: serverTimestamp(),
    });

    for (const item of DEMO_PAYOUT_ITEMS_CICLO1) {
      const { id, ...itemData } = item;
      await setDoc(doc(db, 'payouts', payoutId!, 'items', id!), {
        ...itemData,
        paidAt: serverTimestamp(),
      });
    }

    for (const [uid, items] of Object.entries(DEMO_NOTIFICATIONS_BY_USER)) {
      for (const notif of items) {
        const { id, ...notifData } = notif;
        await setDoc(doc(db, 'notifications', uid, 'items', id!), {
          ...notifData,
          createdAt: serverTimestamp(),
        });
      }
    }

    // =========================================
    // PHASE 4 DEMO DATA (CRM COMPLETO)
    // =========================================
    const {
      DEMO_CONTACTS,
      DEMO_DEALS,
      DEMO_INTERACTIONS_BY_CONTACT,
      DEMO_MESSAGE_TEMPLATES,
      DEMO_ORDERS,
      DEMO_PIPELINES,
      DEMO_TASKS,
    } = await import('@/src/data/phase4Demo');

    for (const pipeline of DEMO_PIPELINES) {
      const { id, ...data } = pipeline;
      await setDoc(doc(db, 'pipelines', id!), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    for (const contact of DEMO_CONTACTS) {
      const { id, ...data } = contact;
      await setDoc(doc(db, 'contacts', id!), {
        ...data,
        createdAt: serverTimestamp(),
        lastInteractionAt: serverTimestamp(),
      });
    }

    for (const [contactId, interactions] of Object.entries(DEMO_INTERACTIONS_BY_CONTACT)) {
      for (const inter of interactions) {
        const { id, ...interData } = inter;
        await setDoc(doc(db, 'contacts', contactId, 'interactions', id!), {
          ...interData,
          createdAt: serverTimestamp(),
        });
      }
    }

    for (const deal of DEMO_DEALS) {
      const { id, ...data } = deal;
      await setDoc(doc(db, 'deals', id!), {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const task of DEMO_TASKS) {
      const { id, ...data } = task;
      await setDoc(doc(db, 'tasks', id!), {
        ...data,
        doneAt: task.done ? serverTimestamp() : null,
        createdAt: serverTimestamp(),
      });
    }

    for (const tpl of DEMO_MESSAGE_TEMPLATES) {
      const { id, ...data } = tpl;
      await setDoc(doc(db, 'messageTemplates', id!), {
        ...data,
        updatedAt: serverTimestamp(),
      });
    }

    for (const order of DEMO_ORDERS) {
      const { id, ...data } = order;
      await setDoc(doc(db, 'orders', id!), {
        ...data,
        destino: 'ciclo_cotistas',
        unitId: null,
        createdAt: serverTimestamp(),
      });
    }

    // =========================================
    // PHASE 5 DEMO DATA (UNIDADES, CAIXA, OPERADOR, VISITAS, AUDITORIA, VITRINE)
    // =========================================
    const {
      DEMO_AUDIT_LOGS,
      DEMO_COMPANY_LEDGER,
      DEMO_CYCLE_ADVANCES,
      DEMO_EGG_PRODUCTION,
      DEMO_HEN_HOUSES,
      DEMO_INTERNAL_BATCHES,
      DEMO_INTERNAL_BIOMETRICS,
      DEMO_INTERNAL_TANK,
      DEMO_OPERATOR_EXPENSES,
      DEMO_OPERATOR_USER,
      DEMO_PUBLIC_UPDATES,
      DEMO_RATE_HISTORY,
      DEMO_SITE_CONTENT,
      DEMO_UNITS,
      DEMO_VISIT_SLOTS,
      DEMO_VISITS,
    } = await import('@/src/data/phase5Demo');

    for (const unit of DEMO_UNITS) {
      const { id, ...data } = unit;
      await setDoc(doc(db, 'units', id), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    const { id: internalTankId, ...internalTankData } = DEMO_INTERNAL_TANK;
    await setDoc(doc(db, 'tanks', internalTankId), {
      ...internalTankData,
      createdAt: serverTimestamp(),
    });

    for (const hh of DEMO_HEN_HOUSES) {
      const { id, ...data } = hh;
      await setDoc(doc(db, 'henHouses', id), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    for (const egg of DEMO_EGG_PRODUCTION) {
      const { id, ...data } = egg;
      await setDoc(doc(db, 'eggProduction', id), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    for (const batch of DEMO_INTERNAL_BATCHES) {
      const { id, ...data } = batch;
      await setDoc(doc(db, 'internalBatches', id), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    for (const bio of DEMO_INTERNAL_BIOMETRICS) {
      const { id, ...data } = bio;
      await setDoc(doc(db, 'biometrics', id), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    for (const ledger of DEMO_COMPANY_LEDGER) {
      const { id, ...data } = ledger;
      await setDoc(doc(db, 'companyLedger', id), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    for (const adv of DEMO_CYCLE_ADVANCES) {
      const { id, ...data } = adv;
      await setDoc(doc(db, 'cycleAdvances', id), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    await setDoc(doc(db, 'users', DEMO_OPERATOR_USER.uid), {
      ...DEMO_OPERATOR_USER,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const opExp of DEMO_OPERATOR_EXPENSES) {
      const { id, ...data } = opExp;
      await setDoc(doc(db, 'operatorExpenses', id), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    for (const slot of DEMO_VISIT_SLOTS) {
      const { id, ...data } = slot;
      await setDoc(doc(db, 'visitSlots', id), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    for (const visit of DEMO_VISITS) {
      const { id, ...data } = visit;
      await setDoc(doc(db, 'visits', id), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    await setDoc(doc(db, 'siteContent', 'public'), {
      ...DEMO_SITE_CONTENT,
      updatedAt: serverTimestamp(),
    });

    for (const upd of DEMO_PUBLIC_UPDATES) {
      const { id, ...data } = upd;
      await setDoc(doc(db, 'publicUpdates', id), {
        ...data,
        createdAt: serverTimestamp(),
      });
    }

    for (const rh of DEMO_RATE_HISTORY) {
      const { id, ...data } = rh;
      await setDoc(doc(db, 'rateHistory', id), {
        ...data,
        changedAt: serverTimestamp(),
      });
    }

    for (const audit of DEMO_AUDIT_LOGS) {
      const { id, ...data } = audit;
      await setDoc(doc(db, 'auditLog', id), {
        ...data,
        at: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedPhase2');
  }
}
