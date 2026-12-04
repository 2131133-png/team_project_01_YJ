// 〈표 5〉 사실 항목과 고를 수 있는 값 · 〈표 7〉 분류 규칙표 (기획서 그대로)
// AI 는 이 값 목록 안에서만 고른다. 분류는 AI 없이 이 파일의 코드가 한다.

const PRODUCT_VALUES = ['전자기기', '의류·잡화', '대형가전·가구', '쿠폰·상품권·티켓', '식품', '기타', '모름'];

export const FIELDS = {
  crisis:    { label: '위기 표현', values: ['있음', '없음'] },
  situation: { label: '상황 구분', values: ['중고거래 피해', '착오송금', '보이스피싱 등 다른 피해', '거래 전 불안', '해결됨', '판매자 입장', '모름'] },
  payment:   { label: '송금 방법', values: ['계좌이체', '플랫폼 안전결제', '직거래 현장 결제', '모름'] },
  receipt:   { label: '수령 상태', values: ['못 받음', '배송 중이라고 함', '설명과 상태가 다름', '전혀 다른 물건이 옴', '배송 중 파손', '쿠폰·번호가 이미 사용됨·없음', '정상 수령', '단순 변심', '모름'] },
  contact:   { label: '연락 상태', values: ['연락됨', '답이 아직 없음', '차단·연락 끊김', '판매 글·계정 사라짐', '모름'] },
  fakePost:  { label: '가짜 판매 글 정황', values: ['남의 사진이었음', '다른 피해 글을 봄', '없음', '모름'] },
  product:   { label: '상품 종류', values: PRODUCT_VALUES },
};

// 기존 「실물/비실물」 분류는 상품 종류에서 이어진다: 쿠폰·상품권·티켓만 비실물, 나머지는 실물
export const isNonPhysical = (product) => product === '쿠폰·상품권·티켓';
export const isPhysical = (product) => product !== '모름' && !isNonPhysical(product);

// 위기 단어 목록은 화면과 같이 쓰도록 public/shared/crisis-words.js 한 곳에 둔다
import { CRISIS_WORDS, hasCrisisWord } from '../../public/shared/crisis-words.js';
export { CRISIS_WORDS, hasCrisisWord };

export function emptyFacts() {
  return Object.fromEntries(Object.entries(FIELDS).map(([k, f]) => [k, k === 'crisis' ? '없음' : '모름']));
}

// 목록에 없는 값은 버리고 '모름'(위기는 '없음')으로 둔다
export function cleanFacts(raw = {}) {
  const out = emptyFacts();
  for (const [k, f] of Object.entries(FIELDS)) {
    const v = typeof raw[k] === 'string' ? raw[k].trim() : '';
    if (f.values.includes(v)) out[k] = v;
  }
  return out;
}

const RULES = [
  { no: 1, uses: ['receipt'], when: (f) => f.receipt === '전혀 다른 물건이 옴', result: 'fraud', text: '전혀 다른 물건이 옴' },
  { no: 2, uses: ['fakePost'], when: (f) => f.fakePost === '남의 사진이었음', result: 'fraud', text: '판매 글 사진이 남의 사진이었음' },
  { no: 3, uses: ['fakePost'], when: (f) => f.fakePost === '다른 피해 글을 봄', result: 'fraud', text: '같은 판매자의 다른 피해 글을 봄' },
  { no: 4, uses: ['receipt', 'contact'], when: (f) => f.receipt === '못 받음' && f.contact === '차단·연락 끊김', result: 'fraud', text: '물건을 못 받았고 판매자가 차단하거나 연락을 끊음(처음부터 물건을 줄 의사나 능력이 없는데도 대금을 받은 뒤 연락을 끊고 잠적한 경우는 사기죄가 될 수 있어요)' },
  { no: 5, uses: ['receipt', 'contact'], when: (f) => f.receipt === '못 받음' && f.contact === '판매 글·계정 사라짐', result: 'fraud', text: '물건을 못 받았고 판매 글·계정이 사라짐(처음부터 물건을 줄 의사나 능력이 없는데도 대금을 받은 뒤 연락을 끊고 잠적한 경우는 사기죄가 될 수 있어요)' },
  { no: 6, uses: ['receipt'], when: (f) => f.receipt === '쿠폰·번호가 이미 사용됨·없음', result: 'fraud', text: '받은 쿠폰·번호가 이미 사용됐거나 없음' },
  { no: 7, uses: ['receipt', 'contact'], when: (f) => f.receipt === '설명과 상태가 다름' && f.contact === '연락됨', result: 'dispute', text: '물건이 설명과 다르고 판매자와 연락됨' },
  { no: 8, uses: ['receipt', 'contact'], when: (f) => f.receipt === '배송 중 파손' && f.contact === '연락됨', result: 'dispute', text: '배송 중 파손됐고 판매자와 연락됨' },
  // 사기로 단정하지 않는 경우(공정위 「개인 간 거래 분쟁해결기준」 제12조 6항·제4조 8호 등)
  { no: 9, uses: ['receipt', 'contact'], when: (f) => (f.receipt === '못 받음' || f.receipt === '배송 중이라고 함') && f.contact === '연락됨', result: 'dispute', text: '물건을 아직 못 받았지만 판매자와 연락은 되는 상태(배송 지연 쪽)' },
  { no: 10, uses: ['receipt', 'contact'], when: (f) => (f.receipt === '못 받음' || f.receipt === '배송 중이라고 함') && f.contact === '답이 아직 없음', result: 'wait', text: '물건을 아직 못 받았지만 판매자와 연락이 끊긴 것은 아님(답이 아직 없음)' },
  { no: 11, uses: ['receipt'], when: (f) => f.receipt === '단순 변심', result: 'noharm', variant: 'regret', text: '물건에 문제는 없고 마음이 바뀌어 돌려주고 싶음(단순 변심)' },
  { no: 12, uses: ['receipt'], when: (f) => f.receipt === '정상 수령', result: 'noharm', variant: 'ok', text: '물건을 문제없이 받음' },
];

// uses: 그 규칙이 판단에 쓴 칸(화면의 「왜 이렇게 안내했나요?」에 사용자가 고른 값과 함께 보여 준다)
// 순서: 위기(별도 상자) → 범위 밖 → 거래 전·판매자·해결됨 → 규칙 1~12 → 판단 어려움
export function classify(facts) {
  const f = cleanFacts(facts);
  const crisis = f.crisis === '있음';
  if (f.situation === '착오송금') return { crisis, result: 'out', variant: 'mistransfer', rule: null, uses: ['situation'], ruleText: '계좌번호나 금액을 잘못 입력해 송금함(서비스 범위 밖)' };
  if (f.situation === '보이스피싱 등 다른 피해') return { crisis, result: 'out', variant: 'phishing', rule: null, uses: ['situation'], ruleText: '보이스피싱 등 다른 피해(서비스 범위 밖)' };
  if (f.situation === '거래 전 불안') return { crisis, result: 'before', rule: null, uses: ['situation'], ruleText: '아직 돈을 보내기 전이고 거래가 불안함' };
  if (f.situation === '판매자 입장') return { crisis, result: 'seller', rule: null, uses: ['situation'], ruleText: '판매자 입장에서 문제가 생김' };
  if (f.situation === '해결됨') return { crisis, result: 'noharm', variant: 'solved', rule: null, uses: ['situation'], ruleText: '문제가 해결돼 확인만 하고 싶음' };
  if (f.situation === '중고거래 피해') {
    const hit = RULES.find((r) => r.when(f));
    if (hit) return { crisis, result: hit.result, ...(hit.variant ? { variant: hit.variant } : {}), rule: hit.no, uses: hit.uses, ruleText: hit.text };
  }
  return { crisis, result: 'unclear', rule: null, uses: [], ruleText: '지금 알려 주신 내용만으로는 사기인지 분쟁인지 가리기 어려움' };
}

// 분류 전에 아직 모르는 항목(되물을 순서). 가짜 판매 글 정황은 되묻지 않는다
export function missingFields(facts) {
  const f = cleanFacts(facts);
  if (f.situation === '모름') return ['situation'];
  if (f.situation !== '중고거래 피해') return [];
  if (f.receipt === '정상 수령' || f.receipt === '단순 변심') return []; // 피해가 아닌 경우는 더 묻지 않는다
  return ['payment', 'receipt', 'contact', 'product'].filter((k) => f[k] === '모름');
}
