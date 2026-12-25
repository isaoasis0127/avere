import Link from 'next/link';
import { notFound } from 'next/navigation';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import CoinGallery from '@/components/CoinGallery';
import CoinCard from '@/components/CoinCard';
import { cachedPublishedCoin, cachedPublishedCoins } from '@/lib/cached';
import { formatYen, gradeLabel, ngcLookupUrl, originLabel } from '@/lib/format';
import { INTRO_SECTIONS, costTotal, hasCost, type PriceInfo } from '@/lib/types';
import { shownPrice } from '@/lib/priceInfo';

type Props = {
  id: string;
  /** '' = 公開カタログ、'/price' = 価格表示版 */
  base?: string;
  /** 価格表示版のときだけ渡す（価格・成約価格・手元） */
  info?: PriceInfo;
};

/** コイン詳細（公開版と価格表示版で共用） */
export default async function CoinDetailView({ id, base = '', info }: Props) {
  const coin = await cachedPublishedCoin(id);
  // 売却済みは公開カタログでは表示しない
  if (!coin || (!info && coin.sold)) notFound();

  const grade = gradeLabel(coin.gradingCompany, coin.grade);
  const specs = (
    [
      ['カテゴリ', coin.category],
      ['発行国・地域', coin.country],
      ['年代', coin.year],
      ['額面', coin.denomination],
      ['素材', coin.material],
      ['鑑定', grade],
      ['NGC 鑑定番号', coin.ngcCert],
    ] as [string, string][]
  ).filter(([, v]) => v);
  const tags = [grade, coin.material, coin.category].filter(Boolean);
  const story = INTRO_SECTIONS.filter(({ key }) => key !== 'overview' && coin.intro[key].trim());

  const all = await cachedPublishedCoins();
  const related = all
    .filter((c) => c.id !== coin.id && !c.sold && (coin.category ? c.category === coin.category : true))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 4);

  return (
    <div className="cat">
      <SiteHeader base={base} />
      <main>
        <nav className="cat-wrap cat-crumb" aria-label="パンくずリスト">
          <Link href={base || '/'}>カタログ</Link>
          {coin.category && (
            <>
              <span aria-hidden="true">　/　</span>
              <Link href={`${base || '/'}?cat=${encodeURIComponent(coin.category)}`}>{coin.category}</Link>
            </>
          )}
          <span aria-hidden="true">　/　</span>
          <span>{coin.name}</span>
        </nav>

        <section className="cat-wrap cat-detail">
          <CoinGallery name={coin.name} images={coin.images} />

          <div className="cat-info">
            <div className="cat-brand">PAC PREMIER ANTIQUE COIN COLLECTION</div>
            {coin.isSample && <p className="cat-sample-note">この掲載は表示例のための見本です。</p>}
            <h1>
              {grade && <span className="cat-info-grade">{grade} </span>}
              {coin.name}
            </h1>
            {originLabel(coin.country, coin.year) && <div className="cat-info-origin">{originLabel(coin.country, coin.year)}</div>}
            {tags.length > 0 && (
              <ul className="cat-tags">
                {tags.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            )}
            {info && (
              <div className={coin.sold ? 'cat-price is-sold' : 'cat-price'}>
                {(coin.sold || info.inHand[coin.id] || info.owners[coin.id]) && (
                  <div className="cat-flags">
                    {info.owners[coin.id] && <span className="cat-flag cat-flag-owner">所有者：{info.owners[coin.id]}</span>}
                    {coin.sold && <span className="cat-flag cat-flag-sold">売却済み</span>}
                    {info.inHand[coin.id] && <span className="cat-flag cat-flag-hand">手元にあります</span>}
                  </div>
                )}
                {shownPrice(coin, info) ? (
                  <>
                    {coin.sold && <span className="cat-price-label">成約価格 </span>}
                    {formatYen(shownPrice(coin, info))}
                    <span className="cat-price-note">（税込）</span>
                  </>
                ) : (
                  <span className="cat-price-none">{coin.sold ? '成約価格未入力' : '価格未定'}</span>
                )}
              </div>
            )}
            {info && hasCost(info.costs[coin.id]) && (() => {
              const c = info.costs[coin.id];
              const usd = (n: number) => (n ? `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : '—');
              const yen = (n: number) => (n ? formatYen(n) : '—');
              return (
                <div className="cat-memo-box cat-cost">
                  <div className="cat-memo-head">原価</div>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col" />
                        <th scope="col">USD</th>
                        <th scope="col">JPY</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <th scope="row">仕入原価</th>
                        <td>{usd(c.costUsd)}</td>
                        <td>{yen(c.costJpy)}</td>
                      </tr>
                      <tr>
                        <th scope="row">輸送費</th>
                        <td>{usd(c.shipUsd)}</td>
                        <td>{yen(c.shipJpy)}</td>
                      </tr>
                      <tr>
                        <th scope="row">関税</th>
                        <td>{usd(c.dutyUsd)}</td>
                        <td>{yen(c.dutyJpy)}</td>
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr>
                        <th scope="row">合計</th>
                        <td />
                        <td>{formatYen(costTotal(c))}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              );
            })()}
            {info?.memos[coin.id] && (
              <div className="cat-memo-box">
                <div className="cat-memo-head">メモ</div>
                <div className="cat-memo">{info.memos[coin.id]}</div>
              </div>
            )}
            {coin.intro.overview && <p className="cat-lead">{coin.intro.overview}</p>}

            {ngcLookupUrl(coin.ngcCert, coin.ngcLookup) && (
              <a className="cat-ngc" href={ngcLookupUrl(coin.ngcCert, coin.ngcLookup)} target="_blank" rel="noopener noreferrer">
                NGC 鑑定情報を見る（鑑定番号 {coin.ngcCert}）
                <span aria-hidden="true"> ↗</span>
              </a>
            )}

            {specs.length > 0 && (
              <details className="cat-acc" open>
                <summary>商品の詳細</summary>
                <dl>
                  {specs.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
          </div>
        </section>

        {story.length > 0 && (
          <section className="cat-story" aria-label="このコインの物語">
            <div className="cat-story-inner">
              <h2>このコインの物語</h2>
              {story.map(({ key, title }) => (
                <article key={key}>
                  <h3>{title}</h3>
                  <p>{coin.intro[key]}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        {related.length > 0 && (
          <section className="cat-wrap cat-related" aria-label="関連するコイン">
            <h2>関連するコイン</h2>
            <div className="cat-grid">
              {related.map((c) => (
                <CoinCard
                  key={c.id}
                  coin={c}
                  base={base}
                  price={info ? shownPrice(c, info) : undefined}
                  inHand={info ? Boolean(info.inHand[c.id]) : undefined}
                />
              ))}
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
