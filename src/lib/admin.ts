'use client';

import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { toCoin } from './coins';
import type { AiDraft, Coin, CoinFields, CoinImage, CoinIntro, Inquiry, InquiryStatus, LabelRead, PriceInfo } from './types';
import { COST_KEYS, EMPTY_COST, MEMO_MAX, OWNER_MAX, hasCost, type CoinCost } from './types';

// ---------- 権限 ----------

/** admins/{uid} ドキュメントが存在するユーザーだけが管理者 */
export async function checkIsAdmin(uid: string): Promise<boolean> {
  try {
    const d = await getDoc(doc(db(), 'admins', uid));
    return d.exists();
  } catch {
    return false;
  }
}

// ---------- コイン ----------

export async function listAllCoins(): Promise<Coin[]> {
  const snap = await getDocs(collection(db(), 'coins'));
  return snap.docs.map((d) => toCoin(d.id, d.data())).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getCoin(id: string): Promise<Coin | null> {
  const d = await getDoc(doc(db(), 'coins', id));
  return d.exists() ? toCoin(d.id, d.data()) : null;
}

export function newCoinId(): string {
  return doc(collection(db(), 'coins')).id;
}

export async function createCoin(id: string, fields: CoinFields) {
  await setDoc(doc(db(), 'coins', id), {
    ...fields,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateCoin(id: string, fields: Partial<CoinFields>) {
  await updateDoc(doc(db(), 'coins', id), { ...fields, updatedAt: serverTimestamp() });
}

export async function setCoinPublished(id: string, published: boolean) {
  await updateCoin(id, { published });
}

export async function deleteCoin(coin: Coin) {
  await deleteDoc(doc(db(), 'coins', coin.id));
  await deleteDoc(doc(db(), 'coinPrivate', coin.id)).catch(() => undefined);
  await deleteDoc(doc(db(), 'coinPrices', coin.id)).catch(() => undefined);
  await Promise.all(coin.images.map((i) => removeImage(i.path)));
}

// ---------- 価格・成約価格・手元（価格表示版 /price と管理画面だけ。公開ページからは読めない） ----------

function readCost(x: Record<string, unknown>): CoinCost {
  const c = { ...EMPTY_COST };
  COST_KEYS.forEach((k) => {
    const n = Number(x[k] ?? 0);
    c[k] = Number.isFinite(n) && n > 0 ? n : 0;
  });
  return c;
}

export async function getCoinInternal(id: string): Promise<{ price: number; memo: string; cost: CoinCost; owner: string }> {
  const d = await getDoc(doc(db(), 'coinPrices', id));
  if (!d.exists()) return { price: 0, memo: '', cost: { ...EMPTY_COST }, owner: '' };
  const x = d.data();
  return { price: Number(x.price ?? 0), memo: String(x.memo ?? ''), cost: readCost(x), owner: String(x.owner ?? '') };
}

export async function listPriceInfo(): Promise<PriceInfo> {
  const snap = await getDocs(collection(db(), 'coinPrices'));
  const out: PriceInfo = { prices: {}, soldPrices: {}, inHand: {}, memos: {}, costs: {}, owners: {} };
  snap.docs.forEach((d) => {
    const x = d.data();
    const p = Number(x.price ?? 0);
    const s = Number(x.soldPrice ?? 0);
    if (p > 0) out.prices[d.id] = p;
    if (s > 0) out.soldPrices[d.id] = s;
    if (x.inHand === true) out.inHand[d.id] = true;
    if (typeof x.memo === 'string' && x.memo.trim()) out.memos[d.id] = x.memo;
    const cost = readCost(x);
    if (hasCost(cost)) out.costs[d.id] = cost;
    if (typeof x.owner === 'string' && x.owner.trim()) out.owners[d.id] = x.owner.trim();
  });
  return out;
}

/** 既存の値を残したまま一部だけ更新する */
async function mergeInternal(
  id: string,
  data: { price?: number; soldPrice?: number; inHand?: boolean; memo?: string; owner?: string } & Partial<CoinCost>,
) {
  await setDoc(doc(db(), 'coinPrices', id), { ...data, updatedAt: serverTimestamp() }, { merge: true });
}

/** 0 を渡すと価格未定にする */
export async function setCoinPrice(id: string, price: number) {
  await mergeInternal(id, { price: Math.max(0, price) });
}

/** 0 を渡すと成約価格なしにする */
export async function setSoldPrice(id: string, soldPrice: number) {
  await mergeInternal(id, { soldPrice: Math.max(0, soldPrice) });
}

export async function setInHand(id: string, inHand: boolean) {
  await mergeInternal(id, { inHand });
}

/** 原価（価格表示版に表示される） */
export async function setCost(id: string, cost: CoinCost) {
  const c = { ...EMPTY_COST };
  COST_KEYS.forEach((k) => (c[k] = Math.max(0, Math.round(cost[k] * 100) / 100 || 0)));
  await mergeInternal(id, c);
}

/** 所有者（価格表示版に表示される） */
export async function setOwner(id: string, owner: string) {
  await mergeInternal(id, { owner: owner.trim().slice(0, OWNER_MAX) });
}

/** メモ（価格表示版に表示される） */
export async function setMemo(id: string, memo: string) {
  await mergeInternal(id, { memo: memo.trim().slice(0, MEMO_MAX) });
}

/** 売却済み／販売中の切り替え（公開カタログの表示に影響） */
export async function setCoinSold(id: string, sold: boolean) {
  await updateCoin(id, { sold });
}

// ---------- 管理者専用メモ（要確認事項） ----------

export async function getReviewNotes(id: string): Promise<string> {
  const d = await getDoc(doc(db(), 'coinPrivate', id));
  return d.exists() ? String(d.data().reviewNotes ?? '') : '';
}

export async function saveReviewNotes(id: string, reviewNotes: string) {
  await setDoc(doc(db(), 'coinPrivate', id), { reviewNotes, updatedAt: serverTimestamp() });
}

// ---------- 画像 ----------

export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
const MAX_EDGE = 2000;

/**
 * ブラウザで長辺 2000px の JPEG に縮小してからアップロードする。
 * 表示が速くなり、AI に送る画像の容量制限にも収まる。
 */
async function shrinkImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const toJpeg = (q: number) =>
    new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('画像を変換できませんでした'))), 'image/jpeg', q),
    );
  // サーバーの受信上限（4MB）に収まるまで画質を下げる
  for (const q of [0.88, 0.8, 0.7]) {
    const blob = await toJpeg(q);
    if (blob.size <= 3.5 * 1024 * 1024) return blob;
  }
  return toJpeg(0.6);
}

/** ログイン中の管理者の ID トークン（サーバー API の認証に使う） */
async function idToken(): Promise<string> {
  const user = auth().currentUser;
  if (!user) throw new Error('ログインの有効期限が切れました。再度ログインしてください。');
  return user.getIdToken();
}

/** 縮小した画像をサーバー経由で Cloudflare R2 に保存する */
export async function uploadCoinImage(coinId: string, file: File): Promise<CoinImage> {
  const blob = await shrinkImage(file);
  const form = new FormData();
  form.append('coinId', coinId);
  form.append('file', blob, 'image.jpg');
  const res = await fetch('/api/admin/images', {
    method: 'POST',
    headers: { Authorization: `Bearer ${await idToken()}` },
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.path) throw new Error(data.error || '画像をアップロードできませんでした。');
  return { path: data.path, url: data.url };
}

export async function removeImage(path: string) {
  if (!path) return;
  try {
    await fetch('/api/admin/images', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await idToken()}` },
      body: JSON.stringify({ path }),
    });
  } catch {
    // すでに存在しない場合などは無視
  }
}

// ---------- AI 紹介文 ----------

export type AiInput = {
  name: string;
  country: string;
  year: string;
  denomination: string;
  material: string;
  gradingCompany: string;
  grade: string;
  /** R2 上の画像キー（最大4枚） */
  imagePaths: string[];
};

/** ストリーミング（NDJSON）で結果を返す AI API を呼び、最終行の結果を取り出す */
async function callAiStream<T>(url: string, payload: unknown, label: string): Promise<T> {
  const token = await idToken();
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  const lines = text.split('\n').filter((l) => l.trim());
  let last: { type?: string; data?: T; message?: string } = {};
  try {
    last = JSON.parse(lines[lines.length - 1] ?? '{}');
  } catch {
    // 下でエラー扱い
  }
  if (last.type === 'result' && last.data) return last.data;
  if (last.type === 'progress')
    throw new Error('AI の応答が途中で途切れました（処理時間の上限）。もう一度お試しください。');
  throw new Error(last.message || `${label}に失敗しました（${res.status}）。`);
}

/** サーバー側の /api/ai/describe を呼ぶ（ログイン中の管理者の ID トークンで認証） */
export async function generateIntro(input: AiInput): Promise<AiDraft> {
  return callAiStream<AiDraft>('/api/ai/describe', input, 'AI 生成');
}

/** 登録済みの画像から鑑定ケースのラベルを読み取る */
export async function readLabel(imagePaths: string[]): Promise<LabelRead> {
  return callAiStream<LabelRead>('/api/ai/label', { imagePaths }, 'ラベルの読み取り');
}

// ---------- 一括エントリー ----------

export type BulkRow = {
  managementNo: string;
  ngcCert: string;
  name: string;
  category: string;
  ngcLookup: string;
};

/** 管理番号と NGC 番号から、画像なし・非公開の下書きを作る */
export async function createDraftFromRow(row: BulkRow): Promise<string> {
  const id = newCoinId();
  await createCoin(id, {
    name: row.name || `【未入力】${row.managementNo || row.ngcCert}`,
    price: 0,
    category: row.category,
    managementNo: row.managementNo,
    ngcCert: row.ngcCert,
    ngcLookup: row.ngcLookup || 'NGCAncients',
    country: '',
    year: '',
    denomination: '',
    material: '',
    gradingCompany: row.ngcCert ? 'NGC' : '',
    grade: '',
    images: [],
    intro: { overview: '', history: '', design: '', appeal: '' },
    isSample: false,
    sold: false,
    published: false,
  });
  return id;
}

export function introIsEmpty(i: CoinIntro): boolean {
  return !i.overview.trim() && !i.history.trim() && !i.design.trim() && !i.appeal.trim();
}

// ---------- 問い合わせ ----------

function millis(v: unknown): number {
  const t = v as { toMillis?: () => number } | null;
  return t && typeof t.toMillis === 'function' ? t.toMillis() : 0;
}

export async function listInquiries(): Promise<Inquiry[]> {
  const snap = await getDocs(query(collection(db(), 'inquiries'), orderBy('createdAt', 'desc')));
  return snap.docs.map((d) => {
    const x = d.data();
    return {
      id: d.id,
      coinId: x.coinId ?? '',
      coinName: x.coinName ?? '',
      coinPrice: Number(x.coinPrice ?? 0),
      name: x.name ?? '',
      email: x.email ?? '',
      message: x.message ?? '',
      status: (x.status ?? '未対応') as InquiryStatus,
      createdAt: millis(x.createdAt),
    };
  });
}

export async function setInquiryStatus(id: string, status: InquiryStatus) {
  await updateDoc(doc(db(), 'inquiries', id), { status });
}

export async function countOpenInquiries(): Promise<number> {
  try {
    const snap = await getCountFromServer(query(collection(db(), 'inquiries'), where('status', '==', '未対応')));
    return snap.data().count;
  } catch {
    return 0;
  }
}
