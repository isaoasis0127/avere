import CatalogView from '@/components/CatalogView';

export default function CatalogPage({ searchParams }: { searchParams: { sort?: string; cat?: string; view?: string; st?: string; hand?: string; own?: string } }) {
  return <CatalogView searchParams={searchParams} />;
}
