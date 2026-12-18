import { CATEGORIES } from './types';
import { normalizeNgcCert } from './format';

/** 在庫値付けシステムから書き出した pac-import.json の1件 */
export type PricingItem = {
  key: string;
  no: number | string | null;
  lot: string | null;
  cert: string | null;
  cat: string | null;
  name: string | null;
  ngc: string | null;
  grade: string | null;
  price: number | null;
  images: string[];
};

type Category = (typeof CATEGORIES)[number];

/** 名称・区分からカタログのカテゴリを推定する（迷うものは古代ギリシャ） */
export function guessCategory(it: PricingItem): Category {
  const t = `${it.cat ?? ''} ${it.name ?? ''} ${it.ngc ?? ''}`;
  if (/ビザン|Byzantine|Ostrogoth|Visigoth|Merovingian|Medieval/i.test(t)) return 'ビザンツ・中世';
  if (/Arabia|Himyar|India|Kushan|Bactria|Persia|Sasanian|Parthia|China|Japan/i.test(t)) return 'アジア・その他';
  if (/ローマ|Roman|Egypt\s+Alexandria|Rome\b/i.test(t)) return '古代ローマ';
  return '古代ギリシャ';
}

/** 名称の素材記号（AV/AR/AE/BI/EL）から素材を推定する */
export function guessMaterial(it: PricingItem): string {
  const t = ` ${it.name ?? ''} ${it.ngc ?? ''} `;
  if (/\bAV\b/.test(t)) return '金';
  if (/\bAR\b/.test(t)) return '銀';
  if (/\bAE\d*\b|\bCu\b/.test(t)) return '銅';
  if (/\bBI\b|\bEL\b|エレクトラム|Alyattes|\bIonia\b/i.test(`${t} ${it.cat ?? ''}`)) return 'その他';
  return '';
}

/** "ChXF5-5" → "Ch XF 5-5" のように最低限ととのえる */
export function tidyGrade(g: string | null): string {
  return (g ?? '')
    .replace(/^Ch(?=[A-Z])/, 'Ch ')
    .replace(/^(Ch )?(MS|AU|XF|VF|F)(?=\d)/, (m) => `${m} `)
    .replace(/\s+/g, ' ')
    .trim();
}

export function managementNoOf(it: PricingItem): string {
  return it.no === null || it.no === undefined || it.no === '' ? '' : String(it.no);
}

export function certOf(it: PricingItem): string {
  return normalizeNgcCert(it.cert ?? '');
}

export function isPricingItems(v: unknown): v is PricingItem[] {
  return Array.isArray(v) && v.every((x) => x && typeof x === 'object' && typeof (x as PricingItem).key === 'string');
}
