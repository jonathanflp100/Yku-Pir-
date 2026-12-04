import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Camera,
  Check,
  Clock,
  Import,
  MapPin,
  MessageCircle,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import { ImageWithFallback } from '@/src/components/ImageWithFallback';
import { useAuth } from '@/src/contexts/AuthContext';
import { FARM_CONFIG } from '@/src/data/farmConfig';
import { useI18n } from '@/src/i18n';
import { listTanks } from '@/src/services/firebase/tanks';
import {
  createRecurringVisitSlots,
  createVisitSlot,
  deleteVisitSlot,
  listVisitsForStaff,
  listVisitSlots,
  migrateLegacyVisitRequests,
  updateVisitSlot,
  updateVisitStatus,
  uploadVisitPhoto,
} from '@/src/services/firebase/visits';
import type { Tank, VisitBooking, VisitBookingStatus, VisitSlot } from '@/src/types';

const PAGE_SIZE = 20;

export function AdminVisitsPage() {
  const { firebaseUser } = useAuth();
  const { t } = useI18n();

  const [slots, setSlots] = useState<VisitSlot[]>([]);
  const [visits, setVisits] = useState<VisitBooking[]>([]);
  const [tanks, setTanks] = useState<Tank[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [slotDate, setSlotDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slotStart, setSlotStart] = useState('09:00');
  const [slotEnd, setSlotEnd] = useState('11:30');
  const [slotCapacity, setSlotCapacity] = useState(15);
  const [slotMeetingPoint, setSlotMeetingPoint] = useState(
    `Portaria Fazenda Ykuá Pirá (${FARM_CONFIG.regionPt})`
  );
  const [slotMapsUrl, setSlotMapsUrl] = useState(
    `https://maps.google.com/?q=${FARM_CONFIG.coordinates.lat},${FARM_CONFIG.coordinates.lng}`
  );
  const [slotNotes, setSlotNotes] = useState('');

  const [statusFilter, setStatusFilter] = useState<'all' | VisitBookingStatus>('all');
  const [page, setPage] = useState(1);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [sl, vs, tks] = await Promise.all([
        listVisitSlots(false),
        listVisitsForStaff(),
        listTanks(),
      ]);
      setSlots(sl);
      setVisits(vs);
      setTanks(tks);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const tankMap = useMemo(() => new Map(tanks.map((tk) => [tk.id || '', tk.name])), [tanks]);

  const filteredVisits = useMemo(() => {
    return visits.filter((v) => (statusFilter === 'all' ? true : v.status === statusFilter));
  }, [visits, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredVisits.length / PAGE_SIZE));
  const paginatedVisits = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredVisits.slice(start, start + PAGE_SIZE);
  }, [filteredVisits, page]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const handleCreateSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      await createVisitSlot({
        date: slotDate,
        startTime: slotStart,
        endTime: slotEnd,
        capacity: slotCapacity,
        meetingPoint: slotMeetingPoint,
        mapsUrl: slotMapsUrl,
        notes: slotNotes,
        active: true,
      });
      setSlotNotes('');
      showNotice('Horário de visita criado.');
      await loadData();
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleRecurringSaturdays = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const ids = await createRecurringVisitSlots({
        startDate: slotDate,
        weekday: 6,
        weeks: 4,
        startTime: slotStart,
        endTime: slotEnd,
        capacity: slotCapacity,
        meetingPoint: slotMeetingPoint,
        mapsUrl: slotMapsUrl,
        notes: slotNotes || 'Visita guiada de sábado',
      });
      showNotice(`${ids.length} sábados gerados com sucesso.`);
      await loadData();
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleMigrateLegacy = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const count = await migrateLegacyVisitRequests();
      showNotice(`${count} solicitação(ões) antiga(s) importada(s).`);
      await loadData();
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (visit: VisitBooking, nextStatus: VisitBookingStatus) => {
    setBusy(true);
    try {
      await updateVisitStatus({
        visit,
        status: nextStatus,
        actorUid: firebaseUser?.uid,
      });
      showNotice(`Visita atualizada para "${t.phase5.visits.statuses[nextStatus]}".`);
      await loadData();
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handlePhotoUpload = async (visit: VisitBooking, file: File) => {
    if (!visit.id) return;
    setBusy(true);
    try {
      const url = await uploadVisitPhoto(visit.id, file);
      await updateVisitStatus({
        visit,
        status: visit.status,
        photos: [...(visit.photos || []), url],
        actorUid: firebaseUser?.uid,
      });
      showNotice('Foto anexada à visita.');
      await loadData();
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="h-64 bg-white rounded-3xl border border-[#0E7C86]/10 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
            {t.phase5.visits.adminTitle}
          </h1>
          <p className="text-sm text-[#08324A]/70 mt-1">{t.phase5.visits.adminSubtitle}</p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleMigrateLegacy()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#0E7C86]/25 text-xs font-semibold text-[#0E7C86] hover:bg-[#F5FAFA] cursor-pointer"
        >
          <Import className="w-4 h-4" />
          {t.phase5.visits.migrateLegacyBtn}
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-[#2BB673]/10 border border-[#2BB673]/25 text-sm text-[#2BB673] font-medium flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
          {errorMsg}
        </div>
      )}

      {/* Slots Builder + Existing Slots */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleCreateSlot}
          className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-3 h-fit"
        >
          <h2 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase5.visits.newSlotTitle}
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Data inicial</label>
              <input
                type="date"
                required
                value={slotDate}
                onChange={(e) => setSlotDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Vagas (capacidade)</label>
              <input
                type="number"
                min={1}
                max={200}
                value={slotCapacity}
                onChange={(e) => setSlotCapacity(Number(e.target.value) || 15)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Início</label>
              <input
                type="time"
                required
                value={slotStart}
                onChange={(e) => setSlotStart(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Fim</label>
              <input
                type="time"
                required
                value={slotEnd}
                onChange={(e) => setSlotEnd(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
              />
            </div>
          </div>
          <input
            required
            value={slotMeetingPoint}
            onChange={(e) => setSlotMeetingPoint(e.target.value)}
            placeholder="Ponto de encontro"
            className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
          />
          <input
            value={slotMapsUrl}
            onChange={(e) => setSlotMapsUrl(e.target.value)}
            placeholder="Link Google Maps"
            className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs"
          />
          <input
            value={slotNotes}
            onChange={(e) => setSlotNotes(e.target.value)}
            placeholder="Observação do horário (opcional)"
            className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
          />
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E7C86] text-white text-sm font-semibold hover:bg-[#08324A] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Criar horário único
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRecurringSaturdays()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFF6E6] text-[#F28C28] border border-[#F28C28]/30 text-xs font-semibold hover:bg-[#F28C28]/10 cursor-pointer"
            >
              <Calendar className="w-4 h-4" />
              {t.phase5.visits.recurringSaturdaysBtn}
            </button>
          </div>
        </form>

        <div className="lg:col-span-2 bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold text-[#08324A]">
            Horários publicados ({slots.length})
          </h2>
          {slots.length === 0 ? (
            <p className="text-sm text-[#08324A]/60">Nenhum horário cadastrado.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-96 overflow-y-auto pr-1">
              {slots.map((sl) => (
                <div
                  key={sl.id}
                  className={`rounded-2xl p-4 border text-xs space-y-2 ${
                    sl.active ? 'bg-[#F5FAFA] border-[#0E7C86]/15' : 'bg-gray-50 border-gray-200 opacity-70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[#08324A] tabular-nums">
                      {sl.date} · {sl.startTime}–{sl.endTime}
                    </span>
                    <span className="font-semibold text-[#0E7C86] tabular-nums">
                      {sl.booked}/{sl.capacity} vagas
                    </span>
                  </div>
                  <p className="text-[#08324A]/70 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-[#F28C28]" />
                    <span className="truncate">{sl.meetingPoint}</span>
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-[#0E7C86]/10">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!sl.id) return;
                        await updateVisitSlot(sl.id, { active: !sl.active });
                        await loadData();
                      }}
                      className="font-semibold text-[#0E7C86] hover:underline cursor-pointer"
                    >
                      {sl.active ? 'Desativar' : 'Ativar'}
                    </button>
                    {sl.id && sl.booked === 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteVisitSlot(sl.id!);
                          await loadData();
                        }}
                        className="text-[#E85D4A] hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Excluir
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Visits Agenda & Check-in */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-[#08324A]">
            Visitas agendadas ({filteredVisits.length})
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'agendada', 'confirmada', 'realizada', 'nao_compareceu', 'cancelada'] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                    statusFilter === st
                      ? 'bg-[#08324A] text-white'
                      : 'bg-[#F5FAFA] text-[#08324A]/75'
                  }`}
                >
                  {st === 'all' ? 'Todas' : t.phase5.visits.statuses[st]}
                </button>
              )
            )}
          </div>
        </div>

        {paginatedVisits.length === 0 ? (
          <p className="text-sm text-[#08324A]/60 py-6 text-center">
            Nenhuma visita neste filtro.
          </p>
        ) : (
          <div className="space-y-3">
            {paginatedVisits.map((v) => {
              const waDigits = v.whatsapp.replace(/\D/g, '');
              return (
                <div
                  key={v.id}
                  className="rounded-2xl bg-[#F5FAFA] p-4 border border-[#0E7C86]/12 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-bold text-base text-[#08324A]">
                          {v.name}
                        </span>
                        <span className="text-xs font-semibold text-[#0E7C86] tabular-nums inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {v.slotDate} ({v.slotStartTime}–{v.slotEndTime})
                        </span>
                        <span className="text-xs text-[#08324A]/70 inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          {v.people} pessoa(s)
                        </span>
                      </div>
                      {v.peopleNames && v.peopleNames.length > 0 && (
                        <p className="text-xs text-[#08324A]/70">
                          Participantes: {v.peopleNames.join(', ')}
                        </p>
                      )}
                      {v.interests && v.interests.length > 0 && (
                        <p className="text-xs text-[#0E7C86]">
                          Tanques de interesse:{' '}
                          {v.interests.map((id) => tankMap.get(id) || id).join(', ')}
                        </p>
                      )}
                      {v.notes && <p className="text-xs text-[#08324A]/75 italic">"{v.notes}"</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {waDigits && (
                        <a
                          href={`https://wa.me/${waDigits}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#2BB673]/12 text-[#2BB673] text-xs font-semibold hover:bg-[#2BB673]/20"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                      )}
                      <select
                        value={v.status}
                        disabled={busy}
                        onChange={(e) =>
                          void handleStatusChange(v, e.target.value as VisitBookingStatus)
                        }
                        className="px-3 py-1.5 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold bg-white"
                      >
                        {(Object.keys(t.phase5.visits.statuses) as VisitBookingStatus[]).map(
                          (st) => (
                            <option key={st} value={st}>
                              {t.phase5.visits.statuses[st]}
                            </option>
                          )
                        )}
                      </select>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#0E7C86]/20 text-xs font-semibold text-[#0E7C86] cursor-pointer hover:bg-[#0E7C86]/5">
                        <Camera className="w-3.5 h-3.5" />
                        Foto
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handlePhotoUpload(v, f);
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {v.photos && v.photos.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {v.photos.map((url, idx) => (
                        <a
                          key={idx}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-20 h-16 rounded-xl overflow-hidden bg-[#08324A] block"
                        >
                          <ImageWithFallback
                            src={url}
                            alt={`visita-${idx}`}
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

        {totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 pt-2 text-xs">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 rounded-lg border border-[#0E7C86]/20 disabled:opacity-40 cursor-pointer"
            >
              Anterior
            </button>
            <span className="tabular-nums">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 rounded-lg border border-[#0E7C86]/20 disabled:opacity-40 cursor-pointer"
            >
              Próxima
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
