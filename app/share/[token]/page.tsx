'use client';

import { useState, useEffect, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { CheckCircle2, XCircle, Send, X, Check } from 'lucide-react';
import { DriveThumbnail } from '@/components/drive-thumbnail';
import { Lightbox } from '@/components/lightbox';
import { CATEGORIES, getCategory } from '@/lib/categories';

type SharePhoto = {
  id: string;
  originalName: string;
  thumbnailUrl: string | null;
  mimeType: string | null;
  finalCategory: string | null;
  finalTag: string | null;
  decision: string | null;
};

type ShareData = {
  share: { token: string; viewerLabel: string | null; expiresAt: string | null };
  project: { id: string; storeName: string; driveFolderName: string | null };
  photos: SharePhoto[];
};

export default function SharePage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [data, setData] = useState<ShareData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [proposalPhotoId, setProposalPhotoId] = useState<string | null>(null);
  const [submittedIds, setSubmittedIds] = useState<Record<string, 'adopt' | 'reject'>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [lightboxId, setLightboxId] = useState<string | null>(null);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  async function bulkSubmit(decision: 'adopt' | 'reject') {
    setBulkError(null);
    if (!name.trim()) {
      setBulkError('上部の入力欄にお名前を入力してください');
      return;
    }
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setBulkSubmitting(true);
    try {
      const res = await fetch(`/api/share/${token}/suggestions/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoIds: ids, name: name.trim(), decision }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || '送信に失敗しました');
      }
      localStorage.setItem('share-viewer-name', name.trim());
      setSubmittedIds((prev) => {
        const next = { ...prev };
        ids.forEach((id) => {
          next[id] = decision;
        });
        return next;
      });
      setSelectedIds(new Set());
    } catch (e: any) {
      setBulkError(e?.message || 'エラー');
    } finally {
      setBulkSubmitting(false);
    }
  }

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/share/${token}`);
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          setError(d.error || 'リンクが無効です');
        } else {
          const d = (await res.json()) as ShareData;
          setData(d);
        }
      } catch (e: any) {
        setError(e?.message || 'ネットワークエラー');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [token]);

  // localStorage から名前を復元
  useEffect(() => {
    const stored = localStorage.getItem('share-viewer-name');
    if (stored) setName(stored);
  }, []);

  const filteredPhotos = useMemo(() => {
    if (!data) return [];
    const list =
      activeFilter === 'all'
        ? [...data.photos]
        : data.photos.filter((p) => p.finalCategory === activeFilter);
    // ファイル名で昇順ソート（数値混在対応）
    return list.sort((a, b) =>
      a.originalName.localeCompare(b.originalName, 'ja', { numeric: true })
    );
  }, [data, activeFilter]);

  // カテゴリ → タグ でグループ化
  const groupedPhotos = useMemo(() => {
    const groups: Record<string, { category: string; tag: string; photos: SharePhoto[] }> = {};
    filteredPhotos.forEach((p) => {
      const category = p.finalCategory || 'other';
      const tag = p.finalTag || '';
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

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#1a1611' }}>
        <div className="text-sm" style={{ color: '#a09080' }}>
          読み込み中...
        </div>
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4" style={{ background: '#1a1611' }}>
        <div className="max-w-md text-center" style={{ color: '#d9a09a' }}>
          <div className="text-xs tracking-[0.3em] uppercase mb-3" style={{ color: '#d97a7a' }}>
            Link unavailable
          </div>
          <div className="text-base">{error || 'リンクが無効です'}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: '#1a1611' }}>
      <div
        className="sticky top-0 z-30 backdrop-blur-md"
        style={{ background: 'rgba(26, 22, 17, 0.92)', borderBottom: '1px solid #3a302a' }}
      >
        <div className="max-w-7xl mx-auto px-8 py-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <div className="text-xs tracking-[0.2em] uppercase" style={{ color: '#d97757' }}>
                Shared Review
              </div>
              <div className="text-lg" style={{ color: '#f5f0e8' }}>
                {data.project.storeName}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  localStorage.setItem('share-viewer-name', e.target.value);
                }}
                placeholder="お名前（提案時に必要）"
                className="bg-transparent border outline-none px-3 py-2 text-xs"
                style={{ color: '#f5f0e8', borderColor: '#3a302a' }}
              />
            </div>
          </div>
          <div className="flex items-center gap-2 mt-4 overflow-x-auto pb-1">
            <button
              onClick={() => setActiveFilter('all')}
              className="px-3 py-1.5 text-xs tracking-wider whitespace-nowrap"
              style={{
                background: activeFilter === 'all' ? '#3a302a' : 'transparent',
                color: activeFilter === 'all' ? '#f5f0e8' : '#a09080',
                border: '1px solid #2a241e',
              }}
            >
              すべて ({data.photos.length})
            </button>
            {CATEGORIES.map((cat) => {
              const count = data.photos.filter((p) => p.finalCategory === cat.id).length;
              if (count === 0) return null;
              return (
                <button
                  key={cat.id}
                  onClick={() => setActiveFilter(cat.id)}
                  className="px-3 py-1.5 text-xs tracking-wider whitespace-nowrap"
                  style={{
                    background: activeFilter === cat.id ? '#3a302a' : 'transparent',
                    color: activeFilter === cat.id ? '#f5f0e8' : '#a09080',
                    border: '1px solid #2a241e',
                  }}
                >
                  {cat.emoji} {cat.label} ({count})
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div
        className="max-w-7xl mx-auto px-8 py-6 text-xs"
        style={{ color: '#7a6f5f' }}
      >
        ディレクターの判定（採用：●、見送り：◯）に対し、別意見があれば「採用提案」「見送り提案」を送信できます。
        提案は別表示で記録され、ディレクターが取り込み判断します。
        複数枚をまとめて提案したい場合は、各写真右下のチェックを使ってください。
      </div>

      {selectedIds.size > 0 && (
        <div
          className="sticky top-[140px] z-20 backdrop-blur-md"
          style={{ background: 'rgba(217, 119, 87, 0.95)' }}
        >
          <div className="max-w-7xl mx-auto px-8 py-3 flex items-center justify-between flex-wrap gap-2">
            <div className="text-sm" style={{ color: '#1a1611' }}>
              {selectedIds.size}枚を選択中
              {bulkError && (
                <span className="text-xs ml-3" style={{ color: '#3d1a1a' }}>
                  {bulkError}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => bulkSubmit('adopt')}
                disabled={bulkSubmitting}
                className="px-4 py-1.5 text-xs tracking-[0.15em] uppercase flex items-center gap-2 disabled:opacity-50"
                style={{ background: '#1a1611', color: '#f5f0e8' }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {bulkSubmitting ? '送信中…' : `採用提案（${selectedIds.size}枚）`}
              </button>
              <button
                onClick={() => bulkSubmit('reject')}
                disabled={bulkSubmitting}
                className="px-4 py-1.5 text-xs tracking-[0.15em] uppercase flex items-center gap-2 disabled:opacity-50"
                style={{ background: '#1a1611', color: '#f5f0e8' }}
              >
                <XCircle className="w-3.5 h-3.5" />
                {bulkSubmitting ? '送信中…' : `見送り提案（${selectedIds.size}枚）`}
              </button>
              <button
                onClick={() => {
                  setSelectedIds(new Set());
                  setBulkError(null);
                }}
                className="p-1.5"
                style={{ color: '#1a1611' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto px-8 pb-12 space-y-12">
        {groupedPhotos.length === 0 && (
          <div className="text-center py-20" style={{ color: '#7a6f5f' }}>
            該当する写真がありません
          </div>
        )}
        {groupedPhotos.map((group) => {
          const groupCat = getCategory(group.category);
          return (
            <div key={`${group.category}__${group.tag}`}>
              <div
                className="flex items-center gap-3 mb-4 pb-3"
                style={{ borderBottom: '1px solid #3a302a' }}
              >
                <span className="text-2xl">{groupCat?.emoji}</span>
                <div>
                  <div
                    className="text-xs tracking-[0.2em] uppercase mb-0.5"
                    style={{ color: groupCat?.color }}
                  >
                    {groupCat?.label}
                  </div>
                  <div className="text-xl" style={{ color: '#f5f0e8' }}>
                    {group.tag || (
                      <span style={{ color: '#7a6f5f' }}>(タグなし)</span>
                    )}
                    <span className="text-sm ml-3" style={{ color: '#7a6f5f' }}>
                      {group.photos.length}枚
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                {group.photos.map((photo) => {
          const cat = getCategory(photo.finalCategory || 'other');
          const submitted = submittedIds[photo.id];
          const isSelected = selectedIds.has(photo.id);
          return (
              <div
                key={photo.id}
                className="relative group"
                style={{
                  background: '#221d17',
                  border: `1px solid ${isSelected ? '#d97757' : '#3a302a'}`,
                }}
              >
                <div
                  className="relative aspect-square overflow-hidden cursor-zoom-in"
                  onClick={() => setLightboxId(photo.id)}
                >
                  <DriveThumbnail url={photo.thumbnailUrl} alt={photo.originalName} />
                  {photo.decision === 'adopt' && (
                    <div
                      className="absolute top-2 left-2 px-2 py-1 flex items-center gap-1"
                      style={{ background: '#6b8e7f' }}
                    >
                      <CheckCircle2 className="w-3 h-3" style={{ color: '#1a1611' }} />
                      <span className="text-[10px] tracking-wider uppercase" style={{ color: '#1a1611' }}>
                        採用
                      </span>
                    </div>
                  )}
                  {photo.decision === 'reject' && (
                    <div
                      className="absolute top-2 left-2 px-2 py-1 flex items-center gap-1"
                      style={{ background: '#3a302a' }}
                    >
                      <XCircle className="w-3 h-3" style={{ color: '#a09080' }} />
                      <span className="text-[10px] tracking-wider uppercase" style={{ color: '#a09080' }}>
                        見送り
                      </span>
                    </div>
                  )}
                  {submitted && (
                    <div
                      className="absolute bottom-2 left-2 px-2 py-1 text-[10px] tracking-wider uppercase"
                      style={{ background: '#d9c757', color: '#1a1611' }}
                    >
                      提案送信済（{submitted === 'adopt' ? '採用' : '見送り'}）
                    </div>
                  )}
                  {/* チェックボックス */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSelect(photo.id);
                    }}
                    className="absolute bottom-2 right-2 w-6 h-6 flex items-center justify-center transition-all"
                    style={{
                      background: isSelected ? '#d97757' : 'rgba(26, 22, 17, 0.7)',
                      border: `1.5px solid ${isSelected ? '#d97757' : '#a09080'}`,
                    }}
                    aria-label="選択"
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" style={{ color: '#1a1611' }} />}
                  </button>
                </div>
                <div className="p-2.5">
                  <div className="text-[10px] mb-1" style={{ color: cat?.color }}>
                    {cat?.emoji} {photo.finalTag || cat?.label}
                  </div>
                  <div className="text-[10px] font-mono mb-2 truncate" style={{ color: '#7a6f5f' }}>
                    {photo.originalName}
                  </div>
                  <button
                    onClick={() => setProposalPhotoId(photo.id)}
                    className="w-full py-1.5 text-[10px] tracking-wider transition-opacity hover:opacity-80"
                    style={{ color: '#d97757', border: '1px solid #3a302a' }}
                  >
                    コメント付きで提案
                  </button>
                </div>
              </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {lightboxId && (
        <Lightbox
          items={filteredPhotos}
          currentId={lightboxId}
          onChange={setLightboxId}
          onClose={() => setLightboxId(null)}
        />
      )}

      {proposalPhotoId && (
        <ProposalDialog
          photo={data.photos.find((p) => p.id === proposalPhotoId)!}
          name={name}
          token={token}
          onClose={() => setProposalPhotoId(null)}
          onSubmitted={(decision) => {
            setSubmittedIds((prev) => ({ ...prev, [proposalPhotoId]: decision }));
            setProposalPhotoId(null);
          }}
        />
      )}
    </div>
  );
}

function ProposalDialog({
  photo,
  name,
  token,
  onClose,
  onSubmitted,
}: {
  photo: SharePhoto;
  name: string;
  token: string;
  onClose: () => void;
  onSubmitted: (decision: 'adopt' | 'reject') => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [decision, setDecision] = useState<'adopt' | 'reject' | null>(null);
  const [comment, setComment] = useState('');
  const [localName, setLocalName] = useState(name);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    if (!decision) {
      setError('採用または見送りを選んでください');
      return;
    }
    if (!localName.trim()) {
      setError('お名前を入力してください');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/share/${token}/suggestions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photoId: photo.id,
          name: localName.trim(),
          decision,
          comment: comment.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || '送信に失敗しました');
      }
      localStorage.setItem('share-viewer-name', localName.trim());
      onSubmitted(decision);
    } catch (e: any) {
      setError(e?.message || 'エラー');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ background: 'rgba(26, 22, 17, 0.85)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md"
        style={{ background: '#221d17', border: '1px solid #3a302a' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="p-5 flex items-center justify-between"
          style={{ borderBottom: '1px solid #3a302a' }}
        >
          <div>
            <div className="text-xs tracking-[0.2em] uppercase" style={{ color: '#d97757' }}>
              Send proposal
            </div>
            <div className="text-sm" style={{ color: '#f5f0e8' }}>
              提案を送信
            </div>
          </div>
          <button onClick={onClose} style={{ color: '#a09080' }}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="aspect-video w-full overflow-hidden">
            <DriveThumbnail url={photo.thumbnailUrl} alt={photo.originalName} />
          </div>

          <div>
            <label className="text-xs tracking-[0.2em] uppercase mb-2 block" style={{ color: '#a09080' }}>
              お名前
            </label>
            <input
              type="text"
              value={localName}
              onChange={(e) => setLocalName(e.target.value)}
              placeholder="例：田中（クライアント）"
              className="w-full bg-transparent border-b-2 outline-none py-2 text-sm"
              style={{ color: '#f5f0e8', borderColor: '#3a302a' }}
            />
          </div>

          <div>
            <label className="text-xs tracking-[0.2em] uppercase mb-2 block" style={{ color: '#a09080' }}>
              提案内容
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setDecision('adopt')}
                className="py-3 text-xs tracking-wider transition-all flex items-center justify-center gap-1.5"
                style={{
                  background: decision === 'adopt' ? '#6b8e7f' : 'transparent',
                  color: decision === 'adopt' ? '#1a1611' : '#6b8e7f',
                  border: `1px solid ${decision === 'adopt' ? '#6b8e7f' : '#3a302a'}`,
                }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                採用提案
              </button>
              <button
                onClick={() => setDecision('reject')}
                className="py-3 text-xs tracking-wider transition-all flex items-center justify-center gap-1.5"
                style={{
                  background: decision === 'reject' ? '#3a302a' : 'transparent',
                  color: '#a09080',
                  border: `1px solid ${decision === 'reject' ? '#a09080' : '#3a302a'}`,
                }}
              >
                <XCircle className="w-3.5 h-3.5" />
                見送り提案
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs tracking-[0.2em] uppercase mb-2 block" style={{ color: '#a09080' }}>
              コメント（任意）
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              placeholder="例：色味が出ているので使いたい"
              className="w-full bg-transparent border outline-none px-3 py-2 text-sm resize-none"
              style={{ color: '#f5f0e8', borderColor: '#3a302a' }}
            />
          </div>

          {error && (
            <div className="text-xs px-3 py-2" style={{ background: '#3d1a1a', color: '#d9a09a' }}>
              {error}
            </div>
          )}
        </div>

        <div
          className="p-5 flex items-center justify-end gap-3"
          style={{ borderTop: '1px solid #3a302a' }}
        >
          <button
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-xs tracking-[0.15em] uppercase"
            style={{ color: '#a09080' }}
          >
            キャンセル
          </button>
          <button
            onClick={handleSubmit}
            disabled={submitting || !decision || !localName.trim()}
            className="px-6 py-2 text-xs tracking-[0.15em] uppercase flex items-center gap-2 disabled:opacity-40"
            style={{ background: '#d97757', color: '#1a1611' }}
          >
            <Send className="w-3.5 h-3.5" />
            {submitting ? '送信中…' : '提案を送る'}
          </button>
        </div>
      </div>
    </div>
  );
}
