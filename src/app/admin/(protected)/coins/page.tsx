'use client';

/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { deleteCoin, listAllCoins, listPriceInfo, setCoinPrice, setCoinPublished, setCoinSold, setCost, setInHand, setMemo, setOwner, setSoldPrice, getReviewNotes } from '@/lib/admin';
import { formatDate, formatYen, ngcLookupUrl, originLabel } from '@/lib/format';
import { COST_KEYS, EMPTY_COST, EMPTY_PRICE_INFO, OWNER_PRESETS, costTotal, type Coin, type CoinCost, type PriceInfo } from '@/lib/types';

type Filter = 'all' | 'pub' | 'priv' | 'noimage' | 'noprice' | 'sale' | 'sold' | 'hand';

/** 一覧からその場で金額（円）を入力する欄。フォーカスを外すか Enter で保存 */
function PriceCell({
  value,
  save: persist,
  onSaved,
  onError,
  label = '価格（円）',
  placeholder = '未定',
}: {
  value: number;
  save: (n: number) => Promise<void>;
  onSaved: (n: number) => void;
  onError: () => void;
  label?: string;
  placeholder?: string;
}) {
  const [v, setV] = useState(value > 0 ? value.toLocaleString('ja-JP') : '');
  const [state, setState] = useState<'' | 'saving' | 'saved'>('');
  useEffect(() => setV(value > 0 ? value.toLocaleString('ja-JP') : ''), [value]);
  async function save() {
    const n = Number(v.replace(/[^\d]/g, '')) || 0;
    if (n === value) return setV(n > 0 ? n.toLocaleString('ja-JP') : '');
    setState('saving');
    try {
      await persist(n);
      onSaved(n);
      setState('saved');
      setTimeout(() => setState(''), 1500);
    } catch {
      setState('');
      onError();
    }
  }
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span className="cell-sub">¥</span>
      <input
        className="input"
        inputMode="numeric"
        aria-label={label}
        placeholder={placeholder}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
        style={{ width: 120, textAlign: 'right', padding: '6px 8px' }}
      />
      <span className="cell-sub" aria-live="polite" style={{ width: 36 }}>
        {state === 'saving' ? '保存中' : state === 'saved' ? '保存済' : ''}
      </span>
    </span>
  );
}

/** 一覧からその場でメモを入力する欄（価格表示版に表示）。フォーカスを外すと保存 */
function MemoCell({ value, save, onSaved, onError }: { value: string; save: (v: string) => Promise<void>; onSaved: (v: string) => void; onError: () => void }) {
  const [v, setV] = useState(value);
  const [state, setState] = useState<'' | 'saving' | 'saved'>('');
  useEffect(() => setV(value), [value]);
  async function commit() {
    if (v.trim() === value.trim()) return;
    setState('saving');
    try {
      await save(v);
      onSaved(v.trim());
      setState('saved');
      setTimeout(() => setState(''), 1500);
    } catch {
      setState('');
      onError();
    }
  }
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <textarea
        className="input"
        aria-label="メモ（価格表示版に表示）"
        placeholder="メモ"
        rows={2}
        maxLength={2000}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={commit}
        style={{ width: 200, padding: '6px 8px', fontSize: 13, resize: 'vertical' }}
      />
      <span className="cell-sub" aria-live="polite" style={{ minHeight: 16 }}>
        {state === 'saving' ? '保存中' : state === 'saved' ? '保存済' : ''}
      </span>
    </span>
  );
}

const COST_FIELDS: { key: keyof CoinCost; label: string }[] = [
  { key: 'costUsd', label: '仕入 USD' },
  { key: 'costJpy', label: '仕入 JPY' },
  { key: 'shipUsd', label: '輸送 USD' },
  { key: 'shipJpy', label: '輸送 JPY' },
  { key: 'dutyUsd', label: '関税 USD' },
  { key: 'dutyJpy', label: '関税 JPY' },
];

/** 一覧からその場で原価を入力する欄。「入力」で開き、「保存」で保存 */
function CostCell({ value, save, onSaved, onError }: { value?: CoinCost; save: (c: CoinCost) => Promise<void>; onSaved: (c: CoinCost) => void; onError: () => void }) {
  const cur = value ?? EMPTY_COST;
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [v, setV] = useState<Record<keyof CoinCost, string>>(() => toText(cur));
  function toText(c: CoinCost) {
    return Object.fromEntries(COST_KEYS.map((k) => [k, c[k] > 0 ? String(c[k]) : ''])) as Record<keyof CoinCost, string>;
  }
  const parsed = Object.fromEntries(
    COST_KEYS.map((k) => {
      const n = Number(v[k].replace(/[^\d.]/g, ''));
      return [k, Number.isFinite(n) && n > 0 ? n : 0];
    }),
  ) as CoinCost;
  async function commit() {
    setSaving(true);
    try {
      await save(parsed);
      onSaved(parsed);
      setOpen(false);
    } catch {
      onError();
    }
    setSaving(false);
  }
  if (!open)
    return (
      <span style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
        <span>{costTotal(cur) ? formatYen(costTotal(cur)) : <span className="cell-sub">未入力</span>}</span>
        <button
          type="button"
          className="btn"
          style={{ padding: '4px 10px', minHeight: 0, fontSize: 12 }}
          onClick={() => (setV(toText(cur)), setOpen(true))}
        >
          {costTotal(cur) ? '編集' : '入力'}
        </button>
      </span>
    );
  return (
    <span style={{ display: 'grid', gridTemplateColumns: 'auto 110px', gap: '4px 6px', alignItems: 'center', fontSize: 12 }}>
      {COST_FIELDS.map((f) => (
        <label key={f.key} style={{ display: 'contents' }}>
          <span className="cell-sub">{f.label}</span>
          <input
            className="input"
            inputMode="decimal"
            value={v[f.key]}
            onChange={(e) => setV((x) => ({ ...x, [f.key]: e.target.value }))}
            style={{ padding: '4px 6px', textAlign: 'right', fontSize: 13 }}
          />
        </label>
      ))}
      <span className="cell-sub">合計 JPY</span>
      <strong style={{ textAlign: 'right' }}>{formatYen(costTotal(parsed))}</strong>
      <span />
      <span style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
        <button type="button" className="btn" style={{ padding: '4px 8px', minHeight: 0, fontSize: 12 }} onClick={() => setOpen(false)} disabled={saving}>
          取消
        </button>
        <button type="button" className="btn btn-primary" style={{ padding: '4px 8px', minHeight: 0, fontSize: 12 }} onClick={commit} disabled={saving}>
          {saving ? '保存中' : '保存'}
        </button>
      </span>
    </span>
  );
}

/** 一覧からその場で所有者を入力する欄。フォーカスを外すか Enter で保存 */
function OwnerCell({ value, save, onSaved, onError }: { value: string; save: (v: string) => Promise<void>; onSaved: (v: string) => void; onError: () => void }) {
  const [v, setV] = useState(value);
  const [state, setState] = useState<'' | 'saving' | 'saved'>('');
  useEffect(() => setV(value), [value]);
  async function commit() {
    if (v.trim() === value.trim()) return;
    setState('saving');
    try {
      await save(v);
      onSaved(v.trim());
      setState('saved');
      setTimeout(() => setState(''), 1500);
    } catch {
      setState('');
      onError();
    }
  }
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <input
        className="input"
        aria-label="所有者"
        placeholder="所有者"
        list="owner-options"
        maxLength={100}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
        style={{ width: 110, padding: '6px 8px', fontSize: 13 }}
      />
      <span className="cell-sub" aria-live="polite" style={{ minHeight: 16 }}>
        {state === 'saving' ? '保存中' : state === 'saved' ? '保存済' : ''}
      </span>
    </span>
  );
}

export default function AdminCoinsPage() {
  const [coins, setCoins] = useState<Coin[] | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState<PriceInfo>(EMPTY_PRICE_INFO);
  const prices = info.prices;

  useEffect(() => {
    // 一括エントリー後のリンク（?filter=noimage）に対応
    const f = new URLSearchParams(window.location.search).get('filter');
    if (f && ['noimage', 'pub', 'priv', 'noprice', 'sale', 'sold', 'hand'].includes(f)) setFilter(f as Filter);
    listPriceInfo()
      .then(setInfo)
      .catch(() => undefined);
    listAllCoins()
      .then(setCoins)
      .catch(() => setError('コインを読み込めませんでした。'));
  }, []);

  const counts = useMemo(() => {
    const list = coins ?? [];
    const pub = list.filter((c) => c.published).length;
    return { all: list.length, pub, priv: list.length - pub, noimage: list.filter((c) => c.images.length === 0).length, noprice: list.filter((c) => !c.sold && !prices[c.id]).length,
      sale: list.filter((c) => !c.sold).length,
      sold: list.filter((c) => c.sold).length,
      hand: list.filter((c) => info.inHand[c.id]).length,
    };
  }, [coins, prices, info]);

  const rows = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return (coins ?? []).filter((c) => {
      if (filter === 'pub' && !c.published) return false;
      if (filter === 'priv' && c.published) return false;
      if (filter === 'noimage' && c.images.length > 0) return false;
      if (filter === 'noprice' && (c.sold || prices[c.id])) return false;
      if (filter === 'sale' && c.sold) return false;
      if (filter === 'sold' && !c.sold) return false;
      if (filter === 'hand' && !info.inHand[c.id]) return false;
      if (!kw) return true;
      return [c.name, c.country, c.year, c.managementNo, c.ngcCert, info.memos[c.id] ?? '', info.owners[c.id] ?? ''].some((v) => v.toLowerCase().includes(kw));
    });
  }, [coins, filter, q, prices, info]);

  async function toggle(c: Coin) {
    const next = !c.published;
    setCoins((list) => list?.map((x) => (x.id === c.id ? { ...x, published: next } : x)) ?? null);
    try {
      await setCoinPublished(c.id, next);
    } catch {
      setCoins((list) => list?.map((x) => (x.id === c.id ? { ...x, published: !next } : x)) ?? null);
      setError('掲載状態を変更できませんでした。');
    }
  }

  async function soldToggle(c: Coin, sold: boolean) {
    setCoins((list) => list?.map((x) => (x.id === c.id ? { ...x, sold } : x)) ?? null);
    try {
      await setCoinSold(c.id, sold);
    } catch {
      setCoins((list) => list?.map((x) => (x.id === c.id ? { ...x, sold: !sold } : x)) ?? null);
      setError('状態を変更できませんでした。');
    }
  }

  async function handToggle(c: Coin, on: boolean) {
    const put = (v: boolean) => setInfo((x) => ({ ...x, inHand: { ...x.inHand, [c.id]: v } }));
    put(on);
    try {
      await setInHand(c.id, on);
    } catch {
      put(!on);
      setError('「手元」を変更できませんでした。');
    }
  }

  const [ownerBusy, setOwnerBusy] = useState(false);
  const noOwner = (coins ?? []).filter((c) => !info.owners[c.id]);
  const ownerOptions = Array.from(new Set([...OWNER_PRESETS, ...Object.values(info.owners)])).filter(Boolean);

  /** 所有者が未設定のコインに初期値を入れる。在庫システムから取り込んだもの = Avere、それ以外（直近に追加したもの）= PAC */
  async function initOwners() {
    setOwnerBusy(true);
    try {
      const notes = await Promise.all(noOwner.map((c) => getReviewNotes(c.id).catch(() => '')));
      const plan = noOwner.map((c, i) => ({ c, owner: notes[i].startsWith('在庫値付けシステムから取り込み') ? 'Avere' : 'PAC' }));
      const pac = plan.filter((p) => p.owner === 'PAC');
      const msg =
        `所有者が未設定の ${plan.length} 枚に初期値を入れます。\n\n` +
        `・Avere（在庫システムから取り込んだもの）：${plan.length - pac.length} 枚\n` +
        `・PAC（それ以外）：${pac.length} 枚\n` +
        (pac.length ? `\nPAC にするコイン：\n${pac.map((p) => `　${p.c.name}`).join('\n')}\n` : '') +
        `\nよろしいですか？（あとから一覧で変更できます）`;
      if (!window.confirm(msg)) return;
      for (const p of plan) {
        await setOwner(p.c.id, p.owner);
        setInfo((x) => ({ ...x, owners: { ...x.owners, [p.c.id]: p.owner } }));
      }
    } catch {
      setError('所有者を設定できませんでした。');
    } finally {
      setOwnerBusy(false);
    }
  }

  async function remove(c: Coin) {
    if (!window.confirm(`「${c.name}」を削除します。画像も削除され、元に戻せません。よろしいですか？`)) return;
    try {
      await deleteCoin(c);
      setCoins((list) => list?.filter((x) => x.id !== c.id) ?? null);
    } catch {
      setError('削除できませんでした。');
    }
  }

  const tabs: [Filter, string][] = [
    ['all', 'すべて'],
    ['pub', '公開中'],
    ['priv', '非公開'],
    ['noimage', '画像なし'],
    ['noprice', '価格未定'],
    ['sale', '販売中'],
    ['sold', '売却済み'],
    ['hand', '手元'],
  ];

  return (
    <>
      <div className="admin-head">
        <h1 className="mincho">商品管理</h1>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <Link href="/admin/coins/prices" className="btn">
          価格の一括登録
        </Link>
        <Link href="/admin/coins/import" className="btn">
          在庫システムから取り込み
        </Link>
        <Link href="/admin/coins/bulk" className="btn">
          一括エントリー
        </Link>
        <Link href="/admin/coins/new" className="btn btn-primary">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
          コインを新規登録
        </Link>
        </div>
      </div>

      <div className="admin-tools">
        <div className="tabs" role="group" aria-label="掲載状態で絞り込み">
          {tabs.map(([k, label]) => (
            <button key={k} type="button" className="tab" aria-pressed={filter === k} onClick={() => setFilter(k)}>
              {label}（{counts[k]}）
            </button>
          ))}
        </div>
        <label className="search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6E5A47" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.5-4.5" />
          </svg>
          <span className="sr-only">検索</span>
          <input type="search" placeholder="名称・管理番号・鑑定番号・メモ・所有者で検索" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>

      {error && (
        <p className="form-error" role="alert" style={{ marginTop: 16 }}>
          {error}
        </p>
      )}

      <datalist id="owner-options">
        {ownerOptions.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>

      {coins && noOwner.length > 0 && (
        <p className="hint" style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
          所有者が未設定のコインが {noOwner.length} 枚あります。
          <button type="button" className="btn" onClick={initOwners} disabled={ownerBusy}>
            {ownerBusy ? '設定中…' : '初期値を入れる（取り込み分 = Avere・それ以外 = PAC）'}
          </button>
        </p>
      )}

      <div className="panel table-wrap">
        {coins === null ? (
          <p className="loading">読み込み中…</p>
        ) : rows.length === 0 ? (
          <p className="loading">{coins.length === 0 ? 'まだコインが登録されていません。「コインを新規登録」から追加してください。' : '該当するコインはありません。'}</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>画像</th>
                <th>コイン名</th>
                <th>管理番号 / NGC</th>
                <th>カテゴリ</th>
                <th>価格（価格表示版）</th>
                <th>所有者</th>
                <th>原価（JPY）</th>
                <th>状態</th>
                <th>手元</th>
                <th>メモ（価格表示版）</th>
                <th>掲載</th>
                <th>更新日</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="mini-coins">
                      <span className="mini-coin">{c.images[0] && <img src={c.images[0].url} alt="" />}</span>
                      <span className="cell-sub" style={{ alignSelf: 'center' }}>{c.images.length ? `${c.images.length}枚` : '画像なし'}</span>
                    </span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 500 }}>
                      {c.isSample && <span className="sample-badge" style={{ marginRight: 8 }}>見本</span>}
                      {c.name}
                    </div>
                    <div className="cell-sub">{originLabel(c.country, c.year)}</div>
                  </td>
                  <td className="cell-sub">
                    <div>{c.managementNo || '—'}</div>
                    {c.ngcCert && (
                      <a href={ngcLookupUrl(c.ngcCert, c.ngcLookup)} target="_blank" rel="noreferrer">
                        {c.ngcCert}
                      </a>
                    )}
                  </td>
                  <td className="cell-sub">{c.category || '—'}</td>
                  <td>
                    <PriceCell
                      value={prices[c.id] ?? 0}
                      save={(n) => setCoinPrice(c.id, n)}
                      onSaved={(n) => setInfo((x) => ({ ...x, prices: { ...x.prices, [c.id]: n } }))}
                      onError={() => setError(`「${c.name}」の価格を保存できませんでした。`)}
                    />
                    {c.sold && (
                      <div style={{ marginTop: 6 }}>
                        <span className="cell-sub">成約 </span>
                        <PriceCell
                          label="成約価格（円）"
                          placeholder="成約価格"
                          value={info.soldPrices[c.id] ?? 0}
                          save={(n) => setSoldPrice(c.id, n)}
                          onSaved={(n) => setInfo((x) => ({ ...x, soldPrices: { ...x.soldPrices, [c.id]: n } }))}
                          onError={() => setError(`「${c.name}」の成約価格を保存できませんでした。`)}
                        />
                      </div>
                    )}
                  </td>
                  <td>
                    <OwnerCell
                      value={info.owners[c.id] ?? ''}
                      save={(v) => setOwner(c.id, v)}
                      onSaved={(v) => setInfo((i) => ({ ...i, owners: { ...i.owners, [c.id]: v } }))}
                      onError={() => setError(`「${c.name}」の所有者を保存できませんでした。`)}
                    />
                  </td>
                  <td>
                    <CostCell
                      value={info.costs[c.id]}
                      save={(x) => setCost(c.id, x)}
                      onSaved={(x) => setInfo((i) => ({ ...i, costs: { ...i.costs, [c.id]: x } }))}
                      onError={() => setError(`「${c.name}」の原価を保存できませんでした。`)}
                    />
                  </td>
                  <td>
                    <select
                      className="input"
                      aria-label={`${c.name}の状態`}
                      value={c.sold ? 'sold' : 'sale'}
                      onChange={(e) => soldToggle(c, e.target.value === 'sold')}
                      style={{ padding: '6px 8px', width: 'auto' }}
                    >
                      <option value="sale">販売中</option>
                      <option value="sold">売却済み</option>
                    </select>
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`${c.name}は手元にある`}
                      checked={Boolean(info.inHand[c.id])}
                      onChange={(e) => handToggle(c, e.target.checked)}
                      style={{ width: 18, height: 18 }}
                    />
                  </td>
                  <td>
                    <MemoCell
                      value={info.memos[c.id] ?? ''}
                      save={(v) => setMemo(c.id, v)}
                      onSaved={(v) => setInfo((x) => ({ ...x, memos: { ...x.memos, [c.id]: v } }))}
                      onError={() => setError(`「${c.name}」のメモを保存できませんでした。`)}
                    />
                  </td>
                  <td>
                    <button type="button" className="toggle" aria-pressed={c.published} aria-label={`${c.name}の掲載を切り替え`} onClick={() => toggle(c)}>
                      <span className="toggle-track">
                        <span className="toggle-knob" />
                      </span>
                      <span className="toggle-label">{c.published ? '公開中' : '非公開'}</span>
                    </button>
                  </td>
                  <td className="cell-sub">{formatDate(c.updatedAt)}</td>
                  <td>
                    <span className="row-actions">
                      <Link href={`/admin/coins/${c.id}`} className="btn">
                        編集
                      </Link>
                      <button type="button" className="btn btn-danger" onClick={() => remove(c)}>
                        削除
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="hint">「非公開」にしたコインは公開サイトに表示されません。変更は最大1分ほどで公開サイトに反映されます。</p>
    </>
  );
}
