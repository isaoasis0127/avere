import type { Coin, PriceInfo } from './types';

/** 表示する金額。売却済みは成約価格（未入力なら 0 =「成約価格未入力」） */
export function shownPrice(c: Coin, info: PriceInfo): number {
  return c.sold ? info.soldPrices[c.id] || 0 : info.prices[c.id] || 0;
}
