import React from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { ArrowLeft, Globe, LogOut, Shield } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { Logo } from '@/src/components/Logo';
import { PWAInstallButton } from '@/src/components/PWAInstallButton';

export function OperatorLayout() {
  const { profile, logout } = useAuth();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-[#F5FAFA] flex flex-col">
      <header className="sticky top-0 z-40 bg-[#08324A] text-white border-b border-white/10">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="shrink-0">
              <Logo size="sm" variant="light" />
            </Link>
            <div className="hidden sm:block truncate">
              <p className="text-xs text-[#3EC1C9] font-semibold">
                {t.phase5.nav.operatorPanel}
              </p>
              <p className="text-xs text-white/80 truncate">{profile?.fullName}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact tone="light" />
            <button
              type="button"
              onClick={() => setLang(lang === 'pt' ? 'es' : 'pt')}
              className="inline-flex items-center gap-1 h-10 px-2.5 rounded-xl bg-white/10 text-xs font-semibold text-white cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#3EC1C9]" />
              {lang.toUpperCase()}
            </button>
            {profile?.role === 'admin' && (
              <Link
                to="/admin"
                className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-[#0E7C86] text-white text-xs font-semibold"
              >
                <Shield className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t.common.adminPanel}</span>
              </Link>
            )}
            <Link
              to="/"
              aria-label={t.nav.home}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/10 text-white hover:bg-white/20"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label={t.common.logout}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-[#E85D4A]/20 text-[#FFD5CE] hover:bg-[#E85D4A]/30 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 py-5 pb-12">
        <Outlet />
      </main>
    </div>
  );
}
