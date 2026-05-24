import { NextRequest } from 'next/server';
import { eq, and } from 'drizzle-orm';
import { auth, getGoogleAccessToken } from '@/lib/auth';
import { db } from '@/lib/db';
import { projects, photos } from '@/lib/db/schema';
import {
  createDriveClient,
  downloadResizedJpeg,
  withRetry,
} from '@/lib/drive/client';
import { analyzeImage, analyzeImagesInParallel } from '@/lib/ai/analyze';
import { canonicalizeDishName } from '@/lib/utils/normalize';
import { uploadPhotoThumbnail } from '@/lib/storage/blob';

/**
 * AI分析を実行する。
 * Server-Sent Events (SSE) で進捗を配信。
 *
 * クライアント側は EventSource で `/api/projects/[id]/analyze` を購読し、
 * { done, total, status } のJSONを受け取る。
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return new Response('Unauthorized', { status: 401 });
  }
  const userId = session.user.id;

  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, params.id), eq(projects.createdBy, userId)))
    .limit(1);
  if (!project) {
    return new Response('Project not found', { status: 404 });
  }

  const accessToken = await getGoogleAccessToken(userId);
  if (!accessToken) {
    return new Response('Drive auth invalid', { status: 401 });
  }

  // 分析対象の写真（未分析のもの）
  const targetPhotos = await db
    .select()
    .from(photos)
    .where(eq(photos.projectId, project.id));

  const drive = createDriveClient(accessToken);

  // SSE ストリームを返す
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      send({ status: 'started', total: targetPhotos.length, done: 0 });

      // カテゴリごとに既出 tag を保持し、類似名を寄せる
      const seenTagsByCategory: Record<string, string[]> = {};

      try {
        type Outcome = {
          analysis: Awaited<ReturnType<typeof analyzeImage>>;
          thumbnailUrl: string;
        };
        const results = await analyzeImagesInParallel<typeof targetPhotos[number], Outcome>(
          targetPhotos,
          async (photo) => {
            // Drive から 1024px JPEG にして1度だけダウンロード
            const { buffer, mimeType } = await withRetry(() =>
              downloadResizedJpeg(drive, photo.driveFileId)
            );
            // Claude Vision と Blob 保存を並列実行（同じバッファを使い回す）
            const [analysis, thumbnailUrl] = await Promise.all([
              analyzeImage(
                buffer.toString('base64'),
                mimeType,
                project.storeName,
                project.menuContext
              ),
              uploadPhotoThumbnail(project.id, photo.id, buffer),
            ]);
            return { analysis, thumbnailUrl };
          },
          5,
          (done, total) => {
            send({ status: 'analyzing', done, total });
          }
        );

        // 結果をDBに反映
        for (let i = 0; i < targetPhotos.length; i++) {
          const photo = targetPhotos[i];
          const r = results[i];
          if (!r || 'error' in r) {
            // エラーは other / confidence 0 で保存
            await db
              .update(photos)
              .set({
                aiCategory: 'other',
                aiTag: '',
                aiConfidence: 0,
                aiReasoning: r && 'error' in r ? `[error] ${r.error}` : 'no result',
                finalCategory: 'other',
                finalTag: '',
                updatedAt: new Date(),
              })
              .where(eq(photos.id, photo.id));
            continue;
          }

          const { analysis, thumbnailUrl } = r;

          // tag を正規化（同案件内・同カテゴリ内で類似名を寄せる）
          let canonicalTag = analysis.tag;
          if (analysis.tag) {
            const seen = seenTagsByCategory[analysis.category] || [];
            canonicalTag = canonicalizeDishName(analysis.tag, seen);
            if (!seen.includes(canonicalTag)) {
              seen.push(canonicalTag);
              seenTagsByCategory[analysis.category] = seen;
            }
          }

          await db
            .update(photos)
            .set({
              aiCategory: analysis.category,
              aiTag: canonicalTag,
              aiConfidence: analysis.confidence,
              aiReasoning: analysis.reasoning,
              // 編集前なので final も同じ値で初期化
              finalCategory: analysis.category,
              finalTag: canonicalTag,
              // Drive のサムネイルURLは短期失効するため Blob URL で上書きする
              thumbnailUrl,
              updatedAt: new Date(),
            })
            .where(eq(photos.id, photo.id));
        }

        // 案件のステータスを更新
        await db
          .update(projects)
          .set({ status: 'reviewing' })
          .where(eq(projects.id, project.id));

        send({ status: 'completed', done: targetPhotos.length, total: targetPhotos.length });
      } catch (e: any) {
        console.error('Analysis failed:', e);
        // できるだけ多くの情報をメッセージに含める（モデル名/権限/レート制限の特定に必要）
        const baseMsg = e?.message || String(e);
        const status = e?.status || e?.response?.status;
        const code = e?.code || e?.error?.type;
        const detail = [
          baseMsg,
          status ? `status=${status}` : null,
          code ? `code=${code}` : null,
        ]
          .filter(Boolean)
          .join(' | ');
        await db
          .update(projects)
          .set({ status: 'error', errorMessage: detail })
          .where(eq(projects.id, project.id));
        send({ status: 'error', error: detail });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
