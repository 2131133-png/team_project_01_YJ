// 국가법령정보 공동활용 API(open.law.go.kr) 조문 조회 — api/law.js 와 질문 답변(api/ask.js)이 같이 쓴다. 환경변수 LAW_OC 가 있어야 실제로 가져온다.
const TIMEOUT_MS = 8000;
const BASE = 'https://www.law.go.kr/DRF';
export const cache = new Map(); // 같은 조문을 반복 조회하지 않게(서버가 살아 있는 동안)

export const joLabel = (jo) => `제${jo.no}조${jo.branch ? `의${jo.branch}` : ''}`;
export const lawUrl = (name, jo) => encodeURI(`https://www.law.go.kr/법령/${name}/${joLabel(jo)}`);

async function getJson(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!r.ok) throw new Error(`국가법령정보 응답 ${r.status}`);
  const text = await r.text();
  try { return JSON.parse(text); } catch { throw new Error('국가법령정보 응답 형식 오류(등록되지 않은 서버일 수 있어요)'); }
}

const asArray = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);

// 조문·항·호·목 안의 글을 순서대로 모은다
function collect(node, out = []) {
  if (node == null) return out;
  if (typeof node === 'string') { const t = node.trim(); if (t) out.push(t); return out; }
  if (Array.isArray(node)) { node.forEach((n) => collect(n, out)); return out; }
  for (const k of ['조문내용', '항내용', '호내용', '목내용']) if (typeof node[k] === 'string') collect(node[k], out);
  for (const k of ['항', '호', '목']) if (node[k] != null) collect(node[k], out);
  return out;
}

export async function fetchArticle(oc, law) {
  const q = encodeURIComponent(law.name);
  const found = await getJson(`${BASE}/lawSearch.do?OC=${encodeURIComponent(oc)}&target=law&type=JSON&query=${q}`);
  const list = asArray(found?.LawSearch?.law);
  const hit = list.find((x) => x['법령명한글'] === law.name && (!x['현행연혁코드'] || x['현행연혁코드'] === '현행')) || list.find((x) => x['법령명한글'] === law.name);
  if (!hit) throw new Error('법령을 찾지 못했어요');
  const mst = hit['법령일련번호'];
  const full = await getJson(`${BASE}/lawService.do?OC=${encodeURIComponent(oc)}&target=law&MST=${encodeURIComponent(mst)}&type=JSON`);
  const root = full?.['법령'];
  const units = asArray(root?.['조문']?.['조문단위']);
  const unit = units.find((u) => u['조문여부'] === '조문'
    && String(u['조문번호']) === String(law.jo.no)
    && String(u['조문가지번호'] || '') === String(law.jo.branch || ''));
  if (!unit) throw new Error('해당 조문을 찾지 못했어요');
  const info = root?.['기본정보'] || {};
  return {
    law: { name: law.name, dept: info['소관부처']?.['content'] || info['소관부처'] || hit['소관부처명'] || '', effective: info['시행일자'] || hit['시행일자'] || '' },
    article: { label: joLabel(law.jo), title: unit['조문제목'] || '', text: collect(unit).join('\n') },
  };
}

