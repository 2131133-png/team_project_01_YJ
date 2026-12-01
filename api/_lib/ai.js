// AI 호출: CLAUDE_API_KEY 하나만 쓴다. 키 비어 있음 · 오류 · 시간 초과면 AI 없이(시연 값·상담 창구 안내로) 이어가고, 시도한 기록(tried)을 남긴다.
// 모델 이름은 고정(아래 CLAUDE_MODEL_SIMPLE·CLAUDE_MODEL_ANSWER). 다른 모델은 쓰지 않는다(404 면 모델 이름부터 의심).
import Anthropic from '@anthropic-ai/sdk';

const TIMEOUT_MS = 8000;

// Claude 모델은 두 가지만 쓴다(그 외 모델 금지). 키는 코드에 쓰지 않고 서버 환경변수 CLAUDE_API_KEY 로만 읽는다.
// - 글 정리(입력 문장에서 정해진 항목 값 고르기)는 분류·정해진 형식 응답이라 단순해서 Haiku.
export const CLAUDE_MODEL_SIMPLE = 'claude-haiku-5-5';
// - 안내 조각을 읽고 질문에 답하는 추가 질문 답변은 긴 문맥 이해와 판단이 필요해서 Sonnet.
export const CLAUDE_MODEL_ANSWER = 'claude-sonnet-5-5';

class AiError extends Error {
  constructor(reason, detail) { super(reason); this.reason = reason; this.detail = detail; }
}

function reasonFromStatus(status) {
  if (status === 401 || status === 403) return '승인 안 됨(키 확인)';
  if (status === 404) return '모델 이름 의심(404)';
  if (status === 429) return '사용량 초과';
  return `오류 ${status}`;
}

// ---------- Claude (공식 SDK) ----------
async function callClaude(system, user, opts = {}) {
  const apiKey = process.env.CLAUDE_API_KEY;
  if (!apiKey) throw new AiError('키 비어 있음');
  const client = new Anthropic({ apiKey, timeout: TIMEOUT_MS, maxRetries: 0 });
  try {
    const msg = await client.beta.messages.create({
      model: opts.claudeModel === CLAUDE_MODEL_ANSWER ? CLAUDE_MODEL_ANSWER : CLAUDE_MODEL_SIMPLE, // 이 두 모델만 허용
      max_tokens: 1024,
      output_config: { effort: 'low' },
      system,
      messages: [{ role: 'user', content: user }],
    });
    if (msg.stop_reason === 'refusal') throw new AiError('답변 거절(refusal)');
    return { text: msg.content.filter((b) => b.type === 'text').map((b) => b.text).join(''), model: msg.model };
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (e instanceof Anthropic.NotFoundError) { throw new AiError('모델 이름 의심(404)'); }
    if (e instanceof Anthropic.APIConnectionTimeoutError) throw new AiError('시간 초과');
    if (e instanceof Anthropic.APIError && e.status) throw new AiError(reasonFromStatus(e.status), e.message);
    throw new AiError('연결 실패', e.message);
  }
}

// 쓰는 모델은 위의 두 Claude 모델뿐이다(다른 회사·다른 모델로 넘어가지 않는다)
const PROVIDERS = [
  { name: 'Claude', env: 'CLAUDE_API_KEY', call: callClaude },
];

export function keyStatus() {
  return PROVIDERS.map((p) => ({ name: p.name, env: p.env, hasKey: Boolean(process.env[p.env]) }));
}

// 앞에서부터 차례로 시도. 성공하면 { text, provider, model, tried }, 모두 실패하면 { text:null, tried }
// opts.claudeModel: 쓸 모델(CLAUDE_MODEL_SIMPLE 기본 · CLAUDE_MODEL_ANSWER)
export async function askAi(system, user, opts = {}) {
  const tried = [];
  for (const p of PROVIDERS) {
    try {
      const r = await p.call(system, user, opts);
      if (!r.text) throw new AiError('빈 응답');
      tried.push({ name: p.name, ok: true });
      return { ...r, provider: p.name, tried };
    } catch (e) {
      const reason = e.reason || '오류';
      if (reason.includes('404')) console.warn(`[ai] ${p.name} 404 — 모델 이름부터 확인하세요`);
      tried.push({ name: p.name, ok: false, reason });
    }
  }
  return { text: null, provider: null, tried };
}
