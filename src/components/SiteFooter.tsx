import Link from 'next/link';

export default function SiteFooter() {
  return (
    <footer className="cat-footer">
      <div className="cat-wrap cat-footer-inner">
        <div className="cat-footer-links">
          <Link href="/">カタログ</Link>
          <Link href="/privacy">プライバシーポリシー</Link>
        </div>
        <span>© PAC Premier Antique Coin Collection</span>
      </div>
    </footer>
  );
}
