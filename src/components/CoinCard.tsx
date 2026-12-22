import Link from 'next/link';
import type { Coin } from '@/lib/types';
import { coverImage, isNewCoin } from '@/lib/coins';
import { formatYen, gradeLabel, originLabel } from '@/lib/format';
import CoinImage from './CoinImage';

type Props = {
  coin: Coin;
  eager?: boolean;
  /** '' = 公開カタログ、'/price' = 価格表示版 */
  base?: string;
  /** 価格表示版のときだけ渡す。0 は価格未定。売却済みは成約価格 */
  price?: number;
  /** 価格表示版のときだけ渡す */
  inHand?: boolean;
  /** 価格表示版のときだけ渡す */
  memo?: string;
};

export default function CoinCard({ coin, eager, base = '', price, inHand, memo }: Props) {
  const grade = gradeLabel(coin.gradingCompany, coin.grade);
  const origin = originLabel(coin.country, coin.year);
  return (
    <Link href={`${base}/coins/${coin.id}`} className={coin.sold ? 'cat-card is-sold' : 'cat-card'}>
      <div className="cat-card-media">
        <CoinImage src={coverImage(coin)} alt={coin.name} eager={eager} />
        {coin.isSample && <span className="cat-badge cat-badge-sample">見本</span>}
        <div className="cat-badges">
          {price !== undefined && coin.sold && <span className="cat-badge cat-badge-sold">売却済み</span>}
          {isNewCoin(coin) && !coin.sold && <span className="cat-badge">新着</span>}
          {inHand && <span className="cat-badge cat-badge-hand">手元</span>}
        </div>
      </div>
      <div className="cat-card-title">
        {grade && <span className="cat-card-grade">{grade} </span>}
        {coin.name}
      </div>
      {origin && <div className="cat-card-origin">{origin}</div>}
      {price !== undefined && (
        <div className="cat-card-price">
          {price > 0 ? (
            <>
              {coin.sold && <span className="cat-price-label">成約 </span>}
              {formatYen(price)}
              <span className="cat-price-note">（税込）</span>
            </>
          ) : (
            <span className="cat-price-none">{coin.sold ? '成約価格未入力' : '価格未定'}</span>
          )}
        </div>
      )}
      {memo && <div className="cat-memo cat-memo-card">{memo}</div>}
    </Link>
  );
}
