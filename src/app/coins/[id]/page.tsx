import type { Metadata } from 'next';
import CoinDetailView from '@/components/CoinDetailView';
import { cachedPublishedCoin } from '@/lib/cached';
import { coverImage } from '@/lib/coins';
import { originLabel } from '@/lib/format';

type Params = { params: { id: string } };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const coin = await cachedPublishedCoin(params.id);
  if (!coin) return { title: 'コインが見つかりません' };
  const description = (coin.intro.overview || `${originLabel(coin.country, coin.year)} ${coin.name}`).slice(0, 120);
  const cover = coverImage(coin);
  return {
    title: coin.name,
    description,
    openGraph: { title: `${coin.name}｜PAC`, description, images: cover ? [cover] : undefined },
  };
}

export default function CoinDetailPage({ params }: Params) {
  return <CoinDetailView id={params.id} />;
}
