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
};

export const MEMO_MAX = 2000;

export const EMPTY_PRICE_INFO: PriceInfo = { prices: {}, soldPrices: {}, inHand: {}, memos: {} };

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
