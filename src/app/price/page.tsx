import CatalogView from '@/components/CatalogView';
import { cachedPrices } from '@/lib/server/prices';

export const dynamic = 'force-dynamic';

export default async function PriceCatalogPage({ searchParams }: { searchParams: { sort?: string; cat?: string } }) {
  const prices = await cachedPrices();
  return <CatalogView searchParams={searchParams} base="/price" prices={prices} />;
}
