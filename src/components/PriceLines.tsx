import { formatYen } from '@/lib/format';

/** 価格表示版の金額表示。販売価格を出し、売却済みならその下に成約価格も出す */
export default function PriceLines({
  price,
  soldPrice,
  sold,
  tax = true,
  soldLabel = '成約',
}: {
  price: number;
  soldPrice: number;
  sold: boolean;
  tax?: boolean;
  soldLabel?: string;
}) {
  return (
    <>
      <span className="cat-price-line">
        {price > 0 ? (
          <>
            {formatYen(price)}
            {tax && <span className="cat-price-note">（税込）</span>}
          </>
        ) : (
          <span className="cat-price-none">価格未定</span>
        )}
      </span>
      {sold && (
        <span className="cat-price-line cat-price-sold">
          <span className="cat-price-label">{soldLabel} </span>
          {soldPrice > 0 ? formatYen(soldPrice) : <span className="cat-price-none">未入力</span>}
        </span>
      )}
    </>
  );
}
