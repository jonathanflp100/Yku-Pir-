import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X, Globe, Mail, Phone, MapPin, Instagram, Youtube, User, Shield, Wrench } from 'lucide-react';
import { FARM_CONFIG } from '@/src/data/farmConfig';
import { useI18n } from '@/src/i18n';
import { useAuth } from '@/src/contexts/AuthContext';
import { DEFAULT_SITE_CONTENT, getSiteContent } from '@/src/services/firebase/showcase';
import type { SiteShowcaseContent } from '@/src/types';
import { Logo } from './Logo';
import { PWAInstallButton } from './PWAInstallButton';
import { WhatsAppButton } from './WhatsAppButton';

export function PublicLayout() {
  const { lang, setLang, t } = useI18n();
  const { firebaseUser, profile } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [siteContent, setSiteContent] = useState<SiteShowcaseContent>(DEFAULT_SITE_CONTENT);
  const location = useLocation();

  useEffect(() => {
    getSiteContent().then(setSiteContent).catch(() => undefined);
  }, []);

  const navItems = [
    { to: '/', label: t.nav.home },
    { to: '/fazenda', label: t.nav.farm },
    { to: '/tanques', label: t.nav.tanks },
    { to: '/como-calculamos', label: t.nav.calculator },
    { to: '/faq', label: t.nav.faq },
    { to: '/contato', label: t.nav.contact },
  ];

  const closeMobile = () => setMobileOpen(false);

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b-2 ${
      isActive
        ? 'text-[#0E7C86] border-[#F28C28]'
        : 'text-[#08324A]/80 border-transparent hover:text-[#08324A] hover:border-[#3EC1C9]'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[#F5FAFA] text-[#08324A]">
      {/* Fixed Top Navigation */}
      <header className="fixed top-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-b border-[#0E7C86]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-4">
          <Link to="/" onClick={closeMobile} className="shrink-0 focus-visible:outline-2 focus-visible:outline-[#0E7C86] rounded-lg">
            <Logo size="md" variant="dark" />
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden xl:flex items-center gap-6" aria-label="Navegação principal">
            {navItems.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.to === '/'} className={navLinkClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Desktop Actions */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            <div
              className="inline-flex items-center rounded-xl bg-[#F5FAFA] border border-[#0E7C86]/15 p-0.5"
              role="group"
              aria-label="Selecionar idioma"
            >
              <button
                type="button"
                onClick={() => setLang('pt')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'pt'
                    ? 'bg-[#08324A] text-white'
                    : 'text-[#08324A]/70 hover:text-[#08324A]'
                }`}
              >
                PT
              </button>
              <button
                type="button"
                onClick={() => setLang('es')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'es'
                    ? 'bg-[#08324A] text-white'
                    : 'text-[#08324A]/70 hover:text-[#08324A]'
                }`}
              >
                ES
              </button>
            </div>

            {firebaseUser ? (
              <div className="flex items-center gap-2">
                {(profile?.role === 'operador' || profile?.role === 'admin') && (
                  <Link
                    to="/operador"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs font-semibold text-[#0E7C86] hover:bg-[#0E7C86]/5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    {t.phase5.nav.operatorPanel}
                  </Link>
                )}
                {profile?.role === 'admin' && (
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0E7C86]/25 text-sm font-medium text-[#0E7C86] hover:bg-[#0E7C86]/5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Shield className="w-4 h-4" />
                    {t.common.adminPanel}
                  </Link>
                )}
                <Link
                  to={
                    profile
                      ? profile.role === 'operador'
                        ? '/operador'
                        : '/investidor'
                      : '/completar-perfil'
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] transition-colors whitespace-nowrap shrink-0 shadow-sm"
                >
                  <User className="w-4 h-4" />
                  {t.common.myAccount}
                </Link>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <Link
                  to="/entrar"
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-[#08324A] border border-[#08324A]/20 hover:border-[#08324A] transition-colors whitespace-nowrap shrink-0"
                >
                  {t.nav.login}
                </Link>
                <Link
                  to="/entrar?modo=cadastro"
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-[#F28C28] hover:bg-[#dc7a1a] transition-colors whitespace-nowrap shrink-0 shadow-sm"
                >
                  {t.nav.register}
                </Link>
              </div>
            )}
          </div>

          {/* Mobile Controls */}
          <div className="flex xl:hidden items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang(lang === 'pt' ? 'es' : 'pt')}
              className="inline-flex items-center gap-1 h-10 px-2.5 rounded-xl bg-[#F5FAFA] border border-[#0E7C86]/15 text-xs font-semibold text-[#08324A] cursor-pointer"
              aria-label="Alternar idioma"
            >
              <Globe className="w-3.5 h-3.5 text-[#0E7C86]" />
              {lang.toUpperCase()}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-[#0E7C86]/20 text-[#08324A] hover:bg-[#F5FAFA] cursor-pointer"
              aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="xl:hidden bg-white border-t border-[#0E7C86]/10 px-4 py-5 space-y-4 shadow-lg max-h-[82vh] overflow-y-auto">
            <nav className="flex flex-col space-y-1">
              {[...navItems, { to: '/visita', label: t.nav.visit }].map((item) => {
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={closeMobile}
                    className={`px-3 py-3 rounded-xl text-base font-medium transition-colors ${
                      active
                        ? 'bg-[#0E7C86]/10 text-[#0E7C86]'
                        : 'text-[#08324A] hover:bg-[#F5FAFA]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="pt-3 border-t border-[#0E7C86]/10 flex flex-col gap-2.5">
              <div className="flex justify-start">
                <PWAInstallButton compact />
              </div>
              {firebaseUser ? (
                <>
                  <Link
                    to={
                      profile
                        ? profile.role === 'operador'
                          ? '/operador'
                          : '/investidor'
                        : '/completar-perfil'
                    }
                    onClick={closeMobile}
                    className="w-full py-3 px-4 rounded-xl bg-[#F28C28] text-white text-center font-semibold text-sm"
                  >
                    {t.common.myAccount}
                  </Link>
                  {(profile?.role === 'operador' || profile?.role === 'admin') && (
                    <Link
                      to="/operador"
                      onClick={closeMobile}
                      className="w-full py-3 px-4 rounded-xl border border-[#0E7C86]/30 text-[#0E7C86] text-center font-semibold text-sm"
                    >
                      {t.phase5.nav.operatorPanel}
                    </Link>
                  )}
                  {profile?.role === 'admin' && (
                    <Link
                      to="/admin"
                      onClick={closeMobile}
                      className="w-full py-3 px-4 rounded-xl border border-[#0E7C86]/30 text-[#0E7C86] text-center font-semibold text-sm"
                    >
                      {t.common.adminPanel}
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link
                    to="/entrar"
                    onClick={closeMobile}
                    className="w-full py-3 px-4 rounded-xl border border-[#08324A]/20 text-[#08324A] text-center font-semibold text-sm"
                  >
                    {t.nav.login}
                  </Link>
                  <Link
                    to="/entrar?modo=cadastro"
                    onClick={closeMobile}
                    className="w-full py-3 px-4 rounded-xl bg-[#F28C28] text-white text-center font-semibold text-sm"
                  >
                    {t.nav.register}
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 pt-16 sm:pt-18">
        <Outlet />
      </main>

      {/* Floating WhatsApp Button */}
      <WhatsAppButton />

      {/* Footer */}
      <footer className="bg-[#08324A] text-white pt-14 pb-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-10 border-b border-white/15">
            <div className="space-y-4">
              <Logo variant="light" size="md" />
              <p className="text-sm text-white/80 leading-relaxed">{t.common.slogan}</p>
              <p className="text-xs text-[#3EC1C9] font-medium">{t.common.company}</p>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-white mb-4">
                {t.footer.navigation}
              </h3>
              <ul className="space-y-2.5 text-sm text-white/75">
                <li>
                  <Link to="/" className="hover:text-[#3EC1C9] transition-colors">
                    {t.nav.home}
                  </Link>
                </li>
                <li>
                  <Link to="/fazenda" className="hover:text-[#3EC1C9] transition-colors">
                    {t.nav.farm}
                  </Link>
                </li>
                <li>
                  <Link to="/tanques" className="hover:text-[#3EC1C9] transition-colors">
                    {t.nav.tanks}
                  </Link>
                </li>
                <li>
                  <Link to="/como-calculamos" className="hover:text-[#3EC1C9] transition-colors">
                    {t.nav.calculator}
                  </Link>
                </li>
                <li>
                  <Link to="/faq" className="hover:text-[#3EC1C9] transition-colors">
                    {t.nav.faq}
                  </Link>
                </li>
                <li>
                  <Link to="/visita" className="hover:text-[#3EC1C9] transition-colors">
                    {t.nav.visit}
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-white mb-4">
                {t.footer.contactTitle}
              </h3>
              <ul className="space-y-3 text-sm text-white/75">
                <li className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#3EC1C9] shrink-0 mt-0.5" />
                  <span>{lang === 'es' ? FARM_CONFIG.regionEs : FARM_CONFIG.regionPt}</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-[#3EC1C9] shrink-0" />
                  <a
                    href={`https://wa.me/${siteContent.whatsappNumber || FARM_CONFIG.contact.whatsappNumber}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-[#3EC1C9] transition-colors tabular-nums"
                  >
                    {siteContent.whatsappDisplay || FARM_CONFIG.contact.whatsappDisplay}
                  </a>
                </li>
                <li className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-[#3EC1C9] shrink-0" />
                  <a
                    href={`mailto:${FARM_CONFIG.contact.email}`}
                    className="hover:text-[#3EC1C9] transition-colors"
                  >
                    {FARM_CONFIG.contact.email}
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-white mb-4">
                {t.footer.socialTitle}
              </h3>
              <div className="flex items-center gap-3 mb-5">
                <a
                  href={siteContent.instagramUrl || FARM_CONFIG.contact.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="w-10 h-10 rounded-xl bg-white/10 hover:bg-[#0E7C86] flex items-center justify-center transition-colors"
                >
                  <Instagram className="w-4 h-4" />
                </a>
                <a
                  href={siteContent.youtubeUrl || FARM_CONFIG.contact.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="YouTube"
                  className="w-10 h-10 rounded-xl bg-white/10 hover:bg-[#0E7C86] flex items-center justify-center transition-colors"
                >
                  <Youtube className="w-4 h-4" />
                </a>
              </div>
              <Link
                to="/contato"
                className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#F28C28] text-white text-xs font-semibold hover:bg-[#dc7a1a] transition-colors"
              >
                {t.nav.contact}
              </Link>
            </div>
          </div>

          <div className="pt-8 space-y-4">
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 sm:p-5">
              <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                {lang === 'es'
                  ? siteContent.legalDisclaimerEs || t.footer.legalDisclaimer
                  : siteContent.legalDisclaimerPt || t.footer.legalDisclaimer}
              </p>
            </div>
            <p className="text-xs text-white/55">{t.footer.copyright}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
