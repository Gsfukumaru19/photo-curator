import { put, del, list } from '@vercel/blob';

// Vercel Blob は同名アップロードを許可しないため、上書きはoverwrite:true で対応する
// 案件ごとに prefix を切ることでまとめて削除できるようにしている

function thumbnailKey(projectId: string, photoId: string): string {
  return `projects/${projectId}/thumbnails/${photoId}.jpg`;
}

/**
 * 案件の写真用サムネイル(JPEG) を Blob に保存し、公開URLを返す。
 * 同一photoId の再アップロードは上書きする（再生成ボタン対応）。
 */
export async function uploadPhotoThumbnail(
  projectId: string,
  photoId: string,
  jpegBuffer: Buffer
): Promise<string> {
  const result = await put(thumbnailKey(projectId, photoId), jpegBuffer, {
    access: 'public',
    contentType: 'image/jpeg',
    allowOverwrite: true,
    cacheControlMaxAge: 60 * 60 * 24 * 30, // 30日キャッシュ（レビュー期間想定）
  });
  return result.url;
}

/**
 * 案件配下のすべての Blob を削除する（レビュー完了/案件削除時）。
 */
export async function deleteProjectBlobs(projectId: string): Promise<void> {
  const prefix = `projects/${projectId}/`;
  let cursor: string | undefined;
  do {
    const res = await list({ prefix, cursor, limit: 1000 });
    if (res.blobs.length > 0) {
      await del(res.blobs.map((b) => b.url));
    }
    cursor = res.cursor;
  } while (cursor);
}
