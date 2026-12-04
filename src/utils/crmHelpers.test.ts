import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildWhatsappUrl,
  computeCrmReports,
  computeInvestorPortfolioForUser,
  findDuplicateContact,
  interpolateTemplateVars,
  isDealStalled,
  isTaskOverdue,
  parseContactsCsv,
} from './crmHelpers';
import type { Contact, Deal, Holding, Order, Pipeline, Sale, Tank } from '../types';

test('buildWhatsappUrl strips non-digits and encodes message', () => {
  const url = buildWhatsappUrl('+595 981 234-567', 'Olá Carlos, tudo bem?');
  assert.equal(url, 'https://wa.me/595981234567?text=Ol%C3%A1%20Carlos%2C%20tudo%20bem%3F');
  assert.equal(buildWhatsappUrl('123'), null);
});

test('interpolateTemplateVars replaces all supported placeholders', () => {
  const text = 'Olá {nome}, sua cota no {ciclo} ({tanque}) de {valor} vence em {data}.';
  const out = interpolateTemplateVars(text, {
    nome: 'Fernanda',
    ciclo: 'Ciclo 2',
    tanque: 'Tanque F',
    valor: 'US$ 1,000.00',
    data: '2026-12-10',
  });
  assert.equal(
    out,
    'Olá Fernanda, sua cota no Ciclo 2 (Tanque F) de US$ 1,000.00 vence em 2026-12-10.'
  );
});

test('findDuplicateContact detects email and whatsapp tail duplicates', () => {
  const existing: Contact[] = [
    {
      id: 'c1',
      name: 'Carlos',
      types: ['investidor'],
      phone: '',
      whatsapp: '+595 981 234 567',
      email: 'carlos@exemplo.py',
      country: 'Paraguai',
      city: 'CDE',
      document: '123',
      source: 'site',
      tags: [],
      ownerId: 'admin',
      userId: 'u1',
    },
  ];

  assert.equal(findDuplicateContact({ email: 'CARLOS@EXEMPLO.PY' }, existing)?.id, 'c1');
  assert.equal(findDuplicateContact({ whatsapp: '0981234567' }, existing)?.id, 'c1');
  assert.equal(findDuplicateContact({ email: 'outro@exemplo.py', whatsapp: '999888777' }, existing), null);
});

test('parseContactsCsv parses semicolon and comma CSV cleanly', () => {
  const csv = `nome;tipos;whatsapp;email;cidade;origem;tags\n"Ana Lima";lead|investidor;+55 45 99988-7766;ana@teste.br;Foz;instagram;vip|agro`;
  const parsed = parseContactsCsv(csv);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, 'Ana Lima');
  assert.deepEqual(parsed[0].types, ['lead', 'investidor']);
  assert.equal(parsed[0].source, 'instagram');
  assert.deepEqual(parsed[0].tags, ['vip', 'agro']);
});

test('computeInvestorPortfolioForUser summarizes holdings and paid payouts', () => {
  const holdings: Holding[] = [
    { id: 'h1', userId: 'u1', cycleId: 'c1', tankId: 't1', quotas: 10, amountUsd: 2000, reservationId: 'r1' },
    { id: 'h2', userId: 'u1', cycleId: 'c2', tankId: 't2', quotas: 5, amountUsd: 1000, reservationId: 'r2' },
  ];
  const payouts = {
    p1: [
      { id: 'u1', userId: 'u1', quotas: 10, amountUsd: 1500, capitalUsd: 1500, profitUsd: 0, portion: 'capital' as const, status: 'pago' as const },
    ],
  };
  const stats = computeInvestorPortfolioForUser('u1', holdings, payouts);
  assert.equal(stats.quotas, 15);
  assert.equal(stats.cyclesCount, 2);
  assert.equal(stats.investedUsd, 3000);
  assert.equal(stats.receivedUsd, 1500);
  assert.equal(stats.capitalReturnedPct, 50);
});

test('computeCrmReports aggregates conversion, buyers, recurrence, and loss reasons', () => {
  const contacts: Contact[] = [
    {
      id: 'c1',
      name: 'Inv 1',
      types: ['investidor'],
      phone: '',
      whatsapp: '+595981000111',
      email: 'i1@x.py',
      country: 'Paraguai',
      city: 'CDE',
      document: '1',
      source: 'site',
      tags: [],
      ownerId: 'admin',
      userId: 'u1',
    },
    {
      id: 'b1',
      name: 'Restaurante Rio',
      company: 'Restaurante Rio',
      types: ['comprador'],
      phone: '',
      whatsapp: '+595981000222',
      email: 'b1@x.py',
      country: 'Paraguai',
      city: 'Asunción',
      document: '2',
      source: 'visita',
      tags: [],
      ownerId: 'admin',
    },
  ];
  const pipelines: Pipeline[] = [
    {
      id: 'p1',
      name: 'Investidores',
      kind: 'investidores',
      stages: [
        { id: 's1', nome: 'Novo lead', cor: '#3EC1C9', ordem: 1 },
        { id: 's2', nome: 'Perdido', cor: '#E85D4A', ordem: 2, isLost: true },
      ],
    },
  ];
  const deals: Deal[] = [
    { id: 'd1', pipelineId: 'p1', stageId: 's1', contactId: 'c1', title: 'D1', valueUsd: 2000, expectedDate: '2026-12-20', ownerId: 'admin', status: 'aberto', position: 0 },
    { id: 'd2', pipelineId: 'p1', stageId: 's2', contactId: 'c1', title: 'D2', valueUsd: 1000, expectedDate: '2026-12-20', ownerId: 'admin', status: 'perdido', lostReason: 'Prazo do ciclo', position: 1 },
  ];
  const holdings: Holding[] = [
    { id: 'h1', userId: 'u1', cycleId: 'c1', tankId: 't1', quotas: 10, amountUsd: 2000, reservationId: 'r1' },
    { id: 'h2', userId: 'u1', cycleId: 'c2', tankId: 't2', quotas: 5, amountUsd: 1000, reservationId: 'r2' },
  ];
  const orders: Order[] = [
    {
      id: 'o1',
      contactId: 'b1',
      items: [{ produto: 'Tilápia fresca', especie: 'tilapia', quantidade: 500, unidade: 'kg', preco: 2.5 }],
      totalUsd: 1250,
      currency: 'USD',
      deliveryDate: '2027-01-10',
      status: 'pago',
      cycleId: 'c1',
      tankId: 't1',
      saleId: 'sale-1',
    },
  ];
  const sales: Sale[] = [
    {
      id: 'sale-1',
      date: '2027-01-10',
      cycleId: 'c1',
      tankId: 't1',
      buyerName: 'Restaurante Rio',
      buyerId: 'b1',
      product: 'peixe',
      kg: 500,
      pricePerKg: 2.5,
      currency: 'USD',
      totalUsd: 1250,
      rateUsed: 1,
      participantIds: ['u1'],
      createdBy: 'admin',
    },
  ];
  const tanks: Tank[] = [
    {
      id: 't1',
      name: 'Tanque A',
      species: 'tilapia',
      coverUrl: '',
      description: '',
      shape: 'retangular',
      areaM2: 1000,
      equipment: [],
      status: 'ativo',
      unit: 'piscicultura',
      visibility: 'publica',
    },
  ];

  const report = computeCrmReports({ contacts, pipelines, deals, holdings, orders, sales, tanks });
  assert.equal(report.recurrenceRatePct, 100);
  assert.equal(report.avgTicketUsd, 3000);
  assert.equal(report.topBuyers[0].buyerName, 'Restaurante Rio');
  assert.equal(report.topBuyers[0].ordersCount, 1);
  assert.equal(report.lossReasons[0].reason, 'Prazo do ciclo');
  assert.equal(report.salesBySpecies[0].species, 'tilapia');
});

test('isTaskOverdue and isDealStalled flag stale items', () => {
  assert.equal(isTaskOverdue({ dueDate: '2026-11-01', done: false }, '2026-12-03'), true);
  assert.equal(isTaskOverdue({ dueDate: '2026-11-01', done: true }, '2026-12-03'), false);
  const tenDaysAgo = Date.now() - 10 * 24 * 60 * 60 * 1000;
  assert.equal(isDealStalled({ status: 'aberto', updatedAt: tenDaysAgo as never }, 7), true);
  assert.equal(isDealStalled({ status: 'ganho', updatedAt: tenDaysAgo as never }, 7), false);
});
