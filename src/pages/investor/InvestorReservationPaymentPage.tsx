import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Landmark,
  MessageCircle,
  XCircle,
} from 'lucide-react';
import type { Cycle, GlobalSettings, Reservation, Tank } from '@/src/types';
import { DEFAULT_GLOBAL_SETTINGS } from '@/src/data/farmConfig';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { subscribeReservationById } from '@/src/services/firebase/quotas';
import { getCycle } from '@/src/services/firebase/cycles';
import { getTank } from '@/src/services/firebase/tanks';
import { getGlobalSettings } from '@/src/services/firebase/settings';
import { exportQuotaReceiptPdf } from '@/src/utils/pdfExport';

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
  const { firebaseUser: user, profile } = useAuth();
  const { t } = useI18n();

  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [cycle, setCycle] = useState<Cycle | null>(null);
  const [tank, setTank] = useState<Tank | null>(null);
  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_GLOBAL_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let active = true;
    getGlobalSettings()
      .then((g) => {
        if (active) setSettings(g);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!reservationId) return;
    let active = true;
    setLoading(true);
    setErrorMsg(null);

    const unsubscribe = subscribeReservationById(
      reservationId,
      (res) => {
        if (!active) return;
        setReservation(res);
        setLoading(false);
        if (res) {
          Promise.all([getCycle(res.cycleId), getTank(res.tankId)])
            .then(([c, tk]) => {
              if (active) {
                setCycle(c);
                setTank(tk);
              }
            })
            .catch(() => {});
        }
      },
      () => {
        if (active) {
          setErrorMsg(t.common.genericError);
          setLoading(false);
        }
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [reservationId, t.common.genericError]);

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
  const safeCheckoutUrl =
    reservation.checkoutUrl && reservation.checkoutUrl.startsWith('https://')
      ? reservation.checkoutUrl
      : null;

  const displayedRate = reservation.rateUsed ?? settings.usdToPyg;
  const displayedPyg =
    typeof reservation.amountPyg === 'number' && reservation.amountPyg > 0
      ? Math.round(reservation.amountPyg)
      : Math.round(reservation.amountUsd * displayedRate);

  const renderStatusTitle = () => {
    if (reservation.status === 'confirmada') return t.phase2.investorInvest.confirmedTitle;
    if (reservation.status === 'aguardando_pagamento' && !isExpired) {
      return t.phase2.investorInvest.awaitingPaymentTitle;
    }
    if (isExpired) return t.phase2.investorInvest.expiredLabel;
    if (reservation.status === 'recusada') return t.phase2.investorInvest.notApprovedTitle;
    if (reservation.status === 'divergente') return t.phase2.investorInvest.divergentTitle;
    if (reservation.status === 'pago_sem_cota') return t.phase2.investorInvest.paidNoQuotaTitle;
    return t.phase2.reservationStatus[reservation.status];
  };

  const badgeTone = () => {
    if (reservation.status === 'confirmada') return 'bg-[#2BB673]/15 text-[#2BB673]';
    if (
      isExpired ||
      reservation.status === 'recusada' ||
      reservation.status === 'divergente' ||
      reservation.status === 'pago_sem_cota'
    ) {
      return 'bg-[#E85D4A]/15 text-[#E85D4A]';
    }
    return 'bg-[#FFF6E6] text-[#F28C28]';
  };

  const handleDownloadReceipt = () => {
    exportQuotaReceiptPdf({
      reservation,
      investorName: profile?.fullName || user?.displayName || 'Investidor',
      investorEmail: profile?.email || user?.email || '',
      cycleName: cycle?.name || reservation.cycleId,
      tankName: tank?.name || reservation.tankId,
    });
  };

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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${badgeTone()}`}>
              {reservation.status === 'confirmada' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : isExpired ||
                reservation.status === 'recusada' ||
                reservation.status === 'divergente' ||
                reservation.status === 'pago_sem_cota' ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : (
                <Clock className="w-3.5 h-3.5" />
              )}
              {isExpired
                ? t.phase2.investorInvest.expiredLabel
                : t.phase2.reservationStatus[reservation.status]}
            </span>
            <h1 className="font-display text-2xl font-bold text-[#08324A] mt-2">
              {renderStatusTitle()}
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

        {errorMsg && (
          <div className="rounded-2xl bg-[#E85D4A]/10 border border-[#E85D4A]/30 p-4 text-sm text-[#E85D4A]">
            {errorMsg}
          </div>
        )}

        {/* Confirmed state */}
        {reservation.status === 'confirmada' && (
          <div className="rounded-2xl bg-[#2BB673]/10 border border-[#2BB673]/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#2BB673] shrink-0 mt-0.5" />
              <div className="text-sm text-[#08324A] space-y-1">
                <p className="font-bold text-base">{t.phase2.investorInvest.confirmedTitle}</p>
                <p className="text-xs text-[#08324A]/75">
                  {reservation.quotas} cotas · {cycle?.name || reservation.cycleId}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadReceipt}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] transition-colors cursor-pointer shrink-0"
            >
              <Download className="w-4 h-4" />
              {t.phase2.investorInvest.downloadReceiptBtn}
            </button>
          </div>
        )}

        {/* Awaiting Pagopar checkout */}
        {reservation.status === 'aguardando_pagamento' && !isExpired && (
          <div className="rounded-2xl border border-[#F28C28]/35 bg-[#FFF6E6]/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CreditCard className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
              <div className="text-sm text-[#08324A] space-y-1">
                <p className="font-bold">{t.phase2.investorInvest.awaitingPaymentTitle}</p>
                <p className="text-xs text-[#08324A]/75">
                  {t.phase2.investorInvest.awaitingPaymentSubtitle}
                </p>
              </div>
            </div>
            {safeCheckoutUrl && (
              <a
                href={safeCheckoutUrl}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] transition-colors shrink-0"
              >
                {t.phase2.investorInvest.payWithPagoparBtn}
                <ExternalLink className="w-4 h-4" />
              </a>
            )}
          </div>
        )}

        {/* Refused / Divergent / Paid without quota banners */}
        {reservation.status === 'recusada' && (
          <div className="rounded-2xl bg-[#E85D4A]/10 border border-[#E85D4A]/30 p-4 flex items-start gap-3">
            <XCircle className="w-5 h-5 text-[#E85D4A] shrink-0 mt-0.5" />
            <div className="text-sm text-[#08324A]">
              <p className="font-semibold text-[#E85D4A]">
                {t.phase2.investorInvest.notApprovedTitle}
              </p>
              {reservation.rejectReason && <p className="mt-1">{reservation.rejectReason}</p>}
            </div>
          </div>
        )}

        {(reservation.status === 'divergente' || reservation.status === 'pago_sem_cota') && (
          <div className="rounded-2xl bg-[#E85D4A]/10 border border-[#E85D4A]/30 p-4 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#E85D4A] shrink-0 mt-0.5" />
            <div className="text-sm text-[#08324A] space-y-1">
              <p className="font-semibold text-[#E85D4A]">
                {reservation.status === 'divergente'
                  ? t.phase2.investorInvest.divergentTitle
                  : t.phase2.investorInvest.paidNoQuotaTitle}
              </p>
              {reservation.rejectReason && (
                <p className="text-xs text-[#08324A]/80">{reservation.rejectReason}</p>
              )}
            </div>
          </div>
        )}

        {/* Amount & FX Details */}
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
            <p className="font-semibold text-[#08324A] text-sm">
              Gs {displayedPyg.toLocaleString('es-PY')}
            </p>
            <p>1 USD = Gs {displayedRate.toLocaleString('es-PY')}</p>
            <p>
              ≈ R$ {(reservation.amountUsd * settings.usdToBrl).toFixed(2)}
            </p>
          </div>
        </div>

        {/* Pagopar reference details */}
        {(reservation.providerOrderHash || reservation.providerPaymentId) && (
          <div className="rounded-2xl border border-[#0E7C86]/12 bg-white p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="block text-[#08324A]/60">Gateway</span>
              <strong className="text-[#08324A] uppercase">
                {reservation.provider || 'pagopar'} ({reservation.providerMode || 'sandbox'})
              </strong>
            </div>
            {reservation.providerPaymentId && (
              <div>
                <span className="block text-[#08324A]/60">Pedido Pagopar Nº</span>
                <strong className="text-[#08324A] tabular-nums">
                  {reservation.providerPaymentId}
                </strong>
              </div>
            )}
            {reservation.providerOrderHash && (
              <div className="min-w-0">
                <span className="block text-[#08324A]/60">Hash</span>
                <strong className="text-[#08324A] truncate block font-mono">
                  {reservation.providerOrderHash}
                </strong>
              </div>
            )}
          </div>
        )}

        {/* Secondary bank instructions for exceptional cases */}
        {settings.bankInstructions && (
          <details className="rounded-2xl border border-[#0E7C86]/15 p-4 text-xs text-[#08324A]/80">
            <summary className="cursor-pointer font-semibold text-[#08324A] flex items-center gap-2">
              <Landmark className="w-4 h-4 text-[#0E7C86]" />
              <span>{t.phase2.investorInvest.bankInstructionsTitle}</span>
            </summary>
            <p className="mt-3 whitespace-pre-wrap leading-relaxed bg-[#F5FAFA] p-3.5 rounded-xl">
              {settings.bankInstructions}
            </p>
          </details>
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
