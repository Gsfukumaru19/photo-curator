'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ArrowRight, X, CheckCircle2, XCircle, Share2, Inbox, Pencil, RefreshCw, AlertCircle } from 'lucide-react';
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { Header } from '@/components/header';
import { StatBadge } from '@/components/stat-badge';
import { FilterChip } from '@/components/filter-chip';
import { PhotoGroup, type PhotoGroupData } from '@/components/photo-group';
import { EditModal } from '@/components/edit-modal';
import { ShortcutHelp } from '@/components/shortcut-help';
import { ShareDialog } from '@/components/share-dialog';
import { SuggestionsDialog, type Suggestion } from '@/components/suggestions-dialog';
import { BulkEditPanel } from '@/components/bulk-edit-panel';
import { Lightbox } from '@/components/lightbox';
import { CostApprovalDialog } from '@/components/cost-approval-dialog';
import { estimateRebuildThumbnailsCost, type CostEstimate } from '@/lib/utils/cost';
import { CATEGORIES } from '@/lib/categories';
import type { Photo, Project } from '@/lib/db/schema';

export default function ReviewPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const projectId = params.id;

  const [project, setProject] = useState<Project | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingPhotoId, setEditingPhotoId] = useState<string | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [draggingPhotoId, setDraggingPhotoId] = useState<string | null>(null);
  const [showShare, setShowShare] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [showBulkEdit, setShowBulkEdit] = useState(false);
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const lastSelectedIdRef = useRef<string | null>(null);
  const [marquee, setMarquee] = useState<{
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
    additive: boolean;
    initial: Set<string>;
  } | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [rebuildProgress, setRebuildProgress] = useState<{
    done: number;
    total: number;
    status: string;
  } | null>(null);
  const [rebuildError, setRebuildError] = useState<string | null>(null);
  const [rebuildApproval, setRebuildApproval] = useState<{
    open: boolean;
    estimate: CostEstimate;
  } | null>(null);

  const handleRebuildThumbnails = useCallback(() => {
    setRebuildError(null);
    const count = photos.length;
    setRebuildApproval({
      open: true,
      estimate: estimateRebuildThumbnailsCost(count),
    });
  }, [photos.length]);

  const runRebuildThumbnails = useCallback(async () => {
    setRebuildApproval(null);
    setRebuildError(null);
    setRebuildProgress({ done: 0, total: 0, status: 'started' });
    let errorMessage: string | null = null;
    try {
      const res = await fetch(`/api/projects/${projectId}/rebuild-thumbnails`, {
        method: 'POST',
      });
      if (!res.body) throw new Error('レスポンスが取得できません');
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const ev of events) {
          const line = ev.split('\n').find((l) => l.startsWith('data: '));
          if (!line) continue;
          try {
            const data = JSON.parse(line.slice(6));
            setRebuildProgress({
              done: data.done ?? 0,
              total: data.total ?? 0,
              status: data.status,
            });
            if (data.status === 'error') {
              errorMessage = data.error || 'サムネイル再生成でエラーが発生しました';
            }
          } catch {
            /* skip */
          }
        }
      }
      // 完了後に最新写真データを再取得
      const reload = await fetch(`/api/projects/${projectId}/photos`);
      if (reload.ok) {
        const d = await reload.json();
        setPhotos(d.photos);
      }
    } catch (e: any) {
      errorMessage = e?.message || 'サムネイル再生成に失敗しました';
    } finally {
      // 完了表示を一瞬見せてからクローズ
      setTimeout(() => setRebuildProgress(null), 800);
      if (errorMessage) setRebuildError(errorMessage);
    }
  }, [projectId]);

  // 提案一覧を取得
  const loadSuggestions = useCallback(async () => {
    try {
      const res = await fetch(`/api/projects/${projectId}/suggestions`);
      if (res.ok) {
        const d = await res.json();
        setSuggestions(d.suggestions || []);
      }
    } catch {
      /* skip */
    }
  }, [projectId]);

  useEffect(() => {
    loadSuggestions();
  }, [loadSuggestions]);

  const pendingByPhoto = useMemo(() => {
    const map = new Map<string, number>();
    suggestions
      .filter((s) => s.status === 'pending')
      .forEach((s) => map.set(s.photoId, (map.get(s.photoId) || 0) + 1));
    return map;
  }, [suggestions]);
  const pendingCount = useMemo(
    () => suggestions.filter((s) => s.status === 'pending').length,
    [suggestions]
  );

  // D&D：8px動かしてからドラッグ判定（クリックと両立）
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  // データ取得
  useEffect(() => {
    async function load() {
      const res = await fetch(`/api/projects/${projectId}/photos`);
      if (!res.ok) {
        router.push('/projects');
        return;
      }
      const data = await res.json();
      setProject(data.project);
      setPhotos(data.photos);
      setLoading(false);
    }
    load();
  }, [projectId, router]);

  // 採否更新
  const updateDecision = useCallback(
    async (id: string, decision: 'adopt' | 'reject') => {
      // 楽観更新
      setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, decision } : p)));
      try {
        await fetch(`/api/projects/${projectId}/photos/${id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ decision }),
        });
      } catch (e) {
        console.error(e);
      }
    },
    [projectId]
  );

  // 一括採否
  const bulkUpdate = useCallback(
    async (decision: 'adopt' | 'reject') => {
      const ids = Array.from(selectedIds);
      if (ids.length === 0) return;
      setPhotos((prev) =>
        prev.map((p) => (selectedIds.has(p.id) ? { ...p, decision } : p))
      );
      setSelectedIds(new Set());
      await fetch(`/api/projects/${projectId}/photos/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoIds: ids, decision }),
      });
    },
    [projectId, selectedIds]
  );

  // グループ単位の一括（採否）
  const bulkUpdateGroup = useCallback(
    async (categoryId: string, tag: string, decision: 'adopt' | 'reject') => {
      const targets = photos.filter((p) => {
        const cat = p.finalCategory || p.aiCategory;
        const t = p.finalTag || p.aiTag || '';
        return cat === categoryId && t === tag;
      });
      const ids = targets.map((t) => t.id);
      if (ids.length === 0) return;
      setPhotos((prev) =>
        prev.map((p) => (ids.includes(p.id) ? { ...p, decision } : p))
      );
      await fetch(`/api/projects/${projectId}/photos/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoIds: ids, decision }),
      });
    },
    [projectId, photos]
  );

  // 選択写真の一括変更（カテゴリ/タグ）— グループ横断
  const bulkEditSelected = useCallback(
    async (updates: { finalCategory?: string; finalTag?: string }) => {
      const ids = Array.from(selectedIds);
      if (ids.length === 0) return;

      // 楽観更新
      setPhotos((prev) =>
        prev.map((p) =>
          selectedIds.has(p.id)
            ? {
                ...p,
                finalCategory: updates.finalCategory ?? p.finalCategory,
                finalTag: updates.finalTag ?? p.finalTag,
                edited: 1,
              }
            : p
        )
      );
      setShowBulkEdit(false);
      setSelectedIds(new Set());
      await fetch(`/api/projects/${projectId}/photos/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoIds: ids, ...updates }),
      });
    },
    [projectId, selectedIds]
  );

  // グループ単位の一括（カテゴリ/タグ変更）
  const bulkRenameGroup = useCallback(
    async (
      categoryId: string,
      tag: string,
      updates: { finalCategory?: string; finalTag?: string }
    ) => {
      const targets = photos.filter((p) => {
        const cat = p.finalCategory || p.aiCategory;
        const t = p.finalTag || p.aiTag || '';
        return cat === categoryId && t === tag;
      });
      const ids = targets.map((p) => p.id);
      if (ids.length === 0) return;

      // 楽観更新
      setPhotos((prev) =>
        prev.map((p) =>
          ids.includes(p.id)
            ? {
                ...p,
                finalCategory: updates.finalCategory ?? p.finalCategory,
                finalTag: updates.finalTag ?? p.finalTag,
                edited: 1,
              }
            : p
        )
      );
      await fetch(`/api/projects/${projectId}/photos/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoIds: ids, ...updates }),
      });
    },
    [projectId, photos]
  );

  // 編集保存
  const savePhotoEdit = useCallback(
    async (id: string, updates: { finalCategory: string; finalTag: string }) => {
      setPhotos((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...updates, edited: 1 } : p))
      );
      await fetch(`/api/projects/${projectId}/photos/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
    },
    [projectId]
  );

  // D&D で別カテゴリへ移動
  const handleDragStart = useCallback((e: DragStartEvent) => {
    setDraggingPhotoId(String(e.active.id));
  }, []);

  const handleDragEnd = useCallback(
    async (e: DragEndEvent) => {
      setDraggingPhotoId(null);
      if (!e.over) return;
      const overId = String(e.over.id);
      if (!overId.startsWith('category-')) return;
      const newCategory = overId.slice('category-'.length);

      const photoId = String(e.active.id);
      const photo = photos.find((p) => p.id === photoId);
      if (!photo) return;
      const currentCategory = photo.finalCategory || photo.aiCategory;
      if (currentCategory === newCategory) return;

      // カテゴリ変更：tag は既存値を引き継ぎ（カテゴリ間で重複しても問題ない）
      const finalTag = photo.finalTag || photo.aiTag || '';

      // 楽観更新
      setPhotos((prev) =>
        prev.map((p) =>
          p.id === photoId
            ? { ...p, finalCategory: newCategory, finalTag, edited: 1 }
            : p
        )
      );
      try {
        await fetch(`/api/projects/${projectId}/photos/${photoId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ finalCategory: newCategory, finalTag }),
        });
      } catch (err) {
        console.error(err);
      }
    },
    [photos, projectId]
  );

  // 画面表示順（グループ→グループ内ファイル名昇順）にフラット化したID列。
  // Shift+クリックの範囲選択はこの順序で判定する。
  const displayOrderIdsRef = useRef<string[]>([]);

  const toggleSelect = useCallback(
    (
      id: string,
      modifiers?: { shiftKey?: boolean; metaKey?: boolean; ctrlKey?: boolean }
    ) => {
      const shift = !!modifiers?.shiftKey;
      const last = lastSelectedIdRef.current;
      if (shift && last && last !== id) {
        const order = displayOrderIdsRef.current;
        const a = order.indexOf(last);
        const b = order.indexOf(id);
        if (a !== -1 && b !== -1) {
          const [lo, hi] = a <= b ? [a, b] : [b, a];
          const range = order.slice(lo, hi + 1);
          setSelectedIds((prev) => {
            const next = new Set(prev);
            range.forEach((rid) => next.add(rid));
            return next;
          });
          lastSelectedIdRef.current = id;
          return;
        }
      }
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      lastSelectedIdRef.current = id;
    },
    []
  );

  // ショートカット
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (editingPhotoId || showShortcuts) return;
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if ((e.key === 'a' || e.key === 'A') && selectedIds.size > 0) {
        bulkUpdate('adopt');
      }
      if ((e.key === 'r' || e.key === 'R') && selectedIds.size > 0) {
        bulkUpdate('reject');
      }
      if (e.key === 'Escape') setSelectedIds(new Set());
      if (e.key === '?') setShowShortcuts(true);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [editingPhotoId, showShortcuts, selectedIds, bulkUpdate]);

  // 統計
  const stats = useMemo(() => {
    const adopted = photos.filter((p) => p.decision === 'adopt').length;
    const rejected = photos.filter((p) => p.decision === 'reject').length;
    const undecided = photos.filter(
      (p) => p.decision !== 'adopt' && p.decision !== 'reject'
    ).length;
    return { total: photos.length, adopted, rejected, undecided };
  }, [photos]);

  // フィルタ後（ファイル名昇順でソート）
  const filteredPhotos = useMemo(() => {
    let list: Photo[];
    if (activeFilter === 'all') list = photos;
    else if (activeFilter === 'undecided') list = photos.filter((p) => !p.decision);
    else list = photos.filter((p) => (p.finalCategory || p.aiCategory) === activeFilter);
    return [...list].sort((a, b) =>
      a.originalName.localeCompare(b.originalName, 'ja', { numeric: true })
    );
  }, [photos, activeFilter]);

  // グループ化（全カテゴリで tag ごとにサブグループ化）
  const groupedPhotos = useMemo<PhotoGroupData[]>(() => {
    const groups: Record<string, PhotoGroupData> = {};
    filteredPhotos.forEach((p) => {
      const category = p.finalCategory || p.aiCategory || 'other';
      const tag = p.finalTag || p.aiTag || '';
      const key = `${category}__${tag}`;
      if (!groups[key]) groups[key] = { category, tag, photos: [] };
      groups[key].photos.push(p);
    });
    const order = ['dish', 'drink', 'interior', 'exterior', 'other'];
    return Object.values(groups).sort((a, b) => {
      const co = order.indexOf(a.category) - order.indexOf(b.category);
      if (co !== 0) return co;
      return a.tag.localeCompare(b.tag);
    });
  }, [filteredPhotos]);

  // 表示順フラットID列を更新（PhotoGroup と同じ並び順）
  useEffect(() => {
    const ids: string[] = [];
    groupedPhotos.forEach((g) => {
      [...g.photos]
        .sort((a, b) =>
          a.originalName.localeCompare(b.originalName, 'ja', { numeric: true })
        )
        .forEach((p) => ids.push(p.id));
    });
    displayOrderIdsRef.current = ids;
  }, [groupedPhotos]);

  // 矩形ドラッグ選択：window レベルで move/up を捕捉する
  useEffect(() => {
    if (!marquee) return;
    const onMove = (ev: MouseEvent) => {
      setMarquee((m) =>
        m ? { ...m, currentX: ev.clientX, currentY: ev.clientY } : m
      );
      // ライブプレビュー：現在の矩形と交差する PhotoCard を選択に反映
      const left = Math.min(marquee.startX, ev.clientX);
      const right = Math.max(marquee.startX, ev.clientX);
      const top = Math.min(marquee.startY, ev.clientY);
      const bottom = Math.max(marquee.startY, ev.clientY);
      const cards = document.querySelectorAll<HTMLElement>('[data-photocard-id]');
      const hit = new Set<string>();
      cards.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (!(r.right < left || r.left > right || r.bottom < top || r.top > bottom)) {
          const id = el.dataset.photocardId;
          if (id) hit.add(id);
        }
      });
      setSelectedIds(() => {
        const base = marquee.additive ? new Set(marquee.initial) : new Set<string>();
        hit.forEach((id) => base.add(id));
        return base;
      });
    };
    const onUp = () => {
      setMarquee(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [marquee]);

  const handleGridMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      const tgt = e.target as HTMLElement;
      // PhotoCard 内（カード本体の上）でのドラッグは通常操作に任せる。
      // ただし Shift/⌘/Ctrl 押下時は矩形選択を強制発動。
      const onCard = tgt.closest('[data-photocard-id]');
      const onInteractive = tgt.closest('button, input, a, textarea, select');
      const forceMarquee = e.shiftKey || e.metaKey || e.ctrlKey;
      if (onInteractive) return;
      if (onCard && !forceMarquee) return;
      e.preventDefault();
      setMarquee({
        startX: e.clientX,
        startY: e.clientY,
        currentX: e.clientX,
        currentY: e.clientY,
        additive: forceMarquee,
        initial: new Set(selectedIds),
      });
    },
    [selectedIds]
  );

  // タグ補完用：カテゴリごとの既出タグ
  const tagsByCategory = useMemo(() => {
    const map = new Map<string, Set<string>>();
    photos.forEach((p) => {
      const c = p.finalCategory || p.aiCategory || 'other';
      const t = p.finalTag || p.aiTag || '';
      if (!t) return;
      if (!map.has(c)) map.set(c, new Set());
      map.get(c)!.add(t);
    });
    const out: Record<string, string[]> = {};
    map.forEach((set, k) => {
      out[k] = Array.from(set).sort();
    });
    return out;
  }, [photos]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#1a1611' }}>
        <div className="text-sm" style={{ color: '#a09080' }}>
          読み込み中...
        </div>
      </div>
    );
  }

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
    <div className="min-h-screen" style={{ background: '#1a1611' }}>
      <Header />

      <div
        className="sticky top-0 z-30 backdrop-blur-md"
        style={{ background: 'rgba(26, 22, 17, 0.92)', borderBottom: '1px solid #3a302a' }}
      >
        <div className="max-w-7xl mx-auto px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-6">
              <div>
                <div
                  className="text-xs tracking-[0.2em] uppercase"
                  style={{ color: '#d97757' }}
                >
                  STEP 02 / Review
                </div>
                <div className="text-lg" style={{ color: '#f5f0e8' }}>
                  {project?.storeName || '店舗未設定'}
                </div>
              </div>
              <div className="flex items-center gap-4 ml-8">
                <StatBadge label="採用" count={stats.adopted} color="#6b8e7f" />
                <StatBadge label="見送り" count={stats.rejected} color="#7a7a7a" />
                <StatBadge label="未判定" count={stats.undecided} color="#d97757" highlight />
                <div className="text-xs" style={{ color: '#7a6f5f' }}>
                  / 全{stats.total}枚
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowSuggestions(true)}
                className="text-xs tracking-[0.15em] uppercase px-3 py-2 transition-opacity hover:opacity-80 flex items-center gap-1.5 relative"
                style={{ color: pendingCount > 0 ? '#d9c757' : '#a09080' }}
                title="共有先からの提案"
              >
                <Inbox className="w-3.5 h-3.5" />
                提案
                {pendingCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] rounded-full"
                    style={{ background: '#d9c757', color: '#1a1611' }}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
              <button
                onClick={() => setShowShare(true)}
                className="text-xs tracking-[0.15em] uppercase px-3 py-2 transition-opacity hover:opacity-80 flex items-center gap-1.5"
                style={{ color: '#a09080' }}
              >
                <Share2 className="w-3.5 h-3.5" />
                シェア
              </button>
              <button
                onClick={handleRebuildThumbnails}
                className="text-xs tracking-[0.15em] uppercase px-3 py-2 transition-opacity hover:opacity-80 flex items-center gap-1.5"
                style={{ color: '#a09080' }}
                title="サムネイルが表示されない時に押してください"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                画像再生成
              </button>
              <button
                onClick={() => setShowShortcuts(true)}
                className="text-xs tracking-[0.15em] uppercase px-3 py-2 transition-opacity hover:opacity-80"
                style={{ color: '#a09080' }}
              >
                ショートカット
              </button>
              <button
                onClick={() => router.push(`/projects/${projectId}/preview`)}
                disabled={stats.undecided > 0}
                className="px-6 py-2.5 text-xs tracking-[0.15em] uppercase transition-all flex items-center gap-2"
                style={{
                  background: stats.undecided === 0 ? '#d97757' : '#2a241e',
                  color: stats.undecided === 0 ? '#1a1611' : '#7a6f5f',
                  cursor: stats.undecided === 0 ? 'pointer' : 'not-allowed',
                }}
              >
                振り分けプレビュー
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 mt-4 overflow-x-auto pb-1">
            <FilterChip
              label="すべて"
              count={photos.length}
              active={activeFilter === 'all'}
              onClick={() => setActiveFilter('all')}
            />
            <FilterChip
              label="未判定"
              count={stats.undecided}
              accent
              active={activeFilter === 'undecided'}
              onClick={() => setActiveFilter('undecided')}
            />
            <div className="w-px h-5 mx-2" style={{ background: '#3a302a' }} />
            {CATEGORIES.map((cat) => {
              const count = photos.filter(
                (p) => (p.finalCategory || p.aiCategory) === cat.id
              ).length;
              // ドラッグ中は0件カテゴリも表示（移動先として使う）
              if (count === 0 && !draggingPhotoId) return null;
              return (
                <FilterChip
                  key={cat.id}
                  label={`${cat.emoji} ${cat.label}`}
                  count={count}
                  active={activeFilter === cat.id}
                  onClick={() => setActiveFilter(cat.id)}
                  droppableId={`category-${cat.id}`}
                />
              );
            })}
          </div>
        </div>
      </div>

      {(project?.status === 'error' || rebuildError) && (
        <div
          className="max-w-7xl mx-auto px-8 pt-4"
        >
          <div
            className="p-4 flex items-start gap-3"
            style={{ background: '#3d1a1a', border: '1px solid #d97757' }}
          >
            <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" style={{ color: '#d97757' }} />
            <div className="flex-1 min-w-0">
              <div
                className="text-xs tracking-[0.2em] uppercase mb-1"
                style={{ color: '#d97757' }}
              >
                {project?.status === 'error' ? 'AI 分析エラー' : 'サムネイル再生成エラー'}
              </div>
              <div
                className="text-xs font-mono whitespace-pre-wrap leading-relaxed"
                style={{ color: '#d9a09a' }}
              >
                {rebuildError || project?.errorMessage || '詳細不明のエラーが発生しました'}
              </div>
              <div className="text-[10px] mt-2" style={{ color: '#a09080' }}>
                各写真の編集ボタンから「AI判断理由」も確認できます。
              </div>
            </div>
            <button
              onClick={() => setRebuildError(null)}
              className="p-1.5 shrink-0"
              style={{ color: '#a09080' }}
              aria-label="閉じる"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {selectedIds.size > 0 && (
        <div
          className="sticky top-[120px] z-20 backdrop-blur-md"
          style={{ background: 'rgba(217, 119, 87, 0.95)' }}
        >
          <div className="max-w-7xl mx-auto px-8 py-3 flex items-center justify-between">
            <div className="text-sm" style={{ color: '#1a1611' }}>
              {selectedIds.size}枚を選択中
              <span className="text-xs opacity-70 ml-2">
                A: 採用 / R: 見送り / Esc: 解除
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowBulkEdit(true)}
                className="px-4 py-1.5 text-xs tracking-[0.15em] uppercase flex items-center gap-2"
                style={{ background: '#1a1611', color: '#f5f0e8' }}
                title="選択した写真のカテゴリ/タグを一括変更"
              >
                <Pencil className="w-3.5 h-3.5" /> カテゴリ/タグ変更
              </button>
              <button
                onClick={() => bulkUpdate('adopt')}
                className="px-4 py-1.5 text-xs tracking-[0.15em] uppercase flex items-center gap-2"
                style={{ background: '#1a1611', color: '#f5f0e8' }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> 一括採用
              </button>
              <button
                onClick={() => bulkUpdate('reject')}
                className="px-4 py-1.5 text-xs tracking-[0.15em] uppercase flex items-center gap-2"
                style={{ background: '#1a1611', color: '#f5f0e8' }}
              >
                <XCircle className="w-3.5 h-3.5" /> 一括見送り
              </button>
              <button
                onClick={() => setSelectedIds(new Set())}
                className="p-1.5"
                style={{ color: '#1a1611' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        ref={gridRef}
        onMouseDown={handleGridMouseDown}
        className="max-w-7xl mx-auto px-8 py-8 space-y-12 select-none"
        style={{ userSelect: marquee ? 'none' : undefined }}
      >
        {groupedPhotos.length === 0 && (
          <div className="text-center py-20" style={{ color: '#7a6f5f' }}>
            該当する写真がありません
          </div>
        )}
        {groupedPhotos.map((group) => (
          <PhotoGroup
            key={`${group.category}__${group.tag}`}
            group={group}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
            onDecide={updateDecision}
            onBulkGroup={bulkUpdateGroup}
            onBulkRename={bulkRenameGroup}
            onEdit={(id) => setEditingPhotoId(id)}
            tagsByCategory={tagsByCategory}
            pendingByPhoto={pendingByPhoto}
            onOpenSuggestions={() => setShowSuggestions(true)}
            onOpenLightbox={(id) => setLightboxId(id)}
          />
        ))}
      </div>

      {editingPhotoId && (
        <EditModal
          photo={photos.find((p) => p.id === editingPhotoId)!}
          tagsByCategory={tagsByCategory}
          onSave={(updates) => {
            savePhotoEdit(editingPhotoId, updates);
            setEditingPhotoId(null);
          }}
          onClose={() => setEditingPhotoId(null)}
        />
      )}

      {showShortcuts && <ShortcutHelp onClose={() => setShowShortcuts(false)} />}

      {rebuildProgress && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: 'rgba(26, 22, 17, 0.95)' }}
        >
          <div className="max-w-md w-full px-8">
            <div
              className="text-xs tracking-[0.3em] uppercase mb-6 text-center"
              style={{ color: '#d97757' }}
            >
              Rebuilding Thumbnails
            </div>
            <div
              className="text-2xl font-light text-center mb-3"
              style={{ color: '#f5f0e8' }}
            >
              サムネイルを再生成しています
            </div>
            <div className="text-xs text-center mb-8" style={{ color: '#a09080' }}>
              {rebuildProgress.done} / {rebuildProgress.total} 枚
            </div>
            <div className="h-px mb-3" style={{ background: '#3a302a' }}>
              <div
                className="h-full transition-all duration-300"
                style={{
                  background: '#d97757',
                  width:
                    rebuildProgress.total > 0
                      ? `${Math.round((rebuildProgress.done / rebuildProgress.total) * 100)}%`
                      : '0%',
                }}
              />
            </div>
            <div className="text-xs text-center" style={{ color: '#7a6f5f' }}>
              {rebuildProgress.status === 'started' && '準備中...'}
              {rebuildProgress.status === 'analyzing' && 'Driveから取得 → Blobに保存中'}
              {rebuildProgress.status === 'completed' && '完了'}
              {rebuildProgress.status === 'error' && 'エラーが発生しました'}
            </div>
          </div>
        </div>
      )}

      {showBulkEdit && (
        <BulkEditPanel
          count={selectedIds.size}
          tagsByCategory={tagsByCategory}
          onApply={bulkEditSelected}
          onClose={() => setShowBulkEdit(false)}
        />
      )}

      {lightboxId && (
        <Lightbox
          items={filteredPhotos.map((p) => ({
            id: p.id,
            originalName: p.originalName,
            thumbnailUrl: p.thumbnailUrl,
          }))}
          currentId={lightboxId}
          onChange={setLightboxId}
          onClose={() => setLightboxId(null)}
        />
      )}

      {rebuildApproval && (
        <CostApprovalDialog
          open={rebuildApproval.open}
          title={`サムネイルを再生成しますか？（${photos.length}枚）`}
          description="Google Drive から画像を再ダウンロードして Vercel Blob に保存し直します。AI分析は再実行されません。"
          estimate={rebuildApproval.estimate}
          approveLabel="承認して再生成開始"
          onApprove={runRebuildThumbnails}
          onCancel={() => setRebuildApproval(null)}
        />
      )}

      {marquee && (
        <div
          className="fixed pointer-events-none z-40"
          style={{
            left: Math.min(marquee.startX, marquee.currentX),
            top: Math.min(marquee.startY, marquee.currentY),
            width: Math.abs(marquee.currentX - marquee.startX),
            height: Math.abs(marquee.currentY - marquee.startY),
            background: 'rgba(217, 119, 87, 0.15)',
            border: '1px solid #d97757',
          }}
        />
      )}

      <ShareDialog projectId={projectId} open={showShare} onClose={() => setShowShare(false)} />
      <SuggestionsDialog
        projectId={projectId}
        photos={photos}
        open={showSuggestions}
        onClose={() => setShowSuggestions(false)}
        onChanged={() => {
          loadSuggestions();
          // 採用処理で photos.decision が変わるので再取得
          fetch(`/api/projects/${projectId}/photos`)
            .then((r) => r.json())
            .then((d) => setPhotos(d.photos || []));
        }}
      />

      {/* ドラッグ中：全カテゴリのドロップバーを画面下部に固定表示 */}
      {draggingPhotoId && (
        <div
          className="fixed bottom-0 left-0 right-0 z-40 backdrop-blur-md"
          style={{
            background: 'rgba(26, 22, 17, 0.95)',
            borderTop: '1px solid #d97757',
          }}
        >
          <div className="max-w-7xl mx-auto px-8 py-4">
            <div
              className="text-[10px] tracking-[0.3em] uppercase mb-3"
              style={{ color: '#d97757' }}
            >
              Drop to change category
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {CATEGORIES.map((cat) => {
                const count = photos.filter(
                  (p) => (p.finalCategory || p.aiCategory) === cat.id
                ).length;
                return (
                  <FilterChip
                    key={cat.id}
                    label={`${cat.emoji} ${cat.label}`}
                    count={count}
                    active={false}
                    droppableId={`category-${cat.id}`}
                    onClick={() => {}}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
    </DndContext>
  );
}
