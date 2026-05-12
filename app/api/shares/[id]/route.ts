import { NextRequest, NextResponse } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';
import { shares } from '@/lib/db/schema';

/**
 * シェアを失効させる（ディレクターのみ）。
 */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const result = await db
    .delete(shares)
    .where(and(eq(shares.id, params.id), eq(shares.createdBy, session.user.id)))
    .returning({ id: shares.id });

  if (result.length === 0) {
    return NextResponse.json({ error: 'シェアが見つかりません' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
