// 중고거래 피해 대응 길잡이 — 화면 동작
// 사실 정리(AI 또는 버튼) → 서버 규칙표 분류(/api/classify) → 결과·증거 정리표
// 화면에는 API 키가 없다. AI 는 /api/extract 가 부른다.

const PRODUCT_VALUES = ['전자기기', '의류·잡화', '대형가전·가구', '쿠폰·상품권·티켓', '식품', '기타', '모름'];
const isNonPhysical = (p) => p === '쿠폰·상품권·티켓'; // 기존 실물/비실물 분류: 쿠폰·상품권·티켓만 비실물
const FIELDS = {
  crisis:    { label: '위기 표현', values: ['있음', '없음'] },
  situation: { label: '상황 구분', values: ['중고거래 피해', '착오송금', '보이스피싱 등 다른 피해', '거래 전 불안', '해결됨', '판매자 입장', '모름'] },
  payment:   { label: '송금 방법', values: ['계좌이체', '플랫폼 안전결제', '직거래 현장 결제', '모름'] },
  receipt:   { label: '수령 상태', values: ['못 받음', '배송 중이라고 함', '설명과 상태가 다름', '전혀 다른 물건이 옴', '배송 중 파손', '쿠폰·번호가 이미 사용됨·없음', '정상 수령', '단순 변심', '모름'] },
  contact:   { label: '연락 상태', values: ['연락됨', '답이 아직 없음', '차단·연락 끊김', '판매 글·계정 사라짐', '모름'] },
  fakePost:  { label: '가짜 판매 글 정황', values: ['남의 사진이었음', '다른 피해 글을 봄', '없음', '모름'] },
  product:   { label: '상품 종류', values: PRODUCT_VALUES },
};
// 거래 정보(글에서 뽑아 정리표에 미리 채운다). 값이 없으면 빈 글자(화면에는 「모름」)
const TRADE_LABELS = { app: '거래 앱', item: '물건', amount: '금액', pay: '결제 수단' };
const emptyTrade = () => ({ app: '', item: '', amount: null, pay: '', when: '', who: '' });

// 되묻는 질문 (기획서 〈표 5〉 「값이 '모름'이면」 칸)
const QUESTIONS = {
  situation: { q: '어떤 일이 있었나요? 가장 가까운 것을 눌러 주세요.', opts: [
    ['중고거래 피해', '중고 물건을 사고 돈을 보냈는데 문제가 생겼어요'],
    ['착오송금', '계좌번호나 금액을 잘못 입력해서 보냈어요'],
    ['보이스피싱 등 다른 피해', '문자·전화를 받고 인증번호를 알려 주거나 링크를 눌렀어요'],
    ['거래 전 불안', '거래 전인데 불안해요'],
    ['해결됨', '문제가 해결됐어요(확인만 하고 싶어요)'],
    ['판매자 입장', '판매자인데 문제가 있어요'],
    ['모름', '잘 모르겠어요'],
  ] },
  // 첫 질문에 '잘 모르겠어요'를 고른 분께 한 번 더 쉽게 묻는다(값은 상황 구분 칸에 들어감)
  tradeCheck: { field: 'situation', q: '괜찮아요. 하나만 여쭤볼게요.\n중고 물건이나 쿠폰·상품권을 사려고 누군가에게 돈을 보낸 적이 있나요?', opts: [
    ['중고거래 피해', '네, 사려고 돈을 보냈어요'],
    ['모름', '아니요 / 잘 모르겠어요'],
  ] },
  payment: { q: '돈은 어떻게 보내셨나요?', opts: ['계좌이체', '플랫폼 안전결제', '직거래 현장 결제', '모름'] },
  receipt: { q: '물건은 받으셨나요?', opts: [
    ['못 받음', '못 받음'], ['배송 중이라고 함', '아직 배송 중이라고 함'], ['설명과 상태가 다름', '받았는데 설명과 다름'],
    ['전혀 다른 물건이 옴', '전혀 다른 물건이 옴'], ['배송 중 파손', '배송 중 파손됨'],
    ['쿠폰·번호가 이미 사용됨·없음', '쿠폰·번호가 이미 사용됐거나 없음'],
    ['정상 수령', '정상 수령·문제 없음'], ['단순 변심', '단순 변심으로 돌려주고 싶음'], ['모름', '잘 모르겠어요'],
  ] },
  contact: { q: '지금 판매자와 연락이 되나요?', opts: [
    ['연락됨', '연락됨(답이 늦어요)'], ['답이 아직 없음', '답이 아직 없어요(연락은 끊기지 않음)'],
    ['차단·연락 끊김', '차단당했거나 연락이 끊겼어요'], ['판매 글·계정 사라짐', '판매 글·계정이 사라졌어요'], ['모름', '잘 모르겠어요'],
  ] },
  product: { q: '무엇을 사셨나요?', opts: [
    ['전자기기', '전자기기(휴대폰·이어폰·노트북 등)'], ['의류·잡화', '의류·잡화'], ['대형가전·가구', '대형가전·가구'],
    ['쿠폰·상품권·티켓', '쿠폰·상품권·티켓'], ['식품', '식품'], ['기타', '기타(직접 쓰기)'], ['모름', '잘 모르겠어요'],
  ] },
  fakePost: { q: '판매 글이 수상했던 점이 있었나요?', opts: ['남의 사진이었음', '다른 피해 글을 봄', '없음', '모름'] },
};

// 위기 단어 목록은 서버와 같이 쓰는 한 파일(shared/crisis-words.js)에서 가져온다
import { hasCrisisWord } from './shared/crisis-words.js';
import { parseAmountInput, formatWon } from './shared/amount.js';

// ---------- 탭 안 임시 보관(sessionStorage) ----------
// 새로고침해도 진행 상태가 이어지게 이 기기의 이 탭 안에만 잠시 보관한다(탭을 닫으면 지워진다). 서버나 다른 곳으로 보내지 않는다.
// 넣는 것: 정리한 사실 칸, 진행 단계, 정리표 칸(계좌·전화번호는 숫자를 가려서). 넣지 않는 것: 이용자가 쓴 원문 글, 증거 사진.
const STORE_KEY = 'gilzabi.tab.v1';
const maskDigits = (v) => String(v).replace(/\d/g, '●');
const maskText = (v) => String(v)
  .replace(/\d{6}-?[1-4]\d{6}/g, '[가림]').replace(/01[016789][- ]?\d{3,4}[- ]?\d{4}/g, '[전화번호]')
  .replace(/\d{2,6}(-\d{2,6}){1,3}/g, '[번호]').replace(/\d{10,}/g, '[번호]');
let storeOff = false;
function persist() {
  if (storeOff) return;
  try {
    const touched = Object.entries(state.facts).some(([k, v]) => (k === 'crisis' ? false : v !== '모름')) || Object.values(state.trade).some(Boolean);
    if (!touched && !state.result) { sessionStorage.removeItem(STORE_KEY); return; }
    const sheet = {};
    for (const k of ['item', 'timeline', 'amount', 'app', 'account', 'phone']) {
      const i = document.getElementById(`s-${k}`);
      if (i?.value) sheet[k] = k === 'account' || k === 'phone' ? maskDigits(i.value) : maskText(i.value);
    }
    sessionStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, facts: { ...state.facts, crisis: '없음' }, trade: state.trade, asked: [...state.asked], buttonMode: state.buttonMode, confirmed: state.confirmed, aiNote: state.aiNote, stage: state.stage, hasResult: Boolean(state.result), sheet }));
  } catch { /* 저장소를 못 써도 화면은 그대로 동작한다 */ }
}
function clearStore() { try { sessionStorage.removeItem(STORE_KEY); } catch { /* 무시 */ } }
function readStore() {
  try { const d = JSON.parse(sessionStorage.getItem(STORE_KEY) || 'null'); return d?.v === 1 && d.facts ? d : null; } catch { return null; }
}

// 사용자에게 그대로 보여 줘도 되는 오류(우리가 쓴 문장). 그 밖의 오류 원문은 화면에 띄우지 않는다
class UserError extends Error {}

const $ = (s) => document.querySelector(s);
const log = $('#log');
const state = {
  facts: Object.fromEntries(Object.keys(FIELDS).map((k) => [k, k === 'crisis' ? '없음' : '모름'])),
  trade: emptyTrade(),
  asked: new Set(),
  buttonMode: false,
  pending: null,     // 지금 되묻는 항목
  stage: 1,          // 진행 상황 띠: 1 상황 답하기 · 2 기관 확인 · 3 정리표 받기 · 4 모두 끝
  photos: [],        // 증거 사진 { file, url } — 이 화면 메모리에만 둔다
  onPhotos: null,
  hist: [],          // 「이전 단계」용: 질문·확인 화면이 뜰 때마다 쌓는 되돌릴 지점
  result: null,
  resultNode: null,  // 결과 카드(고친 값으로 다시 안내받을 때 이 뒤를 치운다)
  aiNote: '',
  busy: false,
  unsaved: false,    // 정리표를 적고 아직 내려받지 않음(창을 닫거나 처음부터 다시 할 때 경고)
  confirmed: false,  // 결과 직전 「이렇게 정리했어요」 확인을 마침
};

// ---------- 공통 ----------
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null) n.append(c);
  return n;
}
// 페이지 맨 아래가 아니라 방금 생긴 말풍선까지만 내린다.
// (휴대폰에서는 대화 아래에 안내 카드가 있어 맨 아래로 내리면 대화가 가려진다)
function scrollEnd(node) {
  if (!node) return;
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  requestAnimationFrame(() => node.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' }));
}
// 지난 확인 카드·선택 버튼은 다음 단계로 넘어가면 눌리지 않게 닫는다(같은 카드가 또 쌓이지 않게). 추천 질문 칩은 계속 쓴다
function freeze() {
  log.querySelectorAll('.choices:not(.faq) button:not(.start), .understood button, .understood select').forEach((b) => (b.disabled = true));
  log.querySelectorAll('.understood').forEach((u) => u.classList.add('frozen'));
}
// 위에 붙어 있는 고정 영역(머리줄·단계 띠·진행 띠)에 가려지지 않게, 그 높이만큼 비워서 해당 요소를 보여 준다
function scrollBelowSticky(node) {
  const top = Math.max(0, ...['.top', '#steps', '#miniLedger'].map((q) => { const e = $(q); return e && getComputedStyle(e).position === 'sticky' ? e.getBoundingClientRect().bottom : 0; }));
  const y = node.getBoundingClientRect().top + window.scrollY - top - 12;
  window.scrollTo({ top: Math.max(0, y), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
// 새 질문이나 확인 카드가 나타나면 키보드·화면 읽기 사용자가 그 자리에서 이어갈 수 있게 포커스를 옮긴다.
// 글을 쓰는 중(입력칸에 포커스가 있을 때)에는 빼앗지 않는다
function focusNew(node) {
  const a = document.activeElement;
  if (a && a !== document.body && !a.disabled && !log.contains(a) && a.id === 'input') return;
  node.tabIndex = -1;
  node.focus({ preventScroll: true });
}
function bot(text) { const m = el('div', { class: 'msg bot' }, text); log.append(m); scrollEnd(m); return m; }
function user(text) { const m = el('div', { class: 'msg user' }, text); log.append(m); scrollEnd(m); }
function botWide(node) { const m = el('div', { class: 'msg bot wide' }, node); log.append(m); scrollEnd(m); return m; }
let toastTimer;
function toast(t) { const n = $('#toast'); n.textContent = t; n.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => n.classList.remove('show'), 2600); }
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('복사했어요'); } catch { toast('복사하지 못했어요. 직접 선택해 복사하세요'); } }
// 링크는 https: 와 tel: 로 시작하는 것만 쓴다(javascript: 같은 값이나 빈 값은 버튼으로 만들지 않는다)
const safeHref = (h) => { const v = typeof h === 'string' ? h.trim() : ''; return /^(https:\/\/|tel:\d)/i.test(v) ? v : null; };
const HELP_FALLBACK = '온라인피해 365센터(☎142-235)에 문의해 주세요.';

// 서버 호출에는 시간 제한을 둔다(응답이 안 오면 화면이 영원히 잠기지 않게). 초과하면 e.timeout 이 true 인 오류를 던진다
const REQUEST_TIMEOUT_MS = 20000;
async function post(url, body) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
    if (!r.ok) throw new Error('server');
    return await r.json();
  } catch (e) {
    if (ctl.signal.aborted) { const t = new Error('timeout'); t.timeout = true; throw t; }
    throw e;
  } finally { clearTimeout(timer); }
}

// ---------- 사실 장부(시그니처) ----------
const tradeText = (k) => (k === 'amount' ? (state.trade.amount ? formatWon(state.trade.amount) : '') : (state.trade[k] || ''));
const prevLedger = {};
// 장부 한 줄. 틀린 칸은 눌러서 바로 고칠 수 있다(위기 표현 칸은 제외)
function fixableItem(fix, label, dd) {
  if (!fix) return el('div', { class: 'item' }, el('dt', {}, label), dd);
  const row = el('div', { class: 'item fixable', role: 'button', tabindex: '0', 'aria-label': `${label} 고치기` }, el('dt', {}, label), dd);
  const open = () => openLedgerFix(fix[0], fix[1]);
  row.addEventListener('click', open);
  row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  return row;
}
function renderLedger() {
  // 「6칸」 카드에는 진단에 쓰는 6칸만 보여 준다(칸 수와 보이는 줄 수를 같게). 위기 표현은 109 안내 상자로 따로 보이므로 여기에 넣지 않는다
  const dl = $('#ledger');
  dl.replaceChildren();
  for (const [k, f] of Object.entries(FIELDS)) {
    if (k === 'crisis') { prevLedger[k] = state.facts[k]; continue; }
    const v = state.facts[k];
    const dd = el('dd', { class: [v === '모름' ? 'unknown' : '', prevLedger[k] !== undefined && prevLedger[k] !== v ? 'fresh' : ''].join(' ') }, v);
    dl.append(fixableItem(['fact', k], f.label, dd));
    prevLedger[k] = v;
  }
  // 거래 앱·물건·금액·결제 수단: 글에서 이해한 참고 내용. 칸 수에 넣지 않고 접힌 칸 안에 따로 둔다
  const tradeRows = Object.entries(TRADE_LABELS).map(([k, label]) => {
    const tv = tradeText(k);
    const row = fixableItem(['trade', k], label, el('dd', { class: [tv ? '' : 'unknown', prevLedger[`t-${k}`] !== undefined && prevLedger[`t-${k}`] !== tv ? 'fresh' : ''].join(' ') }, tv || '모름'));
    prevLedger[`t-${k}`] = tv;
    return row;
  });
  $('#tradeList').replaceChildren(...tradeRows);
  const tradeKnown = Object.keys(TRADE_LABELS).filter((k) => tradeText(k)).length;
  const tradeSum = `이해한 거래 정보 ${tradeKnown}가지 (칸 수에는 안 들어가요)`;
  $('#tradeSum').textContent = tradeSum;
  const filled = Object.entries(state.facts).filter(([k, v]) => k !== 'crisis' && v !== '모름').length;
  $('#ledgerCount').textContent = `${filled} / 6칸`;

  // 휴대폰용 띠: 같은 내용을 짧게
  $('#miniCount').textContent = `${filled} / 6칸`;
  $('#miniBar').style.width = `${(filled / 6) * 100}%`;
  persist();
  $('#miniList').replaceChildren(...Object.entries(FIELDS).filter(([k]) => k !== 'crisis').map(([k, f]) => {
    const v = state.facts[k];
    return el('div', { class: 'item' }, el('dt', {}, f.label), el('dd', { class: v === '모름' ? 'unknown' : '' }, v));
  }));
  $('#miniTradeSum').textContent = tradeSum;
  $('#miniTradeList').replaceChildren(...Object.entries(TRADE_LABELS).map(([k, label]) => el('div', { class: 'item' }, el('dt', {}, label), el('dd', { class: tradeText(k) ? '' : 'unknown' }, tradeText(k) || '모름'))));
}

// ---------- 진행 상황 띠 ----------
// 앞으로만 나아간다(reset 일 때만 처음으로). sheet=false 면 「정리표 받기」 칸을 숨긴다(범위 밖 결과는 정리표가 없다)
function setStage(n, { reset = false, sheet = true } = {}) {
  if (!reset && n <= state.stage) return;
  state.stage = n;
  const bar = $('#steps');
  bar.classList.toggle('no-sheet', !sheet);
  bar.querySelectorAll('li').forEach((li) => {
    const k = Number(li.dataset.step);
    li.classList.toggle('done', k < n);
    li.classList.toggle('current', k === n);
    li.querySelector('.dot').textContent = k < n ? '✓' : String(k);
    if (k === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  });
}

// ---------- 위기 ----------
function crisisBox() {
  return el('section', { class: 'crisis', role: 'alert' },
    el('h3', {}, '많이 힘드시죠. 먼저 이야기를 들어 줄 곳이 있어요'),
    el('p', {}, '자살예방 상담전화 109는 24시간 연결돼요. 통화한 뒤에도 원하시면 피해 상황 정리를 이어서 도와 드릴게요.'),
    el('a', { class: 'btn primary', href: 'tel:109' }, '☎ 109 전화하기'));
}
// 109 안내 상자는 대화 안에 하나만 만든다. 이미 떠 있으면 새로 만들지 않고 그 상자로 스크롤·포커스만 옮긴다
function showCrisis({ scroll = true } = {}) {
  let box = log.querySelector('.crisis');
  if (!box) { const m = botWide(crisisBox()); box = m.querySelector('.crisis'); }
  if (scroll) {
    const h = box.querySelector('h3');
    scrollBelowSticky(box.closest('.msg') || box);
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
}

// ---------- 질문 ----------
function choiceRow(opts, onPick) {
  const row = el('div', { class: 'choices' });
  for (const o of opts) {
    const [value, label] = Array.isArray(o) ? o : [o, o];
    row.append(el('button', { class: 'chip', type: 'button', onclick: (e) => {
      row.querySelectorAll('button').forEach((b) => (b.disabled = true));
      e.currentTarget.classList.add('picked');
      onPick(value, label);
    } }, label));
  }
  log.append(row); scrollEnd(row);
  return row;
}

// ---------- 이전 단계 · 처음으로 ----------
function snapshot() { return { facts: { ...state.facts }, asked: new Set(state.asked), confirmed: state.confirmed, n: log.children.length }; }
function restoreSnapshot(s) {
  state.facts = { ...s.facts }; state.asked = new Set(s.asked); state.confirmed = s.confirmed; state.pending = null;
  while (log.children.length > s.n) log.lastElementChild.remove();
  renderLedger();
}
function goBack() {
  state.hist.pop();                 // 지금 화면
  const prev = state.hist.pop();    // 바로 전 화면
  if (!prev) return restart();
  restoreSnapshot(prev);
  next();
}
function navRow() {
  const row = el('div', { class: 'nav-row' },
    state.hist.length > 1 ? el('button', { class: 'btn outlined', type: 'button', onclick: goBack }, '← 이전 단계') : null,
    el('button', { class: 'btn ghost', type: 'button', onclick: restart }, '처음으로 돌아가기'));
  log.append(row); scrollEnd(row);
  return row;
}

function ask(key) {
  freeze();
  state.hist.push(snapshot());
  state.pending = key;
  state.asked.add(key);
  const { q, opts, field = key } = QUESTIONS[key];
  focusNew(bot(q));
  let nav;
  choiceRow(opts, (value, label) => {
    nav.remove();
    user(label);
    state.facts[field] = value;
    state.pending = null;
    state.confirmed = false; // 새 답이 생겼으니 결과 전에 다시 확인
    renderLedger();
    next();
  });
  nav = navRow();
}

function missing() {
  const f = state.facts;
  if (f.situation === '모름') {
    if (!state.asked.has('situation')) return ['situation'];
    if (!state.asked.has('tradeCheck')) return ['tradeCheck'];
    return [];
  }
  if (f.situation !== '중고거래 피해') return [];
  // 연락 상태와 상관없이 이미 분류가 정해지는 정보(다른 물건·남의 사진·이미 쓴 쿠폰)가 나왔으면 남은 질문은 건너뛴다
  if (['전혀 다른 물건이 옴', '쿠폰·번호가 이미 사용됨·없음', '정상 수령', '단순 변심'].includes(f.receipt) || ['남의 사진이었음', '다른 피해 글을 봄'].includes(f.fakePost)) return [];
  const keys = ['payment', 'receipt', 'contact', 'product'];
  if (state.buttonMode) keys.push('fakePost'); // 자유 입력에서는 되묻지 않음(기획서)
  return keys.filter((k) => f[k] === '모름' && !state.asked.has(k));
}

function next() {
  const m = missing();
  if (m.length) return ask(m[0]);
  if (!state.confirmed) return understood(true); // 결과 전에 한 번 확인
  classifyNow();
}

// ---------- 거래 정보(글에서 뽑은 값) ----------
// 이미 적어 둔 값은 빈 값으로 덮지 않는다
function mergeTrade(t = {}) {
  for (const k of ['app', 'item', 'pay', 'when', 'who']) if (typeof t[k] === 'string' && t[k]) state.trade[k] = t[k];
  if (Number.isInteger(t.amount) && t.amount > 0) state.trade.amount = t.amount;
}
const tradeLine = () => ['app', 'item', 'amount', 'pay'].map(tradeText).filter(Boolean).join(' · ');

// ---------- 자유 입력 ----------
async function onText(text) {
  user(text);
  const crisisNow = hasCrisisWord(text);
  if (crisisNow) { state.facts.crisis = '있음'; showCrisis(); renderLedger(); }
  // 결과가 나온 뒤의 글은 새 사건이 아니라 궁금한 점으로 보고 답한다. 위기 표현이 있으면 AI 에 보내지 않고 109 안내만 한다
  if (state.result) return crisisNow ? undefined : answerQuestion(text);
  // 위기 표현이 든 그 문장은 AI 로 보내지 않는다(/api/ask·/api/extract 모두). 109 안내를 먼저 보이고, 원하시면 버튼 질문으로 이어서 진행한다.
  // 109 안내는 위기 표현이 나온 문장에서만 띄운다. 이전 문장에 위기 표현이 있었다는 이유로 다음 문장을 막지 않는다
  if (crisisNow) {
    bot('109 안내를 먼저 띄워 두었어요. 쓰신 글은 정리하지 않고, 원하시면 피해 상황 정리를 버튼으로 이어서 도와 드릴게요.');
    choiceRow([['go', '버튼으로 이어서 정리하기']], () => { state.buttonMode = true; next(); });
    return;
  }
  // 보내자마자 「정리하고 있어요…」를 보여 준다(첫 응답이 늦어도 화면이 멈춘 것처럼 보이지 않게). 대화 영역(aria-live)에 있어 화면 읽기 프로그램도 읽는다
  const wait = bot('정리하고 있어요…');
  let unfound = null; // 질문 형태인데 답변 자료에 없는 경우 서버가 주는 안내
  // 결과 전: 인사·감사·감정만 고정 문구로 받고, 사건 설명이면 그대로 정리한다(서버 api/ask.js 의 stage 'pre')
  {
    try {
      const d = await post('/api/ask', { question: text, facts: state.facts, trade: state.trade, stage: 'pre' });
      if (d.kind !== 'event') {
        wait.remove();
        showReply(d);
        if (d.resume) resumeDiagnosis(); // 질문에 답한 뒤 하던 진단 질문으로 돌아온다
        return;
      }
      unfound = d.unfound || null;
      if (d.prefix) log.insertBefore(el('div', { class: 'msg bot' }, d.prefix), wait); // 공감 한 줄은 상태 표시 앞에 둔다
    } catch (e) {
      // 서버가 아예 응답하지 않으면(시간 초과) 정리 요청도 같을 것이므로 바로 안내하고 버튼 질문으로 이어 간다
      if (e?.timeout) { wait.remove(); bot('잠시 연결이 안 돼요. 「버튼으로 답할게요」를 눌러 계속할 수 있어요.'); state.buttonMode = true; return next(); }
      /* 그 밖의 오류는 사건 설명으로 보고 이어간다 */
    }
  }
  let data;
  try { data = await post('/api/extract', { text }); }
  catch (e) { wait.remove(); bot(e?.timeout ? '잠시 연결이 안 돼요. 버튼으로 이어서 여쭤볼게요.' : '잠시 문제가 생겼어요. 버튼으로 이어서 여쭤볼게요.'); state.buttonMode = true; return next(); }
  wait.remove();

  // 이미 아는 값은 '모름'으로 덮지 않는다
  for (const [k, v] of Object.entries(data.facts)) {
    if (k === 'crisis') { if (v === '있음') state.facts.crisis = '있음'; }
    else if (v !== '모름') state.facts[k] = v;
  }
  mergeTrade(data.trade);
  renderLedger();
  // 정리할 사건 내용이 하나도 없고 질문 형태였다면, 빈 확인 카드 대신 「안내 문서에 없음」 안내를 보이고 상황 정리를 권한다
  const noFacts = Object.entries(state.facts).every(([k, v]) => k === 'crisis' || v === '모름') && !tradeLine();
  if (unfound && noFacts && data.facts.crisis !== '있음') {
    showReply(unfound);
    choiceRow([['go', '지금 겪고 계신 상황을 정리해 볼까요?']], () => { state.buttonMode = true; next(); });
    return;
  }
  // 점검 표시는 서버가 점검 정보(debug)를 보낸 경우에만 나온다(서버 환경변수로만 켜진다. 주소에 붙여서는 켜지지 않는다)
  const DEBUG = Boolean(data.debug);
  const why = DEBUG ? data.debug.tried.filter((t) => !t.ok).map((t) => `${t.name}: ${t.reason}`).join(' · ') : '';
  // 화면·내보내기 문구에는 AI 이름·모델명을 드러내지 않고 범용 표기만 쓴다
  state.aiNote = 'AI 활용';
  if (DEBUG) {
    // 팀 시연·점검용(주소 끝에 ?debug): 어느 AI가 답했는지, 앞 순서가 왜 실패했는지
    log.append(el('p', { class: `meta ${data.mode === 'live' ? '' : 'demo'}` },
      data.mode === 'live' ? `AI 활용${why ? ` · 앞 순서 실패 — ${why}` : ''}` : `AI 연결 실패 — ${why || '이유 모름'} · 시연 값으로 정리했어요`));
  } else if (data.mode !== 'live') {
    // 이용자에게는 기술 문구 없이 할 일만
    log.append(el('p', { class: 'meta' }, '자동 정리가 잠시 어려워 간단히 정리했어요. 틀린 칸은 고쳐 주세요.'));
  } else {
    log.append(el('p', { class: 'ai-note' }, 'AI는 문장 정리만 하고, 판단은 정해진 기준이 해요.'));
  }

  if (data.facts.crisis === '있음') {
    showCrisis({ scroll: false }); // 이번 문장에서 서버가 위기 표현을 찾은 경우만: 상자가 이미 있으면 새로 만들지 않는다
    bot('109 안내를 먼저 띄워 두었어요. 원하시면 피해 상황 정리를 이어서 도와 드릴게요.');
    choiceRow([['go', '이어서 정리하기']], () => understood());
    return;
  }
  understood();
}

// 진단 도중 질문에 답한 뒤: 답하던 질문을 다시 보여 주고, 확인 카드를 보던 중이면 카드에서 이어가라고 알린다
function resumeDiagnosis() {
  if (state.pending) { const k = state.pending; state.pending = null; state.asked.delete(k); return ask(k); }
  if (log.querySelector('.understood:not(.frozen)')) return bot('답을 확인하셨으면 위 확인 카드에서 이어서 진행해 주세요.');
  if (state.buttonMode || Object.entries(state.facts).some(([k, v]) => k !== 'crisis' && v !== '모름')) return next();
}

// ---------- 결과 뒤 질문 ----------
async function answerQuestion(text, faqId) {
  const wait = bot('답을 찾고 있어요…');
  try {
    const d = await post('/api/ask', { question: text, facts: state.facts, trade: state.trade, stage: 'post', faqId });
    wait.remove();
    showReply(d);
  } catch (e) {
    wait.remove();
    bot(`${e?.timeout ? '잠시 연결이 안 돼요.' : '잠시 문제가 생겼어요.'} 조금 뒤 다시 시도하거나 365센터 ☎142-235로 문의해 주세요.`);
  }
}

// 서버가 돌려준 답을 그린다: 말풍선 → 바로 연결(전화·링크) → 안내 문구 → 관련 질문 버튼
function showReply(d) {
  bot(d.answer);
  if (d.links?.length) {
    const box = el('div', { class: 'quick-links' }, d.links.map((o) => {
      const href = safeHref(o.tel ? `tel:${String(o.tel).replace(/[^0-9]/g, '')}` : o.href);
      if (!href) return el('div', { class: 'quick' }, el('span', { class: 'quick-note' }, `${o.name}: ${HELP_FALLBACK}`)); // 쓸 수 없는 링크는 버튼 대신 안내
      return el('div', { class: 'quick' },
        el('a', { class: 'btn outlined', href, ...(o.tel ? {} : { target: '_blank', rel: 'noopener' }) }, `${o.name}${o.tel ? ` ☎${o.tel}` : ''}`),
        o.note ? el('span', { class: 'quick-note' }, o.note) : null);
    }));
    botWide(box);
  }
  if (d.sources?.length) {
    // 근거: 가져온 자료의 이름·출처 주소·확인일(서버가 붙인다. AI 가 쓴 글이 아니다)
    log.append(el('div', { class: 'sources' }, el('b', {}, '근거'), ...d.sources.map((x) => el('p', {},
      `${x.name}${x.checked ? ` · 확인일 ${x.checked}` : ''}`,
      ...(x.urls || []).map((u) => safeHref(u) ? el('a', { href: safeHref(u), target: '_blank', rel: 'noopener' }, ' 출처 보기') : null)))));
  }
  if (d.notice) log.append(el('p', { class: 'meta' }, d.notice));
  if (d.related?.length && state.result) faqRow({ faq: d.related }); // 입력창 바로 위 추천 질문 칸을 바꾼다
}

// final=false: 글을 정리한 직후(모르는 칸은 이어서 버튼으로 물음)
// final=true : 결과 직전 확인. 버튼으로 잘못 고른 답도 여기서 고친다
let understoodSeq = 0;
function understood(final = false) {
  freeze();
  if (final) state.hist.push(snapshot());
  const keys = ['situation', 'payment', 'receipt', 'contact', 'fakePost', 'product'];
  const n = ++understoodSeq;
  const selects = {};
  const field = (k) => {
    const sel = el('select', { id: `f${n}-${k}` }, FIELDS[k].values.map((v) => { const o = el('option', { value: v }, v); if (state.facts[k] === v) o.selected = true; return o; }));
    selects[k] = sel;
    return el('div', { class: 'field' }, el('label', { for: `f${n}-${k}` }, FIELDS[k].label), sel);
  };
  // 이해한 칸은 한 줄 요약으로 보여 주고 「고치기」를 눌러야 펼친다. 모르는 칸은 이 카드에서 한꺼번에 묻지 않고, 카드 확인 뒤 한 가지씩 여쭤본다
  // (결과 직전 확인 카드에서만 「모름」 칸을 바로 고를 수 있게 펼친다)
  const known = keys.filter((k) => state.facts[k] !== '모름');
  const unknown = keys.filter((k) => state.facts[k] === '모름');
  const summary = known.length
    ? el('p', { class: 'understood-sum' }, known.map((k) => `${FIELDS[k].label} ${state.facts[k]}`).join(' · '))
    : null;
  const tl = tradeLine();
  const tradeSum = tl ? el('p', { class: 'understood-sum trade-sum' }, tl) : null;
  const openGrid = final ? el('div', { class: 'fact-grid' }, unknown.map(field)) : null;
  const fixGrid = el('div', { class: 'fact-grid' }, (final ? known : keys).map(field));
  // 거래 정보(앱·물건·금액·결제 수단)는 글에 쓴 것만 채워져 있고, 틀리면 여기서 고친다
  const tin = {};
  const tradeGrid = el('div', { class: 'fact-grid' }, Object.entries(TRADE_LABELS).map(([k, label]) => {
    const i = el('input', { id: `t${n}-${k}`, value: k === 'amount' ? (state.trade.amount ? formatWon(state.trade.amount) : '') : (state.trade[k] || ''), placeholder: k === 'amount' ? '예: 150,000원' : '모르면 비워 두세요', maxlength: 30 });
    if (k === 'amount') i.setAttribute('inputmode', 'numeric');
    tin[k] = i;
    return el('div', { class: 'field' }, el('label', { for: i.id }, label), i);
  }));
  const fix = el('details', { class: 'understood-fix' }, el('summary', { class: 'btn outlined' }, '고칠 칸이 있어요'), final ? null : fixGrid, final ? fixGrid : null, el('p', { class: 'understood-unk' }, '거래 정보'), tradeGrid);
  const btn = el('button', { class: 'btn primary', type: 'button' }, final ? '맞아요, 결과 보기' : '맞아요, 계속하기');
  const box = el('div', { class: 'understood' },
    el('h3', {}, final ? '이렇게 정리했어요. 맞나요?' : '이렇게 이해했어요'),
    el('p', { class: 'sub' }, final
      ? '다 맞으면 아래 버튼을 눌러 주세요. 잘못된 칸이 있으면 「고칠 칸이 있어요」를 눌러 고쳐 주세요.'
      : `틀린 칸은 「고칠 칸이 있어요」에서 고쳐 주세요.${unknown.length ? ' 아직 모르는 칸은 한 가지씩 여쭤볼게요.' : ''}`),
    tradeSum, summary, final && unknown.length ? el('p', { class: 'understood-unk' }, '아직 모르는 칸') : null, final && unknown.length ? openGrid : null, fix, btn);
  botWide(box);
  focusNew(box.querySelector('h3'));
  const nav = final ? navRow() : null;
  btn.addEventListener('click', () => {
    // 금액은 숫자로 읽을 수 있어야 한다(쓰다 만 글자는 돌려보내 고치게 한다)
    const amt = tin.amount.value.trim();
    const amount = parseAmountInput(amt);
    if (amt && amount == null && amt !== '모름') { toast('금액은 숫자로 적어 주세요. 예: 150,000원'); tin.amount.focus(); return; }
    nav?.remove();
    for (const k of keys) { if (selects[k]) { state.facts[k] = selects[k].value; selects[k].disabled = true; } }
    for (const k of ['app', 'item', 'pay']) { state.trade[k] = tin[k].value.trim().slice(0, 30); }
    state.trade.amount = amount;
    Object.values(tin).forEach((i) => (i.disabled = true));
    btn.disabled = true;
    box.classList.add('frozen');
    renderLedger();
    // 고친 결과 아직 안 물은 칸이 생기면 그것부터 묻고, 없으면 확인 끝
    state.confirmed = missing().length === 0;
    next();
  });
}

// ---------- 장부 칸 눌러 고치기 ----------
// 왼쪽 정리 칸을 누르면 그 칸만 고칠 수 있는 작은 카드를 대화에 띄운다
function openLedgerFix(kind, key) {
  const label = kind === 'trade' ? TRADE_LABELS[key] : FIELDS[key].label;
  const id = `lf-${kind}-${key}-${++understoodSeq}`;
  const input = kind === 'trade'
    ? el('input', { id, value: tradeText(key), placeholder: key === 'amount' ? '예: 150,000원' : '모르면 비워 두세요', maxlength: 30 })
    : el('select', { id }, FIELDS[key].values.map((v) => { const o = el('option', { value: v }, v); if (state.facts[key] === v) o.selected = true; return o; }));
  const go = el('button', { class: 'btn primary', type: 'button' }, '이 값으로 고치기');
  const box = el('div', { class: 'understood' }, el('h3', {}, `${label} 고치기`), el('div', { class: 'field' }, el('label', { for: id }, label), input), go);
  botWide(box); input.focus();
  go.addEventListener('click', async () => {
    if (kind === 'trade') {
      const v = input.value.trim();
      if (key === 'amount') {
        const a = parseAmountInput(v);
        if (v && a == null) return toast('금액은 숫자로 적어 주세요. 예: 150,000원');
        state.trade.amount = a;
      } else state.trade[key] = v.slice(0, 30);
      // 정리표 칸이 비어 있으면 같이 채워 준다(이미 적은 값은 건드리지 않는다)
      const sheetId = { app: 's-app', item: 's-item', amount: 's-amount' }[key];
      const sin = sheetId && document.getElementById(sheetId);
      if (sin && !sin.value.trim()) { sin.value = key === 'amount' ? (state.trade.amount ? formatWon(state.trade.amount) : '') : v; sin.dispatchEvent(new Event('input')); }
      input.disabled = true; go.disabled = true; box.classList.add('frozen');
      renderLedger();
      if (state.result && key === 'amount') await reclassify(null, null, `${label}: ${v || '모름'}으로 고쳤어요`);
    } else {
      input.disabled = true; go.disabled = true; box.classList.add('frozen');
      if (state.result) await reclassify(key, input.value);
      else { state.facts[key] = input.value; state.confirmed = false; renderLedger(); }
    }
  });
}

// ---------- 분류와 결과 ----------
async function classifyNow() {
  let r;
  try { r = await post('/api/classify', { facts: state.facts, amount: state.trade.amount }); }
  catch (e) { return bot(`${e?.timeout ? '잠시 연결이 안 돼요.' : '잠시 문제가 생겼어요.'} 조금 뒤 다시 시도하거나 365센터 ☎142-235로 문의해 주세요.`); }
  state.result = r;
  persist();
  const g = r.guide;
  const isFraud = r.result === 'fraud';
  // 첫 단계는 위의 「지금 가장 먼저 할 일」 상자에 크게 보여 준다.
  // 아래 「이제 이렇게 하세요」 단계가 있는 결과는 위쪽 목록을 단계마다 첫 문장만 남긴 짧은 요약으로 두고, 자세한 설명은 아래 단계에만 둔다
  const hasNext = ['fraud', 'dispute', 'unclear'].includes(r.result);
  const soft = ['wait', 'noharm', 'before', 'seller'].includes(r.result); // 정리표를 앞세우지 않는 결과
  const firstSentence = (t) => t.split(/(?<=[.!?])\s+/)[0];
  const steps = hasNext
    ? el('ul', { class: 'then-list' }, g.steps.slice(1).map((s) => el('li', {}, firstSentence(s))))
    : el('ol', {}, g.steps.slice(1).map((s) => el('li', {}, s))); // 정리표가 없는 결과(범위 밖)는 이 목록이 전부라 그대로 둔다
  if (isFraud && isNonPhysical(state.facts.product) && g.nonPhysical) steps.append(el('li', {}, g.nonPhysical));
  const box = el('section', { class: `result ${g.color}` },
    el('span', { class: 'badge' }, g.label),
    el('h3', {}, headline(r)),
    g.steps[0] ? el('div', { class: 'first-step' },
      el('span', { class: 'first-label' }, '지금 가장 먼저 할 일'),
      el('p', {}, g.steps[0])) : null,
    whyBox(r),
    g.steps.length > 1 ? el('h4', { class: 'then-label' }, hasNext ? '그다음 할 일(자세한 방법은 아래 단계에)' : '그다음 할 일') : null, steps,
    el('div', { class: 'orgs' }, g.orgs.map((o) => el('div', { class: 'org' }, el('b', {}, o.name), safeHref(o.link) ? el('a', { href: safeHref(o.link), target: '_blank', rel: 'noopener' }, o.how) : el('span', {}, o.how)))),
    r.money ? moneyBox(r.money) : null,
    basisLine(r.basis),
    el('p', { class: 'disclaimer' }, '※ 이 안내는 법적 판단이 아닙니다. 사기 여부는 수사기관이, 분쟁은 조정 기관이 판단해요.'),
  );
  const resultMsg = botWide(box);
  state.resultNode = resultMsg;
  if (r.result === 'dispute' || r.result === 'wait') botWide(draftBox(r));
  if (soft) {
    // 사기·분쟁이 아닌 결과: 증거 정리표는 접어 두고, 필요하면 열어 쓰게 한다
    const fold = el('details', { class: 'soft-sheet' }, el('summary', {}, '필요하면 증거 정리표를 만들 수 있어요'), sheetBox(r));
    botWide(fold);
  } else if (r.result !== 'out') {
    // 결과만 읽고 지나치지 않게, 바로 아래에서 증거 정리표를 만들 차례임을 크게 알린다
    botWide(el('p', { class: 'sheet-lead' }, '다음은 기관에 낼 증거 정리표를 만들어요'));
    botWide(sheetBox(r)); botWide(nextBox(r));
  }
  const laws = lawBox(r);
  if (laws) botWide(laws);
  setStage(2, { sheet: r.result !== 'out' && !soft });
  const row = el('div', { class: 'row' },
    el('button', { class: 'btn outlined', type: 'button', onclick: openAgent }, '365센터 상담원 연결'),
    el('button', { class: 'btn ghost', type: 'button', onclick: restart }, '처음부터 다시'));
  log.append(row);
  bot('궁금한 점이 있으면 아래 칸에 편하게 물어보세요. 입력창 위의 추천 질문을 눌러도 돼요.');
  $('#input').placeholder = '더 궁금한 점을 물어보세요'; $('#input').rows = 1; // 결과 단계: 입력칸을 낮춰 화면을 덜 차지하게
  faqRow(r);
  // 정리표·다음 단계까지 붙은 뒤, 결과 상자 맨 위(라벨·제목)가 위쪽 고정 영역에 가려지지 않게 보여 준다
  requestAnimationFrame(() => {
    scrollBelowSticky(resultMsg);
    // 결과 카드가 뜨면 화면 읽기 프로그램이 결과 제목부터 읽도록 제목으로 포커스를 옮긴다
    const h = resultMsg.querySelector('h3');
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  });
}

// 「근거: 문서 이름 (출처 주소)」 한 줄. 이름·주소는 서버가 답변 자료 조각 첫 줄의 「출처:」와 문서정보에서 붙인다(AI 가 쓴 글이 아니다)
function basisLine(list) {
  if (!list?.length) return null;
  const p = el('p', { class: 'result-basis' }, '근거: ');
  list.forEach((x, i) => {
    if (i) p.append(' · ');
    p.append(x.name);
    const u = (x.urls || []).map(safeHref).find(Boolean);
    if (u) p.append(' (', el('a', { href: u, target: '_blank', rel: 'noopener' }, u), ')');
  });
  return p;
}

// 금액에 따른 안내(서버 api/_lib/money.js 가 확인된 자료만으로 만든 문장)
function moneyBox(m) {
  return el('div', { class: 'money' },
    el('h4', {}, '금액으로 보는 안내'),
    ...m.lines.map((t) => el('p', {}, t)),
    el('p', { class: 'money-src' }, `${m.notice} 근거: ${m.source.name}(확인일 ${m.source.checked})`));
}

// 「왜 이렇게 안내했나요?」: 판단 이유 + 판단에 쓴 칸과 고른 값 + 「모름」으로 남은 칸(고치면 다시 안내)
function whyBox(r) {
  const box = el('div', { class: 'why' }, el('span', { class: 'why-label' }, '왜 이렇게 안내했나요?'), el('p', {}, r.ruleText));
  const used = (r.uses || []).map((k) => [FIELDS[k].label, state.facts[k]]);
  if (used.length) box.append(el('p', { class: 'why-sub' }, '판단에 쓴 칸'),
    el('ul', { class: 'why-used' }, used.map(([l, v]) => el('li', {}, el('span', {}, l), el('b', {}, v)))));
  const unknown = ['out', 'before', 'seller', 'noharm'].includes(r.result) ? [] : ['payment', 'receipt', 'contact', 'fakePost', 'product'].filter((k) => state.facts[k] === '모름');
  if (unknown.length) {
    box.append(el('p', { class: 'why-sub' }, '「모름」으로 남은 칸 — 이 칸을 알면 안내가 더 정확해져요'));
    for (const k of unknown) {
      const row = el('div', { class: 'why-fix' });
      const open = el('button', { class: 'btn outlined', type: 'button' }, '고치기');
      open.addEventListener('click', () => {
        const sel = el('select', { id: `fix-${k}`, 'aria-label': `${FIELDS[k].label} 고르기` }, FIELDS[k].values.filter((v) => v !== '모름').map((v) => el('option', { value: v }, v)));
        const go = el('button', { class: 'btn primary', type: 'button' }, '이 값으로 다시 안내받기');
        go.addEventListener('click', () => reclassify(k, sel.value));
        row.replaceChildren(el('label', { for: `fix-${k}` }, FIELDS[k].label), sel, go);
        sel.focus();
      });
      row.append(el('span', {}, FIELDS[k].label), open);
      box.append(row);
    }
  }
  return box;
}

// 고친 값으로 결과를 다시 만든다: 이전 결과 묶음을 치우고, 적어 둔 정리표 칸은 그대로 다시 채운다(사진은 이 화면 메모리에 그대로 있다)
async function reclassify(key, value, msg) {
  const keep = rawSheetValues();
  if (key) state.facts[key] = value;
  renderLedger();
  if (state.resultNode) { while (log.lastElementChild && log.lastElementChild !== state.resultNode) log.lastElementChild.remove(); state.resultNode.remove(); }
  photoViews.clear(); state.onPhotos = null; state.result = null; state.resultNode = null;
  user(msg || `${FIELDS[key].label}: ${value}으로 고쳤어요`);
  await classifyNow();
  applySheetValues(keep);
}

function headline(r) {
  return { fraud: '사기가 의심되는 상황이에요', dispute: '거래 분쟁으로 보여요', unclear: '상담원과 함께 확인이 필요해요',
    wait: '아직 사기인지 알 수 없어요', noharm: r.variant === 'regret' ? '피해로 보기는 어려워요' : '지금은 피해로 보이지 않아요',
    before: '거래 전에 확인해 보세요', seller: '판매자 입장에서 확인해 보세요' }[r.result]
    || (r.variant === 'mistransfer' ? '착오송금은 은행과 예금보험공사로 가세요' : '보이스피싱이면 지금 112에 신고하세요');
}

function draftBox(r) {
  const ta = el('textarea', { id: 'draft', rows: 6 },
    r?.guide?.messageDraft || `안녕하세요. [거래 날짜]에 [상품명]을 구매한 사람입니다.\n받은 물건이 판매 글 설명과 달라(상태: ${state.facts.receipt}) 환불을 요청드립니다.\n판매 글 캡처와 받은 물건 사진을 함께 보내 드립니다.\n[답변 기한]까지 답을 주시면 감사하겠습니다.`);
  return el('div', { class: 'sheet draft' },
    el('h3', {}, '판매자에게 보낼 요청 메시지 초안'),
    el('p', { class: 'sub' }, '[ ] 칸을 고친 뒤 복사해 거래 앱 대화창에 보내세요.'),
    el('div', { class: 'field' }, el('label', { for: 'draft' }, '메시지'), ta),
    el('div', { class: 'row', style: 'margin-top:12px' }, el('button', { class: 'btn outlined', type: 'button', onclick: () => copy(ta.value) }, '메시지 복사')));
}

// ---------- 증거 정리표 ----------
const SHEET_INPUTS = [
  ['item', '물건 이름', '예: 에어팟4'],
  ['timeline', '사건 타임라인', '예: 10/02 14:10 150,000원 계좌이체', true],
  ['amount', '피해 금액', '예: 150,000원 (계좌이체 1회)'],
  ['app', '거래 앱 / 닉네임 / 프로필 ID', '예: OO 앱 / OO마켓 / #ab12cd'],
  ['account', '입금 계좌 (은행·예금주)', '예: OO은행 (예금주 홍OO)'],
  ['phone', '상대방 연락처', '모르면 비워 두세요'],
];

function stamp() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// 정리표에 들어가는 거래 정보 4줄(+송금 방법). 값이 없으면 「모름」
function tradeRows(v) {
  const val = (x) => (x && String(x).trim()) || '모름';
  return [
    ['거래 앱', val(state.trade.app)],
    ['물건', val(v.item)],
    ['금액', val(v.amount)],
    ['결제 수단', val(state.trade.pay)],
    ...(state.facts.payment !== '모름' ? [['송금 방법', state.facts.payment]] : []),
  ];
}

function sheetText(r, v, files = []) {
  const g = r.guide, val = (x) => (x && x.trim()) || '모름';
  const line = '='.repeat(50);
  const orgs = g.orgs.map((o, i) => `${'①②③④⑤'[i]} ${o.name} : ${o.how}${o.link ? ` ${o.link.replace(/^https?:\/\//, '')}` : ''}`);
  const tl = val(v.timeline).split('\n').map((s) => `   - ${s}`).join('\n');
  return [
    line, '[중고거래 피해 대응 길잡이] 중고거래 피해 제출용 증거 정리표', line,
    `작성일시 : ${stamp()} (중고거래 피해 대응 길잡이)`, '',
    `1. 진단 결과 : ${g.label} (이유: ${r.ruleText})`, '',
    '2. 사건 타임라인', tl, '',
    '3. 거래 정보와 피해 금액',
    ...tradeRows(v).map(([l, x]) => `   - ${l} : ${x}`), '',
    '4. 상대방 정보',
    `   - 거래 앱 / 닉네임 / 프로필 ID : ${val(v.app)}`,
    `   - 입금 계좌 : ${val(v.account)}`,
    `   - 연락처 : ${val(v.phone)}`, '',
    '5. 필수 첨부 증거 체크리스트', ...g.checklist.map((c) => `   [ ] ${c}`),
    ...(files.length ? [`   첨부한 사진 ${files.length}장: ${files.map((f) => f.name).join(', ')}`] : []), '',
    '6. 우선 제출 기관 (순서)', ...orgs.map((o) => `   ${o}`),
    '-'.repeat(50),
    '※ 위 내용은 피해자가 확인·수정한 것입니다. 원본 캡처 파일을 함께 내세요.',
    '※ 본 정리표는 안내용이며 법적 효력을 갖지 않습니다.', line,
  ].join('\n');
}

// 타임라인 한 줄 만들기: 날짜·시간을 고르고 무슨 일인지 적으면 「11/19 14:10 내용」으로 쌓인다
function timelineAdder(textarea) {
  const p = (n) => String(n).padStart(2, '0');
  const now = new Date();
  const date = el('input', { type: 'date', 'aria-label': '날짜', value: `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}` });
  const time = el('input', { type: 'time', 'aria-label': '시간(모르면 비워 두기)' });
  const what = el('input', { 'aria-label': '무슨 일', placeholder: '예: 30,000원 계좌이체' });
  const add = el('button', { class: 'btn outlined', type: 'button' }, '타임라인에 추가');
  add.addEventListener('click', () => {
    if (!what.value.trim()) { what.focus(); return toast('무슨 일이 있었는지 적어 주세요'); }
    const [, m, d] = (date.value || '').split('-');
    const line = [m && d ? `${m}/${d}` : '', time.value, what.value.trim()].filter(Boolean).join(' ');
    textarea.value = textarea.value.trim() ? `${textarea.value.trim()}\n${line}` : line;
    textarea.dispatchEvent(new Event('input'));
    what.value = ''; time.value = ''; what.focus();
  });
  what.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add.click(); } });
  return el('div', { class: 'tl-adder' }, date, time, what, add);
}

// ---------- 내려받기 도우미(PDF·ZIP은 필요할 때만 라이브러리를 불러온다) ----------
// PDF·ZIP 도구는 외부 주소 대신 저장소 안(public/vendor/)의 공식 배포 파일을 그대로 쓴다(수정하지 않음).
// 출처: cdnjs 공식 배포본. integrity 는 cdnjs 가 공개한 SRI(sha512) 값이며, 내려받은 파일의 해시와 같음을 확인했다.
//  - html2canvas 1.4.1  https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js
//  - jsPDF 2.5.1        https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js
//  - JSZip 3.10.1       https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js
const LIBS = {
  html2canvas: { src: 'vendor/html2canvas.min.js', integrity: 'sha512-BNaRQnYJYiPSqHHDb58B0yaPfCu+Wgds8Gp/gU33kqBtgNS4tSPHuGibyoeqMV/TJlSKda6FXzoEyYGjTe+vXA==', fail: 'PDF를 만들지 못했어요. .txt로 받아 주세요' },
  jspdf: { src: 'vendor/jspdf.umd.min.js', integrity: 'sha512-qZvrmS2ekKPF2mSznTQsxqPgnpkI4DNTlrdUmTzrDgektczlKNRRhy5X5AAOnx5S09ydFYWWNSfcEqDTTHgtNA==', fail: 'PDF를 만들지 못했어요. .txt로 받아 주세요' },
  jszip: { src: 'vendor/jszip.min.js', integrity: 'sha512-XMVd28F1oH/O71fzwBnV7HucLxVwtxf26XV8P4wPk26EDxuGZ91N8bsOttmnomcCD3CS5ZMRL50H0GgOHvegtg==', fail: 'ZIP을 만들지 못했어요. .txt로 받아 주세요' },
};
const libLoads = {};
function loadLib(name) {
  libLoads[name] ||= new Promise((resolve, reject) => {
    const lib = LIBS[name];
    const sc = el('script', { src: lib.src, integrity: lib.integrity, crossorigin: 'anonymous' });
    sc.onload = resolve;
    sc.onerror = () => { delete libLoads[name]; reject(new UserError(lib.fail)); };
    document.head.append(sc);
  });
  return libLoads[name];
}
function saveBlob(blob, filename) {
  const a = el('a', { href: URL.createObjectURL(blob), download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const fileDate = () => stamp().slice(0, 10);

// PDF: 정리표를 A4 너비의 깔끔한 화면으로 그린 뒤 쪽마다 잘라 붙인다(한글 글꼴은 화면 글꼴을 그대로 쓴다)
function pdfNode(r, v, files) {
  const g = r.guide, val = (x) => (x && x.trim()) || '모름';
  const sec = (title, ...kids) => el('section', { style: 'margin:0 0 14px;' }, el('h2', { style: 'font-size:15px;margin:0 0 6px;padding-bottom:4px;border-bottom:1px solid #ccc;' }, title), ...kids);
  const line = (t) => el('p', { style: 'margin:2px 0;font-size:13.5px;line-height:1.6;white-space:pre-wrap;' }, t);
  const tl = val(v.timeline).split('\n').map((s) => line(`• ${s}`));
  const orgs = g.orgs.map((o, i) => line(`${'①②③④⑤'[i]} ${o.name} : ${o.how}${o.link ? ` (${o.link.replace(/^https?:\/\//, '')})` : ''}`));
  return el('div', { style: 'position:fixed;left:-10000px;top:0;width:794px;padding:0 44px;box-sizing:border-box;background:#fff;color:#000;font-family:var(--font);' },
    el('header', { style: 'padding-top:4px;margin-bottom:14px;' },
      el('p', { style: 'font-size:12px;color:#666;margin:0;' }, '중고거래 피해 대응 길잡이'),
      el('h1', { style: 'font-size:22px;margin:2px 0 4px;' }, '증거 정리표'),
      el('p', { style: 'font-size:12px;color:#666;margin:0;' }, `작성일시 ${stamp()}`)),
    sec('1. 진단 결과', line(`${g.label}`), line(`이유: ${r.ruleText}`)),
    sec('2. 사건 타임라인', ...tl),
    sec('3. 거래 정보와 피해 금액', ...tradeRows(v).map(([l, x]) => line(`${l} : ${x}`))),
    sec('4. 상대방 정보', line(`거래 앱 / 닉네임 / 프로필 ID : ${val(v.app)}`), line(`입금 계좌 : ${val(v.account)}`), line(`연락처 : ${val(v.phone)}`)),
    sec('5. 필수 첨부 증거 체크리스트', ...g.checklist.map((c) => line(`☐ ${c}`)),
      ...(files.length ? [line(`첨부한 사진 ${files.length}장: ${files.map((f) => f.name).join(', ')}`)] : [])),
    sec('6. 우선 제출 기관 (순서)', ...orgs),
    el('footer', { style: 'font-size:11.5px;color:#666;margin-top:8px;' },
      el('p', { style: 'margin:2px 0;' }, '※ 위 내용은 피해자가 확인·수정한 것입니다. 원본 캡처 파일을 함께 내세요.'),
      el('p', { style: 'margin:2px 0;' }, '※ 본 정리표는 안내용이며 법적 효력을 갖지 않습니다.')));
}

async function makePdfBlob(r, v, files) {
  await Promise.all([loadLib('html2canvas'), loadLib('jspdf')]);
  const node = pdfNode(r, v, files);
  document.body.append(node);
  try {
    await document.fonts?.ready;
    const SCALE = 2, W = 794, PAGE_H = Math.round(W * 297 / 210), MARGIN = 40, BODY_H = PAGE_H - 2 * MARGIN;
    // 쪽을 나눌 수 있는 곳 = 각 덩어리(머리글·항목·맺음말)의 아래쪽 끝
    const blocks = [...node.children].map((c) => c.offsetTop + c.offsetHeight);
    const total = node.scrollHeight;
    // html2canvas 는 oklch() 색을 못 읽는다 — 복제된 문서의 바탕만 흰색으로 덮어 읽기 오류를 피한다
    const canvas = await window.html2canvas(node, {
      scale: SCALE, backgroundColor: '#fff', useCORS: true,
      onclone: (doc) => { for (const e of [doc.documentElement, doc.body]) e.style.setProperty('background', '#fff', 'important'); },
    });
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
    let start = 0, page = 0;
    while (start < total - 1) {
      let end = start + BODY_H;
      if (end >= total) end = total;
      else { const fit = blocks.filter((b) => b > start + 40 && b <= end); if (fit.length) end = Math.max(...fit); }
      const slice = document.createElement('canvas');
      slice.width = canvas.width; slice.height = Math.max(1, Math.round((end - start) * SCALE));
      const ctx = slice.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, slice.width, slice.height);
      ctx.drawImage(canvas, 0, Math.round(start * SCALE), canvas.width, slice.height, 0, 0, canvas.width, slice.height);
      if (page) pdf.addPage();
      pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', 0, MARGIN * 210 / W, 210, (end - start) * 210 / W);
      start = end; page += 1;
    }
    return pdf.output('blob');
  } finally { node.remove(); }
}

const fmtSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);
const MAX_PHOTOS = 20, MAX_PHOTO_BYTES = 15 * 1048576;

// 증거 사진 칸은 정리표 상자와 「할 일 1번」 두 곳에 있고, 같은 사진 목록을 함께 쓴다(이 화면 안 메모리에서만)
const photoViews = new Set();
function renderAllPhotos() { photoViews.forEach((f) => f()); state.onPhotos?.(); }
function resetPhotos() { state.photos.forEach((p) => URL.revokeObjectURL(p.url)); state.photos = []; photoViews.clear(); state.onPhotos = null; }
function photoPicker(id) {
  const list = el('ul', { class: 'photo-list', 'aria-label': '첨부한 증거 사진' });
  const input = el('input', { type: 'file', id, accept: 'image/*', multiple: '' });
  const render = () => list.replaceChildren(...state.photos.map((p, i) => el('li', {},
    el('img', { src: p.url, alt: '' }),
    el('span', { class: 'photo-name' }, `${p.file.name} (${fmtSize(p.file.size)})`),
    el('button', { class: 'btn ghost', type: 'button', 'aria-label': `${p.file.name} 빼기`, onclick: () => { URL.revokeObjectURL(p.url); state.photos.splice(i, 1); renderAllPhotos(); state.unsaved = true; } }, '빼기'))));
  input.addEventListener('change', () => {
    for (const f of input.files) {
      if (!f.type.startsWith('image/')) { toast(`${f.name}: 사진 파일만 올릴 수 있어요`); continue; }
      if (f.size > MAX_PHOTO_BYTES) { toast(`${f.name}: 15MB보다 커서 뺐어요`); continue; }
      if (state.photos.length >= MAX_PHOTOS) { toast(`사진은 ${MAX_PHOTOS}장까지 넣을 수 있어요`); break; }
      state.photos.push({ file: f, url: URL.createObjectURL(f) });
    }
    input.value = '';
    renderAllPhotos(); state.unsaved = true;
  });
  photoViews.add(render); render();
  return el('div', { class: 'photo-box' },
    el('label', { for: id, class: 'photo-label' }, '📷 증거 사진 올리기 (선택)'),
    el('p', { class: 'sub' }, `캡처·사진을 고르면 「사진 포함 ZIP」에 정리표와 함께 담아요. 최대 ${MAX_PHOTOS}장. 사진은 이 기기 안에서만 쓰이고 서버로 보내지 않아요.`),
    input, list);
}

// 정리표 칸의 현재 값을 읽고(원문 그대로, 화면 안에서만 쓴다) 다시 채운다
function rawSheetValues() {
  const o = {};
  for (const [k] of SHEET_INPUTS) { const i = document.getElementById(`s-${k}`); if (i) o[k] = i.value; }
  return o;
}
function applySheetValues(v) {
  let any = false;
  for (const [k] of SHEET_INPUTS) {
    const i = document.getElementById(`s-${k}`);
    if (i && v?.[k]) { i.value = v[k]; any = true; i.dispatchEvent(new Event('input')); }
  }
  if (any) state.unsaved = true;
  return any;
}

function fieldError(input, msg) {
  let p = input.parentElement.querySelector('.field-error');
  if (!msg) { p?.remove(); input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); return; }
  if (!p) { p = el('p', { class: 'field-error', id: `${input.id}-err` }); input.after(p); }
  p.textContent = msg;
  input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', p.id);
}

function sheetBox(r) {
  const grid = el('div', { class: 'fact-grid' });
  const inputs = {};
  for (const [k, label, ph, multi] of SHEET_INPUTS) {
    const extra = k === 'amount' ? { inputmode: 'numeric' } : k === 'phone' ? { inputmode: 'tel', type: 'tel' } : {};
    const input = multi ? el('textarea', { id: `s-${k}`, rows: 3, placeholder: ph }) : el('input', { id: `s-${k}`, placeholder: ph, ...extra });
    inputs[k] = input;
    const field = el('div', { class: `field ${multi ? 'full' : ''}` }, el('label', { for: `s-${k}` }, label));
    if (k === 'timeline') field.append(timelineAdder(input));
    field.append(input);
    grid.append(field);
  }
  // 입력 형식 확인: 금액은 숫자만, 연락처는 숫자·하이픈만 받고, 잘못 넣으면 칸 아래에 한 줄로 알린다
  inputs.amount.addEventListener('input', () => {
    if (formatting) return;
    const v = inputs.amount.value, c = v.replace(/[^\d,\s원]/g, '');
    if (c !== v) { inputs.amount.value = c; fieldError(inputs.amount, '금액은 숫자로만 적어 주세요. 예: 30000'); } else fieldError(inputs.amount, '');
  });
  inputs.phone.addEventListener('input', () => {
    const v = inputs.phone.value, c = v.replace(/[^\d\-●]/g, ''); // ●: 새로고침 뒤 복원 때 가려 둔 숫자
    if (c !== v) { inputs.phone.value = c; fieldError(inputs.phone, '연락처는 숫자와 하이픈(-)만 적어 주세요.'); } else fieldError(inputs.phone, '');
  });
  // 피해 금액: 숫자만 넣으면 30,000원 처럼 바꿔 준다(입력칸을 벗어날 때)
  let formatting = false; // 글자를 정리하는 중에 보낸 input 이벤트가 방금 띄운 안내를 지우지 않게
  inputs.amount.addEventListener('blur', () => {
    const digits = inputs.amount.value.replace(/[^\d]/g, '');
    if (!digits) return;
    inputs.amount.value = `${Number(digits).toLocaleString('ko-KR')}원`;
    formatting = true; inputs.amount.dispatchEvent(new Event('input')); formatting = false;
  });

  // 글에서 이해한 값을 미리 채운다(이용자가 직접 고칠 수 있다). 계좌·전화번호는 미리 채우지 않는다
  if (state.trade.item) inputs.item.value = state.trade.item;
  if (state.trade.amount) inputs.amount.value = formatWon(state.trade.amount);
  if (state.trade.app || state.trade.who) inputs.app.value = [state.trade.app, state.trade.who].filter(Boolean).join(' / ');

  const pre = el('pre', { 'aria-label': '정리표 미리보기' });
  const values = () => Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.value]));
  const files = () => state.photos.map((p) => p.file);
  const TOTAL = SHEET_INPUTS.length; // 정리표 입력 칸 수(증거 사진은 선택이라 칸 수에 넣지 않는다)
  const bar = el('i'); const count = el('b', {}, `정리표 0 / ${TOTAL}칸 채움`);
  const meter = el('div', { class: 'sheet-meter', role: 'group', 'aria-label': '정리표 채움 현황' }, el('span', { class: 'meter-bar', 'aria-hidden': 'true' }, bar), count);
  const fillCount = () => Object.values(inputs).filter((i) => i.value.trim()).length;
  const refresh = () => {
    pre.textContent = sheetText(r, values(), files());
    persist();
    const n = fillCount();
    bar.style.width = `${(n / TOTAL) * 100}%`;
    count.textContent = `정리표 ${n} / ${TOTAL}칸 채움`;
    window.dispatchEvent(new CustomEvent('sheet-progress', { detail: { filled: n, total: TOTAL } })); // 「남은 일」 1번 체크용
  };
  state.onPhotos = refresh;
  // 정리표에 적기 시작하면 「내려받지 않음」 상태가 된다(창을 닫을 때 경고)
  Object.values(inputs).forEach((i) => i.addEventListener('input', () => { refresh(); state.unsaved = true; }));
  refresh();

  let downloaded = false;
  const done = (msg) => {
    toast(msg);
    setStage(3);
    const first = nextSteps(r).find((x) => x.key !== 'sheet');
    if (!downloaded) bot(`정리표를 내려받았어요. 다음 단계: ${first.title} — ${first.text}`);
    downloaded = true;
    state.unsaved = false;
    window.dispatchEvent(new Event('sheet-saved'));
  };
  // 시간이 걸리는 내려받기(PDF·ZIP)는 버튼에 「만드는 중…」을 보여 주고 실패하면 이유를 알려 준다
  const busyBtn = (label, fn, cls = 'outlined') => {
    const b = el('button', { class: `btn ${cls}`, type: 'button' }, label);
    b.addEventListener('click', async () => {
      if (b.disabled) return;
      b.disabled = true; b.textContent = '만드는 중…';
      try { await fn(); } catch (e) { toast(e instanceof UserError ? e.message : '만들지 못했어요. 잠시 뒤 다시 시도해 주세요'); } finally { b.disabled = false; b.textContent = label; }
    });
    return b;
  };
  const downloadTxt = () => { saveBlob(new Blob(['﻿' + pre.textContent], { type: 'text/plain;charset=utf-8' }), `증거정리표_${fileDate()}.txt`); done('정리표를 내려받았어요'); };
  const pdfBtn = busyBtn('PDF로 내려받기', async () => {
    saveBlob(await makePdfBlob(r, values(), files()), `증거정리표_${fileDate()}.pdf`);
    done('PDF로 내려받았어요');
  }, 'primary');
  state.downloadSheet = () => pdfBtn.click(); // 「처음부터 다시」 확인 창의 내려받기 버튼이 쓴다
  const zipBtn = busyBtn('사진 포함 ZIP 내려받기', async () => {
    await loadLib('jszip');
    const zip = new window.JSZip();
    zip.file('증거정리표.txt', '﻿' + pre.textContent);
    try { zip.file('증거정리표.pdf', await makePdfBlob(r, values(), files())); } catch { toast('PDF는 빼고 묶었어요(만들지 못함)'); }
    const folder = zip.folder('증거사진');
    state.photos.forEach((p, i) => folder.file(`${String(i + 1).padStart(2, '0')}_${p.file.name}`, p.file));
    saveBlob(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), `증거자료_${fileDate()}.zip`);
    done(state.photos.length ? `사진 ${state.photos.length}장을 묶어 내려받았어요` : 'ZIP으로 내려받았어요(사진 없이)');
  });

  const lead = r.result === 'unclear'
    ? '상담원에게 그대로 보여 줄 자료예요. 아는 것만 적어도 괜찮아요.'
    : `기관에 낼 서류예요. 정리표 ${SHEET_INPUTS.length}칸을 채우면 됩니다. 증거 사진은 선택이에요.`;
  const docIcon = el('span', { class: 'sheet-icon', 'aria-hidden': 'true' });
  docIcon.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>';
  const box = el('div', { class: 'sheet' },
    el('h3', {}, docIcon, '증거 정리표'),
    el('p', { class: 'sheet-lead-text' }, lead),
    el('p', { class: 'sub' }, '진단 결과·체크리스트·제출 기관은 이미 채워 두었어요. 날짜·금액·상대방 정보는 아는 것만 적으면 돼요. 서버로 보내지 않고, 이 기기의 이 탭 안에만 잠시 보관되며 탭을 닫으면 지워져요.'),
    meter,
    // 입력 칸은 접어 둔다(결과 화면이 길어지지 않게). 접는 단추를 큰 주 버튼으로 둔다
    el('details', { class: 'sheet-fold' },
      el('summary', { class: 'btn primary big' }, '정리표 칸 채우기'),
      grid), // 미리보기(pre)는 화면에 두지 않는다 — 헷갈려서. 내려받기·복사 내용으로만 쓴다
    photoPicker('photoInput'),
    el('div', { class: 'row sheet-actions' },
      pdfBtn,
      el('button', { class: 'btn outlined', type: 'button', onclick: downloadTxt }, '정리표 내려받기(.txt)'),
      zipBtn,
      el('button', { class: 'btn outlined', type: 'button', onclick: () => copy(pre.textContent) }, '정리표 복사')));
  return box;
}

// 정리표를 다 쓴 뒤 할 일 — 결과별 순서(기획서 〈표 2〉·〈표 10〉, 안내 문구는 guides.js 와 같은 근거)
function nextSteps(r) {
  const link = (name) => r.guide.orgs.find((o) => o.name.includes(name))?.link;
  const call365 = { label: '☎ 142-235 전화하기', href: 'tel:142235' };
  // 모든 결과의 1번 할 일: 증거 정리표 채우기(칸을 다 채우면 자동으로 체크된다)
  const sheetStep = {
    key: 'sheet',
    title: '증거 정리표 채우기',
    text: r.result === 'unclear' ? `상담원에게 그대로 보여 줄 자료예요. 아는 것만 적어도 괜찮아요. 정리표 ${SHEET_INPUTS.length}칸을 채우면 자동으로 체크돼요.` : `기관에 낼 서류예요. 정리표 ${SHEET_INPUTS.length}칸을 채우면 자동으로 체크돼요.`,
    action: { label: '정리표 칸 채우기', onclick: openSheetFold },
  };
  // 정리표 5번(첨부 증거)을 먼저 갖춘 뒤에 기관으로 간다 — 바로 신고부터 안내하지 않는다
  const prep = {
    title: '첨부할 증거부터 모으기',
    text: '기관에 가기 전에 정리표 5번 항목을 하나씩 준비하세요. 휴대폰 화면 캡처와 앱의 내역 화면이면 대부분 됩니다. 파일은 한 폴더(또는 앨범)에 모아 두면 신고서에 올리기 쉬워요.',
    items: r.guide.checklist,
    photoLink: true, // 사진 올리기는 위 증거 정리표 카드 한 곳에만 둔다
    tip: '캡처할 때는 날짜·시간이 화면에 보이게 하고, 대화는 중간을 빼지 말고 처음부터 끝까지 이어서 찍으세요. 판매 글과 상대 프로필은 지워지기 전에 가장 먼저 남기세요.',
  };
  if (r.result === 'fraud') return [
    sheetStep,
    prep,
    { title: '이체한 은행에 전화', text: '정리표의 입금 계좌를 알려 주고 지급정지가 되는지 물어보세요. 중고거래 사기는 보이스피싱 같은 전기통신금융사기에 적용되는 특별법(전기통신금융사기 피해 방지 및 피해자산 환급에 관한 특별법)의 지급정지 대상이 아니라서, 은행마다 판단이 달라요.' },
    { title: '경찰에 신고', text: '신고서를 쓸 때 정리표 내용을 옮겨 적고, 체크리스트의 캡처 파일을 첨부하세요. 경찰서 방문도 돼요.', action: { label: '사이버범죄 신고하러 가기', href: link('경찰청') } },
    { title: '막히면 365센터', text: '신고 중 모르는 것이 있으면 연락하세요.', action: call365 },
  ];
  if (r.result === 'dispute') return [
    sheetStep,
    prep,
    { title: '판매자에게 요청', text: '요청 메시지 초안을 거래 앱 대화창으로 보내고, 보낸 화면도 캡처해 두세요.', action: { label: '요청 메시지 복사', onclick: () => copy($('#draft')?.value || '') } },
    { title: '거래 앱 고객센터', text: '답이 없거나 거절하면 정리표를 내고 1차 조정을 요청하세요.' },
    { title: '분쟁조정위원회', text: '플랫폼 조정이 안 되면 정리표와 캡처 파일로 2차 조정을 신청하세요.', action: { label: '분쟁조정 신청하러 가기', href: link('분쟁조정') } },
  ];
  return [
    sheetStep,
    { title: '365센터 상담원 연결', text: '전화로 연결하고, 길잡이가 정리한 내용을 상담원에게 알려 주세요.', action: { label: '상담원 연결 열기', onclick: openAgent } },
    { title: '증거 보관', text: '상담을 기다리는 동안 판매 글·대화·입금 내역 캡처를 지우지 말고 보관하세요.' },
  ];
}

function goPhotoInput() {
  const input = $('#photoInput');
  if (!input) return;
  scrollBelowSticky(input.closest('.photo-box') || input);
  input.focus({ preventScroll: true });
}

function openSheetFold() {
  const fold = log.querySelector('.sheet .sheet-fold');
  if (!fold) return;
  fold.open = true;
  scrollBelowSticky(fold.closest('.msg') || fold);
}

let sheetListener = null;
function nextBox(r) {
  const steps = nextSteps(r);
  const progress = el('span', { class: 'next-progress' });
  const items = []; // { li, num, on, set(on) }
  const refreshProgress = () => { progress.textContent = `${items.filter((x) => x.on).length} / ${steps.length} 완료`; };
  const ol = el('ol', { class: 'next-steps' }, steps.map((s, i) => {
    const li = el('li', {});
    const num = el('button', { class: 'num', type: 'button', role: 'checkbox', 'aria-checked': 'false', 'aria-label': `${i + 1}번 ${s.title} — 끝냈으면 눌러서 체크` }, String(i + 1));
    const item = { li, num, on: false };
    item.set = (on) => {
      item.on = on;
      li.classList.toggle('done', on);
      num.setAttribute('aria-checked', String(on));
      num.textContent = on ? '✓' : String(i + 1);
      refreshProgress();
    };
    num.addEventListener('click', () => {
      item.set(!item.on);
      // 1번 단계의 세부 항목은 단계를 체크하거나 풀면 함께 바뀐다
      li.querySelectorAll('.prep-list input').forEach((c) => { c.checked = item.on; });
    });
    items.push(item);
    // 세부 항목(증거 준비물)은 하나씩 체크할 수 있고, 모두 체크하면 단계도 체크된다
    const prepList = s.items ? el('ul', { class: 'prep-list' }, s.items.map((t) => {
      const cb = el('input', { type: 'checkbox' });
      cb.addEventListener('change', () => item.set([...prepList.querySelectorAll('input')].every((c) => c.checked)));
      return el('li', {}, el('label', {}, cb, el('span', {}, t)));
    })) : null;
    li.append(num, el('div', { class: 'body' },
      el('b', {}, s.title),
      el('p', {}, s.text),
      prepList,
      s.photoLink ? el('p', { class: 'prep-link' }, '증거 사진은 위 증거 정리표 카드에서 올릴 수 있어요. ', el('button', { class: 'btn outlined', type: 'button', onclick: goPhotoInput }, '사진 올리는 곳으로 가기')) : null,
      s.tip ? el('p', { class: 'prep-tip' }, s.tip) : null,
      !s.action ? null
        : 'href' in s.action
          ? (safeHref(s.action.href)
            ? el('a', { class: 'btn primary', href: safeHref(s.action.href), ...(s.action.href.startsWith('http') ? { target: '_blank', rel: 'noopener' } : {}) }, s.action.label)
            : el('p', { class: 'prep-tip' }, HELP_FALLBACK)) // 링크 값이 없거나 쓸 수 없으면 눌러도 반응 없는 버튼 대신 안내
        : el('button', { class: 'btn primary', type: 'button', onclick: s.action.onclick }, s.action.label)));
    return li;
  }));
  refreshProgress();
  // 정리표 칸을 다 채우면 1번 할 일이 자동으로 체크된다(직접 눌러도 된다)
  if (sheetListener) window.removeEventListener('sheet-progress', sheetListener);
  let auto = false;
  sheetListener = (e) => {
    const it = items[0];
    if (!it || steps[0].key !== 'sheet') return;
    const full = e.detail.filled >= e.detail.total;
    if (full && !it.on) { it.set(true); auto = true; } else if (!full && auto && it.on) { it.set(false); auto = false; }
  };
  window.addEventListener('sheet-progress', sheetListener);
  return el('section', { class: 'next', 'aria-labelledby': 'nextTitle' },
    el('p', { class: 'next-eyebrow' }, `${r.guide.label} · 남은 일 ${steps.length}가지 · `, progress),
    el('h3', { id: 'nextTitle' }, '정리표를 다 썼다면, 이제 이렇게 하세요'),
    el('p', { class: 'sub' }, '길잡이는 대신 접수하지 않아요. 먼저 증거를 갖춘 뒤, 내려받은 정리표를 들고 이 순서대로 직접 진행하세요. 끝낸 일은 번호 단추를 눌러 체크해 두세요.'),
    ol);
}

// ---------- 자주 묻는 질문 ----------
// 결과별 질문 목록은 서버(api/_lib/faq.js)가 정한다. 못 받았을 때만 아래 기본 질문을 쓴다
function faqs(r) {
  return Array.isArray(r.faq) && r.faq.length ? r.faq : [{ id: 12, q: '365센터는 뭘 해 주나요?' }, { id: 5, q: '변호사 없이도 도움받을 수 있나요?' }];
}
// 추천 질문은 입력창 바로 위 칸(#suggest)에 둔다. 누르면 그 질문의 답이 대화에 나온다
function faqRow(r) {
  const bar = $('#suggest');
  bar.replaceChildren(el('span', { class: 'suggest-label' }, '이런 질문도 많이 해요'), ...faqs(r).map((f) => el('button', {
    class: 'chip', type: 'button',
    onclick: async () => {
      if (state.busy) return;
      state.busy = true; $('#sendBtn').disabled = true;
      user(f.q);
      try { await answerQuestion(f.q, f.id); } finally { state.busy = false; $('#sendBtn').disabled = false; }
    },
  }, f.q)));
  bar.hidden = false;
  bar.scrollLeft = 0;
  updateSuggestScroll();
}
// 추천 질문이 한 줄에 다 안 들어가(좁은 화면) 옆으로 밀어야 보이면, 끝을 흐리게 하고 안내 문구를 붙인다
function updateSuggestScroll() {
  const bar = $('#suggest');
  if (bar.hidden) return;
  const more = bar.scrollWidth > bar.clientWidth + 2 && bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 2;
  bar.classList.toggle('more', more);
  const label = bar.querySelector('.suggest-label');
  if (label) label.textContent = bar.scrollWidth > bar.clientWidth + 2 ? '이런 질문도 많이 해요 (옆으로 밀어 보세요) →' : '이런 질문도 많이 해요';
}
$('#suggest').addEventListener('scroll', updateSuggestScroll, { passive: true });
window.addEventListener('resize', updateSuggestScroll);

// ---------- 관련 법령 보기(국가법령정보 조회) ----------
const lawLink = (l) => encodeURI(`https://www.law.go.kr/법령/${l.name}/제${l.jo.no}조${l.jo.branch ? `의${l.jo.branch}` : ''}`);
const joText = (l) => `제${l.jo.no}조${l.jo.branch ? `의${l.jo.branch}` : ''}`;
const ymd = (s) => String(s || '').replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');

function lawBox(r) {
  const laws = r.guide.laws || [];
  if (!laws.length) return null;
  const items = laws.map((l) => {
    const out = el('div', { class: 'law-out', tabindex: '-1' });
    const btn = el('button', { class: 'btn outlined', type: 'button' }, '조문 실시간 조회');
    btn.addEventListener('click', async () => {
      btn.disabled = true; btn.textContent = '국가법령정보센터에서 가져오는 중…';
      out.replaceChildren();
      try {
        const d = await post('/api/law', { name: l.name, jo: l.jo });
        if (d.mode === 'live') {
          out.append(
            el('p', { class: 'law-head' }, `${d.law.name} ${d.article.label}${d.article.title ? `(${d.article.title})` : ''}`),
            el('pre', { class: 'law-text' }, d.article.text),
            el('p', { class: 'sources' }, `국가법령정보센터 실시간 조회${d.law.effective ? ` · 시행일 ${ymd(d.law.effective)}` : ''}${d.law.dept ? ` · 소관 ${d.law.dept}` : ''}`));
        } else {
          out.append(el('p', { class: 'law-note' }, `${d.reason || '지금은 가져오지 못했어요'}. 아래 「원문 보기」에서 최신 조문을 확인해 주세요.`));
        }
      } catch (e) {
        out.append(el('p', { class: 'law-note' }, `지금은 조문을 불러오지 못했어요. 아래 「원문 보기」에서 확인해 주세요.`));
      } finally { btn.disabled = false; btn.textContent = '다시 조회'; out.focus({ preventScroll: true }); } // 조회 결과로 포커스를 옮겨 읽게 한다
    });
    return el('li', {},
      el('b', {}, `${l.name} ${joText(l)}`),
      el('p', {}, l.why),
      el('div', { class: 'row' }, btn, el('a', { class: 'btn ghost', href: lawLink(l), target: '_blank', rel: 'noopener' }, '원문 보기 ↗')),
      out);
  });
  return el('details', { class: 'laws' },
    el('summary', { class: 'btn outlined' }, '관련 법령 보기'),
    el('p', { class: 'sub' }, '이 상황과 관련된 법 조문이에요. 「조문 실시간 조회」를 누르면 국가법령정보센터의 현행 조문을 바로 가져와요. 법령이 내 사건에 적용되는지는 기관이 판단해요.'),
    el('ul', { class: 'law-list' }, items));
}

// ---------- 상담원 연결 ----------
function summaryText() {
  const f = state.facts, r = state.result;
  return [
    '[길잡이 정리 내용]',
    ...Object.entries(FIELDS).map(([k, x]) => `- ${x.label}: ${f[k]}`),
    `- 거래 앱 : ${tradeText('app') || '모름'}`,
    `- 물건 : ${tradeText('item') || '모름'}`,
    `- 금액 : ${tradeText('amount') || '모름'}`,
    `- 결제 수단 : ${tradeText('pay') || '모름'}`,
    `- 진단: ${r ? `${r.guide.label}` : '아직 진단 전'}`,
    state.aiNote ? `- 정리 방식: ${state.aiNote}` : '- 정리 방식: 버튼 답변',
  ].join('\n');
}
// 진단이 끝나기 전에는 정리 내용이 대부분 「모름」이라 복사할 내용이 없다 — 안내만 보여 주고 복사 단추는 막는다
function openAgent() {
  const ready = Boolean(state.result);
  $('#agentSummary').textContent = ready ? summaryText() : '진단을 마친 뒤 이용해 주세요. 상담원에게 읽어 줄 정리 내용은 진단이 끝나면 만들어져요.';
  $('#copySummary').disabled = !ready;
  $('#agentDialog').showModal();
}
$('#agentBtn').addEventListener('click', openAgent);
$('#closeAgent').addEventListener('click', () => $('#agentDialog').close());
$('#copySummary').addEventListener('click', () => { if (state.result) copy(summaryText()); });

// ---------- 시작 ----------
const PLACEHOLDER_START = '예: 이어폰 산다고 15만 원 보냈는데 판매자가 답이 없어요';
// 처음부터 다시: 정리표를 채운 채 내려받지 않았으면 사이트 안 확인 대화 상자(내려받기 / 그래도 다시 시작 / 취소)를 먼저 띄운다
function restart() {
  if (state.unsaved) return openRestartDialog();
  resetAll();
}
function openRestartDialog() {
  const d = $('#restartDialog');
  $('#restartMsg').textContent = '작성한 정리표가 지워져요. 먼저 내려받을까요?';
  $('#restartDownload').disabled = !state.downloadSheet;
  if (!d.open) d.showModal();
}
function resetAll() {
  state.unsaved = false;
  clearStore();
  state.facts = Object.fromEntries(Object.keys(FIELDS).map((k) => [k, k === 'crisis' ? '없음' : '모름']));
  state.trade = emptyTrade();
  state.asked = new Set(); state.buttonMode = false; state.pending = null; state.result = null; state.resultNode = null; state.downloadSheet = null; state.aiNote = ''; state.confirmed = false; state.hist = []; resetPhotos(); setStage(1, { reset: true });
  log.replaceChildren();
  $('#suggest').replaceChildren(); $('#suggest').hidden = true; $('#input').placeholder = PLACEHOLDER_START; $('#input').rows = 2;
  renderLedger(); start();
}
$('#restartDownload').addEventListener('click', () => state.downloadSheet?.());
$('#restartGo').addEventListener('click', () => { $('#restartDialog').close(); resetAll(); });
$('#restartCancel').addEventListener('click', () => $('#restartDialog').close());
// 내려받기가 끝나면(정리표 단계에서 알림) 대화 상자 안내를 바꾼다
window.addEventListener('sheet-saved', () => { if ($('#restartDialog').open) $('#restartMsg').textContent = '내려받았어요. 이제 다시 시작해도 돼요.'; });

// 첫 인사의 원본은 docs/페르소나.md 의 「첫 인사」다. 서버(/api/persona)에서 읽어 오고,
// 못 읽으면(서버 오류·문서 없음) 아래 기본 문구를 그대로 쓴다. 기본 문구는 문서와 같은 글로 맞춰 둔다.
const DEFAULT_GREETING = '안녕하세요. 중고거래 피해 대응 길잡이예요. 피해 상황을 들려주시면 먼저 가야 할 기관과 낼 증거 정리표를 만들어 드려요.';

function start() {
  const intro = document.createTextNode(`${DEFAULT_GREETING}\n`);
  const hello = bot('');
  hello.append(intro);
  fetch('/api/persona').then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (d?.greeting && d.greeting !== DEFAULT_GREETING) intro.textContent = `${d.greeting}\n`;
  }).catch(() => { /* 기본 문구를 그대로 둔다 */ });
  hello.append(
    el('span', { class: 'warn' }, '길잡이는 기관에 대신 접수하지 않아요. 정리표를 들고 직접 신고·신청하셔야 해요.'),
    el('b', {}, '글로 쓰기 어려우시면 아래 「버튼으로 답할게요」를 눌러 주세요.'));
  // 이 버튼은 언제나 누를 수 있다. 누르면 버튼 질문을 처음부터 다시 시작한다
  const startBtn = el('button', { class: 'chip start', type: 'button', onclick: () => startButtonFlow() }, '버튼으로 답할게요');
  log.append(el('div', { class: 'choices' }, startBtn));
  // 자주 겪는 상황: 누르면 그 상황을 이미 고른 채로 버튼 질문을 이어간다
  const common = [
    ['돈은 보냈는데 물건이 안 와요', { receipt: '못 받음' }],
    ['받은 물건이 설명과 달라요', { receipt: '설명과 상태가 다름' }],
    ['쿠폰·상품권이 안 돼요', { receipt: '쿠폰·번호가 이미 사용됨·없음', product: '쿠폰·상품권·티켓' }],
  ];
  // 산 물건의 종류로 시작하기: 고른 종류는 이미 안 것으로 보고 다시 묻지 않는다
  const byProduct = [
    ['전자기기(휴대폰·이어폰·노트북 등)', '전자기기'], ['의류·잡화', '의류·잡화'], ['대형가전·가구', '대형가전·가구'],
    ['쿠폰·상품권·티켓', '쿠폰·상품권·티켓'], ['식품', '식품'], ['기타(직접 쓰기)', '기타'], ['잘 모르겠어요', '모름'],
  ];
  log.append(el('p', { class: 'start-label' }, '자주 겪는 상황이라면 눌러 주세요'));
  log.append(el('div', { class: 'choices start-common' }, common.map(([label, preset]) => el('button', { class: 'chip', type: 'button', onclick: () => startButtonFlow({ label, preset }) }, label))));
  log.append(el('p', { class: 'start-label' }, '무엇을 사셨나요?'));
  const productRow = el('div', { class: 'choices start-common' }, byProduct.map(([label, value]) => el('button', { class: 'chip', type: 'button', onclick: () => startButtonFlow({ label, preset: { product: value } }) }, label)));
  log.append(productRow);
  // 마지막 칩 줄과 입력창 사이를 16px 이상 띄운다(입력창이 화면 아래에 겹쳐 떠 있어서 칩이 입력창에 닿아 보이지 않게)
  requestAnimationFrame(() => {
    const over = productRow.getBoundingClientRect().bottom + 16 - $('.composer-wrap').getBoundingClientRect().top;
    if (over > 0) window.scrollBy(0, over);
  });
}

function startButtonFlow(pick) {
  // 아직 안 누른 이전 질문 버튼은 닫아 두고(헷갈리지 않게), 사실 칸을 비운 뒤 처음부터 묻는다
  log.querySelectorAll('.choices button:not(.start), .understood button, .understood select').forEach((b) => (b.disabled = true));
  const crisis = state.facts.crisis;
  state.facts = Object.fromEntries(Object.keys(FIELDS).map((k) => [k, k === 'crisis' ? crisis : '모름']));
  state.trade = emptyTrade();
  state.asked = new Set(); state.pending = null; state.result = null; state.aiNote = ''; state.confirmed = false; state.hist = []; resetPhotos(); setStage(1, { reset: true });
  state.buttonMode = true;
  $('#suggest').replaceChildren(); $('#suggest').hidden = true; $('#input').placeholder = PLACEHOLDER_START; $('#input').rows = 2;
  if (pick?.preset) {
    // 자주 겪는 상황: 중고거래 피해로 보고, 고른 상황의 값을 미리 채운 뒤 아직 모르는 칸만 묻는다
    state.facts.situation = '중고거래 피해';
    Object.assign(state.facts, pick.preset);
    state.asked.add('situation');
  }
  renderLedger();
  user(pick?.label || '버튼으로 답할게요');
  next();
}

$('#composer').addEventListener('submit', async (e) => {
  e.preventDefault();
  const t = $('#input').value.trim();
  if (!t || state.busy) return;
  $('#input').value = '';
  state.busy = true; $('#sendBtn').disabled = true;
  try { await onText(t); } finally { state.busy = false; $('#sendBtn').disabled = false; }
});
// 입력 글자 수: 900자부터 「N / 1000자」를 보여 주고, 넘치면 나눠서 보내 달라고 알린다(읽어 주는 알림 영역이 아니므로 aria-live 를 쓰지 않는다)
const MAX_CHARS = 1000;
function showCharCount(extra = '') {
  const n = $('#input').value.length;
  const box = $('#charCount');
  if (n < 900 && !extra) { box.hidden = true; return; }
  box.textContent = `${n} / ${MAX_CHARS}자${n >= MAX_CHARS || extra ? ' — 나머지는 나눠서 보내 주세요.' : ''}`;
  box.hidden = false;
}
$('#input').addEventListener('input', () => showCharCount());
$('#input').addEventListener('paste', (e) => {
  const t = $('#input');
  const add = (e.clipboardData?.getData('text') || '').length;
  const sel = t.selectionEnd - t.selectionStart;
  if (t.value.length - sel + add > MAX_CHARS) setTimeout(() => showCharCount('over'), 0); // 붙여 넣은 글이 넘쳐서 브라우저가 앞부분만 넣은 경우
});
$('#composer').addEventListener('submit', () => setTimeout(() => showCharCount(), 0));
$('#input').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#composer').requestSubmit(); }
});

// 큰 글씨 — 화면 전체를 1.2배로. 이 기기에서만 기억한다(피해 내용은 저장하지 않음)
function setLarge(on) {
  document.documentElement.classList.toggle('large', on);
  $('#textSize').setAttribute('aria-pressed', String(on));
  $('#textSize').textContent = on ? '보통 글씨' : '큰 글씨';
  try { localStorage.setItem('largeText', on ? '1' : '0'); } catch { /* 저장 못 해도 화면은 바뀜 */ }
}
$('#textSize').addEventListener('click', () => {
  const on = !document.documentElement.classList.contains('large');
  setLarge(on);
  toast(on ? '글씨를 크게 했어요' : '글씨를 원래 크기로 했어요');
});
try { if (localStorage.getItem('largeText') === '1') setLarge(true); } catch { /* 무시 */ }

// 전화 버튼(tel:) — 휴대폰은 바로 전화, PC(마우스 기기)는 걸 수 없으니 번호를 복사해 준다
const CANT_CALL = matchMedia('(hover: hover) and (pointer: fine)').matches;
document.addEventListener('click', async (e) => {
  const a = e.target.closest('a[href^="tel:"]');
  if (!a || !CANT_CALL) return;
  e.preventDefault();
  const raw = a.getAttribute('href').slice(4);
  const num = raw.length === 6 ? `${raw.slice(0, 3)}-${raw.slice(3)}` : raw; // 142235 → 142-235
  try { await navigator.clipboard.writeText(num); toast(`${num} 번호를 복사했어요. 휴대폰이나 전화기로 걸어 주세요`); }
  catch { toast(`☎ ${num} — 휴대폰이나 전화기로 걸어 주세요`); }
});

async function restoreSession(d) {
  state.facts = Object.fromEntries(Object.keys(FIELDS).map((k) => [k, FIELDS[k].values.includes(d.facts[k]) ? d.facts[k] : (k === 'crisis' ? '없음' : '모름')]));
  state.trade = { ...emptyTrade(), ...(d.trade || {}) };
  state.asked = new Set(d.asked || []); state.buttonMode = Boolean(d.buttonMode); state.confirmed = Boolean(d.confirmed); state.aiNote = d.aiNote || '';
  setStage(d.stage || 1, { reset: true, sheet: true });
  renderLedger();
  bot('새로고침했지만 하던 내용을 이어서 보여 드려요. 이 기기의 이 탭 안에만 잠시 보관되어 있던 내용이고, 탭을 닫으면 지워져요.');
  // 새로고침 뒤에는 109 안내를 다시 띄우지 않는다(위기 표현은 저장하지 않는다). 새 문장에 위기 표현이 나오면 그때 띄운다
  if (d.hasResult) {
    await classifyNow();
    if (applySheetValues(d.sheet)) {
      const note = el('p', { class: 'restore-note' }, '정리표 칸을 이어서 채워 두었어요. 계좌번호·전화번호는 안전을 위해 숫자를 가려 두었으니 다시 적어 주세요.');
      $('#photoInput')?.closest('.sheet')?.insertBefore(note, $('#photoInput').closest('.photo-box'));
    }
  } else next();
}

// 정리표를 적고 내려받지 않은 채 창을 닫거나 새로고침하면 브라우저 확인 창을 띄운다
// (브라우저 정책상 확인 창의 문구는 바꿀 수 없다)
window.addEventListener('beforeunload', (e) => {
  if (!state.unsaved) return;
  e.preventDefault();
  e.returnValue = '';
});

// 위쪽 고정 영역(머리줄·단계 띠)의 실제 높이를 CSS 변수로 알려 준다.
// 큰 글씨 모드(글자 크기 키움)나 좁은 화면에서 높이가 달라져도 그 아래 고정 요소·스크롤 여백이 어긋나지 않게 한다
function syncStickyVars() {
  const root = document.documentElement.style;
  const top = $('.top'), steps = $('#steps');
  if (top) root.setProperty('--top-h', `${top.getBoundingClientRect().height}px`);
  if (steps) root.setProperty('--steps-h', `${steps.getBoundingClientRect().height}px`);
}
if ('ResizeObserver' in window) { const ro = new ResizeObserver(syncStickyVars); ro.observe($('.top')); ro.observe($('#steps')); }
window.addEventListener('resize', syncStickyVars);
syncStickyVars();
document.fonts?.ready.then(syncStickyVars);

// 인쇄: 정리표 카드만 A4 로 나오게 한다(style.css 의 @media print). 입력칸이 접혀 있으면 값이 안 찍히므로 인쇄 직전에 펼치고, 끝나면 되돌린다
let foldedBefore = [];
window.addEventListener('beforeprint', () => { foldedBefore = [...document.querySelectorAll('.sheet-fold')].filter((d) => !d.open); foldedBefore.forEach((d) => (d.open = true)); });
window.addEventListener('afterprint', () => { foldedBefore.forEach((d) => (d.open = false)); foldedBefore = []; });

// 같은 탭에서 새로고침한 경우 하던 내용을 이어서 보여 준다(탭 안 임시 보관에서만 읽는다)
const saved = readStore();
if (saved) restoreSession(saved); else { renderLedger(); start(); }
