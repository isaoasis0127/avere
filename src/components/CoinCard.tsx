import Link from 'next/link';
import type { Coin } from '@/lib/types';
import { coverImage, isNewCoin } from '@/lib/coins';
import { gradeLabel, originLabel } from '@/lib/format';
import CoinImage from './CoinImage';

export default function CoinCard({ coin, eager }: { coin: Coin; eager?: boolean }) {
  const grade = gradeLabel(coin.gradingCompany, coin.grade);
  const origin = originLabel(coin.country, coin.year);
  return (
    <Link href={`/coins/${coin.id}`} className="cat-card">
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
    </Link>
  );
}
