import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search, ShieldCheck, UserCheck, UserPlus, UserX } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import {
  createStaffUserAccount,
  listUsersForAdmin,
  updateUserRoleAndActiveByAdmin,
} from '@/src/services/firebase/users';
import type { DocumentType, UserProfile, UserRole } from '@/src/types';

const PAGE_SIZE = 20;

export function AdminUsersPage() {
  const { firebaseUser } = useAuth();
  const { t } = useI18n();

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [page, setPage] = useState(1);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [docType, setDocType] = useState<DocumentType>('CI');
  const [docNumber, setDocNumber] = useState('');
  const [country, setCountry] = useState('Paraguai');
  const [city, setCity] = useState('Encarnación');
  const [staffRole, setStaffRole] = useState<'operador' | 'admin'>('operador');

  const loadUsers = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await listUsersForAdmin();
      setUsers(data);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return `${u.fullName} ${u.email} ${u.whatsapp} ${u.documentNumber}`
        .toLowerCase()
        .includes(q);
    });
  }, [users, search, roleFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || password.length < 6) {
      setErrorMsg('Preencha nome, e-mail válido e senha com pelo menos 6 caracteres.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await createStaffUserAccount({
        email,
        password,
        fullName,
        whatsapp,
        documentType: docType,
        documentNumber: docNumber || '000000',
        country,
        city,
        role: staffRole,
      });
      setFullName('');
      setEmail('');
      setPassword('');
      setWhatsapp('');
      setDocNumber('');
      showNotice(`Conta de ${t.phase5.roles[staffRole]} criada com sucesso.`);
      await loadUsers();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleRoleChange = async (target: UserProfile, nextRole: UserRole) => {
    if (target.uid === firebaseUser?.uid && nextRole !== 'admin') {
      setErrorMsg('Você não pode remover seu próprio papel de Administrador.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await updateUserRoleAndActiveByAdmin(target.uid, { role: nextRole });
      showNotice(`Papel de ${target.fullName} atualizado para ${t.phase5.roles[nextRole]}.`);
      await loadUsers();
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (target: UserProfile) => {
    const isCurrentlyActive = target.active !== false;
    if (target.uid === firebaseUser?.uid && isCurrentlyActive) {
      setErrorMsg('Você não pode desativar sua própria conta logada.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      await updateUserRoleAndActiveByAdmin(target.uid, { active: !isCurrentlyActive });
      showNotice(
        !isCurrentlyActive
          ? `Acesso de ${target.fullName} reativado.`
          : `Acesso de ${target.fullName} desativado.`
      );
      await loadUsers();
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
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
          {t.phase5.usersMgmt.title}
        </h1>
        <p className="text-sm text-[#08324A]/70 mt-1">{t.phase5.usersMgmt.subtitle}</p>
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Create Staff Form */}
        <form
          onSubmit={handleCreateStaff}
          className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-3 h-fit"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[#0E7C86]" />
            <h2 className="font-display text-lg font-bold text-[#08324A]">
              {t.phase5.usersMgmt.createStaffBtn}
            </h2>
          </div>

          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nome completo"
            className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="E-mail de login"
            className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t.phase5.usersMgmt.passwordLabel}
            className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={staffRole}
              onChange={(e) => setStaffRole(e.target.value as 'operador' | 'admin')}
              className="px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm bg-white font-semibold"
            >
              <option value="operador">{t.phase5.roles.operador}</option>
              <option value="admin">{t.phase5.roles.admin}</option>
            </select>
            <input
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="WhatsApp"
              className="px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as DocumentType)}
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs bg-white"
            >
              <option value="CI">CI (Paraguai)</option>
              <option value="CPF">CPF (Brasil)</option>
              <option value="PASSPORT">Passaporte</option>
            </select>
            <input
              value={docNumber}
              onChange={(e) => setDocNumber(e.target.value)}
              placeholder="Documento"
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="País"
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs"
            />
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Cidade"
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full px-4 py-2.5 rounded-xl bg-[#0E7C86] text-white text-sm font-semibold hover:bg-[#08324A] disabled:opacity-50 cursor-pointer"
          >
            {t.phase5.usersMgmt.createStaffBtn}
          </button>
        </form>

        {/* Users List */}
        <div className="lg:col-span-2 bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#08324A]/45 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por nome, e-mail ou documento..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value as 'all' | UserRole);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs bg-white font-semibold"
            >
              <option value="all">Todos os papéis ({users.length})</option>
              <option value="investor">{t.phase5.roles.investor}</option>
              <option value="operador">{t.phase5.roles.operador}</option>
              <option value="admin">{t.phase5.roles.admin}</option>
            </select>
          </div>

          <div className="space-y-2.5">
            {paginated.map((u) => {
              const isActive = u.active !== false;
              return (
                <div
                  key={u.uid}
                  className={`rounded-2xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
                    isActive ? 'bg-[#F5FAFA] border-[#0E7C86]/12' : 'bg-gray-50 border-gray-200 opacity-75'
                  }`}
                >
                  <div className="space-y-0.5 min-w-[200px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display font-bold text-sm text-[#08324A]">
                        {u.fullName}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          isActive
                            ? 'bg-[#2BB673]/15 text-[#2BB673]'
                            : 'bg-[#E85D4A]/15 text-[#E85D4A]'
                        }`}
                      >
                        {isActive
                          ? t.phase5.usersMgmt.activeStatus
                          : t.phase5.usersMgmt.inactiveStatus}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#0E7C86]/15 text-[10px] font-semibold text-[#08324A]/70">
                        {u.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#08324A]/70">
                      {u.email} · {u.whatsapp || '—'} · {u.city}, {u.country}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#0E7C86]" />
                      <select
                        value={u.role}
                        disabled={busy}
                        onChange={(e) => void handleRoleChange(u, e.target.value as UserRole)}
                        className="px-2.5 py-1.5 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold bg-white"
                      >
                        <option value="investor">{t.phase5.roles.investor}</option>
                        <option value="operador">{t.phase5.roles.operador}</option>
                        <option value="admin">{t.phase5.roles.admin}</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleActive(u)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                        isActive
                          ? 'bg-[#E85D4A]/10 text-[#E85D4A] hover:bg-[#E85D4A]/20'
                          : 'bg-[#2BB673]/12 text-[#2BB673] hover:bg-[#2BB673]/20'
                      }`}
                    >
                      {isActive ? (
                        <>
                          <UserX className="w-3.5 h-3.5" />
                          {t.phase5.usersMgmt.deactivateBtn}
                        </>
                      ) : (
                        <>
                          <UserCheck className="w-3.5 h-3.5" />
                          {t.phase5.usersMgmt.reactivateBtn}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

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
    </div>
  );
}
