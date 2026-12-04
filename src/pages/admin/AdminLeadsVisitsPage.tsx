import React, { useEffect, useState } from 'react';
import { Mail, Phone, Calendar, Users, Check, X, Search } from 'lucide-react';
import type { Lead, VisitRequest } from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { syncSystemRecordsToCrm } from '@/src/services/firebase/crmSync';
import {
  listLeadsForAdmin,
  listVisitsForAdmin,
  updateLeadStatusByAdmin,
  updateVisitStatusByAdmin,
} from '@/src/services/firebase/publicData';

export function AdminLeadsVisitsPage() {
  const { profile } = useAuth();
  const { t } = useI18n();
  const [tab, setTab] = useState<'leads' | 'visits'>('leads');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([listLeadsForAdmin(), listVisitsForAdmin()])
      .then(([leadsList, visitsList]) => {
        if (!active) return;
        setLeads(leadsList);
        setVisits(visitsList);
        if (profile?.uid) {
          void syncSystemRecordsToCrm(profile.uid);
        }
      })
      .catch(() => {
        if (active) setErrorMsg(t.common.genericError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t.common.genericError, profile?.uid]);

  const handleLeadStatus = async (id: string, status: 'novo' | 'contatado') => {
    await updateLeadStatusByAdmin(id, status);
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status } : l)));
  };

  const handleVisitStatus = async (
    id: string,
    status: 'pendente' | 'confirmada' | 'cancelada'
  ) => {
    await updateVisitStatusByAdmin(id, status);
    setVisits((prev) => prev.map((v) => (v.id === id ? { ...v, status } : v)));
  };

  const q = search.trim().toLowerCase();
  const filteredLeads = leads.filter(
    (l) =>
      !q ||
      l.name.toLowerCase().includes(q) ||
      l.email.toLowerCase().includes(q) ||
      l.message.toLowerCase().includes(q)
  );
  const filteredVisits = visits.filter(
    (v) =>
      !q ||
      v.name.toLowerCase().includes(q) ||
      v.whatsapp.toLowerCase().includes(q) ||
      v.preferredDate.includes(q)
  );

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
          {t.admin.leadsVisitsTitle}
        </h1>
        <p className="text-sm text-[#08324A]/70">{t.admin.leadsVisitsSubtitle}</p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-[#0E7C86]/15">
          <button
            type="button"
            onClick={() => setTab('leads')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
              tab === 'leads'
                ? 'bg-[#08324A] text-white'
                : 'text-[#08324A]/70 hover:text-[#08324A]'
            }`}
          >
            {t.admin.leadsTab} ({leads.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('visits')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
              tab === 'visits'
                ? 'bg-[#08324A] text-white'
                : 'text-[#08324A]/70 hover:text-[#08324A]'
            }`}
          >
            {t.admin.visitsTab} ({visits.length})
          </button>
        </div>

        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-[#08324A]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder={t.common.search}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#0E7C86]/20 bg-white text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
          />
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#08324A]/65 border border-[#0E7C86]/10">
          {t.common.loading}
        </div>
      ) : tab === 'leads' ? (
        filteredLeads.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 text-center text-sm text-[#08324A]/65 border border-[#0E7C86]/10">
            {t.common.noResults}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {filteredLeads.map((lead) => (
              <div
                key={lead.id}
                className="bg-white rounded-3xl p-6 shadow-sm border border-[#0E7C86]/12 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display text-base font-bold text-[#08324A]">
                      {lead.name}
                    </h2>
                    <span className="text-xs text-[#08324A]/45">·</span>
                    <span
                      className={`text-xs font-semibold ${
                        lead.status === 'contatado' ? 'text-[#2BB673]' : 'text-[#F28C28]'
                      }`}
                    >
                      {lead.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-[#08324A]/75">
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-[#0E7C86]" />
                      {lead.email}
                    </span>
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-[#0E7C86]" />
                      {lead.whatsapp}
                    </span>
                  </div>
                  <p className="text-sm text-[#08324A]/85 leading-relaxed pt-1">
                    {lead.message}
                  </p>
                </div>

                {lead.id && lead.status === 'novo' && (
                  <button
                    type="button"
                    onClick={() => handleLeadStatus(lead.id!, 'contatado')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0E7C86] text-white text-xs font-semibold hover:bg-[#08324A] transition-colors shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {t.admin.markContacted}
                  </button>
                )}
              </div>
            ))}
          </div>
        )
      ) : filteredVisits.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center text-sm text-[#08324A]/65 border border-[#0E7C86]/10">
          {t.common.noResults}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filteredVisits.map((visit) => (
            <div
              key={visit.id}
              className="bg-white rounded-3xl p-6 shadow-sm border border-[#0E7C86]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-display text-base font-bold text-[#08324A]">
                    {visit.name}
                  </h2>
                  <span className="text-xs text-[#08324A]/45">·</span>
                  <span
                    className={`text-xs font-semibold ${
                      visit.status === 'confirmada'
                        ? 'text-[#2BB673]'
                        : visit.status === 'cancelada'
                        ? 'text-[#E85D4A]'
                        : 'text-[#F28C28]'
                    }`}
                  >
                    {visit.status}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-[#08324A]/75 tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#0E7C86]" />
                    {visit.preferredDate}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#0E7C86]" />
                    {visit.peopleCount}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#0E7C86]" />
                    {visit.whatsapp}
                  </span>
                </div>
                {visit.notes && (
                  <p className="text-sm text-[#08324A]/80 pt-1">{visit.notes}</p>
                )}
              </div>

              {visit.id && visit.status === 'pendente' && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleVisitStatus(visit.id!, 'confirmada')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2BB673] text-white text-xs font-semibold hover:bg-[#239c61] transition-colors cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {t.admin.confirmVisit}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleVisitStatus(visit.id!, 'cancelada')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E85D4A]/10 text-[#E85D4A] text-xs font-semibold hover:bg-[#E85D4A]/20 transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    {t.admin.cancelVisit}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
