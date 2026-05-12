import { NextRequest, NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { projects, photos } from '@/lib/db/schema';

export async function GET(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // 案件の所有者確認
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, params.id), eq(projects.createdBy, session.user.id)))
    .limit(1);
  if (!project) {
    return NextResponse.json({ error: '案件が見つかりません' }, { status: 404 });
  }

  const list = await db
    .select()
    .from(photos)
    .where(eq(photos.projectId, params.id));

  return NextResponse.json({ project, photos: list });
}
