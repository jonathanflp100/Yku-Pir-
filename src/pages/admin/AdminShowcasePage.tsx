import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Eye, EyeOff, Plus, Save, Trash2, Upload } from 'lucide-react';
import { ImageWithFallback } from '@/src/components/ImageWithFallback';
import { useAuth } from '@/src/contexts/AuthContext';
import { DEFAULT_PUBLIC_STATS } from '@/src/data/farmConfig';
import { useI18n } from '@/src/i18n';
import { getPublicStats } from '@/src/services/firebase/publicData';
import { listPublicTanks } from '@/src/services/firebase/tanks';
import {
  createPublicUpdate,
  DEFAULT_SITE_CONTENT,
  deletePublicUpdate,
  getSiteContent,
  listPublicUpdates,
  savePublicStatsWithToggles,
  saveSiteContent,
  uploadShowcaseMedia,
} from '@/src/services/firebase/showcase';
import type { PublicStats, PublicUpdate, SiteShowcaseContent, Tank } from '@/src/types';

export function AdminShowcasePage() {
  const { firebaseUser } = useAuth();
  const { t } = useI18n();

  const [content, setContent] = useState<SiteShowcaseContent>(DEFAULT_SITE_CONTENT);
  const [stats, setStats] = useState<PublicStats>(DEFAULT_PUBLIC_STATS);
  const [updates, setUpdates] = useState<PublicUpdate[]>([]);
  const [publicTanks, setPublicTanks] = useState<Tank[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [updDate, setUpdDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [updType, setUpdType] = useState<PublicUpdate['type']>('povoamento');
  const [updTitlePt, setUpdTitlePt] = useState('');
  const [updTitleEs, setUpdTitleEs] = useState('');
  const [updBodyPt, setUpdBodyPt] = useState('');
  const [updBodyEs, setUpdBodyEs] = useState('');
  const [updFile, setUpdFile] = useState<File | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [sc, st, up, tk] = await Promise.all([
        getSiteContent(),
        getPublicStats(),
        listPublicUpdates(),
        listPublicTanks().catch(() => []),
      ]);
      setContent(sc);
      setStats(st);
      setUpdates(up);
      setPublicTanks(tk);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const handleSaveContent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const { updatedAt: _omit, ...payload } = content;
      await saveSiteContent(payload);
      await savePublicStatsWithToggles(stats);
      showNotice('Vitrine pública e métricas atualizadas.');
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleUploadImage = async (
    folder: 'hero' | 'spring' | 'aerators',
    field: 'heroImageUrl' | 'springImageUrl' | 'aeratorsImageUrl',
    file: File
  ) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const url = await uploadShowcaseMedia(folder, file);
      setContent((prev) => ({ ...prev, [field]: url }));
      showNotice('Imagem enviada. Clique em salvar alterações para publicar.');
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !updTitlePt.trim() || !updBodyPt.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const media: string[] = [];
      if (updFile) {
        const url = await uploadShowcaseMedia('updates', updFile);
        media.push(url);
      }
      await createPublicUpdate({
        date: updDate,
        type: updType,
        titlePt: updTitlePt,
        titleEs: updTitleEs || updTitlePt,
        bodyPt: updBodyPt,
        bodyEs: updBodyEs || updBodyPt,
        media,
        createdBy: firebaseUser.uid,
      });
      setUpdTitlePt('');
      setUpdTitleEs('');
      setUpdBodyPt('');
      setUpdBodyEs('');
      setUpdFile(null);
      showNotice('Novidade publicada na vitrine.');
      await loadAll();
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  const toggleMetric = (key: 'hectares' | 'activeTanks' | 'kgProduced' | 'visitsCompleted') => {
    setStats((prev) => ({
      ...prev,
      hiddenMetrics: {
        ...(prev.hiddenMetrics || {}),
        [key]: !prev.hiddenMetrics?.[key],
      },
    }));
  };

  if (loading) {
    return <div className="h-64 bg-white rounded-3xl border border-[#0E7C86]/10 animate-pulse" />;
  }

  const hasPlaceholderAssetImages =
    content.heroImageUrl.startsWith('/src/assets/images/') ||
    content.springImageUrl.startsWith('/src/assets/images/') ||
    content.aeratorsImageUrl.startsWith('/src/assets/images/') ||
    publicTanks.some((tk) => tk.coverUrl?.startsWith('/src/assets/images/'));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
            {t.phase5.showcase.title}
          </h1>
          <p className="text-sm text-[#08324A]/70 mt-1">{t.phase5.showcase.subtitle}</p>
        </div>
      </div>

      {hasPlaceholderAssetImages && (
        <div className="p-4 rounded-2xl bg-[#FFF6E6] border border-[#F28C28]/40 text-xs sm:text-sm text-[#08324A] font-semibold flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#F28C28] shrink-0 mt-0.5" />
          <span>
            Aviso: há imagens da vitrine ou de tanques apontando para /src/assets/images/ — troque pelas fotos reais da fazenda antes de divulgar.
          </span>
        </div>
      )}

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

      <form onSubmit={handleSaveContent} className="space-y-6">
        {/* Metrics & Visibility Toggles */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase5.showcase.metricsToggleTitle}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {(
              [
                { key: 'hectares', label: 'Hectares' },
                { key: 'activeTanks', label: 'Tanques ativos' },
                { key: 'kgProduced', label: 'Kg produzidos' },
                { key: 'visitsCompleted', label: 'Visitas realizadas' },
              ] as const
            ).map((m) => {
              const isHidden = Boolean(stats.hiddenMetrics?.[m.key]);
              return (
                <div
                  key={m.key}
                  className="rounded-2xl bg-[#F5FAFA] p-4 border border-[#0E7C86]/12 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-[#08324A]">{m.label}</label>
                    <button
                      type="button"
                      onClick={() => toggleMetric(m.key)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                        isHidden
                          ? 'bg-[#E85D4A]/12 text-[#E85D4A]'
                          : 'bg-[#2BB673]/12 text-[#2BB673]'
                      }`}
                    >
                      {isHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                      {isHidden ? 'Oculta' : 'Visível'}
                    </button>
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={stats[m.key]}
                    onChange={(e) =>
                      setStats((prev) => ({ ...prev, [m.key]: Number(e.target.value) || 0 }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 bg-white text-sm font-bold tabular-nums"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Hero, Photos & Farm Story */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase5.showcase.heroSectionTitle}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Eyebrow (PT)</label>
              <input
                value={content.heroEyebrowPt}
                onChange={(e) => setContent((p) => ({ ...p, heroEyebrowPt: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Eyebrow (ES)</label>
              <input
                value={content.heroEyebrowEs}
                onChange={(e) => setContent((p) => ({ ...p, heroEyebrowEs: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Título Hero (PT)</label>
              <input
                value={content.heroTitlePt}
                onChange={(e) => setContent((p) => ({ ...p, heroTitlePt: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Título Hero (ES)</label>
              <input
                value={content.heroTitleEs}
                onChange={(e) => setContent((p) => ({ ...p, heroTitleEs: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Subtítulo Hero (PT)</label>
              <textarea
                rows={2}
                value={content.heroSubtitlePt}
                onChange={(e) => setContent((p) => ({ ...p, heroSubtitlePt: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Subtítulo Hero (ES)</label>
              <textarea
                rows={2}
                value={content.heroSubtitleEs}
                onChange={(e) => setContent((p) => ({ ...p, heroSubtitleEs: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
            {(
              [
                { folder: 'hero', field: 'heroImageUrl', label: 'Foto Hero' },
                { folder: 'spring', field: 'springImageUrl', label: 'Foto Nascente' },
                { folder: 'aerators', field: 'aeratorsImageUrl', label: 'Foto Aeradores' },
              ] as const
            ).map((img) => (
              <div key={img.field} className="space-y-2 rounded-2xl bg-[#F5FAFA] p-3 border border-[#0E7C86]/10">
                <p className="text-xs font-bold text-[#08324A]">{img.label}</p>
                <div className="h-28 rounded-xl overflow-hidden bg-[#08324A]">
                  <ImageWithFallback
                    src={content[img.field]}
                    alt={img.label}
                    className="w-full h-full object-cover"
                  />
                </div>
                <input
                  value={content[img.field]}
                  onChange={(e) => setContent((p) => ({ ...p, [img.field]: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/25 text-[11px] bg-white"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#0E7C86]/20 text-xs font-semibold text-[#0E7C86] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Enviar nova foto
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadImage(img.folder, img.field, f);
                    }}
                  />
                </label>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Título História (PT)</label>
              <input
                value={content.farmStoryTitlePt}
                onChange={(e) => setContent((p) => ({ ...p, farmStoryTitlePt: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Título História (ES)</label>
              <input
                value={content.farmStoryTitleEs}
                onChange={(e) => setContent((p) => ({ ...p, farmStoryTitleEs: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Texto História (PT)</label>
              <textarea
                rows={4}
                value={content.farmStoryBodyPt}
                onChange={(e) => setContent((p) => ({ ...p, farmStoryBodyPt: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Texto História (ES)</label>
              <textarea
                rows={4}
                value={content.farmStoryBodyEs}
                onChange={(e) => setContent((p) => ({ ...p, farmStoryBodyEs: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              />
            </div>
          </div>
        </div>

        {/* 8 Commitments */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#08324A]">
              {t.phase5.showcase.commitmentsTitle}
            </h2>
            <button
              type="button"
              onClick={() =>
                setContent((p) => ({
                  ...p,
                  commitments: [
                    ...p.commitments,
                    { titlePt: '', titleEs: '', descriptionPt: '', descriptionEs: '' },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0E7C86]/10 text-[#0E7C86] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Adicionar
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {content.commitments.map((c, idx) => (
              <div
                key={idx}
                className="rounded-2xl bg-[#F5FAFA] p-3.5 border border-[#0E7C86]/12 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0E7C86]">#{idx + 1}</span>
                  {content.commitments.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setContent((p) => ({
                          ...p,
                          commitments: p.commitments.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-[#E85D4A] text-xs cursor-pointer"
                    >
                      Remover
                    </button>
                  )}
                </div>
                <input
                  value={c.titlePt}
                  onChange={(e) =>
                    setContent((p) => ({
                      ...p,
                      commitments: p.commitments.map((it, i) =>
                        i === idx ? { ...it, titlePt: e.target.value } : it
                      ),
                    }))
                  }
                  placeholder="Título (PT)"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/20 bg-white text-xs font-semibold"
                />
                <input
                  value={c.titleEs}
                  onChange={(e) =>
                    setContent((p) => ({
                      ...p,
                      commitments: p.commitments.map((it, i) =>
                        i === idx ? { ...it, titleEs: e.target.value } : it
                      ),
                    }))
                  }
                  placeholder="Título (ES)"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/20 bg-white text-xs"
                />
                <textarea
                  rows={2}
                  value={c.descriptionPt}
                  onChange={(e) =>
                    setContent((p) => ({
                      ...p,
                      commitments: p.commitments.map((it, i) =>
                        i === idx ? { ...it, descriptionPt: e.target.value } : it
                      ),
                    }))
                  }
                  placeholder="Descrição (PT)"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/20 bg-white text-xs"
                />
                <textarea
                  rows={2}
                  value={c.descriptionEs}
                  onChange={(e) =>
                    setContent((p) => ({
                      ...p,
                      commitments: p.commitments.map((it, i) =>
                        i === idx ? { ...it, descriptionEs: e.target.value } : it
                      ),
                    }))
                  }
                  placeholder="Descrição (ES)"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/20 bg-white text-xs"
                />
              </div>
            ))}
          </div>
        </div>

        {/* FAQ Items */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#08324A]">
              {t.phase5.showcase.faqSectionTitle}
            </h2>
            <button
              type="button"
              onClick={() =>
                setContent((p) => ({
                  ...p,
                  faqItems: [
                    ...p.faqItems,
                    { questionPt: '', questionEs: '', answerPt: '', answerEs: '' },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0E7C86]/10 text-[#0E7C86] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nova pergunta
            </button>
          </div>
          <div className="space-y-3">
            {content.faqItems.map((item, idx) => (
              <div
                key={idx}
                className="rounded-2xl bg-[#F5FAFA] p-4 border border-[#0E7C86]/12 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0E7C86]">Pergunta #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setContent((p) => ({
                        ...p,
                        faqItems: p.faqItems.filter((_, i) => i !== idx),
                      }))
                    }
                    className="text-[#E85D4A] text-xs cursor-pointer"
                  >
                    Remover
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    value={item.questionPt}
                    onChange={(e) =>
                      setContent((p) => ({
                        ...p,
                        faqItems: p.faqItems.map((it, i) =>
                          i === idx ? { ...it, questionPt: e.target.value } : it
                        ),
                      }))
                    }
                    placeholder="Pergunta (PT)"
                    className="px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/20 bg-white text-xs font-semibold"
                  />
                  <input
                    value={item.questionEs}
                    onChange={(e) =>
                      setContent((p) => ({
                        ...p,
                        faqItems: p.faqItems.map((it, i) =>
                          i === idx ? { ...it, questionEs: e.target.value } : it
                        ),
                      }))
                    }
                    placeholder="Pregunta (ES)"
                    className="px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/20 bg-white text-xs font-semibold"
                  />
                  <textarea
                    rows={2}
                    value={item.answerPt}
                    onChange={(e) =>
                      setContent((p) => ({
                        ...p,
                        faqItems: p.faqItems.map((it, i) =>
                          i === idx ? { ...it, answerPt: e.target.value } : it
                        ),
                      }))
                    }
                    placeholder="Resposta (PT)"
                    className="px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/20 bg-white text-xs"
                  />
                  <textarea
                    rows={2}
                    value={item.answerEs}
                    onChange={(e) =>
                      setContent((p) => ({
                        ...p,
                        faqItems: p.faqItems.map((it, i) =>
                          i === idx ? { ...it, answerEs: e.target.value } : it
                        ),
                      }))
                    }
                    placeholder="Respuesta (ES)"
                    className="px-2.5 py-1.5 rounded-lg border border-[#0E7C86]/20 bg-white text-xs"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Contacts, Social, Map & Legal Disclaimer */}
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <h2 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase5.showcase.contactsSocialTitle}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">WhatsApp (só dígitos)</label>
              <input
                value={content.whatsappNumber}
                onChange={(e) => setContent((p) => ({ ...p, whatsappNumber: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">WhatsApp (exibição)</label>
              <input
                value={content.whatsappDisplay}
                onChange={(e) => setContent((p) => ({ ...p, whatsappDisplay: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Instagram URL</label>
              <input
                value={content.instagramUrl}
                onChange={(e) => setContent((p) => ({ ...p, instagramUrl: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">YouTube URL</label>
              <input
                value={content.youtubeUrl}
                onChange={(e) => setContent((p) => ({ ...p, youtubeUrl: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Latitude</label>
              <input
                type="number"
                step="0.0001"
                value={content.mapLat}
                onChange={(e) => setContent((p) => ({ ...p, mapLat: Number(e.target.value) || 0 }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Longitude</label>
              <input
                type="number"
                step="0.0001"
                value={content.mapLng}
                onChange={(e) => setContent((p) => ({ ...p, mapLng: Number(e.target.value) || 0 }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Zoom</label>
              <input
                type="number"
                min={5}
                max={19}
                value={content.mapZoom}
                onChange={(e) => setContent((p) => ({ ...p, mapZoom: Number(e.target.value) || 12 }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Aviso Legal (PT)</label>
              <textarea
                rows={3}
                value={content.legalDisclaimerPt}
                onChange={(e) => setContent((p) => ({ ...p, legalDisclaimerPt: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">Aviso Legal (ES)</label>
              <textarea
                rows={3}
                value={content.legalDisclaimerEs}
                onChange={(e) => setContent((p) => ({ ...p, legalDisclaimerEs: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-xs"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#e07d1d] disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {t.phase5.showcase.saveContentBtn}
          </button>
        </div>
      </form>

      {/* Public Farm Updates */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#0E7C86]/12 shadow-sm space-y-5">
        <h2 className="font-display text-lg font-bold text-[#08324A]">
          {t.phase5.showcase.publicUpdatesTitle}
        </h2>

        <form onSubmit={handleCreateUpdate} className="rounded-2xl bg-[#F5FAFA] p-4 border border-[#0E7C86]/12 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="date"
              required
              value={updDate}
              onChange={(e) => setUpdDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 bg-white text-xs tabular-nums"
            />
            <select
              value={updType}
              onChange={(e) => setUpdType(e.target.value as PublicUpdate['type'])}
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 bg-white text-xs"
            >
              <option value="povoamento">Povoamento / Nova fase</option>
              <option value="despesca">Despesca</option>
              <option value="melhoria">Melhoria / Infraestrutura</option>
            </select>
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-[#0E7C86]/35 bg-white text-xs text-[#0E7C86] cursor-pointer">
              <Upload className="w-4 h-4 shrink-0" />
              <span className="truncate">{updFile ? updFile.name : 'Foto opcional'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => setUpdFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              required
              value={updTitlePt}
              onChange={(e) => setUpdTitlePt(e.target.value)}
              placeholder="Título da novidade (PT)"
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 bg-white text-xs font-semibold"
            />
            <input
              value={updTitleEs}
              onChange={(e) => setUpdTitleEs(e.target.value)}
              placeholder="Título da novidade (ES)"
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 bg-white text-xs"
            />
            <textarea
              required
              rows={2}
              value={updBodyPt}
              onChange={(e) => setUpdBodyPt(e.target.value)}
              placeholder="Texto completo (PT)"
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 bg-white text-xs"
            />
            <textarea
              rows={2}
              value={updBodyEs}
              onChange={(e) => setUpdBodyEs(e.target.value)}
              placeholder="Texto completo (ES)"
              className="px-3 py-2 rounded-xl border border-[#0E7C86]/25 bg-white text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0E7C86] text-white text-xs font-semibold hover:bg-[#08324A] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.phase5.showcase.newUpdateBtn}
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {updates.map((u) => (
            <div
              key={u.id}
              className="rounded-2xl bg-[#F5FAFA] p-4 border border-[#0E7C86]/12 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#0E7C86] uppercase">{u.type}</span>
                  <span className="text-[#08324A]/60 tabular-nums">{u.date}</span>
                </div>
                <h3 className="font-display font-bold text-sm text-[#08324A]">{u.titlePt}</h3>
                <p className="text-xs text-[#08324A]/75 leading-relaxed">{u.bodyPt}</p>
                {u.media?.[0] && (
                  <div className="h-32 rounded-xl overflow-hidden bg-[#08324A]">
                    <ImageWithFallback
                      src={u.media[0]}
                      alt={u.titlePt}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>
              {u.id && (
                <button
                  type="button"
                  onClick={async () => {
                    await deletePublicUpdate(u.id!);
                    await loadAll();
                  }}
                  className="self-end inline-flex items-center gap-1 text-xs font-semibold text-[#E85D4A] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Excluir novidade
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
