// 仕様書 5.2 のデータモデルに準拠
import {
  pgTable,
  text,
  timestamp,
  uuid,
  real,
  jsonb,
  primaryKey,
  integer,
} from 'drizzle-orm/pg-core';

// ---------- NextAuth用テーブル ----------
export const users = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name'),
  email: text('email').notNull().unique(),
  emailVerified: timestamp('emailVerified', { mode: 'date' }),
  image: text('image'),
});

export const accounts = pgTable(
  'accounts',
  {
    userId: text('userId').notNull().references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    provider: text('provider').notNull(),
    providerAccountId: text('providerAccountId').notNull(),
    refresh_token: text('refresh_token'),
    access_token: text('access_token'),
    expires_at: integer('expires_at'),
    token_type: text('token_type'),
    scope: text('scope'),
    id_token: text('id_token'),
    session_state: text('session_state'),
  },
  (account) => ({
    compositePk: primaryKey({ columns: [account.provider, account.providerAccountId] }),
  })
);

export const sessions = pgTable('sessions', {
  sessionToken: text('sessionToken').primaryKey(),
  userId: text('userId').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expires: timestamp('expires', { mode: 'date' }).notNull(),
});

export const verificationTokens = pgTable(
  'verificationTokens',
  {
    identifier: text('identifier').notNull(),
    token: text('token').notNull(),
    expires: timestamp('expires', { mode: 'date' }).notNull(),
  },
  (vt) => ({
    compositePk: primaryKey({ columns: [vt.identifier, vt.token] }),
  })
);

// ---------- アプリ用テーブル ----------
export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  storeName: text('store_name').notNull(),
  driveFolderId: text('drive_folder_id').notNull(),
  driveFolderName: text('drive_folder_name'),
  // 店舗の参考情報。食べログURL/公式サイトURL/メニューテキストなど。
  // AI分析時にプロンプトへ注入し、料理名推測の精度を上げる。
  menuContext: text('menu_context'),
  status: text('status').notNull().default('analyzing'),
  // 'analyzing' | 'reviewing' | 'completed' | 'error'
  errorMessage: text('error_message'),
  createdBy: text('created_by').notNull().references(() => users.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  completedAt: timestamp('completed_at'),
});

export const photos = pgTable('photos', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  driveFileId: text('drive_file_id').notNull(),
  originalName: text('original_name').notNull(),
  thumbnailUrl: text('thumbnail_url'),
  mimeType: text('mime_type'),

  // AIが付けた初期値
  aiCategory: text('ai_category'),
  // タグ（旧 dishName）。dish/drink ではメニュー名、interior ではエリア種別、
  // exterior では看板/ファサード等、other ではメニュー表/スタッフ等。
  aiTag: text('ai_tag'),
  aiConfidence: real('ai_confidence'),
  aiReasoning: text('ai_reasoning'),

  // ディレクター編集後の確定値
  finalCategory: text('final_category'),
  finalTag: text('final_tag'),
  decision: text('decision'), // null | 'adopt' | 'reject'

  // 移動の追跡
  originalParentId: text('original_parent_id'),
  newParentId: text('new_parent_id'),

  edited: integer('edited').notNull().default(0), // 0/1 (boolean代用)
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const actionLogs = pgTable('action_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  photoId: uuid('photo_id').references(() => photos.id, { onDelete: 'set null' }),
  action: text('action').notNull(), // 'decide' | 'edit' | 'move' | 'rollback'
  payload: jsonb('payload'),
  userId: text('user_id').references(() => users.id),
  timestamp: timestamp('timestamp').notNull().defaultNow(),
});

// ---------- 共有機能 (F-10 発展版) ----------
// クライアント等の社外向けに案件をURL共有するためのトークン
export const shares = pgTable('shares', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').notNull().references(() => projects.id, { onDelete: 'cascade' }),
  // 共有URLに含むトークン（推測困難なUUID）
  token: text('token').notNull().unique(),
  // 共有相手の表示名（例：「クライアント」「○○社」）— ディレクター画面で表示
  viewerLabel: text('viewer_label'),
  // 任意の有効期限。null の場合は無期限
  expiresAt: timestamp('expires_at'),
  createdBy: text('created_by').notNull().references(() => users.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

// 共有先のユーザーが送る、写真の採否提案
export const photoSuggestions = pgTable('photo_suggestions', {
  id: uuid('id').primaryKey().defaultRandom(),
  shareId: uuid('share_id').notNull().references(() => shares.id, { onDelete: 'cascade' }),
  photoId: uuid('photo_id').notNull().references(() => photos.id, { onDelete: 'cascade' }),
  // 提案者の名前（必須・サーバ側で空文字を弾く）
  suggestedByName: text('suggested_by_name').notNull(),
  // 提案内容
  suggestedDecision: text('suggested_decision').notNull(), // 'adopt' | 'reject'
  comment: text('comment'),
  // ディレクター側のステータス
  status: text('status').notNull().default('pending'), // 'pending' | 'accepted' | 'rejected'
  createdAt: timestamp('created_at').notNull().defaultNow(),
  reviewedAt: timestamp('reviewed_at'),
});

// ---------- 型エクスポート ----------
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
export type Photo = typeof photos.$inferSelect;
export type NewPhoto = typeof photos.$inferInsert;
export type ActionLog = typeof actionLogs.$inferSelect;
export type Share = typeof shares.$inferSelect;
export type PhotoSuggestion = typeof photoSuggestions.$inferSelect;
