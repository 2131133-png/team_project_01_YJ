// docs/답변참고문서/청킹/*.md 조각을 읽어 질문과 맞는 조각을 찾는다.
// 조각 형식: 1행 「출처: …」, 2행 「키워드: a, b, c」, 빈 줄, 본문. 「키워드: 문서정보」 조각(출처 주소·확인일 기록)은 답에 쓰지 않는다.
// 서버가 처음 부를 때 한 번 읽어 메모리에 둔다. 폴더는 vercel.json 의 includeFiles(docs/**)로 배포에 들어간다.
// 출처 이름·주소는 소비자 화면에 보이지 않는다(본문만 AI 에 안내 조각으로 준다).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIRS = [
  fileURLToPath(new URL('../../docs/답변참고문서/청킹', import.meta.url)),
  join(process.cwd(), 'docs', '답변참고문서', '청킹'),
];

let cache = null;

// 「문서정보」 조각에서 출처 주소와 확인일(또는 수집일)을 읽는다. 답 끝에 근거로 붙인다
const prefixOf = (name) => name.replace(/\.md$/, '').replace(/_\d+_.*$/, '');
function parseInfo(text) {
  const urls = [...text.matchAll(/https?:\/\/[^\s)」]+/g)].map((m) => m[0]);
  const date = (text.match(/(?:확인일|수집일)\s*:\s*(\d{4}-\d{2}-\d{2})/) || [])[1] || '';
  return { urls: [...new Set(urls)], checked: date };
}

function parse(name, text) {
  const lines = text.split('\n');
  const source = (lines[0] || '').replace(/^출처:\s*/, '').trim();
  const kwLine = (lines[1] || '').replace(/^키워드:\s*/, '').trim();
  if (!lines[1]?.startsWith('키워드:') || kwLine === '문서정보') return null;
  const keywords = kwLine.split(',').map((k) => k.trim()).filter(Boolean);
  const body = lines.slice(2).join('\n').trim();
  return keywords.length && body ? { name: name.replace(/\.md$/, ''), source, keywords, body } : null;
}

export function loadChunks() {
  if (cache) return cache;
  for (const dir of DIRS) {
    try {
      const list = [];
      const info = new Map();
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) {
        const text = readFileSync(join(dir, f), 'utf8');
        const c = parse(f, text);
        if (c) list.push(c);
        else if (/^키워드:\s*문서정보/m.test(text.split('\n')[1] || '')) info.set(prefixOf(f), parseInfo(text));
      }
      for (const c of list) c.meta = info.get(prefixOf(c.name)) || { urls: [], checked: '' };
      if (list.length) { cache = list; return cache; }
    } catch { /* 다음 후보 */ }
  }
  cache = []; // 못 읽으면 조각 없이 동작(자주 묻는 질문·상담 창구 안내만)
  return cache;
}

// 점수 = 질문에 들어 있는 키워드의 글자 수 합(faq.js 의 matchFaq 와 같은 방식). 맞는 키워드가 없으면 점수 0
export function scoreChunk(c, text) {
  const t = String(text).replace(/\s+/g, ' ');
  return c.keywords.filter((k) => t.includes(k)).reduce((n, k) => n + k.length, 0);
}

// 점수 순으로 맞는 조각 최대 n개. minScore 미만은 버린다(약하게 맞은 조각으로 엉뚱한 답을 내지 않기 위해)
// 물건 종류를 알면 그 품목의 공정거래위원회 「개인 간 거래 분쟁해결기준」 조각을 먼저 찾는다(환불·하자 질문일 때)
const PRODUCT_CHUNK = { '전자기기': ['1.전자제품'], '대형가전·가구': ['2.대형가전'], '의류·잡화': ['3.의복류', '4.잡화'], '식품': ['7.식품'] };
const DEFECT_Q = /환불|하자|교환|반품|수리|변심|고장|불량|파손|설명과 다/;
export function findChunks(text, { n = 3, minScore = 4, product = '' } = {}) {
  const prefer = (PRODUCT_CHUNK[product] || []).filter(() => DEFECT_Q.test(text));
  return loadChunks()
    .map((c) => {
      const base = scoreChunk(c, text);
      const hit = prefer.some((p) => c.name.includes('개인간거래품목별분쟁해결기준') && c.name.includes(p));
      return { c, score: hit ? Math.max(base + 3, minScore + 2) : base }; // 덤으로 얹는 점수는 작게(플랫폼 이름 등 직접 맞은 조각을 이기지 않게)
    })
    .filter((x) => x.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}

// 결과 화면의 「근거: 문서 이름 (출처 주소)」 한 줄. 이름은 조각 첫 줄의 「출처:」 값, 주소는 같은 문서의 「문서정보」 조각에서 가져온다.
// parts: 조각 파일 이름의 앞부분(여러 개면 각각 하나씩 찾는다). 못 찾으면 그 항목은 빼서 없는 문서를 근거로 대지 않는다
export function basisOf(parts = []) {
  const list = loadChunks();
  const out = [];
  for (const p of parts) {
    const c = list.find((x) => x.name.startsWith(p));
    if (!c || !c.source) continue;
    if (out.some((o) => o.name === c.source)) continue;
    out.push({ name: c.source, urls: c.meta?.urls || [], checked: c.meta?.checked || '' });
  }
  return out;
}
