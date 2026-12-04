import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import type {
  Biometric,
  Cycle,
  CycleTankAllocation,
  Tank,
  TankPost,
  TankPostMediaItem,
  TankPostType,
} from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';
import { useI18n } from '@/src/i18n';
import { listCycles, listCycleTanks } from '@/src/services/firebase/cycles';
import { listTanks } from '@/src/services/firebase/tanks';
import {
  createTankPost,
  deleteTankPost,
  listBiometricsForAdmin,
  listTankPostsForAdmin,
  uploadProductionMedia,
} from '@/src/services/firebase/production';
import { ImageWithFallback } from '@/src/components/ImageWithFallback';
import { BiometricsPanel } from '@/src/components/production/BiometricsPanel';

export function AdminProductionPage() {
  const { firebaseUser } = useAuth();
  const { t } = useI18n();

  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [tanksMap, setTanksMap] = useState<Record<string, Tank>>({});
  const [selectedCycleId, setSelectedCycleId] = useState('');
  const [allocations, setAllocations] = useState<CycleTankAllocation[]>([]);
  const [selectedTankId, setSelectedTankId] = useState('');

  const [biometrics, setBiometrics] = useState<Biometric[]>([]);
  const [posts, setPosts] = useState<TankPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [postDate, setPostDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [postType, setPostType] = useState<TankPostType>('biometria');
  const [postTitle, setPostTitle] = useState('');
  const [postText, setPostText] = useState('');
  const [postFiles, setPostFiles] = useState<File[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([listCycles(), listTanks()])
      .then(([cList, tList]) => {
        if (!active) return;
        setCycles(cList);
        setTanksMap(Object.fromEntries(tList.filter((tk) => tk.id).map((tk) => [tk.id!, tk])));
        if (cList.length > 0) {
          const preferred = cList.find((c) => c.status === 'andamento') || cList[0];
          setSelectedCycleId(preferred.id || '');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadCycleProduction = async (cycleId: string) => {
    if (!cycleId) return;
    setErrorMsg(null);
    try {
      const [allocList, bioList, postList] = await Promise.all([
        listCycleTanks(cycleId),
        listBiometricsForAdmin(cycleId),
        listTankPostsForAdmin(cycleId),
      ]);
      setAllocations(allocList);
      setBiometrics(bioList);
      setPosts(postList);
      if (allocList.length > 0 && !allocList.some((a) => a.tankId === selectedTankId)) {
        setSelectedTankId(allocList[0].tankId);
      }
    } catch {
      setErrorMsg(t.common.genericError);
    }
  };

  useEffect(() => {
    if (selectedCycleId) {
      void loadCycleProduction(selectedCycleId);
    }
  }, [selectedCycleId]);

  const tankPosts = useMemo(
    () =>
      posts
        .filter((p) => p.tankId === selectedTankId)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [posts, selectedTankId]
  );

  const selectedTankName = tanksMap[selectedTankId]?.name || selectedTankId;

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !selectedCycleId || !selectedTankId) return;
    if (!postTitle.trim() || !postText.trim()) {
      setErrorMsg(t.common.requiredField);
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const mediaItems: TankPostMediaItem[] = [];
      for (const file of postFiles.slice(0, 4)) {
        const up = await uploadProductionMedia(selectedCycleId, selectedTankId, file);
        mediaItems.push(up);
      }
      await createTankPost({
        cycleId: selectedCycleId,
        tankId: selectedTankId,
        tankName: selectedTankName,
        date: postDate,
        title: postTitle,
        text: postText,
        media: mediaItems,
        type: postType,
        createdBy: firebaseUser.uid,
      });
      setPostTitle('');
      setPostText('');
      setPostFiles([]);
      await loadCycleProduction(selectedCycleId);
    } catch {
      setErrorMsg(t.common.genericError);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#08324A]/65 border border-[#0E7C86]/10">
        {t.common.loading}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#08324A]">
            {t.phase3.adminProduction.title}
          </h1>
          <p className="text-sm text-[#08324A]/70">{t.phase3.adminProduction.subtitle}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-[32rem] shrink-0">
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#08324A]/70">
              {t.phase3.adminProduction.selectCycle}
            </label>
            <select
              value={selectedCycleId}
              onChange={(e) => setSelectedCycleId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-white text-xs sm:text-sm font-medium text-[#08324A]"
            >
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold text-[#08324A]/70">
              {t.phase3.adminProduction.selectTank}
            </label>
            <select
              value={selectedTankId}
              onChange={(e) => setSelectedTankId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-[#0E7C86]/25 bg-white text-xs sm:text-sm font-medium text-[#08324A]"
            >
              {allocations.map((a) => (
                <option key={a.tankId} value={a.tankId}>
                  {tanksMap[a.tankId]?.name || a.tankId}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#E85D4A]/10 border border-[#E85D4A]/25 text-sm text-[#E85D4A] font-medium">
          {errorMsg}
        </div>
      )}

      {/* Reusable Biometrics Panel */}
      {selectedCycleId && selectedTankId && firebaseUser && (
        <BiometricsPanel
          cycleId={selectedCycleId}
          tankId={selectedTankId}
          tankName={selectedTankName}
          biometrics={biometrics}
          createdBy={firebaseUser.uid}
          onChanged={() => loadCycleProduction(selectedCycleId)}
          allowDelete
        />
      )}

      {/* Tank Posts Form + Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleCreatePost}
          className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase3.adminProduction.newPostTitle}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.phase3.adminFinance.dateLabel}
              </label>
              <input
                type="date"
                value={postDate}
                onChange={(e) => setPostDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-[#08324A]">
                {t.phase3.adminProduction.postTypeLabel}
              </label>
              <select
                value={postType}
                onChange={(e) => setPostType(e.target.value as TankPostType)}
                className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
              >
                {(['povoamento', 'biometria', 'despesca', 'aviso'] as TankPostType[]).map((pt) => (
                  <option key={pt} value={pt}>
                    {t.phase3.postTypes[pt]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.phase3.adminProduction.postTitleLabel}
            </label>
            <input
              type="text"
              maxLength={160}
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.phase3.adminProduction.postTextLabel}
            </label>
            <textarea
              rows={3}
              maxLength={3000}
              value={postText}
              onChange={(e) => setPostText(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#0E7C86]/25 text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[#08324A]">
              {t.phase3.adminProduction.postMediaLabel}
            </label>
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-[#0E7C86]/35 text-xs text-[#0E7C86] cursor-pointer hover:bg-[#F5FAFA]">
              <Upload className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {postFiles.length > 0
                  ? `${postFiles.length} arquivo(s) selecionado(s)`
                  : t.phase2.adminTanks.uploadCover}
              </span>
              <input
                type="file"
                accept="image/*,video/*"
                multiple
                className="hidden"
                onChange={(e) => setPostFiles(Array.from(e.target.files || []))}
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={busy || !selectedTankId}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#F28C28] text-white text-sm font-semibold hover:bg-[#dc7a1a] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.phase3.adminProduction.publishPostBtn}
          </button>
        </form>

        <div className="bg-white rounded-3xl p-6 border border-[#0E7C86]/12 shadow-sm space-y-4">
          <h3 className="font-display text-lg font-bold text-[#08324A]">
            {t.phase3.adminProduction.postsTimelineTitle} ({tankPosts.length})
          </h3>
          {tankPosts.length === 0 ? (
            <p className="text-sm text-[#08324A]/60">{t.phase3.investorTabs.noPostsYet}</p>
          ) : (
            <div className="space-y-3">
              {tankPosts.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl bg-[#F5FAFA] p-4 border border-[#0E7C86]/10 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-bold text-[#0E7C86]">{t.phase3.postTypes[p.type]}</span>
                      <span className="text-[#08324A]/40">·</span>
                      <span className="text-[#08324A]/65 tabular-nums">{p.date}</span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!p.id) return;
                        await deleteTankPost(p.id);
                        await loadCycleProduction(selectedCycleId);
                      }}
                      className="p-1 text-[#E85D4A] hover:bg-[#E85D4A]/10 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <h4 className="font-display text-sm font-bold text-[#08324A]">{p.title}</h4>
                  <p className="text-xs text-[#08324A]/80 leading-relaxed">{p.text}</p>
                  {p.media && p.media.length > 0 && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {p.media.map((m, idx) =>
                        m.kind === 'video' ? (
                          <video
                            key={idx}
                            src={m.url}
                            controls
                            className="w-full rounded-xl max-h-36 bg-black"
                          />
                        ) : (
                          <div
                            key={idx}
                            className="aspect-[4/3] rounded-xl overflow-hidden bg-[#08324A]"
                          >
                            <ImageWithFallback
                              src={m.url}
                              alt={p.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
