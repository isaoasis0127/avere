'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { listAllCoins, listPriceInfo, setCoinPrice, setInHand } from '@/lib/admin';
import { formatYen, normalizeNgcCert } from '@/lib/format';
import type { Coin } from '@/lib/types';

type Row = { line: number; cert: string; price: number; hand?: boolean; coin?: Coin; note: string };

/** 3列目（手元）の印。●・○・1・あり など */
const HAND_MARK = /^(●|○|〇|◯|✓|✔|1|有|あり|手元|yes|true)$/i;

/** 「NGC 鑑定番号 ⇥ 価格」を貼り付けて、価格表示版の価格をまとめて登録する */
export default function BulkPricePage() {
  const [coins, setCoins] = useState<Coin[] | null>(null);
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [hands, setHands] = useState<Record<string, boolean>>({});
  const [text, setText] = useState('');
  const [unit, setUnit] = useState<'yen' | 'man'>('yen');
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([listAllCoins(), listPriceInfo()])
      .then(([c, info]) => {
        setCoins(c);
        setPrices(info.prices);
        setHands(info.inHand);
      })
      .catch(() => setError('コインを読み込めませんでした。'));
  }, []);

  const rows: Row[] = useMemo(() => {
    if (!coins) return [];
    const byCert = new Map(coins.filter((c) => c.ngcCert).map((c) => [c.ngcCert, c]));
    const out: Row[] = [];
    text.split(/\r?\n/).forEach((raw, i) => {
      const cells = (raw.includes('\t') ? raw.split('\t') : raw.split(',')).map((s) => s.trim());
      const cert = normalizeNgcCert(cells[0] ?? '');
      if (!cert) return; // 見出し行・空行は飛ばす
      const n = Number((cells[1] ?? '').replace(/[^\d.]/g, ''));
      const price = Number.isFinite(n) && n > 0 ? Math.round(unit === 'man' ? n * 10000 : n) : 0;
      const coin = byCert.get(cert);
      // 3列目があれば「手元」として読む（空欄 = 手元にない）。2列だけなら手元は変更しない
      const hand = cells.length >= 3 ? HAND_MARK.test(cells[2]) : undefined;
      out.push({
        line: i + 1,
        cert,
        price,
        hand,
        coin,
        note: !coin ? 'カタログに登録されていません' : !price ? '価格が読み取れません' : '',
      });
    });
    return out;
  }, [text, unit, coins]);

  const ok = rows.filter((r) => r.coin && r.price);
  const changed = ok.filter(
    (r) => prices[r.coin!.id] !== r.price || (r.hand !== undefined && Boolean(hands[r.coin!.id]) !== r.hand),
  );

  async function run() {
    if (changed.length === 0) return;
    if (!window.confirm(`${changed.length} 枚の価格を登録します。よろしいですか？`)) return;
    setRunning(true);
    setFinished(false);
    setDone(0);
    setFailed([]);
    for (const r of changed) {
      try {
        const id = r.coin!.id;
        if (prices[id] !== r.price) {
          await setCoinPrice(id, r.price);
          setPrices((p) => ({ ...p, [id]: r.price }));
        }
        if (r.hand !== undefined && Boolean(hands[id]) !== r.hand) {
          await setInHand(id, r.hand);
          setHands((h) => ({ ...h, [id]: r.hand! }));
        }
      } catch {
        setFailed((f) => [...f, r.cert]);
      }
      setDone((n) => n + 1);
    }
    setRunning(false);
    setFinished(true);
  }

  const noPrice = (coins ?? []).filter((c) => !prices[c.id] && !ok.some((r) => r.coin?.id === c.id));

  return (
    <>
      <div className="cell-sub" style={{ fontSize: 13 }}>
        <Link href="/admin/coins">商品管理</Link>　›　価格の一括登録
      </div>
      <div className="admin-head" style={{ marginTop: 8 }}>
        <h1 className="mincho">価格の一括登録</h1>
      </div>
      <p className="admin-sub">
        「NGC 鑑定番号 ⇥ 価格 ⇥ 手元」を Excel から貼り付けると、価格表示版（/price）の価格と「手元」をまとめて登録します。3列目（手元）は ● などの印があれば手元あり、空欄なら手元なしです。3列目を付けなければ手元は変更しません。公開カタログには表示されません。
      </p>
      {error && (
        <p className="form-error" role="alert" style={{ marginTop: 16 }}>
          {error}
        </p>
      )}

      <div className="edit-grid">
        <div className="edit-col-main">
          <fieldset className="fieldset">
            <legend>貼り付け</legend>
            <div style={{ display: 'flex', gap: 16, fontSize: 14 }}>
              <label>
                <input type="radio" checked={unit === 'yen'} onChange={() => setUnit('yen')} /> 円で入力
              </label>
              <label>
                <input type="radio" checked={unit === 'man'} onChange={() => setUnit('man')} /> 万円で入力
              </label>
            </div>
            <label htmlFor="price-text" className="sr-only">
              貼り付け欄
            </label>
            <textarea
              id="price-text"
              className="input"
              rows={12}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={'4680477-003\t1050000\t●\n4538420-008\t900000\t'}
              style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 14 }}
              disabled={running || coins === null}
            />
          </fieldset>
        </div>
        <div className="edit-col-side">
          <fieldset className="fieldset">
            <legend>登録</legend>
            <div style={{ fontSize: 14 }}>
              登録・変更する価格：<strong>{changed.length}</strong> 件
              <br />
              <span className="cell-sub">
                変更なし {ok.length - changed.length} 件・対象外 {rows.length - ok.length} 件
              </span>
            </div>
            <button type="button" className="btn btn-primary" onClick={run} disabled={running || changed.length === 0}>
              {running ? `登録中… ${done} / ${changed.length}` : `${changed.length} 件の価格を登録`}
            </button>
            {finished && (
              <p className="hint" role="status" style={{ margin: 0 }}>
                {done - failed.length} 件を登録しました。価格表示版には1分ほどで反映されます。
                {failed.length > 0 && ` 登録できなかったもの：${failed.join('、')}`}
              </p>
            )}
            {coins && rows.length > 0 && noPrice.length > 0 && (
              <div className="cell-sub">貼り付けた一覧にない・価格未定のカタログ掲載コイン：{noPrice.length} 枚</div>
            )}
          </fieldset>
        </div>
      </div>

      {rows.length > 0 && (
        <div className="panel table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>行</th>
                <th>NGC 鑑定番号</th>
                <th>コイン</th>
                <th>現在の価格</th>
                <th>新しい価格</th>
                <th>手元</th>
                <th>状態</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const cur = r.coin ? prices[r.coin.id] ?? 0 : 0;
                const curHand = r.coin ? Boolean(hands[r.coin.id]) : false;
                const same = cur === r.price && (r.hand === undefined || curHand === r.hand);
                const status = r.note ? 'エラー' : same ? '変更なし' : '登録';
                return (
                  <tr key={r.line}>
                    <td className="cell-sub">{r.line}</td>
                    <td>{r.cert}</td>
                    <td>{r.coin ? r.coin.name : '—'}</td>
                    <td className="cell-sub">{cur ? formatYen(cur) : '未定'}</td>
                    <td>{r.price ? formatYen(r.price) : '—'}</td>
                    <td className="cell-sub">{r.hand === undefined ? (curHand ? '●（変更なし）' : '—') : r.hand ? '●' : 'なし'}</td>
                    <td>
                      <span className={`chip ${status === '登録' ? 'chip-完了' : status === '変更なし' ? 'chip-対応中' : 'chip-未対応'}`}>{status}</span>
                      {r.note && <div className="cell-sub">{r.note}</div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
