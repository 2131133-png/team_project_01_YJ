import { classify } from './_lib/rules.js';
import { guideFor, CRISIS_GUIDE, CENTER } from './_lib/guides.js';
import { resultKey, faqList } from './_lib/faq.js';
import { basisOf } from './_lib/chunks.js';
import { moneyGuide } from './_lib/money.js';

export default function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST 만 받아요' });
  const c = classify(req.body?.facts || {});
  const amount = Number(req.body?.amount);
  // 금액 안내는 범위 밖(착오송금·보이스피싱 등) 결과에는 붙이지 않는다
  const money = ['out', 'before', 'seller', 'noharm'].includes(c.result) ? null : moneyGuide(Number.isInteger(amount) ? amount : null);
  res.status(200).json({ ...c, guide: guideFor(c), crisisGuide: c.crisis ? CRISIS_GUIDE : null, center: CENTER, faq: faqList(resultKey(c)), money, basis: basisOf(guideFor(c).basis) });
}
