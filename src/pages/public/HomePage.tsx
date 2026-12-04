import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Fish,
  Coins,
  Waves,
  Scale,
  Landmark,
  SlidersHorizontal,
  Monitor,
  FileCheck2,
  CalendarCheck,
  ShieldAlert,
  Ban,
  PiggyBank,
  ArrowRight,
  Calendar,
  Newspaper,
} from 'lucide-react';
import { DEFAULT_PUBLIC_STATS } from '@/src/data/farmConfig';
import { useI18n } from '@/src/i18n';
import { getPublicStats } from '@/src/services/firebase/publicData';
import { getGlobalSettings } from '@/src/services/firebase/settings';
import { listPublicTanks } from '@/src/services/firebase/tanks';
import {
  DEFAULT_SITE_CONTENT,
  getSiteContent,
  listPublicUpdates,
} from '@/src/services/firebase/showcase';
import type { PublicStats, PublicUpdate, SiteShowcaseContent } from '@/src/types';
import { WaveDivider } from '@/src/components/WaveDivider';
import { AnimatedCounter } from '@/src/components/AnimatedCounter';
import { ImageWithFallback } from '@/src/components/ImageWithFallback';

const STEP_ICONS = [Fish, Coins, Waves, Scale];
const COMMITMENT_ICONS = [
  Landmark,
  SlidersHorizontal,
  Monitor,
  FileCheck2,
  CalendarCheck,
  ShieldAlert,
  Ban,
  PiggyBank,
];

export function HomePage() {
  const { t, lang } = useI18n();
  const [stats, setStats] = useState<PublicStats>(DEFAULT_PUBLIC_STATS);
  const [siteContent, setSiteContent] = useState<SiteShowcaseContent>(DEFAULT_SITE_CONTENT);
  const [updates, setUpdates] = useState<PublicUpdate[]>([]);
  const [programClosed, setProgramClosed] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      getPublicStats(),
      listPublicTanks().catch(() => []),
      getSiteContent(),
      listPublicUpdates(),
      getGlobalSettings(),
    ]).then(([data, tanks, content, pubUpdates, globalSettings]) => {
      if (!active) return;
      const realActiveCount = tanks.filter((tk) => tk.status === 'ativo').length;
      setStats({
        ...data,
        activeTanks: realActiveCount > 0 ? realActiveCount : data.activeTanks,
      });
      setSiteContent(content);
      setUpdates(pubUpdates.slice(0, 3));
      setProgramClosed(globalSettings.programClosed === true);
    });
    return () => {
      active = false;
    };
  }, []);

  const heroEyebrow =
    lang === 'es'
      ? siteContent.heroEyebrowEs || t.home.heroEyebrow
      : siteContent.heroEyebrowPt || t.home.heroEyebrow;
  const heroTitle =
    lang === 'es'
      ? siteContent.heroTitleEs || t.home.heroTitle
      : siteContent.heroTitlePt || t.home.heroTitle;
  const heroSubtitle =
    lang === 'es'
      ? siteContent.heroSubtitleEs || t.home.heroSubtitle
      : siteContent.heroSubtitlePt || t.home.heroSubtitle;

  const hidden = stats.hiddenMetrics || {};
  const visibleMetrics = [
    !hidden.hectares && {
      key: 'hectares',
      value: stats.hectares,
      prefix: '~',
      suffix: '',
      color: 'text-[#3EC1C9]',
      label: t.home.statsLabels.hectares,
    },
    !hidden.activeTanks && {
      key: 'activeTanks',
      value: stats.activeTanks,
      prefix: '',
      suffix: '',
      color: 'text-[#F28C28]',
      label: t.home.statsLabels.activeTanks,
    },
    !hidden.kgProduced && {
      key: 'kgProduced',
      value: stats.kgProduced,
      prefix: '',
      suffix: ' kg',
      color: 'text-[#2BB673]',
      label: t.home.statsLabels.kgProduced,
    },
    !hidden.visitsCompleted && {
      key: 'visitsCompleted',
      value: stats.visitsCompleted,
      prefix: '',
      suffix: '',
      color: 'text-[#FFF6E6]',
      label: t.home.statsLabels.visitsCompleted,
    },
  ].filter((m): m is {
    key: string;
    value: number;
    prefix: string;
    suffix: string;
    color: string;
    label: string;
  } => Boolean(m) && typeof m === 'object' && m.value > 0);

  const commitments =
    siteContent.commitments && siteContent.commitments.length > 0
      ? siteContent.commitments.map((c) => ({
          title: lang === 'es' ? c.titleEs : c.titlePt,
          description: lang === 'es' ? c.descriptionEs : c.descriptionPt,
        }))
      : t.home.commitments;

  return (
    <div className="bg-[#F5FAFA]">
      {/* Hero Section */}
      <section className="relative min-h-[calc(100vh-4rem)] flex items-center overflow-hidden bg-[#08324A]">
        <div className="absolute inset-0">
          <ImageWithFallback
            src={siteContent.heroImageUrl}
            alt="Vista aérea da Fazenda Ykuá Pirá no Paraguai"
            className="w-full h-full object-cover"
            fallbackTitle="Fazenda Ykuá Pirá"
          />
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#08324A]/92 via-[#08324A]/72 to-[#08324A]/45"
            aria-hidden="true"
          />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28 w-full">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-2xl space-y-6"
          >
            <p className="text-sm font-medium text-[#3EC1C9] tracking-wide">{heroEyebrow}</p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold text-white leading-[1.12] tracking-tight text-balance">
              {heroTitle}
            </h1>
            <p className="text-lg sm:text-xl text-[#FFF6E6]/90 leading-relaxed max-w-xl">
              {heroSubtitle}
            </p>

            {programClosed && (
              <div className="rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/40 px-4 py-3 text-sm font-semibold text-[#08324A] max-w-xl">
                {t.phase2.publicTanks.programClosedBanner}
              </div>
            )}

            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
              {!programClosed && (
                <Link
                  to="/entrar?modo=cadastro"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#F28C28] text-white font-semibold text-base hover:bg-[#dc7a1a] transition-colors shadow-md whitespace-nowrap"
                >
                  {t.home.heroPrimaryCta}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
              <Link
                to="/visita"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-white/12 text-white border border-white/30 font-semibold text-base hover:bg-white/20 backdrop-blur-sm transition-colors whitespace-nowrap"
              >
                <Calendar className="w-4 h-4 text-[#3EC1C9]" />
                {t.home.heroSecondaryCta}
              </Link>
            </div>
          </motion.div>
        </div>

        <div className="absolute bottom-0 inset-x-0 z-10">
          <WaveDivider fillColor="#F5FAFA" />
        </div>
      </section>

      {/* Como Funciona - 4 Steps */}
      <section className="py-16 sm:py-24 bg-[#F5FAFA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12 space-y-3">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#08324A] tracking-tight text-balance">
              {t.home.howItWorksTitle}
            </h2>
            <p className="text-base text-[#08324A]/75 leading-relaxed">
              {t.home.howItWorksSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {t.home.steps.map((step, index) => {
              const Icon = STEP_ICONS[index] || Fish;
              return (
                <motion.div
                  key={step.number}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: index * 0.06 }}
                  className="bg-white rounded-3xl p-6 sm:p-7 shadow-sm border border-[#0E7C86]/10 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-5">
                      <div className="w-12 h-12 rounded-2xl bg-[#0E7C86]/10 text-[#0E7C86] flex items-center justify-center">
                        <Icon className="w-6 h-6" />
                      </div>
                      <span className="font-display text-2xl font-bold text-[#3EC1C9] tabular-nums">
                        {step.number}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-[#08324A] mb-2.5 leading-snug">
                      {step.title}
                    </h3>
                    <p className="text-sm text-[#08324A]/75 leading-relaxed">{step.description}</p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {visibleMetrics.length > 0 && (
        <>
          <WaveDivider fillColor="#08324A" bgColor="#F5FAFA" />

          {/* Números da Fazenda (Firestore publicStats + toggles) */}
          <section className="py-16 sm:py-24 bg-[#08324A] text-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="max-w-2xl mb-12 space-y-3">
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight text-balance">
                  {t.home.statsTitle}
                </h2>
                <p className="text-base text-white/75 leading-relaxed">{t.home.statsSubtitle}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {visibleMetrics.map((m) => (
                  <div key={m.key} className="rounded-3xl bg-white/6 border border-white/12 p-7">
                    <p className={`font-display text-4xl sm:text-5xl font-bold ${m.color} mb-2`}>
                      <AnimatedCounter target={m.value} prefix={m.prefix} suffix={m.suffix} />
                    </p>
                    <p className="text-sm text-white/85 font-medium">{m.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <WaveDivider fillColor="#F5FAFA" bgColor="#08324A" />
        </>
      )}

      {/* Nossos Compromissos - 8 Cards */}
      <section className="py-16 sm:py-24 bg-[#F5FAFA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12 space-y-3">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#08324A] tracking-tight text-balance">
              {t.home.commitmentsTitle}
            </h2>
            <p className="text-base text-[#08324A]/75 leading-relaxed">
              {t.home.commitmentsSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {commitments.map((item, idx) => {
              const Icon = COMMITMENT_ICONS[idx] || Landmark;
              return (
                <motion.div
                  key={`${item.title}-${idx}`}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.4, delay: (idx % 4) * 0.05 }}
                  className="bg-white rounded-3xl p-6 shadow-sm border border-[#0E7C86]/10"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#FFF6E6] text-[#F28C28] flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-[#08324A] mb-2">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#08324A]/70 leading-relaxed">{item.description}</p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Public Farm Updates Feed */}
      {updates.length > 0 && (
        <section className="py-14 bg-white border-t border-[#0E7C86]/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0E7C86]">
                  <Newspaper className="w-4 h-4" />
                  {t.phase5.showcase.publicUpdatesTitle}
                </span>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
                  {lang === 'es' ? 'Diario de campo de la granja' : 'Diário de campo da fazenda'}
                </h2>
              </div>
              <Link
                to="/fazenda"
                className="text-sm font-semibold text-[#0E7C86] hover:underline"
              >
                {t.nav.farm} →
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {updates.map((u) => (
                <article
                  key={u.id}
                  className="bg-[#F5FAFA] rounded-3xl overflow-hidden border border-[#0E7C86]/12 flex flex-col"
                >
                  {u.media && u.media[0] && (
                    <div className="aspect-[16/10] bg-[#08324A] overflow-hidden">
                      <ImageWithFallback
                        src={u.media[0]}
                        alt={lang === 'es' ? u.titleEs : u.titlePt}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="p-5 space-y-2 flex-1">
                    <p className="text-xs font-semibold text-[#0E7C86] tabular-nums">
                      {u.date} · {u.type}
                    </p>
                    <h3 className="font-display text-base font-bold text-[#08324A]">
                      {lang === 'es' ? u.titleEs : u.titlePt}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#08324A]/75 leading-relaxed">
                      {lang === 'es' ? u.bodyEs : u.bodyPt}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Faixa Final CTA */}
      <section className="py-16 sm:py-20 bg-[#FFF6E6] border-t border-[#F28C28]/15">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#0E7C86] text-white p-8 sm:p-12 shadow-md flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="space-y-3 max-w-xl">
              <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight text-balance">
                {t.home.finalCtaTitle}
              </h2>
              <p className="text-base text-white/85 leading-relaxed">{t.home.finalCtaSubtitle}</p>
            </div>
            <Link
              to="/visita"
              className="inline-flex items-center justify-center gap-2 px-7 py-4 rounded-2xl bg-[#F28C28] text-white font-semibold text-base hover:bg-[#dc7a1a] transition-colors shadow-sm whitespace-nowrap shrink-0"
            >
              <Calendar className="w-5 h-5" />
              {t.home.finalCtaButton}
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
