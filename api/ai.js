/* ============================================================================
 * Milli-Log v2.1 — api/ai.js (Fast Auto-Discovery + 13.5s Budget Fallback)
 * Prioritizes low-latency stable Flash-Lite/Flash models to prevent timeouts.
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

const MODELS_CACHE_TTL = 10 * 60 * 1000; // 10분 캐시
let cachedModels = [];
let cachedModelsAt = 0;
let cachedWorkingModel = null;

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

function parseVersionScore(name) {
  const m = name.match(/gemini-(\d+)(?:\.(\d+))?/i);
  if (!m) return 0;
  return parseInt(m[1], 10) * 100 + parseInt(m[2] || '0', 10);
}

async function discoverFastModels(apiKey) {
  if (cachedModels.length > 0 && Date.now() - cachedModelsAt < MODELS_CACHE_TTL) {
    return cachedModels;
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);

  try {
    const resp = await fetch(url, { method: 'GET', signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return cachedModels;

    const data = await resp.json();
    const list = Array.isArray(data?.models) ? data.models : [];

    const usable = list
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((name) => /^gemini-/i.test(name))
      .filter((name) => !/embedding|imagen|veo|tts|audio|live|aqa|bison|gecko|learnlm|robotics|computer-use|image|thinking|deep-research/i.test(name));

    // 빠르고 혼잡도가 낮은 안정판 Flash-Lite -> Flash 순으로 우선 정렬
    usable.sort((a, b) => {
      const aFlash = /flash/i.test(a) ? 1 : 0;
      const bFlash = /flash/i.test(b) ? 1 : 0;
      if (aFlash !== bFlash) return bFlash - aFlash;

      const aExp = /exp|preview/i.test(a) ? 1 : 0;
      const bExp = /exp|preview/i.test(b) ? 1 : 0;
      if (aExp !== bExp) return aExp - bExp;

      const aLite = /lite/i.test(a) ? 1 : 0;
      const bLite = /lite/i.test(b) ? 1 : 0;
      if (aLite !== bLite) return bLite - aLite;

      const aVer = parseVersionScore(a);
      const bVer = parseVersionScore(b);
      if (aVer !== bVer) return bVer - aVer;

      return a.length - b.length;
    });

    if (usable.length > 0) {
      cachedModels = usable;
      cachedModelsAt = Date.now();
    }
    return usable;
  } catch (e) {
    clearTimeout(timer);
    return cachedModels;
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();

  if (req.method === 'GET') {
    const enabled = apiKey.length > 10;
    if (req.query?.models === '1' && enabled) {
      const models = await discoverFastModels(apiKey);
      return res.status(200).json({ ok: true, enabled, models: models.slice(0, 8) });
    }
    return res.status(200).json({ ok: true, enabled });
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

  const reqStart = Date.now();
  const TOTAL_BUDGET_MS = 13500;

  const discovered = await discoverFastModels(apiKey);
  const candidates = Array.from(new Set([
    cachedWorkingModel,
    ...discovered,
    'gemini-flash-lite-latest',
    'gemini-flash-latest'
  ].filter(Boolean))).slice(0, 3);

  let lastStatus = 502;
  let lastMsg = 'GEMINI_FAILED';
  const attempts = [];

  for (const model of candidates) {
    const remaining = TOTAL_BUDGET_MS - (Date.now() - reqStart);
    if (remaining < 1800) break;

    const attemptTimeout = Math.min(5500, remaining);
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), attemptTimeout);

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
        attempts.push(`${model}:${upstream.status}`);

        const isRetryable =
          upstream.status === 404 ||
          upstream.status === 410 ||
          upstream.status === 429 ||
          upstream.status === 500 ||
          upstream.status === 503 ||
          /no longer available|not found|not supported|high demand|overloaded|unavailable/i.test(lastMsg);

        if (isRetryable) {
          if (cachedWorkingModel === model) cachedWorkingModel = null;
          continue;
        }
        return res.status(upstream.status).json({ error: `${lastMsg} (${model})` });
      }

      const data = await upstream.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      if (!text) {
        lastMsg = 'EMPTY_RESPONSE';
        attempts.push(`${model}:empty`);
        continue;
      }

      cachedWorkingModel = model;
      return res.status(200).json({ text, model, via: 'server' });
    } catch (err) {
      clearTimeout(timer);
      const isAbort = err.name === 'AbortError';
      lastMsg = isAbort ? 'TIMEOUT' : (err.message || 'FETCH_ERROR');
      attempts.push(`${model}:${isAbort ? 'timeout' : 'err'}`);
      if (cachedWorkingModel === model) cachedWorkingModel = null;
    }
  }

  return res.status(lastStatus).json({
    error: attempts.length ? `${lastMsg} [${attempts.join(', ')}]` : lastMsg
  });
};
