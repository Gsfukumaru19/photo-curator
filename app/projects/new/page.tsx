'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, FolderOpen, Sparkles } from 'lucide-react';
import { Header } from '@/components/header';

export default function NewProjectPage() {
  const router = useRouter();
  const [storeName, setStoreName] = useState('');
  const [folderUrl, setFolderUrl] = useState('');
  const [menuContext, setMenuContext] = useState('');
  const [checkInfo, setCheckInfo] = useState<{
    folderName: string;
    imageCount: number;
  } | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [isCreating, setIsCreating] = useState(false);
  const [analyzeProgress, setAnalyzeProgress] = useState<{
    done: number;
    total: number;
    status: string;
  } | null>(null);

  async function handleCheck() {
    if (!folderUrl) return;
    setIsChecking(true);
    setErrorMsg(null);
    setCheckInfo(null);
    try {
      const res = await fetch('/api/drive/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || '確認に失敗しました');
      } else {
        setCheckInfo({ folderName: data.folderName, imageCount: data.imageCount });
      }
    } catch (e: any) {
      setErrorMsg(e?.message || 'ネットワークエラー');
    } finally {
      setIsChecking(false);
    }
  }

  async function handleStart() {
    if (!storeName || !folderUrl) return;
    setIsCreating(true);
    setErrorMsg(null);
    try {
      // 1. 案件作成
      const createRes = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storeName, folderUrl, menuContext }),
      });
      const createData = await createRes.json();
      if (!createRes.ok) {
        throw new Error(createData.error || '案件作成に失敗しました');
      }
      const projectId = createData.projectId;

      // 2. AI分析を SSE で実行
      setAnalyzeProgress({ done: 0, total: createData.photoCount, status: 'started' });
      await runAnalyze(projectId);

      // 3. レビュー画面へ
      router.push(`/projects/${projectId}`);
    } catch (e: any) {
      setErrorMsg(e?.message || 'エラーが発生しました');
      setIsCreating(false);
    }
  }

  // SSE で /analyze を購読
  async function runAnalyze(projectId: string) {
    return new Promise<void>((resolve, reject) => {
      fetch(`/api/projects/${projectId}/analyze`, { method: 'POST' })
        .then(async (res) => {
          if (!res.body) {
            reject(new Error('分析レスポンスが取得できません'));
            return;
          }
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
                setAnalyzeProgress({
                  done: data.done ?? 0,
                  total: data.total ?? 0,
                  status: data.status,
                });
                if (data.status === 'error') {
                  reject(new Error(data.error || 'AI分析でエラーが発生'));
                  return;
                }
                if (data.status === 'completed') {
                  resolve();
                  return;
                }
              } catch {
                /* skip */
              }
            }
          }
          resolve();
        })
        .catch(reject);
    });
  }

  const showProgress = isCreating && analyzeProgress;
  const pct = showProgress && analyzeProgress.total > 0
    ? Math.round((analyzeProgress.done / analyzeProgress.total) * 100)
    : 0;

  return (
    <div className="min-h-screen" style={{ background: '#1a1611' }}>
      <Header />
      <div className="max-w-4xl mx-auto px-8 py-12">
        <button
          onClick={() => router.push('/projects')}
          className="text-xs tracking-[0.2em] uppercase mb-8 flex items-center gap-1.5 transition-opacity hover:opacity-80"
          style={{ color: '#a09080' }}
        >
          <ChevronLeft className="w-3.5 h-3.5" /> 案件一覧に戻る
        </button>

        <div className="mb-12">
          <div className="text-xs tracking-[0.3em] uppercase mb-3" style={{ color: '#d97757' }}>
            STEP 01 / Import
          </div>
          <h1
            className="text-4xl font-light tracking-tight mb-4"
            style={{ color: '#f5f0e8' }}
          >
            撮影素材の取り込み
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: '#a09080' }}>
            Google Driveのフォルダを指定してください。AIがカテゴリを仮分類し、
            料理写真には店舗情報をもとに料理名候補を提案します。
          </p>
        </div>

        <div className="space-y-5">
          <div className="p-6" style={{ background: '#221d17', border: '1px solid #3a302a' }}>
            <label
              className="block text-xs tracking-[0.2em] uppercase mb-3"
              style={{ color: '#d97757' }}
            >
              店舗情報（料理名の推測精度に影響）
            </label>
            <input
              type="text"
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="例：トラットリア・オルト 銀座本店"
              className="w-full bg-transparent border-b-2 outline-none py-3 text-lg transition-colors"
              style={{
                color: '#f5f0e8',
                borderColor: storeName ? '#d97757' : '#3a302a',
              }}
            />
          </div>

          <div className="p-6" style={{ background: '#221d17', border: '1px solid #3a302a' }}>
            <label
              className="block text-xs tracking-[0.2em] uppercase mb-2"
              style={{ color: '#d97757' }}
            >
              メニュー情報（任意・料理名の精度が大幅向上）
            </label>
            <p className="text-xs mb-3 leading-relaxed" style={{ color: '#7a6f5f' }}>
              メニュー名のリストやURLを貼り付けてください。AIが画像とメニューを照合し、
              実在する料理名で分類します。例：「マルゲリータ / カルボナーラ / ティラミス…」
            </p>
            <textarea
              value={menuContext}
              onChange={(e) => setMenuContext(e.target.value)}
              placeholder="例：&#10;前菜 - 生ハムとメロン / 季節野菜のバーニャカウダ&#10;パスタ - カルボナーラ / 海老のトマトクリーム&#10;メイン - 牛フィレのグリル / 鴨胸肉のロースト&#10;ドルチェ - ティラミス / パンナコッタ"
              rows={6}
              className="w-full bg-transparent border outline-none px-4 py-3 text-sm leading-relaxed resize-y"
              style={{
                color: '#f5f0e8',
                borderColor: menuContext ? '#d97757' : '#3a302a',
                fontFamily: 'inherit',
              }}
            />
            <div className="text-[10px] mt-2 text-right" style={{ color: '#7a6f5f' }}>
              {menuContext.length} / 5000 文字
            </div>
          </div>

          <div className="p-6" style={{ background: '#221d17', border: '1px solid #3a302a' }}>
            <div className="flex items-center gap-3 mb-4">
              <FolderOpen className="w-4 h-4" style={{ color: '#d97757' }} />
              <span
                className="text-xs tracking-[0.2em] uppercase"
                style={{ color: '#d97757' }}
              >
                Google Drive 連携
              </span>
            </div>
            <div className="flex gap-3 mb-3">
              <input
                type="text"
                value={folderUrl}
                onChange={(e) => {
                  setFolderUrl(e.target.value);
                  setCheckInfo(null);
                }}
                placeholder="DriveフォルダのURLまたはID"
                className="flex-1 bg-transparent border outline-none px-4 py-3 text-sm"
                style={{ color: '#f5f0e8', borderColor: '#3a302a' }}
              />
              <button
                onClick={handleCheck}
                disabled={!folderUrl || isChecking}
                className="px-6 py-3 text-xs tracking-[0.15em] uppercase transition-opacity hover:opacity-80 disabled:opacity-50"
                style={{ background: '#3a302a', color: '#a09080' }}
              >
                {isChecking ? '確認中…' : '接続確認'}
              </button>
            </div>
            {checkInfo && (
              <div className="text-xs px-4 py-3" style={{ background: '#2a3d35', color: '#a0c0b0' }}>
                ✓ {checkInfo.folderName}（画像 {checkInfo.imageCount} 枚）に接続できます
              </div>
            )}
            {errorMsg && (
              <div className="text-xs px-4 py-3" style={{ background: '#3d1a1a', color: '#d9a09a' }}>
                {errorMsg}
              </div>
            )}
          </div>

          <button
            onClick={handleStart}
            disabled={!storeName || !checkInfo || isCreating}
            className="w-full p-8 transition-opacity hover:opacity-90 disabled:cursor-not-allowed"
            style={{
              background: storeName && checkInfo ? '#d97757' : '#2a241e',
              opacity: storeName && checkInfo && !isCreating ? 1 : 0.5,
            }}
          >
            <div className="flex items-center justify-center gap-3">
              <Sparkles
                className="w-5 h-5"
                style={{ color: storeName && checkInfo ? '#1a1611' : '#7a6f5f' }}
              />
              <span
                className="text-base tracking-[0.1em]"
                style={{ color: storeName && checkInfo ? '#1a1611' : '#7a6f5f' }}
              >
                AI分析を開始
              </span>
            </div>
            <div
              className="text-xs mt-2"
              style={{
                color: storeName && checkInfo ? '#1a1611' : '#7a6f5f',
                opacity: 0.7,
              }}
            >
              {checkInfo
                ? `${checkInfo.imageCount}枚の画像をClaude Visionで分析します`
                : '先にフォルダの接続確認を行ってください'}
            </div>
          </button>
        </div>

        {showProgress && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center"
            style={{ background: 'rgba(26, 22, 17, 0.95)' }}
          >
            <div className="max-w-md w-full px-8">
              <div
                className="text-xs tracking-[0.3em] uppercase mb-6 text-center"
                style={{ color: '#d97757' }}
              >
                AI Analyzing
              </div>
              <div
                className="text-2xl font-light text-center mb-3"
                style={{ color: '#f5f0e8' }}
              >
                画像を分析しています
              </div>
              <div className="text-xs text-center mb-8" style={{ color: '#a09080' }}>
                {analyzeProgress.done} / {analyzeProgress.total} 枚
              </div>
              <div className="h-px mb-3" style={{ background: '#3a302a' }}>
                <div
                  className="h-full transition-all duration-300"
                  style={{ background: '#d97757', width: `${pct}%` }}
                />
              </div>
              <div className="text-xs text-center" style={{ color: '#7a6f5f' }}>
                {analyzeProgress.status === 'started' && '準備中...'}
                {analyzeProgress.status === 'analyzing' && 'カテゴリ判定 + 料理名推測中'}
                {analyzeProgress.status === 'completed' && '完了'}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
