import React from 'react';
import { Navigate, Link } from 'react-router-dom';
import { ShieldAlert, Ban } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';

function LoadingScreen() {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-[#F5FAFA] flex items-center justify-center">
      <div className="text-center space-y-3">
        <div className="w-10 h-10 border-4 border-[#0E7C86]/25 border-t-[#0E7C86] rounded-full animate-spin mx-auto" />
        <p className="text-sm font-medium text-[#08324A]/70">{t.common.loading}</p>
      </div>
    </div>
  );
}

function DeactivatedAccountScreen() {
  const { t, lang } = useI18n();
  const { logout } = useAuth();
  return (
    <div className="min-h-screen bg-[#F5FAFA] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-sm border border-[#E85D4A]/25 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#E85D4A]/10 text-[#E85D4A] flex items-center justify-center mx-auto">
          <Ban className="w-6 h-6" />
        </div>
        <h1 className="font-display text-xl font-bold text-[#08324A]">
          {lang === 'es' ? 'Acceso desactivado' : 'Acesso desativado'}
        </h1>
        <p className="text-sm text-[#08324A]/75 leading-relaxed">
          {lang === 'es'
            ? 'Tu usuario fue desactivado por la administración de Ykuá Pirá. Si necesitas soporte, contáctanos por WhatsApp.'
            : 'Seu acesso foi desativado pela administração da Ykuá Pirá. Em caso de dúvida, entre em contato pelo WhatsApp.'}
        </p>
        <div className="pt-2 flex flex-col sm:flex-row gap-2.5 justify-center">
          <button
            type="button"
            onClick={() => void logout()}
            className="px-4 py-2.5 rounded-xl bg-[#08324A] text-white text-sm font-semibold hover:bg-[#0E7C86] cursor-pointer"
          >
            {t.common.logout}
          </button>
          <Link
            to="/"
            className="px-4 py-2.5 rounded-xl border border-[#08324A]/20 text-[#08324A] text-sm font-semibold hover:bg-[#F5FAFA]"
          >
            {t.nav.home}
          </Link>
        </div>
      </div>
    </div>
  );
}

function AccessDeniedScreen({ fallbackTo, fallbackLabel }: { fallbackTo: string; fallbackLabel: string }) {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-[#F5FAFA] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-sm border border-[#0E7C86]/15 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#E85D4A]/10 text-[#E85D4A] flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="font-display text-xl font-bold text-[#08324A]">
          {t.admin.accessDeniedTitle}
        </h1>
        <p className="text-sm text-[#08324A]/75 leading-relaxed">{t.admin.accessDeniedText}</p>
        <div className="pt-2 flex flex-col sm:flex-row gap-2.5 justify-center">
          <Link
            to={fallbackTo}
            className="px-4 py-2.5 rounded-xl bg-[#08324A] text-white text-sm font-semibold hover:bg-[#0E7C86] transition-colors"
          >
            {fallbackLabel}
          </Link>
          <Link
            to="/"
            className="px-4 py-2.5 rounded-xl border border-[#08324A]/20 text-[#08324A] text-sm font-semibold hover:bg-[#F5FAFA] transition-colors"
          >
            {t.nav.home}
          </Link>
        </div>
      </div>
    </div>
  );
}

export function RequireAuthOnly({ children }: { children: React.ReactNode }) {
  const { firebaseUser, authReady } = useAuth();
  if (!authReady) return <LoadingScreen />;
  if (!firebaseUser) return <Navigate to="/entrar" replace />;
  return <>{children}</>;
}

export function RequireProfile({ children }: { children: React.ReactNode }) {
  const { firebaseUser, profile, authReady, profileLoading } = useAuth();
  if (!authReady || profileLoading) return <LoadingScreen />;
  if (!firebaseUser) return <Navigate to="/entrar" replace />;
  if (!profile) return <Navigate to="/completar-perfil" replace />;
  if (profile.active === false) return <DeactivatedAccountScreen />;
  return <>{children}</>;
}

export function RequireOperator({ children }: { children: React.ReactNode }) {
  const { firebaseUser, profile, authReady, profileLoading } = useAuth();
  const { t } = useI18n();

  if (!authReady || profileLoading) return <LoadingScreen />;
  if (!firebaseUser) return <Navigate to="/entrar" replace />;
  if (!profile) return <Navigate to="/completar-perfil" replace />;
  if (profile.active === false) return <DeactivatedAccountScreen />;

  if (profile.role !== 'operador' && profile.role !== 'admin') {
    return <AccessDeniedScreen fallbackTo="/investidor" fallbackLabel={t.common.myAccount} />;
  }

  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { firebaseUser, profile, authReady, profileLoading } = useAuth();
  const { t } = useI18n();

  if (!authReady || profileLoading) return <LoadingScreen />;
  if (!firebaseUser) return <Navigate to="/entrar" replace />;
  if (!profile) return <Navigate to="/completar-perfil" replace />;
  if (profile.active === false) return <DeactivatedAccountScreen />;

  if (profile.role !== 'admin') {
    const fallback = profile.role === 'operador' ? '/operador' : '/investidor';
    const label =
      profile.role === 'operador' ? t.phase5.nav.operatorPanel : t.common.myAccount;
    return <AccessDeniedScreen fallbackTo={fallback} fallbackLabel={label} />;
  }

  return <>{children}</>;
}
