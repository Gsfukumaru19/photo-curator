import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/lib/db';
import { shares, projects, photos } from '@/lib/db/schema';

/**
 * 公開エンドポイント（認証なし）。
 * トークンで案件情報と写真一覧を返す。
 * 期限切れ・存在しないトークンは 404。
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: { token: string } }
) {
  const [share] = await db
    .select()
    .from(shares)
    .where(eq(shares.token, params.token))
    .limit(1);

  if (!share) {
    return NextResponse.json({ error: 'リンクが無効です' }, { status: 404 });
  }
  if (share.expiresAt && share.expiresAt < new Date()) {
    return NextResponse.json({ error: 'リンクの有効期限が切れています' }, { status: 410 });
  }

  const [project] = await db
    .select()
    .from(projects)
    .where(eq(projects.id, share.projectId))
    .limit(1);
  if (!project) {
    return NextResponse.json({ error: '案件が見つかりません' }, { status: 404 });
  }

  const photoList = await db
    .select()
    .from(photos)
    .where(eq(photos.projectId, project.id));

  // 共有先には機密性のあるフィールドは渡さない
  return NextResponse.json({
    share: {
      token: share.token,
      viewerLabel: share.viewerLabel,
      expiresAt: share.expiresAt,
    },
    project: {
      id: project.id,
      storeName: project.storeName,
      driveFolderName: project.driveFolderName,
    },
    photos: photoList.map((p) => ({
      id: p.id,
      originalName: p.originalName,
      thumbnailUrl: p.thumbnailUrl,
      mimeType: p.mimeType,
      finalCategory: p.finalCategory || p.aiCategory,
      finalTag: p.finalTag || p.aiTag,
      decision: p.decision,
    })),
  });
}
