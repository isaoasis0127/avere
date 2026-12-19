import type { Metadata } from 'next';

/** 価格表示版はパスワード付き。検索エンジンには載せない */
export const metadata: Metadata = {
  title: { default: '価格表示版｜PAC', template: '%s｜PAC 価格表示版' },
  robots: { index: false, follow: false },
};

export default function PriceLayout({ children }: { children: React.ReactNode }) {
  return children;
}
