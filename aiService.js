/* ============================================================================
 * Milli-Log v2.0 — aiService.js
 * Dual Military Security Filter + Real Gemini API Integration (with Rule Fallback)
 * ============================================================================ */
(function (global) {
  'use strict';

  const API_KEY_STORAGE = 'milli_log_gemini_api_key';

  // 군사 보안 민감 키워드 목록 (입력 단계 + AI 외부 전송 직전 이중 검증)
  const SECURITY_KEYWORDS = [
    '사단', '여단', '연대', '대대', '중대', '소대', '분대', '군단', '사령부',
    '훈련', '유격', '혹한기', 'KCTC', '전술', '작전', '경계', '근무', '당직',
    '불침번', '위병소', '초소', 'GOP', 'GP', 'DMZ', '탄약', '총기', '화기',
    '무기', 'K2', 'K1', 'K3', '포병', '주둔지', '부대', '간부', '중대장',
    '대대장', '소대장', '행군로', '좌표', '비문', '암호', '기밀', '지휘통제실',
    '상황실', '출동', '대기태세', '진돗개', '데프콘', '탄약고', '무기고'
  ];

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

  function hasApiKey() {
    return getApiKey().length > 10;
  }

  async function callGemini(prompt, { expectJson = false, temperature = 0.7 } = {}) {
    const apiKey = getApiKey();
    if (!apiKey) {
      throw new Error('NO_API_KEY');
    }

    // [이중 보안 필터] 외부 전송 직전 전체 페이로드 재검증
    const secCheck = checkSecurity(prompt);
    if (!secCheck.safe) {
      throw new Error('SECURITY_BLOCK:' + secCheck.matches.join(', '));
    }

    const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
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
        return { text, model };
      } catch (err) {
        clearTimeout(timeoutId);
        lastError = err;
        if (err.name === 'AbortError') {
          throw new Error('TIMEOUT');
        }
      }
    }
    throw lastError || new Error('GEMINI_FAILED');
  }

  async function testConnection() {
    const prompt = '사용자의 자기계발 비서 연결 테스트입니다. 별빛처럼 짧고 담백한 한국어 응원 한 문장(25자 이내)으로 답해주세요.';
    return await callGemini(prompt, { expectJson: false, temperature: 0.6 });
  }

  function formatTimeAdd(startHour, startMin, addMins) {
    const total = startHour * 60 + startMin + addMins;
    const h = Math.floor(total / 60) % 24;
    const m = total % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function buildRuleBasedRoutine({ hours, condition, activeThemes, state, isWeekend }) {
    const totalMins = Math.max(30, Math.round(hours * 60));
    const themes = activeThemes.length > 0 ? activeThemes : ['fitness', 'reading'];
    const startH = isWeekend ? 13 : 18;
    const maxBlock = condition === 'high' ? 60 : condition === 'mid' ? 45 : 30;
    const breakMin = condition === 'low' ? 15 : 10;

    const currentBook = (state.reading.books || []).find(b => !b.completed) || (state.reading.books || [])[0];
    const currentLearn = (state.learning.items || []).find(i => i.current < i.total) || (state.learning.items || [])[0];
    const firstGoal = (state.discharge.goals || []).find(g => (g.milestones || []).some(m => !m.done)) || (state.discharge.goals || [])[0];
    const nextMilestone = firstGoal ? (firstGoal.milestones || []).find(m => !m.done) : null;

    const templateMap = {
      fitness: condition === 'low'
        ? '가벼운 스트레칭 & 코어 20분'
        : (state.fitness.mode === 'big3' ? '웨이트 트레이닝 (3대 종목 집중)' : '체력검정 대비 팔굽·윗몸·러닝'),
      reading: currentBook
        ? `『${currentBook.title}』 집중 독서`
        : '인문·교양 독서 및 한 줄 서평',
      learning: currentLearn
        ? `${currentLearn.title} (${Math.min(currentLearn.total, currentLearn.current + 1)}${currentLearn.unit} 목표)`
        : '핵심 강의·교재 진도 학습',
      finance: '월 저축 점검 & 경제 뉴스 1편 스크랩',
      discharge: nextMilestone
        ? `[${firstGoal.title}] ${nextMilestone.text}`
        : '전역 준비 마일스톤 점검 및 정리'
    };

    const blocks = [];
    let remaining = totalMins;
    let offset = 0;
    let idx = 0;

    while (remaining >= 20 && blocks.length < 5) {
      const themeKey = themes[idx % themes.length];
      const alloc = Math.min(maxBlock, remaining >= maxBlock + 20 ? maxBlock : remaining);
      const timeLabel = `${formatTimeAdd(startH, 0, offset)}~${formatTimeAdd(startH, 0, offset + alloc)}`;
      blocks.push({
        id: 'tb_' + Date.now() + '_' + idx,
        theme: themeKey,
        title: templateMap[themeKey] || '개인정비 집중 루틴',
        minutes: alloc,
        timeLabel,
        done: false
      });
      offset += alloc + breakMin;
      remaining -= alloc;
      idx++;
      if (idx >= themes.length && remaining < 30) break;
    }

    const condLabel = condition === 'high' ? '컨디션 최상! 밀도 높게' : condition === 'mid' ? '안정적인 페이스로' : '피로 회복을 우선하며 가볍게';
    return {
      source: 'rule',
      coachNote: `${condLabel} ${hours}시간 개인정비 타임블록을 배분했습니다.`,
      blocks
    };
  }

  async function generateSmartRoutine({ hours, condition, activeThemes, state, isWeekend, recentReflections }) {
    const fallback = () => buildRuleBasedRoutine({ hours, condition, activeThemes, state, isWeekend });
    if (!hasApiKey()) return fallback();

    const safeBook = (state.reading.books || []).find(b => !b.completed);
    const safeLearn = (state.learning.items || []).find(i => i.current < i.total);
    const safeGoal = (state.discharge.goals || []).find(g => (g.milestones || []).some(m => !m.done));
    const safeMilestone = safeGoal ? (safeGoal.milestones || []).find(m => !m.done) : null;

    const cleanReflections = (recentReflections || [])
      .map(r => ({ date: r.date, text: sanitizeText(r.text) }))
      .filter(r => r.text.length > 0)
      .slice(0, 4);

    const themeNames = {
      fitness: '체력',
      reading: '독서',
      learning: '학습',
      finance: '재테크',
      discharge: '전역준비'
    };

    const selectedKeys = activeThemes.length > 0 ? activeThemes : ['fitness', 'reading'];
    const startH = isWeekend ? 13 : 18;
    const totalMins = Math.round(hours * 60);

    const prompt = `당신은 '밀리-로그' 개인 자기계발 시간관리 비서입니다.
사용자의 오늘 가용 자유시간과 컨디션, 진행 중인 목표, 최근 한 줄 회고를 바탕으로 가장 실행하기 좋은 개인정비 타임블록을 JSON으로 제안하세요.

[조건]
- 오늘 가용 시간: 총 ${totalMins}분 (${isWeekend ? '주말' : '주중'}, 시작 기준 ${String(startH).padStart(2, '0')}:00)
- 컨디션: ${condition === 'high' ? '상 (집중력 좋음)' : condition === 'mid' ? '중 (보통)' : '하 (피곤함, 가벼운 활동 권장)'}
- 활성 테마 키: ${selectedKeys.map(k => `${k}(${themeNames[k]})`).join(', ')}
- 현재 독서중: ${safeBook ? sanitizeText(safeBook.title) + ` (${safeBook.currentPage}/${safeBook.totalPages}p)` : '없음'}
- 현재 학습중: ${safeLearn ? sanitizeText(safeLearn.title) + ` (${safeLearn.current}/${safeLearn.total}${sanitizeText(safeLearn.unit)})` : '없음'}
- 전역준비 다음 마일스톤: ${safeMilestone ? sanitizeText(safeGoal.title) + ' - ' + sanitizeText(safeMilestone.text) : '없음'}
- 최근 한 줄 회고: ${cleanReflections.length ? cleanReflections.map(r => `[${r.date}] ${r.text}`).join(' / ') : '없음'}

[출력 JSON 스키마 - 반드시 아래 형식만 출력]
{
  "coachNote": "최근 회고와 컨디션을 반영한 따뜻한 한국어 코칭 한 문장 (55자 이내)",
  "blocks": [
    {
      "theme": "fitness|reading|learning|finance|discharge 중 선택된 키만 사용",
      "title": "구체적인 실행 항목명 (25자 이내)",
      "minutes": 40
    }
  ]
}
규칙: blocks는 2~4개, minutes 총합은 ${totalMins}분 이하로 맞추세요.`;

    try {
      const res = await callGemini(prompt, { expectJson: true, temperature: 0.65 });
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
        const title = sanitizeText(String(b.title || '개인정비 루틴')) || '개인정비 집중 루틴';
        const timeLabel = `${formatTimeAdd(startH, 0, offset)}~${formatTimeAdd(startH, 0, offset + mins)}`;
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
        model: res.model,
        coachNote: sanitizeText(parsed.coachNote) || 'Gemini AI가 오늘 컨디션에 맞춰 루틴을 설계했습니다.',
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
      fitness: '체력(아령)',
      reading: '독서(펼친 책)',
      learning: '학습(학사모)',
      finance: '재테크(다이아몬드)',
      discharge: '전역준비(종이비행기)'
    };
    const hoursStr = (stats.weekMinutes / 60).toFixed(1);
    return {
      source: 'rule',
      text: [
        `• 최근 7일 누적 정비: 총 ${hoursStr}시간 (${stats.activeDays}일 기록, 완료 블록 ${stats.completedBlocks}개)`,
        `• 가장 밝은 별자리: ${labels[highest[0]]} (${Math.round(highest[1])}%) — 꾸준한 페이스가 돋보입니다.`,
        `• 다음 주 추천 집중: ${labels[lowest[0]]} (${Math.round(lowest[1])}%)에 매일 25~30분씩 투자해 균형을 맞춰보세요.`
      ].join('\n')
    };
  }

  async function generateWeeklyReport({ stats, themeProgress, recentReflections }) {
    const fallback = () => buildRuleWeeklyReport({ stats, themeProgress });
    if (!hasApiKey()) return fallback();

    const cleanReflections = (recentReflections || [])
      .map(r => ({ date: r.date, text: sanitizeText(r.text) }))
      .filter(r => r.text.length > 0)
      .slice(0, 7);

    const prompt = `당신은 '밀리-로그' 개인 성장 코치입니다.
아래 사용자의 최근 7일 자기계발 통계와 한 줄 회고를 바탕으로 진정성 있고 담백한 주간 성장 리포트를 한국어로 작성하세요.

[최근 7일 데이터]
- 누적 투자 시간: ${(stats.weekMinutes / 60).toFixed(1)}시간 (활동일 ${stats.activeDays}/7일, 완료 타임블록 ${stats.completedBlocks}개)
- 5대 테마 달성률: 체력 ${Math.round(themeProgress.fitness)}%, 독서 ${Math.round(themeProgress.reading)}%, 학습 ${Math.round(themeProgress.learning)}%, 재테크 ${Math.round(themeProgress.finance)}%, 전역준비 ${Math.round(themeProgress.discharge)}%
- 최근 한 줄 회고: ${cleanReflections.length ? cleanReflections.map(r => `[${r.date}] ${r.text}`).join(' | ') : '아직 기록된 회고 없음'}

[작성 규칙]
- 마크다운 제목(#) 없이, 핵심 불릿(•) 3줄 + 마지막 따뜻한 한 줄 응원 총 4줄로 작성
- 과장되거나 오글거리는 말투 대신 든든한 동료 같은 담백한 톤
- 전체 260자 이내`;

    try {
      const res = await callGemini(prompt, { expectJson: false, temperature: 0.72 });
      return {
        source: 'gemini',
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
    testConnection,
    generateSmartRoutine,
    generateWeeklyReport
  };
})(window);
