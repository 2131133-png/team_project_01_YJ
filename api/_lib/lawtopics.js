// 질문에 맞는 법령 조문을 국가법령정보 공동활용 API(LAW_OC)로 조회해 답의 근거로 쓴다.
// 법령 원문에 없는 내용은 AI 가 덧붙이지 못한다(ask.js 의 규칙). LAW_OC 가 없거나 조회가 실패하면 null — 그때는 「안내 문서에 없음」 안내로 간다.
// needsLaw: 이 주제는 법령 원문이 있어야만 답한다(원문을 못 가져오면 엉뚱한 조각으로 답하지 않고 「안내 문서에 없음」 안내로 간다)
// 어떤 조문을 볼지는 아래 목록에 적은 것만(아무 법령이나 대신 불러 주지 않는다).
import { cache, fetchArticle, lawUrl } from './lawfetch.js';

export const TOPICS = [
  // 공소시효: 원문(LAW_OC)을 읽을 수 있을 때만 원문 안의 기간으로 답한다. 못 읽으면 숫자 없는 안내 조각(대한법률구조공단 ☎132)으로 간다
  { key: 'prescription', test: /공소\s?시효|시효.{0,6}(몇|얼마|기간|언제)|언제까지.{0,6}(고소|신고)/,
    laws: [{ name: '형사소송법', jo: { no: 249 } }, { name: '형사소송법', jo: { no: 252 } }, { name: '형법', jo: { no: 347 } }] },
  { key: 'seizure', needsLaw: true, test: /가압류|돈.{0,6}묶|계좌.{0,6}(묶|동결)|재산.{0,6}(묶|동결)/,
    laws: [{ name: '민사집행법', jo: { no: 276 } }, { name: '민사집행법', jo: { no: 277 } }] },
  { key: 'minor', needsLaw: true, test: /미성년|청소년|촉법|중학생|고등학생|만\s?1[0-9]세/,
    laws: [{ name: '형법', jo: { no: 9 } }, { name: '소년법', jo: { no: 4 } }] },
  { key: 'recording', test: /녹음|녹취/,
    laws: [{ name: '통신비밀보호법', jo: { no: 3 } }, { name: '통신비밀보호법', jo: { no: 4 } }, { name: '통신비밀보호법', jo: { no: 14 } }] },
];

export const topicFor = (q) => TOPICS.find((t) => t.test.test(String(q))) || null;

const TTL = 6 * 3600_000;
const today = () => new Date().toISOString().slice(0, 10);

// → { texts: ['민사집행법 제276조(제목)\n본문…'], sources: [{ name, urls, checked }] } 또는 null
export async function lawMaterial(topic) {
  const oc = process.env.LAW_OC;
  if (!topic || !oc) return null;
  const texts = [], sources = [];
  for (const law of topic.laws) {
    const key = `${law.name}|${law.jo.no}|${law.jo.branch || ''}`;
    try {
      let hit = cache.get(key);
      if (!hit || Date.now() - hit.at >= TTL) { hit = { at: Date.now(), data: await fetchArticle(oc, law) }; cache.set(key, hit); }
      const { article } = hit.data;
      if (!article?.text) continue;
      texts.push(`${law.name} ${article.label}${article.title ? `(${article.title})` : ''}\n${article.text}`);
      sources.push({ name: `${law.name} ${article.label}`, urls: [lawUrl(law.name, law.jo)], checked: today() });
    } catch (e) { console.log(`[lawtopic] 실패 ${key} — ${e.message}`); }
  }
  return texts.length ? { texts, sources } : null;
}
