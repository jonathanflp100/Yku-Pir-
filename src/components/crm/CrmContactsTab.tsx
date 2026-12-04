import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Upload,
  Download,
  AlertCircle,
  GitMerge,
  Tag,
  UserCheck,
  MessageCircle,
  ExternalLink,
  X,
} from 'lucide-react';
import type {
  BuyerKind,
  Contact,
  ContactSource,
  ContactType,
  SupplierKind,
} from '@/src/types';
import { useI18n } from '@/src/i18n';
import {
  bulkUpdateContacts,
  createContact,
  mergeContacts,
  updateContact,
} from '@/src/services/firebase/crm';
import {
  buildWhatsappUrl,
  daysSinceValue,
  findDuplicateContact,
  findDuplicateGroups,
  parseContactsCsv,
} from '@/src/utils/crmHelpers';
import { exportRowsToCsv } from '@/src/utils/pdfExport';

interface CrmContactsTabProps {
  contacts: Contact[];
  adminUid: string;
  onRefresh: () => Promise<void>;
  onOpenDetail: (contact: Contact) => void;
}

const ALL_TYPES: ContactType[] = ['lead', 'investidor', 'comprador', 'fornecedor', 'parceiro'];
const ALL_SOURCES: ContactSource[] = [
  'site',
  'whatsapp',
  'visita',
  'instagram',
  'facebook',
  'feira',
  'indicacao_espontanea',
  'outro',
];
const BUYER_KINDS: BuyerKind[] = ['restaurante', 'mercado', 'feira', 'consumidor', 'outro'];
const SUPPLIER_KINDS: SupplierKind[] = ['racao', 'alevinos', 'equipamentos', 'servicos', 'outro'];

export function CrmContactsTab({
  contacts,
  adminUid,
  onRefresh,
  onOpenDetail,
}: CrmContactsTabProps) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterSource, setFilterSource] = useState<string>('all');
  const [filterCountry, setFilterCountry] = useState<string>('all');
  const [filterTag, setFilterTag] = useState<string>('');
  const [inactiveDays, setInactiveDays] = useState<number>(0);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTag, setBulkTag] = useState('');
  const [bulkOwner, setBulkOwner] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [formModal, setFormModal] = useState<{ open: boolean; editing: Contact | null }>({
    open: false,
    editing: null,
  });
  const [mergeModalGroup, setMergeModalGroup] = useState<Contact[] | null>(null);
  const [mergePrimaryId, setMergePrimaryId] = useState<string>('');

  // Form state
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [types, setTypes] = useState<ContactType[]>(['lead']);
  const [whatsapp, setWhatsapp] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [country, setCountry] = useState('Paraguai');
  const [city, setCity] = useState('');
  const [document, setDocument] = useState('');
  const [source, setSource] = useState<ContactSource>('site');
  const [buyerKind, setBuyerKind] = useState<BuyerKind | ''>('');
  const [supplierKind, setSupplierKind] = useState<SupplierKind | ''>('');
  const [tagsText, setTagsText] = useState('');
  const [notes, setNotes] = useState('');

  const openCreateModal = () => {
    setFormModal({ open: true, editing: null });
    setName('');
    setCompany('');
    setTypes(['lead']);
    setWhatsapp('');
    setPhone('');
    setEmail('');
    setCountry('Paraguai');
    setCity('');
    setDocument('');
    setSource('site');
    setBuyerKind('');
    setSupplierKind('');
    setTagsText('');
    setNotes('');
  };

  const openEditModal = (c: Contact) => {
    setFormModal({ open: true, editing: c });
    setName(c.name);
    setCompany(c.company || '');
    setTypes(c.types.length > 0 ? c.types : ['lead']);
    setWhatsapp(c.whatsapp || '');
    setPhone(c.phone || '');
    setEmail(c.email || '');
    setCountry(c.country || 'Paraguai');
    setCity(c.city || '');
    setDocument(c.document || '');
    setSource(c.source || 'outro');
    setBuyerKind(c.buyerKind || '');
    setSupplierKind(c.supplierKind || '');
    setTagsText((c.tags || []).join(', '));
    setNotes(c.notes || '');
  };

  const countries = useMemo(
    () => Array.from(new Set(contacts.map((c) => c.country).filter(Boolean))).sort(),
    [contacts]
  );

  const duplicateGroups = useMemo(() => findDuplicateGroups(contacts), [contacts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const tagQ = filterTag.trim().toLowerCase();
    return contacts.filter((c) => {
      if (filterType !== 'all' && !c.types.includes(filterType as ContactType)) return false;
      if (filterSource !== 'all' && c.source !== filterSource) return false;
      if (filterCountry !== 'all' && c.country !== filterCountry) return false;
      if (tagQ && !(c.tags || []).some((tg) => tg.toLowerCase().includes(tagQ))) return false;
      if (inactiveDays > 0) {
        const d = daysSinceValue(c.lastInteractionAt ?? c.createdAt);
        if (d !== null && d < inactiveDays) return false;
      }
      if (q) {
        const hay = `${c.name} ${c.company || ''} ${c.email} ${c.whatsapp} ${c.phone} ${
          c.document
        } ${(c.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [contacts, search, filterType, filterSource, filterCountry, filterTag, inactiveDays]);

  const duplicateOnForm = useMemo(() => {
    if (!formModal.open) return null;
    return findDuplicateContact(
      { id: formModal.editing?.id, whatsapp, phone, email },
      contacts
    );
  }, [formModal, whatsapp, phone, email, contacts]);

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const parsedTags = tagsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        name: name.trim(),
        company: company.trim(),
        types: types.length > 0 ? types : (['lead'] as ContactType[]),
        whatsapp: whatsapp.trim(),
        phone: phone.trim(),
        email: email.trim(),
        country: country.trim(),
        city: city.trim(),
        document: document.trim(),
        source,
        buyerKind: types.includes('comprador') ? buyerKind : '',
        supplierKind: types.includes('fornecedor') ? supplierKind : '',
        tags: parsedTags,
        ownerId: formModal.editing?.ownerId || adminUid,
        notes: notes.trim(),
      };

      if (formModal.editing?.id) {
        await updateContact(formModal.editing.id, payload);
      } else {
        await createContact(payload);
      }
      setFormModal({ open: false, editing: null });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleCsvImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setFeedback(null);
    try {
      const text = await file.text();
      const rows = parseContactsCsv(text);
      let imported = 0;
      let skipped = 0;
      for (const row of rows) {
        const dup = findDuplicateContact(
          { whatsapp: row.whatsapp, phone: row.phone, email: row.email },
          contacts
        );
        if (dup) {
          skipped += 1;
          continue;
        }
        await createContact({ ...row, ownerId: adminUid });
        imported += 1;
      }
      setFeedback(`CSV: ${imported} contatos importados (${skipped} duplicados ignorados).`);
      await onRefresh();
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleExportCsv = (onlySelected = false) => {
    const list = onlySelected
      ? filtered.filter((c) => c.id && selectedIds.includes(c.id))
      : filtered;
    exportRowsToCsv(
      'contatos-crm-ykua-pira.csv',
      ['Nome', 'Empresa', 'Tipos', 'WhatsApp', 'Telefone', 'Email', 'Pais', 'Cidade', 'Documento', 'Origem', 'Tags'],
      list.map((c) => [
        c.name,
        c.company || '',
        c.types.join('|'),
        c.whatsapp,
        c.phone,
        c.email,
        c.country,
        c.city,
        c.document,
        c.source,
        (c.tags || []).join('|'),
      ])
    );
  };

  const handleBulkApply = async () => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      await bulkUpdateContacts(selectedIds, {
        addTag: bulkTag.trim() || undefined,
        ownerId: bulkOwner.trim() || undefined,
      });
      setBulkTag('');
      setBulkOwner('');
      setSelectedIds([]);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmMerge = async () => {
    if (!mergeModalGroup || !mergePrimaryId) return;
    setBusy(true);
    try {
      const others = mergeModalGroup.filter((c) => c.id && c.id !== mergePrimaryId);
      for (const sec of others) {
        await mergeContacts(mergePrimaryId, sec.id!);
      }
      setMergeModalGroup(null);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const toggleTypeCheckbox = (tp: ContactType) => {
    setTypes((prev) =>
      prev.includes(tp) ? (prev.length > 1 ? prev.filter((x) => x !== tp) : prev) : [...prev, tp]
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="bg-white rounded-3xl p-5 border border-[#0E7C86]/15 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#08324A]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.common.search}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-[#F5FAFA]/50 text-sm text-[#08324A]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A] hover:border-[#0E7C86] cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5 text-[#0E7C86]" />
              {t.phase4.crm.contactsModule.importCsv}
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvImport} />
            </label>
            <button
              type="button"
              onClick={() => handleExportCsv(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#08324A] hover:border-[#0E7C86] cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#0E7C86]" />
              {t.phase4.crm.contactsModule.exportCsv}
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F28C28] text-white text-xs font-semibold hover:bg-[#d97719] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.phase4.crm.contactsModule.newContact}
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white text-xs text-[#08324A]"
          >
            <option value="all">{t.phase4.crm.contactsModule.filterType}</option>
            {ALL_TYPES.map((tp) => (
              <option key={tp} value={tp}>
                {t.phase4.crm.contactTypes[tp]}
              </option>
            ))}
          </select>

          <select
            value={filterSource}
            onChange={(e) => setFilterSource(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white text-xs text-[#08324A]"
          >
            <option value="all">{t.phase4.crm.contactsModule.filterSource}</option>
            {ALL_SOURCES.map((src) => (
              <option key={src} value={src}>
                {t.phase4.crm.sources[src]}
              </option>
            ))}
          </select>

          <select
            value={filterCountry}
            onChange={(e) => setFilterCountry(e.target.value)}
            className="px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white text-xs text-[#08324A]"
          >
            <option value="all">{t.phase4.crm.contactsModule.filterCountry}</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={filterTag}
            onChange={(e) => setFilterTag(e.target.value)}
            placeholder={t.phase4.crm.contactsModule.filterTag}
            className="px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white text-xs text-[#08324A]"
          />

          <select
            value={inactiveDays}
            onChange={(e) => setInactiveDays(Number(e.target.value))}
            className="px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white text-xs text-[#08324A]"
          >
            <option value={0}>{t.phase4.crm.contactsModule.inactiveAny}</option>
            <option value={7}>{t.phase4.crm.contactsModule.filterInactiveDays}: 7+</option>
            <option value={15}>{t.phase4.crm.contactsModule.filterInactiveDays}: 15+</option>
            <option value={30}>{t.phase4.crm.contactsModule.filterInactiveDays}: 30+</option>
            <option value={60}>{t.phase4.crm.contactsModule.filterInactiveDays}: 60+</option>
          </select>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-[#2BB673]/10 border border-[#2BB673]/30 text-xs font-semibold text-[#1d8553]">
          {feedback}
        </div>
      )}

      {/* Duplicate Detection Banner */}
      {duplicateGroups.length > 0 && (
        <div className="p-4 rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#08324A]">
            <AlertCircle className="w-4 h-4 text-[#F28C28] shrink-0" />
            <span>
              {t.phase4.crm.contactsModule.duplicatesBanner.replace(
                '{count}',
                String(duplicateGroups.length)
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setMergeModalGroup(duplicateGroups[0]);
              setMergePrimaryId(duplicateGroups[0][0]?.id || '');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#F28C28] text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            <GitMerge className="w-3.5 h-3.5" />
            {t.phase4.crm.contactsModule.mergeBtn}
          </button>
        </div>
      )}

      {/* Bulk Actions Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-[#08324A] text-white rounded-2xl p-3.5 flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold tabular-nums">
            {t.phase4.crm.contactsModule.bulkSelected.replace('{count}', String(selectedIds.length))}
          </span>
          <div className="flex items-center gap-1.5">
            <Tag className="w-3.5 h-3.5 text-[#3EC1C9]" />
            <input
              type="text"
              value={bulkTag}
              onChange={(e) => setBulkTag(e.target.value)}
              placeholder={t.phase4.crm.contactsModule.bulkAddTag}
              className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/20 text-xs text-white placeholder:text-white/50"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <UserCheck className="w-3.5 h-3.5 text-[#3EC1C9]" />
            <input
              type="text"
              value={bulkOwner}
              onChange={(e) => setBulkOwner(e.target.value)}
              placeholder={t.phase4.crm.contactsModule.bulkChangeOwner}
              className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/20 text-xs text-white placeholder:text-white/50"
            />
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={handleBulkApply}
            className="px-3 py-1 rounded-lg bg-[#2BB673] text-white text-xs font-semibold cursor-pointer"
          >
            {t.phase4.crm.contactsModule.applyBulk}
          </button>
          <button
            type="button"
            onClick={() => handleExportCsv(true)}
            className="px-3 py-1 rounded-lg bg-white/15 text-white text-xs font-semibold cursor-pointer"
          >
            {t.phase4.crm.contactsModule.exportCsv}
          </button>
        </div>
      )}

      {/* Contacts Table */}
      <div className="bg-white rounded-3xl border border-[#0E7C86]/15 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#0E7C86]/12 bg-[#F5FAFA]/70 text-[11px] uppercase tracking-wider text-[#08324A]/65">
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={filtered.length > 0 && filtered.every((c) => c.id && selectedIds.includes(c.id))}
                    onChange={(e) =>
                      setSelectedIds(
                        e.target.checked ? filtered.map((c) => c.id!).filter(Boolean) : []
                      )
                    }
                  />
                </th>
                <th className="py-3 px-3">{t.phase4.crm.contactsModule.nameLabel}</th>
                <th className="py-3 px-3">Tipos</th>
                <th className="py-3 px-3">WhatsApp / E-mail</th>
                <th className="py-3 px-3">{t.phase4.crm.contactsModule.sourceLabel}</th>
                <th className="py-3 px-3">Tags</th>
                <th className="py-3 px-3">{t.phase4.crm.contactsModule.lastInteraction}</th>
                <th className="py-3 px-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0E7C86]/10 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#08324A]/60">
                    {t.common.noResults}
                  </td>
                </tr>
              ) : (
                filtered.map((contact) => {
                  const days = daysSinceValue(contact.lastInteractionAt ?? contact.createdAt);
                  const waUrl = buildWhatsappUrl(contact.whatsapp || contact.phone);
                  return (
                    <tr key={contact.id} className="hover:bg-[#F5FAFA]/70 transition-colors">
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={Boolean(contact.id && selectedIds.includes(contact.id))}
                          onChange={(e) => {
                            if (!contact.id) return;
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, contact.id!]
                                : prev.filter((id) => id !== contact.id)
                            );
                          }}
                        />
                      </td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => onOpenDetail(contact)}
                          className="text-left group cursor-pointer"
                        >
                          <p className="font-bold text-sm text-[#08324A] group-hover:text-[#0E7C86]">
                            {contact.name}
                          </p>
                          <p className="text-[11px] text-[#08324A]/60">
                            {contact.company ? `${contact.company} · ` : ''}
                            {contact.city ? `${contact.city}, ` : ''}
                            {contact.country}
                          </p>
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          {contact.types.map((tp) => (
                            <span
                              key={tp}
                              className="px-2 py-0.5 rounded-md bg-[#0E7C86]/10 text-[#0E7C86] font-semibold"
                            >
                              {t.phase4.crm.contactTypes[tp]}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[#08324A]/80 tabular-nums">
                        <p>{contact.whatsapp || contact.phone || '—'}</p>
                        <p className="text-[11px] text-[#08324A]/55">{contact.email}</p>
                      </td>
                      <td className="py-3 px-3 text-[#08324A]/80">
                        {t.phase4.crm.sources[contact.source]}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1 max-w-[160px]">
                          {(contact.tags || []).map((tg) => (
                            <span
                              key={tg}
                              className="px-1.5 py-0.5 rounded bg-[#FFF6E6] text-[#08324A]/80 text-[11px]"
                            >
                              #{tg}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3 tabular-nums text-[#08324A]/70">
                        {days === null ? t.phase4.crm.contactsModule.neverInteracted : `${days}d`}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="WhatsApp"
                              className="p-1.5 rounded-lg border border-[#2BB673]/30 text-[#2BB673] hover:bg-[#2BB673]/10"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(contact)}
                            className="px-2.5 py-1 rounded-lg border border-[#0E7C86]/25 text-[#08324A] font-semibold cursor-pointer"
                          >
                            {t.phase3.adminFinance.edit}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDetail(contact)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#08324A] text-white font-semibold cursor-pointer"
                          >
                            {t.phase4.crm.contactsModule.openDetail}
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Contact Modal */}
      {formModal.open && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveContact}
            className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#08324A]">
                {formModal.editing
                  ? formModal.editing.name
                  : t.phase4.crm.contactsModule.newContact}
              </h2>
              <button
                type="button"
                onClick={() => setFormModal({ open: false, editing: null })}
                className="p-2 rounded-xl text-[#08324A]/60 hover:bg-[#F5FAFA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {duplicateOnForm && (
              <div className="p-3 rounded-xl bg-[#FFF6E6] border border-[#F28C28]/40 text-xs text-[#08324A] flex items-center justify-between gap-2">
                <span>
                  Possível duplicado encontrado: <strong>{duplicateOnForm.name}</strong> (
                  {duplicateOnForm.whatsapp || duplicateOnForm.email})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFormModal({ open: false, editing: null });
                    onOpenDetail(duplicateOnForm);
                  }}
                  className="text-xs font-bold text-[#0E7C86] underline cursor-pointer shrink-0"
                >
                  {t.phase4.crm.contactsModule.openDetail}
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#08324A]">
                {t.phase4.crm.contactsModule.typesLabel}
              </p>
              <div className="flex flex-wrap gap-2">
                {ALL_TYPES.map((tp) => {
                  const active = types.includes(tp);
                  return (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => toggleTypeCheckbox(tp)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                        active
                          ? 'bg-[#0E7C86] text-white border-[#0E7C86]'
                          : 'bg-white text-[#08324A]/70 border-[#0E7C86]/20'
                      }`}
                    >
                      {t.phase4.crm.contactTypes[tp]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.contactsModule.nameLabel} *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
                />
              </div>
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.contactsModule.companyLabel}
                </label>
                <input
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
                />
              </div>
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.contactsModule.whatsappLabel}
                </label>
                <input
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
                />
              </div>
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.contactsModule.phoneLabel}
                </label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
                />
              </div>
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.contactsModule.emailLabel}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
                />
              </div>
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.contactsModule.documentLabel}
                </label>
                <input
                  value={document}
                  onChange={(e) => setDocument(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
                />
              </div>
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.contactsModule.countryLabel}
                </label>
                <input
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
                />
              </div>
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.contactsModule.cityLabel}
                </label>
                <input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
                />
              </div>
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.contactsModule.sourceLabel}
                </label>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value as ContactSource)}
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
                >
                  {ALL_SOURCES.map((src) => (
                    <option key={src} value={src}>
                      {t.phase4.crm.sources[src]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#08324A] mb-1">
                  {t.phase4.crm.contactsModule.tagsLabel}
                </label>
                <input
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="vip, brasil, recorrente"
                  className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
                />
              </div>
              {types.includes('comprador') && (
                <div>
                  <label className="block font-medium text-[#08324A] mb-1">
                    {t.phase4.crm.contactsModule.buyerKindLabel}
                  </label>
                  <select
                    value={buyerKind}
                    onChange={(e) => setBuyerKind(e.target.value as BuyerKind)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
                  >
                    <option value="">—</option>
                    {BUYER_KINDS.map((bk) => (
                      <option key={bk} value={bk}>
                        {t.phase4.crm.buyerKinds[bk]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {types.includes('fornecedor') && (
                <div>
                  <label className="block font-medium text-[#08324A] mb-1">
                    {t.phase4.crm.contactsModule.supplierKindLabel}
                  </label>
                  <select
                    value={supplierKind}
                    onChange={(e) => setSupplierKind(e.target.value as SupplierKind)}
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white"
                  >
                    <option value="">—</option>
                    {SUPPLIER_KINDS.map((sk) => (
                      <option key={sk} value={sk}>
                        {t.phase4.crm.supplierKinds[sk]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="text-xs">
              <label className="block font-medium text-[#08324A] mb-1">
                {t.phase4.crm.contactsModule.notesLabel}
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/20"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFormModal({ open: false, editing: null })}
                className="px-4 py-2 rounded-xl border border-[#08324A]/20 text-xs font-semibold cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] cursor-pointer"
              >
                {t.phase4.crm.contactsModule.saveContact}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Merge Duplicates Modal */}
      {mergeModalGroup && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h2 className="font-display text-lg font-bold text-[#08324A]">
              {t.phase4.crm.contactsModule.mergeBtn}
            </h2>
            <p className="text-xs text-[#08324A]/70">
              {t.phase4.crm.contactsModule.mergeConfirm}:
            </p>
            <div className="space-y-2">
              {mergeModalGroup.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-2.5 p-3 rounded-xl border border-[#0E7C86]/20 cursor-pointer text-xs"
                >
                  <input
                    type="radio"
                    name="mergePrimary"
                    checked={mergePrimaryId === c.id}
                    onChange={() => setMergePrimaryId(c.id || '')}
                  />
                  <span>
                    <strong className="text-[#08324A]">{c.name}</strong> ·{' '}
                    {c.whatsapp || c.email}
                  </span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMergeModalGroup(null)}
                className="px-4 py-2 rounded-xl border border-[#08324A]/20 text-xs font-semibold cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={busy || !mergePrimaryId}
                onClick={handleConfirmMerge}
                className="px-4 py-2 rounded-xl bg-[#F28C28] text-white text-xs font-semibold cursor-pointer"
              >
                {t.phase4.crm.contactsModule.mergeBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
