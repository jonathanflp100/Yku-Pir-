import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Camera, CheckCircle2, MapPin, Save, Users } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import type { DocumentType, Tank, VisitBooking } from '@/src/types';
import { updateUserProfile, uploadUserAvatar } from '@/src/services/firebase/users';
import { listMyVisits } from '@/src/services/firebase/visits';
import { listPublicTanks } from '@/src/services/firebase/tanks';

export function InvestorProfilePage() {
  const { firebaseUser, profile, refreshProfile } = useAuth();
  const { t, lang } = useI18n();

  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [documentType, setDocumentType] = useState<DocumentType>(profile?.documentType || 'CPF');
  const [documentNumber, setDocumentNumber] = useState(profile?.documentNumber || '');
  const [country, setCountry] = useState(profile?.country || '');
  const [city, setCity] = useState(profile?.city || '');
  const [whatsapp, setWhatsapp] = useState(profile?.whatsapp || '');
  const [payoutDetails, setPayoutDetails] = useState(profile?.payoutDetails || '');
  const [photoURL, setPhotoURL] = useState(profile?.photoURL || '');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [myVisits, setMyVisits] = useState<VisitBooking[]>([]);
  const [tanksMap, setTanksMap] = useState<Record<string, Tank>>({});
  const [loadingVisits, setLoadingVisits] = useState(true);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.fullName || '');
    setDocumentType(profile.documentType || 'CPF');
    setDocumentNumber(profile.documentNumber || '');
    setCountry(profile.country || '');
    setCity(profile.city || '');
    setWhatsapp(profile.whatsapp || '');
    setPayoutDetails(profile.payoutDetails || '');
    setPhotoURL(profile.photoURL || '');
  }, [profile]);

  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;
    Promise.all([listMyVisits(firebaseUser.uid), listPublicTanks()])
      .then(([vList, tList]) => {
        if (!active) return;
        setMyVisits(vList);
        setTanksMap(Object.fromEntries(tList.filter((tk) => tk.id).map((tk) => [tk.id!, tk])));
      })
      .finally(() => {
        if (active) setLoadingVisits(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseUser]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !firebaseUser) return;
    setUploadingPhoto(true);
    setErrorMsg(null);
    try {
      const url = await uploadUserAvatar(firebaseUser.uid, file);
      setPhotoURL(url);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setErrorMsg(null);
    setSavedMsg(null);

    if (
      fullName.trim().length < 2 ||
      documentNumber.trim().length < 4 ||
      country.trim().length < 2 ||
      city.trim().length < 2 ||
      whatsapp.trim().length < 6 ||
      payoutDetails.trim().length < 4
    ) {
      setErrorMsg(t.common.requiredField);
      return;
    }

    setSaving(true);
    try {
      await updateUserProfile(firebaseUser.uid, {
        fullName,
        documentType,
        documentNumber,
        country,
        city,
        whatsapp,
        payoutDetails,
        photoURL,
        preferredLang: lang,
      });
      await refreshProfile();
      setSavedMsg(t.investor.profileSaved);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setSaving(false);
    }
  };

  const statusText =
    profile?.status === 'aprovado'
      ? t.investor.approvedBadge
      : profile?.status === 'recusado'
      ? t.investor.rejectedBadge
      : t.investor.pendingBadge;

  return (
    <div className="space-y-6">
    <div className="bg-white rounded-3xl p-6 sm:p-9 shadow-sm border border-[#0E7C86]/12 space-y-6">
      <div className="space-y-1.5 border-b border-[#0E7C86]/10 pb-5">
        <h1 className="font-display text-2xl font-bold text-[#08324A]">
          {t.investor.profileTitle}
        </h1>
        <p className="text-sm text-[#08324A]/70">{t.investor.profileSubtitle}</p>
      </div>

      {savedMsg && (
        <div className="p-3.5 rounded-xl bg-[#2BB673]/10 border border-[#2BB673]/25 text-sm text-[#2BB673] font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {/* Avatar & Readonly Meta */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#0E7C86]/10 border border-[#0E7C86]/20 flex items-center justify-center shrink-0">
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-display text-xl font-bold text-[#0E7C86]">
                  {(fullName || 'Y').slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>
            <div>
              <p className="text-sm font-medium text-[#08324A] mb-1">
                {t.onboarding.photoLabel}
              </p>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#0E7C86] hover:bg-[#0E7C86]/5 cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                {uploadingPhoto ? t.common.loading : t.onboarding.changePhoto}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="text-xs text-[#08324A]/65 space-y-1">
            <p>
              {t.investor.statusReadonly}: <strong className="text-[#08324A]">{statusText}</strong>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="prof-name" className="block text-sm font-medium text-[#08324A]">
              {t.onboarding.fullName}
            </label>
            <input
              id="prof-name"
              type="text"
              required
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="prof-email" className="block text-sm font-medium text-[#08324A]">
              {t.investor.emailReadonly}
            </label>
            <input
              id="prof-email"
              type="email"
              disabled
              value={profile?.email || firebaseUser?.email || ''}
              className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/15 bg-[#F5FAFA] text-sm text-[#08324A]/60 cursor-not-allowed"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="prof-doc-type" className="block text-sm font-medium text-[#08324A]">
              {t.onboarding.documentType}
            </label>
            <select
              id="prof-doc-type"
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value as DocumentType)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
            >
              <option value="CI">CI (Paraguay)</option>
              <option value="CPF">CPF (Brasil)</option>
              <option value="PASSPORT">Passaporte</option>
            </select>
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="prof-doc-num" className="block text-sm font-medium text-[#08324A]">
              {t.onboarding.documentNumber}
            </label>
            <input
              id="prof-doc-num"
              type="text"
              required
              maxLength={40}
              value={documentNumber}
              onChange={(e) => setDocumentNumber(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86] tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="prof-country" className="block text-sm font-medium text-[#08324A]">
              {t.onboarding.country}
            </label>
            <input
              id="prof-country"
              type="text"
              required
              maxLength={80}
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="prof-city" className="block text-sm font-medium text-[#08324A]">
              {t.onboarding.city}
            </label>
            <input
              id="prof-city"
              type="text"
              required
              maxLength={100}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="prof-whatsapp" className="block text-sm font-medium text-[#08324A]">
              {t.onboarding.whatsapp}
            </label>
            <input
              id="prof-whatsapp"
              type="tel"
              required
              maxLength={30}
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="prof-payout" className="block text-sm font-medium text-[#08324A]">
            {t.onboarding.payoutDetails}
          </label>
          <textarea
            id="prof-payout"
            rows={3}
            required
            maxLength={400}
            value={payoutDetails}
            onChange={(e) => setPayoutDetails(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
          />
        </div>

        <button
          type="submit"
          disabled={saving || uploadingPhoto}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#F28C28] text-white font-semibold text-sm hover:bg-[#dc7a1a] disabled:opacity-60 transition-colors cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving ? t.common.saving : t.common.save}
        </button>
      </form>
    </div>

    {/* Minhas visitas à fazenda */}
    <section className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-[#0E7C86]/12 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#0E7C86]/10 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#0E7C86]/10 text-[#0E7C86] flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4" />
          </div>
          <h2 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase5.visits.myVisitsTitle}
          </h2>
        </div>
        <Link
          to="/visita"
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#08324A] text-white text-xs font-semibold hover:bg-[#0E7C86] transition-colors shrink-0"
        >
          <Calendar className="w-3.5 h-3.5" />
          {t.nav.visit}
        </Link>
      </div>

      {loadingVisits ? (
        <p className="text-sm text-[#08324A]/65">{t.common.loading}</p>
      ) : myVisits.length === 0 ? (
        <p className="text-sm text-[#08324A]/65">{t.phase5.visits.noMyVisits}</p>
      ) : (
        <div className="space-y-4">
          {myVisits.map((visit) => {
            const prefix =
              visit.status === 'realizada'
                ? t.phase5.visits.visitedOnPrefix
                : t.phase5.visits.scheduledForPrefix;
            return (
              <div
                key={visit.id}
                className="rounded-2xl bg-[#F5FAFA] border border-[#0E7C86]/12 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="font-display text-sm font-bold text-[#08324A] tabular-nums">
                      {prefix} {visit.slotDate} · {visit.slotStartTime}–{visit.slotEndTime}
                    </p>
                    <p className="text-xs text-[#08324A]/70 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#0E7C86]" />
                      {visit.people} {visit.people === 1 ? 'pessoa' : 'pessoas'}
                      {visit.peopleNames?.length > 0 && ` (${visit.peopleNames.join(', ')})`}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      visit.status === 'realizada'
                        ? 'bg-[#2BB673]/15 text-[#2BB673]'
                        : visit.status === 'confirmada'
                        ? 'bg-[#0E7C86]/15 text-[#0E7C86]'
                        : visit.status === 'cancelada' || visit.status === 'nao_compareceu'
                        ? 'bg-[#E85D4A]/15 text-[#E85D4A]'
                        : 'bg-[#FFF6E6] text-[#F28C28]'
                    }`}
                  >
                    {t.phase5.visits.statuses[visit.status]}
                  </span>
                </div>

                {visit.interests && visit.interests.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {visit.interests.map((tid) => (
                      <span
                        key={tid}
                        className="text-[11px] px-2.5 py-0.5 rounded-lg bg-white border border-[#0E7C86]/15 text-[#08324A]/80"
                      >
                        {tanksMap[tid]?.name || tid}
                      </span>
                    ))}
                  </div>
                )}

                {visit.photos && visit.photos.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    {visit.photos.map((url, idx) => (
                      <a
                        key={`${visit.id}-p-${idx}`}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="aspect-[4/3] rounded-xl overflow-hidden bg-[#08324A] block border border-[#0E7C86]/15"
                      >
                        <img
                          src={url}
                          alt={`Visita ${visit.slotDate}`}
                          className="w-full h-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
    </div>
  );
}
