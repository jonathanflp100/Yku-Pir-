import React, { useState } from 'react';
import { Mail, MapPin, Phone, CheckCircle2, Send } from 'lucide-react';
import { FARM_CONFIG } from '@/src/data/farmConfig';
import { useI18n } from '@/src/i18n';
import { createLead } from '@/src/services/firebase/publicData';
import { WaveDivider } from '@/src/components/WaveDivider';

export function ContactPage() {
  const { t, lang } = useI18n();
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (name.trim().length < 2 || whatsapp.trim().length < 6 || message.trim().length < 5) {
      setErrorMsg(t.common.requiredField);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg(t.common.invalidEmail);
      return;
    }

    setSubmitting(true);
    try {
      await createLead({
        name,
        whatsapp,
        email,
        message,
        language: lang,
      });
      setSubmitted(true);
      setName('');
      setWhatsapp('');
      setEmail('');
      setMessage('');
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F5FAFA]">
      <section className="bg-[#08324A] text-white pt-14 pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-balance">
            {t.contact.pageTitle}
          </h1>
          <p className="text-base sm:text-lg text-white/80 max-w-3xl leading-relaxed">
            {t.contact.pageSubtitle}
          </p>
        </div>
      </section>
      <WaveDivider fillColor="#F5FAFA" bgColor="#08324A" />

      <section className="py-12 sm:py-16 pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Form */}
          <div className="lg:col-span-7 bg-white rounded-3xl p-7 sm:p-10 shadow-sm border border-[#0E7C86]/12">
            {submitted ? (
              <div className="py-10 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-[#2BB673]/12 text-[#2BB673] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h2 className="font-display text-2xl font-bold text-[#08324A]">
                  {t.contact.successTitle}
                </h2>
                <p className="text-base text-[#08324A]/75 max-w-md mx-auto">
                  {t.contact.successText}
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-2 px-5 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm font-semibold text-[#0E7C86] hover:bg-[#0E7C86]/5 cursor-pointer"
                >
                  {t.contact.formTitle}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                <h2 className="font-display text-2xl font-bold text-[#08324A]">
                  {t.contact.formTitle}
                </h2>

                {errorMsg && (
                  <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
                    {errorMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="contact-name" className="block text-sm font-medium text-[#08324A]">
                      {t.contact.nameLabel}
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      maxLength={120}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="contact-whatsapp" className="block text-sm font-medium text-[#08324A]">
                      {t.contact.whatsappLabel}
                    </label>
                    <input
                      id="contact-whatsapp"
                      type="tel"
                      required
                      maxLength={30}
                      placeholder="+595 981 000 000"
                      value={whatsapp}
                      onChange={(e) => setWhatsapp(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contact-email" className="block text-sm font-medium text-[#08324A]">
                    {t.contact.emailLabel}
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="contact-message" className="block text-sm font-medium text-[#08324A]">
                    {t.contact.messageLabel}
                  </label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    required
                    maxLength={2000}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#F28C28] text-white font-semibold text-sm hover:bg-[#dc7a1a] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? t.common.saving : t.contact.submitButton}
                </button>
              </form>
            )}
          </div>

          {/* Direct Channels */}
          <div className="lg:col-span-5 bg-[#08324A] text-white rounded-3xl p-7 sm:p-9 space-y-6">
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-bold">{t.contact.directTitle}</h2>
              <p className="text-sm text-white/80 leading-relaxed">{t.contact.directSubtitle}</p>
            </div>

            <div className="space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[#3EC1C9] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-white">{FARM_CONFIG.companyName}</p>
                  <p className="text-white/75">
                    {lang === 'es' ? FARM_CONFIG.regionEs : FARM_CONFIG.regionPt}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <Phone className="w-5 h-5 text-[#3EC1C9] shrink-0" />
                <a
                  href={`https://wa.me/${FARM_CONFIG.contact.whatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-white/90 hover:text-[#3EC1C9] tabular-nums"
                >
                  {FARM_CONFIG.contact.whatsappDisplay}
                </a>
              </div>

              <div className="flex items-center gap-3">
                <Mail className="w-5 h-5 text-[#3EC1C9] shrink-0" />
                <a
                  href={`mailto:${FARM_CONFIG.contact.email}`}
                  className="text-white/90 hover:text-[#3EC1C9]"
                >
                  {FARM_CONFIG.contact.email}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
