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
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) {
        const c = parse(f, readFileSync(join(dir, f), 'utf8'));
        if (c) list.push(c);
      }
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
export function findChunks(text, { n = 3, minScore = 4 } = {}) {
  return loadChunks()
    .map((c) => ({ c, score: scoreChunk(c, text) }))
    .filter((x) => x.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}
