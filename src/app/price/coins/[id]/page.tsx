import type { Metadata } from 'next';
import CoinDetailView from '@/components/CoinDetailView';
import { cachedPublishedCoin } from '@/lib/cached';
import { cachedPrices } from '@/lib/server/prices';

export const dynamic = 'force-dynamic';

type Params = { params: { id: string } };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const coin = await cachedPublishedCoin(params.id);
  return { title: coin ? coin.name : 'コインが見つかりません' };
}

export default async function PriceCoinPage({ params }: Params) {
  const prices = await cachedPrices();
  return <CoinDetailView id={params.id} base="/price" prices={prices} />;
}
