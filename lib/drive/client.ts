import { google, drive_v3 } from 'googleapis';
import sharp from 'sharp';

const SUPPORTED_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  // HEICはClaude Visionが受け付けないため対象外（手順書 8. 参照）
];

export type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  thumbnailLink?: string;
  createdTime?: string;
  size?: string;
};

/**
 * アクセストークンから drive クライアントを生成する。
 * ユーザーごとに別インスタンスを作る想定。
 */
export function createDriveClient(accessToken: string): drive_v3.Drive {
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });
  return google.drive({ version: 'v3', auth });
}

/**
 * 指定フォルダ内の画像ファイルを列挙する。
 * Drive APIのページネーションを考慮し、すべてのページを取得する。
 *
 * @param drive Drive client
 * @param folderId 対象フォルダID
 * @param maxFiles 上限（デフォルト1000枚 - 仕様書 F-01）
 */
export async function listImageFiles(
  drive: drive_v3.Drive,
  folderId: string,
  maxFiles = 1000
): Promise<DriveFile[]> {
  const files: DriveFile[] = [];
  let pageToken: string | undefined;

  // mimeType を OR でつなぐ
  const mimeQuery = SUPPORTED_MIME_TYPES.map((m) => `mimeType='${m}'`).join(' or ');
  const q = `'${folderId}' in parents and trashed=false and (${mimeQuery})`;

  do {
    const res = await drive.files.list({
      q,
      pageSize: 100,
      pageToken,
      fields: 'nextPageToken, files(id, name, mimeType, parents, thumbnailLink, createdTime, size)',
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });

    if (res.data.files) {
      for (const f of res.data.files) {
        if (!f.id || !f.name || !f.mimeType) continue;
        files.push({
          id: f.id,
          name: f.name,
          mimeType: f.mimeType,
          parents: f.parents || [],
          thumbnailLink: f.thumbnailLink || undefined,
          createdTime: f.createdTime || undefined,
          size: f.size || undefined,
        });
        if (files.length >= maxFiles) {
          return files;
        }
      }
    }
    pageToken = res.data.nextPageToken || undefined;
  } while (pageToken);

  return files;
}

/**
 * フォルダのメタ情報を取得する。
 * フォルダ存在確認、編集権限チェックも兼ねる。
 */
export async function getFolderInfo(
  drive: drive_v3.Drive,
  folderId: string
): Promise<{ id: string; name: string; canEdit: boolean }> {
  const res = await drive.files.get({
    fileId: folderId,
    fields: 'id, name, mimeType, capabilities/canEdit',
    supportsAllDrives: true,
  });

  if (res.data.mimeType !== 'application/vnd.google-apps.folder') {
    throw new Error('指定されたIDはフォルダではありません');
  }

  return {
    id: res.data.id!,
    name: res.data.name || 'untitled',
    canEdit: res.data.capabilities?.canEdit ?? false,
  };
}

/**
 * 画像ファイルの実体をダウンロード → リサイズ → JPEGバッファで返す。
 * Claude Vision API のコスト・速度のため 1024px に縮小し、JPEGに統一する。
 * 返り値の buffer は Blob ストレージへのアップロードにも再利用する。
 */
export async function downloadResizedJpeg(
  drive: drive_v3.Drive,
  fileId: string
): Promise<{ buffer: Buffer; mimeType: 'image/jpeg' }> {
  const res = await drive.files.get(
    {
      fileId,
      alt: 'media',
      supportsAllDrives: true,
    },
    { responseType: 'arraybuffer' }
  );

  const buffer = Buffer.from(res.data as ArrayBuffer);

  const resized = await sharp(buffer)
    .rotate()
    .resize(1024, 1024, {
      fit: 'inside',
      withoutEnlargement: true,
    })
    .jpeg({ quality: 85 })
    .toBuffer();

  return { buffer: resized, mimeType: 'image/jpeg' };
}

/**
 * 画像ファイルの実体をダウンロードしてBase64で返す（後方互換用）。
 */
export async function downloadImageAsBase64(
  drive: drive_v3.Drive,
  fileId: string
): Promise<{ data: string; mimeType: string }> {
  const { buffer, mimeType } = await downloadResizedJpeg(drive, fileId);
  return { data: buffer.toString('base64'), mimeType };
}

/**
 * フォルダを新規作成する。
 */
export async function createFolder(
  drive: drive_v3.Drive,
  name: string,
  parentId: string
): Promise<string> {
  const res = await drive.files.create({
    requestBody: {
      name,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId],
    },
    fields: 'id',
    supportsAllDrives: true,
  });
  return res.data.id!;
}

/**
 * ファイルを別フォルダに移動する（実体コピーは発生しない）。
 */
export async function moveFile(
  drive: drive_v3.Drive,
  fileId: string,
  newParentId: string,
  oldParentId: string
): Promise<void> {
  await drive.files.update({
    fileId,
    addParents: newParentId,
    removeParents: oldParentId,
    fields: 'id, parents',
    supportsAllDrives: true,
  });
}

/**
 * 指数バックオフ付きの汎用リトライヘルパー。
 * Drive APIのレート制限対策（仕様書 F-01 注意点）。
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 3,
  initialDelayMs = 500
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (e: any) {
      lastError = e;
      // レート制限とサーバーエラーのみリトライ
      const code = e?.response?.status || e?.code;
      if (code === 429 || (code >= 500 && code < 600)) {
        await new Promise((r) => setTimeout(r, initialDelayMs * Math.pow(2, i)));
        continue;
      }
      throw e;
    }
  }
  throw lastError;
}
