import { NextRequest, NextResponse } from 'next/server';
import { eq, and, desc } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { projects, photoSuggestions, shares } from '@/lib/db/schema';

/**
 * 案件に紐づく提案一覧を取得（ディレクター）。
 */
export async function GET(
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

  // share を JOIN して、案件に紐づくものだけ取得
  const rows = await db
    .select({
      id: photoSuggestions.id,
      photoId: photoSuggestions.photoId,
      suggestedByName: photoSuggestions.suggestedByName,
      suggestedDecision: photoSuggestions.suggestedDecision,
      comment: photoSuggestions.comment,
      status: photoSuggestions.status,
      createdAt: photoSuggestions.createdAt,
      reviewedAt: photoSuggestions.reviewedAt,
      shareLabel: shares.viewerLabel,
    })
    .from(photoSuggestions)
    .innerJoin(shares, eq(photoSuggestions.shareId, shares.id))
    .where(eq(shares.projectId, project.id))
    .orderBy(desc(photoSuggestions.createdAt));

  return NextResponse.json({ suggestions: rows });
}
