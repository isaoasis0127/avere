export const MAX_IMAGES = 4;

export type CoinImage = {
  url: string;
  /** Firebase Storage 上のパス（削除用） */
  path: string;
};

/** 紹介文（公開ページに表示） */
export type CoinIntro = {
  /** ① コインの概要 */
  overview: string;
  /** ② 歴史と背景 */
  history: string;
  /** ③ 表裏の意匠の魅力 */
  design: string;
  /** ④ コレクションとしての魅力 */
  appeal: string;
};

export const INTRO_SECTIONS: { key: keyof CoinIntro; title: string }[] = [
  { key: 'overview', title: 'コインの概要' },
  { key: 'history', title: '歴史と背景' },
  { key: 'design', title: '表裏の意匠の魅力' },
  { key: 'appeal', title: 'コレクションとしての魅力' },
];

export const EMPTY_INTRO: CoinIntro = { overview: '', history: '', design: '', appeal: '' };

/** カタログのカテゴリ（管理画面で選択。公開一覧の絞り込みに使う） */
export const CATEGORIES = ['古代ギリシャ', '古代ローマ', 'ビザンツ・中世', '近代ヨーロッパ', 'アジア・その他'] as const;

export type Coin = {
  id: string;
  name: string;
  /** 社内管理用（公開ページには表示しない）。未入力は 0 */
  price: number;
  /** カテゴリ（未選択は空文字） */
  category: string;
  /** 社内の管理番号（公開ページには表示しない） */
  managementNo: string;
  /** NGC 鑑定番号（例: 4629243-125） */
  ngcCert: string;
  /** NGC 照会 URL のグレード部分（古代コインは NGCAncients、近代は 63 など） */
  ngcLookup: string;
  /** 補足情報（任意） */
  country: string;
  year: string;
  denomination: string;
  material: string;
  gradingCompany: string;
  grade: string;
  /** 先頭が一覧の代表画像。最大4枚 */
  images: CoinImage[];
  intro: CoinIntro;
  /** 見本（サンプル）商品として明示する */
  isSample: boolean;
  /** 売却済み。公開カタログには出さず、価格表示版（/price）と管理画面にだけ出す */
  sold: boolean;
  published: boolean;
  createdAt: number;
  updatedAt: number;
};

export type CoinFields = Omit<Coin, 'id' | 'createdAt' | 'updatedAt'>;

/** 価格表示版・管理画面だけで使う社内情報（coinPrices コレクション。公開ページからは読めない） */
export type PriceInfo = {
  /** 販売価格（円） */
  prices: Record<string, number>;
  /** 成約価格（円）。売却済みのコインのみ */
  soldPrices: Record<string, number>;
  /** 手元にあるコイン */
  inHand: Record<string, boolean>;
  /** メモ（管理画面で入力し、価格表示版に表示） */
  memos: Record<string, string>;
  /** 原価（管理画面で入力し、価格表示版に表示） */
  costs: Record<string, CoinCost>;
  /** 所有者（自由入力。例: PAC / Avere） */
  owners: Record<string, string>;
};

export const OWNER_MAX = 100;

/** 所有者の候補（入力欄の候補に出す。候補以外も自由に入力できる） */
export const OWNER_PRESETS = ['PAC', 'Avere', 'Avere1', 'Avere2', 'CODE', 'SUN', 'GES'];

/** 原価。USD・JPY とも手入力。合計は JPY の3項目の和 */
export type CoinCost = {
  /** 仕入原価 */
  costUsd: number;
  costJpy: number;
  /** 輸送費 */
  shipUsd: number;
  shipJpy: number;
  /** 関税 */
  dutyUsd: number;
  dutyJpy: number;
};

export const COST_KEYS = ['costUsd', 'costJpy', 'shipUsd', 'shipJpy', 'dutyUsd', 'dutyJpy'] as const;
export const EMPTY_COST: CoinCost = { costUsd: 0, costJpy: 0, shipUsd: 0, shipJpy: 0, dutyUsd: 0, dutyJpy: 0 };

/** 原価の合計（JPY）= 仕入原価 + 輸送費 + 関税 */
export function costTotal(c?: CoinCost): number {
  return c ? c.costJpy + c.shipJpy + c.dutyJpy : 0;
}

export function hasCost(c?: CoinCost): boolean {
  return Boolean(c && COST_KEYS.some((k) => c[k] > 0));
}

export const MEMO_MAX = 2000;

export const EMPTY_PRICE_INFO: PriceInfo = { prices: {}, soldPrices: {}, inHand: {}, memos: {}, costs: {}, owners: {} };

/** 管理者専用メモ（公開ページからは読めない別コレクションに保存） */
export type CoinPrivate = {
  /** AI が「要確認」とした事項。管理者が確認用に編集できる */
  reviewNotes: string;
};

export const INQUIRY_STATUSES = ['未対応', '対応中', '完了'] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export type Inquiry = {
  id: string;
  coinId: string;
  coinName: string;
  coinPrice: number;
  name: string;
  email: string;
  message: string;
  status: InquiryStatus;
  createdAt: number;
};

/** 画像のラベル読み取り（AI）の返り値 */
export type LabelRead = {
  name: string;
  country: string;
  year: string;
  denomination: string;
  material: string;
  gradingCompany: string;
  grade: string;
  category: string;
  ngcCert: string;
  labelText: string;
  needsReview: string[];
};

/** AI 生成 API の返り値 */
export type AiDraft = CoinIntro & { needsReview: string[] };
