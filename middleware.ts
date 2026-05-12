import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Middleware は Edge Runtime で動くため、DB接続は行わない。
 * ここではCookieの存在だけをチェックして、未ログインなら /signin へリダイレクトする。
 * 厳密な認証チェックは各ページの auth() 呼び出し側で行う。
 */
export function middleware(req: NextRequest) {
  const { nextUrl } = req;
  const sessionCookie =
    req.cookies.get('authjs.session-token') ||
    req.cookies.get('__Secure-authjs.session-token') ||
    req.cookies.get('next-auth.session-token') ||
    req.cookies.get('__Secure-next-auth.session-token');

  const isLoggedIn = !!sessionCookie;
  const isAuthPage = nextUrl.pathname.startsWith('/signin');
  const isApiAuth = nextUrl.pathname.startsWith('/api/auth');
  // シェア機能は未ログインユーザーがアクセスする想定なので認証スキップ
  const isPublicShare =
    nextUrl.pathname.startsWith('/share/') ||
    nextUrl.pathname.startsWith('/api/share/');

  if (isApiAuth || isPublicShare) return NextResponse.next();

  if (isAuthPage && isLoggedIn) {
    return NextResponse.redirect(new URL('/projects', nextUrl));
  }

  if (!isLoggedIn && !isAuthPage) {
    return NextResponse.redirect(new URL('/signin', nextUrl));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
};
