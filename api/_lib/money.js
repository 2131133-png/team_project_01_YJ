// 피해 금액에 따른 안내. 답변 자료(법제처 찾기쉬운 생활법령정보 「중고거래 피해 해결」 조각)에서 확인된 내용만 쓴다.
// 인지대 계산식: 민사소송 등 인지법 제2조(소송목적의 값별 인지액)·제7조(지급명령 10분의 1)를 법제처 현행 조문과 대조한 표만 쓴다.
import { SMALL_CLAIM_LIMIT, formatWon } from '../../public/shared/amount.js';

// 민사소송 등 인지법 제2조 ① 소송목적의 값(원) → 인지액 계산식. 계산한 금액은 끝수·최소액 규칙까지 원문으로 대조하지 못해 보여 주지 않고 계산식만 보여 준다
export function stampFormula(amount) {
  if (amount < 10_000_000) return '값 × 1만분의 50';
  if (amount < 100_000_000) return '값 × 1만분의 45 + 5천원';
  if (amount < 1_000_000_000) return '값 × 1만분의 40 + 5만 5천원';
  return '값 × 1만분의 35 + 55만 5천원';
}

export const MONEY_SOURCE = { name: '법제처 찾기쉬운 생활법령정보 · 중고거래 피해 해결, 민사소송 등 인지법 제2조·제7조', checked: '2026-12-04' };

export function moneyGuide(amount) {
  if (!Number.isInteger(amount) || amount <= 0 || amount > 1e12) return null;
  const small = amount <= SMALL_CLAIM_LIMIT;
  const lines = [];
  if (small) {
    lines.push(`적어 주신 금액(${formatWon(amount)})이 3,000만 원 이하라면 지급명령이나 소액사건심판처럼 일반 재판보다 간소하고 신속한 절차를 알아볼 수 있어요.`);
    lines.push('지급명령은 이유가 있다고 인정되면 변론 없이 상대에게 돈을 내라고 명하는 재판이고, 이의신청이 없으면 확정판결과 같은 효력이 인정돼요. 소액사건심판은 3,000만 원을 넘지 않는 금전 청구를 빠르고 간편하게 처리하는 제도예요.');
  } else {
    lines.push(`적어 주신 금액(${formatWon(amount)})이 3,000만 원을 넘으면 소액사건심판 대상이 아니에요. 어떤 절차가 맞는지는 대한법률구조공단(☎132)에서 확인해 보세요.`);
    lines.push('금액이 클수록 입금 내역과 대화 캡처를 더 꼼꼼히 모아 두세요.');
  }
  const formula = stampFormula(amount);
  lines.push(`소송을 내면 인지대(소송 비용)는 청구 금액에 따라 정해져요. 민사소송 등 인지법 제2조에 따르면 이 금액 구간의 인지액은 「${formula}」이고, 지급명령 신청서는 그 10분의 1(제7조)이에요. 실제 납부 금액은 끝수 처리 등으로 다를 수 있으니 정확한 금액은 법원이나 대한법률구조공단(☎132)에서 확인하세요.`);
  return { amount, small, stampFormula: formula, lines, source: MONEY_SOURCE, notice: '※ 법적 판단이 아니라 안내예요.' };
}
