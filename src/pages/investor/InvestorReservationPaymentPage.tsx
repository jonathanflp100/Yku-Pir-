import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Landmark,
  MessageCircle,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import type { Cycle, GlobalSettings, Reservation, Tank } from '@/src/types';
import { DEFAULT_GLOBAL_SETTINGS } from '@/src/data/phase2Demo';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { getReservationById, uploadProofAndSubmit } from '@/src/services/firebase/quotas';
import { getCycle } from '@/src/services/firebase/cycles';
import { getTank } from '@/src/services/firebase/tanks';
import { getGlobalSettings } from '@/src/services/firebase/settings';

function formatCountdown(msRemaining: number) {
  if (msRemaining <= 0) return '00:00:00';
  const totalSec = Math.floor(msRemaining / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export function InvestorReservationPaymentPage() {
  const { reservationId } = useParams<{ reservationId: string }>();
  const { firebaseUser: user } = useAuth();
  const { t } = useI18n();

  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [cycle, setCycle] = useState<Cycle | null>(null);
  const [tank, setTank] = useState<Tank | null>(null);
  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_GLOBAL_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [proofSentBanner, setProofSentBanner] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!reservationId) return;
    let active = true;
    setLoading(true);
    Promise.all([getReservationById(reservationId), getGlobalSettings()])
      .then(async ([res, g]) => {
        if (!active) return;
        setSettings(g);
        setReservation(res);
        if (res) {
          const [c, tk] = await Promise.all([getCycle(res.cycleId), getTank(res.tankId)]);
          if (active) {
            setCycle(c);
            setTank(tk);
          }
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
  }, [reservationId, t.common.genericError]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !reservation?.id || !user) return;
    setUploading(true);
    setErrorMsg(null);
    try {
      const url = await uploadProofAndSubmit(reservation.id, user.uid, file);
      setReservation((prev) =>
        prev
          ? {
              ...prev,
              status: 'comprovante_enviado',
              proofUrl: url,
              proofFileName: file.name,
            }
          : prev
      );
      setProofSentBanner(true);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-[#0E7C86]/12 text-sm text-[#08324A]/65">
        {t.common.loading}
      </div>
    );
  }

  if (!reservation) {
    return (
      <div className="bg-white rounded-3xl p-8 border border-[#0E7C86]/12 space-y-4">
        <p className="text-sm text-[#08324A]">{t.common.noResults}</p>
        <Link
          to="/investidor/meus-investimentos"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#0E7C86]"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.common.back}
        </Link>
      </div>
    );
  }

  const expiresMs = reservation.expiresAt ? reservation.expiresAt.toMillis() : 0;
  const remainingMs = expiresMs - nowMs;
  const isExpired =
    reservation.status === 'expirada' ||
    (reservation.status === 'aguardando_pagamento' && expiresMs > 0 && remainingMs <= 0);

  const whatsappDigits = settings.whatsapp.replace(/[^0-9]/g, '');

  return (
    <div className="space-y-6">
      <Link
        to="/investidor/meus-investimentos"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0E7C86] hover:underline"
      >
        <ArrowLeft className="w-4 h-4" />
        {t.investor.nav.myInvestments}
      </Link>

      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#0E7C86]/12 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#FFF6E6] text-[#F28C28]">
              <Clock className="w-3.5 h-3.5" />
              {isExpired
                ? t.phase2.investorInvest.expiredLabel
                : t.phase2.reservationStatus[reservation.status]}
            </span>
            <h1 className="font-display text-2xl font-bold text-[#08324A] mt-2">
              {reservation.status === 'aguardando_pagamento' && !isExpired
                ? t.phase2.investorInvest.awaitingPaymentTitle
                : t.phase2.reservationStatus[reservation.status]}
            </h1>
            <p className="text-sm text-[#08324A]/70 mt-1">
              {cycle?.name || reservation.cycleId} · {tank?.name || reservation.tankId}
            </p>
          </div>

          {reservation.status === 'aguardando_pagamento' && (
            <div className="rounded-2xl bg-[#08324A] text-white px-5 py-3.5 text-center shrink-0">
              <span className="block text-[11px] text-[#3EC1C9] font-medium">
                {t.phase2.investorInvest.expiresIn}
              </span>
              <span className="font-display text-2xl font-bold tabular-nums">
                {isExpired ? '00:00:00' : formatCountdown(remainingMs)}
              </span>
            </div>
          )}
        </div>

        {proofSentBanner && (
          <div className="rounded-2xl bg-[#2BB673]/10 border border-[#2BB673]/30 p-4 flex items-center gap-3 text-sm text-[#08324A]">
            <CheckCircle2 className="w-5 h-5 text-[#2BB673] shrink-0" />
            <span>{t.phase2.investorInvest.proofSentSuccess}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl bg-[#E85D4A]/10 border border-[#E85D4A]/30 p-4 text-sm text-[#E85D4A]">
            {errorMsg}
          </div>
        )}

        {reservation.status === 'recusada' && reservation.rejectReason && (
          <div className="rounded-2xl bg-[#E85D4A]/10 border border-[#E85D4A]/30 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#E85D4A] shrink-0 mt-0.5" />
            <div className="text-sm text-[#08324A]">
              <p className="font-semibold text-[#E85D4A]">
                {t.phase2.adminReservations.rejectReason}
              </p>
              <p>{reservation.rejectReason}</p>
            </div>
          </div>
        )}

        {/* Amount Due */}
        <div className="rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#08324A]/65">
              {t.phase2.investorInvest.amountDue} ({reservation.quotas} cotas)
            </p>
            <p className="font-display text-3xl font-bold text-[#08324A] tabular-nums mt-1">
              US$ {reservation.amountUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })}
            </p>
          </div>
          <div className="text-xs text-[#08324A]/70 space-y-1 sm:text-right tabular-nums">
            <p>{t.phase2.investorInvest.approxRates}:</p>
            <p className="font-semibold text-[#08324A]">
              Gs {Math.round(reservation.amountUsd * settings.usdToPyg).toLocaleString('es-PY')}
            </p>
            <p className="font-semibold text-[#08324A]">
              R$ {(reservation.amountUsd * settings.usdToBrl).toFixed(2)}
            </p>
          </div>
        </div>

        {/* Bank Instructions */}
        <div className="rounded-2xl border border-[#0E7C86]/15 p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#08324A]">
            <Landmark className="w-4 h-4 text-[#0E7C86]" />
            <span>{t.phase2.investorInvest.bankInstructionsTitle}</span>
          </div>
          <p className="text-sm text-[#08324A]/85 whitespace-pre-wrap leading-relaxed bg-[#F5FAFA] p-4 rounded-xl">
            {settings.bankInstructions}
          </p>
        </div>

        {/* Upload Proof or Existing Proof */}
        {reservation.status === 'aguardando_pagamento' && !isExpired && (
          <div className="rounded-2xl border border-dashed border-[#0E7C86]/35 bg-[#F5FAFA]/60 p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-[#08324A]">
              {t.phase2.investorInvest.uploadProofTitle}
            </h2>
            <label className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] transition-colors cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>
                {uploading ? t.common.saving : t.phase2.investorInvest.uploadProofBtn}
              </span>
              <input
                type="file"
                accept="image/*,.pdf"
                disabled={uploading}
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>
        )}

        {reservation.proofUrl && (
          <div className="rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/12 p-4 flex items-center justify-between gap-4">
            <div className="text-sm text-[#08324A]">
              <p className="font-semibold">{t.phase2.adminReservations.proof}</p>
              <p className="text-xs text-[#08324A]/65 truncate max-w-xs">
                {reservation.proofFileName || reservation.id}
              </p>
            </div>
            <a
              href={reservation.proofUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E7C86] text-white text-xs font-semibold hover:bg-[#08324A] transition-colors"
            >
              {t.phase2.adminReservations.viewProof}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {whatsappDigits && (
          <div className="pt-2 flex justify-end">
            <a
              href={`https://wa.me/${whatsappDigits}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#2BB673] hover:underline"
            >
              <MessageCircle className="w-4 h-4" />
              {t.common.whatsappLabel}
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
