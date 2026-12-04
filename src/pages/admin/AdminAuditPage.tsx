import React, { useEffect, useMemo, useState } from 'react';
import { History, Search } from 'lucide-react';
import { useI18n } from '@/src/i18n';
import { listAuditLogsForAdmin } from '@/src/services/firebase/audit';
import { listCycles } from '@/src/services/firebase/cycles';
import type { AuditLogEntry, Cycle } from '@/src/types';
import { computeAuditDiff } from '@/src/utils/calculations';

const PAGE_SIZE = 20;

export function AdminAuditPage() {
  const { t } = useI18n();

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [userSearch, setUserSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('all');
  const [cycleFilter, setCycleFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    Promise.all([listAuditLogsForAdmin(), listCycles()])
      .then(([l, c]) => {
        setLogs(l);
        setCycles(c);
      })
      .catch(() => setErrorMsg(t.common.genericError))
      .finally(() => setLoading(false));
  }, []);

  const cycleMap = useMemo(() => new Map(cycles.map((c) => [c.id || '', c.name])), [cycles]);

  const entities = useMemo(
    () => Array.from(new Set(logs.map((l) => l.entity))).sort(),
    [logs]
  );

  const filtered = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return logs.filter((item) => {
      if (q) {
        const hay = `${item.userName} ${item.userId} ${item.entityId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (entityFilter !== 'all' && item.entity !== entityFilter) return false;
      if (cycleFilter !== 'all' && item.cycleId !== cycleFilter) return false;
      const iso = item.at?.toDate?.().toISOString().slice(0, 10) || '';
      if (dateFrom && iso && iso < dateFrom) return false;
      if (dateTo && iso && iso > dateTo) return false;
      return true;
    });
  }, [logs, userSearch, entityFilter, cycleFilter, dateFrom, dateTo]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  if (loading) {
    return <div className="h-64 bg-white rounded-3xl border border-[#0E7C86]/10 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
          {t.phase5.audit.title}
        </h1>
        <p className="text-sm text-[#08324A]/70 mt-1">{t.phase5.audit.subtitle}</p>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
          {errorMsg}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#0E7C86]/12 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#08324A]/45 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={userSearch}
            onChange={(e) => {
              setUserSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t.phase5.audit.filterUser}
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs"
          />
        </div>
        <select
          value={entityFilter}
          onChange={(e) => {
            setEntityFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs bg-white"
        >
          <option value="all">{t.phase5.audit.filterEntity}: Todas</option>
          {entities.map((ent) => (
            <option key={ent} value={ent}>
              {ent}
            </option>
          ))}
        </select>
        <select
          value={cycleFilter}
          onChange={(e) => {
            setCycleFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs bg-white"
        >
          <option value="all">{t.phase5.audit.filterCycle}: Todos</option>
          {cycles.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs tabular-nums"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs tabular-nums"
        />
      </div>

      {/* Audit Entries */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
        {paginated.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#08324A]/60 space-y-2">
            <History className="w-8 h-8 text-[#0E7C86]/40 mx-auto" />
            <p>Nenhum registro de auditoria encontrado.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {paginated.map((entry) => {
              const diffs = computeAuditDiff(entry.before, entry.after);
              return (
                <div
                  key={entry.id}
                  className="rounded-2xl bg-[#F5FAFA] p-4 border border-[#0E7C86]/12 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                          entry.action === 'create'
                            ? 'bg-[#2BB673]/15 text-[#2BB673]'
                            : entry.action === 'delete'
                              ? 'bg-[#E85D4A]/15 text-[#E85D4A]'
                              : 'bg-[#0E7C86]/15 text-[#0E7C86]'
                        }`}
                      >
                        {entry.action}
                      </span>
                      <span className="font-bold text-[#08324A]">{entry.entity}</span>
                      <span className="text-[#08324A]/60 font-mono text-[11px]">
                        #{entry.entityId}
                      </span>
                      {entry.cycleId && (
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#0E7C86]/15 text-[11px] font-semibold text-[#0E7C86]">
                          {cycleMap.get(entry.cycleId) || entry.cycleId}
                        </span>
                      )}
                    </div>
                    <div className="text-[#08324A]/65 tabular-nums">
                      <strong>{entry.userName}</strong> ·{' '}
                      {entry.at?.toDate?.().toLocaleString('pt-BR') || '—'}
                    </div>
                  </div>

                  {entry.justification && (
                    <div className="px-3 py-2 rounded-xl bg-[#FFF6E6] border border-[#F28C28]/25 text-xs text-[#08324A]">
                      <strong>{t.phase5.audit.justificationLabel}:</strong> {entry.justification}
                    </div>
                  )}

                  {diffs.length > 0 && (
                    <div className="overflow-x-auto bg-white rounded-xl border border-[#0E7C86]/10 p-2.5">
                      <table className="w-full text-left text-[11px]">
                        <thead>
                          <tr className="text-[#08324A]/55 border-b border-[#0E7C86]/10">
                            <th className="py-1 pr-3">Campo</th>
                            <th className="py-1 pr-3">{t.phase5.audit.beforeLabel}</th>
                            <th className="py-1">{t.phase5.audit.afterLabel}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#0E7C86]/8">
                          {diffs.slice(0, 14).map((d) => (
                            <tr key={d.field}>
                              <td className="py-1 pr-3 font-semibold text-[#08324A]">{d.field}</td>
                              <td className="py-1 pr-3 text-[#E85D4A] break-all">
                                {d.before === null || d.before === undefined
                                  ? '—'
                                  : typeof d.before === 'object'
                                    ? JSON.stringify(d.before)
                                    : String(d.before)}
                              </td>
                              <td className="py-1 text-[#2BB673] break-all">
                                {d.after === null || d.after === undefined
                                  ? '—'
                                  : typeof d.after === 'object'
                                    ? JSON.stringify(d.after)
                                    : String(d.after)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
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
