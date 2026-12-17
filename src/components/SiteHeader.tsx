import Link from 'next/link';

export default function SiteHeader({ current }: { current?: 'catalog' | 'about' }) {
  return (
    <header className="cat-header">
      <div className="cat-wrap cat-header-inner">
        <Link href="/" className="cat-logo" aria-label="PAC Premier Antique Coin Collection トップへ">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="PAC Premier Antique Coin Collection" width={432} height={240} />
        </Link>
        <nav className="cat-nav" aria-label="メインメニュー">
          <Link href="/" aria-current={current === 'catalog' ? 'page' : undefined}>
            カタログ
          </Link>
          <Link href="/?cat=new">新着</Link>
        </nav>
      </div>
    </header>
  );
}
