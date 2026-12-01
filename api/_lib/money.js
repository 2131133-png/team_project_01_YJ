// 피해 금액에 따른 안내. 답변 자료(법제처 찾기쉬운 생활법령정보 「중고거래 피해 해결」 조각)에서 확인된 내용만 쓴다.
// 인지대 계산식은 법제처 현행 조문과 대조하지 못해 쓰지 않는다(금액에 따라 정해진다는 사실과 문의처만 안내).
import { SMALL_CLAIM_LIMIT, formatWon } from '../../public/shared/amount.js';

export const MONEY_SOURCE = { name: '법제처 찾기쉬운 생활법령정보 · 중고거래 피해 해결', checked: '2026-11-05' };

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
  lines.push('소송을 내면 인지대(소송 비용)는 청구 금액에 따라 정해져요. 구체적인 금액은 법원이나 대한법률구조공단(☎132)에서 확인하세요.');
  return { amount, small, lines, source: MONEY_SOURCE, notice: '※ 법적 판단이 아니라 안내예요.' };
}
