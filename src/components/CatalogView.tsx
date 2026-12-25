import Link from 'next/link';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import CoinCard from '@/components/CoinCard';
import SortSelect from '@/components/SortSelect';
import { cachedPublishedCoins } from '@/lib/cached';
import { coverImage, isNewCoin, sortCoins, type SortKey } from '@/lib/coins';
import { formatYen, gradeLabel } from '@/lib/format';
import { shownPrice } from '@/lib/priceInfo';
import { CATEGORIES, EMPTY_PRICE_INFO, costTotal, type Coin, type PriceInfo } from '@/lib/types';

type Sort = SortKey | 'price_desc' | 'price_asc';
type View = 'card' | 'table';
type St = 'all' | 'sale' | 'sold';
const SORTS: Sort[] = ['new', 'old', 'name'];
const PRICE_SORTS: Sort[] = [...SORTS, 'price_desc', 'price_asc'];

type Q = { cat: string; sort: Sort; view: View; st: St; hand: boolean; own: string };

function href(base: string, { cat, sort, view, st, hand, own }: Q) {
  const q = new URLSearchParams();
  if (cat) q.set('cat', cat);
  if (sort !== 'new') q.set('sort', sort);
  if (view !== 'card') q.set('view', view);
  if (st !== 'all') q.set('st', st);
  if (hand) q.set('hand', '1');
  if (own) q.set('own', own);
  const s = q.toString();
  return s ? `${base || '/'}?${s}` : base || '/';
}

type Props = {
  searchParams: { sort?: string; cat?: string; view?: string; st?: string; hand?: string; own?: string };
  /** '' = 公開カタログ、'/price' = 価格表示版 */
  base?: string;
  /** 価格表示版のときだけ渡す（価格・成約価格・手元） */
  info?: PriceInfo;
};

function summarize(list: Coin[], info: PriceInfo) {
  const sale = list.filter((c) => !c.sold);
  const sold = list.filter((c) => c.sold);
  const priced = sale.filter((c) => info.prices[c.id] > 0);
  const total = priced.reduce((a, c) => a + info.prices[c.id], 0);
  return {
    count: list.length,
    sale: sale.length,
    priced: priced.length,
    total,
    avg: priced.length ? Math.round(total / priced.length) : 0,
    sold: sold.length,
    soldTotal: sold.reduce((a, c) => a + shownPrice(c, info), 0),
    hand: list.filter((c) => info.inHand[c.id]).length,
    saleCost: sale.reduce((a, c) => a + costTotal(info.costs[c.id]), 0),
    soldCost: sold.reduce((a, c) => a + costTotal(info.costs[c.id]), 0),
  };
}

/** カタログ一覧（公開版と価格表示版で共用） */
export default async function CatalogView({ searchParams, base = '', info }: Props) {
  const sorts = info ? PRICE_SORTS : SORTS;
  const sort: Sort = sorts.includes(searchParams.sort as Sort) ? (searchParams.sort as Sort) : 'new';
  const view: View = info && searchParams.view === 'table' ? 'table' : 'card';
  const st: St = info && (searchParams.st === 'sale' || searchParams.st === 'sold') ? searchParams.st : 'all';
  const hand = Boolean(info) && searchParams.hand === '1';
  const ownerOf = (c: Coin) => info?.owners[c.id] || '未設定';
  const published = await cachedPublishedCoins();
  // 売却済みは公開カタログには出さない
  const all = info ? published : published.filter((c) => !c.sold);
  const ownerList = info ? Array.from(new Set(all.map(ownerOf))).sort((a, b) => (a === '未設定' ? 1 : b === '未設定' ? -1 : a.localeCompare(b, 'ja'))) : [];
  const own = info && searchParams.own && ownerList.includes(searchParams.own) ? searchParams.own : '';
  const pool = all.filter(
    (c) => (st === 'sale' ? !c.sold : st === 'sold' ? c.sold : true) && (!hand || info?.inHand[c.id]) && (!own || ownerOf(c) === own),
  );
  const now = Date.now();

  const filters = [
    { key: 'new', label: '新着', count: pool.filter((c) => isNewCoin(c, now)).length },
    ...CATEGORIES.map((c) => ({ key: c, label: c, count: pool.filter((x) => x.category === c).length })),
  ].filter((f) => f.count > 0 || f.key === searchParams.cat);

  const cat = filters.some((f) => f.key === searchParams.cat) ? (searchParams.cat as string) : '';
  const filtered = cat === 'new' ? pool.filter((c) => isNewCoin(c, now)) : cat ? pool.filter((c) => c.category === cat) : pool;
  const pi = info ?? EMPTY_PRICE_INFO;
  const sorted =
    sort === 'price_desc' || sort === 'price_asc'
      ? // 価格順。価格未定は最後
        [...filtered].sort((a, b) => {
          const x = shownPrice(a, pi);
          const y = shownPrice(b, pi);
          if (!x !== !y) return x ? -1 : 1;
          return sort === 'price_desc' ? y - x : x - y;
        })
      : sortCoins(filtered, sort);
  // 売却済みは最後にまとめる
  const shown = info ? [...sorted.filter((c) => !c.sold), ...sorted.filter((c) => c.sold)] : sorted;
  const q: Q = { cat, sort, view, st, hand, own };

  const sum = info ? summarize(shown, info) : null;
  const byCat = info
    ? [...CATEGORIES, '']
        .map((k) => ({ key: k, label: k || '未分類', ...summarize(pool.filter((c) => c.category === k), info) }))
        .filter((r) => r.count > 0)
    : [];
  const sumAll = info ? summarize(pool, info) : null;
  const stLinks: [St, string, number][] = [
    ['all', 'すべて', all.length],
    ['sale', '販売中', all.filter((c) => !c.sold).length],
    ['sold', '売却済み', all.filter((c) => c.sold).length],
  ];

  return (
    <div className="cat">
      <SiteHeader current="catalog" base={base} />
      <main className="cat-wrap">
        <h1 className="cat-title">{cat ? (cat === 'new' ? '新着' : cat) : 'カタログ'}</h1>

        <div className="cat-layout">
          <aside className="cat-side" aria-label="絞り込み">
            {info && (
              <>
                <div className="cat-side-head">STATUS</div>
                <ul className="cat-filter cat-filter-st">
                  {stLinks.map(([k, label, n]) => (
                    <li key={k}>
                      <Link href={href(base, { ...q, st: k })} aria-current={st === k ? 'true' : undefined}>
                        <span className="cat-check" aria-hidden="true" />
                        {label} <span className="cat-count">({n})</span>
                      </Link>
                    </li>
                  ))}
                  <li>
                    <Link href={href(base, { ...q, hand: !hand })} aria-current={hand ? 'true' : undefined}>
                      <span className="cat-check" aria-hidden="true" />
                      手元にあるコインのみ <span className="cat-count">({all.filter((c) => info.inHand[c.id]).length})</span>
                    </Link>
                  </li>
                </ul>
                <div className="cat-side-head">OWNER</div>
                <ul className="cat-filter cat-filter-st">
                  <li>
                    <Link href={href(base, { ...q, own: '' })} aria-current={!own ? 'true' : undefined}>
                      <span className="cat-check" aria-hidden="true" />
                      すべて
                    </Link>
                  </li>
                  {ownerList.map((o) => (
                    <li key={o}>
                      <Link href={href(base, { ...q, own: own === o ? '' : o })} aria-current={own === o ? 'true' : undefined}>
                        <span className="cat-check" aria-hidden="true" />
                        {o} <span className="cat-count">({all.filter((c) => ownerOf(c) === o).length})</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="cat-side-head">CATEGORY</div>
            <ul className="cat-filter">
              <li>
                <Link href={href(base, { ...q, cat: '' })} aria-current={!cat ? 'true' : undefined}>
                  <span className="cat-check" aria-hidden="true" />
                  すべて <span className="cat-count">({pool.length})</span>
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
              <dl className="cat-sum" aria-label="集計">
                <div>
                  <dt>販売中</dt>
                  <dd>{sum.sale} 点</dd>
                </div>
                <div>
                  <dt>販売価格の合計（販売中）</dt>
                  <dd className="cat-sum-main">{formatYen(sum.total)}</dd>
                </div>
                <div>
                  <dt>平均価格（販売中）</dt>
                  <dd>{sum.avg ? formatYen(sum.avg) : '—'}</dd>
                </div>
                <div className="is-sold">
                  <dt>売却済み</dt>
                  <dd>{sum.sold} 点</dd>
                </div>
                <div className="is-sold">
                  <dt>成約価格の合計</dt>
                  <dd>{formatYen(sum.soldTotal)}</dd>
                </div>
                <div>
                  <dt>手元にある／価格未定</dt>
                  <dd>
                    {sum.hand} 点／{sum.sale - sum.priced} 点
                  </dd>
                </div>
              </dl>
            )}

            <div className="cat-toolbar">
              <span>{shown.length} 点のコイン</span>
              <div className="cat-toolbar-right">
                {info && (
                  <div className="cat-view" role="group" aria-label="表示の切り替え">
                    <Link href={href(base, { ...q, view: 'card' })} aria-current={view === 'card' ? 'true' : undefined}>
                      カード
                    </Link>
                    <Link href={href(base, { ...q, view: 'table' })} aria-current={view === 'table' ? 'true' : undefined}>
                      一覧表
                    </Link>
                  </div>
                )}
                <SortSelect value={sort} cat={cat} base={base} view={view} st={st} hand={hand} own={own} withPrice={Boolean(info)} />
              </div>
            </div>

            {shown.length === 0 ? (
              <p className="cat-empty">該当するコインはまだ掲載されていません。</p>
            ) : view === 'table' && info ? (
              <div className="cat-table-wrap">
                <table className="cat-table">
                  <thead>
                    <tr>
                      <th scope="col" className="num">No.</th>
                      <th scope="col">画像</th>
                      <th scope="col">コイン</th>
                      <th scope="col" className="sp-hide">所有者</th>
                      <th scope="col" className="sp-hide">カテゴリ</th>
                      <th scope="col" className="sp-hide">素材</th>
                      <th scope="col" className="sp-hide">NGC 鑑定番号</th>
                      <th scope="col" className="num sp-hide">原価（JPY）</th>
                      <th scope="col" className="num">価格（税込）</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((c, i) => {
                      const grade = gradeLabel(c.gradingCompany, c.grade);
                      const img = coverImage(c);
                      const yen = shownPrice(c, info);
                      return (
                        <tr key={c.id} className={c.sold ? 'is-sold' : undefined}>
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
                            <div className="cat-flags">
                              {c.sold && <span className="cat-flag cat-flag-sold">売却済み</span>}
                              {info.inHand[c.id] && <span className="cat-flag cat-flag-hand">手元</span>}
                            </div>
                            {info.memos[c.id] && <div className="cat-memo">{info.memos[c.id]}</div>}
                          </td>
                          <td className="muted sp-hide">{info.owners[c.id] || '—'}</td>
                          <td className="muted sp-hide">{c.category || '—'}</td>
                          <td className="muted sp-hide">{c.material || '—'}</td>
                          <td className="muted sp-hide">{c.ngcCert || '—'}</td>
                          <td className="num muted sp-hide">{costTotal(info.costs[c.id]) ? formatYen(costTotal(info.costs[c.id])) : '—'}</td>
                          <td className="num">
                            {yen ? (
                              <>
                                {c.sold && <span className="cat-price-label">成約 </span>}
                                {formatYen(yen)}
                              </>
                            ) : (
                              <span className="cat-price-none">{c.sold ? '成約価格未入力' : '価格未定'}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" colSpan={3}>
                        販売中の合計（{sum!.priced} 点{sum!.sale > sum!.priced ? `・価格未定 ${sum!.sale - sum!.priced} 点を除く` : ''}）
                      </th>
                      <td className="sp-hide" />
                      <td className="sp-hide" />
                      <td className="sp-hide" />
                      <td className="sp-hide" />
                      <td className="num sp-hide">{sum!.saleCost ? formatYen(sum!.saleCost) : '—'}</td>
                      <td className="num">{formatYen(sum!.total)}</td>
                    </tr>
                    {sum!.sold > 0 && (
                      <tr className="is-sold">
                        <th scope="row" colSpan={3}>
                          売却済み・成約価格の合計（{sum!.sold} 点）
                        </th>
                        <td className="sp-hide" />
                        <td className="sp-hide" />
                        <td className="sp-hide" />
                        <td className="sp-hide" />
                        <td className="num sp-hide">{sum!.soldCost ? formatYen(sum!.soldCost) : '—'}</td>
                        <td className="num">{formatYen(sum!.soldTotal)}</td>
                      </tr>
                    )}
                  </tfoot>
                </table>
              </div>
            ) : (
              <div className="cat-grid">
                {shown.map((c, i) => (
                  <CoinCard
                    key={c.id}
                    coin={c}
                    eager={i < 8}
                    base={base}
                    price={info ? shownPrice(c, info) : undefined}
                    inHand={info ? Boolean(info.inHand[c.id]) : undefined}
                    memo={info?.memos[c.id]}
                  />
                ))}
              </div>
            )}

            {view === 'table' && byCat.length > 0 && sumAll && (
              <section className="cat-bycat" aria-label="カテゴリ別の集計">
                <h2>カテゴリ別の集計{st !== 'all' || hand || own ? '（絞り込み中）' : '（全体）'}</h2>
                <div className="cat-table-wrap">
                  <table className="cat-table">
                    <thead>
                      <tr>
                        <th scope="col">カテゴリ</th>
                        <th scope="col" className="num">販売中</th>
                        <th scope="col" className="num">販売価格の合計</th>
                        <th scope="col" className="num sp-hide">売却済み</th>
                        <th scope="col" className="num sp-hide">成約価格の合計</th>
                      </tr>
                    </thead>
                    <tbody>
                      {byCat.map((r) => (
                        <tr key={r.label}>
                          <td>{r.key ? <Link href={href(base, { ...q, cat: r.key })}>{r.label}</Link> : r.label}</td>
                          <td className="num">{r.sale}</td>
                          <td className="num">{formatYen(r.total)}</td>
                          <td className="num muted sp-hide">{r.sold || '—'}</td>
                          <td className="num muted sp-hide">{r.sold ? formatYen(r.soldTotal) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th scope="row">合計</th>
                        <td className="num">{sumAll.sale}</td>
                        <td className="num">{formatYen(sumAll.total)}</td>
                        <td className="num muted sp-hide">{sumAll.sold || '—'}</td>
                        <td className="num muted sp-hide">{sumAll.sold ? formatYen(sumAll.soldTotal) : '—'}</td>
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
