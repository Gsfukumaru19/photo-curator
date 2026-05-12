'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  ChevronLeft,
  AlertTriangle,
  FolderTree,
  FolderOpen,
  Download,
  ArrowRight,
  Check,
} from 'lucide-react';
import { Header } from '@/components/header';
import { CATEGORIES, getCategory } from '@/lib/categories';
import type { Photo, Project } from '@/lib/db/schema';

export default function PreviewPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const projectId = params.id;

  const [project, setProject] = useState<Project | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);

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
      // すでに完了済み案件なら結果表示にジャンプ
      if (data.project.status === 'completed') {
        setDone(true);
      }
    }
    load();
  }, [projectId, router]);

  const adopted = useMemo(() => photos.filter((p) => p.decision === 'adopt'), [photos]);
  const rejected = useMemo(() => photos.filter((p) => p.decision === 'reject'), [photos]);

  // 採用フォルダ構造
  const folderStructure = useMemo(() => {
    const out: Record<string, Record<string, Photo[]>> = {};
    adopted.forEach((p) => {
      const catId = p.finalCategory || p.aiCategory || 'other';
      const cat = getCategory(catId);
      const catLabel = cat?.label || 'その他';
      if (!out[catLabel]) out[catLabel] = {};
      // 全カテゴリで tag をサブフォルダにする
      const tag = (p.finalTag || p.aiTag || '').trim();
      const sub = tag || '_';
      if (!out[catLabel][sub]) out[catLabel][sub] = [];
      out[catLabel][sub].push(p);
    });
    return out;
  }, [adopted]);

  async function execute() {
    setExecuting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/execute`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '振り分けに失敗しました');
      }
      setShowDialog(false);
      setDone(true);
    } catch (e: any) {
      setErrorMsg(e?.message || 'エラー');
    } finally {
      setExecuting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: '#1a1611' }}>
        <div className="text-sm" style={{ color: '#a09080' }}>
          読み込み中...
        </div>
      </div>
    );
  }

  if (done) {
    const adoptedRate =
      photos.length > 0 ? Math.round((adopted.length / photos.length) * 100) : 0;
    return (
      <div className="min-h-screen" style={{ background: '#1a1611' }}>
        <Header />
        <div className="max-w-3xl mx-auto px-8 py-20 text-center">
          <div
            className="inline-flex items-center justify-center w-16 h-16 mb-6"
            style={{ background: '#2a3d35' }}
          >
            <Check className="w-8 h-8" style={{ color: '#6b8e7f' }} />
          </div>
          <div className="text-xs tracking-[0.3em] uppercase mb-3" style={{ color: '#6b8e7f' }}>
            Completed
          </div>
          <h1 className="text-3xl font-light mb-4" style={{ color: '#f5f0e8' }}>
            振り分けが完了しました
          </h1>
          <p className="text-sm mb-10" style={{ color: '#a09080' }}>
            {project?.storeName} の{photos.length}枚を整理しました
          </p>

          <div className="grid grid-cols-3 gap-4 mb-10">
            <Stat label="採用" value={adopted.length} color="#6b8e7f" />
            <Stat label="見送り" value={rejected.length} color="#7a7a7a" />
            <Stat label="採用率" value={`${adoptedRate}%`} color="#f5f0e8" />
          </div>

          <div className="flex items-center justify-center gap-3">
            <a
              href={`/api/projects/${projectId}/log`}
              className="px-5 py-3 text-xs tracking-[0.15em] uppercase flex items-center gap-2 transition-opacity hover:opacity-80"
              style={{
                background: '#2a241e',
                color: '#a09080',
                border: '1px solid #3a302a',
              }}
            >
              <Download className="w-3.5 h-3.5" />
              操作ログCSVをダウンロード
            </a>
            <button
              onClick={() => router.push('/projects')}
              className="px-5 py-3 text-xs tracking-[0.15em] uppercase transition-opacity hover:opacity-90"
              style={{ background: '#d97757', color: '#1a1611' }}
            >
              案件一覧に戻る
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: '#1a1611' }}>
      <Header />
      <div className="max-w-6xl mx-auto px-8 py-12">
        <button
          onClick={() => router.push(`/projects/${projectId}`)}
          className="text-xs tracking-[0.2em] uppercase mb-6 flex items-center gap-1.5 transition-opacity hover:opacity-80"
          style={{ color: '#a09080' }}
        >
          <ChevronLeft className="w-3.5 h-3.5" /> レビューに戻る
        </button>

        <div className="mb-10">
          <div className="text-xs tracking-[0.3em] uppercase mb-3" style={{ color: '#d97757' }}>
            STEP 03 / Preview
          </div>
          <h1 className="text-3xl font-light tracking-tight mb-3" style={{ color: '#f5f0e8' }}>
            振り分けプレビュー
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: '#a09080' }}>
            この内容でGoogle Drive内のフォルダを再構成します。
          </p>
        </div>

        <div
          className="p-5 mb-8 flex gap-4"
          style={{ background: '#2a1a14', border: '1px solid #6b4030' }}
        >
          <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: '#d97757' }} />
          <div>
            <div className="text-sm font-medium mb-2" style={{ color: '#f5f0e8' }}>
              実行前の確認事項
            </div>
            <ul className="text-xs space-y-1" style={{ color: '#a09080' }}>
              <li>・元のファイルは「移動」されます。元の場所から消えます。</li>
              <li>・操作ログCSVが自動生成されます（万一のリカバリー用）。</li>
              <li>・実行後の取り消しはGoogle Driveの操作履歴から手動で行う必要があります。</li>
            </ul>
          </div>
        </div>

        <div className="mb-8">
          <div className="flex items-center gap-2 mb-4">
            <FolderTree className="w-4 h-4" style={{ color: '#6b8e7f' }} />
            <span className="text-xs tracking-[0.2em] uppercase" style={{ color: '#6b8e7f' }}>
              01_採用 ({adopted.length}枚)
            </span>
          </div>
          <div className="overflow-hidden" style={{ background: '#221d17', border: '1px solid #3a302a' }}>
            {Object.keys(folderStructure).length === 0 ? (
              <div className="p-8 text-center text-xs" style={{ color: '#7a6f5f' }}>
                採用された写真がありません
              </div>
            ) : (
              Object.entries(folderStructure).map(([catLabel, subfolders], idx) => (
                <div key={catLabel} style={{ borderTop: idx > 0 ? '1px solid #3a302a' : 'none' }}>
                  <div className="px-5 py-3 flex items-center gap-2" style={{ background: '#2a241e' }}>
                    <FolderOpen className="w-4 h-4" style={{ color: '#d97757' }} />
                    <span className="text-sm" style={{ color: '#f5f0e8' }}>
                      {catLabel}
                    </span>
                    <span className="text-xs ml-2" style={{ color: '#7a6f5f' }}>
                      {Object.values(subfolders).flat().length}枚
                    </span>
                  </div>
                  {Object.entries(subfolders).map(([subName, items]) => (
                    <div
                      key={subName}
                      className="px-5 py-2 ml-4 flex items-center justify-between"
                      style={{ borderTop: '1px solid #2a241e' }}
                    >
                      <div className="flex items-center gap-2">
                        {subName !== '_' && (
                          <FolderOpen className="w-3.5 h-3.5" style={{ color: '#a09080' }} />
                        )}
                        <span
                          className="text-sm"
                          style={{ color: subName === '_' ? '#7a6f5f' : '#a09080' }}
                        >
                          {subName === '_' ? `（直下に${items.length}枚）` : subName}
                        </span>
                      </div>
                      {subName !== '_' && (
                        <span className="text-xs" style={{ color: '#7a6f5f' }}>
                          {items.length}枚
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="mb-10">
          <div className="flex items-center gap-2 mb-4">
            <FolderTree className="w-4 h-4" style={{ color: '#7a7a7a' }} />
            <span className="text-xs tracking-[0.2em] uppercase" style={{ color: '#7a7a7a' }}>
              02_見送り ({rejected.length}枚)
            </span>
          </div>
          <div className="px-5 py-4" style={{ background: '#221d17', border: '1px solid #3a302a' }}>
            <div className="text-sm" style={{ color: '#a09080' }}>
              {rejected.length}枚を一括で格納（カテゴリ分けなし）
            </div>
          </div>
        </div>

        <div
          className="flex items-center justify-end gap-3 pt-6"
          style={{ borderTop: '1px solid #3a302a' }}
        >
          <a
            href={`/api/projects/${projectId}/log`}
            className="px-5 py-3 text-xs tracking-[0.15em] uppercase flex items-center gap-2 transition-opacity hover:opacity-80"
            style={{ background: '#2a241e', color: '#a09080', border: '1px solid #3a302a' }}
          >
            <Download className="w-3.5 h-3.5" />
            操作ログCSVをDL
          </a>
          <button
            onClick={() => setShowDialog(true)}
            className="px-8 py-3 text-xs tracking-[0.15em] uppercase flex items-center gap-2 transition-opacity hover:opacity-90"
            style={{ background: '#d97757', color: '#1a1611' }}
          >
            Driveに振り分けを実行
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {showDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4"
          style={{ background: 'rgba(26, 22, 17, 0.85)' }}
        >
          <div
            className="w-full max-w-md"
            style={{ background: '#221d17', border: '1px solid #6b4030' }}
          >
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <AlertTriangle className="w-5 h-5" style={{ color: '#d97757' }} />
                <div className="text-base" style={{ color: '#f5f0e8' }}>
                  振り分けを実行しますか？
                </div>
              </div>
              <p className="text-sm mb-2" style={{ color: '#a09080' }}>
                この内容でDrive上のフォルダを再構成します。元の場所からファイルは移動されます。
              </p>
              <p className="text-xs" style={{ color: '#7a6f5f' }}>
                この操作は元に戻せません（CSVログでロールバック可能）。
              </p>
              {errorMsg && (
                <div className="mt-4 px-3 py-2 text-xs" style={{ background: '#3d1a1a', color: '#d9a09a' }}>
                  {errorMsg}
                </div>
              )}
            </div>
            <div className="p-4 flex items-center justify-end gap-3" style={{ borderTop: '1px solid #3a302a' }}>
              <button
                onClick={() => {
                  setShowDialog(false);
                  setErrorMsg(null);
                }}
                disabled={executing}
                className="px-4 py-2 text-xs tracking-[0.15em] uppercase"
                style={{ color: '#a09080' }}
              >
                キャンセル
              </button>
              <button
                onClick={execute}
                disabled={executing}
                className="px-5 py-2 text-xs tracking-[0.15em] uppercase"
                style={{ background: '#d97757', color: '#1a1611' }}
              >
                {executing ? '実行中…' : '実行する'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: number | string; color: string }) {
  return (
    <div className="p-5" style={{ background: '#221d17', border: '1px solid #3a302a' }}>
      <div className="text-xs tracking-wider mb-2" style={{ color: '#7a6f5f' }}>
        {label}
      </div>
      <div className="text-3xl font-light" style={{ color }}>
        {value}
      </div>
    </div>
  );
}
