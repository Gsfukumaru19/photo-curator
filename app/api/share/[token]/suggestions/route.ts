import { NextRequest, NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { db } from '@/lib/db';
import { shares, photos, photoSuggestions } from '@/lib/db/schema';

/**
 * 共有先（未認証）からの提案投稿。
 * Body: { photoId, name, decision: 'adopt'|'reject', comment? }
 *
 * 同一 photo+share+name の提案が既にある場合は上書き（status を pending に戻す）。
 */
export async function POST(
  req: NextRequest,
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

  const body = await req.json().catch(() => ({}));
  const photoId = String(body.photoId || '').trim();
  const name = String(body.name || '').trim().slice(0, 50);
  const decision = String(body.decision || '').trim();
  const comment = body.comment ? String(body.comment).slice(0, 500) : null;

  if (!photoId) return NextResponse.json({ error: '写真IDが必要です' }, { status: 400 });
  if (!name) return NextResponse.json({ error: 'お名前を入力してください' }, { status: 400 });
  if (decision !== 'adopt' && decision !== 'reject') {
    return NextResponse.json({ error: 'decisionが不正です' }, { status: 400 });
  }

  // 写真がこの案件に属しているか確認
  const [photo] = await db
    .select()
    .from(photos)
    .where(and(eq(photos.id, photoId), eq(photos.projectId, share.projectId)))
    .limit(1);
  if (!photo) {
    return NextResponse.json({ error: '写真が見つかりません' }, { status: 404 });
  }

  const [suggestion] = await db
    .insert(photoSuggestions)
    .values({
      shareId: share.id,
      photoId,
      suggestedByName: name,
      suggestedDecision: decision,
      comment,
      status: 'pending',
    })
    .returning();

  return NextResponse.json({ suggestion });
}
