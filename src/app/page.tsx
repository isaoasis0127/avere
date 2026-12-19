import CatalogView from '@/components/CatalogView';

export default function CatalogPage({ searchParams }: { searchParams: { sort?: string; cat?: string } }) {
  return <CatalogView searchParams={searchParams} />;
}
