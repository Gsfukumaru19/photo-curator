import { NextRequest, NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { auth, getGoogleAccessToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { projects, photos, actionLogs } from '@/lib/db/schema';
import { createDriveClient } from '@/lib/drive/client';
import { buildReorganizePlan, executeReorganize } from '@/lib/drive/reorganize';
import { deleteProjectBlobs } from '@/lib/storage/blob';

/**
 * Drive上で振り分けを実行する（仕様書 F-06）。
 * 全写真の decision が決まっていることが前提。
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, params.id), eq(projects.createdBy, session.user.id)))
    .limit(1);
  if (!project) {
    return NextResponse.json({ error: '案件が見つかりません' }, { status: 404 });
  }

  if (project.status === 'completed') {
    return NextResponse.json(
      { error: 'この案件はすでに振り分け済みです' },
      { status: 400 }
    );
  }

  const accessToken = await getGoogleAccessToken(session.user.id);
  if (!accessToken) {
    return NextResponse.json({ error: 'Drive認証が無効です' }, { status: 401 });
  }

  // 写真一覧
  const allPhotos = await db
    .select()
    .from(photos)
    .where(eq(photos.projectId, project.id));

  // 未判定が残っていないか確認
  const undecided = allPhotos.filter((p) => p.decision !== 'adopt' && p.decision !== 'reject');
  if (undecided.length > 0) {
    return NextResponse.json(
      { error: `未判定の写真が${undecided.length}枚あります` },
      { status: 400 }
    );
  }

  const drive = createDriveClient(accessToken);
  const plan = buildReorganizePlan(project.driveFolderId, allPhotos);

  try {
    const result = await executeReorganize(drive, plan);

    // 移動結果をphotoごとに反映
    for (const m of result.moves) {
      await db
        .update(photos)
        .set({ newParentId: m.newParentId, updatedAt: new Date() })
        .where(eq(photos.id, m.photoId));
    }

    // 操作ログ（一括で1件）
    await db.insert(actionLogs).values({
      projectId: project.id,
      action: 'move',
      payload: {
        movedCount: result.movedCount,
        errorCount: result.errors.length,
        errors: result.errors,
      },
      userId: session.user.id,
    });

    // ステータスを完了に
    await db
      .update(projects)
      .set({ status: 'completed', completedAt: new Date() })
      .where(eq(projects.id, project.id));

    // サムネイルBlobをクリーンアップ（失敗してもレスポンスは成功扱い）
    try {
      await deleteProjectBlobs(project.id);
      await db
        .update(photos)
        .set({ thumbnailUrl: null })
        .where(eq(photos.projectId, project.id));
    } catch (cleanupErr) {
      console.error('Blob cleanup after reorganize failed:', cleanupErr);
    }

    return NextResponse.json({
      movedCount: result.movedCount,
      errorCount: result.errors.length,
      errors: result.errors,
    });
  } catch (e: any) {
    console.error('Reorganize failed:', e);
    return NextResponse.json(
      { error: e?.message || '振り分けに失敗しました' },
      { status: 500 }
    );
  }
}
