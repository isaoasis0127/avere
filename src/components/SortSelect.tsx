'use client';

import { useRouter } from 'next/navigation';

export default function SortSelect({ value, cat, base = '' }: { value: string; cat?: string; base?: string }) {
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
          const qs = q.toString();
          const top = base || '/';
          router.push(qs ? `${top}?${qs}` : top, { scroll: false });
        }}
      >
        <option value="new">新着順</option>
        <option value="old">登録の古い順</option>
        <option value="name">名前順</option>
      </select>
    </label>
  );
}
