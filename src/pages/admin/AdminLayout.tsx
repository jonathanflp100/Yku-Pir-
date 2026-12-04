import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  UserCheck,
  Inbox,
  Fish,
  RefreshCw,
  DollarSign,
  CreditCard,
  Activity,
  Users,
  Calendar,
  Store,
  Settings,
  LogOut,
  Menu,
  X,
  Globe,
  ArrowLeft,
  Landmark,
  ShieldCheck,
  UserCog,
  Compass,
} from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { Logo } from '@/src/components/Logo';
import { PWAInstallButton } from '@/src/components/PWAInstallButton';

export function AdminLayout() {
  const { profile, logout } = useAuth();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = [
    { to: '/admin', label: t.admin.nav.dashboard, icon: LayoutDashboard, end: true, live: true },
    { to: '/admin/cadastros', label: t.admin.nav.approvals, icon: UserCheck, live: true },
    { to: '/admin/leads-visitas', label: t.admin.nav.leadsVisits, icon: Inbox, live: true },
    { to: '/admin/tanques', label: t.admin.nav.tanks, icon: Fish, live: true },
    { to: '/admin/ciclos', label: t.admin.nav.cycles, icon: RefreshCw, live: true },
    { to: '/admin/reservas', label: t.phase2.adminNav.reservations, icon: CreditCard, live: true },
    { to: '/admin/financeiro', label: t.admin.nav.finance, icon: DollarSign, live: true },
    { to: '/admin/producao', label: t.phase3.adminProduction.navLabel, icon: Activity, live: true },
    { to: '/admin/pagamentos', label: t.admin.nav.payouts, icon: CreditCard, live: true },
    { to: '/admin/unidades', label: t.phase5.nav.unitsAndCash, icon: Landmark, live: true },
    { to: '/admin/crm', label: t.admin.nav.crm, icon: Users, live: true },
    { to: '/admin/visitas', label: t.phase5.nav.visits, icon: Calendar, live: true },
    { to: '/admin/vitrine', label: t.phase5.nav.showcase, icon: Store, live: true },
    { to: '/admin/auditoria', label: t.phase5.nav.audit, icon: ShieldCheck, live: true },
    { to: '/admin/usuarios', label: t.phase5.nav.usersAndRoles, icon: UserCog, live: true },
    { to: '/admin/configuracoes', label: t.admin.nav.settings, icon: Settings, live: true },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
      isActive
        ? 'bg-[#0E7C86] text-white'
        : 'text-white/80 hover:bg-white/10 hover:text-white'
    }`;

  return (
    <div className="min-h-screen bg-[#F5FAFA] flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <header className="lg:hidden bg-[#08324A] text-white px-4 h-16 flex items-center justify-between sticky top-0 z-40">
        <Link to="/" className="shrink-0">
          <Logo size="sm" variant="light" />
        </Link>
        <div className="flex items-center gap-2">
          <PWAInstallButton compact tone="light" />
          <button
            type="button"
            onClick={() => setLang(lang === 'pt' ? 'es' : 'pt')}
            className="inline-flex items-center gap-1 h-10 px-2.5 rounded-xl bg-white/10 text-xs font-semibold text-white cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#3EC1C9]" />
            {lang.toUpperCase()}
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen((p) => !p)}
            aria-label="Menu"
            className="w-10 h-10 rounded-xl border border-white/20 flex items-center justify-center text-white cursor-pointer"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'fixed inset-y-0 left-0 z-50 flex' : 'hidden'
        } lg:flex lg:w-72 lg:shrink-0 flex-col justify-between bg-[#08324A] text-white p-5 overflow-y-auto`}
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <Link to="/">
              <Logo size="md" variant="light" />
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-2 rounded-lg text-white/70"
              aria-label={t.common.close}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="rounded-2xl bg-white/8 border border-white/12 p-3.5 space-y-1">
            <p className="text-xs text-[#3EC1C9] font-medium">{t.admin.menuTitle}</p>
            <p className="font-display text-sm font-bold text-white truncate">
              {profile?.fullName}
            </p>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setSidebarOpen(false)}
                  className={linkClass}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {!item.live && (
                    <span className="text-[11px] text-white/45 shrink-0">
                      {t.common.comingSoonBadge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="space-y-1.5 pt-6 border-t border-white/12 mt-6">
          <Link
            to="/operador"
            className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#3EC1C9] hover:bg-white/10"
          >
            <Compass className="w-4 h-4" />
            {t.phase5.nav.operatorPanel}
          </Link>
          <Link
            to="/investidor"
            className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-white/80 hover:bg-white/10"
          >
            <ArrowLeft className="w-4 h-4" />
            {t.common.myAccount}
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-[#E85D4A] hover:bg-white/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {t.common.logout}
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <div className="hidden lg:flex items-center justify-between px-8 h-16 bg-white border-b border-[#0E7C86]/10">
          <span className="text-sm font-medium text-[#08324A]/65">{t.admin.menuTitle}</span>
          <div className="flex items-center gap-3">
            <PWAInstallButton compact tone="dark" />
            <div className="inline-flex items-center rounded-xl bg-[#F5FAFA] border border-[#0E7C86]/15 p-0.5">
              <button
                type="button"
                onClick={() => setLang('pt')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg cursor-pointer ${
                  lang === 'pt' ? 'bg-[#08324A] text-white' : 'text-[#08324A]/70'
                }`}
              >
                PT
              </button>
              <button
                type="button"
                onClick={() => setLang('es')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg cursor-pointer ${
                  lang === 'es' ? 'bg-[#08324A] text-white' : 'text-[#08324A]/70'
                }`}
              >
                ES
              </button>
            </div>
          </div>
        </div>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
