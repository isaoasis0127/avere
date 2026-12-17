import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import CoinGallery from '@/components/CoinGallery';
import CoinCard from '@/components/CoinCard';
import { cachedPublishedCoin, cachedPublishedCoins } from '@/lib/cached';
import { coverImage } from '@/lib/coins';
import { gradeLabel, ngcLookupUrl, originLabel } from '@/lib/format';
import { INTRO_SECTIONS } from '@/lib/types';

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

export default async function CoinDetailPage({ params }: Params) {
  const coin = await cachedPublishedCoin(params.id);
  if (!coin) notFound();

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
    .filter((c) => c.id !== coin.id && (coin.category ? c.category === coin.category : true))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 4);

  return (
    <div className="cat">
      <SiteHeader />
      <main>
        <nav className="cat-wrap cat-crumb" aria-label="パンくずリスト">
          <Link href="/">カタログ</Link>
          {coin.category && (
            <>
              <span aria-hidden="true">　/　</span>
              <Link href={`/?cat=${encodeURIComponent(coin.category)}`}>{coin.category}</Link>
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
                <CoinCard key={c.id} coin={c} />
              ))}
            </div>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
