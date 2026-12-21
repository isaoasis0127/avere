import Link from 'next/link';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import CoinCard from '@/components/CoinCard';
import SortSelect from '@/components/SortSelect';
import { cachedPublishedCoins } from '@/lib/cached';
import { coverImage, isNewCoin, sortCoins, type SortKey } from '@/lib/coins';
import { formatYen, gradeLabel } from '@/lib/format';
import { CATEGORIES, type Coin } from '@/lib/types';

type Sort = SortKey | 'price_desc' | 'price_asc';
type View = 'card' | 'table';
const SORTS: Sort[] = ['new', 'old', 'name'];
const PRICE_SORTS: Sort[] = [...SORTS, 'price_desc', 'price_asc'];

type Q = { cat: string; sort: Sort; view: View };

function href(base: string, { cat, sort, view }: Q) {
  const q = new URLSearchParams();
  if (cat) q.set('cat', cat);
  if (sort !== 'new') q.set('sort', sort);
  if (view !== 'card') q.set('view', view);
  const s = q.toString();
  return s ? `${base || '/'}?${s}` : base || '/';
}

type Props = {
  searchParams: { sort?: string; cat?: string; view?: string };
  /** '' = 公開カタログ、'/price' = 価格表示版 */
  base?: string;
  /** 価格表示版のときだけ渡す（コイン ID → 円） */
  prices?: Record<string, number>;
};

function summarize(list: Coin[], prices: Record<string, number>) {
  const priced = list.filter((c) => prices[c.id] > 0);
  const total = priced.reduce((a, c) => a + prices[c.id], 0);
  return { count: list.length, priced: priced.length, total, avg: priced.length ? Math.round(total / priced.length) : 0 };
}

/** カタログ一覧（公開版と価格表示版で共用） */
export default async function CatalogView({ searchParams, base = '', prices }: Props) {
  const sorts = prices ? PRICE_SORTS : SORTS;
  const sort: Sort = sorts.includes(searchParams.sort as Sort) ? (searchParams.sort as Sort) : 'new';
  const view: View = prices && searchParams.view === 'table' ? 'table' : 'card';
  const all = await cachedPublishedCoins();
  const now = Date.now();

  const filters = [
    { key: 'new', label: '新着', count: all.filter((c) => isNewCoin(c, now)).length },
    ...CATEGORIES.map((c) => ({ key: c, label: c, count: all.filter((x) => x.category === c).length })),
  ].filter((f) => f.count > 0 || f.key === searchParams.cat);

  const cat = filters.some((f) => f.key === searchParams.cat) ? (searchParams.cat as string) : '';
  const filtered = cat === 'new' ? all.filter((c) => isNewCoin(c, now)) : cat ? all.filter((c) => c.category === cat) : all;
  const p = prices ?? {};
  const shown =
    sort === 'price_desc' || sort === 'price_asc'
      ? // 価格順。価格未定は最後
        [...filtered].sort((a, b) => {
          const x = p[a.id] ?? 0;
          const y = p[b.id] ?? 0;
          if (!x !== !y) return x ? -1 : 1;
          return sort === 'price_desc' ? y - x : x - y;
        })
      : sortCoins(filtered, sort);
  const q: Q = { cat, sort, view };

  const sum = prices ? summarize(shown, p) : null;
  const byCat = prices
    ? [...CATEGORIES, '']
        .map((k) => ({ key: k, label: k || '未分類', ...summarize(all.filter((c) => c.category === k), p) }))
        .filter((r) => r.count > 0)
    : [];
  const sumAll = prices ? summarize(all, p) : null;

  return (
    <div className="cat">
      <SiteHeader current="catalog" base={base} />
      <main className="cat-wrap">
        <h1 className="cat-title">{cat ? (cat === 'new' ? '新着' : cat) : 'カタログ'}</h1>

        <div className="cat-layout">
          <aside className="cat-side" aria-label="カテゴリで絞り込み">
            <div className="cat-side-head">CATEGORY</div>
            <ul className="cat-filter">
              <li>
                <Link href={href(base, { ...q, cat: '' })} aria-current={!cat ? 'true' : undefined}>
                  <span className="cat-check" aria-hidden="true" />
                  すべて <span className="cat-count">({all.length})</span>
                </Link>
              </li>
              {filters.map((f) => (
                <li key={f.key}>
                  <Link href={href(base, { ...q, cat: cat === f.key ? '' : f.key })} aria-current={cat === f.key ? 'true' : undefined}>
                    <span className="cat-check" aria-hidden="true" />
                    {f.label} <span className="cat-count">({f.count})</span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>

          <section className="cat-main" aria-label="コイン一覧">
            {sum && (
              <dl className="cat-sum" aria-label={cat ? `${cat === 'new' ? '新着' : cat}の集計` : '集計'}>
                <div>
                  <dt>掲載点数</dt>
                  <dd>{sum.count} 点</dd>
                </div>
                <div>
                  <dt>販売価格の合計</dt>
                  <dd className="cat-sum-main">{formatYen(sum.total)}</dd>
                </div>
                <div>
                  <dt>平均価格</dt>
                  <dd>{sum.avg ? formatYen(sum.avg) : '—'}</dd>
                </div>
                <div>
                  <dt>価格未定</dt>
                  <dd>{sum.count - sum.priced} 点</dd>
                </div>
              </dl>
            )}

            <div className="cat-toolbar">
              <span>{shown.length} 点のコイン</span>
              <div className="cat-toolbar-right">
                {prices && (
                  <div className="cat-view" role="group" aria-label="表示の切り替え">
                    <Link href={href(base, { ...q, view: 'card' })} aria-current={view === 'card' ? 'true' : undefined}>
                      カード
                    </Link>
                    <Link href={href(base, { ...q, view: 'table' })} aria-current={view === 'table' ? 'true' : undefined}>
                      一覧表
                    </Link>
                  </div>
                )}
                <SortSelect value={sort} cat={cat} base={base} view={view} withPrice={Boolean(prices)} />
              </div>
            </div>

            {shown.length === 0 ? (
              <p className="cat-empty">該当するコインはまだ掲載されていません。</p>
            ) : view === 'table' ? (
              <div className="cat-table-wrap">
                <table className="cat-table">
                  <thead>
                    <tr>
                      <th scope="col" className="num">No.</th>
                      <th scope="col">画像</th>
                      <th scope="col">コイン</th>
                      <th scope="col" className="sp-hide">カテゴリ</th>
                      <th scope="col" className="sp-hide">素材</th>
                      <th scope="col" className="sp-hide">NGC 鑑定番号</th>
                      <th scope="col" className="num">販売価格（税込）</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((c, i) => {
                      const grade = gradeLabel(c.gradingCompany, c.grade);
                      const img = coverImage(c);
                      return (
                        <tr key={c.id}>
                          <td className="num muted">{i + 1}</td>
                          <td>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {img ? <img src={img} alt="" className="cat-table-img" loading="lazy" /> : <span className="cat-table-img" />}
                          </td>
                          <td>
                            <Link href={`${base}/coins/${c.id}`} className="cat-table-name">
                              {c.name}
                            </Link>
                            {grade && <div className="muted">{grade}</div>}
                          </td>
                          <td className="muted sp-hide">{c.category || '—'}</td>
                          <td className="muted sp-hide">{c.material || '—'}</td>
                          <td className="muted sp-hide">{c.ngcCert || '—'}</td>
                          <td className="num">{p[c.id] ? formatYen(p[c.id]) : <span className="cat-price-none">価格未定</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" colSpan={3}>
                        合計（{sum!.priced} 点{sum!.count > sum!.priced ? `・価格未定 ${sum!.count - sum!.priced} 点を除く` : ''}）
                      </th>
                      <td className="sp-hide" />
                      <td className="sp-hide" />
                      <td className="sp-hide" />
                      <td className="num">{formatYen(sum!.total)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <div className="cat-grid">
                {shown.map((c, i) => (
                  <CoinCard key={c.id} coin={c} eager={i < 8} base={base} price={prices ? (p[c.id] ?? 0) : undefined} />
                ))}
              </div>
            )}

            {view === 'table' && byCat.length > 0 && sumAll && (
              <section className="cat-bycat" aria-label="カテゴリ別の集計">
                <h2>カテゴリ別の集計（全体）</h2>
                <div className="cat-table-wrap">
                  <table className="cat-table">
                    <thead>
                      <tr>
                        <th scope="col">カテゴリ</th>
                        <th scope="col" className="num">点数</th>
                        <th scope="col" className="num sp-hide">価格未定</th>
                        <th scope="col" className="num sp-hide">平均価格</th>
                        <th scope="col" className="num">販売価格の合計</th>
                      </tr>
                    </thead>
                    <tbody>
                      {byCat.map((r) => (
                        <tr key={r.label}>
                          <td>
                            {r.key ? <Link href={href(base, { ...q, cat: r.key })}>{r.label}</Link> : r.label}
                          </td>
                          <td className="num">{r.count}</td>
                          <td className="num muted sp-hide">{r.count - r.priced || '—'}</td>
                          <td className="num sp-hide">{r.avg ? formatYen(r.avg) : '—'}</td>
                          <td className="num">{formatYen(r.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th scope="row">合計</th>
                        <td className="num">{sumAll.count}</td>
                        <td className="num muted sp-hide">{sumAll.count - sumAll.priced || '—'}</td>
                        <td className="num sp-hide">{sumAll.avg ? formatYen(sumAll.avg) : '—'}</td>
                        <td className="num">{formatYen(sumAll.total)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            )}
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
