import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Home,
  Compass,
  Briefcase,
  FileSpreadsheet,
  User,
  LogOut,
  Menu,
  X,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Globe,
  Shield,
  ArrowLeft,
  Wrench,
} from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { Logo } from '@/src/components/Logo';
import { NotificationBell } from '@/src/components/NotificationBell';
import { PWAInstallButton } from '@/src/components/PWAInstallButton';

export function InvestorLayout() {
  const { profile, logout } = useAuth();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = [
    { to: '/investidor', label: t.investor.nav.home, icon: Home, end: true },
    { to: '/investidor/onde-investir', label: t.investor.nav.invest, icon: Compass },
    { to: '/investidor/meus-investimentos', label: t.investor.nav.myInvestments, icon: Briefcase },
    { to: '/investidor/extrato', label: t.investor.nav.statement, icon: FileSpreadsheet },
    { to: '/investidor/perfil', label: t.investor.nav.profile, icon: User },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
      isActive
        ? 'bg-[#0E7C86] text-white shadow-sm'
        : 'text-[#08324A]/80 hover:bg-[#0E7C86]/10 hover:text-[#08324A]'
    }`;

  return (
    <div className="min-h-screen bg-[#F5FAFA] flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <header className="lg:hidden bg-white border-b border-[#0E7C86]/12 px-4 h-16 flex items-center justify-between sticky top-0 z-40">
        <Link to="/" className="shrink-0">
          <Logo size="sm" variant="dark" />
        </Link>
        <div className="flex items-center gap-2">
          <PWAInstallButton compact />
          <NotificationBell />
          <button
            type="button"
            onClick={() => setLang(lang === 'pt' ? 'es' : 'pt')}
            className="inline-flex items-center gap-1 h-10 px-2.5 rounded-xl bg-[#F5FAFA] border border-[#0E7C86]/15 text-xs font-semibold text-[#08324A] cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#0E7C86]" />
            {lang.toUpperCase()}
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen((p) => !p)}
            aria-label="Menu"
            className="w-10 h-10 rounded-xl border border-[#0E7C86]/20 flex items-center justify-center text-[#08324A] cursor-pointer"
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'fixed inset-y-0 left-0 z-50 flex' : 'hidden'
        } lg:flex lg:w-72 lg:shrink-0 flex-col justify-between bg-white border-r border-[#0E7C86]/12 p-5`}
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <Link to="/">
              <Logo size="md" variant="dark" />
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-2 rounded-lg text-[#08324A]/60"
              aria-label={t.common.close}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="rounded-2xl bg-[#F5FAFA] p-4 border border-[#0E7C86]/10 space-y-2">
            <p className="text-xs font-medium text-[#08324A]/60">{t.investor.menuTitle}</p>
            <p className="font-display text-sm font-bold text-[#08324A] truncate">
              {profile?.fullName}
            </p>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
              {profile?.status === 'aprovado' ? (
                <span className="inline-flex items-center gap-1 text-[#2BB673]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {t.investor.approvedBadge}
                </span>
              ) : profile?.status === 'recusado' ? (
                <span className="inline-flex items-center gap-1 text-[#E85D4A]">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {t.investor.rejectedBadge}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[#F28C28]">
                  <Clock className="w-3.5 h-3.5" />
                  {t.investor.pendingBadge}
                </span>
              )}
            </div>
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
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-6 border-t border-[#0E7C86]/10">
          {profile?.role === 'admin' && (
            <>
              <Link
                to="/admin"
                className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-[#0E7C86] bg-[#0E7C86]/10 hover:bg-[#0E7C86]/15 transition-colors"
              >
                <Shield className="w-4 h-4" />
                {t.common.adminPanel}
              </Link>
              <Link
                to="/operador"
                className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-[#08324A] bg-[#F5FAFA] hover:bg-[#0E7C86]/10 transition-colors"
              >
                <Wrench className="w-4 h-4 text-[#0E7C86]" />
                {t.phase5.nav.operatorPanel}
              </Link>
            </>
          )}
          <Link
            to="/"
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-sm font-medium text-[#08324A]/75 hover:bg-[#F5FAFA] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            {t.nav.home}
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-sm font-medium text-[#E85D4A] hover:bg-[#E85D4A]/10 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {t.common.logout}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Desktop Top Bar */}
        <div className="hidden lg:flex items-center justify-between px-8 h-16 bg-white border-b border-[#0E7C86]/10">
          <span className="text-sm font-medium text-[#08324A]/65">{t.investor.menuTitle}</span>
          <div className="flex items-center gap-3">
            <PWAInstallButton compact />
            <NotificationBell />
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

        <main className="flex-1 p-4 sm:p-8 max-w-5xl w-full mx-auto space-y-6">
          {/* Status Banner */}
          {profile?.status === 'em_analise' && (
            <div className="rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/35 p-4 sm:p-5 flex items-start gap-3.5">
              <Clock className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
              <p className="text-sm font-medium text-[#08324A] leading-relaxed">
                {t.investor.pendingBanner}
              </p>
            </div>
          )}

          {profile?.status === 'recusado' && (
            <div className="rounded-2xl bg-[#E85D4A]/10 border border-[#E85D4A]/30 p-4 sm:p-5 flex items-start gap-3.5">
              <AlertTriangle className="w-5 h-5 text-[#E85D4A] shrink-0 mt-0.5" />
              <div className="space-y-1 text-sm text-[#08324A]">
                <p className="font-semibold text-[#E85D4A]">{t.investor.rejectedBanner}</p>
                {profile.rejectionReason && (
                  <p>
                    <span className="font-medium">{t.investor.rejectedReasonLabel}</span>{' '}
                    {profile.rejectionReason}
                  </p>
                )}
              </div>
            </div>
          )}

          <Outlet />
        </main>
      </div>
    </div>
  );
}
