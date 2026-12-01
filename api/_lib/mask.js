// 계좌번호·전화번호·주민번호 모양은 AI 에 보내기 전에 가린다
export function mask(text) {
  return String(text)
    .replace(/\d{6}-?[1-4]\d{6}/g, '[가림]')
    .replace(/01[016789][- ]?\d{3,4}[- ]?\d{4}/g, '[전화번호]')
    .replace(/\d{2,6}(-\d{2,6}){1,3}/g, '[번호]')
    .replace(/\d{10,}/g, '[번호]');
}
