import React, { useEffect, useState } from 'react';
import { Check, X, Eye, Clock, FileText, ExternalLink, MessageCircle } from 'lucide-react';
import type { Cycle, Reservation, ReservationStatus, Tank, UserProfile } from '@/src/types';
import { useI18n } from '@/src/i18n';
import { listUsersForAdmin } from '@/src/services/firebase/users';
import { listCycles } from '@/src/services/firebase/cycles';
import { listTanks } from '@/src/services/firebase/tanks';
import {
  confirmReservationByAdmin,
  expireOverdueReservationsForAdmin,
  listAllReservationsForAdmin,
  rejectReservationByAdmin,
} from '@/src/services/firebase/quotas';

export function AdminReservationsPage() {
  const { t } = useI18n();
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [usersMap, setUsersMap] = useState<Record<string, UserProfile>>({});
  const [cyclesMap, setCyclesMap] = useState<Record<string, Cycle>>({});
  const [tanksMap, setTanksMap] = useState<Record<string, Tank>>({});
  const [filter, setFilter] = useState<'all' | ReservationStatus>('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expiredNotice, setExpiredNotice] = useState<number>(0);
  const [proofModal, setProofModal] = useState<Reservation | null>(null);
  const [rejectModal, setRejectModal] = useState<Reservation | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const expired = await expireOverdueReservationsForAdmin();
      if (expired > 0) setExpiredNotice(expired);

      const [resList, usersList, cyclesList, tanksList] = await Promise.all([
        listAllReservationsForAdmin(),
        listUsersForAdmin(),
        listCycles(),
        listTanks(),
      ]);

      setReservations(resList);
      setUsersMap(Object.fromEntries(usersList.map((u) => [u.uid, u])));
      setCyclesMap(Object.fromEntries(cyclesList.filter((c) => c.id).map((c) => [c.id!, c])));
      setTanksMap(Object.fromEntries(tanksList.filter((tk) => tk.id).map((tk) => [tk.id!, tk])));
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleConfirm = async (id: string) => {
    setBusyId(id);
    setErrorMsg(null);
    try {
      await confirmReservationByAdmin(id);
      await loadAll();
    } catch (err) {
      if (err instanceof Error && err.message === 'QUOTA_LIMIT_EXCEEDED') {
        setErrorMsg(t.phase2.adminReservations.quotaLimitExceededError);
      } else {
        setErrorMsg(t.common.genericError);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async () => {
    if (!rejectModal?.id || rejectReason.trim().length < 3) return;
    setBusyId(rejectModal.id);
    setErrorMsg(null);
    try {
      await rejectReservationByAdmin(rejectModal.id, rejectReason);
      setRejectModal(null);
      setRejectReason('');
      await loadAll();
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusyId(null);
    }
  };

  const filtered = reservations.filter((r) => (filter === 'all' ? true : r.status === filter));

  const statusTone = (status: ReservationStatus) => {
    if (status === 'confirmada') return 'text-[#2BB673]';
    if (status === 'comprovante_enviado') return 'text-[#0E7C86]';
    if (status === 'aguardando_pagamento') return 'text-[#F28C28]';
    return 'text-[#E85D4A]';
  };

  const isPdfUrl = (url?: string, name?: string) => {
    const target = `${url || ''} ${name || ''}`.toLowerCase();
    return target.includes('.pdf') || target.includes('application/pdf');
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
          {t.phase2.adminReservations.title}
        </h1>
        <p className="text-sm text-[#08324A]/70">{t.phase2.adminReservations.subtitle}</p>
      </div>

      {expiredNotice > 0 && (
        <div className="p-3.5 rounded-xl bg-[#FFF6E6] border border-[#F28C28]/30 text-xs text-[#08324A] flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#F28C28]" />
          <span>
            {t.phase2.adminReservations.expireCheck} ({expiredNotice})
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
          {errorMsg}
        </div>
      )}

      {/* Filters */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white border border-[#0E7C86]/15">
        {(
          [
            'all',
            'comprovante_enviado',
            'aguardando_pagamento',
            'confirmada',
            'recusada',
            'expirada',
          ] as const
        ).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              filter === s ? 'bg-[#08324A] text-white' : 'text-[#08324A]/70 hover:text-[#08324A]'
            }`}
          >
            {s === 'all' ? t.phase2.adminTanks.filterAll : t.phase2.reservationStatus[s]}
          </button>
        ))}
      </div>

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
          {filtered.map((res) => {
            const investor = usersMap[res.userId];
            const cycle = cyclesMap[res.cycleId];
            const tank = tanksMap[res.tankId];
            const isActionable =
              res.status === 'aguardando_pagamento' || res.status === 'comprovante_enviado';
            const cleanWa = investor?.whatsapp?.replace(/\D/g, '') || '';

            return (
              <div
                key={res.id}
                className="bg-white rounded-3xl p-6 shadow-sm border border-[#0E7C86]/12 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
              >
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    <span className={`font-bold ${statusTone(res.status)}`}>
                      {t.phase2.reservationStatus[res.status]}
                    </span>
                    <span className="text-[#08324A]/40">·</span>
                    <span className="text-[#08324A]/70 tabular-nums">
                      {res.quotas} cotas · US$ {res.amountUsd.toLocaleString('pt-BR')}
                    </span>
                    {res.expiresAt && isActionable && (
                      <>
                        <span className="text-[#08324A]/40">·</span>
                        <span className="text-[#08324A]/60 tabular-nums">
                          {t.phase2.adminReservations.expiresAt}:{' '}
                          {res.expiresAt.toDate().toLocaleString('pt-BR')}
                        </span>
                      </>
                    )}
                  </div>

                  <h2 className="font-display text-base font-bold text-[#08324A]">
                    {investor?.fullName || res.userId}
                  </h2>
                  <p className="text-xs text-[#08324A]/75">
                    {cycle?.name || res.cycleId} · {tank?.name || res.tankId}
                  </p>
                  {investor?.email && (
                    <p className="text-xs text-[#08324A]/60">
                      {investor.email} · {investor.whatsapp}
                    </p>
                  )}
                  {res.rejectReason && (
                    <p className="text-xs text-[#E85D4A]">
                      {t.phase2.adminReservations.rejectReason}: {res.rejectReason}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {res.proofUrl ? (
                    <button
                      type="button"
                      onClick={() => setProofModal(res)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0E7C86]/30 text-xs font-semibold text-[#0E7C86] hover:bg-[#0E7C86]/5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {t.phase2.adminReservations.viewProof}
                    </button>
                  ) : (
                    <span className="text-xs text-[#08324A]/45 px-2">
                      {t.phase2.adminReservations.noProof}
                    </span>
                  )}

                  {cleanWa && (
                    <a
                      href={`https://wa.me/${cleanWa}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#2BB673]/30 text-xs font-semibold text-[#2BB673] hover:bg-[#2BB673]/5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      {t.phase2.adminReservations.notifyWhatsApp}
                    </a>
                  )}

                  {isActionable && res.id && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === res.id}
                        onClick={() => handleConfirm(res.id!)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2BB673] text-white text-xs font-semibold hover:bg-[#239c61] disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {t.phase2.adminReservations.confirm}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === res.id}
                        onClick={() => {
                          setRejectModal(res);
                          setRejectReason('');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E85D4A]/10 text-[#E85D4A] text-xs font-semibold hover:bg-[#E85D4A]/20 disabled:opacity-50 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        {t.phase2.adminReservations.reject}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Proof Viewer Modal */}
      {proofModal && proofModal.proofUrl && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#0E7C86]" />
                <h2 className="font-display text-lg font-bold text-[#08324A]">
                  {t.phase2.adminReservations.proof}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setProofModal(null)}
                className="p-2 rounded-xl text-[#08324A]/60 hover:bg-[#F5FAFA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl overflow-hidden border border-[#0E7C86]/15 bg-[#F5FAFA] max-h-[65vh] flex items-center justify-center">
              {isPdfUrl(proofModal.proofUrl, proofModal.proofFileName) ? (
                <iframe
                  title="Comprovante PDF"
                  src={proofModal.proofUrl}
                  className="w-full h-[60vh]"
                />
              ) : (
                <img
                  src={proofModal.proofUrl}
                  alt="Comprovante de pagamento"
                  referrerPolicy="no-referrer"
                  className="max-h-[60vh] w-auto object-contain"
                />
              )}
            </div>

            <div className="flex justify-end">
              <a
                href={proofModal.proofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#08324A] text-white text-xs font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Abrir arquivo
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 bg-[#08324A]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h2 className="font-display text-lg font-bold text-[#08324A]">
              {t.phase2.adminReservations.rejectTitle}
            </h2>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.phase2.adminReservations.rejectReason}
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="px-4 py-2 rounded-xl border border-[#08324A]/20 text-xs font-semibold cursor-pointer"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={rejectReason.trim().length < 3 || busyId === rejectModal.id}
                onClick={handleReject}
                className="px-4 py-2 rounded-xl bg-[#E85D4A] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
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
