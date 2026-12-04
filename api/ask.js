// 결과가 나온 뒤 이용자의 궁금한 점에 답한다.
// AI 는 이미 나온 진단·안내 문구(guides.js) 안에서만 설명하고, 판단(분류)은 바꾸지 않는다.
// 시스템 프롬프트 순서: 「AI 답변 규칙」 → 페르소나(docs/페르소나.md) → 안내 자료. 페르소나를 못 읽으면 규칙만으로 답한다.
// AI 가 모두 실패하면 같은 안내 문구를 그대로 돌려준다.
import { classify, hasCrisisWord } from './_lib/rules.js';
import { guideFor, CENTER, CRISIS_GUIDE } from './_lib/guides.js';
import { askAi, CLAUDE_MODEL_ANSWER } from './_lib/ai.js';
import { findChunks } from './_lib/chunks.js';
import { personaPrompt } from './_lib/persona.js';
import { resultKey, faqById, matchFaq, faqReply, faqList, intentOf, isQuestionLike, outOfScope, fixedReply, eventPrefix, NOT_FOUND, NOT_FOUND_LINKS, RELATED_LABEL } from './_lib/faq.js';
import { mask } from './extract.js';
import { topicFor, lawMaterial } from './_lib/lawtopics.js';
import { formatWon } from '../public/shared/amount.js';

// 「AI 답변 규칙」 — 페르소나보다 앞에 두고, 페르소나가 바꿀 수 없다
const RULES = `너는 중고거래 피해 안내 챗봇이다. 이용자는 이미 진단 결과와 증거 정리표를 받았고, 그 뒤에 궁금한 점을 묻는다.
[AI 답변 규칙 — 무엇보다 우선한다]
- 아래 [안내 자료]와 [안내 조각] 안의 내용으로만 답한다. 자료에 없는 법 조문·기한·금액·전화번호·성공 가능성은 지어내지 않는다.
- 자료로 답할 수 없으면 모른다고 말하고 ${CENTER.name} ☎${CENTER.tel}(${CENTER.hours})을 안내한다.
- 「자료에 없다」「안내 자료」「안내 조각」「제가 가진 정보」 같은 말은 쓰지 않는다. 이용자는 자료가 있다는 것을 모른다. 대신 「그 부분은 제가 정확히 알려 드리기 어려워요. 365센터에 물어보시면 정확히 알 수 있어요」처럼 자연스럽게 말한다.
- 모르는 부분만 그렇게 말하고, 아는 부분은 먼저 충분히 답한다.
- 사기 여부·승소·환불 가능 여부·처벌 수위 같은 판정이나 처분은 단정하지 않는다. 판단은 수사기관·조정 기관이 한다고 말한다.
- 돈, 계좌 비밀번호, 인증번호, 주민등록번호를 묻거나 요구하지 않는다. 대신 접수하지도 않는다.
- 쉬운 말로 짧게 답한다(5문장 이내). 해야 할 일은 순서가 보이게 쓴다.
- 답 본문에는 문서 이름이나 출처를 쓰지 않는다(근거 이름·주소·확인일은 시스템이 답 끝에 따로 붙인다).
- [법령 원문]이 주어지면 그 원문에 적힌 내용으로만 설명한다. 원문에 없는 기간·금액·절차·결과는 덧붙이지 않는다.
- 반드시 JSON 객체 하나로만 답한다: {"answer":"..."}`;

function material(c, g, facts, trade = {}) {
  const tl = [trade.app && `거래 앱=${trade.app}`, trade.item && `물건=${trade.item}`, Number.isInteger(trade.amount) && `금액=${formatWon(trade.amount)}`, trade.pay && `결제 수단=${trade.pay}`].filter(Boolean).join(', ');
  return [
    `진단: ${g.label} (이유: ${c.ruleText || '규칙표 기준'})`,
    `이용자가 정리한 사실: ${Object.entries(facts).filter(([k]) => k !== 'crisis').map(([k, v]) => `${k}=${v}`).join(', ')}`,
    tl ? `이용자가 쓴 거래 정보: ${tl}` : '',
    `지금 할 일:\n${g.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`,
    `갈 곳: ${g.orgs.map((o) => `${o.name}(${o.how})`).join(' / ')}`,
    `증거 정리표 5번 체크리스트: ${g.checklist.join(' / ')}`,
    g.nonPhysical ? `쿠폰·상품권 안내: ${g.nonPhysical}` : '',
    g.laws?.length ? `관련 법령: ${g.laws.map((l) => `${l.name} 제${l.jo.no}조${l.jo.branch ? `의${l.jo.branch}` : ''} — ${l.why}`).join(' / ')}` : '',
  ].filter(Boolean).join('\n');
}

function parseAnswer(text) {
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    if (typeof j.answer !== 'string' || !j.answer.trim()) return null;
    return { answer: j.answer.trim(), sources: Array.isArray(j.sources) ? j.sources.filter((s) => typeof s === 'string') : [] };
  } catch { return null; }
}

// 자주 묻는 질문과 안내 조각 중 점수가 더 높은 쪽(같으면 자주 묻는 질문)
function pickAnswer(question, key, product = '') {
  const f = matchFaq(question, key);
  const chunks = findChunks(question, { product });
  if (f && (!chunks.length || f.score >= chunks[0].score)) return { type: 'faq', faq: f.faq };
  if (chunks.length) return { type: 'chunks', chunks: chunks.map((x) => x.c) };
  return null;
}

const notFound = (key) => ({ answer: NOT_FOUND, links: NOT_FOUND_LINKS, related: faqList(key).slice(0, 4), relatedLabel: RELATED_LABEL });

// 조각의 근거(이름·주소·확인일). 답 끝에 붙인다
const sourcesOf = (chunks) => chunks.map((c) => ({ name: c.source, urls: c.meta?.urls || [], checked: c.meta?.checked || '' }));

async function replyFrom(pick, question, c, g, facts, key, trade, law) {
  if (pick.type === 'faq') return { ...faqReply(pick.faq, key), relatedLabel: RELATED_LABEL, mode: 'faq' };
  // 안내 조각(+법령 원문): Sonnet 이 가져온 글 안의 내용으로만 답한다. AI 를 못 쓰면 짧은 조각은 본문 그대로 보여 준다
  const chunks = pick.chunks || [];
  const pieces = [...chunks.map((x, i) => `[조각 ${i + 1}]\n${x.body}`), ...(law?.texts || []).map((t, i) => `[법령 원문 ${i + 1}]\n${t}`)].join('\n\n');
  const sources = [...sourcesOf(chunks), ...(law?.sources || [])];
  const ai = await askAi(`${RULES}${personaPrompt()}\n\n[안내 자료]\n${material(c, g, facts, trade)}\n\n[안내 조각]\n${pieces}`, mask(question), { claudeModel: CLAUDE_MODEL_ANSWER });
  const parsed = ai.text ? parseAnswer(ai.text) : null;
  console.log(`[ask] 조각 ${chunks.length}개 · 법령 ${law?.texts.length || 0}건 · ${parsed ? '성공' : 'AI 못 씀'}`);
  const related = faqList(key).slice(0, 4);
  if (parsed) return { answer: parsed.answer, notice: '※ 법적 판단이 아니라 안내예요.', sources, links: [], related, relatedLabel: RELATED_LABEL, mode: 'live' };
  const bullets = (chunks[0]?.body || '').split('\n').filter((l) => l.startsWith('- ')).map((l) => `· ${l.slice(2)}`);
  if (bullets.length && bullets.join('\n').length <= 900) {
    return { answer: bullets.join('\n'), notice: '※ 참고 정보이며 법적 판단이 아니에요.', sources: sourcesOf(chunks.slice(0, 1)), links: [], related, relatedLabel: RELATED_LABEL, mode: 'chunk' };
  }
  return { ...notFound(key), mode: 'demo' };
}

// 흐름: 위기 표현 → (결과 전) 인사·감사·감정 고정 문구 → (결과 뒤) 자주 묻는 질문 → 감사·감정·인사 고정 문구 → AI → 못 답하면 상담 창구 안내
// 근거 문서 이름·출처는 소비자에게 보이지 않는다.
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST 만 받아요' });
  const stage = req.body?.stage === 'pre' ? 'pre' : 'post';
  const faqId = Number(req.body?.faqId) || null;
  const question = String(req.body?.question || '').slice(0, 500);
  if (!question.trim() && !faqId) return res.status(400).json({ error: '내용이 비어 있어요' });

  const facts = req.body?.facts || {};
  const trade = req.body?.trade && typeof req.body.trade === 'object' ? req.body.trade : {};
  const c = classify(facts);
  const g = guideFor(c);
  const key = resultKey(c);
  const crisisWord = hasCrisisWord(question);

  // 위기 표현이 있으면 피해 안내보다 109 안내가 먼저다(페르소나 「하지 않는 일」·화면의 위기 상자와 같은 원칙)
  if (crisisWord) {
    return res.status(200).json({
      answer: `${CRISIS_GUIDE.title}.\n${CRISIS_GUIDE.body}`,
      mode: 'crisis', crisisWord,
    });
  }

  // 결과 버튼으로 고른 질문은 말뜻을 가를 필요 없이 그 질문의 답을 준다
  if (faqId && faqById(faqId)) return res.status(200).json({ ...faqReply(faqById(faqId), key), relatedLabel: RELATED_LABEL, mode: 'faq', crisisWord });

  const intent = intentOf(question);

  // 결과 전(진단 중): 질문이면 답하고 진단으로 돌아오게 한다. 인사·감사·감정은 고정 문구. 그 밖의 글은 사건 설명으로 보고 화면이 이어서 정리한다
  if (stage === 'pre') {
    if (isQuestionLike(question)) {
      if (outOfScope(question)) return res.status(200).json({ ...notFound(key), mode: 'demo', resume: true, crisisWord });
      const pick = pickAnswer(question, key, facts.product);
      if (pick) return res.status(200).json({ ...(await replyFrom(pick, question, c, g, facts, key, trade)), resume: true, crisisWord });
    }
    // 질문 형태인데 답변 자료에서 못 찾은 경우: 사건 설명으로도 안 읽히면 화면이 이 안내를 대신 보여 준다(빈 확인 카드를 띄우지 않는다)
    const unfound = isQuestionLike(question) ? { ...notFound(key), answer: '안내 문서에 없는 내용이에요. 온라인피해 365센터 ☎142-235(월~금 09:00~12:00, 13:00~18:00)로 문의하시거나, 누리집 www.helpos.kr 온라인 상담(24시간 신청)을 이용해 주세요.', mode: 'demo' } : null;
    if (intent.kind === 'event') return res.status(200).json({ kind: 'event', prefix: intent.emotion ? eventPrefix() : null, unfound });
    const fixed = fixedReply(intent);
    if (fixed) return res.status(200).json({ ...fixed, mode: 'fixed', crisisWord });
    return res.status(200).json({ kind: 'event', prefix: null });
  }

  // 결과 뒤: 확인된 공식 자료가 없는 주제(소송 비용·합의·수사 여부)는 정해진 안내로
  if (outOfScope(question)) return res.status(200).json({ ...notFound(key), mode: 'demo', crisisWord });

  // 가압류·미성년 가해자·통화 녹음: 법령 원문(LAW_OC)을 조회해 안내 조각과 함께 근거로 쓴다. 조회가 안 되면 아래 일반 흐름으로 간다
  const topic = topicFor(question);
  if (topic) {
    const law = await lawMaterial(topic);
    if (law) {
      const chunks = (pickAnswer(question, key, facts.product)?.chunks) || [];
      return res.status(200).json({ ...(await replyFrom({ type: 'chunks', chunks }, question, c, g, facts, key, trade, law)), crisisWord });
    }
    if (topic.needsLaw) return res.status(200).json({ ...notFound(key), mode: 'demo', crisisWord });
  }

  // 자주 묻는 질문 18개 또는 안내 조각 중 더 잘 맞는 것으로 답한다
  const pick = pickAnswer(question, key, facts.product);
  if (pick) return res.status(200).json({ ...(await replyFrom(pick, question, c, g, facts, key, trade)), crisisWord });

  // 감사·감정·인사는 고정 문구
  const fixed = fixedReply(intent);
  if (fixed) return res.status(200).json({ ...fixed, related: faqList(key).slice(0, 4), relatedLabel: RELATED_LABEL, mode: 'fixed', crisisWord });

  // 맞는 자료가 없으면 진단 결과 안내 문구만으로 AI 가 답해 보고, 못 답하면 상담 창구로 안내한다
  const ai = await askAi(`${RULES}${personaPrompt()}\n\n[안내 자료]\n${material(c, g, facts)}`, mask(question), { claudeModel: CLAUDE_MODEL_ANSWER });
  const parsed = ai.text ? parseAnswer(ai.text) : null;
  console.log(`[ask] ${parsed ? '성공' : '상담 창구 안내로 대체'}`);
  if (parsed) return res.status(200).json({ answer: parsed.answer, links: [], related: faqList(key).slice(0, 4), relatedLabel: RELATED_LABEL, mode: 'live', crisisWord });
  res.status(200).json({ ...notFound(key), mode: 'demo', crisisWord });
}
