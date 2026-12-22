'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { createCoin, listAllCoins, newCoinId, saveReviewNotes, uploadCoinImage } from '@/lib/admin';
import { ngcLookupUrl } from '@/lib/format';
import { certOf, guessCategory, guessMaterial, isPricingItems, managementNoOf, tidyGrade, type PricingItem } from '@/lib/pricingImport';
import type { Coin, CoinImage } from '@/lib/types';

type Row = {
  item: PricingItem;
  cert: string;
  mgmt: string;
  category: string;
  material: string;
  grade: string;
  files: File[];
  thumb: string;
  dup: boolean;
};

const usd = (n: number | null) => (n ? `$${n.toLocaleString('en-US')}` : '—');

export default function ImportFromPricingPage() {
  const [existing, setExisting] = useState<Coin[] | null>(null);
  const [items, setItems] = useState<PricingItem[] | null>(null);
  const [files, setFiles] = useState<Map<string, File>>(new Map());
  const [publish, setPublish] = useState(true);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState('');
  const dirInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    dirInput.current?.setAttribute('webkitdirectory', '');
    listAllCoins()
      .then(setExisting)
      .catch(() => setError('登録済みのコインを読み込めませんでした。'));
  }, []);

  async function onPick(list: FileList | null) {
    setError('');
    setFinished(false);
    setLog([]);
    if (!list || list.length === 0) return;
    const map = new Map<string, File>();
    let jsonFile: File | null = null;
    for (const f of Array.from(list)) {
      if (f.name === 'pac-import.json') jsonFile = f;
      else if (/\.(jpe?g|png|webp)$/i.test(f.name)) map.set(f.name, f);
    }
    if (!jsonFile) {
      setError('pac-import.json が見つかりません。「pac-import」フォルダごと選んでください。');
      return;
    }
    try {
      const data: unknown = JSON.parse((await jsonFile.text()).replace(/^\uFEFF/, ''));
      const arr = Array.isArray(data) ? data : [data];
      if (!isPricingItems(arr)) throw new Error();
      // PowerShell の書き出しでは画像1枚だと文字列になる場合があるため配列にそろえる
      setItems(arr.map((x) => ({ ...x, images: Array.isArray(x.images) ? x.images : x.images ? [String(x.images)] : [] })));
      setFiles(map);
    } catch {
      setError('pac-import.json を読み込めませんでした。');
    }
  }

  const rows: Row[] = useMemo(() => {
    if (!items || !existing) return [];
    const certs = new Set(existing.map((c) => c.ngcCert).filter(Boolean));
    const mgmts = new Set(existing.map((c) => c.managementNo).filter(Boolean));
    return items.map((item) => {
      const cert = certOf(item);
      const mgmt = managementNoOf(item);
      const fs = item.images.map((n) => files.get(n)).filter((f): f is File => Boolean(f));
      return {
        item,
        cert,
        mgmt,
        category: guessCategory(item),
        material: guessMaterial(item),
        grade: tidyGrade(item.grade),
        files: fs,
        thumb: fs[0] ? URL.createObjectURL(fs[0]) : '',
        dup: (cert !== '' && certs.has(cert)) || (cert === '' && mgmt !== '' && mgmts.has(mgmt)),
      };
    });
  }, [items, files, existing]);

  const targets = rows.filter((r) => !r.dup);
  const withImg = targets.filter((r) => r.files.length > 0).length;

  async function run() {
    if (targets.length === 0) return;
    const msg = publish
      ? `${targets.length} 枚を登録します。画像のある ${withImg} 枚はそのまま公開し、画像のない ${targets.length - withImg} 枚は非公開の下書きにします。よろしいですか？`
      : `${targets.length} 枚を非公開の下書きとして登録します。よろしいですか？`;
    if (!window.confirm(msg)) return;
    setRunning(true);
    setFinished(false);
    setDone(0);
    setLog([]);
    const today = new Date().toLocaleDateString('ja-JP');
    for (const r of targets) {
      const label = r.mgmt ? `No.${r.mgmt}` : r.cert;
      try {
        const id = newCoinId();
        const images: CoinImage[] = [];
        for (const f of r.files.slice(0, 4)) images.push(await uploadCoinImage(id, f));
        await createCoin(id, {
          name: (r.item.name ?? '').trim() || `【未入力】${label}`,
          price: 0,
          category: r.category,
          managementNo: r.mgmt,
          ngcCert: r.cert,
          ngcLookup: 'NGCAncients',
          country: '',
          year: '',
          denomination: '',
          material: r.material,
          gradingCompany: r.cert ? 'NGC' : '',
          grade: r.grade,
          images,
          intro: { overview: '', history: '', design: '', appeal: '' },
          isSample: false,
          sold: false,
          published: publish && images.length > 0,
        });
        await saveReviewNotes(
          id,
          [
            `在庫値付けシステムから取り込み（${today}）`,
            `試算価格: ${usd(r.item.price)}`,
            r.item.cat ? `区分: ${r.item.cat}` : '',
            r.item.lot ? `ロット: ${r.item.lot}` : '',
            r.item.ngc ? `NGC ラベル: ${r.item.ngc}` : '',
            '名称・カテゴリ・素材は自動設定です。確認してください。',
          ]
            .filter(Boolean)
            .join('\n'),
        );
      } catch (e) {
        setLog((l) => [...l, `${label}：${e instanceof Error ? e.message : '登録できませんでした'}`]);
      }
      setDone((n) => n + 1);
    }
    setRunning(false);
    setFinished(true);
    listAllCoins().then(setExisting).catch(() => undefined);
  }

  return (
    <>
      <div className="cell-sub" style={{ fontSize: 13 }}>
        <Link href="/admin/coins">商品管理</Link>　›　在庫システムから取り込み
      </div>
      <div className="admin-head" style={{ marginTop: 8 }}>
        <h1 className="mincho">在庫システムから取り込み</h1>
      </div>
      <p className="admin-sub">
        在庫値付けシステムで「販売中」のコインを、画像ごとカタログに登録します。先に PC で書き出しスクリプトを実行し、できた「pac-import」フォルダを選んでください。
      </p>

      {error && (
        <p className="form-error" role="alert" style={{ marginTop: 16 }}>
          {error}
        </p>
      )}

      <div className="edit-grid">
        <div className="edit-col-main">
          <fieldset className="fieldset">
            <legend>1. フォルダを選ぶ</legend>
            <label className="btn" style={{ alignSelf: 'flex-start' }}>
              「pac-import」フォルダを選ぶ
              <input
                ref={dirInput}
                type="file"
                multiple
                className="sr-only"
                disabled={running || existing === null}
                onChange={(e) => onPick(e.target.files)}
              />
            </label>
            {items && (
              <div className="cell-sub">
                {items.length} 枚を読み込みました（画像ファイル {files.size} 件）。登録済み {rows.length - targets.length} 枚は飛ばします。
              </div>
            )}
          </fieldset>
        </div>
        <div className="edit-col-side">
          <fieldset className="fieldset">
            <legend>2. 登録</legend>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
              <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} disabled={running} />
              画像のあるコインはすぐ公開する
            </label>
            <div className="cell-sub">
              登録対象 {targets.length} 枚（画像あり {withImg} 枚・なし {targets.length - withImg} 枚）
            </div>
            <button type="button" className="btn btn-primary" onClick={run} disabled={running || targets.length === 0}>
              {running ? `登録中… ${done} / ${targets.length}` : `${targets.length} 枚を登録`}
            </button>
            {finished && (
              <p className="hint" role="status" style={{ margin: 0 }}>
                {done - log.length} 枚を登録しました。
                {log.length > 0 && (
                  <>
                    <br />
                    登録できなかったもの：
                    {log.map((l) => (
                      <span key={l} style={{ display: 'block' }}>
                        {l}
                      </span>
                    ))}
                  </>
                )}
                <br />
                <Link href="/admin/coins">商品管理の一覧へ</Link>
              </p>
            )}
          </fieldset>
        </div>
      </div>

      {rows.length > 0 && (
        <div className="panel table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>画像</th>
                <th>名称</th>
                <th>管理番号 / NGC</th>
                <th>カテゴリ・素材</th>
                <th>グレード</th>
                <th>試算価格</th>
                <th>状態</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.item.key}>
                  <td>
                    <span className="mini-coins">
                      <span className="mini-coin">{r.thumb && <img src={r.thumb} alt="" />}</span>
                      <span className="cell-sub" style={{ alignSelf: 'center' }}>
                        {r.files.length ? `${r.files.length}枚` : '画像なし'}
                      </span>
                    </span>
                  </td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{r.item.name || '—'}</div>
                    <div className="cell-sub">{r.item.cat}</div>
                  </td>
                  <td className="cell-sub">
                    <div>{r.mgmt || '—'}</div>
                    {r.cert && (
                      <a href={ngcLookupUrl(r.cert)} target="_blank" rel="noreferrer">
                        {r.cert}
                      </a>
                    )}
                  </td>
                  <td className="cell-sub">
                    {r.category}
                    <br />
                    {r.material || '—'}
                  </td>
                  <td className="cell-sub">{r.grade || '—'}</td>
                  <td className="cell-sub">{usd(r.item.price)}</td>
                  <td>
                    <span className={`chip ${r.dup ? 'chip-対応中' : 'chip-完了'}`}>{r.dup ? '登録済み' : '登録'}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
