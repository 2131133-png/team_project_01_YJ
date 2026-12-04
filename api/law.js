// 관련 법령 조문 실시간 조회 — 국가법령정보 공동활용 Open API(open.law.go.kr)
// 환경변수 LAW_OC(Open API 신청 때 쓴 이메일 아이디)가 있어야 실시간으로 가져온다.
// 키가 없거나 조회에 실패하면 국가법령정보센터 원문 주소만 돌려준다(화면이 이 주소로 안내).
// 보안: guides.js 에 실린 법령·조문만 조회한다(아무 주소나 대신 불러 주지 않는다).
import { GUIDES } from './_lib/guides.js';
import { TOPICS } from './_lib/lawtopics.js';
import { cache, lawUrl, fetchArticle } from './_lib/lawfetch.js';

const ALLOWED = new Map();
for (const g of Object.values(GUIDES)) {
  for (const l of g.laws || []) ALLOWED.set(`${l.name}|${l.jo.no}|${l.jo.branch || ''}`, l);
}
for (const t of TOPICS) for (const l of t.laws) ALLOWED.set(`${l.name}|${l.jo.no}|${l.jo.branch || ''}`, l); // 질문 답변에서 원문을 읽는 조문도 허용 목록에 둔다

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST 만 받아요' });
  const name = String(req.body?.name || '');
  const no = Number(req.body?.jo?.no);
  const branch = req.body?.jo?.branch ? Number(req.body.jo.branch) : '';
  const law = ALLOWED.get(`${name}|${no}|${branch}`);
  if (!law) return res.status(400).json({ error: '조회할 수 없는 법령이에요' });

  const url = lawUrl(law.name, law.jo);
  const oc = process.env.LAW_OC;
  if (!oc) return res.status(200).json({ mode: 'link', url, reason: '실시간 조회가 아직 연결되지 않았어요' });

  const key = `${law.name}|${law.jo.no}|${law.jo.branch || ''}`;
  try {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 6 * 3600_000) return res.status(200).json({ mode: 'live', url, ...hit.data });
    const data = await fetchArticle(oc, law);
    cache.set(key, { at: Date.now(), data });
    console.log(`[law] 성공 ${key}`);
    return res.status(200).json({ mode: 'live', url, ...data });
  } catch (e) {
    console.log(`[law] 실패 ${key} — ${e.message}`);
    return res.status(200).json({ mode: 'link', url, reason: '지금은 국가법령정보센터에서 바로 가져오지 못했어요' });
  }
}
