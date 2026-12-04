import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  MessageCircle,
  Phone,
  Mail,
  CheckSquare,
  Plus,
  Paperclip,
  ExternalLink,
  FileText,
  DollarSign,
} from 'lucide-react';
import type {
  Contact,
  CrmTask,
  Cycle,
  Deal,
  Holding,
  Interaction,
  InteractionType,
  Order,
  PayoutItem,
  Pipeline,
  Reservation,
  Tank,
} from '@/src/types';
import { useI18n } from '@/src/i18n';
import {
  addContactInteraction,
  createTask,
  listContactInteractions,
  toggleTaskDone,
  updateContact,
  uploadContactAttachment,
} from '@/src/services/firebase/crm';
import { buildWhatsappUrl, computeInvestorPortfolioForUser } from '@/src/utils/crmHelpers';
import { exportOrderReceiptPdf } from '@/src/utils/pdfExport';

interface CrmContactDetailViewProps {
  contact: Contact;
  adminUid: string;
  pipelines: Pipeline[];
  deals: Deal[];
  tasks: CrmTask[];
  holdings: Holding[];
  reservations: Reservation[];
  payoutItemsByPayout: Record<string, PayoutItem[]>;
  orders: Order[];
  cyclesMap: Record<string, Cycle>;
  tanksMap: Record<string, Tank>;
  onBack: () => void;
  onRefresh: () => Promise<void>;
}

type DetailTab = 'timeline' | 'deals' | 'tasks' | 'investments' | 'orders' | 'files';

export function CrmContactDetailView({
  contact,
  adminUid,
  pipelines,
  deals,
  tasks,
  holdings,
  reservations,
  payoutItemsByPayout,
  orders,
  cyclesMap,
  tanksMap,
  onBack,
  onRefresh,
}: CrmContactDetailViewProps) {
  const { t } = useI18n();
  const [tab, setTab] = useState<DetailTab>('timeline');
  const [interactions, setInteractions] = useState<Interaction[]>([]);
  const [loadingInter, setLoadingInter] = useState(true);

  const [interType, setInterType] = useState<InteractionType>('nota');
  const [interDate, setInterDate] = useState(new Date().toISOString().slice(0, 10));
  const [interSummary, setInterSummary] = useState('');
  const [busy, setBusy] = useState(false);

  const [quickTaskOpen, setQuickTaskOpen] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState(new Date().toISOString().slice(0, 10));

  const loadInteractions = async () => {
    if (!contact.id) return;
    setLoadingInter(true);
    try {
      const list = await listContactInteractions(contact.id);
      setInteractions(list);
    } finally {
      setLoadingInter(false);
    }
  };

  useEffect(() => {
    void loadInteractions();
  }, [contact.id]);

  const contactDeals = useMemo(
    () => deals.filter((d) => d.contactId === contact.id),
    [deals, contact.id]
  );
  const contactTasks = useMemo(
    () => tasks.filter((tk) => tk.contactId === contact.id),
    [tasks, contact.id]
  );
  const contactOrders = useMemo(
    () => orders.filter((o) => o.contactId === contact.id),
    [orders, contact.id]
  );
  const contactReservations = useMemo(
    () => (contact.userId ? reservations.filter((r) => r.userId === contact.userId) : []),
    [reservations, contact.userId]
  );

  const investorStats = useMemo(
    () => computeInvestorPortfolioForUser(contact.userId, holdings, payoutItemsByPayout),
    [contact.userId, holdings, payoutItemsByPayout]
  );

  // Unified timeline mixing CRM interactions + investor reservations
  const timelineEvents = useMemo(() => {
    const events: Array<{ id: string; date: string; kind: string; text: string }> = interactions.map(
      (i) => ({
        id: i.id || i.date + i.summary,
        date: i.date,
        kind: t.phase4.crm.interactionTypes[i.type] || i.type,
        text: i.summary,
      })
    );

    contactReservations.forEach((res) => {
      const dateStr = res.createdAt?.toDate?.().toISOString().slice(0, 10) || '—';
      const cyName = cyclesMap[res.cycleId]?.name || res.cycleId;
      const tkName = tanksMap[res.tankId]?.name || res.tankId;
      events.push({
        id: `res-${res.id}`,
        date: dateStr,
        kind: 'Reserva de cotas',
        text: `${res.quotas} cotas (US$ ${res.amountUsd.toFixed(2)}) · ${cyName} · ${tkName} · Status: ${res.status}`,
      });
    });

    return events.sort((a, b) => b.date.localeCompare(a.date));
  }, [interactions, contactReservations, cyclesMap, tanksMap, t]);

  const handleAddInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contact.id || !interSummary.trim()) return;
    setBusy(true);
    try {
      await addContactInteraction(contact.id, {
        type: interType,
        date: interDate,
        summary: interSummary.trim(),
        createdBy: adminUid,
      });
      setInterSummary('');
      await loadInteractions();
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const logQuickAction = async (type: InteractionType, summary: string) => {
    if (!contact.id) return;
    await addContactInteraction(contact.id, {
      type,
      date: new Date().toISOString().slice(0, 10),
      summary,
      createdBy: adminUid,
    });
    await loadInteractions();
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !contact.id) return;
    setBusy(true);
    try {
      const uploaded = await uploadContactAttachment(contact.id, file);
      await updateContact(contact.id, {
        attachments: [...(contact.attachments || []), uploaded],
      });
      await onRefresh();
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleQuickTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !contact.id) return;
    setBusy(true);
    try {
      await createTask({
        title: taskTitle.trim(),
        contactId: contact.id,
        dueDate: taskDue,
        priority: 'media',
        ownerId: adminUid,
      });
      setTaskTitle('');
      setQuickTaskOpen(false);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const waUrl = buildWhatsappUrl(contact.whatsapp || contact.phone);
  const allFiles = [
    ...(contact.attachments || []),
    ...interactions.flatMap((i) => i.attachments || []),
  ];

  const pipelinesMap = Object.fromEntries(
    pipelines.filter((p) => p.id).map((p) => [p.id!, p])
  );

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E7C86] hover:text-[#08324A] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        {t.phase4.crm.detail.backBtn}
      </button>

      {/* Contact Header Card */}
      <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-[#08324A]">{contact.name}</h2>
            {contact.types.map((tp) => (
              <span
                key={tp}
                className="px-2.5 py-0.5 rounded-lg bg-[#0E7C86]/10 text-[#0E7C86] text-xs font-semibold"
              >
                {t.phase4.crm.contactTypes[tp]}
              </span>
            ))}
          </div>
          <p className="text-xs text-[#08324A]/70">
            {contact.company ? `${contact.company} · ` : ''}
            {contact.city ? `${contact.city}, ` : ''}
            {contact.country} · {t.phase4.crm.sources[contact.source]}
            {contact.document ? ` · ${contact.document}` : ''}
          </p>
          <p className="text-xs text-[#08324A]/70 tabular-nums">
            WhatsApp: {contact.whatsapp || '—'} · Tel: {contact.phone || '—'} · E-mail:{' '}
            {contact.email || '—'}
          </p>
          {contact.tags && contact.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {contact.tags.map((tg) => (
                <span key={tg} className="px-2 py-0.5 rounded bg-[#FFF6E6] text-[11px] text-[#08324A]">
                  #{tg}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void logQuickAction('whatsapp', 'Contato iniciado via WhatsApp na ficha.')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2BB673] text-white text-xs font-semibold hover:bg-[#239c61]"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {t.phase4.crm.detail.quickWhatsapp}
            </a>
          )}
          {(contact.phone || contact.whatsapp) && (
            <a
              href={`tel:${contact.phone || contact.whatsapp}`}
              onClick={() => void logQuickAction('ligacao', 'Ligação telefônica registrada na ficha.')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A]"
            >
              <Phone className="w-3.5 h-3.5 text-[#0E7C86]" />
              {t.phase4.crm.detail.quickCall}
            </a>
          )}
          {contact.email && (
            <a
              href={`mailto:${contact.email}`}
              onClick={() => void logQuickAction('email', `E-mail enviado para ${contact.email}.`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A]"
            >
              <Mail className="w-3.5 h-3.5 text-[#0E7C86]" />
              {t.phase4.crm.detail.quickEmail}
            </a>
          )}
          <button
            type="button"
            onClick={() => setQuickTaskOpen((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
          >
            <CheckSquare className="w-3.5 h-3.5" />
            {t.phase4.crm.detail.quickTask}
          </button>
        </div>
      </div>

      {quickTaskOpen && (
        <form
          onSubmit={handleQuickTask}
          className="bg-[#FFF6E6] rounded-2xl p-4 border border-[#F28C28]/30 flex flex-col sm:flex-row items-end gap-3 text-xs"
        >
          <div className="flex-1 w-full">
            <label className="block font-semibold text-[#08324A] mb-1">
              {t.phase4.crm.tasksModule.titleLabel}
            </label>
            <input
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
            />
          </div>
          <div>
            <label className="block font-semibold text-[#08324A] mb-1">
              {t.phase4.crm.tasksModule.dueDateLabel}
            </label>
            <input
              type="date"
              required
              value={taskDue}
              onChange={(e) => setTaskDue(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-xl bg-[#08324A] text-white font-semibold cursor-pointer"
          >
            {t.common.save}
          </button>
        </form>
      )}

      {/* Detail Tabs */}
      <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-white border border-[#0E7C86]/15">
        {(['timeline', 'deals', 'tasks', 'investments', 'orders', 'files'] as DetailTab[]).map((tb) => (
          <button
            key={tb}
            type="button"
            onClick={() => setTab(tb)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
              tab === tb ? 'bg-[#08324A] text-white' : 'text-[#08324A]/70 hover:text-[#08324A]'
            }`}
          >
            {t.phase4.crm.detail.tabs[tb]}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'timeline' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form
            onSubmit={handleAddInteraction}
            className="bg-white rounded-3xl p-5 border border-[#0E7C86]/15 space-y-3 text-xs h-fit"
          >
            <h3 className="font-display text-sm font-bold text-[#08324A]">
              {t.phase4.crm.detail.addInteractionTitle}
            </h3>
            <select
              value={interType}
              onChange={(e) => setInterType(e.target.value as InteractionType)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
            >
              {(['nota', 'ligacao', 'whatsapp', 'email', 'reuniao', 'visita'] as InteractionType[]).map(
                (tp) => (
                  <option key={tp} value={tp}>
                    {t.phase4.crm.interactionTypes[tp]}
                  </option>
                )
              )}
            </select>
            <input
              type="date"
              required
              value={interDate}
              onChange={(e) => setInterDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
            />
            <textarea
              rows={4}
              required
              value={interSummary}
              onChange={(e) => setInterSummary(e.target.value)}
              placeholder={t.phase4.crm.detail.summaryPlaceholder}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#08324A] text-white font-semibold hover:bg-[#0E7C86] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.phase4.crm.detail.saveInteraction}
            </button>
          </form>

          <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-4">
            {loadingInter ? (
              <p className="text-xs text-[#08324A]/60">{t.common.loading}</p>
            ) : timelineEvents.length === 0 ? (
              <p className="text-xs text-[#08324A]/60">{t.common.noResults}</p>
            ) : (
              <div className="divide-y divide-[#0E7C86]/10">
                {timelineEvents.map((ev) => (
                  <div key={ev.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#0E7C86]">{ev.kind}</span>
                      <span className="text-[#08324A]/55 tabular-nums">{ev.date}</span>
                    </div>
                    <p className="text-sm text-[#08324A]">{ev.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'deals' && (
        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-3">
          {contactDeals.length === 0 ? (
            <p className="text-xs text-[#08324A]/60">{t.common.noResults}</p>
          ) : (
            contactDeals.map((d) => {
              const pipe = pipelinesMap[d.pipelineId];
              const stageName = pipe?.stages.find((s) => s.id === d.stageId)?.nome || d.stageId;
              return (
                <div
                  key={d.id}
                  className="p-4 rounded-2xl border border-[#0E7C86]/15 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-sm text-[#08324A]">{d.title}</p>
                    <p className="text-[#08324A]/65">
                      {pipe?.name || d.pipelineId} · {stageName} · {d.expectedDate || '—'}
                    </p>
                    {d.lostReason && <p className="text-[#E85D4A]">{d.lostReason}</p>}
                  </div>
                  <span className="font-bold text-sm text-[#0E7C86] tabular-nums">
                    US$ {d.valueUsd.toLocaleString('en-US')}
                  </span>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'tasks' && (
        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-2.5">
          {contactTasks.length === 0 ? (
            <p className="text-xs text-[#08324A]/60">{t.common.noResults}</p>
          ) : (
            contactTasks.map((tk) => (
              <label
                key={tk.id}
                className="flex items-center justify-between gap-3 p-3 rounded-2xl border border-[#0E7C86]/15 cursor-pointer text-xs"
              >
                <span className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={tk.done}
                    onChange={async () => {
                      if (!tk.id) return;
                      await toggleTaskDone(tk.id, !tk.done);
                      await onRefresh();
                    }}
                  />
                  <span className={tk.done ? 'line-through text-[#08324A]/50' : 'font-semibold text-[#08324A]'}>
                    {tk.title}
                  </span>
                </span>
                <span className="tabular-nums text-[#08324A]/65">{tk.dueDate}</span>
              </label>
            ))
          )}
        </div>
      )}

      {tab === 'investments' && (
        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-5">
          {!contact.userId ? (
            <p className="text-sm text-[#08324A]/70">{t.phase4.crm.detail.noAccountNotice}</p>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-4 rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/15">
                  <p className="text-[11px] text-[#08324A]/60">{t.phase4.crm.detail.quotasLabel}</p>
                  <p className="font-display text-xl font-bold text-[#08324A] tabular-nums">
                    {investorStats.quotas}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/15">
                  <p className="text-[11px] text-[#08324A]/60">{t.phase4.crm.detail.cyclesLabel}</p>
                  <p className="font-display text-xl font-bold text-[#08324A] tabular-nums">
                    {investorStats.cyclesCount}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/15">
                  <p className="text-[11px] text-[#08324A]/60">{t.phase4.crm.detail.investedLabel}</p>
                  <p className="font-display text-xl font-bold text-[#0E7C86] tabular-nums">
                    US$ {investorStats.investedUsd.toLocaleString('en-US')}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/15">
                  <p className="text-[11px] text-[#08324A]/60">{t.phase4.crm.detail.receivedLabel}</p>
                  <p className="font-display text-xl font-bold text-[#2BB673] tabular-nums">
                    US$ {investorStats.receivedUsd.toLocaleString('en-US')}
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/15">
                  <p className="text-[11px] text-[#08324A]/60">
                    {t.phase4.crm.detail.capitalReturnedLabel}
                  </p>
                  <p className="font-display text-xl font-bold text-[#08324A] tabular-nums">
                    {investorStats.capitalReturnedPct}%
                  </p>
                </div>
              </div>

              <div className="divide-y divide-[#0E7C86]/10 text-xs">
                {investorStats.userHoldings.map((h) => (
                  <div key={h.id} className="py-2.5 flex items-center justify-between">
                    <span>
                      <strong>{cyclesMap[h.cycleId]?.name || h.cycleId}</strong> ·{' '}
                      {tanksMap[h.tankId]?.name || h.tankId}
                    </span>
                    <span className="tabular-nums font-semibold">
                      {h.quotas} cotas · US$ {h.amountUsd.toLocaleString('en-US')}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'orders' && (
        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-3">
          {contactOrders.length === 0 ? (
            <p className="text-xs text-[#08324A]/60">{t.common.noResults}</p>
          ) : (
            contactOrders.map((order) => (
              <div
                key={order.id}
                className="p-4 rounded-2xl border border-[#0E7C86]/15 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-bold text-sm text-[#08324A]">
                    {cyclesMap[order.cycleId]?.name || order.cycleId} ·{' '}
                    {tanksMap[order.tankId]?.name || order.tankId}
                  </p>
                  <p className="text-[#08324A]/65 tabular-nums">
                    {order.deliveryDate} · {t.phase4.crm.orderStatuses[order.status]}
                    {order.saleId ? ` · Venda ${order.saleId}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-sm text-[#0E7C86] tabular-nums flex items-center gap-1">
                    <DollarSign className="w-3.5 h-3.5" />
                    US$ {order.totalUsd.toLocaleString('en-US')}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      exportOrderReceiptPdf({
                        order,
                        buyerName: contact.company || contact.name,
                        buyerDocument: contact.document,
                        buyerCity: contact.city,
                        buyerPhone: contact.whatsapp || contact.phone,
                        cycleName: cyclesMap[order.cycleId]?.name || order.cycleId,
                        tankName: tanksMap[order.tankId]?.name || order.tankId,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/25 text-xs font-semibold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0E7C86]" />
                    {t.phase4.crm.ordersModule.receiptPdfBtn}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'files' && (
        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-4">
          <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#08324A] text-white text-xs font-semibold cursor-pointer">
            <Paperclip className="w-3.5 h-3.5" />
            {t.phase4.crm.detail.uploadFile}
            <input type="file" className="hidden" onChange={handleUploadFile} />
          </label>
          {allFiles.length === 0 ? (
            <p className="text-xs text-[#08324A]/60">{t.phase4.crm.detail.noFiles}</p>
          ) : (
            <div className="space-y-2">
              {allFiles.map((f, idx) => (
                <a
                  key={`${f.url}-${idx}`}
                  href={f.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-3 rounded-xl border border-[#0E7C86]/15 text-xs hover:border-[#0E7C86]"
                >
                  <span className="font-semibold text-[#08324A]">{f.name}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#0E7C86]" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
