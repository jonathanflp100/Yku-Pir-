import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, CheckCircle2, LogOut } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import type { DocumentType } from '@/src/types';
import { createUserProfile, uploadUserAvatar } from '@/src/services/firebase/users';
import { Logo } from '@/src/components/Logo';

export function CompleteProfilePage() {
  const { firebaseUser, profile, profileLoading, logout, refreshProfile } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [documentType, setDocumentType] = useState<DocumentType>('CPF');
  const [documentNumber, setDocumentNumber] = useState('');
  const [country, setCountry] = useState('Paraguai');
  const [city, setCity] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [payoutDetails, setPayoutDetails] = useState('');
  const [photoURL, setPhotoURL] = useState(firebaseUser?.photoURL || '');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!profileLoading && profile) {
      navigate(profile.role === 'admin' ? '/admin' : '/investidor', { replace: true });
    }
  }, [profile, profileLoading, navigate]);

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
      await createUserProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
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
      navigate('/investidor', { replace: true });
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5FAFA] py-10 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Logo size="md" variant="dark" />
          <button
            type="button"
            onClick={() => logout()}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#08324A]/70 hover:text-[#E85D4A] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {t.common.logout}
          </button>
        </div>

        <div className="bg-white rounded-3xl p-7 sm:p-10 shadow-sm border border-[#0E7C86]/12 space-y-6">
          <div className="space-y-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
              {t.onboarding.title}
            </h1>
            <p className="text-sm sm:text-base text-[#08324A]/75 leading-relaxed">
              {t.onboarding.subtitle}
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {/* Avatar */}
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl overflow-hidden bg-[#0E7C86]/10 border border-[#0E7C86]/20 flex items-center justify-center shrink-0">
                {photoURL ? (
                  <img
                    src={photoURL}
                    alt={fullName || 'Avatar'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-display text-xl font-bold text-[#0E7C86]">
                    {(fullName || firebaseUser?.email || 'Y').slice(0, 1).toUpperCase()}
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

            <div className="space-y-1.5">
              <label htmlFor="ob-name" className="block text-sm font-medium text-[#08324A]">
                {t.onboarding.fullName}
              </label>
              <input
                id="ob-name"
                type="text"
                required
                maxLength={120}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="ob-doc-type" className="block text-sm font-medium text-[#08324A]">
                  {t.onboarding.documentType}
                </label>
                <select
                  id="ob-doc-type"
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
                <label htmlFor="ob-doc-num" className="block text-sm font-medium text-[#08324A]">
                  {t.onboarding.documentNumber}
                </label>
                <input
                  id="ob-doc-num"
                  type="text"
                  required
                  maxLength={40}
                  value={documentNumber}
                  onChange={(e) => setDocumentNumber(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86] tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="ob-country" className="block text-sm font-medium text-[#08324A]">
                  {t.onboarding.country}
                </label>
                <input
                  id="ob-country"
                  type="text"
                  required
                  maxLength={80}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ob-city" className="block text-sm font-medium text-[#08324A]">
                  {t.onboarding.city}
                </label>
                <input
                  id="ob-city"
                  type="text"
                  required
                  maxLength={100}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ob-whatsapp" className="block text-sm font-medium text-[#08324A]">
                {t.onboarding.whatsapp}
              </label>
              <input
                id="ob-whatsapp"
                type="tel"
                required
                maxLength={30}
                placeholder="+595 981 000 000"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ob-payout" className="block text-sm font-medium text-[#08324A]">
                {t.onboarding.payoutDetails}
              </label>
              <textarea
                id="ob-payout"
                rows={3}
                required
                maxLength={400}
                placeholder={t.onboarding.payoutPlaceholder}
                value={payoutDetails}
                onChange={(e) => setPayoutDetails(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
              />
            </div>

            <button
              type="submit"
              disabled={saving || uploadingPhoto}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-2xl bg-[#F28C28] text-white font-semibold text-sm hover:bg-[#dc7a1a] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? t.common.saving : t.onboarding.submit}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
