import { NextRequest, NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { projects, photos, actionLogs } from '@/lib/db/schema';

const VALID_CATEGORIES = ['dish', 'interior', 'exterior', 'drink', 'other'];
const VALID_DECISIONS = ['adopt', 'reject', null];

/**
 * 写真1枚を更新する。
 * - decision: 'adopt' | 'reject' | null
 * - finalCategory / finalTag: ディレクター編集
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string; photoId: string } }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // 所有者確認
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, params.id), eq(projects.createdBy, session.user.id)))
    .limit(1);
  if (!project) {
    return NextResponse.json({ error: '案件が見つかりません' }, { status: 404 });
  }

  const body = await req.json();
  const updates: Record<string, any> = { updatedAt: new Date() };
  let action = 'edit';
  const payload: Record<string, any> = {};

  if ('decision' in body) {
    const d = body.decision === null ? null : String(body.decision);
    if (!VALID_DECISIONS.includes(d as any)) {
      return NextResponse.json({ error: 'decision が不正です' }, { status: 400 });
    }
    updates.decision = d;
    action = 'decide';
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
  }

  // 後方互換のため旧キー finalDishName でも受け付ける
  if ('finalTag' in body || 'finalDishName' in body) {
    const v = String(body.finalTag ?? body.finalDishName ?? '');
    updates.finalTag = v;
    updates.edited = 1;
    payload.finalTag = v;
  }

  // 該当写真が案件に属しているか確認しつつ更新
  const [updated] = await db
    .update(photos)
    .set(updates)
    .where(and(eq(photos.id, params.photoId), eq(photos.projectId, params.id)))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: '写真が見つかりません' }, { status: 404 });
  }

  // 操作ログ
  await db.insert(actionLogs).values({
    projectId: params.id,
    photoId: updated.id,
    action,
    payload,
    userId: session.user.id,
  });

  return NextResponse.json({ photo: updated });
}
