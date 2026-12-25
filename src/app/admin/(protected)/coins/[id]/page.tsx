'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import CoinForm from '@/components/admin/CoinForm';
import { getCoin, getCoinInternal, getReviewNotes } from '@/lib/admin';
import { EMPTY_COST, type Coin, type CoinCost } from '@/lib/types';

export default function EditCoinPage({ params }: { params: { id: string } }) {
  const [data, setData] = useState<{ coin: Coin; notes: string; price: number; memo: string; cost: CoinCost; owner: string } | null | undefined>(undefined);

  useEffect(() => {
    Promise.all([
      getCoin(params.id),
      getReviewNotes(params.id).catch(() => ''),
      getCoinInternal(params.id).catch(() => ({ price: 0, memo: '', cost: { ...EMPTY_COST }, owner: '' })),
    ])
      .then(([coin, notes, x]) => setData(coin ? { coin, notes, price: x.price, memo: x.memo, cost: x.cost, owner: x.owner } : null))
      .catch(() => setData(null));
  }, [params.id]);

  if (data === undefined) return <p className="loading">読み込み中…</p>;
  if (data === null)
    return (
      <p className="loading">
        コインが見つかりません。<Link href="/admin/coins">商品管理へ戻る</Link>
      </p>
    );
  return <CoinForm coin={data.coin} initialReviewNotes={data.notes} initialPrice={data.price} initialMemo={data.memo} initialCost={data.cost} initialOwner={data.owner} />;
}
