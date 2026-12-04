import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserCheck,
  CreditCard,
  RefreshCw,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Package,
  ArrowRight,
  Sparkles,
  DollarSign,
  Activity,
  Wallet,
} from 'lucide-react';
import type {
  Contact,
  CrmTask,
  Cycle,
  Deal,
  Order,
  RecoveryCredit,
  Reservation,
  UserProfile,
} from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { listUsersForAdmin } from '@/src/services/firebase/users';
import { listCycles } from '@/src/services/firebase/cycles';
import { listAllReservationsForAdmin } from '@/src/services/firebase/quotas';
import { listOpenRecoveryCreditsForAdmin } from '@/src/services/firebase/recovery';
import { listContacts, listDeals, listOrders, listTasks, toggleTaskDone } from '@/src/services/firebase/crm';
import { syncSystemRecordsToCrm } from '@/src/services/firebase/crmSync';
import { daysSinceValue, isDealStalled, isTaskOverdue, timestampToMs } from '@/src/utils/crmHelpers';

export function AdminDashboardPage() {
  const { profile } = useAuth();
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [openRecoveryCredits, setOpenRecoveryCredits] = useState<RecoveryCredit[]>([]);

  const loadAll = async (runAutoSync = false) => {
    setLoading(true);
    try {
      if (runAutoSync && profile?.uid) {
        await syncSystemRecordsToCrm(profile.uid);
      }
      const [uList, cList, rList, ctList, dList, tList, oList, rcList] = await Promise.all([
        listUsersForAdmin(),
        listCycles(),
        listAllReservationsForAdmin(),
        listContacts(),
        listDeals(),
        listTasks(),
        listOrders(),
        listOpenRecoveryCreditsForAdmin().catch(() => []),
      ]);
      setUsers(uList);
      setCycles(cList);
      setReservations(rList);
      setContacts(ctList);
      setDeals(dList);
      setTasks(tList);
      setOrders(oList);
      setOpenRecoveryCredits(rcList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll(true);
  }, [profile?.uid]);

  const handleManualSync = async () => {
    if (!profile?.uid) return;
    setSyncing(true);
    setSyncNotice(null);
    try {
      const res = await syncSystemRecordsToCrm(profile.uid);
      setSyncNotice(
        t.phase4.dashboard.syncedMsg
          .replace('{contacts}', String(res.createdContacts))
          .replace('{deals}', String(res.createdDeals))
      );
      await loadAll(false);
    } finally {
      setSyncing(false);
    }
  };

  const handleCompleteTask = async (task: CrmTask) => {
    if (!task.id) return;
    await toggleTaskDone(task.id, !task.done);
    setTasks((prev) =>
      prev.map((item) => (item.id === task.id ? { ...item, done: !item.done } : item))
    );
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const sevenDaysAgoMs = Date.now() - 7 * 86400000;

  const approvedInvestors = users.filter(
    (u) => u.role === 'investor' && u.status === 'aprovado'
  ).length;
  const pendingApprovals = users.filter((u) => u.status === 'em_analise').length;
  const pendingReservations = reservations.filter(
    (r) => r.status === 'aguardando_pagamento' || r.status === 'comprovante_enviado'
  ).length;
  const activeCycles = cycles.filter(
    (c) => c.status === 'captando' || c.status === 'andamento' || c.status === 'despesca'
  ).length;

  const newLeadsWeek = contacts.filter((c) => {
    const ms = timestampToMs(c.createdAt);
    const isLeadOrInv = c.types.includes('lead') || c.types.includes('investidor');
    return isLeadOrInv && (ms === null || ms >= sevenDaysAgoMs);
  });

  const tasksTodayOrOverdue = tasks.filter((task) => !task.done && task.dueDate <= todayIso);
  const stalledDeals = deals.filter((d) => isDealStalled(d, 7));
  const ordersToDeliver = orders.filter(
    (o) => o.status === 'novo' || o.status === 'separando' || o.status === 'entregue'
  );

  const contactsMap = Object.fromEntries(
    contacts.filter((c) => c.id).map((c) => [c.id!, c])
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
            {t.phase4.dashboard.title}
          </h1>
          <p className="text-sm text-[#08324A]/70">{t.phase4.dashboard.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={syncing}
            onClick={handleManualSync}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A] hover:border-[#0E7C86] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-[#0E7C86]" />
            {syncing ? t.phase4.dashboard.syncingCrm : t.phase4.dashboard.syncCrmBtn}
          </button>
          <Link
            to="/admin/crm"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F28C28] text-white text-xs font-semibold hover:bg-[#d97719] whitespace-nowrap"
          >
            {t.phase4.dashboard.openCrmBtn}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {syncNotice && (
        <div className="p-3.5 rounded-xl bg-[#2BB673]/10 border border-[#2BB673]/30 text-xs font-semibold text-[#1d8553]">
          {syncNotice}
        </div>
      )}

      {/* High-level Operational KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/admin/cadastros"
          className="bg-white rounded-2xl p-5 border border-[#0E7C86]/15 hover:border-[#0E7C86] transition-colors space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#0E7C86]">
            <span>{t.phase4.dashboard.kpiActiveInvestors}</span>
            <Users className="w-4 h-4" />
          </div>
          <p className="font-display text-3xl font-bold text-[#08324A] tabular-nums">
            {loading ? '—' : approvedInvestors}
          </p>
        </Link>

        <Link
          to="/admin/cadastros"
          className="bg-white rounded-2xl p-5 border border-[#0E7C86]/15 hover:border-[#0E7C86] transition-colors space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#F28C28]">
            <span>{t.phase4.dashboard.kpiPendingApprovals}</span>
            <UserCheck className="w-4 h-4" />
          </div>
          <p className="font-display text-3xl font-bold text-[#08324A] tabular-nums">
            {loading ? '—' : pendingApprovals}
          </p>
        </Link>

        <Link
          to="/admin/reservas"
          className="bg-white rounded-2xl p-5 border border-[#0E7C86]/15 hover:border-[#0E7C86] transition-colors space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#0E7C86]">
            <span>{t.phase4.dashboard.kpiPendingReservations}</span>
            <CreditCard className="w-4 h-4" />
          </div>
          <p className="font-display text-3xl font-bold text-[#08324A] tabular-nums">
            {loading ? '—' : pendingReservations}
          </p>
        </Link>

        <Link
          to="/admin/ciclos"
          className="bg-white rounded-2xl p-5 border border-[#0E7C86]/15 hover:border-[#0E7C86] transition-colors space-y-2"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#2BB673]">
            <span>{t.phase4.dashboard.kpiActiveCycles}</span>
            <RefreshCw className="w-4 h-4" />
          </div>
          <p className="font-display text-3xl font-bold text-[#08324A] tabular-nums">
            {loading ? '—' : activeCycles}
          </p>
        </Link>
      </div>

      {openRecoveryCredits.length > 0 && (
        <div className="rounded-3xl bg-[#FFF6E6] border border-[#F28C28]/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Wallet className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
            <div className="space-y-0.5 text-sm text-[#08324A]">
              <p className="font-display font-bold">
                Saldo a recuperar em aberto ({openRecoveryCredits.length})
              </p>
              <p className="text-xs text-[#08324A]/80 tabular-nums">
                Total em aberto: US${' '}
                {openRecoveryCredits
                  .reduce((acc, rc) => acc + Math.max(0, rc.amountUsd - rc.paidUsd), 0)
                  .toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
                — quitado exclusivamente com recursos da empresa.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              to="/admin/unidades"
              className="px-4 py-2 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86]"
            >
              Pagar pelo Caixa da Empresa
            </Link>
            <Link
              to="/admin/pagamentos"
              className="px-4 py-2 rounded-xl border border-[#0E7C86]/25 bg-white text-xs font-semibold text-[#08324A] hover:border-[#0E7C86]"
            >
              {t.admin.nav.payouts}
            </Link>
          </div>
        </div>
      )}

      {/* CRM Pulse Widgets */}
      <div className="space-y-3">
        <h2 className="font-display text-lg font-bold text-[#08324A]">
          {t.phase4.dashboard.crmSectionTitle}
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Widget 1: Novos leads da semana */}
          <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#08324A] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0E7C86]" />
                {t.phase4.dashboard.newLeadsWeek}
              </h3>
              <span className="text-xs font-bold text-[#0E7C86] tabular-nums">
                {newLeadsWeek.length}
              </span>
            </div>
            {newLeadsWeek.length === 0 ? (
              <p className="text-xs text-[#08324A]/60">{t.phase4.dashboard.noPendingItems}</p>
            ) : (
              <div className="divide-y divide-[#0E7C86]/10">
                {newLeadsWeek.slice(0, 6).map((lead) => (
                  <div key={lead.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#08324A] truncate">{lead.name}</p>
                      <p className="text-xs text-[#08324A]/60 truncate">
                        {t.phase4.crm.sources[lead.source]} · {lead.whatsapp || lead.email || lead.city}
                      </p>
                    </div>
                    <Link
                      to={`/admin/crm?tab=contacts&contactId=${lead.id}`}
                      className="text-xs font-semibold text-[#0E7C86] hover:underline shrink-0"
                    >
                      {t.phase4.crm.contactsModule.openDetail}
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Widget 2: Tarefas de hoje e atrasadas */}
          <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#08324A] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#F28C28]" />
                {t.phase4.dashboard.tasksTodayAndOverdue}
              </h3>
              <span className="text-xs font-bold text-[#E85D4A] tabular-nums">
                {tasksTodayOrOverdue.length}
              </span>
            </div>
            {tasksTodayOrOverdue.length === 0 ? (
              <p className="text-xs text-[#08324A]/60">{t.phase4.dashboard.noPendingItems}</p>
            ) : (
              <div className="divide-y divide-[#0E7C86]/10">
                {tasksTodayOrOverdue.slice(0, 6).map((task) => {
                  const overdue = isTaskOverdue(task, todayIso);
                  return (
                    <div key={task.id} className="py-2.5 flex items-start justify-between gap-3">
                      <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          checked={task.done}
                          onChange={() => handleCompleteTask(task)}
                          className="mt-1 rounded border-[#0E7C86]/40 text-[#0E7C86]"
                        />
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-[#08324A] truncate">
                            {task.title}
                          </span>
                          <span className="text-xs text-[#08324A]/60 tabular-nums">
                            {task.dueDate}
                            {task.contactId && contactsMap[task.contactId]
                              ? ` · ${contactsMap[task.contactId].name}`
                              : ''}
                          </span>
                        </span>
                      </label>
                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          overdue ? 'text-[#E85D4A]' : 'text-[#F28C28]'
                        }`}
                      >
                        {overdue ? t.phase4.dashboard.overdueBadge : t.phase4.dashboard.todayBadge}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Widget 3: Cards parados há mais de 7 dias */}
          <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#08324A] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#E85D4A]" />
                {t.phase4.dashboard.stalledDeals}
              </h3>
              <span className="text-xs font-bold text-[#E85D4A] tabular-nums">
                {stalledDeals.length}
              </span>
            </div>
            {stalledDeals.length === 0 ? (
              <p className="text-xs text-[#08324A]/60">{t.phase4.dashboard.noPendingItems}</p>
            ) : (
              <div className="divide-y divide-[#0E7C86]/10">
                {stalledDeals.slice(0, 6).map((deal) => {
                  const days = daysSinceValue(deal.updatedAt ?? deal.createdAt) ?? 7;
                  return (
                    <div key={deal.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#08324A] truncate">{deal.title}</p>
                        <p className="text-xs text-[#08324A]/60 tabular-nums">
                          US$ {deal.valueUsd.toLocaleString('en-US')}
                        </p>
                      </div>
                      <Link
                        to="/admin/crm?tab=funnels"
                        className="text-xs font-semibold text-[#E85D4A] hover:underline shrink-0 tabular-nums"
                      >
                        {t.phase4.dashboard.stalledBadge.replace('{days}', String(days))}
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Widget 4: Pedidos a entregar */}
          <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#08324A] flex items-center gap-2">
                <Package className="w-4 h-4 text-[#2BB673]" />
                {t.phase4.dashboard.ordersToDeliver}
              </h3>
              <span className="text-xs font-bold text-[#0E7C86] tabular-nums">
                {ordersToDeliver.length}
              </span>
            </div>
            {ordersToDeliver.length === 0 ? (
              <p className="text-xs text-[#08324A]/60">{t.phase4.dashboard.noPendingItems}</p>
            ) : (
              <div className="divide-y divide-[#0E7C86]/10">
                {ordersToDeliver.slice(0, 6).map((order) => {
                  const buyer = contactsMap[order.contactId];
                  return (
                    <div key={order.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#08324A] truncate">
                          {buyer?.company || buyer?.name || order.contactId}
                        </p>
                        <p className="text-xs text-[#08324A]/60 tabular-nums">
                          {order.deliveryDate} · US$ {order.totalUsd.toLocaleString('en-US')}
                        </p>
                      </div>
                      <Link
                        to="/admin/crm?tab=orders"
                        className="text-xs font-semibold text-[#0E7C86] hover:underline shrink-0"
                      >
                        {t.phase4.crm.orderStatuses[order.status]}
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quick Links */}
      <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-3">
        <h2 className="font-display text-base font-bold text-[#08324A]">
          {t.phase4.dashboard.quickActionsTitle}
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/admin/crm"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86]"
          >
            <Users className="w-3.5 h-3.5" />
            {t.admin.nav.crm}
          </Link>
          <Link
            to="/admin/financeiro"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A] hover:border-[#0E7C86]"
          >
            <DollarSign className="w-3.5 h-3.5 text-[#0E7C86]" />
            {t.admin.nav.finance}
          </Link>
          <Link
            to="/admin/producao"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A] hover:border-[#0E7C86]"
          >
            <Activity className="w-3.5 h-3.5 text-[#0E7C86]" />
            {t.phase3.adminProduction.navLabel}
          </Link>
          <Link
            to="/admin/pagamentos"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A] hover:border-[#0E7C86]"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-[#2BB673]" />
            {t.admin.nav.payouts}
          </Link>
        </div>
      </div>
    </div>
  );
}
