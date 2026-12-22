import CatalogView from '@/components/CatalogView';

export default function CatalogPage({ searchParams }: { searchParams: { sort?: string; cat?: string; view?: string; st?: string; hand?: string } }) {
  return <CatalogView searchParams={searchParams} />;
}
