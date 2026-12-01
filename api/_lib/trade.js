// 글에서 뽑은 거래 정보(거래 앱·물건·금액·결제 수단·시점·상대방)를 서버에서 검증한다.
// 원칙: 글에 분명히 있을 때만 값을 받는다. AI 가 지어낸 값은 글과 대조해서 버린다.
import { parseWon } from '../../public/shared/amount.js';
import { mask } from './mask.js';

export const APPS = ['당근마켓', '번개장터', '중고나라'];
const APP_ALIAS = [['당근', '당근마켓'], ['번개', '번개장터'], ['중고나라', '중고나라']];
export const TRADE_KEYS = ['app', 'item', 'amount', 'pay', 'when', 'who'];
export const emptyTrade = () => ({ app: '', item: '', amount: null, pay: '', when: '', who: '' });

const norm = (s) => String(s).replace(/\s+/g, '').toLowerCase();
const clip = (v, n) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, n) : '');

// raw: AI 가 돌려준 값, text: 이용자가 쓴 원문. 글에 없는 값은 비운다
export function cleanTrade(raw = {}, text = '') {
  const t = norm(text);
  const inText = (v) => Boolean(v) && t.includes(norm(v));
  const out = emptyTrade();

  const app = clip(raw.app, 20);
  const alias = APP_ALIAS.find(([k]) => norm(app).includes(k) && t.includes(k));
  if (alias) out.app = alias[1];
  else if (app && !/\[/.test(app) && inText(app)) out.app = app; // 기타 앱: 글에 쓴 이름 그대로

  for (const [k, max] of [['item', 30], ['pay', 20], ['when', 30]]) {
    const v = clip(raw[k], max);
    if (v && !/[\[\]]/.test(v) && inText(v)) out[k] = v;
  }
  // 상대방 정보는 닉네임·프로필 ID 만. 계좌·전화번호 모양은 버린다(정리표에는 이용자가 직접 쓴 값만 둔다)
  const who = clip(raw.who, 30);
  if (who && mask(who) === who && !/\d{6,}/.test(who) && inText(who)) out.who = who;

  const cands = parseWon(text);
  const n = typeof raw.amount === 'string' ? Number(raw.amount.replace(/[^\d]/g, '')) : Number(raw.amount);
  if (Number.isInteger(n) && cands.includes(n)) out.amount = n;
  else if (cands.length === 1 && (raw.amount == null || raw.amount === '' || raw.amount === '모름')) out.amount = cands[0];
  return out;
}

// AI 없이 단어 맞추기로 거래 정보를 뽑는다(시연 값). 글에 있는 글자만 쓴다
export function demoTrade(text) {
  const t = String(text);
  const o = emptyTrade();
  if (t.includes('당근')) o.app = '당근마켓';
  else if (t.includes('번개')) o.app = '번개장터';
  else if (t.includes('중고나라')) o.app = '중고나라';
  const c = parseWon(t);
  if (c.length === 1) o.amount = c[0];
  const pay = t.match(/당근페이|번개페이|네이버페이|카카오페이|토스|계좌이체|무통장\s?입금|신용카드|체크카드|카드|현금/);
  if (pay) o.pay = pay[0];
  const item = t.match(/에어팟\s?(?:프로|맥스)?\s?\d*|아이폰\s?\d+\s?(?:프로|맥스|플러스)?|갤럭시\s?[A-Za-z]?\d*|맥북\s?(?:에어|프로)?|아이패드|노트북|패딩|코트|냉장고|세탁기|에어컨|티비|TV|스티커|기프티콘|상품권/);
  if (item) o.item = item[0].trim();
  const when = t.match(/\d{1,2}월\s?\d{1,2}일|\d{1,2}\/\d{1,2}|어제|오늘|그저께|엊그제|지난주|이틀 전|사흘 전/);
  if (when) o.when = when[0];
  return o;
}

// 물건 이름·글에서 물건 종류 짐작(시연 값용)
const CATEGORY_WORDS = [
  ['쿠폰·상품권·티켓', ['기프티콘', '쿠폰', '상품권', '티켓', '이용권']],
  ['대형가전·가구', ['냉장고', '세탁기', '에어컨', '건조기', '티비', 'TV', '침대', '소파', '책상', '의자', '장롱', '식탁']],
  ['전자기기', ['에어팟', '이어폰', '헤드폰', '휴대폰', '핸드폰', '아이폰', '갤럭시', '노트북', '맥북', '아이패드', '태블릿', '카메라', '스마트워치', '모니터', '키보드', '게임기', '닌텐도', '플레이스테이션']],
  ['의류·잡화', ['코트', '패딩', '자켓', '재킷', '청바지', '신발', '운동화', '가방', '지갑', '시계', '옷', '의류', '모자', '목도리']],
  ['식품', ['식품', '과자', '라면', '음식', '반찬', '김치', '쌀', '과일']],
];
export function demoCategory(text) {
  const t = String(text);
  for (const [cat, words] of CATEGORY_WORDS) if (words.some((w) => t.includes(w))) return cat;
  return '모름';
}
