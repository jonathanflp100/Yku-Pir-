import React, { useMemo, useState } from 'react';
import { MessageCircle, Megaphone, Plus, Trash2, Edit2 } from 'lucide-react';
import type {
  Announcement,
  Contact,
  ContactType,
  Cycle,
  Holding,
  Language,
  MessageTemplate,
  Tank,
  UserProfile,
} from '@/src/types';
import { useI18n } from '@/src/i18n';
import {
  addContactInteraction,
  deleteMessageTemplate,
  saveMessageTemplate,
  sendSegmentedAnnouncement,
} from '@/src/services/firebase/crm';
import { buildWhatsappUrl, interpolateTemplateVars } from '@/src/utils/crmHelpers';

interface CrmCommunicationTabProps {
  contacts: Contact[];
  templates: MessageTemplate[];
  announcements: Announcement[];
  cycles: Cycle[];
  tanks: Tank[];
  holdings: Holding[];
  users: UserProfile[];
  adminUid: string;
  onRefresh: () => Promise<void>;
}

export function CrmCommunicationTab({
  contacts,
  templates,
  announcements,
  cycles,
  tanks,
  holdings,
  users,
  adminUid,
  onRefresh,
}: CrmCommunicationTabProps) {
  const { t } = useI18n();
  const contactsWithWa = useMemo(
    () => contacts.filter((c) => (c.whatsapp || c.phone || '').replace(/\D/g, '').length >= 6),
    [contacts]
  );

  // WhatsApp launcher state
  const [waContactId, setWaContactId] = useState(contactsWithWa[0]?.id || '');
  const [waTemplateId, setWaTemplateId] = useState(templates[0]?.id || '');
  const [varCycleId, setVarCycleId] = useState(cycles[0]?.id || '');
  const [varTankId, setVarTankId] = useState(tanks[0]?.id || '');
  const [varValor, setVarValor] = useState('US$ 200.00');
  const [varDate, setVarDate] = useState(new Date().toISOString().slice(0, 10));

  // Template editor state
  const [tplId, setTplId] = useState<string | undefined>(undefined);
  const [tplName, setTplName] = useState('');
  const [tplLang, setTplLang] = useState<Language>('pt');
  const [tplBody, setTplBody] = useState('');

  // Segmented announcement state
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annSegment, setAnnSegment] = useState('todos_investidores');
  const [annResult, setAnnResult] = useState<{
    message: string;
    manualQueue: Contact[];
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedContact = contacts.find((c) => c.id === waContactId) || contactsWithWa[0];
  const selectedTemplate = templates.find((tp) => tp.id === waTemplateId) || templates[0];
  const selectedCycle = cycles.find((c) => c.id === varCycleId);
  const selectedTank = tanks.find((tk) => tk.id === varTankId);

  const previewText = useMemo(() => {
    if (!selectedTemplate) return '';
    return interpolateTemplateVars(selectedTemplate.body, {
      nome: selectedContact?.name || '',
      ciclo: selectedCycle?.name || '',
      tanque: selectedTank?.name || '',
      valor: varValor,
      data: varDate,
    });
  }, [selectedTemplate, selectedContact, selectedCycle, selectedTank, varValor, varDate]);

  const waLauncherUrl = buildWhatsappUrl(
    selectedContact?.whatsapp || selectedContact?.phone,
    previewText
  );

  const handleLogWhatsapp = async () => {
    if (!selectedContact?.id) return;
    await addContactInteraction(selectedContact.id, {
      type: 'whatsapp',
      date: new Date().toISOString().slice(0, 10),
      summary: `WhatsApp (${selectedTemplate?.name || 'mensagem'}): ${previewText.slice(0, 220)}`,
      createdBy: adminUid,
    });
    await onRefresh();
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !tplBody.trim()) return;
    setBusy(true);
    try {
      await saveMessageTemplate({
        id: tplId,
        name: tplName.trim(),
        language: tplLang,
        body: tplBody.trim(),
      });
      setTplId(undefined);
      setTplName('');
      setTplBody('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim()) return;
    setBusy(true);
    try {
      const res = await sendSegmentedAnnouncement({
        title: annTitle.trim(),
        body: annBody.trim(),
        segment: annSegment,
        sentBy: adminUid,
        contacts,
        holdings,
        users,
      });
      setAnnResult({
        message: t.phase4.crm.commModule.annSentSuccess.replace(
          '{accounts}',
          String(res.accountRecipientsCount)
        ),
        manualQueue: res.manualWhatsappContacts,
      });
      setAnnTitle('');
      setAnnBody('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Quick WhatsApp Launcher */}
      <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-4">
        <h3 className="font-display text-base font-bold text-[#08324A] flex items-center gap-2">
          <MessageCircle className="w-4 h-4 text-[#2BB673]" />
          {t.phase4.crm.commModule.whatsappSection}
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-medium text-[#08324A] mb-1">
              {t.phase4.crm.commModule.selectContact}
            </label>
            <select
              value={waContactId}
              onChange={(e) => setWaContactId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
            >
              {contactsWithWa.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.whatsapp || c.phone})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-[#08324A] mb-1">
              {t.phase4.crm.commModule.selectTemplate}
            </label>
            <select
              value={waTemplateId}
              onChange={(e) => setWaTemplateId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
            >
              {templates.map((tp) => (
                <option key={tp.id} value={tp.id}>
                  [{tp.language.toUpperCase()}] {tp.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-[#08324A] mb-1">
              {t.phase4.crm.commModule.selectCycleVar}
            </label>
            <select
              value={varCycleId}
              onChange={(e) => setVarCycleId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
            >
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-[#08324A] mb-1">
              {t.phase4.crm.commModule.selectTankVar}
            </label>
            <select
              value={varTankId}
              onChange={(e) => setVarTankId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
            >
              {tanks.map((tk) => (
                <option key={tk.id} value={tk.id}>
                  {tk.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-[#08324A] mb-1">
              {t.phase4.crm.commModule.valorVarLabel}
            </label>
            <input
              value={varValor}
              onChange={(e) => setVarValor(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
            />
          </div>

          <div>
            <label className="block font-medium text-[#08324A] mb-1">
              {t.phase4.crm.commModule.dateVarLabel}
            </label>
            <input
              type="date"
              value={varDate}
              onChange={(e) => setVarDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
            />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/15 space-y-2">
          <p className="text-[11px] font-semibold text-[#0E7C86]">
            {t.phase4.crm.commModule.previewMessage}
          </p>
          <p className="text-sm text-[#08324A] whitespace-pre-wrap">{previewText}</p>
        </div>

        {waLauncherUrl && (
          <a
            href={waLauncherUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => void handleLogWhatsapp()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2BB673] text-white text-xs font-semibold hover:bg-[#239c61]"
          >
            <MessageCircle className="w-4 h-4" />
            {t.phase4.crm.commModule.sendWhatsappBtn}
          </a>
        )}
      </div>

      {/* 2. Editable Templates (PT & ES) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleSaveTemplate}
          className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-3 text-xs"
        >
          <h3 className="font-display text-base font-bold text-[#08324A]">
            {t.phase4.crm.commModule.templatesSection}
          </h3>
          <div className="grid grid-cols-3 gap-2">
            <input
              required
              placeholder={t.phase4.crm.commModule.templateName}
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              className="col-span-2 px-3 py-2 rounded-xl border border-[#0E7C86]/20"
            />
            <select
              value={tplLang}
              onChange={(e) => setTplLang(e.target.value as Language)}
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
            >
              <option value="pt">PT</option>
              <option value="es">ES</option>
            </select>
          </div>
          <textarea
            required
            rows={4}
            placeholder={t.phase4.crm.commModule.templateBody}
            value={tplBody}
            onChange={(e) => setTplBody(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
          />
          <div className="flex justify-end gap-2">
            {tplId && (
              <button
                type="button"
                onClick={() => {
                  setTplId(undefined);
                  setTplName('');
                  setTplBody('');
                }}
                className="px-3 py-2 rounded-xl border border-[#08324A]/20 font-semibold cursor-pointer"
              >
                {t.common.cancel}
              </button>
            )}
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#08324A] text-white font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.common.save}
            </button>
          </div>
        </form>

        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-2.5 max-h-[340px] overflow-y-auto">
          {templates.map((tp) => (
            <div
              key={tp.id}
              className="p-3 rounded-2xl border border-[#0E7C86]/12 flex items-start justify-between gap-2 text-xs"
            >
              <div className="space-y-1 min-w-0">
                <p className="font-bold text-[#08324A]">
                  [{tp.language.toUpperCase()}] {tp.name}
                </p>
                <p className="text-[#08324A]/70 line-clamp-2">{tp.body}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setTplId(tp.id);
                    setTplName(tp.name);
                    setTplLang(tp.language);
                    setTplBody(tp.body);
                  }}
                  className="p-1.5 text-[#0E7C86] cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                {tp.id && (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteMessageTemplate(tp.id!);
                      await onRefresh();
                    }}
                    className="p-1.5 text-[#E85D4A] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Segmented Announcements */}
      <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/15 space-y-4">
        <h3 className="font-display text-base font-bold text-[#08324A] flex items-center gap-2">
          <Megaphone className="w-4 h-4 text-[#F28C28]" />
          {t.phase4.crm.commModule.announcementsSection}
        </h3>

        <form onSubmit={handleSendAnnouncement} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#08324A] mb-1">
                {t.phase4.crm.commModule.annTitle}
              </label>
              <input
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
              />
            </div>

            <div>
              <label className="block font-medium text-[#08324A] mb-1">
                {t.phase4.crm.commModule.annSegment}
              </label>
              <select
                value={annSegment}
                onChange={(e) => setAnnSegment(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
              >
                <option value="todos_investidores">
                  {t.phase4.crm.commModule.segAllInvestors}
                </option>
                {cycles.map((c) => (
                  <option key={c.id} value={`ciclo:${c.id}`}>
                    {t.phase4.crm.commModule.segByCycle} {c.name}
                  </option>
                ))}
                {tanks.map((tk) => (
                  <option key={tk.id} value={`tanque:${tk.id}`}>
                    {t.phase4.crm.commModule.segByTank} {tk.name}
                  </option>
                ))}
                {(['lead', 'investidor', 'comprador', 'fornecedor', 'parceiro'] as ContactType[]).map(
                  (tp) => (
                    <option key={tp} value={`tipo:${tp}`}>
                      {t.phase4.crm.commModule.segByType} {t.phase4.crm.contactTypes[tp]}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          <textarea
            required
            rows={3}
            placeholder={t.phase4.crm.commModule.annBody}
            value={annBody}
            onChange={(e) => setAnnBody(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
          />

          <button
            type="submit"
            disabled={busy}
            className="px-5 py-2.5 rounded-xl bg-[#F28C28] text-white font-semibold hover:bg-[#d97719] cursor-pointer"
          >
            {t.phase4.crm.commModule.sendAnnouncementBtn}
          </button>
        </form>

        {annResult && (
          <div className="p-4 rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/35 space-y-3 text-xs">
            <p className="font-bold text-[#08324A]">{annResult.message}</p>
            {annResult.manualQueue.length > 0 && (
              <div className="space-y-2">
                <p className="font-semibold text-[#08324A]">
                  {t.phase4.crm.commModule.manualQueueTitle} ({annResult.manualQueue.length}):
                </p>
                <div className="flex flex-wrap gap-2">
                  {annResult.manualQueue.map((c) => {
                    const url = buildWhatsappUrl(c.whatsapp || c.phone, annBody || annTitle);
                    if (!url) return null;
                    return (
                      <a
                        key={c.id}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2BB673] text-white font-semibold"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {c.name}
                      </a>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* History */}
        <div className="pt-2 space-y-2">
          <h4 className="font-display text-sm font-bold text-[#08324A]">
            {t.phase4.crm.commModule.annHistoryTitle}
          </h4>
          {announcements.length === 0 ? (
            <p className="text-xs text-[#08324A]/55">{t.common.noResults}</p>
          ) : (
            <div className="divide-y divide-[#0E7C86]/10 text-xs">
              {announcements.map((a) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-[#08324A]">{a.title}</p>
                    <p className="text-[#08324A]/70">{a.body}</p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#0E7C86] shrink-0 tabular-nums">
                    {a.segment} · {a.recipientsCount} dest.
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
