import Link from 'next/link';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';

export default function NotFound() {
  return (
    <div className="cat">
      <SiteHeader />
      <main className="cat-wrap cat-page" style={{ textAlign: 'center' }}>
        <h1 className="cat-title">ページが見つかりません</h1>
        <p>お探しのコインは、掲載を終了した可能性があります。</p>
        <Link href="/" className="cat-btn">
          カタログへ戻る
        </Link>
      </main>
      <SiteFooter />
    </div>
  );
}
