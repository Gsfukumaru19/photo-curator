import NextAuth from 'next-auth';
import Google from 'next-auth/providers/google';
import { DrizzleAdapter } from '@auth/drizzle-adapter';
import { db } from '@/lib/db';
import { users, accounts, sessions, verificationTokens } from '@/lib/db/schema';

export const { handlers, signIn, signOut, auth } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      authorization: {
        params: {
          // Drive APIのフルアクセス + プロフィール
          scope: [
            'openid',
            'email',
            'profile',
            'https://www.googleapis.com/auth/drive',
          ].join(' '),
          access_type: 'offline',
          prompt: 'consent',
        },
      },
    }),
  ],
  session: { strategy: 'database' },
  callbacks: {
    async signIn({ profile }) {
      // 社内ドメイン制限（環境変数で指定された場合のみ）
      const allowedDomain = process.env.ALLOWED_EMAIL_DOMAIN;
      if (allowedDomain && profile?.email) {
        if (!profile.email.endsWith(`@${allowedDomain}`)) {
          return false;
        }
      }
      return true;
    },
    async session({ session, user }) {
      // session に userId を入れて API Route から参照できるように
      if (session.user) {
        session.user.id = user.id;
      }
      return session;
    },
  },
  pages: {
    signIn: '/signin',
  },
});

/**
 * Drive APIを叩くためのアクセストークンを取得する。
 * NextAuth v5 では accounts テーブルから直接取得する必要がある。
 * トークンが期限切れの場合は refresh_token を使ってリフレッシュする。
 */
export async function getGoogleAccessToken(userId: string): Promise<string | null> {
  const { eq, and } = await import('drizzle-orm');
  const result = await db
    .select()
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.provider, 'google')))
    .limit(1);

  const account = result[0];
  if (!account?.access_token) return null;

  // トークンが有効ならそのまま返す
  const now = Math.floor(Date.now() / 1000);
  if (account.expires_at && account.expires_at > now + 60) {
    return account.access_token;
  }

  // 期限切れまたは間近 → リフレッシュ
  if (!account.refresh_token) return null;

  try {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        grant_type: 'refresh_token',
        refresh_token: account.refresh_token,
      }),
    });

    const tokens = await response.json();
    if (!response.ok) {
      console.error('Token refresh failed:', tokens);
      return null;
    }

    // DBを更新
    await db
      .update(accounts)
      .set({
        access_token: tokens.access_token,
        expires_at: Math.floor(Date.now() / 1000) + tokens.expires_in,
      })
      .where(and(eq(accounts.userId, userId), eq(accounts.provider, 'google')));

    return tokens.access_token;
  } catch (e) {
    console.error('Token refresh error:', e);
    return null;
  }
}
