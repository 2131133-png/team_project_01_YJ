// 금액 읽기 — 화면(public/app.js)과 서버(api/_lib/trade.js)가 같이 쓴다. 고칠 때는 여기만 고친다.
// 글에서 「15만원」「1,000원」「천 원」 같은 말을 숫자(원 단위)로 바꾼다. 글에 없는 금액은 만들지 않는다.

const DIGIT = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9 };
const SMALL = { 십: 10, 백: 100, 천: 1000 };
const BIG = { 만: 1e4, 억: 1e8 };

// 「15만」「3천」「1억 2천만」「오만」 → 숫자. 읽을 수 없으면 null
export function koNumber(tok) {
  const s = String(tok).replace(/[,\s]/g, '');
  if (!s) return null;
  let total = 0, section = 0, num = 0, seen = false;
  for (const ch of s) {
    if (/\d/.test(ch)) { num = num * 10 + Number(ch); seen = true; }
    else if (DIGIT[ch]) { num = DIGIT[ch]; seen = true; }
    else if (SMALL[ch]) { section += (num || 1) * SMALL[ch]; num = 0; seen = true; }
    else if (BIG[ch]) { total += (section + num || 1) * BIG[ch]; section = 0; num = 0; seen = true; }
    else return null;
  }
  return seen ? total + section + num : null;
}

// 글 안의 금액 후보(「…원」으로 끝나는 말만). 중복은 한 번만
export function parseWon(text) {
  const out = [];
  const re = /((?:\d[\d,]*|[일이삼사오육칠팔구십백천만억])(?:(?<=[십백천만억])\s?(?:\d[\d,]*|[일이삼사오육칠팔구십백천만억])|(?:\d[\d,]*|[일이삼사오육칠팔구십백천만억]))*)\s?원/g;
  for (const m of String(text).matchAll(re)) {
    const tok = m[1];
    // 「구원」「이원」처럼 숫자 한 글자뿐인 말은 금액으로 보지 않는다
    if (!/[\d십백천만억]/.test(tok)) continue;
    const n = koNumber(tok);
    if (n && n >= 1 && n <= 1e12 && !out.includes(n)) out.push(n);
  }
  return out;
}

// 입력칸에 직접 쓴 금액(「150,000원」「15만원」「150000」). 모르거나 읽을 수 없으면 null
export function parseAmountInput(v) {
  const s = String(v ?? '').trim();
  if (!s || s === '모름') return null;
  if (/^[\d,]+\s?원?$/.test(s)) { const n = Number(s.replace(/[^\d]/g, '')); return n >= 1 && n <= 1e12 ? n : null; }
  const c = parseWon(s.endsWith('원') ? s : `${s}원`);
  return c.length === 1 ? c[0] : null;
}

export const formatWon = (n) => (Number.isFinite(n) && n > 0 ? `${Math.round(n).toLocaleString('en-US')}원` : '');

// 소액사건심판 범위: 「3,000만 원을 초과하지 않는 금전 청구」(답변 자료 법제처 생활법령 조각, 소액사건심판법 제2조제1항·소액사건심판규칙 제1조의2 참조)
export const SMALL_CLAIM_LIMIT = 30_000_000;
