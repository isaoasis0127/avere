import Link from 'next/link';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import CoinCard from '@/components/CoinCard';
import SortSelect from '@/components/SortSelect';
import { cachedPublishedCoins } from '@/lib/cached';
import { isNewCoin, sortCoins, type SortKey } from '@/lib/coins';
import { CATEGORIES } from '@/lib/types';

const SORTS: SortKey[] = ['new', 'old', 'name'];

function href(cat: string, sort: SortKey) {
  const q = new URLSearchParams();
  if (cat) q.set('cat', cat);
  if (sort !== 'new') q.set('sort', sort);
  const s = q.toString();
  return s ? `/?${s}` : '/';
}

export default async function CatalogPage({ searchParams }: { searchParams: { sort?: string; cat?: string } }) {
  const sort: SortKey = SORTS.includes(searchParams.sort as SortKey) ? (searchParams.sort as SortKey) : 'new';
  const all = await cachedPublishedCoins();
  const now = Date.now();

  const filters = [
    { key: 'new', label: '新着', count: all.filter((c) => isNewCoin(c, now)).length },
    ...CATEGORIES.map((c) => ({ key: c, label: c, count: all.filter((x) => x.category === c).length })),
  ].filter((f) => f.count > 0 || f.key === searchParams.cat);

  const cat = filters.some((f) => f.key === searchParams.cat) ? (searchParams.cat as string) : '';
  const shown = sortCoins(
    cat === 'new' ? all.filter((c) => isNewCoin(c, now)) : cat ? all.filter((c) => c.category === cat) : all,
    sort,
  );

  return (
    <div className="cat">
      <SiteHeader current="catalog" />
      <main className="cat-wrap">
        <h1 className="cat-title">{cat ? (cat === 'new' ? '新着' : cat) : 'カタログ'}</h1>

        <div className="cat-layout">
          <aside className="cat-side" aria-label="カテゴリで絞り込み">
            <div className="cat-side-head">CATEGORY</div>
            <ul className="cat-filter">
              <li>
                <Link href={href('', sort)} aria-current={!cat ? 'true' : undefined}>
                  <span className="cat-check" aria-hidden="true" />
                  すべて <span className="cat-count">({all.length})</span>
                </Link>
              </li>
              {filters.map((f) => (
                <li key={f.key}>
                  <Link href={href(cat === f.key ? '' : f.key, sort)} aria-current={cat === f.key ? 'true' : undefined}>
                    <span className="cat-check" aria-hidden="true" />
                    {f.label} <span className="cat-count">({f.count})</span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>

          <section className="cat-main" aria-label="コイン一覧">
            <div className="cat-toolbar">
              <span>{shown.length} 点のコイン</span>
              <SortSelect value={sort} cat={cat} />
            </div>
            {shown.length === 0 ? (
              <p className="cat-empty">該当するコインはまだ掲載されていません。</p>
            ) : (
              <div className="cat-grid">
                {shown.map((c, i) => (
                  <CoinCard key={c.id} coin={c} eager={i < 8} />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
