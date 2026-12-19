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
  /** 価格表示版のときだけ渡す。0 は価格未定 */
  price?: number;
};

export default function CoinCard({ coin, eager, base = '', price }: Props) {
  const grade = gradeLabel(coin.gradingCompany, coin.grade);
  const origin = originLabel(coin.country, coin.year);
  return (
    <Link href={`${base}/coins/${coin.id}`} className="cat-card">
      <div className="cat-card-media">
        <CoinImage src={coverImage(coin)} alt={coin.name} eager={eager} />
        {isNewCoin(coin) && <span className="cat-badge">新着</span>}
        {coin.isSample && <span className="cat-badge cat-badge-sample">見本</span>}
      </div>
      <div className="cat-card-title">
        {grade && <span className="cat-card-grade">{grade} </span>}
        {coin.name}
      </div>
      {origin && <div className="cat-card-origin">{origin}</div>}
      {price !== undefined && (
        <div className="cat-card-price">{price > 0 ? <>{formatYen(price)}<span className="cat-price-note">（税込）</span></> : <span className="cat-price-none">価格未定</span>}</div>
      )}
    </Link>
  );
}
