import Link from 'next/link';
import { Sparkles, Download, Clock, AlertCircle } from 'lucide-react';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { projects, photos } from '@/lib/db/schema';
import { eq, desc, sql } from 'drizzle-orm';
import { Header } from '@/components/header';
import { ProjectDeleteButton } from '@/components/project-delete-button';

const STATUS_LABEL: Record<string, { label: string; color: string; bg: string }> = {
  analyzing: { label: '分析中', color: '#d97757', bg: '#3d2a1a' },
  reviewing: { label: 'レビュー中', color: '#d9c757', bg: '#3d3a1a' },
  completed: { label: '完了', color: '#6b8e7f', bg: '#2a3d35' },
  error: { label: 'エラー', color: '#d97a7a', bg: '#3d1a1a' },
};

export default async function ProjectsPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const rows = await db
    .select({
      id: projects.id,
      storeName: projects.storeName,
      driveFolderName: projects.driveFolderName,
      status: projects.status,
      errorMessage: projects.errorMessage,
      createdAt: projects.createdAt,
      completedAt: projects.completedAt,
      photoCount: sql<number>`(select count(*) from ${photos} where ${photos.projectId} = ${projects.id})::int`,
      adoptedCount: sql<number>`(select count(*) from ${photos} where ${photos.projectId} = ${projects.id} and ${photos.decision} = 'adopt')::int`,
    })
    .from(projects)
    .where(eq(projects.createdBy, session.user.id))
    .orderBy(desc(projects.createdAt))
    .limit(100);

  return (
    <div className="min-h-screen" style={{ background: '#1a1611' }}>
      <Header userName={session.user.name} />
      <div className="max-w-6xl mx-auto px-8 py-12">
        <div className="flex items-center justify-between mb-10">
          <div>
            <div className="text-xs tracking-[0.3em] uppercase mb-2" style={{ color: '#d97757' }}>
              Projects
            </div>
            <h1 className="text-3xl font-light tracking-tight" style={{ color: '#f5f0e8' }}>
              案件一覧
            </h1>
          </div>
          <Link
            href="/projects/new"
            className="px-6 py-3 text-xs tracking-[0.15em] uppercase flex items-center gap-2 transition-opacity hover:opacity-90"
            style={{ background: '#d97757', color: '#1a1611' }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            新規案件を作成
          </Link>
        </div>

        {rows.length === 0 ? (
          <div
            className="text-center py-20"
            style={{ background: '#221d17', border: '1px solid #3a302a' }}
          >
            <div className="text-sm mb-2" style={{ color: '#a09080' }}>
              まだ案件がありません
            </div>
            <div className="text-xs" style={{ color: '#7a6f5f' }}>
              「新規案件を作成」から始めましょう
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((proj) => {
              const status = STATUS_LABEL[proj.status] || STATUS_LABEL.analyzing;
              const targetPath =
                proj.status === 'completed'
                  ? `/projects/${proj.id}/preview`
                  : `/projects/${proj.id}`;
              return (
                <div
                  key={proj.id}
                  className="transition-all"
                  style={{
                    background: '#221d17',
                    border: `1px solid ${proj.status === 'error' ? '#d97757' : '#3a302a'}`,
                  }}
                >
                  <div className="flex items-stretch">
                  <Link
                    href={targetPath}
                    className="flex-1 block p-5 transition-opacity hover:opacity-90"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <div className="text-base" style={{ color: '#f5f0e8' }}>
                            {proj.storeName}
                          </div>
                          <div
                            className="px-2 py-0.5 text-[10px] tracking-wider uppercase"
                            style={{ background: status.bg, color: status.color }}
                          >
                            {status.label}
                          </div>
                        </div>
                        <div className="text-xs font-mono" style={{ color: '#7a6f5f' }}>
                          {proj.driveFolderName || '(フォルダ名なし)'}
                        </div>
                      </div>
                      <div className="flex items-center gap-8 text-xs">
                        <div className="text-right">
                          <div style={{ color: '#7a6f5f' }}>枚数</div>
                          <div className="text-base mt-0.5" style={{ color: '#f5f0e8' }}>
                            {proj.photoCount}
                          </div>
                        </div>
                        <div className="text-right">
                          <div style={{ color: '#7a6f5f' }}>採用</div>
                          <div className="text-base mt-0.5" style={{ color: '#6b8e7f' }}>
                            {proj.adoptedCount}{' '}
                            {proj.photoCount > 0 && (
                              <span className="text-[10px]" style={{ color: '#7a6f5f' }}>
                                ({Math.round((proj.adoptedCount / proj.photoCount) * 100)}%)
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-right">
                          <div style={{ color: '#7a6f5f' }}>処理日</div>
                          <div className="text-sm mt-0.5" style={{ color: '#a09080' }}>
                            {(proj.completedAt || proj.createdAt).toISOString().slice(0, 10)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </Link>
                  <div
                    className="flex items-center px-3"
                    style={{ borderLeft: '1px solid #3a302a' }}
                  >
                    <ProjectDeleteButton
                      projectId={proj.id}
                      storeName={proj.storeName}
                    />
                  </div>
                  </div>
                  {proj.status === 'error' && proj.errorMessage && (
                    <div
                      className="px-5 py-3 flex items-start gap-2 text-xs"
                      style={{ borderTop: '1px solid #3a302a', background: '#2a1a1a' }}
                    >
                      <AlertCircle
                        className="w-3.5 h-3.5 mt-0.5 shrink-0"
                        style={{ color: '#d97757' }}
                      />
                      <div
                        className="font-mono whitespace-pre-wrap leading-relaxed"
                        style={{ color: '#d9a09a' }}
                      >
                        {proj.errorMessage}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div
          className="mt-12 p-5 text-xs flex gap-3"
          style={{ background: '#221d17', border: '1px solid #3a302a', color: '#7a6f5f' }}
        >
          <Clock className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div>
            <div className="mb-1" style={{ color: '#a09080' }}>
              プロトタイプ版です
            </div>
            実際のGoogle Drive連携・Claude Vision API分析が動作します。
            初回は対象フォルダの編集権限を確認してから新規案件を作成してください。
          </div>
        </div>
      </div>
    </div>
  );
}
