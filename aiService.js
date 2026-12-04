/* ============================================================================
 * Milli-Log v2.3.2 — aiService.js
 * Priority: 1) Personal API Key (localStorage) -> 2) Shared /api/ai -> 3) Local Rule
 * Supports User Feedback Re-planning, Custom Fitness Goals, Persistent Pacing
 * Preferences & Security Filter.
 * ============================================================================ */
(function (global) {
  'use strict';

  const API_KEY_STORAGE = 'milli_log_gemini_api_key';
  const SERVER_ENDPOINT = './api/ai';

  const SECURITY_KEYWORDS = [
    '사단', '여단', '연대', '대대', '중대', '소대', '군단', '사령부',
    '유격', '혹한기', 'KCTC', '전술훈련', '작전', '경계작전', '당직사관',
    '위병소', '초소', 'GOP', 'GP', 'DMZ', '탄약고', '무기고', '총기번호',
    '주둔지', '행군로', '좌표', '비문', '암호', '기밀', '지휘통제실',
    '상황실', '대기태세', '진돗개', '데프콘'
  ];

  let serverAiEnabled = false;
  let serverChecked = false;

  function checkSecurity(text) {
    if (!text || typeof text !== 'string') return { safe: true, matches: [] };
    const normalized = text.toUpperCase();
    const matches = [];
    for (const kw of SECURITY_KEYWORDS) {
      if (normalized.includes(kw.toUpperCase())) {
        matches.push(kw);
      }
    }
    return { safe: matches.length === 0, matches };
  }

  function sanitizeText(text) {
    if (!text || typeof text !== 'string') return '';
    const res = checkSecurity(text);
    return res.safe ? text.trim() : '';
  }

  function getApiKey() {
    try {
      return (localStorage.getItem(API_KEY_STORAGE) || '').trim();
    } catch (e) {
      return '';
    }
  }

  function setApiKey(key) {
    try {
      const cleaned = (key || '').trim();
      if (!cleaned) {
        localStorage.removeItem(API_KEY_STORAGE);
      } else {
        localStorage.setItem(API_KEY_STORAGE, cleaned);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function hasPersonalKey() {
    return getApiKey().length > 10;
  }

  function isServerAvailable() {
    return serverAiEnabled;
  }

  function hasApiKey() {
    return hasPersonalKey() || serverAiEnabled;
  }

  function getModeInfo() {
    if (hasPersonalKey()) {
      return { active: true, mode: 'personal', statusText: '개인 API 키 연결됨' };
    }
    if (serverAiEnabled) {
      return { active: true, mode: 'shared', statusText: '서버 AI 연결됨' };
    }
    return { active: false, mode: 'local', statusText: '로컬 규칙 모드' };
  }

  async function probeServerStatus() {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const resp = await fetch(SERVER_ENDPOINT, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal
      });
      clearTimeout(timer);
      if (resp.ok) {
        const data = await resp.json().catch(() => ({}));
        serverAiEnabled = Boolean(data && data.enabled);
      } else {
        serverAiEnabled = false;
      }
    } catch (e) {
      serverAiEnabled = false;
    }
    serverChecked = true;
    return serverAiEnabled;
  }

  async function callViaServer(prompt, { expectJson = false, temperature = 0.55 } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
    try {
      const resp = await fetch(SERVER_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, expectJson, temperature }),
        signal: controller.signal
      });
      clearTimeout(timer);

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.message || data.error || `HTTP ${resp.status}`);
      }
      if (!data.text) throw new Error('EMPTY_SERVER_RESPONSE');
      serverAiEnabled = true;
      return { text: data.text, model: data.model || 'gemini', via: 'server' };
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') throw new Error('TIMEOUT');
      throw err;
    }
  }

  async function callDirectGemini(prompt, { expectJson = false, temperature = 0.55 } = {}) {
    const apiKey = getApiKey();
    if (!apiKey) throw new Error('NO_API_KEY');

    const models = ['gemini-2.5-flash', 'gemini-flash-latest'];
    let lastError = null;

    for (const model of models) {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 16000);

      try {
        const body = {
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            temperature,
            maxOutputTokens: 900
          }
        };
        if (expectJson) {
          body.generationConfig.responseMimeType = 'application/json';
        }

        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (!resp.ok) {
          const errData = await resp.json().catch(() => ({}));
          const msg = errData?.error?.message || `HTTP ${resp.status}`;
          if (resp.status === 404) {
            lastError = new Error(msg);
            continue;
          }
          throw new Error(msg);
        }

        const data = await resp.json();
        const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
        if (!text) throw new Error('EMPTY_RESPONSE');
        return { text, model, via: 'personal' };
      } catch (err) {
        clearTimeout(timeoutId);
        lastError = err;
        if (err.name === 'AbortError') throw new Error('TIMEOUT');
      }
    }
    throw lastError || new Error('GEMINI_FAILED');
  }

  async function callGemini(prompt, opts = {}) {
    const secCheck = checkSecurity(prompt);
    if (!secCheck.safe) {
      throw new Error('SECURITY_BLOCK:' + secCheck.matches.join(', '));
    }

    if (hasPersonalKey()) {
      return await callDirectGemini(prompt, opts);
    }

    if (!serverChecked) {
      await probeServerStatus();
    }
    if (serverAiEnabled) {
      return await callViaServer(prompt, opts);
    }

    throw new Error('NO_AI_BACKEND');
  }

  async function testConnection() {
    const prompt = '개인 일정 관리 비서 연결 확인입니다. 감성적 비유나 과장 없이 담백한 한국어 확인 메시지 한 문장(20자 이내)만 출력하세요.';
    if (!hasPersonalKey()) {
      await probeServerStatus();
    }
    return await callGemini(prompt, { expectJson: false, temperature: 0.4 });
  }

  function formatTimeAdd(startHour, startMin, addMins) {
    const total = startHour * 60 + startMin + addMins;
    const h = Math.floor(total / 60) % 24;
    const m = total % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function parseStartTime(startTime, isWeekend) {
    if (typeof startTime === 'string' && /^\d{1,2}:\d{2}$/.test(startTime.trim())) {
      const [h, m] = startTime.trim().split(':').map(Number);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return { h, m };
    }
    return isWeekend ? { h: 9, m: 0 } : { h: 18, m: 0 };
  }

  function buildRuleBasedRoutine({ hours, condition, activeThemes, state, isWeekend, startTime, feedbackNote = '' }) {
    const totalMins = Math.max(30, Math.round(hours * 60));
    const themes = activeThemes.length > 0 ? activeThemes : ['fitness', 'reading'];
    const { h: startH, m: startM } = parseStartTime(startTime, isWeekend);
    const maxBlock = condition === 'high' ? 50 : condition === 'mid' ? 40 : 30;
    const breakMin = condition === 'low' ? 15 : 10;

    const currentBook = (state.reading.books || []).find(b => !b.completed) || (state.reading.books || [])[0];
    const currentLearn = (state.learning.items || []).find(i => i.current < i.total) || (state.learning.items || [])[0];
    const firstGoal = (state.discharge.goals || []).find(g => (g.milestones || []).some(m => !m.done)) || (state.discharge.goals || [])[0];
    const nextMilestone = firstGoal ? (firstGoal.milestones || []).find(m => !m.done) : null;
    const firstCustomFit = (state.fitness.customGoals || [])[0];

    const getTitleForMins = (themeKey, mins) => {
      if (themeKey === 'fitness') {
        if (condition === 'low') return `스트레칭 및 코어 ${mins}분`;
        if (state.fitness.mode === 'custom' && firstCustomFit) {
          return `${firstCustomFit.title} 훈련 ${mins}분`;
        }
        return state.fitness.mode === 'big3' ? `웨이트 트레이닝 ${mins}분` : `팔굽·윗몸·러닝 ${mins}분`;
      }
      if (themeKey === 'reading') {
        const estPages = Math.max(10, Math.round((mins / 30) * 18));
        return currentBook ? `『${currentBook.title}』 ${estPages}쪽 독서` : `독서 ${estPages}쪽 및 핵심 메모`;
      }
      if (themeKey === 'learning') {
        return currentLearn
          ? `${currentLearn.title} (${Math.min(currentLearn.total, currentLearn.current + 1)}${currentLearn.unit} 목표)`
          : '자격증·강의 진도 학습';
      }
      if (themeKey === 'finance') {
        return '월 저축 현황 및 지출 점검';
      }
      return nextMilestone ? `[${firstGoal.title}] ${nextMilestone.text}` : '전역 준비 마일스톤 점검';
    };

    const blocks = [];
    let remaining = totalMins;
    let offset = 0;
    let idx = 0;

    while (remaining >= 20 && blocks.length < 5) {
      const themeKey = themes[idx % themes.length];
      const alloc = Math.min(maxBlock, remaining >= maxBlock + 20 ? maxBlock : remaining);
      const timeLabel = `${formatTimeAdd(startH, startM, offset)}~${formatTimeAdd(startH, startM, offset + alloc)}`;
      blocks.push({
        id: 'tb_' + Date.now() + '_' + idx,
        theme: themeKey,
        title: getTitleForMins(themeKey, alloc),
        minutes: alloc,
        timeLabel,
        done: false
      });
      offset += alloc + breakMin;
      remaining -= alloc;
      idx++;
      if (idx >= themes.length && remaining < 30) break;
    }

    const condLabel = condition === 'high' ? '컨디션 좋음 기준으로 밀도 있게' : condition === 'mid' ? '보통 페이스 기준으로' : '피로도를 고려해 가볍게';
    return {
      source: 'rule',
      coachNote: feedbackNote
        ? `요청사항을 반영해 ${hours}시간 일정을 다시 배분했습니다.`
        : `${condLabel} ${hours}시간 일정을 배분했습니다.`,
      blocks
    };
  }

  async function generateSmartRoutine({
    hours,
    condition,
    activeThemes,
    state,
    isWeekend,
    startTime,
    recentReflections,
    currentBlocks = [],
    feedbackNote = '',
    savedPreferences = []
  }) {
    const fallback = () => buildRuleBasedRoutine({ hours, condition, activeThemes, state, isWeekend, startTime, feedbackNote });
    if (!hasPersonalKey() && !serverChecked) {
      await probeServerStatus();
    }
    if (!hasApiKey()) return fallback();

    const safeBook = (state.reading.books || []).find(b => !b.completed);
    const safeLearn = (state.learning.items || []).find(i => i.current < i.total);
    const safeGoal = (state.discharge.goals || []).find(g => (g.milestones || []).some(m => !m.done));
    const safeMilestone = safeGoal ? (safeGoal.milestones || []).find(m => !m.done) : null;
    const customFitSummary = (state.fitness.customGoals || [])
      .slice(0, 3)
      .map(g => `${sanitizeText(g.title)}(${g.current}/${g.target}${sanitizeText(g.unit)})`)
      .filter(Boolean)
      .join(', ');

    const cleanReflections = (recentReflections || [])
      .map(r => ({ date: r.date, text: sanitizeText(r.text) }))
      .filter(r => r.text.length > 0)
      .slice(0, 4);

    const cleanPrefs = (savedPreferences || [])
      .map(p => sanitizeText(p))
      .filter(Boolean)
      .slice(-5);

    const cleanFeedback = sanitizeText(feedbackNote);

    const themeNames = {
      fitness: '체력',
      reading: '독서',
      learning: '학습',
      finance: '재테크',
      discharge: '전역준비'
    };

    const selectedKeys = activeThemes.length > 0 ? activeThemes : ['fitness', 'reading'];
    const { h: startH, m: startM } = parseStartTime(startTime, isWeekend);
    const startLabel = `${String(startH).padStart(2, '0')}:${String(startM).padStart(2, '0')}`;
    const totalMins = Math.round(hours * 60);

    const existingPlanText = Array.isArray(currentBlocks) && currentBlocks.length > 0
      ? currentBlocks.map(b => `- [${themeNames[b.theme] || b.theme}] ${sanitizeText(b.title)} (${b.minutes}분)`).join('\n')
      : '없음';

    const fitModeInfo = state.fitness.mode === 'custom'
      ? `자유 체력 목표: ${customFitSummary || '없음'}`
      : state.fitness.mode === 'big3'
        ? `3대 중량 (합계 ${state.fitness.bench + state.fitness.squat + state.fitness.deadlift}/${state.fitness.targetBig3}kg)`
        : '군 체력검정 (팔굽·윗몸·3km)';

    const prompt = `당신은 담백하고 현실적인 개인 일정·성장 비서입니다.
사용자의 오늘 가용 시간, 컨디션, 목표, 그리고 사용자 피드백을 바탕으로 실행 가능한 개인정비 타임블록을 JSON으로 작성하세요.
감성적 비유, 별빛·행군 같은 수식어, 과장된 칭찬은 절대 사용하지 마세요.

[현실적 분량·시간 산정 기준]
- 독서: 성인 평균 독서 속도(30분당 15~20쪽, 1시간당 35~40쪽)에 맞춰 현실적인 분량과 시간을 배정하세요. 20쪽에 60분처럼 과도하게 느리게 잡지 마세요.
- 재테크 점검: 단순 자산·지출 점검은 15~25분이면 충분합니다.
- 체력·학습: 가용 시간 내에서 집중력이 유지되는 30~60분 단위로 배분하세요.

[조건]
- 오늘 가용 시간: 총 ${totalMins}분 (${isWeekend ? '주말' : '주중'}, 시작 기준 ${startLabel})
- 컨디션: ${condition === 'high' ? '좋음' : condition === 'mid' ? '보통' : '피곤함'}
- 선택 항목: ${selectedKeys.map(k => `${k}(${themeNames[k]})`).join(', ')}
- 체력 목표: ${fitModeInfo}
- 현재 독서: ${safeBook ? sanitizeText(safeBook.title) + ` (${safeBook.currentPage}/${safeBook.totalPages}p)` : '없음'}
- 현재 학습: ${safeLearn ? sanitizeText(safeLearn.title) + ` (${safeLearn.current}/${safeLearn.total}${sanitizeText(safeLearn.unit)})` : '없음'}
- 전역 준비 다음 단계: ${safeMilestone ? sanitizeText(safeGoal.title) + ' - ' + sanitizeText(safeMilestone.text) : '없음'}
- 최근 한 줄 기록: ${cleanReflections.length ? cleanReflections.map(r => `[${r.date}] ${r.text}`).join(' / ') : '없음'}
- 누적된 사용자 시간·분량 성향: ${cleanPrefs.length ? cleanPrefs.join(' / ') : '없음'}
${cleanFeedback ? `
[기존 배분안]
${existingPlanText}

[사용자 수정 피드백 — 최우선 반영]
"${cleanFeedback}"
위 피드백에서 지적한 시간·분량·항목 구성을 정확히 수정하여 새 타임블록을 작성하세요.` : ''}

[출력 JSON 형식]
{
  "coachNote": "배분 또는 수정 반영 기준을 설명하는 담백한 한 문장 (48자 이내)",
  "blocks": [
    {
      "theme": "fitness|reading|learning|finance|discharge 중 선택된 키만 사용",
      "title": "구체적인 실행 항목명과 분량 (26자 이내)",
      "minutes": 30
    }
  ]
}
규칙: blocks는 2~5개, minutes 총합은 ${totalMins}분 이하로 맞추세요.`;

    try {
      const res = await callGemini(prompt, { expectJson: true, temperature: 0.5 });
      const cleanedJson = res.text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleanedJson);
      if (!parsed || !Array.isArray(parsed.blocks) || parsed.blocks.length === 0) {
        return fallback();
      }

      let offset = 0;
      const breakMin = condition === 'low' ? 15 : 10;
      const validThemes = new Set(['fitness', 'reading', 'learning', 'finance', 'discharge']);

      const blocks = parsed.blocks.slice(0, 5).map((b, i) => {
        const mins = Math.max(15, Math.min(120, parseInt(b.minutes, 10) || 30));
        const theme = validThemes.has(b.theme) ? b.theme : selectedKeys[i % selectedKeys.length];
        const title = sanitizeText(String(b.title || '개인정비 루틴')) || '개인정비 항목';
        const timeLabel = `${formatTimeAdd(startH, startM, offset)}~${formatTimeAdd(startH, startM, offset + mins)}`;
        offset += mins + breakMin;
        return {
          id: 'tb_ai_' + Date.now() + '_' + i,
          theme,
          title,
          minutes: mins,
          timeLabel,
          done: false
        };
      });

      return {
        source: 'gemini',
        via: res.via,
        model: res.model,
        coachNote: sanitizeText(parsed.coachNote) || (cleanFeedback ? '피드백을 반영해 일정을 다시 조정했습니다.' : '오늘 컨디션과 목표 진도에 맞춰 일정을 배분했습니다.'),
        blocks
      };
    } catch (err) {
      const fb = fallback();
      fb.fallbackReason = err.message;
      return fb;
    }
  }

  function buildRuleWeeklyReport({ stats, themeProgress }) {
    const entries = Object.entries(themeProgress);
    entries.sort((a, b) => a[1] - b[1]);
    const lowest = entries[0];
    const highest = entries[entries.length - 1];
    const labels = {
      fitness: '체력',
      reading: '독서',
      learning: '학습',
      finance: '재테크',
      discharge: '전역 준비'
    };
    const hoursStr = (stats.weekMinutes / 60).toFixed(1);
    return {
      source: 'rule',
      text: [
        `• 최근 7일 누적 시간: 총 ${hoursStr}시간 (${stats.activeDays}일 기록, 완료 ${stats.completedBlocks}건)`,
        `• 가장 앞서가는 항목: ${labels[highest[0]]} (${Math.round(highest[1])}%)`,
        `• 보완이 필요한 항목: ${labels[lowest[0]]} (${Math.round(lowest[1])}%) — 하루 25분씩 배분해 균형을 맞춰보세요.`
      ].join('\n')
    };
  }

  async function generateWeeklyReport({ stats, themeProgress, recentReflections }) {
    const fallback = () => buildRuleWeeklyReport({ stats, themeProgress });
    if (!hasPersonalKey() && !serverChecked) {
      await probeServerStatus();
    }
    if (!hasApiKey()) return fallback();

    const cleanReflections = (recentReflections || [])
      .map(r => ({ date: r.date, text: sanitizeText(r.text) }))
      .filter(r => r.text.length > 0)
      .slice(0, 7);

    const prompt = `당신은 담백하고 실용적인 개인 성장 분석 비서입니다.
아래 최근 7일 통계와 기록을 바탕으로 간결한 주간 요약 리포트를 한국어로 작성하세요.
감성적 비유, 오글거리는 표현, 이모지는 절대 사용하지 마세요.

[최근 7일 데이터]
- 누적 투자 시간: ${(stats.weekMinutes / 60).toFixed(1)}시간 (활동일 ${stats.activeDays}/7일, 완료 항목 ${stats.completedBlocks}개)
- 5대 항목 달성률: 체력 ${Math.round(themeProgress.fitness)}%, 독서 ${Math.round(themeProgress.reading)}%, 학습 ${Math.round(themeProgress.learning)}%, 재테크 ${Math.round(themeProgress.finance)}%, 전역 준비 ${Math.round(themeProgress.discharge)}%
- 최근 한 줄 기록: ${cleanReflections.length ? cleanReflections.map(r => `[${r.date}] ${r.text}`).join(' | ') : '없음'}

[작성 규칙]
- 마크다운 제목(#) 없이 불릿(•) 3줄 + 다음 주 실행 제안 1줄, 총 4줄로 작성
- 간결하고 객관적인 동료·코치 톤
- 전체 240자 이내`;

    try {
      const res = await callGemini(prompt, { expectJson: false, temperature: 0.6 });
      return {
        source: 'gemini',
        via: res.via,
        model: res.model,
        text: res.text.trim()
      };
    } catch (err) {
      const fb = fallback();
      fb.fallbackReason = err.message;
      return fb;
    }
  }

  global.MilliAI = {
    SECURITY_KEYWORDS,
    checkSecurity,
    sanitizeText,
    getApiKey,
    setApiKey,
    hasApiKey,
    hasPersonalKey,
    isServerAvailable,
    getModeInfo,
    probeServerStatus,
    testConnection,
    generateSmartRoutine,
    generateWeeklyReport
  };
})(window);
