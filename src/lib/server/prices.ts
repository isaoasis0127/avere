import 'server-only';
import { unstable_cache } from 'next/cache';

/**
 * 価格（coinPrices コレクション）を読む。
 * coinPrices は公開ページからは読めないルールにしてあり、
 * 「価格閲覧用アカウント」（Firestore の priceViewers に登録したユーザー）でだけ読める。
 */
const apiKey = (process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '').trim();
const projectId = (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '').trim();
const email = (process.env.PRICE_VIEWER_EMAIL ?? '').trim();
const password = process.env.PRICE_VIEWER_PASSWORD ?? '';

let token: { value: string; exp: number } | null = null;

async function viewerToken(): Promise<string> {
  if (token && token.exp > Date.now() + 60_000) return token.value;
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
    cache: 'no-store',
  });
  const data = await res.json();
  if (!res.ok || !data.idToken) throw new Error(`price viewer sign-in failed: ${data?.error?.message ?? res.status}`);
  token = { value: data.idToken, exp: Date.now() + Number(data.expiresIn ?? 3600) * 1000 };
  return token.value;
}

type FsDoc = { name: string; fields?: { price?: { integerValue?: string; doubleValue?: number } } };

async function loadPrices(): Promise<Record<string, number>> {
  if (!apiKey || !projectId || !email || !password) {
    console.error('価格表示版：PRICE_VIEWER_EMAIL / PRICE_VIEWER_PASSWORD が未設定です');
    return {};
  }
  try {
    const t = await viewerToken();
    const out: Record<string, number> = {};
    let pageToken = '';
    do {
      const url = new URL(`https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/coinPrices`);
      url.searchParams.set('pageSize', '300');
      if (pageToken) url.searchParams.set('pageToken', pageToken);
      const res = await fetch(url, { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(`coinPrices read failed: ${data?.error?.message ?? res.status}`);
      for (const d of (data.documents ?? []) as FsDoc[]) {
        const id = d.name.split('/').pop() ?? '';
        const v = d.fields?.price;
        const n = v?.integerValue !== undefined ? Number(v.integerValue) : Number(v?.doubleValue ?? 0);
        if (id && Number.isFinite(n) && n > 0) out[id] = n;
      }
      pageToken = data.nextPageToken ?? '';
    } while (pageToken);
    return out;
  } catch (e) {
    console.error(e);
    return {};
  }
}

/** 管理画面で価格を変えてから価格表示版に反映されるまで最大60秒 */
export const cachedPrices = unstable_cache(loadPrices, ['coin-prices'], { revalidate: 60 });
