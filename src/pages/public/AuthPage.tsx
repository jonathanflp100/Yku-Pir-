import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Mail, Lock, ArrowLeft, Globe } from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { Logo } from '@/src/components/Logo';

export function AuthPage() {
  const {
    firebaseUser,
    profile,
    authReady,
    profileLoading,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resetPassword,
  } = useAuth();
  const { t, lang, setLang } = useI18n();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [mode, setMode] = useState<'login' | 'register'>(() =>
    searchParams.get('modo') === 'cadastro' ? 'register' : 'login'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authReady || profileLoading) return;
    if (firebaseUser) {
      if (profile) {
        const dest =
          profile.role === 'admin'
            ? '/admin'
            : profile.role === 'operador'
            ? '/operador'
            : '/investidor';
        navigate(dest, { replace: true });
      } else {
        navigate('/completar-perfil', { replace: true });
      }
    }
  }, [firebaseUser, profile, authReady, profileLoading, navigate]);

  const mapAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('auth/operation-not-allowed')) {
      return t.auth.emailAuthHint;
    }
    if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
      return lang === 'es' ? 'Correo o contraseña incorrectos.' : 'E-mail ou senha incorretos.';
    }
    if (msg.includes('auth/email-already-in-use')) {
      return lang === 'es' ? 'Este correo ya está registrado.' : 'Este e-mail já está cadastrado.';
    }
    if (msg.includes('auth/popup-closed-by-user')) {
      return lang === 'es' ? 'Inicio de sesión cancelado.' : 'Login com Google cancelado.';
    }
    return t.common.genericError;
  };

  const handleGoogle = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg(t.common.invalidEmail);
      return;
    }
    if (password.length < 6) {
      setErrorMsg(t.auth.passwordMinLength);
      return;
    }
    if (mode === 'register' && password !== confirmPassword) {
      setErrorMsg(t.auth.passwordMismatch);
      return;
    }

    setLoading(true);
    try {
      if (mode === 'register') {
        await registerWithEmail(email, password);
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg(t.common.invalidEmail);
      return;
    }
    setLoading(true);
    try {
      await resetPassword(email);
      setInfoMsg(t.auth.resetSent);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5FAFA] flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-md w-full mx-auto flex items-center justify-between pt-2">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#08324A]/75 hover:text-[#08324A] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.nav.home}
        </Link>
        <button
          type="button"
          onClick={() => setLang(lang === 'pt' ? 'es' : 'pt')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#0E7C86]/15 text-xs font-semibold text-[#08324A] cursor-pointer"
        >
          <Globe className="w-3.5 h-3.5 text-[#0E7C86]" />
          {lang.toUpperCase()}
        </button>
      </div>

      <div className="max-w-md w-full mx-auto my-8 bg-white rounded-3xl p-7 sm:p-9 shadow-sm border border-[#0E7C86]/12 space-y-6">
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <Logo size="lg" variant="dark" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#08324A]">
            {mode === 'register' ? t.auth.registerTitle : t.auth.loginTitle}
          </h1>
          <p className="text-sm text-[#08324A]/70 leading-relaxed">{t.auth.subtitle}</p>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-xs sm:text-sm text-[#E85D4A] font-medium">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="p-3.5 rounded-xl bg-[#2BB673]/10 border border-[#2BB673]/25 text-xs sm:text-sm text-[#2BB673] font-medium">
            {infoMsg}
          </div>
        )}

        {/* Google Primary Button */}
        <button
          type="button"
          disabled={loading}
          onClick={handleGoogle}
          className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-2xl bg-[#08324A] text-white font-semibold text-sm hover:bg-[#0E7C86] disabled:opacity-60 transition-colors cursor-pointer shadow-sm"
        >
          <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#FFFFFF"
              d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
            />
          </svg>
          {t.auth.googleButton}
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-[#0E7C86]/15" />
          <span className="shrink mx-3 text-xs text-[#08324A]/55">{t.auth.divider}</span>
          <div className="flex-grow border-t border-[#0E7C86]/15" />
        </div>

        {/* Email/Password Form */}
        <form onSubmit={handleEmailSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="auth-email" className="block text-sm font-medium text-[#08324A]">
              {t.auth.emailLabel}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#08324A]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="auth-password" className="block text-sm font-medium text-[#08324A]">
              {t.auth.passwordLabel}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#08324A]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
              />
            </div>
          </div>

          {mode === 'register' && (
            <div className="space-y-1.5">
              <label htmlFor="auth-confirm" className="block text-sm font-medium text-[#08324A]">
                {t.auth.confirmPasswordLabel}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#08324A]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-confirm"
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-[#F5FAFA]/60 text-sm text-[#08324A] focus:outline-none focus:border-[#0E7C86]"
                />
              </div>
            </div>
          )}

          {mode === 'login' && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleForgotPassword}
                className="text-xs font-medium text-[#0E7C86] hover:underline cursor-pointer"
              >
                {t.auth.forgotPassword}
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-[#F28C28] text-white font-semibold text-sm hover:bg-[#dc7a1a] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {loading
              ? t.common.loading
              : mode === 'register'
              ? t.auth.submitRegister
              : t.auth.submitLogin}
          </button>
        </form>

        <div className="text-center pt-2 border-t border-[#0E7C86]/10">
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className="text-sm font-medium text-[#0E7C86] hover:underline cursor-pointer"
          >
            {mode === 'login' ? t.auth.switchToRegister : t.auth.switchToLogin}
          </button>
        </div>
      </div>

      <p className="text-center text-xs text-[#08324A]/60 max-w-md mx-auto pb-2">
        {t.common.slogan}
      </p>
    </div>
  );
}
