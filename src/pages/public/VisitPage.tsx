import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Download,
  ExternalLink,
  MapPin,
  MessageCircle,
  Users,
} from 'lucide-react';
import type { SiteShowcaseContent, Tank, VisitSlot } from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { listPublicTanks } from '@/src/services/firebase/tanks';
import { bookVisitSlot, listVisitSlots } from '@/src/services/firebase/visits';
import { DEFAULT_SITE_CONTENT, getSiteContent } from '@/src/services/firebase/showcase';
import { buildVisitCalendarLinks } from '@/src/utils/calculations';
import { WaveDivider } from '@/src/components/WaveDivider';

export function VisitPage() {
  const { t } = useI18n();
  const { firebaseUser, profile } = useAuth();
  const [searchParams] = useSearchParams();
  const preselectedTankId = searchParams.get('tanque') || '';

  const [slots, setSlots] = useState<VisitSlot[]>([]);
  const [tanks, setTanks] = useState<Tank[]>([]);
  const [siteContent, setSiteContent] = useState<SiteShowcaseContent>(DEFAULT_SITE_CONTENT);
  const [loading, setLoading] = useState(true);

  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [people, setPeople] = useState(2);
  const [peopleNamesRaw, setPeopleNamesRaw] = useState('');
  const [interests, setInterests] = useState<string[]>(() =>
    preselectedTankId ? [preselectedTankId] : []
  );
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedSlot, setConfirmedSlot] = useState<VisitSlot | null>(null);
  const [confirmedVisitorName, setConfirmedVisitorName] = useState('');

  useEffect(() => {
    if (profile) {
      setName((prev) => prev || profile.fullName || '');
      setWhatsapp((prev) => prev || profile.whatsapp || '');
    }
  }, [profile]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [slotList, tankList, content] = await Promise.all([
        listVisitSlots(),
        listPublicTanks(),
        getSiteContent(),
      ]);
      const today = new Date().toISOString().slice(0, 10);
      const openSlots = slotList.filter(
        (s) => s.active && s.date >= today && s.capacity - s.booked > 0
      );
      setSlots(openSlots);
      setTanks(tankList.filter((tk) => tk.status === 'ativo'));
      setSiteContent(content);
      if (openSlots[0]?.id) {
        setSelectedSlotId((prev) => prev || openSlots[0].id!);
      }
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const selectedSlot = useMemo(
    () => slots.find((s) => s.id === selectedSlotId) || null,
    [slots, selectedSlotId]
  );

  const toggleInterest = (tankId: string) => {
    setInterests((prev) =>
      prev.includes(tankId) ? prev.filter((id) => id !== tankId) : [...prev, tankId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedSlot) {
      setErrorMsg(t.phase5.visits.noSlotsAvailable);
      return;
    }
    if (name.trim().length < 2 || whatsapp.trim().length < 6) {
      setErrorMsg(t.common.requiredField);
      return;
    }

    const peopleNames = peopleNamesRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSubmitting(true);
    try {
      await bookVisitSlot({
        slotId: selectedSlot.id!,
        userId: firebaseUser?.uid || null,
        name,
        whatsapp,
        people,
        peopleNames: peopleNames.length > 0 ? peopleNames : [name.trim()],
        interests,
        notes,
      });
      setConfirmedSlot(selectedSlot);
      setConfirmedVisitorName(name.trim());
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.common.genericError);
    } finally {
      setSubmitting(false);
    }
  };

  const calendarLinks = useMemo(() => {
    if (!confirmedSlot) return null;
    return buildVisitCalendarLinks({
      title: 'Visita à Fazenda Ykuá Pirá',
      date: confirmedSlot.date,
      startTime: confirmedSlot.startTime,
      endTime: confirmedSlot.endTime,
      location: confirmedSlot.meetingPoint,
      description: `Visita agendada por ${confirmedVisitorName} na Fazenda Ykuá Pirá (Nexora Acuicultura).`,
    });
  }, [confirmedSlot, confirmedVisitorName]);

  const handleDownloadIcs = () => {
    if (!calendarLinks || !confirmedSlot) return;
    const blob = new Blob([calendarLinks.icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `visita-ykua-pira-${confirmedSlot.date}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const farmWhatsapp = (siteContent.whatsappNumber || '595981000000').replace(/\D/g, '');
  const whatsappConfirmHref = confirmedSlot
    ? `https://wa.me/${farmWhatsapp}?text=${encodeURIComponent(
        `Olá! Acabei de agendar visita na Fazenda Ykuá Pirá para ${confirmedSlot.date} (${confirmedSlot.startTime}–${confirmedSlot.endTime}) em nome de ${confirmedVisitorName}.`
      )}`
    : `https://wa.me/${farmWhatsapp}`;

  return (
    <div className="bg-[#F5FAFA]">
      <section className="bg-[#08324A] text-white pt-14 pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-balance">
            {t.phase5.visits.publicPageTitle}
          </h1>
          <p className="text-base sm:text-lg text-white/80 max-w-3xl leading-relaxed">
            {t.phase5.visits.publicPageSubtitle}
          </p>
        </div>
      </section>
      <WaveDivider fillColor="#F5FAFA" bgColor="#08324A" />

      <section className="py-12 sm:py-16 pb-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          {confirmedSlot && calendarLinks ? (
            <div className="bg-white rounded-3xl p-7 sm:p-10 shadow-sm border border-[#2BB673]/25 space-y-6 text-center">
              <div className="w-16 h-16 rounded-2xl bg-[#2BB673]/12 text-[#2BB673] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
                  {t.phase5.visits.bookingConfirmedTitle}
                </h2>
                <p className="text-sm sm:text-base text-[#08324A]/75 tabular-nums">
                  {confirmedSlot.date} · {confirmedSlot.startTime}–{confirmedSlot.endTime} ·{' '}
                  {confirmedSlot.meetingPoint}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <a
                  href={calendarLinks.googleCalendarUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#08324A] text-white text-sm font-semibold hover:bg-[#0E7C86]"
                >
                  <Calendar className="w-4 h-4" />
                  {t.phase5.visits.addGoogleCal}
                </a>
                <button
                  type="button"
                  onClick={handleDownloadIcs}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#0E7C86]/25 text-sm font-semibold text-[#0E7C86] hover:bg-[#F5FAFA] cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  {t.phase5.visits.downloadIcs}
                </button>
                <a
                  href={confirmedSlot.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-[#08324A]/20 text-sm font-semibold text-[#08324A] hover:bg-[#F5FAFA]"
                >
                  <MapPin className="w-4 h-4 text-[#0E7C86]" />
                  {t.phase5.visits.openMapPoint}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href={whatsappConfirmHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#2BB673] text-white text-sm font-semibold hover:bg-[#22985f]"
                >
                  <MessageCircle className="w-4 h-4" />
                  {t.phase5.visits.sendWhatsappConfirm}
                </a>
              </div>

              <button
                type="button"
                onClick={() => setConfirmedSlot(null)}
                className="text-xs font-semibold text-[#0E7C86] hover:underline cursor-pointer"
              >
                Agendar outro horário
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="bg-white rounded-3xl p-6 sm:p-10 shadow-sm border border-[#0E7C86]/12 space-y-6"
              noValidate
            >
              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
                  {errorMsg}
                </div>
              )}

              {/* Slot Picker */}
              <div className="space-y-3">
                <label className="block font-display text-base font-bold text-[#08324A]">
                  {t.phase5.visits.selectSlotLabel}
                </label>

                {loading ? (
                  <div className="p-5 rounded-2xl bg-[#F5FAFA] text-sm text-[#08324A]/65">
                    {t.common.loading}
                  </div>
                ) : slots.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/30 space-y-3">
                    <p className="text-sm text-[#08324A]">{t.phase5.visits.noSlotsAvailable}</p>
                    <a
                      href={whatsappConfirmHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2BB673] text-white text-xs font-semibold"
                    >
                      <MessageCircle className="w-4 h-4" />
                      WhatsApp
                    </a>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {slots.map((slot) => {
                      const spotsLeft = Math.max(0, slot.capacity - slot.booked);
                      const isSelected = selectedSlotId === slot.id;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => setSelectedSlotId(slot.id!)}
                          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer space-y-1.5 ${
                            isSelected
                              ? 'bg-[#08324A] text-white border-[#08324A] shadow-sm'
                              : 'bg-[#F5FAFA] text-[#08324A] border-[#0E7C86]/15 hover:border-[#0E7C86]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display font-bold text-sm tabular-nums">
                              {slot.date} · {slot.startTime}–{slot.endTime}
                            </span>
                            <span
                              className={`text-xs font-semibold tabular-nums ${
                                isSelected ? 'text-[#3EC1C9]' : 'text-[#2BB673]'
                              }`}
                            >
                              {t.phase5.visits.spotsLeft.replace('{count}', String(spotsLeft))}
                            </span>
                          </div>
                          <p
                            className={`text-xs ${
                              isSelected ? 'text-white/80' : 'text-[#08324A]/65'
                            }`}
                          >
                            {slot.meetingPoint}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Visitor Info */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="visit-name" className="block text-sm font-medium text-[#08324A]">
                    {t.visit.nameLabel}
                  </label>
                  <input
                    id="visit-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="visit-whatsapp" className="block text-sm font-medium text-[#08324A]">
                    {t.visit.whatsappLabel}
                  </label>
                  <input
                    id="visit-whatsapp"
                    type="tel"
                    required
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="+595 981 000 000"
                    className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="visit-people" className="block text-sm font-medium text-[#08324A]">
                    {t.phase5.visits.peopleCountLabel}
                  </label>
                  <input
                    id="visit-people"
                    type="number"
                    min={1}
                    max={selectedSlot ? Math.max(1, selectedSlot.capacity - selectedSlot.booked) : 20}
                    value={people}
                    onChange={(e) => setPeople(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-[#08324A]">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#0E7C86]" />
                    {t.phase5.visits.peopleNamesLabel}
                  </span>
                </label>
                <input
                  type="text"
                  value={peopleNamesRaw}
                  onChange={(e) => setPeopleNamesRaw(e.target.value)}
                  placeholder="Ex: Carlos Mendoza, Lucía Mendoza"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
                />
              </div>

              {/* Tank Interests */}
              {tanks.length > 0 && (
                <div className="space-y-2">
                  <label className="block text-sm font-medium text-[#08324A]">
                    {t.phase5.visits.tankInterestsLabel}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {tanks.map((tk) => {
                      const tid = tk.id || tk.name;
                      const checked = interests.includes(tid);
                      return (
                        <button
                          key={tid}
                          type="button"
                          onClick={() => toggleInterest(tid)}
                          className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                            checked
                              ? 'bg-[#0E7C86] text-white border-[#0E7C86]'
                              : 'bg-[#F5FAFA] text-[#08324A] border-[#0E7C86]/20'
                          }`}
                        >
                          {tk.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="visit-notes" className="block text-sm font-medium text-[#08324A]">
                  {t.phase5.visits.notesLabel}
                </label>
                <textarea
                  id="visit-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !selectedSlot}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-[#F28C28] text-white font-semibold text-sm hover:bg-[#dc7a1a] disabled:opacity-50 cursor-pointer"
              >
                <CalendarCheck className="w-4 h-4" />
                {submitting ? t.common.saving : t.phase5.visits.confirmBookingBtn}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
