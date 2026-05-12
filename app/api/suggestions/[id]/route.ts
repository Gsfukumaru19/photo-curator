import { NextRequest, NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import {
  photoSuggestions,
  shares,
  projects,
  photos,
  actionLogs,
} from '@/lib/db/schema';

/**
 * 提案を採用 or 却下する。
 * - 'accepted': photos.decision を提案内容で上書き
 * - 'rejected': 何もしない（status のみ更新）
 *
 * Body: { action: 'accept' | 'reject' }
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || '');
  if (action !== 'accept' && action !== 'reject') {
    return NextResponse.json({ error: 'actionが不正です' }, { status: 400 });
  }

  // 提案 → share → project の所有者を確認
  const [row] = await db
    .select({
      suggestion: photoSuggestions,
      project: projects,
    })
    .from(photoSuggestions)
    .innerJoin(shares, eq(photoSuggestions.shareId, shares.id))
    .innerJoin(projects, eq(shares.projectId, projects.id))
    .where(
      and(
        eq(photoSuggestions.id, params.id),
        eq(projects.createdBy, session.user.id)
      )
    )
    .limit(1);

  if (!row) {
    return NextResponse.json({ error: '提案が見つかりません' }, { status: 404 });
  }
  const { suggestion, project } = row;

  if (action === 'accept') {
    // 写真の decision を上書き
    await db
      .update(photos)
      .set({
        decision: suggestion.suggestedDecision,
        updatedAt: new Date(),
      })
      .where(eq(photos.id, suggestion.photoId));

    await db.insert(actionLogs).values({
      projectId: project.id,
      photoId: suggestion.photoId,
      action: 'decide',
      payload: {
        decision: suggestion.suggestedDecision,
        source: 'suggestion',
        suggestionId: suggestion.id,
        suggestedBy: suggestion.suggestedByName,
      },
      userId: session.user.id,
    });
  }

  await db
    .update(photoSuggestions)
    .set({
      status: action === 'accept' ? 'accepted' : 'rejected',
      reviewedAt: new Date(),
    })
    .where(eq(photoSuggestions.id, suggestion.id));

  return NextResponse.json({ ok: true });
}
