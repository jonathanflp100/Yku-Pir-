import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Users,
  Kanban,
  CalendarCheck,
  MessageSquare,
  ShoppingBag,
  BarChart3,
  RefreshCw,
} from 'lucide-react';
import type {
  Announcement,
  Contact,
  CrmTask,
  Cycle,
  Deal,
  Holding,
  MessageTemplate,
  Order,
  PayoutItem,
  Pipeline,
  Reservation,
  Sale,
  Tank,
  UserProfile,
  VisitRequest,
} from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import {
  listAnnouncements,
  listContacts,
  listDeals,
  listMessageTemplates,
  listOrders,
  listPipelines,
  listTasks,
  saveMessageTemplate,
} from '@/src/services/firebase/crm';
import { syncSystemRecordsToCrm } from '@/src/services/firebase/crmSync';
import { listCycles } from '@/src/services/firebase/cycles';
import { listTanks } from '@/src/services/firebase/tanks';
import { listSalesForAdmin } from '@/src/services/firebase/finance';
import {
  listAllHoldingsForAdmin,
  listAllReservationsForAdmin,
} from '@/src/services/firebase/quotas';
import { listPayoutItemsForAdmin, listPayoutsForAdmin } from '@/src/services/firebase/payouts';
import { listUsersForAdmin } from '@/src/services/firebase/users';
import { listVisitsForAdmin } from '@/src/services/firebase/publicData';
import { getGlobalSettings } from '@/src/services/firebase/settings';
import { STARTER_MESSAGE_TEMPLATES } from '@/src/data/farmConfig';

import { CrmContactsTab } from '@/src/components/crm/CrmContactsTab';
import { CrmContactDetailView } from '@/src/components/crm/CrmContactDetailView';
import { CrmKanbanTab } from '@/src/components/crm/CrmKanbanTab';
import { CrmTasksCalendarTab } from '@/src/components/crm/CrmTasksCalendarTab';
import { CrmCommunicationTab } from '@/src/components/crm/CrmCommunicationTab';
import { CrmOrdersTab } from '@/src/components/crm/CrmOrdersTab';
import { CrmReportsTab } from '@/src/components/crm/CrmReportsTab';

type CrmTabKey = 'contacts' | 'funnels' | 'tasks' | 'communication' | 'orders' | 'reports';

export function AdminCrmPage() {
  const { profile } = useAuth();
  const { t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as CrmTabKey) || 'contacts';
  const [activeTab, setActiveTab] = useState<CrmTabKey>(initialTab);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(
    searchParams.get('contactId')
  );

  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [pipelines, setPipelines] = useState<Pipeline[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [tanks, setTanks] = useState<Tank[]>([]);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [payoutItemsByPayout, setPayoutItemsByPayout] = useState<Record<string, PayoutItem[]>>({});
  const [sales, setSales] = useState<Sale[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [usdToPyg, setUsdToPyg] = useState(7800);

  const loadAll = async (runAutoSync = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (runAutoSync && profile?.uid) {
        await syncSystemRecordsToCrm(profile.uid);
      }

      const [
        ctList,
        pipeList,
        dealList,
        taskList,
        tplList,
        annList,
        ordList,
        cyList,
        tkList,
        holdList,
        resList,
        payoutList,
        salesList,
        userList,
        visitList,
        settings,
      ] = await Promise.all([
        listContacts(),
        listPipelines(),
        listDeals(),
        listTasks(),
        listMessageTemplates(),
        listAnnouncements(),
        listOrders(),
        listCycles(),
        listTanks(),
        listAllHoldingsForAdmin(),
        listAllReservationsForAdmin(),
        listPayoutsForAdmin(),
        listSalesForAdmin(),
        listUsersForAdmin(),
        listVisitsForAdmin(),
        getGlobalSettings(),
      ]);

      // Ensure starter PT/ES templates exist if empty
      let resolvedTemplates = tplList;
      if (tplList.length === 0) {
        for (const tpl of STARTER_MESSAGE_TEMPLATES) {
          await saveMessageTemplate({
            id: tpl.id,
            name: tpl.name,
            language: tpl.language,
            body: tpl.body,
          });
        }
        resolvedTemplates = await listMessageTemplates();
      }

      const payoutMap: Record<string, PayoutItem[]> = {};
      for (const p of payoutList) {
        if (!p.id) continue;
        payoutMap[p.id] = await listPayoutItemsForAdmin(p.id);
      }

      setContacts(ctList);
      setPipelines(pipeList);
      setDeals(dealList);
      setTasks(taskList);
      setTemplates(resolvedTemplates);
      setAnnouncements(annList);
      setOrders(ordList);
      setCycles(cyList);
      setTanks(tkList);
      setHoldings(holdList);
      setReservations(resList);
      setPayoutItemsByPayout(payoutMap);
      setSales(salesList);
      setUsers(userList);
      setVisits(visitList);
      setUsdToPyg(settings.usdToPyg || 7800);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll(true);
  }, [profile?.uid]);

  useEffect(() => {
    const paramTab = searchParams.get('tab') as CrmTabKey | null;
    if (paramTab) setActiveTab(paramTab);
    const paramContact = searchParams.get('contactId');
    if (paramContact) setSelectedContactId(paramContact);
  }, [searchParams]);

  const cyclesMap = useMemo(
    () => Object.fromEntries(cycles.filter((c) => c.id).map((c) => [c.id!, c])),
    [cycles]
  );
  const tanksMap = useMemo(
    () => Object.fromEntries(tanks.filter((tk) => tk.id).map((tk) => [tk.id!, tk])),
    [tanks]
  );

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedContactId) || null,
    [contacts, selectedContactId]
  );

  const switchTab = (tab: CrmTabKey) => {
    setSelectedContactId(null);
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const openContactDetail = (contact: Contact) => {
    if (!contact.id) return;
    setSelectedContactId(contact.id);
    setActiveTab('contacts');
    setSearchParams({ tab: 'contacts', contactId: contact.id });
  };

  const handleManualSync = async () => {
    if (!profile?.uid) return;
    setSyncing(true);
    try {
      await syncSystemRecordsToCrm(profile.uid);
      await loadAll(false);
    } finally {
      setSyncing(false);
    }
  };

  const tabItems: Array<{ key: CrmTabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'contacts', label: t.phase4.crm.tabs.contacts, icon: Users },
    { key: 'funnels', label: t.phase4.crm.tabs.funnels, icon: Kanban },
    { key: 'tasks', label: t.phase4.crm.tabs.tasks, icon: CalendarCheck },
    { key: 'communication', label: t.phase4.crm.tabs.communication, icon: MessageSquare },
    { key: 'orders', label: t.phase4.crm.tabs.orders, icon: ShoppingBag },
    { key: 'reports', label: t.phase4.crm.tabs.reports, icon: BarChart3 },
  ];

  const adminUid = profile?.uid || 'admin';

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
            {t.phase4.crm.title}
          </h1>
          <p className="text-sm text-[#08324A]/70">{t.phase4.crm.subtitle}</p>
        </div>

        <button
          type="button"
          disabled={syncing || loading}
          onClick={handleManualSync}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A] hover:border-[#0E7C86] disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#0E7C86] ${syncing ? 'animate-spin' : ''}`} />
          {syncing ? t.phase4.dashboard.syncingCrm : t.phase4.dashboard.syncCrmBtn}
        </button>
      </div>

      {/* CRM Module Navigation Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1.5 rounded-2xl bg-white border border-[#0E7C86]/15">
        {tabItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.key && !selectedContact;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => switchTab(item.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#08324A] text-white'
                  : 'text-[#08324A]/75 hover:bg-[#F5FAFA] hover:text-[#08324A]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-3xl p-10 text-center text-sm text-[#08324A]/65 border border-[#0E7C86]/15">
          {t.common.loading}
        </div>
      ) : selectedContact ? (
        <CrmContactDetailView
          contact={selectedContact}
          adminUid={adminUid}
          pipelines={pipelines}
          deals={deals}
          tasks={tasks}
          holdings={holdings}
          reservations={reservations}
          payoutItemsByPayout={payoutItemsByPayout}
          orders={orders}
          cyclesMap={cyclesMap}
          tanksMap={tanksMap}
          onBack={() => {
            setSelectedContactId(null);
            setSearchParams({ tab: 'contacts' });
          }}
          onRefresh={() => loadAll(false)}
        />
      ) : activeTab === 'contacts' ? (
        <CrmContactsTab
          contacts={contacts}
          adminUid={adminUid}
          onRefresh={() => loadAll(false)}
          onOpenDetail={openContactDetail}
        />
      ) : activeTab === 'funnels' ? (
        <CrmKanbanTab
          pipelines={pipelines}
          deals={deals}
          contacts={contacts}
          tasks={tasks}
          adminUid={adminUid}
          onRefresh={() => loadAll(false)}
          onOpenContact={openContactDetail}
        />
      ) : activeTab === 'tasks' ? (
        <CrmTasksCalendarTab
          tasks={tasks}
          contacts={contacts}
          deals={deals}
          cycles={cycles}
          visits={visits}
          adminUid={adminUid}
          onRefresh={() => loadAll(false)}
        />
      ) : activeTab === 'communication' ? (
        <CrmCommunicationTab
          contacts={contacts}
          templates={templates}
          announcements={announcements}
          cycles={cycles}
          tanks={tanks}
          holdings={holdings}
          users={users}
          adminUid={adminUid}
          onRefresh={() => loadAll(false)}
        />
      ) : activeTab === 'orders' ? (
        <CrmOrdersTab
          orders={orders}
          contacts={contacts}
          cycles={cycles}
          tanks={tanks}
          usdToPyg={usdToPyg}
          adminUid={adminUid}
          onRefresh={() => loadAll(false)}
        />
      ) : (
        <CrmReportsTab
          contacts={contacts}
          pipelines={pipelines}
          deals={deals}
          holdings={holdings}
          orders={orders}
          sales={sales}
          tanks={tanks}
        />
      )}
    </div>
  );
}
