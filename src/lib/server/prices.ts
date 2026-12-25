import 'server-only';
import { unstable_cache } from 'next/cache';
import { COST_KEYS, EMPTY_COST, EMPTY_PRICE_INFO, hasCost, type PriceInfo } from '@/lib/types';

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

type FsNum = { integerValue?: string; doubleValue?: number };
type FsDoc = {
  name: string;
  fields?: { price?: FsNum; soldPrice?: FsNum; inHand?: { booleanValue?: boolean }; memo?: { stringValue?: string }; owner?: { stringValue?: string } } & Partial<
    Record<(typeof COST_KEYS)[number], FsNum>
  >;
};

const num = (v?: FsNum) => (v?.integerValue !== undefined ? Number(v.integerValue) : Number(v?.doubleValue ?? 0));

async function loadPrices(): Promise<PriceInfo> {
  if (!apiKey || !projectId || !email || !password) {
    console.error('価格表示版：PRICE_VIEWER_EMAIL / PRICE_VIEWER_PASSWORD が未設定です');
    return EMPTY_PRICE_INFO;
  }
  try {
    const t = await viewerToken();
    const out: PriceInfo = { prices: {}, soldPrices: {}, inHand: {}, memos: {}, costs: {}, owners: {} };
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
        if (!id) continue;
        const p = num(d.fields?.price);
        const s = num(d.fields?.soldPrice);
        if (Number.isFinite(p) && p > 0) out.prices[id] = p;
        if (Number.isFinite(s) && s > 0) out.soldPrices[id] = s;
        if (d.fields?.inHand?.booleanValue === true) out.inHand[id] = true;
        const memo = d.fields?.memo?.stringValue ?? '';
        if (memo.trim()) out.memos[id] = memo;
        const cost = { ...EMPTY_COST };
        COST_KEYS.forEach((k) => {
          const n = num(d.fields?.[k]);
          cost[k] = Number.isFinite(n) && n > 0 ? n : 0;
        });
        if (hasCost(cost)) out.costs[id] = cost;
        const owner = (d.fields?.owner?.stringValue ?? '').trim();
        if (owner) out.owners[id] = owner;
      }
      pageToken = data.nextPageToken ?? '';
    } while (pageToken);
    return out;
  } catch (e) {
    console.error(e);
    return EMPTY_PRICE_INFO;
  }
}

/** 管理画面で価格を変えてから価格表示版に反映されるまで最大60秒 */
const cachedRaw = unstable_cache(loadPrices, ['coin-prices-v4'], { revalidate: 60 });

/** 以前の形式で残ったキャッシュでも落ちないよう、項目をそろえて返す */
export async function cachedPrices(): Promise<PriceInfo> {
  const x = (await cachedRaw()) as Partial<PriceInfo> | undefined;
  return {
    prices: x?.prices ?? {},
    soldPrices: x?.soldPrices ?? {},
    inHand: x?.inHand ?? {},
    memos: x?.memos ?? {},
    costs: x?.costs ?? {},
    owners: x?.owners ?? {},
  };
}
