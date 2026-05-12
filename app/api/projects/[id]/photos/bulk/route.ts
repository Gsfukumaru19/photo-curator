import { NextRequest, NextResponse } from 'next/server';
import { eq, and, inArray } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { projects, photos, actionLogs } from '@/lib/db/schema';

const VALID_CATEGORIES = ['dish', 'interior', 'exterior', 'drink', 'other'];

/**
 * 一括更新（仕様書 F-03 グループ単位の一括処理）。
 * body 受付:
 *   - photoIds: string[]                       （必須）
 *   - decision?: 'adopt' | 'reject' | null     採否一括
 *   - finalCategory?: string                   カテゴリ一括変更
 *   - finalTag?: string                        タグ一括変更
 *
 * decision / finalCategory / finalTag は同時指定可能。
 */
export async function POST(
  req: NextRequest,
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

  const body = await req.json();
  const photoIds: string[] = Array.isArray(body.photoIds) ? body.photoIds : [];
  if (photoIds.length === 0) {
    return NextResponse.json({ error: 'photoIds が空です' }, { status: 400 });
  }

  const updates: Record<string, any> = { updatedAt: new Date() };
  const payload: Record<string, any> = { photoIds, bulk: true };
  let action: 'decide' | 'edit' = 'decide';

  if ('decision' in body) {
    const d = body.decision === null ? null : String(body.decision);
    if (!['adopt', 'reject', null].includes(d as any)) {
      return NextResponse.json({ error: 'decision が不正です' }, { status: 400 });
    }
    updates.decision = d;
    payload.decision = d;
  }

  if ('finalCategory' in body) {
    const c = String(body.finalCategory);
    if (!VALID_CATEGORIES.includes(c)) {
      return NextResponse.json({ error: 'category が不正です' }, { status: 400 });
    }
    updates.finalCategory = c;
    updates.edited = 1;
    payload.finalCategory = c;
    action = 'edit';
  }

  if ('finalTag' in body) {
    updates.finalTag = String(body.finalTag || '');
    updates.edited = 1;
    payload.finalTag = updates.finalTag;
    action = 'edit';
  }

  if (Object.keys(updates).length === 1) {
    return NextResponse.json({ error: '更新内容がありません' }, { status: 400 });
  }

  await db
    .update(photos)
    .set(updates)
    .where(and(eq(photos.projectId, params.id), inArray(photos.id, photoIds)));

  await db.insert(actionLogs).values({
    projectId: params.id,
    action,
    payload,
    userId: session.user.id,
  });

  return NextResponse.json({ updatedCount: photoIds.length });
}
