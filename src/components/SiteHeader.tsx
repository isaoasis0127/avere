import Link from 'next/link';

export default function SiteHeader({ current, base = '' }: { current?: 'catalog' | 'about'; base?: string }) {
  const top = base || '/';
  return (
    <header className="cat-header">
      <div className="cat-wrap cat-header-inner">
        <Link href={top} className="cat-logo" aria-label="PAC Premier Antique Coin Collection トップへ">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="PAC Premier Antique Coin Collection" width={432} height={240} />
        </Link>
        <nav className="cat-nav" aria-label="メインメニュー">
          {base && <span className="cat-nav-badge">価格表示版</span>}
          <Link href={top} aria-current={current === 'catalog' ? 'page' : undefined}>
            カタログ
          </Link>
          <Link href={`${top}?cat=new`}>新着</Link>
        </nav>
      </div>
    </header>
  );
}
