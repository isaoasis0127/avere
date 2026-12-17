import Anthropic from '@anthropic-ai/sdk';
import { verifyAdmin } from '@/lib/server/verifyAdmin';
import { getImage, isCoinKey } from '@/lib/server/r2';
import { CATEGORIES, MAX_IMAGES, type LabelRead } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const TIME_LIMIT_MS = 54_000;
const MATERIALS = ['金', '銀', '銅', '白金', 'その他'];

const SYSTEM = `あなたはアンティークコインの鑑定ケース（NGC・PCGS など）のラベルを読み取る係です。
写真に写っているラベルの文字を正確に読み取り、カタログ登録用の項目に整理します。

# ルール
- ラベルや画像から読み取れることだけを書く。読めない・確信がない項目は空文字にし、needs_review に理由を書く。
- name は日本語で「人物・発行者名 ＋ 額面 ＋ 素材」の形にする（例：「フィリップ1世 アントニニアヌス銀貨」「アテナイ テトラドラクマ銀貨」「ヴィクトリア 5ポンド金貨」）。
- country は日本語の国・地域名（例：古代ローマ、アテナイ、イギリス）。
- year はラベルの年代を日本語で（例：「244–249年」「前450年頃」「1839年」）。
- denomination は日本語の額面（例：アントニニアヌス、テトラドラクマ、5ポンド）。
- material は次のいずれか、または空文字：${MATERIALS.join('、')}（AR=銀、AV=金、AE・Cu=銅）。
- gradingCompany は NGC / PCGS など。grade はラベルの表記どおり（例：「Ch XF Strike: 4/5 Surface: 3/5」「MS 63」）。
- category は次のいずれか、または空文字：${CATEGORIES.join('、')}。
- ngcCert は NGC の鑑定番号（例：4629243-125）。読めなければ空文字。
- label_text にはラベルの文字をそのまま書き写す。

# 出力
次の形の JSON オブジェクトだけを出力する。前置きやコードブロック記号は付けない。
{"name":"","country":"","year":"","denomination":"","material":"","gradingCompany":"","grade":"","category":"","ngcCert":"","label_text":"","needs_review":[]}`;

function clip(s: unknown, n = 200): string {
  return typeof s === 'string' ? s.trim().slice(0, n) : '';
}

function parseJson(text: string): Record<string, unknown> | null {
  const a = text.indexOf('{');
  const b = text.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    const v = JSON.parse(text.slice(a, b + 1));
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

async function loadImage(key: string): Promise<Anthropic.ImageBlockParam | null> {
  const img = await getImage(key);
  if (!img || img.bytes.byteLength > MAX_IMAGE_BYTES) return null;
  const type = img.contentType.split(';')[0].trim();
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(type)) return null;
  return {
    type: 'image',
    source: { type: 'base64', media_type: type as 'image/jpeg', data: Buffer.from(img.bytes).toString('base64') },
  };
}

/** 登録済みの画像から鑑定ケースのラベルを読み取り、登録項目の候補を返す（管理者のみ） */
export async function POST(req: Request) {
  if (!(await verifyAdmin(req))) {
    return Response.json({ type: 'error', message: '管理者としてログインしてください。' }, { status: 401 });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json({ type: 'error', message: 'AI サービスの API キーが設定されていません。' }, { status: 500 });
  }
  let body: { imagePaths?: string[] };
  try {
    body = await req.json();
  } catch {
    return Response.json({ type: 'error', message: 'リクエストが不正です。' }, { status: 400 });
  }
  const keys = (body.imagePaths ?? []).filter(isCoinKey).slice(0, MAX_IMAGES);
  if (keys.length === 0) {
    return Response.json({ type: 'error', message: '先に画像を登録してください。' }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(encoder.encode(JSON.stringify(o) + '\n'));
      send({ type: 'progress' });
      const keepAlive = setInterval(() => send({ type: 'progress' }), 5000);
      try {
        const images = (await Promise.all(keys.map((k) => loadImage(k).catch(() => null)))).filter(
          (x): x is Anthropic.ImageBlockParam => x !== null,
        );
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), TIME_LIMIT_MS);
        const msg = await new Anthropic().messages
          .create(
            {
              model: MODEL,
              max_tokens: 4000,
              output_config: { effort: 'low' },
              system: SYSTEM,
              messages: [
                {
                  role: 'user',
                  content: [
                    ...images.flatMap((img, i) => [{ type: 'text' as const, text: `画像${i + 1}` }, img]),
                    { type: 'text', text: 'ラベルを読み取り、指定の JSON で返してください。' },
                  ],
                },
              ],
            },
            { signal: abort.signal },
          )
          .finally(() => clearTimeout(timer));
        const text = msg.content
          .filter((b): b is Anthropic.TextBlock => b.type === 'text')
          .map((b) => b.text)
          .join('\n');
        const x = parseJson(text);
        if (!x) throw new Error('AI の出力を読み取れませんでした。');
        const material = clip(x.material, 20);
        const category = clip(x.category, 40);
        const data: LabelRead = {
          name: clip(x.name),
          country: clip(x.country, 100),
          year: clip(x.year, 100),
          denomination: clip(x.denomination, 100),
          material: MATERIALS.includes(material) ? material : '',
          gradingCompany: clip(x.gradingCompany, 100),
          grade: clip(x.grade, 100),
          category: (CATEGORIES as readonly string[]).includes(category) ? category : '',
          ngcCert: clip(x.ngcCert, 30),
          labelText: clip(x.label_text, 1000),
          needsReview: Array.isArray(x.needs_review) ? x.needs_review.map((s) => clip(s, 300)).filter(Boolean) : [],
        };
        send({ type: 'result', data });
      } catch (e) {
        console.error('label read failed', e);
        const detail = e instanceof Error ? e.message : String(e);
        send({
          type: 'error',
          message: /abort/i.test(detail)
            ? '読み取りに時間がかかりすぎたため中断しました。もう一度お試しください。'
            : `ラベルを読み取れませんでした。（詳細: ${detail.slice(0, 160)}）`,
        });
      } finally {
        clearInterval(keepAlive);
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
