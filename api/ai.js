/* ============================================================================
 * Milli-Log v2.1 — api/ai.js (Vercel Serverless Proxy)
 * Keeps GEMINI_API_KEY hidden in Vercel Environment Variables so any visitor
 * can use real Gemini AI without entering their own API key.
 * ============================================================================ */

const SECURITY_KEYWORDS = [
  '사단', '여단', '연대', '대대', '중대', '소대', '분대', '군단', '사령부',
  '훈련', '유격', '혹한기', 'KCTC', '전술', '작전', '경계', '근무', '당직',
  '불침번', '위병소', '초소', 'GOP', 'GP', 'DMZ', '탄약', '총기', '화기',
  '무기', 'K2', 'K1', 'K3', '포병', '주둔지', '부대', '간부', '중대장',
  '대대장', '소대장', '행군로', '좌표', '비문', '암호', '기밀', '지휘통제실',
  '상황실', '출동', '대기태세', '진돗개', '데프콘', '탄약고', '무기고'
];

const rateMap = new Map();
const WINDOW_MS = 60 * 1000;
const MAX_REQ_PER_MIN = 8;

function checkRateLimit(ip) {
  const now = Date.now();
  const list = (rateMap.get(ip) || []).filter((ts) => now - ts < WINDOW_MS);
  if (list.length >= MAX_REQ_PER_MIN) {
    rateMap.set(ip, list);
    return false;
  }
  list.push(now);
  rateMap.set(ip, list);
  return true;
}

function checkSecurity(text) {
  if (!text || typeof text !== 'string') return { safe: true, matches: [] };
  const upper = text.toUpperCase();
  const matches = SECURITY_KEYWORDS.filter((kw) => upper.includes(kw.toUpperCase()));
  return { safe: matches.length === 0, matches };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();

  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      enabled: apiKey.length > 10
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  if (!apiKey) {
    return res.status(503).json({
      error: 'SERVER_KEY_NOT_CONFIGURED',
      message: 'Vercel 환경변수(GEMINI_API_KEY)가 아직 설정되지 않았습니다.'
    });
  }

  const fwd = req.headers['x-forwarded-for'];
  const clientIp = (Array.isArray(fwd) ? fwd[0] : (fwd || '')).split(',')[0].trim() || 'unknown';
  if (!checkRateLimit(clientIp)) {
    return res.status(429).json({
      error: 'RATE_LIMITED',
      message: '잠시 후 다시 시도해 주세요. (분당 요청 한도 초과)'
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (e) { body = {}; }
  }
  const prompt = String(body?.prompt || '').trim();
  const expectJson = Boolean(body?.expectJson);
  const temperature = typeof body?.temperature === 'number'
    ? Math.max(0, Math.min(1.2, body.temperature))
    : 0.7;

  if (!prompt || prompt.length > 3500) {
    return res.status(400).json({ error: 'INVALID_PROMPT' });
  }

  const sec = checkSecurity(prompt);
  if (!sec.safe) {
    return res.status(400).json({
      error: 'SECURITY_BLOCK',
      matches: sec.matches
    });
  }

  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  let lastStatus = 502;
  let lastMsg = 'GEMINI_FAILED';

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);

    try {
      const payload = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature,
          maxOutputTokens: 900
        }
      };
      if (expectJson) {
        payload.generationConfig.responseMimeType = 'application/json';
      }

      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      clearTimeout(timer);

      if (!upstream.ok) {
        const errJson = await upstream.json().catch(() => ({}));
        lastStatus = upstream.status;
        lastMsg = errJson?.error?.message || `HTTP ${upstream.status}`;
        if (upstream.status === 404) continue;
        return res.status(upstream.status).json({ error: lastMsg });
      }

      const data = await upstream.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      if (!text) {
        lastMsg = 'EMPTY_RESPONSE';
        continue;
      }
      return res.status(200).json({ text, model, via: 'server' });
    } catch (err) {
      clearTimeout(timer);
      lastMsg = err.name === 'AbortError' ? 'TIMEOUT' : (err.message || 'FETCH_ERROR');
    }
  }

  return res.status(lastStatus).json({ error: lastMsg });
};
