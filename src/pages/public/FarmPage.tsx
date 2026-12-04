import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Droplets, Waves, Grid3x3, Wind, MapPin, ExternalLink, Calendar, Newspaper } from 'lucide-react';
import { useI18n } from '@/src/i18n';
import {
  DEFAULT_SITE_CONTENT,
  getSiteContent,
  listPublicUpdates,
} from '@/src/services/firebase/showcase';
import type { PublicUpdate, SiteShowcaseContent } from '@/src/types';
import { ImageWithFallback } from '@/src/components/ImageWithFallback';
import { WaveDivider } from '@/src/components/WaveDivider';

const STRUCTURE_ICONS = [Droplets, Waves, Grid3x3, Wind];

export function FarmPage() {
  const { t, lang } = useI18n();
  const [siteContent, setSiteContent] = useState<SiteShowcaseContent>(DEFAULT_SITE_CONTENT);
  const [updates, setUpdates] = useState<PublicUpdate[]>([]);

  useEffect(() => {
    Promise.all([getSiteContent(), listPublicUpdates()])
      .then(([content, pubUpdates]) => {
        setSiteContent(content);
        setUpdates(pubUpdates);
      })
      .catch(() => undefined);
  }, []);

  const lat = siteContent.mapLat;
  const lng = siteContent.mapLng;
  const zoom = siteContent.mapZoom;
  const embedUrl = `https://maps.google.com/maps?q=${lat},${lng}&z=${zoom}&output=embed`;
  const externalMapUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

  const galleryImages = [
    siteContent.heroImageUrl,
    siteContent.springImageUrl,
    siteContent.aeratorsImageUrl,
  ];

  const storyTitle =
    lang === 'es'
      ? siteContent.farmStoryTitleEs || t.farm.storyTitle
      : siteContent.farmStoryTitlePt || t.farm.storyTitle;

  const storyBodyRaw =
    lang === 'es' ? siteContent.farmStoryBodyEs : siteContent.farmStoryBodyPt;
  const storyParagraphs = storyBodyRaw
    ? storyBodyRaw
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
    : t.farm.storyParagraphs;

  return (
    <div className="bg-[#F5FAFA]">
      {/* Page Header */}
      <section className="bg-[#08324A] text-white pt-14 pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-balance">
            {t.farm.pageTitle}
          </h1>
          <p className="text-base sm:text-lg text-white/80 max-w-3xl leading-relaxed">
            {t.farm.pageSubtitle}
          </p>
        </div>
      </section>
      <WaveDivider fillColor="#F5FAFA" bgColor="#08324A" />

      {/* Story Section */}
      <section className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 bg-white rounded-3xl p-8 sm:p-10 shadow-sm border border-[#0E7C86]/10 flex flex-col justify-center space-y-5">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
              {storyTitle}
            </h2>
            <div className="space-y-4 text-[#08324A]/80 text-base leading-relaxed">
              {storyParagraphs.map((paragraph, i) => (
                <p key={i}>{paragraph}</p>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 rounded-3xl overflow-hidden shadow-sm border border-[#0E7C86]/10 min-h-[320px]">
            <ImageWithFallback
              src={siteContent.springImageUrl}
              alt={t.farm.galleryItems[1]?.title || 'Nascente'}
              className="w-full h-full object-cover"
              fallbackTitle={storyTitle}
            />
          </div>
        </div>
      </section>

      {/* Structure Section */}
      <section className="py-12 sm:py-16 bg-white border-y border-[#0E7C86]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A] mb-8">
            {t.farm.structureTitle}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {t.farm.structureItems.map((item, idx) => {
              const Icon = STRUCTURE_ICONS[idx] || Droplets;
              return (
                <div
                  key={item.name}
                  className="rounded-3xl bg-[#F5FAFA] p-6 border border-[#0E7C86]/10"
                >
                  <div className="w-11 h-11 rounded-2xl bg-[#0E7C86]/12 text-[#0E7C86] flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#08324A] mb-2">
                    {item.name}
                  </h3>
                  <p className="text-sm text-[#08324A]/75 leading-relaxed">{item.detail}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Photo Gallery */}
      <section className="py-12 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A] mb-8">
            {t.farm.galleryTitle}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {t.farm.galleryItems.map((item, idx) => (
              <figure
                key={item.title}
                className="bg-white rounded-3xl overflow-hidden shadow-sm border border-[#0E7C86]/10"
              >
                <div className="aspect-[4/3] overflow-hidden">
                  <ImageWithFallback
                    src={galleryImages[idx] || siteContent.heroImageUrl}
                    alt={item.title}
                    className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
                    fallbackTitle={item.title}
                  />
                </div>
                <figcaption className="p-5 space-y-1.5">
                  <h3 className="font-display text-base font-semibold text-[#08324A]">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#08324A]/75 leading-relaxed">{item.caption}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* Public Farm News */}
      {updates.length > 0 && (
        <section className="py-12 sm:py-16 bg-white border-t border-[#0E7C86]/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
            <div className="flex items-center gap-2 text-[#0E7C86]">
              <Newspaper className="w-5 h-5" />
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
                {t.phase5.showcase.publicUpdatesTitle}
              </h2>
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

      {/* Map Section */}
      <section className="py-12 sm:py-16 pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white rounded-3xl p-6 sm:p-10 shadow-sm border border-[#0E7C86]/10 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-sm font-medium text-[#0E7C86]">
                  <MapPin className="w-4 h-4" />
                  <span className="tabular-nums">
                    {lat.toFixed(4)}, {lng.toFixed(4)}
                  </span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
                  {t.farm.mapTitle}
                </h2>
                <p className="text-sm sm:text-base text-[#08324A]/75 max-w-2xl">
                  {t.farm.mapSubtitle}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <a
                  href={externalMapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#08324A]/20 text-sm font-semibold text-[#08324A] hover:bg-[#F5FAFA] transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-4 h-4" />
                  {t.farm.openInMaps}
                </a>
                <Link
                  to="/visita"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] transition-colors whitespace-nowrap"
                >
                  <Calendar className="w-4 h-4" />
                  {t.nav.visit}
                </Link>
              </div>
            </div>

            <div className="rounded-2xl overflow-hidden border border-[#0E7C86]/15 h-80 sm:h-96 bg-[#F5FAFA]">
              <iframe
                title="Mapa da Fazenda Ykuá Pirá"
                src={embedUrl}
                className="w-full h-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
