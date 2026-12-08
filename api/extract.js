// 자유 입력 → 〈표 5〉 사실 항목. AI 는 값 고르기만 한다(판단은 rules.js).
// AI 가 모두 실패하면 단어 맞추기로 만든 「시연 값」을 돌려주고, 이유를 함께 보낸다.
import { FIELDS, cleanFacts, hasCrisisWord, emptyFacts } from './_lib/rules.js';
import { askAi } from './_lib/ai.js';
import { mask } from './_lib/mask.js';
import { cleanTrade, demoTrade, demoCategory, emptyTrade } from './_lib/trade.js';

export { mask };

const SYSTEM = `너는 중고거래 피해 상담의 첫 단계에서 이용자 문장을 사실 항목으로 정리하는 도우미다.
판단·조언·위로 문장은 쓰지 않는다. 아래 항목마다 주어진 값 중 하나만 골라 JSON 객체 하나로만 답한다.
문장에 분명히 나오지 않으면 추측하지 말고 "모름"(crisis 는 "없음")을 고른다.
${Object.entries(FIELDS).map(([k, f]) => `- ${k} (${f.label}): ${f.values.map((v) => `"${v}"`).join(' | ')}`).join('\n')}
crisis 는 자해·자살을 암시하는 표현이 조금이라도 있으면 "있음"이다.
situation: 거래 상대에게 돈을 보냈는데 문제가 생겼으면 "중고거래 피해", 계좌번호·금액을 잘못 입력했으면 "착오송금", 인증번호·비밀번호를 알려 줬거나 링크·앱 설치가 있으면 "보이스피싱 등 다른 피해". 아직 돈을 보내지 않았고 거래가 불안하다는 글이면 "거래 전 불안", 문제가 이미 풀렸다고 하면 "해결됨", 이용자가 판매자 쪽이면 "판매자 입장". 어느 쪽인지 불분명하면 "모름".
contact: 판매자가 답이 늦거나 아직 답을 안 한 정도면 "답이 아직 없음", 차단하거나 연락이 끊겼으면 "차단·연락 끊김".
receipt: 물건을 문제없이 받았으면 "정상 수령", 문제는 없는데 마음이 바뀌어 돌려주고 싶다면 "단순 변심".
product: 산 물건의 종류. 전자기기(휴대폰·이어폰·노트북 등) / 의류·잡화 / 대형가전·가구 / 쿠폰·상품권·티켓 / 식품 / 기타 / 모름 중 하나.
payment: 당근페이·번개페이 같은 거래 앱의 안전결제는 "플랫폼 안전결제".
payment 는 문장에 "계좌이체·입금·이체·송금·카드·안전결제·직거래 현장" 같은 말이 있을 때만 고르고, 없으면 "모름"을 고른다(판매자·물건만 있다고 "계좌이체"로 채우지 않는다).
아래 거래 정보도 같은 JSON 에 넣는다. 문장에 분명히 적힌 말만 문장에 쓴 글자 그대로 옮기고, 없거나 불확실하면 빈 문자열("")로 둔다. 절대 추측하거나 지어내지 않는다.
- app: 거래 앱 이름. 당근마켓 / 번개장터 / 중고나라 중 하나, 그 밖의 앱은 문장에 쓴 이름 그대로.
- item: 물건 이름(브랜드·모델을 문장에 쓴 그대로. 예: "에어팟4").
- amount: 보낸 금액을 숫자(원 단위 정수)로. 문장에 금액이 없으면 null.
- pay: 결제 수단을 문장에 쓴 이름 그대로(당근페이, 계좌이체, 카드 등).
- when: 거래·피해 시점(날짜나 시간이 문장에 있을 때만, 쓴 그대로).
- who: 상대방 닉네임·프로필 ID(문장에 있을 때만). 계좌번호·전화번호는 쓰지 않는다.
예: {"crisis":"없음","situation":"중고거래 피해","payment":"계좌이체","receipt":"못 받음","contact":"차단·연락 끊김","fakePost":"모름","product":"전자기기","app":"당근마켓","item":"에어팟4","amount":150000,"pay":"계좌이체","when":"","who":""}`;

function parseJson(text) {
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

// AI 가 없을 때 쓰는 단어 맞추기(시연 값)
function demoExtract(t) {
  const f = emptyFacts();
  const has = (...w) => w.some((x) => t.includes(x));
  if (has('판매자인데', '판매자예요', '제가 팔', '제가 물건을 팔')) f.situation = '판매자 입장';
  else if (has('해결됐', '해결되었', '환불받았', '환불 받았')) f.situation = '해결됨';
  else if (has('선입금', '돈은 안 보냈', '아직 안 보냈', '보내기 전')) f.situation = '거래 전 불안';
  else if (has('잘못 보내', '잘못 입력', '잘못 송금', '잘못 이체')) f.situation = '착오송금';
  else if (has('인증번호', '비밀번호', '앱 설치', '링크')) f.situation = '보이스피싱 등 다른 피해';
  else if (has('중고', '판매자', '입금', '송금', '보냈', '거래', '사기', '샀', '구매')) f.situation = '중고거래 피해';
  if (has('계좌', '입금', '이체', '송금')) f.payment = '계좌이체';
  if (has('안전결제', '당근페이', '번개페이')) f.payment = '플랫폼 안전결제';
  if (has('직거래', '만나서')) f.payment = '직거래 현장 결제';
  if (has('안 옴', '안옴', '못 받', '못받', '안 와', '안와', '안 보내')) f.receipt = '못 받음';
  if (has('마음이 바뀌', '단순 변심', '변심')) f.receipt = '단순 변심';
  if (has('잘 받았', '문제없이 받', '정상적으로 받')) f.receipt = '정상 수령';
  if (has('배송 중', '배송중', '택배 보냈', '운송장')) f.receipt = '배송 중이라고 함';
  if (has('설명과 다', '하자', '고장', '상태가')) f.receipt = '설명과 상태가 다름';
  if (has('다른 물건', '벽돌')) f.receipt = '전혀 다른 물건이 옴';
  if (has('파손', '깨져', '부서')) f.receipt = '배송 중 파손';
  if (has('이미 사용', '사용된', '번호가 없')) f.receipt = '쿠폰·번호가 이미 사용됨·없음';
  if (has('답이 없', '답 없', '답이 안', '답장이 없', '답장 없')) f.contact = '답이 아직 없음';
  if (has('차단', '연락 안', '연락이 안', '잠수', '읽씹', '연락 두절', '연락이 끊')) f.contact = '차단·연락 끊김';
  if (has('글도 지워', '글이 지워', '글 삭제', '계정', '탈퇴', '글도 없', '글 없어', '글이 없어', '글 사라', '글이 사라', '게시물이 없')) f.contact = '판매 글·계정 사라짐';
  if (has('연락은 돼', '연락됨', '답장은')) f.contact = '연락됨';
  if (has('남의 사진', '도용')) f.fakePost = '남의 사진이었음';
  if (has('피해 글', '다른 피해자')) f.fakePost = '다른 피해 글을 봄';
  f.product = demoCategory(t);
  return f;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST 만 받아요' });
  const text = String(req.body?.text || '').slice(0, 1000);
  if (!text.trim()) return res.status(400).json({ error: '내용이 비어 있어요' });

  const crisisWord = hasCrisisWord(text);
  // 위기 표현이 든 글은 AI 로 보내지 않는다(화면도 이 경우 이 주소를 부르지 않는다. 직접 부른 경우를 위한 방어)
  if (crisisWord) return res.status(200).json({ facts: { ...emptyFacts(), crisis: '있음' }, trade: emptyTrade(), mode: 'demo', crisisWord: true });
  const ai = await askAi(SYSTEM, mask(text));
  const parsed = ai.text ? parseJson(ai.text) : null;
  if (ai.text && !parsed) ai.tried[ai.tried.length - 1] = { name: ai.provider, ok: false, reason: '형식 오류(JSON 아님)' };

  const live = Boolean(parsed);
  const facts = live ? cleanFacts(parsed) : demoExtract(text);
  // 거래 정보는 글과 대조해서 글에 없는 값은 버린다(AI 가 지어내도 화면에 닿지 않는다)
  const trade = cleanTrade(live ? parsed : demoTrade(text), text);
  if (crisisWord) facts.crisis = '있음'; // 단어 목록과 AI 중 하나라도 걸리면 있음

  // 어느 AI가 답했는지 서버 기록에 남긴다(문장 내용은 남기지 않음)
  const fails = ai.tried.filter((t) => !t.ok).map((t) => `${t.name}: ${t.reason}`).join(', ');
  console.log(`[extract] ${live ? `${ai.provider} 성공 (${ai.model})` : '시연 값'}${fails ? ` — 실패: ${fails}` : ''}`);

  res.status(200).json({
    facts,
    trade,
    mode: live ? 'live' : 'demo',
    // AI 이름·모델명은 응답에 싣지 않는다(성공·실패 여부와 이유만)
    // 점검 정보(어느 순서가 왜 실패했는지)는 서버 환경변수 GILJABI_DEBUG=1 일 때만 보낸다. 기본은 보내지 않는다(README 참고)
    debug: process.env.GILJABI_DEBUG === '1' ? { tried: ai.tried.map((t, i) => ({ name: `AI ${i + 1}`, ok: t.ok, reason: t.reason })) } : undefined,
    crisisWord,
  });
}
