'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2, X } from 'lucide-react';

export function ProjectDeleteButton({
  projectId,
  storeName,
}: {
  projectId: string;
  storeName: string;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || '削除に失敗しました');
      }
      setConfirming(false);
      router.refresh();
    } catch (e: any) {
      setError(e?.message || 'エラー');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <button
        onClick={() => setConfirming(true)}
        className="p-2 transition-opacity hover:opacity-80"
        style={{ color: '#7a6f5f' }}
        title="案件を削除"
        aria-label="案件を削除"
      >
        <Trash2 className="w-4 h-4" />
      </button>

      {confirming && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4"
          style={{ background: 'rgba(26, 22, 17, 0.85)' }}
          onClick={() => !deleting && setConfirming(false)}
        >
          <div
            className="w-full max-w-md"
            style={{ background: '#221d17', border: '1px solid #3a302a' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="p-6 flex items-center justify-between"
              style={{ borderBottom: '1px solid #3a302a' }}
            >
              <div>
                <div
                  className="text-xs tracking-[0.2em] uppercase mb-1"
                  style={{ color: '#d97a7a' }}
                >
                  Delete Project
                </div>
                <div className="text-base" style={{ color: '#f5f0e8' }}>
                  案件を削除しますか？
                </div>
              </div>
              <button
                onClick={() => setConfirming(false)}
                disabled={deleting}
                style={{ color: '#a09080' }}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-3">
              <div className="text-sm" style={{ color: '#a09080' }}>
                <span style={{ color: '#f5f0e8' }}>{storeName}</span> の案件データ（写真メタ・採否・操作ログ）をすべて削除します。
              </div>
              <div
                className="text-xs px-3 py-2"
                style={{ background: '#2a3d35', color: '#a0c0b0' }}
              >
                ※ Google Drive上のフォルダ・写真ファイルには影響しません
              </div>
              <div className="text-xs" style={{ color: '#d97a7a' }}>
                この操作は取り消せません。
              </div>
              {error && (
                <div className="text-xs px-3 py-2" style={{ background: '#3d1a1a', color: '#d9a09a' }}>
                  {error}
                </div>
              )}
            </div>

            <div
              className="p-6 flex items-center justify-end gap-3"
              style={{ borderTop: '1px solid #3a302a' }}
            >
              <button
                onClick={() => setConfirming(false)}
                disabled={deleting}
                className="px-4 py-2 text-xs tracking-[0.15em] uppercase"
                style={{ color: '#a09080' }}
              >
                キャンセル
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="px-6 py-2 text-xs tracking-[0.15em] uppercase disabled:opacity-50"
                style={{ background: '#d97a7a', color: '#1a1611' }}
              >
                {deleting ? '削除中…' : '削除する'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
