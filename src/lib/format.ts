export function formatYen(n: number): string {
  return '¥' + Math.round(n || 0).toLocaleString('ja-JP');
}

export function formatDateTime(ms: number): string {
  if (!ms) return '—';
  const d = new Date(ms);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function formatDate(ms: number): string {
  return ms ? formatDateTime(ms).slice(0, 10) : '—';
}

/** 一覧カード用: 「イギリス ・ 1839年」 */
export function originLabel(country: string, year: string): string {
  return [country, year].filter(Boolean).join(' ・ ');
}

/** 「PCGS PF62」のように鑑定会社とグレードをまとめる */
export function gradeLabel(company: string, grade: string): string {
  return [company, grade].filter(Boolean).join(' ');
}

/** NGC 鑑定番号を「1234567-123」の形にそろえる。形式が違えば空文字 */
export function normalizeNgcCert(raw: string): string {
  const s = (raw || '').replace(/[\s　]/g, '').replace(/[‐－―ー−]/g, '-');
  let m = s.match(/^(\d{6,8})-(\d{3})$/);
  if (m) return `${m[1]}-${m[2]}`;
  m = s.match(/^(\d{6,8})(\d{3})$/);
  return m ? `${m[1]}-${m[2]}` : '';
}

/** NGC の鑑定番号照会ページの URL */
export function ngcLookupUrl(cert: string, lookup = 'NGCAncients'): string {
  const c = normalizeNgcCert(cert);
  if (!c) return '';
  const g = encodeURIComponent((lookup || 'NGCAncients').trim());
  return `https://www.ngccoin.com/certlookup/${c}/${g}/`;
}
