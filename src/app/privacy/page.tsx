import type { Metadata } from 'next';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';

export const metadata: Metadata = { title: 'プライバシーポリシー' };

// 文面はひな形です。公開前に内容をご確認・調整ください。
export default function PrivacyPage() {
  return (
    <div className="cat">
      <SiteHeader />
      <main className="cat-wrap cat-page">
        <h1 className="mincho">プライバシーポリシー</h1>
        <p>[事業者名]（以下「当社」）は、PAC Premier Antique Coin Collection（本サイト）における個人情報を以下のとおり取り扱います。</p>

        <h2 className="mincho">取得する情報</h2>
        <p>本サイトには現在、お名前やメールアドレスなどの個人情報をご入力いただくフォームはありません。今後フォーム等を設ける場合は、本ポリシーを改定してお知らせします。</p>

        <h2 className="mincho">利用目的</h2>
        <p>個人情報を取得した場合は、その際に明示する目的の範囲内でのみ利用します。</p>

        <h2 className="mincho">第三者提供</h2>
        <p>法令に基づく場合を除き、ご本人の同意なく第三者に提供することはありません。</p>

        <h2 className="mincho">安全管理</h2>
        <p>取得した情報は、アクセス権限を管理者に限定したシステムで保管し、適切に管理します。</p>

        <h2 className="mincho">お問い合わせ窓口</h2>
        <p>[メールアドレス]</p>

        <p style={{ marginTop: 32, fontSize: 13, color: 'var(--muted)' }}>制定日：[YYYY年MM月DD日]</p>
      </main>
      <SiteFooter />
    </div>
  );
}
