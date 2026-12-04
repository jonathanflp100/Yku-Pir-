import React, { useEffect, useState } from 'react';
import { Check, X, Clock, CheckCircle2, AlertTriangle, Search } from 'lucide-react';
import type { UserProfile, UserStatus } from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { syncSystemRecordsToCrm } from '@/src/services/firebase/crmSync';
import { listUsersForAdmin, updateUserStatusByAdmin } from '@/src/services/firebase/users';

type FilterTab = 'em_analise' | 'aprovado' | 'recusado' | 'all';

export function AdminApprovalsPage() {
  const { profile } = useAuth();
  const { t } = useI18n();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterTab>('em_analise');
  const [search, setSearch] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<UserProfile | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadUsers = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await listUsersForAdmin();
      setUsers(list);
      if (profile?.uid) {
        void syncSystemRecordsToCrm(profile.uid);
      }
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, [profile?.uid]);

  const handleStatusChange = async (uid: string, status: UserStatus, reason?: string) => {
    setBusyUid(uid);
    setErrorMsg(null);
    try {
      await updateUserStatusByAdmin(uid, status, reason);
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === uid
            ? { ...u, status, rejectionReason: status === 'recusado' ? reason : '' }
            : u
        )
      );
      setRejectTarget(null);
      setRejectReason('');
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusyUid(null);
    }
  };

  const filtered = users.filter((u) => {
    const matchesStatus = filter === 'all' ? true : u.status === filter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      u.fullName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.documentNumber.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const tabs: { key: FilterTab; label: string }[] = [
    { key: 'em_analise', label: t.admin.filterPending },
    { key: 'aprovado', label: t.admin.filterApproved },
    { key: 'recusado', label: t.admin.filterRejected },
    { key: 'all', label: t.admin.filterAll },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
          {t.admin.approvalsTitle}
        </h1>
        <p className="text-sm text-[#08324A]/70">{t.admin.approvalsSubtitle}</p>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white border border-[#0E7C86]/15">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab.key
                  ? 'bg-[#08324A] text-white'
                  : 'text-[#08324A]/70 hover:text-[#08324A]'
              }`}
            >
              {tab.label}
            </button>
          ))}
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
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 text-center text-sm text-[#08324A]/65 border border-[#0E7C86]/10">
          {t.common.noResults}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((user) => {
            const isPending = user.status === 'em_analise';
            const isApproved = user.status === 'aprovado';
            return (
              <div
                key={user.uid}
                className="bg-white rounded-3xl p-6 shadow-sm border border-[#0E7C86]/12 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
              >
                <div className="space-y-2.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="font-display text-lg font-bold text-[#08324A]">
                      {user.fullName}
                    </h2>
                    <span className="text-xs text-[#08324A]/50">·</span>
                    <span className="text-xs font-semibold text-[#0E7C86]">{user.role}</span>
                    <span className="text-xs text-[#08324A]/50">·</span>
                    {isApproved ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2BB673]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t.investor.approvedBadge}
                      </span>
                    ) : isPending ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F28C28]">
                        <Clock className="w-3.5 h-3.5" />
                        {t.investor.pendingBadge}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#E85D4A]">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {t.investor.rejectedBadge}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-1.5 text-sm text-[#08324A]/80">
                    <p className="truncate">{user.email}</p>
                    <p className="tabular-nums">
                      {user.documentType}: {user.documentNumber}
                    </p>
                    <p className="tabular-nums">WhatsApp: {user.whatsapp}</p>
                    <p>
                      {user.city}, {user.country}
                    </p>
                    <p className="sm:col-span-2 text-xs text-[#08324A]/70">
                      Recebimento: {user.payoutDetails}
                    </p>
                  </div>

                  {user.status === 'recusado' && user.rejectionReason && (
                    <p className="text-xs text-[#E85D4A] pt-1">
                      {t.investor.rejectedReasonLabel} {user.rejectionReason}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  {user.status !== 'aprovado' && (
                    <button
                      type="button"
                      disabled={busyUid === user.uid}
                      onClick={() => handleStatusChange(user.uid, 'aprovado')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2BB673] text-white text-xs font-semibold hover:bg-[#239c61] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      {t.admin.approveBtn}
                    </button>
                  )}
                  {user.status !== 'recusado' && (
                    <button
                      type="button"
                      disabled={busyUid === user.uid}
                      onClick={() => {
                        setRejectTarget(user);
                        setRejectReason(user.rejectionReason || '');
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E85D4A]/10 text-[#E85D4A] border border-[#E85D4A]/25 text-xs font-semibold hover:bg-[#E85D4A]/20 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      {t.admin.rejectBtn}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-xl space-y-4">
            <h2 className="font-display text-xl font-bold text-[#08324A]">
              {t.admin.rejectModalTitle}: {rejectTarget.fullName}
            </h2>
            <div className="space-y-1.5">
              <label htmlFor="reject-reason" className="block text-sm font-medium text-[#08324A]">
                {t.admin.rejectReasonLabel}
              </label>
              <textarea
                id="reject-reason"
                rows={3}
                required
                maxLength={500}
                placeholder={t.admin.rejectReasonPlaceholder}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
              />
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReason('');
                }}
                className="px-4 py-2 rounded-xl border border-[#08324A]/20 text-xs font-semibold text-[#08324A] cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={rejectReason.trim().length < 3 || busyUid === rejectTarget.uid}
                onClick={() =>
                  handleStatusChange(rejectTarget.uid, 'recusado', rejectReason.trim())
                }
                className="px-4 py-2 rounded-xl bg-[#E85D4A] text-white text-xs font-semibold hover:bg-[#cf4c3a] disabled:opacity-50 cursor-pointer"
              >
                {t.admin.confirmReject}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
