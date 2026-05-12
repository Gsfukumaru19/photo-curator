import 'dotenv/config';
import { config } from 'dotenv';
import postgres from 'postgres';

config({ path: '.env.local' });

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1 });

const statements = [
  // ① projects.menu_context（②機能用）
  `ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "menu_context" text`,

  // dishName → tag リネーム（タグ化）
  `DO $$
  BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name='photos' AND column_name='ai_dish_name') THEN
      ALTER TABLE "photos" RENAME COLUMN "ai_dish_name" TO "ai_tag";
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name='photos' AND column_name='final_dish_name') THEN
      ALTER TABLE "photos" RENAME COLUMN "final_dish_name" TO "final_tag";
    END IF;
  END $$`,

  // ② shares テーブル（④機能用）
  `CREATE TABLE IF NOT EXISTS "shares" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "project_id" uuid NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
    "token" text NOT NULL UNIQUE,
    "viewer_label" text,
    "expires_at" timestamp,
    "created_by" text NOT NULL REFERENCES "users"("id"),
    "created_at" timestamp NOT NULL DEFAULT now()
  )`,

  // ③ photo_suggestions テーブル（④機能用）
  `CREATE TABLE IF NOT EXISTS "photo_suggestions" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "share_id" uuid NOT NULL REFERENCES "shares"("id") ON DELETE CASCADE,
    "photo_id" uuid NOT NULL REFERENCES "photos"("id") ON DELETE CASCADE,
    "suggested_by_name" text NOT NULL,
    "suggested_decision" text NOT NULL,
    "comment" text,
    "status" text NOT NULL DEFAULT 'pending',
    "created_at" timestamp NOT NULL DEFAULT now(),
    "reviewed_at" timestamp
  )`,
];

try {
  for (const stmt of statements) {
    console.log('Running:', stmt.slice(0, 80).replace(/\s+/g, ' '), '...');
    await sql.unsafe(stmt);
    console.log('  OK');
  }
  console.log('\nAll migrations applied.');
} catch (e) {
  console.error('Migration failed:', e);
  process.exit(1);
} finally {
  await sql.end();
}
