import React, { useMemo, useState } from 'react';
import {
  Plus,
  Settings,
  AlertTriangle,
  Calendar,
  X,
  Trash2,
  GripVertical,
} from 'lucide-react';
import type {
  Contact,
  CrmTask,
  Deal,
  Pipeline,
  PipelineStage,
} from '@/src/types';
import { useI18n } from '@/src/i18n';
import {
  createDeal,
  createPipeline,
  moveDealStage,
  updatePipeline,
} from '@/src/services/firebase/crm';
import { isTaskOverdue } from '@/src/utils/crmHelpers';

interface CrmKanbanTabProps {
  pipelines: Pipeline[];
  deals: Deal[];
  contacts: Contact[];
  tasks: CrmTask[];
  adminUid: string;
  onRefresh: () => Promise<void>;
  onOpenContact: (contact: Contact) => void;
}

export function CrmKanbanTab({
  pipelines,
  deals,
  contacts,
  tasks,
  adminUid,
  onRefresh,
  onOpenContact,
}: CrmKanbanTabProps) {
  const { t } = useI18n();
  const [selectedPipelineId, setSelectedPipelineId] = useState<string>(
    pipelines[0]?.id || ''
  );
  const [filterOwner, setFilterOwner] = useState<string>('all');
  const [filterFrom, setFilterFrom] = useState<string>('');
  const [filterTo, setFilterTo] = useState<string>('');
  const [draggingDealId, setDraggingDealId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Lost reason modal state
  const [lostModal, setLostModal] = useState<{
    deal: Deal;
    stage: PipelineStage;
  } | null>(null);
  const [lostReason, setLostReason] = useState('');

  // New deal modal
  const [dealModalOpen, setDealModalOpen] = useState(false);
  const [dealTitle, setDealTitle] = useState('');
  const [dealContactId, setDealContactId] = useState('');
  const [dealValueUsd, setDealValueUsd] = useState(200);
  const [dealExpectedDate, setDealExpectedDate] = useState(
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [dealStageId, setDealStageId] = useState('');

  // Pipeline / Stage editor modal
  const [pipeModal, setPipeModal] = useState<{ open: boolean; editing: Pipeline | null }>({
    open: false,
    editing: null,
  });
  const [pipeName, setPipeName] = useState('');
  const [pipeStages, setPipeStages] = useState<PipelineStage[]>([]);

  const activePipeline = useMemo(
    () => pipelines.find((p) => p.id === selectedPipelineId) || pipelines[0] || null,
    [pipelines, selectedPipelineId]
  );

  const contactsMap = useMemo(
    () => Object.fromEntries(contacts.filter((c) => c.id).map((c) => [c.id!, c])),
    [contacts]
  );

  const owners = useMemo(
    () => Array.from(new Set(deals.map((d) => d.ownerId).filter(Boolean))),
    [deals]
  );

  const overdueByContactOrDeal = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const dealSet = new Set<string>();
    const contactSet = new Set<string>();
    tasks.forEach((tk) => {
      if (isTaskOverdue(tk, today)) {
        if (tk.dealId) dealSet.add(tk.dealId);
        if (tk.contactId) contactSet.add(tk.contactId);
      }
    });
    return { dealSet, contactSet };
  }, [tasks]);

  const pipelineDeals = useMemo(() => {
    if (!activePipeline?.id) return [];
    return deals.filter((d) => {
      if (d.pipelineId !== activePipeline.id) return false;
      if (filterOwner !== 'all' && d.ownerId !== filterOwner) return false;
      if (filterFrom && (!d.expectedDate || d.expectedDate < filterFrom)) return false;
      if (filterTo && (!d.expectedDate || d.expectedDate > filterTo)) return false;
      return true;
    });
  }, [deals, activePipeline, filterOwner, filterFrom, filterTo]);

  const triggerStageMove = async (deal: Deal, targetStage: PipelineStage) => {
    if (deal.stageId === targetStage.id) return;
    if (targetStage.isLost) {
      setLostModal({ deal, stage: targetStage });
      setLostReason('');
      return;
    }
    setBusy(true);
    try {
      await moveDealStage({ deal, targetStage, actorUid: adminUid });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmLost = async () => {
    if (!lostModal || lostReason.trim().length < 2) return;
    setBusy(true);
    try {
      await moveDealStage({
        deal: lostModal.deal,
        targetStage: lostModal.stage,
        actorUid: adminUid,
        lostReason: lostReason.trim(),
      });
      setLostModal(null);
      setLostReason('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePipeline?.id || !dealContactId || !dealTitle.trim()) return;
    const firstStageId = dealStageId || activePipeline.stages[0]?.id || '';
    setBusy(true);
    try {
      await createDeal({
        pipelineId: activePipeline.id,
        stageId: firstStageId,
        contactId: dealContactId,
        title: dealTitle.trim(),
        valueUsd: Number(dealValueUsd) || 0,
        expectedDate: dealExpectedDate,
        ownerId: adminUid,
      });
      setDealModalOpen(false);
      setDealTitle('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const openNewPipelineModal = () => {
    setPipeModal({ open: true, editing: null });
    setPipeName('');
    setPipeStages([
      { id: `stg-${Date.now()}-1`, nome: 'Qualificação', cor: '#3EC1C9', ordem: 1 },
      { id: `stg-${Date.now()}-2`, nome: 'Proposta', cor: '#0E7C86', ordem: 2 },
      { id: `stg-${Date.now()}-3`, nome: 'Ganho', cor: '#2BB673', ordem: 3, isWon: true },
      { id: `stg-${Date.now()}-4`, nome: 'Perdido', cor: '#E85D4A', ordem: 4, isLost: true },
    ]);
  };

  const openEditPipelineModal = () => {
    if (!activePipeline) return;
    setPipeModal({ open: true, editing: activePipeline });
    setPipeName(activePipeline.name);
    setPipeStages(activePipeline.stages.slice().sort((a, b) => a.ordem - b.ordem));
  };

  const handleSavePipeline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pipeName.trim() || pipeStages.length === 0) return;
    const ordered = pipeStages
      .map((s, idx) => ({ ...s, ordem: idx + 1 }))
      .filter((s) => s.nome.trim().length > 0);
    setBusy(true);
    try {
      if (pipeModal.editing?.id) {
        await updatePipeline(pipeModal.editing.id, {
          name: pipeName.trim(),
          stages: ordered,
        });
      } else {
        const createdId = await createPipeline({
          name: pipeName.trim(),
          kind: 'personalizado',
          stages: ordered,
        });
        setSelectedPipelineId(createdId);
      }
      setPipeModal({ open: false, editing: null });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const sortedStages = useMemo(
    () =>
      (activePipeline?.stages || []).slice().sort((a, b) => a.ordem - b.ordem),
    [activePipeline]
  );

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/15 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1 text-xs">
          <div>
            <label className="block font-semibold text-[#08324A] mb-1">
              {t.phase4.crm.kanban.selectPipeline}
            </label>
            <select
              value={activePipeline?.id || ''}
              onChange={(e) => setSelectedPipelineId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white font-semibold text-[#08324A]"
            >
              {pipelines.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#08324A] mb-1">
              {t.phase4.crm.kanban.filterOwner}
            </label>
            <select
              value={filterOwner}
              onChange={(e) => setFilterOwner(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
            >
              <option value="all">{t.admin.filterAll}</option>
              {owners.map((ow) => (
                <option key={ow} value={ow}>
                  {ow}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#08324A] mb-1">
              {t.phase4.crm.kanban.filterFrom}
            </label>
            <input
              type="date"
              value={filterFrom}
              onChange={(e) => setFilterFrom(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#08324A] mb-1">
              {t.phase4.crm.kanban.filterTo}
            </label>
            <input
              type="date"
              value={filterTo}
              onChange={(e) => setFilterTo(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openEditPipelineModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A] cursor-pointer whitespace-nowrap"
          >
            <Settings className="w-3.5 h-3.5 text-[#0E7C86]" />
            {t.phase4.crm.kanban.editStagesBtn}
          </button>
          <button
            type="button"
            onClick={openNewPipelineModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[#0E7C86]" />
            {t.phase4.crm.kanban.newPipelineBtn}
          </button>
          <button
            type="button"
            onClick={() => {
              setDealContactId(contacts[0]?.id || '');
              setDealStageId(sortedStages[0]?.id || '');
              setDealModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F28C28] text-white text-xs font-semibold hover:bg-[#d97719] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {t.phase4.crm.kanban.newDealBtn}
          </button>
        </div>
      </div>

      {/* Kanban Board */}
      <div className="flex gap-4 overflow-x-auto pb-4 items-start">
        {sortedStages.map((stage) => {
          const stageDeals = pipelineDeals.filter((d) => d.stageId === stage.id);
          const stageSumUsd = stageDeals.reduce((acc, d) => acc + (d.valueUsd || 0), 0);

          return (
            <div
              key={stage.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (!draggingDealId) return;
                const dragged = pipelineDeals.find((d) => d.id === draggingDealId);
                setDraggingDealId(null);
                if (dragged) void triggerStageMove(dragged, stage);
              }}
              className="w-72 shrink-0 bg-[#F5FAFA] rounded-2xl border border-[#0E7C86]/15 p-3 space-y-3"
            >
              {/* Column Header */}
              <div className="space-y-1 pb-2 border-b border-[#0E7C86]/12">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: stage.cor || '#0E7C86' }}
                    />
                    <h3 className="font-display text-xs font-bold text-[#08324A] truncate">
                      {stage.nome}
                    </h3>
                  </div>
                  <span className="text-xs font-bold text-[#08324A]/65 tabular-nums">
                    {stageDeals.length}
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-[#0E7C86] tabular-nums">
                  {t.phase4.crm.kanban.totalUsdLabel}: US${' '}
                  {stageSumUsd.toLocaleString('en-US')}
                </p>
              </div>

              {/* Cards */}
              <div className="space-y-2.5 min-h-[120px]">
                {stageDeals.map((deal) => {
                  const contact = contactsMap[deal.contactId];
                  const hasOverdue =
                    (deal.id && overdueByContactOrDeal.dealSet.has(deal.id)) ||
                    overdueByContactOrDeal.contactSet.has(deal.contactId);

                  return (
                    <div
                      key={deal.id}
                      draggable={!busy}
                      onDragStart={() => deal.id && setDraggingDealId(deal.id)}
                      className="bg-white rounded-2xl p-3.5 border border-[#0E7C86]/15 shadow-xs space-y-2 cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-bold text-xs text-[#08324A] leading-snug">
                          {deal.title}
                        </p>
                        <GripVertical className="w-3.5 h-3.5 text-[#08324A]/30 shrink-0" />
                      </div>

                      {contact && (
                        <button
                          type="button"
                          onClick={() => onOpenContact(contact)}
                          className="text-[11px] font-semibold text-[#0E7C86] hover:underline block text-left cursor-pointer"
                        >
                          {contact.name}
                        </button>
                      )}

                      <div className="flex items-center justify-between text-[11px] text-[#08324A]/75 tabular-nums">
                        <span className="font-bold text-[#08324A]">
                          US$ {deal.valueUsd.toLocaleString('en-US')}
                        </span>
                        {deal.expectedDate && (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {deal.expectedDate}
                          </span>
                        )}
                      </div>

                      {hasOverdue && (
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-[#E85D4A]">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          {t.phase4.crm.kanban.overdueTaskHint}
                        </div>
                      )}

                      {deal.lostReason && (
                        <p className="text-[11px] text-[#E85D4A]">{deal.lostReason}</p>
                      )}

                      <select
                        aria-label={t.phase4.crm.kanban.moveStageLabel}
                        value={deal.stageId}
                        disabled={busy}
                        onChange={(e) => {
                          const target = sortedStages.find((s) => s.id === e.target.value);
                          if (target) void triggerStageMove(deal, target);
                        }}
                        className="w-full px-2 py-1 rounded-lg border border-[#0E7C86]/15 bg-[#F5FAFA]/70 text-[11px] text-[#08324A]"
                      >
                        {sortedStages.map((st) => (
                          <option key={st.id} value={st.id}>
                            → {st.nome}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Mandatory Lost Reason Modal */}
      {lostModal && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h2 className="font-display text-lg font-bold text-[#08324A]">
              {t.phase4.crm.kanban.lostReasonTitle}
            </h2>
            <p className="text-xs text-[#08324A]/70">{lostModal.deal.title}</p>
            <textarea
              rows={3}
              required
              value={lostReason}
              onChange={(e) => setLostReason(e.target.value)}
              placeholder={t.phase4.crm.kanban.lostReasonPlaceholder}
              className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLostModal(null)}
                className="px-4 py-2 rounded-xl border border-[#08324A]/20 text-xs font-semibold cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={busy || lostReason.trim().length < 2}
                onClick={handleConfirmLost}
                className="px-4 py-2 rounded-xl bg-[#E85D4A] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {t.phase4.crm.kanban.confirmLost}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Deal Modal */}
      {dealModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateDeal}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#08324A]">
                {t.phase4.crm.kanban.newDealBtn}
              </h2>
              <button
                type="button"
                onClick={() => setDealModalOpen(false)}
                className="p-2 rounded-xl text-[#08324A]/60 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block font-medium text-[#08324A] mb-1">
                {t.phase4.crm.kanban.dealTitle}
              </label>
              <input
                required
                value={dealTitle}
                onChange={(e) => setDealTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
              />
            </div>

            <div>
              <label className="block font-medium text-[#08324A] mb-1">
                {t.phase4.crm.kanban.dealContact}
              </label>
              <select
                required
                value={dealContactId}
                onChange={(e) => setDealContactId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
              >
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.company ? `(${c.company})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.kanban.dealValue}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={dealValueUsd}
                  onChange={(e) => setDealValueUsd(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
                />
              </div>
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.kanban.dealExpectedDate}
                </label>
                <input
                  type="date"
                  value={dealExpectedDate}
                  onChange={(e) => setDealExpectedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-[#08324A] mb-1">Etapa inicial</label>
              <select
                value={dealStageId}
                onChange={(e) => setDealStageId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
              >
                {sortedStages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDealModalOpen(false)}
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

      {/* Pipeline / Stage Editor Modal */}
      {pipeModal.open && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSavePipeline}
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-xl space-y-4 text-xs my-8"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#08324A]">
                {pipeModal.editing
                  ? t.phase4.crm.kanban.editStagesBtn
                  : t.phase4.crm.kanban.newPipelineBtn}
              </h2>
              <button
                type="button"
                onClick={() => setPipeModal({ open: false, editing: null })}
                className="p-2 rounded-xl text-[#08324A]/60 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block font-medium text-[#08324A] mb-1">
                {t.phase4.crm.kanban.pipelineNameLabel}
              </label>
              <input
                required
                value={pipeName}
                onChange={(e) => setPipeName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#08324A]">
                  {t.phase4.crm.kanban.stagesTitle}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPipeStages((prev) => [
                      ...prev,
                      {
                        id: `stg-${Date.now()}`,
                        nome: 'Nova etapa',
                        cor: '#0E7C86',
                        ordem: prev.length + 1,
                      },
                    ])
                  }
                  className="text-[#0E7C86] font-semibold cursor-pointer"
                >
                  + {t.phase4.crm.kanban.addStage}
                </button>
              </div>

              {pipeStages.map((st, idx) => (
                <div key={st.id} className="flex items-center gap-2">
                  <input
                    type="color"
                    value={st.cor || '#0E7C86'}
                    onChange={(e) =>
                      setPipeStages((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, cor: e.target.value } : x))
                      )
                    }
                    className="w-8 h-8 rounded border border-[#0E7C86]/20 cursor-pointer"
                  />
                  <input
                    value={st.nome}
                    onChange={(e) =>
                      setPipeStages((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, nome: e.target.value } : x))
                      )
                    }
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/20"
                  />
                  <label className="flex items-center gap-1 text-[11px]">
                    <input
                      type="checkbox"
                      checked={Boolean(st.isWon)}
                      onChange={(e) =>
                        setPipeStages((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, isWon: e.target.checked, isLost: false } : x
                          )
                        )
                      }
                    />
                    Ganho
                  </label>
                  <label className="flex items-center gap-1 text-[11px]">
                    <input
                      type="checkbox"
                      checked={Boolean(st.isLost)}
                      onChange={(e) =>
                        setPipeStages((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, isLost: e.target.checked, isWon: false } : x
                          )
                        )
                      }
                    />
                    Perdido
                  </label>
                  {pipeStages.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setPipeStages((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1 text-[#E85D4A] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPipeModal({ open: false, editing: null })}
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
