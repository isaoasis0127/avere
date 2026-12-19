import { NextResponse, type NextRequest } from 'next/server';

/** 価格表示版（/price 以下）のベーシック認証。共通パスワード1つで入れる（ID は何を入れても・空欄でもよい） */
export function middleware(req: NextRequest) {
  const pass = process.env.PRICE_BASIC_PASSWORD ?? '';
  // 未設定のときは誰も入れないようにする（うっかり公開を防ぐ）
  if (!pass) return new NextResponse('価格表示版はまだ設定されていません。', { status: 503 });

  const auth = req.headers.get('authorization') ?? '';
  if (auth.startsWith('Basic ')) {
    try {
      const [, ...rest] = atob(auth.slice(6)).split(':');
      if (safeEqual(rest.join(':'), pass)) {
        const res = NextResponse.next();
        res.headers.set('X-Robots-Tag', 'noindex, nofollow');
        res.headers.set('Cache-Control', 'private, no-store');
        return res;
      }
    } catch {
      /* 不正なヘッダーは認証失敗として扱う */
    }
  }
  return new NextResponse('認証が必要です。', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="PAC price", charset="UTF-8"', 'Cache-Control': 'no-store' },
  });
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export const config = { matcher: ['/price', '/price/:path*'] };
