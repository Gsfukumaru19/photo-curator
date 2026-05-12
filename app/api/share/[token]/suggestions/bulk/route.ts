import { NextRequest, NextResponse } from 'next/server';
import { eq, and, inArray } from 'drizzle-orm';
import { db } from '@/lib/db';
import { shares, photos, photoSuggestions } from '@/lib/db/schema';

/**
 * 共有先（未認証）からの提案を複数枚まとめて投稿。
 * Body: { photoIds: string[], name: string, decision: 'adopt'|'reject', comment? }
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
  const photoIds: string[] = Array.isArray(body.photoIds) ? body.photoIds : [];
  const name = String(body.name || '').trim().slice(0, 50);
  const decision = String(body.decision || '').trim();
  const comment = body.comment ? String(body.comment).slice(0, 500) : null;

  if (photoIds.length === 0) {
    return NextResponse.json({ error: '対象の写真がありません' }, { status: 400 });
  }
  if (!name) {
    return NextResponse.json({ error: 'お名前を入力してください' }, { status: 400 });
  }
  if (decision !== 'adopt' && decision !== 'reject') {
    return NextResponse.json({ error: 'decisionが不正です' }, { status: 400 });
  }
  if (photoIds.length > 500) {
    return NextResponse.json({ error: '一度に送信できるのは500枚までです' }, { status: 400 });
  }

  // 写真がこの共有の案件に属していることを保証
  const validPhotos = await db
    .select({ id: photos.id })
    .from(photos)
    .where(and(eq(photos.projectId, share.projectId), inArray(photos.id, photoIds)));

  if (validPhotos.length === 0) {
    return NextResponse.json({ error: '対象の写真が見つかりません' }, { status: 404 });
  }

  await db.insert(photoSuggestions).values(
    validPhotos.map((p) => ({
      shareId: share.id,
      photoId: p.id,
      suggestedByName: name,
      suggestedDecision: decision,
      comment,
      status: 'pending',
    }))
  );

  return NextResponse.json({ insertedCount: validPhotos.length });
}
