import React, { useMemo, useState } from 'react';
import { Plus, Calendar as CalendarIcon, List, ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react';
import type { Contact, CrmTask, Cycle, Deal, TaskPriority, VisitRequest } from '@/src/types';
import { useI18n } from '@/src/i18n';
import { createTask, deleteTask, toggleTaskDone } from '@/src/services/firebase/crm';
import { isTaskOverdue } from '@/src/utils/crmHelpers';

interface CrmTasksCalendarTabProps {
  tasks: CrmTask[];
  contacts: Contact[];
  deals: Deal[];
  cycles: Cycle[];
  visits: VisitRequest[];
  adminUid: string;
  onRefresh: () => Promise<void>;
}

interface UnifiedCalendarEvent {
  id: string;
  date: string;
  title: string;
  kind: 'task' | 'harvest' | 'visit' | 'closing';
}

export function CrmTasksCalendarTab({
  tasks,
  contacts,
  deals,
  cycles,
  visits,
  adminUid,
  onRefresh,
}: CrmTasksCalendarTabProps) {
  const { t } = useI18n();
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [calMode, setCalMode] = useState<'month' | 'week'>('month');
  const [anchorDate, setAnchorDate] = useState(() => new Date());
  const [modalOpen, setModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [contactId, setContactId] = useState('');
  const [dealId, setDealId] = useState('');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [priority, setPriority] = useState<TaskPriority>('media');

  const todayIso = new Date().toISOString().slice(0, 10);
  const next7Iso = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  const contactsMap = useMemo(
    () => Object.fromEntries(contacts.filter((c) => c.id).map((c) => [c.id!, c])),
    [contacts]
  );

  const groupedTasks = useMemo(() => {
    const overdue: CrmTask[] = [];
    const today: CrmTask[] = [];
    const next7: CrmTask[] = [];
    const upcoming: CrmTask[] = [];
    const done: CrmTask[] = [];

    tasks.forEach((tk) => {
      if (tk.done) {
        done.push(tk);
      } else if (isTaskOverdue(tk, todayIso)) {
        overdue.push(tk);
      } else if (tk.dueDate === todayIso) {
        today.push(tk);
      } else if (tk.dueDate <= next7Iso) {
        next7.push(tk);
      } else {
        upcoming.push(tk);
      }
    });

    return [
      { key: 'overdue' as const, label: t.phase4.crm.tasksModule.groups.overdue, items: overdue, tone: 'text-[#E85D4A]' },
      { key: 'today' as const, label: t.phase4.crm.tasksModule.groups.today, items: today, tone: 'text-[#F28C28]' },
      { key: 'next7Days' as const, label: t.phase4.crm.tasksModule.groups.next7Days, items: next7, tone: 'text-[#0E7C86]' },
      { key: 'upcoming' as const, label: t.phase4.crm.tasksModule.groups.upcoming, items: upcoming, tone: 'text-[#08324A]' },
      { key: 'done' as const, label: t.phase4.crm.tasksModule.groups.done, items: done, tone: 'text-[#2BB673]' },
    ];
  }, [tasks, todayIso, next7Iso, t]);

  const calendarEvents = useMemo(() => {
    const events: UnifiedCalendarEvent[] = [];

    tasks.forEach((tk) => {
      events.push({
        id: `t-${tk.id}`,
        date: tk.dueDate,
        title: `${tk.done ? '✓ ' : ''}${tk.title}`,
        kind: 'task',
      });
    });

    cycles.forEach((cy) => {
      if (cy.endDate) {
        events.push({
          id: `h-${cy.id}`,
          date: cy.endDate,
          title: `${cy.name}`,
          kind: 'harvest',
        });
      }
      if (cy.closing?.closedAt) {
        const dStr = cy.closing.closedAt.toDate().toISOString().slice(0, 10);
        events.push({
          id: `cl-${cy.id}`,
          date: dStr,
          title: `${cy.name}`,
          kind: 'closing',
        });
      }
    });

    visits
      .filter((v) => v.status !== 'cancelada')
      .forEach((v) => {
        events.push({
          id: `v-${v.id}`,
          date: v.preferredDate,
          title: `${v.name} (${v.peopleCount}p)`,
          kind: 'visit',
        });
      });

    return events;
  }, [tasks, cycles, visits]);

  const calendarDays = useMemo(() => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();

    if (calMode === 'week') {
      const start = new Date(anchorDate);
      const dayOfWeek = start.getDay();
      start.setDate(start.getDate() - dayOfWeek);
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        return d;
      });
    }

    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const gridStart = new Date(year, month, 1 - startOffset);
    return Array.from({ length: 35 }, (_, i) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      return d;
    });
  }, [anchorDate, calMode]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      await createTask({
        title: title.trim(),
        description: description.trim(),
        contactId: contactId || null,
        dealId: dealId || null,
        dueDate,
        priority,
        ownerId: adminUid,
      });
      setModalOpen(false);
      setTitle('');
      setDescription('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const kindColor = (kind: UnifiedCalendarEvent['kind']) => {
    if (kind === 'task') return 'bg-[#0E7C86]/15 text-[#08324A]';
    if (kind === 'harvest') return 'bg-[#2BB673]/15 text-[#1b7a4c]';
    if (kind === 'visit') return 'bg-[#F28C28]/15 text-[#b35c0a]';
    return 'bg-[#08324A] text-white';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-[#0E7C86]/15">
          <button
            type="button"
            onClick={() => setView('list')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              view === 'list' ? 'bg-[#08324A] text-white' : 'text-[#08324A]/70'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            {t.phase4.crm.tasksModule.viewList}
          </button>
          <button
            type="button"
            onClick={() => setView('calendar')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              view === 'calendar' ? 'bg-[#08324A] text-white' : 'text-[#08324A]/70'
            }`}
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            {t.phase4.crm.tasksModule.viewCalendar}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F28C28] text-white text-xs font-semibold hover:bg-[#d97719] cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          {t.phase4.crm.tasksModule.newTaskBtn}
        </button>
      </div>

      {view === 'list' ? (
        <div className="space-y-4">
          {groupedTasks.map((grp) => (
            <div
              key={grp.key}
              className="bg-white rounded-3xl p-5 border border-[#0E7C86]/15 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className={`font-display text-sm font-bold ${grp.tone}`}>{grp.label}</h3>
                <span className="text-xs font-bold text-[#08324A]/60 tabular-nums">
                  {grp.items.length}
                </span>
              </div>

              {grp.items.length === 0 ? (
                <p className="text-xs text-[#08324A]/50">{t.common.noResults}</p>
              ) : (
                <div className="divide-y divide-[#0E7C86]/10">
                  {grp.items.map((tk) => (
                    <div key={tk.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <label className="flex items-start gap-2.5 cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          checked={tk.done}
                          onChange={async () => {
                            if (!tk.id) return;
                            await toggleTaskDone(tk.id, !tk.done);
                            await onRefresh();
                          }}
                          className="mt-1"
                        />
                        <div className="min-w-0">
                          <p
                            className={`font-semibold ${
                              tk.done ? 'line-through text-[#08324A]/50' : 'text-[#08324A]'
                            }`}
                          >
                            {tk.title}
                          </p>
                          <p className="text-[11px] text-[#08324A]/60 tabular-nums">
                            {tk.dueDate} · {t.phase4.crm.priorities[tk.priority]}
                            {tk.contactId && contactsMap[tk.contactId]
                              ? ` · ${contactsMap[tk.contactId].name}`
                              : ''}
                          </p>
                        </div>
                      </label>
                      {tk.id && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteTask(tk.id!);
                            await onRefresh();
                          }}
                          className="p-1.5 text-[#08324A]/40 hover:text-[#E85D4A] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/15 space-y-4">
          {/* Calendar Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next = new Date(anchorDate);
                  if (calMode === 'month') next.setMonth(next.getMonth() - 1);
                  else next.setDate(next.getDate() - 7);
                  setAnchorDate(next);
                }}
                className="p-2 rounded-xl border border-[#0E7C86]/20 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-display text-sm font-bold text-[#08324A] tabular-nums min-w-[140px] text-center">
                {anchorDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = new Date(anchorDate);
                  if (calMode === 'month') next.setMonth(next.getMonth() + 1);
                  else next.setDate(next.getDate() + 7);
                  setAnchorDate(next);
                }}
                className="p-2 rounded-xl border border-[#0E7C86]/20 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              <span className="px-2 py-0.5 rounded bg-[#0E7C86]/15 text-[#08324A]">
                {t.phase4.crm.tasksModule.eventTask}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#2BB673]/15 text-[#1b7a4c]">
                {t.phase4.crm.tasksModule.eventHarvest}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#F28C28]/15 text-[#b35c0a]">
                {t.phase4.crm.tasksModule.eventVisit}
              </span>
              <span className="px-2 py-0.5 rounded bg-[#08324A] text-white">
                {t.phase4.crm.tasksModule.eventClosing}
              </span>
            </div>

            <div className="inline-flex p-1 rounded-xl bg-[#F5FAFA] border border-[#0E7C86]/15 text-xs">
              <button
                type="button"
                onClick={() => setCalMode('month')}
                className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                  calMode === 'month' ? 'bg-[#08324A] text-white' : 'text-[#08324A]/70'
                }`}
              >
                {t.phase4.crm.tasksModule.calMonth}
              </button>
              <button
                type="button"
                onClick={() => setCalMode('week')}
                className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                  calMode === 'week' ? 'bg-[#08324A] text-white' : 'text-[#08324A]/70'
                }`}
              >
                {t.phase4.crm.tasksModule.calWeek}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((w) => (
              <div key={w} className="text-[11px] font-bold text-[#08324A]/55 text-center py-1">
                {w}
              </div>
            ))}
            {calendarDays.map((day) => {
              const iso = day.toISOString().slice(0, 10);
              const dayEvents = calendarEvents.filter((ev) => ev.date === iso);
              const isToday = iso === todayIso;
              return (
                <div
                  key={iso}
                  className={`min-h-[92px] rounded-xl p-2 border text-[11px] space-y-1 ${
                    isToday
                      ? 'border-[#F28C28] bg-[#FFF6E6]/40'
                      : 'border-[#0E7C86]/12 bg-[#F5FAFA]/40'
                  }`}
                >
                  <p className="font-bold text-[#08324A] tabular-nums">{day.getDate()}</p>
                  {dayEvents.map((ev) => (
                    <div
                      key={ev.id}
                      title={ev.title}
                      className={`px-1.5 py-0.5 rounded truncate font-medium ${kindColor(ev.kind)}`}
                    >
                      {ev.title}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* New Task Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTask}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#08324A]">
                {t.phase4.crm.tasksModule.newTaskBtn}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl text-[#08324A]/60 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block font-medium text-[#08324A] mb-1">
                {t.phase4.crm.tasksModule.titleLabel} *
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.tasksModule.dueDateLabel}
                </label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
                />
              </div>
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.tasksModule.priorityLabel}
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as TaskPriority)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
                >
                  {(['baixa', 'media', 'alta'] as TaskPriority[]).map((pr) => (
                    <option key={pr} value={pr}>
                      {t.phase4.crm.priorities[pr]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-medium text-[#08324A] mb-1">
                {t.phase4.crm.tasksModule.contactLabel}
              </label>
              <select
                value={contactId}
                onChange={(e) => setContactId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
              >
                <option value="">—</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-[#08324A] mb-1">
                {t.phase4.crm.tasksModule.dealLabel}
              </label>
              <select
                value={dealId}
                onChange={(e) => setDealId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
              >
                <option value="">—</option>
                {deals.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-medium text-[#08324A] mb-1">
                {t.phase4.crm.tasksModule.descLabel}
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#08324A]/20 font-semibold cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-[#08324A] text-white font-semibold cursor-pointer"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
