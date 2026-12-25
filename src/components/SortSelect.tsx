'use client';

import { useRouter } from 'next/navigation';

type Props = { value: string; cat?: string; base?: string; view?: string; st?: string; hand?: boolean; own?: string; withPrice?: boolean };

export default function SortSelect({ value, cat, base = '', view = 'card', st = 'all', hand, own, withPrice }: Props) {
  const router = useRouter();
  return (
    <label className="cat-select">
      並び替え
      <select
        value={value}
        onChange={(e) => {
          const q = new URLSearchParams();
          if (cat) q.set('cat', cat);
          if (e.target.value !== 'new') q.set('sort', e.target.value);
          if (view !== 'card') q.set('view', view);
          if (st !== 'all') q.set('st', st);
          if (hand) q.set('hand', '1');
          if (own) q.set('own', own);
          const qs = q.toString();
          const top = base || '/';
          router.push(qs ? `${top}?${qs}` : top, { scroll: false });
        }}
      >
        <option value="new">新着順</option>
        <option value="old">登録の古い順</option>
        <option value="name">名前順</option>
        {withPrice && <option value="price_desc">価格の高い順</option>}
        {withPrice && <option value="price_asc">価格の安い順</option>}
      </select>
    </label>
  );
}
