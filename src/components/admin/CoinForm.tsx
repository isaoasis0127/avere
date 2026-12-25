'use client';

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatYen, ngcLookupUrl, normalizeNgcCert } from '@/lib/format';
import {
  ACCEPTED_TYPES,
  MAX_SOURCE_BYTES,
  createCoin,
  deleteCoin,
  generateIntro,
  introIsEmpty,
  readLabel,
  newCoinId,
  removeImage,
  saveReviewNotes,
  updateCoin,
  uploadCoinImage, setCoinPrice, setCost, setMemo, setOwner } from '@/lib/admin';
import {
  CATEGORIES,
  COST_KEYS,
  OWNER_PRESETS,
  EMPTY_COST,
  EMPTY_INTRO,
  costTotal,
  INTRO_SECTIONS,
  MAX_IMAGES,
  type Coin,
  type CoinCost,
  type CoinFields,
  type CoinImage,
  type CoinIntro,
} from '@/lib/types';

const MATERIALS = ['', '金', '銀', '銅', '白金', 'その他'];

type Props = { coin?: Coin; initialReviewNotes?: string; initialPrice?: number; initialMemo?: string; initialCost?: CoinCost; initialOwner?: string };

const COST_FIELDS: { key: keyof CoinCost; label: string; unit: 'USD' | 'JPY' }[] = [
  { key: 'costUsd', label: '仕入原価', unit: 'USD' },
  { key: 'costJpy', label: '仕入原価', unit: 'JPY' },
  { key: 'shipUsd', label: '輸送費', unit: 'USD' },
  { key: 'shipJpy', label: '輸送費', unit: 'JPY' },
  { key: 'dutyUsd', label: '関税', unit: 'USD' },
  { key: 'dutyJpy', label: '関税', unit: 'JPY' },
];

const costStr = (n: number) => (n > 0 ? String(n) : '');
const costNum = (s: string) => {
  const n = Number(s.replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export default function CoinForm({ coin, initialReviewNotes = '', initialPrice = 0, initialMemo = '', initialCost = EMPTY_COST, initialOwner = '' }: Props) {
  const [owner, setOwnerText] = useState(initialOwner);
  const [cost, setCostText] = useState<Record<keyof CoinCost, string>>({
    costUsd: costStr(initialCost.costUsd),
    costJpy: costStr(initialCost.costJpy),
    shipUsd: costStr(initialCost.shipUsd),
    shipJpy: costStr(initialCost.shipJpy),
    dutyUsd: costStr(initialCost.dutyUsd),
    dutyJpy: costStr(initialCost.dutyJpy),
  });
  const costValue: CoinCost = {
    costUsd: costNum(cost.costUsd),
    costJpy: costNum(cost.costJpy),
    shipUsd: costNum(cost.shipUsd),
    shipJpy: costNum(cost.shipJpy),
    dutyUsd: costNum(cost.dutyUsd),
    dutyJpy: costNum(cost.dutyJpy),
  };
  const [memo, setMemoText] = useState(initialMemo);
  const router = useRouter();
  const isNew = !coin;
  const coinId = useRef(coin?.id ?? '');

  const [f, setF] = useState({
    name: coin?.name ?? '',
    price: initialPrice > 0 ? String(initialPrice) : coin && coin.price > 0 ? String(coin.price) : '',
    category: coin?.category ?? '',
    managementNo: coin?.managementNo ?? '',
    ngcCert: coin?.ngcCert ?? '',
    ngcLookup: coin?.ngcLookup ?? 'NGCAncients',
    country: coin?.country ?? '',
    year: coin?.year ?? '',
    denomination: coin?.denomination ?? '',
    material: coin?.material ?? '',
    gradingCompany: coin?.gradingCompany ?? '',
    grade: coin?.grade ?? '',
    isSample: coin?.isSample ?? false,
    sold: coin?.sold ?? false,
    published: coin?.published ?? false,
  });
  const [intro, setIntro] = useState<CoinIntro>(coin?.intro ?? EMPTY_INTRO);
  const [reviewNotes, setReviewNotes] = useState(initialReviewNotes);
  const [images, setImages] = useState<CoinImage[]>(coin?.images ?? []);

  /** 今回の編集でアップロードした画像（キャンセル時に削除） */
  const freshPaths = useRef<Set<string>>(new Set());
  /** 保存済みの画像のうち、保存時に削除するもの */
  const [removedPaths, setRemovedPaths] = useState<string[]>([]);
  /** 直近に AI が生成した文章（編集されたかの判定用） */
  const lastDraft = useRef<CoinIntro | null>(null);

  const [uploading, setUploading] = useState(0);
  const [aiBusy, setAiBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [aiError, setAiError] = useState('');
  const [labelBusy, setLabelBusy] = useState(false);
  const [labelMsg, setLabelMsg] = useState('');
  const [aiDone, setAiDone] = useState(false);

  const getId = () => {
    if (!coinId.current) coinId.current = newCoinId();
    return coinId.current;
  };

  // 未保存のまま離れるときに確認
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const touch = () => setDirty(true);
  const set =
    (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      setF((s) => ({ ...s, [k]: e.target.value }));
      touch();
    };

  // ---------- 画像 ----------

  function validateFile(file: File): string | null {
    if (!ACCEPTED_TYPES.includes(file.type)) return 'JPG・PNG・WebP の画像を選択してください。';
    if (file.size > MAX_SOURCE_BYTES) return '15MB 以下の画像を選択してください。';
    return null;
  }

  function discard(path: string) {
    if (freshPaths.current.has(path)) {
      freshPaths.current.delete(path);
      removeImage(path);
    } else {
      setRemovedPaths((p) => [...p, path]);
    }
  }

  async function addFiles(list: FileList | File[]) {
    setError('');
    const files = Array.from(list);
    const room = MAX_IMAGES - images.length;
    if (room <= 0) return setError(`画像は最大${MAX_IMAGES}枚までです。`);
    if (files.length > room) setError(`画像は最大${MAX_IMAGES}枚までです。先頭の${room}枚のみ追加します。`);
    for (const file of files.slice(0, room)) {
      const bad = validateFile(file);
      if (bad) {
        setError(bad);
        continue;
      }
      setUploading((n) => n + 1);
      try {
        const img = await uploadCoinImage(getId(), file);
        freshPaths.current.add(img.path);
        setImages((arr) => (arr.length < MAX_IMAGES ? [...arr, img] : arr));
        touch();
      } catch (e) {
        console.error(e);
        setError(e instanceof Error ? e.message : '画像をアップロードできませんでした。');
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  async function replaceAt(index: number, file: File) {
    const bad = validateFile(file);
    if (bad) return setError(bad);
    setError('');
    setUploading((n) => n + 1);
    try {
      const img = await uploadCoinImage(getId(), file);
      freshPaths.current.add(img.path);
      const old = images[index];
      setImages((arr) => arr.map((x, i) => (i === index ? img : x)));
      if (old) discard(old.path);
      touch();
    } catch {
      setError('画像を差し替えできませんでした。');
    } finally {
      setUploading((n) => n - 1);
    }
  }

  function removeAt(index: number) {
    const old = images[index];
    setImages((arr) => arr.filter((_, i) => i !== index));
    if (old) discard(old.path);
    touch();
  }

  function move(index: number, dir: -1 | 1) {
    const j = index + dir;
    if (j < 0 || j >= images.length) return;
    setImages((arr) => {
      const next = [...arr];
      [next[index], next[j]] = [next[j], next[index]];
      return next;
    });
    touch();
  }

  // ---------- ラベル読み取り ----------

  async function runLabel() {
    setLabelMsg('');
    setLabelBusy(true);
    try {
      const r = await readLabel(images.map((i) => i.path));
      const isBlank = (v: string) => !v.trim() || v.startsWith('【未入力】');
      let filled = 0;
      const next = { ...f };
      const put = (k: 'name' | 'country' | 'year' | 'denomination' | 'material' | 'gradingCompany' | 'grade' | 'category', v: string) => {
        if (v && isBlank(next[k])) {
          next[k] = v;
          filled++;
        }
      };
      put('name', r.name);
      put('country', r.country);
      put('year', r.year);
      put('denomination', r.denomination);
      put('material', r.material);
      put('gradingCompany', r.gradingCompany);
      put('grade', r.grade);
      put('category', r.category);
      const labelCert = normalizeNgcCert(r.ngcCert);
      if (labelCert && !next.ngcCert.trim()) {
        next.ngcCert = labelCert;
        filled++;
      }
      setF(next);
      const cert = normalizeNgcCert(r.ngcCert);
      const notes: string[] = [];
      if (cert && f.ngcCert.trim() && normalizeNgcCert(f.ngcCert) !== cert)
        notes.push(`・ラベルの鑑定番号（${cert}）が入力済みの番号（${f.ngcCert}）と一致しません。`);
      notes.push(...r.needsReview.map((x) => `・${x}`));
      if (r.labelText) notes.push(`・ラベルの読み取り結果: ${r.labelText}`);
      if (notes.length) setReviewNotes((s) => [s.trim(), ...notes].filter(Boolean).join('\n'));
      setLabelMsg(
        filled > 0
          ? '空欄の項目をラベルの内容で埋めました。入力済みの項目は変更していません。内容を確認してください。'
          : '読み取りましたが、新しく埋められる空欄はありませんでした（結果は「要確認」欄に記録しました）。',
      );
      touch();
    } catch (e) {
      setLabelMsg(e instanceof Error ? e.message : 'ラベルを読み取れませんでした。');
    } finally {
      setLabelBusy(false);
    }
  }

  // ---------- AI ----------

  async function runAi() {
    setAiError('');
    setAiDone(false);
    const edited =
      !introIsEmpty(intro) &&
      (!lastDraft.current || INTRO_SECTIONS.some(({ key }) => lastDraft.current![key] !== intro[key]));
    if (edited && !window.confirm('入力済み・編集済みの紹介文を、新しい生成結果で上書きします。よろしいですか？')) return;

    setAiBusy(true);
    try {
      const draft = await generateIntro({
        name: f.name,
        country: f.country,
        year: f.year,
        denomination: f.denomination,
        material: f.material,
        gradingCompany: f.gradingCompany,
        grade: f.grade,
        imagePaths: images.map((i) => i.path),
      });
      const next: CoinIntro = {
        overview: draft.overview,
        history: draft.history,
        design: draft.design,
        appeal: draft.appeal,
      };
      setIntro(next);
      lastDraft.current = next;
      setReviewNotes(draft.needsReview.map((s) => `・${s}`).join('\n'));
      setAiDone(true);
      touch();
    } catch (e) {
      setAiError(e instanceof Error ? e.message : 'AI 生成に失敗しました。');
    } finally {
      setAiBusy(false);
    }
  }

  // ---------- 保存・削除 ----------

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const price = Number(f.price.replace(/[^\d]/g, ''));
    if (!f.name.trim()) return setError('名称を入力してください。');
    if (f.price.trim() && (!Number.isFinite(price) || price <= 0)) return setError('価格は数字で入力してください（空欄なら価格未定）。');
    const cert = f.ngcCert.trim() ? normalizeNgcCert(f.ngcCert) : '';
    if (f.ngcCert.trim() && !cert) return setError('NGC 鑑定番号は「1234567-123」の形で入力してください。');
    if (uploading > 0) return setError('画像のアップロードが終わるまでお待ちください。');

    setSaving(true);
    try {
      const id = getId();
      const fields: CoinFields = {
        name: f.name.trim(),
        // 価格は公開ページから読めない coinPrices に保存する（ここは常に 0）
        price: 0,
        category: f.category,
        managementNo: f.managementNo.trim(),
        ngcCert: cert,
        ngcLookup: f.ngcLookup.trim() || 'NGCAncients',
        country: f.country.trim(),
        year: f.year.trim(),
        denomination: f.denomination.trim(),
        material: f.material,
        gradingCompany: f.gradingCompany.trim(),
        grade: f.grade.trim(),
        images,
        intro: {
          overview: intro.overview.trim(),
          history: intro.history.trim(),
          design: intro.design.trim(),
          appeal: intro.appeal.trim(),
        },
        isSample: f.isSample,
        sold: f.sold,
        published: f.published,
      };
      if (isNew) await createCoin(id, fields);
      else await updateCoin(id, fields);
      await saveReviewNotes(id, reviewNotes.trim());
      await setCoinPrice(id, f.price.trim() ? price : 0);
      if (memo.trim() !== initialMemo.trim()) await setMemo(id, memo);
      if (owner.trim() !== initialOwner.trim()) await setOwner(id, owner);
      if (COST_KEYS.some((k) => costValue[k] !== initialCost[k])) await setCost(id, costValue);
      await Promise.all(removedPaths.map(removeImage));
      freshPaths.current.clear();
      setDirty(false);
      router.push('/admin/coins');
    } catch (err) {
      console.error(err);
      // 入力内容は保持したままエラーを表示
      setError('保存できませんでした。入力内容はそのまま残っています。通信環境を確認して、もう一度「保存する」を押してください。');
      setSaving(false);
    }
  }

  function onCancel() {
    if (dirty && !window.confirm('保存していない変更を破棄します。よろしいですか？')) return;
    freshPaths.current.forEach((p) => removeImage(p));
    freshPaths.current.clear();
    setDirty(false);
    router.push('/admin/coins');
  }

  async function onDelete() {
    if (!coin) return;
    if (!window.confirm(`「${coin.name}」を削除します。画像も削除され、元に戻せません。よろしいですか？`)) return;
    setSaving(true);
    try {
      await deleteCoin({ ...coin, images: [...coin.images, ...images] });
      setDirty(false);
      router.push('/admin/coins');
    } catch {
      setError('削除できませんでした。');
      setSaving(false);
    }
  }

  const busy = saving || uploading > 0;

  return (
    <form onSubmit={onSubmit} noValidate>
      <div className="cell-sub" style={{ fontSize: 13 }}>
        <Link href="/admin/coins">商品管理</Link>　›　{isNew ? '新規登録' : '編集'}
      </div>
      <div className="admin-head" style={{ marginTop: 8 }}>
        <h1 className="mincho">{isNew ? 'コインを新規登録' : 'コインを編集'}</h1>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {coin?.published && (
            <a href={`/coins/${coin.id}`} target="_blank" rel="noreferrer" className="btn">
              公開ページを見る
            </a>
          )}
          <button type="button" className="btn" onClick={onCancel} disabled={saving}>
            キャンセル
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {saving ? '保存中…' : '保存する'}
          </button>
        </div>
      </div>
      <p className="hint">運用の流れ：画像登録 → 補足情報入力 → AI で紹介文を生成 → 確認・編集 → 公開</p>

      {error && (
        <p className="form-error" role="alert" style={{ marginTop: 16 }}>
          {error}
        </p>
      )}

      <div className="edit-grid">
        <div className="edit-col-main">
          {/* ---- 画像 ---- */}
          <fieldset className="fieldset">
            <legend>
              画像<span className="req">必須・最大{MAX_IMAGES}枚</span>
            </legend>
            <div className="image-grid">
              {images.map((img, i) => (
                <div key={img.path || img.url} className="image-tile">
                  <div className="image-frame">
                    <img src={img.url} alt={`画像${i + 1}`} />
                    {i === 0 && <span className="cover-badge">代表画像</span>}
                  </div>
                  <div className="image-actions">
                    <button type="button" className="icon-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`画像${i + 1}を前へ`}>
                      ←
                    </button>
                    <button type="button" className="icon-sm" onClick={() => move(i, 1)} disabled={i === images.length - 1} aria-label={`画像${i + 1}を後ろへ`}>
                      →
                    </button>
                    <label className="icon-sm" style={{ cursor: 'pointer' }}>
                      差替
                      <input
                        type="file"
                        accept={ACCEPTED_TYPES.join(',')}
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) replaceAt(i, file);
                        }}
                      />
                    </label>
                    <button type="button" className="icon-sm danger" onClick={() => removeAt(i)} aria-label={`画像${i + 1}を削除`}>
                      削除
                    </button>
                  </div>
                </div>
              ))}
              {images.length + uploading < MAX_IMAGES && (
                <DropZone onFiles={addFiles} />
              )}
              {Array.from({ length: uploading }).map((_, i) => (
                <div key={`up-${i}`} className="image-tile">
                  <div className="image-frame uploading">アップロード中…</div>
                </div>
              ))}
            </div>
            <p className="hint" style={{ margin: 0 }}>
              JPG・PNG・WebP（15MB まで）。表面・裏面・その他の順がおすすめです。先頭の画像が一覧の代表画像になります。
            </p>
            <div className="ai-bar">
              <div>
                <div style={{ fontWeight: 500 }}>画像からラベルを読み取る</div>
                <div className="cell-sub">鑑定ケースのラベルを AI が読み取り、名称・年代・グレードなどの空欄を埋めます。</div>
              </div>
              <button type="button" className="btn" onClick={runLabel} disabled={labelBusy || uploading > 0 || images.length === 0}>
                {labelBusy ? '読み取り中…' : 'ラベルを読み取る'}
              </button>
            </div>
            {labelMsg && (
              <p className="hint" role="status" style={{ margin: 0 }}>
                {labelMsg}
              </p>
            )}
          </fieldset>

          {/* ---- 基本情報 ---- */}
          <fieldset className="fieldset">
            <legend>基本情報</legend>
            <div className="field">
              <label htmlFor="c-name">
                名称<span className="req">必須</span>
              </label>
              <input id="c-name" className="input" value={f.name} onChange={set('name')} maxLength={200} />
            </div>
            <div className="two-col">
              <div className="field">
                <label htmlFor="c-mgmt">管理番号（社内用・非公開）</label>
                <input id="c-mgmt" className="input" value={f.managementNo} onChange={set('managementNo')} maxLength={50} />
              </div>
              <div className="field">
                <label htmlFor="c-ngc">NGC 鑑定番号</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input id="c-ngc" className="input" value={f.ngcCert} onChange={set('ngcCert')} placeholder="4629243-125" maxLength={20} />
                  {ngcLookupUrl(f.ngcCert, f.ngcLookup) && (
                    <a className="btn" href={ngcLookupUrl(f.ngcCert, f.ngcLookup)} target="_blank" rel="noreferrer" style={{ whiteSpace: 'nowrap' }}>
                      NGC で開く
                    </a>
                  )}
                </div>
              </div>
              <div className="field">
                <label htmlFor="c-ngc-lookup">NGC 照会のグレード指定</label>
                <input id="c-ngc-lookup" className="input" value={f.ngcLookup} onChange={set('ngcLookup')} placeholder="NGCAncients" maxLength={30} />
                <span className="cell-sub">古代コインは NGCAncients のまま。近代コインはグレードの数字（例：63）。</span>
              </div>
            </div>
            <div className="field" style={{ maxWidth: 320 }}>
              <label htmlFor="c-category">カテゴリ（公開一覧の絞り込みに使用）</label>
              <select id="c-category" className="input" value={f.category} onChange={set('category')}>
                <option value="">未選択</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ maxWidth: 320 }}>
              <label htmlFor="c-price">価格（円）— 価格表示版（/price）にだけ表示されます。空欄は「価格未定」</label>
              <input id="c-price" className="input" inputMode="numeric" style={{ textAlign: 'right' }} value={f.price} onChange={set('price')} placeholder="1000000" />
            </div>
            <div className="field" style={{ maxWidth: 320 }}>
              <label htmlFor="c-owner">所有者 — 価格表示版（/price）にだけ表示されます</label>
              <input
                id="c-owner"
                className="input"
                list="c-owner-options"
                maxLength={100}
                value={owner}
                onChange={(e) => (setOwnerText(e.target.value), touch())}
                placeholder="PAC / Avere / CODE など"
              />
              <datalist id="c-owner-options">
                {OWNER_PRESETS.map((o) => (
                  <option key={o} value={o} />
                ))}
              </datalist>
            </div>
            <div className="field">
              <label htmlFor="c-memo">メモ — 価格表示版（/price）にだけ表示されます</label>
              <textarea
                id="c-memo"
                className="input"
                rows={3}
                maxLength={2000}
                value={memo}
                onChange={(e) => (setMemoText(e.target.value), touch())}
                placeholder="例：12/20 ○○様に成約／委託先に出品中 など"
              />
            </div>
          </fieldset>

          {/* ---- 原価 ---- */}
          <fieldset className="fieldset">
            <legend>原価（価格表示版にだけ表示）</legend>
            <div className="cost-grid">
              {COST_FIELDS.map((c) => (
                <div className="field" key={c.key}>
                  <label htmlFor={`c-${c.key}`}>
                    {c.label}（{c.unit}）
                  </label>
                  <input
                    id={`c-${c.key}`}
                    className="input"
                    inputMode="decimal"
                    style={{ textAlign: 'right' }}
                    value={cost[c.key]}
                    onChange={(e) => (setCostText((x) => ({ ...x, [c.key]: e.target.value })), touch())}
                    placeholder={c.unit === 'USD' ? '0.00' : '0'}
                  />
                </div>
              ))}
            </div>
            <div className="cost-total">
              原価合計（JPY）<strong>{formatYen(costTotal(costValue))}</strong>
              <span className="cell-sub">＝ 仕入原価 + 輸送費 + 関税（JPY）</span>
            </div>
          </fieldset>

          {/* ---- 補足情報 ---- */}
          <fieldset className="fieldset">
            <legend>補足情報（任意）</legend>
            <div className="two-col">
              <div className="field">
                <label htmlFor="c-country">発行国・地域</label>
                <input id="c-country" className="input" value={f.country} onChange={set('country')} maxLength={100} />
              </div>
              <div className="field">
                <label htmlFor="c-year">年代</label>
                <input id="c-year" className="input" value={f.year} onChange={set('year')} placeholder="1839年 / 紀元前5世紀" maxLength={100} />
              </div>
              <div className="field">
                <label htmlFor="c-denom">額面</label>
                <input id="c-denom" className="input" value={f.denomination} onChange={set('denomination')} placeholder="5ポンド" maxLength={100} />
              </div>
              <div className="field">
                <label htmlFor="c-material">素材</label>
                <select id="c-material" className="input" value={f.material} onChange={set('material')}>
                  {MATERIALS.map((m) => (
                    <option key={m} value={m}>
                      {m || '未選択'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="c-gcompany">鑑定会社</label>
                <input id="c-gcompany" className="input" value={f.gradingCompany} onChange={set('gradingCompany')} placeholder="PCGS / NGC" maxLength={100} />
              </div>
              <div className="field">
                <label htmlFor="c-grade">グレード</label>
                <input id="c-grade" className="input" value={f.grade} onChange={set('grade')} placeholder="PF62" maxLength={100} />
              </div>
            </div>
          </fieldset>

          {/* ---- 紹介文 ---- */}
          <fieldset className="fieldset">
            <legend>紹介文</legend>
            <div className="ai-bar">
              <div>
                <div style={{ fontWeight: 500 }}>AI で紹介文の下書きを作成</div>
                <div className="cell-sub">登録した画像と補足情報をもとに、コインに関わる人物と時代の史実を中心に4つの項目を作成します。名称に発行者・肖像の人物名（例：フィリップ1世）を入れると精度が上がります。内容を確認・編集してから公開してください。</div>
              </div>
              <button type="button" className="btn btn-gold" onClick={runAi} disabled={aiBusy || uploading > 0}>
                <SparkIcon />
                {aiBusy ? '生成中…（30秒ほど）' : introIsEmpty(intro) ? 'AIで紹介文を生成' : 'AIで再生成'}
              </button>
            </div>
            {aiError && (
              <p className="form-error" role="alert">
                {aiError}
              </p>
            )}
            {aiDone && (
              <p className="hint" role="status" style={{ margin: 0 }}>
                下書きを作成しました。「要確認」の項目を確かめてから公開してください。
              </p>
            )}

            {INTRO_SECTIONS.map(({ key, title }, i) => (
              <div key={key} className="field">
                <label htmlFor={`intro-${key}`}>
                  {['①', '②', '③', '④'][i]} {title}
                </label>
                <textarea
                  id={`intro-${key}`}
                  className="input"
                  rows={key === 'history' ? 14 : 5}
                  maxLength={3000}
                  value={intro[key]}
                  onChange={(e) => {
                    setIntro((s) => ({ ...s, [key]: e.target.value }));
                    touch();
                  }}
                />
              </div>
            ))}

            <div className="review-box">
              <label htmlFor="review-notes" className="review-title">
                要確認（管理者のみ・公開ページには表示されません）
              </label>
              <textarea
                id="review-notes"
                className="input"
                rows={4}
                maxLength={5000}
                placeholder="AI が画像だけでは確定できなかった点がここに表示されます。確認が済んだら削除してかまいません。"
                value={reviewNotes}
                onChange={(e) => {
                  setReviewNotes(e.target.value);
                  touch();
                }}
              />
            </div>
          </fieldset>
        </div>

        <div className="edit-col-side">
          <fieldset className="fieldset">
            <legend>掲載状態</legend>
            <label className="radio-card">
              <input type="radio" name="pub" checked={f.published} onChange={() => (setF((s) => ({ ...s, published: true })), touch())} />
              公開する<small>サイトに表示</small>
            </label>
            <label className="radio-card">
              <input type="radio" name="pub" checked={!f.published} onChange={() => (setF((s) => ({ ...s, published: false })), touch())} />
              非公開にする<small>管理画面のみ</small>
            </label>
            <label className="check-row">
              <input type="checkbox" checked={f.isSample} onChange={(e) => (setF((s) => ({ ...s, isSample: e.target.checked })), touch())} />
              見本（サンプル）商品として表示する
            </label>
            <label className="check-row">
              <input type="checkbox" checked={f.sold} onChange={(e) => (setF((s) => ({ ...s, sold: e.target.checked })), touch())} />
              売却済み<small style={{ display: 'block', color: '#8a8378' }}>公開カタログには出さず、価格表示版に「売却済み」として表示します（公開中のままにしてください）。成約価格は商品管理の一覧で入力します。</small>
            </label>
          </fieldset>

          {!isNew && (
            <div className="danger-zone">
              <span>このコインを削除します。元に戻せません。</span>
              <button type="button" className="btn btn-danger" onClick={onDelete} disabled={saving}>
                削除する
              </button>
            </div>
          )}
        </div>
      </div>
    </form>
  );
}

function DropZone({ onFiles }: { onFiles: (files: FileList) => void }) {
  const [drag, setDrag] = useState(false);
  return (
    <div className="image-tile">
      <label
        className={`drop${drag ? ' dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (e.dataTransfer.files?.length) onFiles(e.dataTransfer.files);
        }}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#86662B" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4" />
        </svg>
        画像を追加
        <br />
        ドラッグ＆ドロップ / クリック
        <input
          type="file"
          accept={ACCEPTED_TYPES.join(',')}
          multiple
          className="sr-only"
          onChange={(e) => {
            if (e.target.files?.length) onFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </label>
    </div>
  );
}

const SparkIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
  </svg>
);
