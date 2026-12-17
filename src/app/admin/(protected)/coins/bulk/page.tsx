'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createDraftFromRow, listAllCoins, type BulkRow } from '@/lib/admin';
import { ngcLookupUrl, normalizeNgcCert } from '@/lib/format';
import { CATEGORIES, type Coin } from '@/lib/types';

type Parsed = BulkRow & { line: number; status: 'ok' | 'dup' | 'error'; note: string };

/** Excel・スプレッドシートからの貼り付け（タブ区切り）または CSV を読む */
function parse(text: string, existing: Coin[]): Parsed[] {
  const usedCert = new Set(existing.map((c) => c.ngcCert).filter(Boolean));
  const usedMgmt = new Set(existing.map((c) => c.managementNo).filter(Boolean));
  const seenCert = new Set<string>();
  const seenMgmt = new Set<string>();
  const out: Parsed[] = [];

  text.split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return;
    const cells = (raw.includes('\t') ? raw.split('\t') : raw.split(',')).map((c) => c.trim().replace(/^"|"$/g, ''));
    // 見出し行は読み飛ばす
    if (i === 0 && /管理|番号|cert|no/i.test(cells[0]) && !normalizeNgcCert(cells[1] ?? '')) return;

    const [mgmt = '', certRaw = '', name = '', catRaw = '', lookup = ''] = cells;
    const cert = normalizeNgcCert(certRaw);
    const category = (CATEGORIES as readonly string[]).includes(catRaw) ? catRaw : '';
    const row: Parsed = { line: i + 1, managementNo: mgmt, ngcCert: cert, name, category, ngcLookup: lookup, status: 'ok', note: '' };
    const notes: string[] = [];

    if (!mgmt && !cert) {
      row.status = 'error';
      notes.push('管理番号と鑑定番号がどちらもありません');
    } else if (certRaw && !cert) {
      row.status = 'error';
      notes.push('鑑定番号の形式が違います（例：4629243-125）');
    } else if ((cert && (usedCert.has(cert) || seenCert.has(cert))) || (mgmt && (usedMgmt.has(mgmt) || seenMgmt.has(mgmt)))) {
      row.status = 'dup';
      notes.push('登録済み、または同じ番号が重複しています');
    }
    if (catRaw && !category) notes.push(`カテゴリ「${catRaw}」は一覧にないため未選択にします`);
    row.note = notes.join('／');
    if (cert) seenCert.add(cert);
    if (mgmt) seenMgmt.add(mgmt);
    out.push(row);
  });
  return out;
}

export default function BulkEntryPage() {
  const [existing, setExisting] = useState<Coin[] | null>(null);
  const [text, setText] = useState('');
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    listAllCoins()
      .then(setExisting)
      .catch(() => setError('登録済みのコインを読み込めませんでした。'));
  }, []);

  const rows = useMemo(() => (existing ? parse(text, existing) : []), [text, existing]);
  const okRows = rows.filter((r) => r.status === 'ok');

  async function run() {
    if (okRows.length === 0) return;
    if (!window.confirm(`${okRows.length} 件の下書き（非公開・画像なし）を作成します。よろしいですか？`)) return;
    setRunning(true);
    setFinished(false);
    setDone(0);
    setFailed([]);
    for (const r of okRows) {
      try {
        await createDraftFromRow(r);
      } catch {
        setFailed((f) => [...f, r.managementNo || r.ngcCert]);
      }
      setDone((n) => n + 1);
    }
    setRunning(false);
    setFinished(true);
    listAllCoins().then(setExisting).catch(() => undefined);
    setText('');
  }

  return (
    <>
      <div className="cell-sub" style={{ fontSize: 13 }}>
        <Link href="/admin/coins">商品管理</Link>　›　一括エントリー
      </div>
      <div className="admin-head" style={{ marginTop: 8 }}>
        <h1 className="mincho">一括エントリー</h1>
      </div>
      <p className="admin-sub">
        管理番号と NGC 鑑定番号をまとめて貼り付けると、コインの下書き（非公開・画像なし）を一度に作成します。画像の追加とラベルの読み取りは、各コインの編集画面で行います。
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
            <p className="hint" style={{ margin: 0 }}>
              Excel やスプレッドシートから、次の順の列をそのまま貼り付けてください（1行に1枚）。3列目以降は省略できます。
              <br />
              <strong>管理番号 ／ NGC 鑑定番号 ／ 名称 ／ カテゴリ ／ NGC 照会のグレード指定</strong>
            </p>
            <label htmlFor="bulk-text" className="sr-only">
              貼り付け欄
            </label>
            <textarea
              id="bulk-text"
              className="input"
              rows={12}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={'A-001\t4629243-125\nA-002\t4629291-031\nA-003\t3762430-009'}
              style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 14 }}
              disabled={running || existing === null}
            />
            <div className="cell-sub">
              カテゴリは次のいずれか：{CATEGORIES.join('／')}。グレード指定を省略すると NGCAncients（古代コイン用）になります。
            </div>
          </fieldset>
        </div>

        <div className="edit-col-side">
          <fieldset className="fieldset">
            <legend>作成</legend>
            <div style={{ fontSize: 14 }}>
              作成できる行：<strong>{okRows.length}</strong> 件
              <br />
              <span className="cell-sub">
                重複 {rows.filter((r) => r.status === 'dup').length} 件・エラー {rows.filter((r) => r.status === 'error').length} 件は作成しません
              </span>
            </div>
            <button type="button" className="btn btn-primary" onClick={run} disabled={running || okRows.length === 0}>
              {running ? `作成中… ${done} / ${okRows.length}` : `${okRows.length} 件の下書きを作成`}
            </button>
            {finished && (
              <p className="hint" role="status" style={{ margin: 0 }}>
                {done - failed.length} 件を作成しました。
                {failed.length > 0 && ` 作成できなかったもの：${failed.join('、')}`}
                <br />
                <Link href="/admin/coins?filter=noimage">画像なしのコインを一覧で見る</Link>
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
                <th>行</th>
                <th>管理番号</th>
                <th>NGC 鑑定番号</th>
                <th>名称</th>
                <th>カテゴリ</th>
                <th>状態</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.line}>
                  <td className="cell-sub">{r.line}</td>
                  <td>{r.managementNo || '—'}</td>
                  <td>
                    {r.ngcCert ? (
                      <a href={ngcLookupUrl(r.ngcCert, r.ngcLookup)} target="_blank" rel="noreferrer">
                        {r.ngcCert}
                      </a>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{r.name || <span className="cell-sub">（あとで入力）</span>}</td>
                  <td className="cell-sub">{r.category || '—'}</td>
                  <td>
                    <span className={`chip ${r.status === 'ok' ? 'chip-完了' : r.status === 'dup' ? 'chip-対応中' : 'chip-未対応'}`}>
                      {r.status === 'ok' ? '作成' : r.status === 'dup' ? '重複' : 'エラー'}
                    </span>
                    {r.note && <div className="cell-sub">{r.note}</div>}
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
