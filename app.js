/* ============================================================================
 * Milli-Log v2.3.2 — app.js
 * Commercial-Grade State Management, Concept Intro, Theme-Guided Onboarding,
 * Fitness Growth Graph & Custom Goals, Reading Target & Completed Collapse,
 * Long-Press Drag-to-Reorder Discharge Goals, AI Feedback & Auto-Savings.
 * ============================================================================ */
(function (global) {
  'use strict';

  const APP_VERSION = '2.3.2';
  const STORAGE_KEY = 'milli_log_state_v2';

  const INTRO_QUOTES = [
    { en: 'Same road, different stride.', ko: '같은 길이라도, 다른 발걸음으로.' },
    { en: 'Your shining days shall gather into a Milky Way.', ko: '너의 반짝이는 하루가 모여 은하수가 되리라.' },
    { en: 'Every step in the dark brings you closer to the dawn.', ko: '어둠 속의 모든 걸음이 너를 여명으로 이끈다.' },
    { en: 'Per aspera ad astra.', ko: '고난을 넘어 별을 향해.' },
    { en: 'Nulla dies sine linea.', ko: '단 하루도 기록 없이 흘려보내지 마라.' },
    { en: 'Non quam diu, sed quam bene.', ko: '얼마나 오래가 아니라, 얼마나 잘.' }
  ];

  const THEME_META = {
    fitness:   { label: '체력',      short: '체력' },
    reading:   { label: '독서',      short: '독서' },
    learning:  { label: '학습',      short: '학습' },
    finance:   { label: '재테크',    short: '재테크' },
    discharge: { label: '전역 준비', short: '전역준비' }
  };

  const THEME_HINTS = {
    fitness:   '군 체력등급(팔굽·윗몸·3km), 3대 중량 및 자유 체력 목표·성장 추이 관리',
    reading:   '병렬 독서 진도, 목표 권수 및 완독 도서 별점·한 줄 서평 기록',
    learning:  '자격증·강의 진도 및 시험일 D-Day 관리',
    finance:   '군적금·월 기본 자동저축 정산 및 목표 금액 추적',
    discharge: '전역 후 진로·취업·휴가 계획 마일스톤 체크 및 드래그 순서 관리'
  };

  const ICONS = {
    fitness:   '<svg class="icon" viewBox="0 0 24 24"><path d="m6.5 6.5 11 11"/><path d="m21 21-1-1"/><path d="m3 3 1 1"/><path d="m18 22 4-4"/><path d="m2 6 4-4"/><path d="m3 10 7-7"/><path d="m14 21 7-7"/></svg>',
    reading:   '<svg class="icon" viewBox="0 0 24 24"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
    learning:  '<svg class="icon" viewBox="0 0 24 24"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
    finance:   '<svg class="icon" viewBox="0 0 24 24"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
    discharge: '<svg class="icon" viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
    check:     '<svg class="icon" style="width:13px;height:13px;stroke-width:2.5;" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>',
    trash:     '<svg class="icon" style="width:13px;height:13px;" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    refresh:   '<svg class="icon" style="width:12px;height:12px;" viewBox="0 0 24 24"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
    grip:      '<svg class="icon" style="width:14px;height:14px;" viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1.2" fill="currentColor" stroke="none"/></svg>'
  };

  let state = null;
  let currentTab = 'home';
  let previewPct = null;
  let forceNight = false;
  let calYear = new Date().getFullYear();
  let calMonth = new Date().getMonth();
  let selectedDateStr = '';
  let numModalCallback = null;
  let introTimer = null;

  // Ephemeral UI state
  let obSelectedThemes = ['fitness', 'reading', 'learning', 'finance', 'discharge'];
  let obHintKey = 'fitness';
  let fitGraphMetric = 'pushups';
  let showCompletedBooks = false;
  let showFitHistoryList = false;

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function normalizeTimeStr(val, fallback) {
    if (typeof val === 'string' && /^\d{1,2}:\d{2}$/.test(val.trim())) {
      const [h, m] = val.trim().split(':').map(Number);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return `${pad2(h)}:${pad2(m)}`;
    }
    return fallback;
  }

  function getTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function getCurrentYM() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  }

  function isWeekendDate(dateStr) {
    const d = dateStr ? new Date(dateStr + 'T00:00:00') : new Date();
    const day = d.getDay();
    return day === 0 || day === 6;
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function sameId(a, b) {
    return String(a) === String(b);
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 2500);
  }

  function assertSafeText(text, fieldName = '입력 내용') {
    if (!text || !global.MilliAI) return true;
    const check = global.MilliAI.checkSecurity(text);
    if (!check.safe) {
      showToast(`${fieldName}에 보안 제한 단어(${check.matches.join(', ')})가 포함되어 있습니다.`);
      return false;
    }
    return true;
  }

  function getDefaultState() {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - 3, 1);
    const end = new Date(now.getFullYear() + 1, now.getMonth() + 3, 1);
    const toISO = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const ym = getCurrentYM();

    return {
      version: APP_VERSION,
      onboarded: false,
      firstRoutineGuideDone: false,
      settings: {
        startDate: toISO(start),
        endDate: toISO(end),
        weekdayHours: 2.5,
        weekendHours: 5.0,
        weekdayStart: '18:00',
        weekendStart: '09:00',
        introEnabled: true
      },
      aiPreferences: [],
      today: {
        date: getTodayStr(),
        hours: isWeekendDate() ? 5.0 : 2.5,
        startTime: isWeekendDate() ? '09:00' : '18:00',
        condition: 'mid',
        activeThemes: ['fitness', 'reading', 'learning', 'finance', 'discharge'],
        coachNote: '',
        blocks: []
      },
      fitness: {
        mode: 'grade',
        pushups: 58,
        situps: 66,
        runSec: 810,
        bench: 75,
        squat: 100,
        deadlift: 115,
        targetBig3: 350,
        customGoals: [],
        history: []
      },
      reading: {
        targetBooks: 12,
        books: []
      },
      learning: {
        items: []
      },
      finance: {
        baseBalance: 0,
        currentAmount: 0,
        targetAmount: 1500,
        militarySaving: {
          enabled: false,
          monthlyAmount: 55,
          depositDay: 10,
          startMonth: ym,
          endMonth: ''
        },
        baseSaving: {
          enabled: false,
          monthlyAmount: 20,
          depositDay: 25,
          startMonth: ym,
          endMonth: ''
        },
        autoAppliedKeys: [],
        monthlyRecords: []
      },
      discharge: {
        goals: [
          {
            id: uid('dg'),
            title: '전역 후 준비 계획',
            milestones: [
              { id: uid('ms'), text: '이력서 및 포트폴리오 초안 정리', done: false },
              { id: uid('ms'), text: '복학·취업 일정 캘린더 작성', done: false }
            ]
          }
        ]
      },
      schedules: [],
      logs: {},
      weeklyReport: ''
    };
  }

  function loadAndMigrateState() {
    const def = getDefaultState();
    let raw = null;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) raw = JSON.parse(saved);
    } catch (e) {
      raw = null;
    }

    if (!raw || typeof raw !== 'object') {
      state = def;
      saveState();
      return;
    }

    const rfin = raw.finance || {};
    const curYM = getCurrentYM();
    const migratedRecords = Array.isArray(rfin.monthlyRecords)
      ? rfin.monthlyRecords.map((m, i) => ({
          id: String(m.id != null ? m.id : uid('mr' + i)),
          month: m.month || curYM,
          amount: Number(m.amount || 0),
          memo: m.memo || '',
          source: m.source || 'manual'
        }))
      : def.finance.monthlyRecords;
    const migratedRecSum = migratedRecords.reduce((s, r) => s + Number(r.amount || 0), 0);
    const rawCurrent = Math.max(0, Number(rfin.currentAmount ?? def.finance.currentAmount));
    const migratedBaseBalance = rfin.baseBalance !== undefined
      ? Math.max(0, Number(rfin.baseBalance) || 0)
      : Math.max(0, Math.round((rawCurrent - migratedRecSum) * 10) / 10);

    const migratedBooks = Array.isArray(raw.reading?.books)
      ? raw.reading.books.map(b => ({
          id: b.id || uid('bk'),
          title: b.title || '',
          author: b.author || '',
          currentPage: Number(b.currentPage || 0),
          totalPages: Math.max(1, Number(b.totalPages || 200)),
          completed: Boolean(b.completed),
          rating: Number(b.rating || 0),
          review: b.review || ''
        }))
      : [];

    const migratedCustomGoals = Array.isArray(raw.fitness?.customGoals)
      ? raw.fitness.customGoals.map(g => ({
          id: g.id || uid('fg'),
          title: g.title || '',
          current: Number(g.current || 0),
          target: Math.max(0.1, Number(g.target || 10)),
          unit: g.unit || '회',
          direction: g.direction === 'down' ? 'down' : 'up'
        }))
      : [];

    const migratedFitHistory = Array.isArray(raw.fitness?.history)
      ? raw.fitness.history.map(h => ({
          id: h.id || uid('fh'),
          date: h.date || getTodayStr(),
          pushups: Number(h.pushups || 0),
          situps: Number(h.situps || 0),
          runSec: Number(h.runSec || 810),
          big3: Number(h.big3 || 0)
        }))
      : [];

    const isAlreadyOnboarded = raw.onboarded !== undefined ? Boolean(raw.onboarded) : true;
    const wkdayStart = normalizeTimeStr(raw.settings?.weekdayStart, def.settings.weekdayStart);
    const wkndStart = normalizeTimeStr(raw.settings?.weekendStart, def.settings.weekendStart);
    const rawTodayDate = raw.today?.date || getTodayStr();
    const defaultTodayStart = isWeekendDate(rawTodayDate) ? wkndStart : wkdayStart;

    state = {
      version: APP_VERSION,
      onboarded: isAlreadyOnboarded,
      firstRoutineGuideDone: raw.firstRoutineGuideDone !== undefined
        ? Boolean(raw.firstRoutineGuideDone)
        : (isAlreadyOnboarded && Array.isArray(raw.today?.blocks) && raw.today.blocks.length > 0),
      settings: {
        startDate: raw.settings?.startDate || def.settings.startDate,
        endDate: raw.settings?.endDate || def.settings.endDate,
        weekdayHours: Number(raw.settings?.weekdayHours ?? def.settings.weekdayHours),
        weekendHours: Number(raw.settings?.weekendHours ?? def.settings.weekendHours),
        weekdayStart: wkdayStart,
        weekendStart: wkndStart,
        introEnabled: raw.settings?.introEnabled !== undefined ? Boolean(raw.settings.introEnabled) : true
      },
      aiPreferences: Array.isArray(raw.aiPreferences) ? raw.aiPreferences.slice(-8) : [],
      today: {
        date: rawTodayDate,
        hours: Number(raw.today?.hours ?? def.today.hours),
        startTime: normalizeTimeStr(raw.today?.startTime, defaultTodayStart),
        condition: raw.today?.condition || 'mid',
        activeThemes: Array.isArray(raw.today?.activeThemes) && raw.today.activeThemes.length
          ? raw.today.activeThemes
          : def.today.activeThemes,
        coachNote: raw.today?.coachNote || '',
        blocks: Array.isArray(raw.today?.blocks) ? raw.today.blocks : []
      },
      fitness: {
        mode: ['grade', 'big3', 'custom'].includes(raw.fitness?.mode) ? raw.fitness.mode : 'grade',
        pushups: Number(raw.fitness?.pushups ?? 58),
        situps: Number(raw.fitness?.situps ?? 66),
        runSec: Number(raw.fitness?.runSec ?? 810),
        bench: Number(raw.fitness?.bench ?? 75),
        squat: Number(raw.fitness?.squat ?? 100),
        deadlift: Number(raw.fitness?.deadlift ?? 115),
        targetBig3: Math.max(1, Number(raw.fitness?.targetBig3 ?? 350)),
        customGoals: migratedCustomGoals,
        history: migratedFitHistory
      },
      reading: {
        targetBooks: Math.max(1, Number(raw.reading?.targetBooks ?? 12)),
        books: migratedBooks
      },
      learning: {
        items: Array.isArray(raw.learning?.items) ? raw.learning.items : []
      },
      finance: {
        baseBalance: migratedBaseBalance,
        currentAmount: Math.max(0, Math.round((migratedBaseBalance + migratedRecSum) * 10) / 10),
        targetAmount: Math.max(1, Number(rfin.targetAmount ?? def.finance.targetAmount)),
        militarySaving: {
          enabled: Boolean(rfin.militarySaving?.enabled ?? false),
          monthlyAmount: Math.max(0, Number(rfin.militarySaving?.monthlyAmount ?? 55)),
          depositDay: Math.min(31, Math.max(1, Number(rfin.militarySaving?.depositDay ?? 10))),
          startMonth: rfin.militarySaving?.startMonth || curYM,
          endMonth: rfin.militarySaving?.endMonth || ''
        },
        baseSaving: {
          enabled: Boolean(rfin.baseSaving?.enabled ?? false),
          monthlyAmount: Math.max(0, Number(rfin.baseSaving?.monthlyAmount ?? 20)),
          depositDay: Math.min(31, Math.max(1, Number(rfin.baseSaving?.depositDay ?? 25))),
          startMonth: rfin.baseSaving?.startMonth || curYM,
          endMonth: rfin.baseSaving?.endMonth || ''
        },
        autoAppliedKeys: Array.isArray(rfin.autoAppliedKeys) ? rfin.autoAppliedKeys : [],
        monthlyRecords: migratedRecords
      },
      discharge: {
        goals: Array.isArray(raw.discharge?.goals) ? raw.discharge.goals : def.discharge.goals
      },
      schedules: Array.isArray(raw.schedules)
        ? raw.schedules.map(sc => ({
            id: sc.id || uid('sc'),
            title: sc.title || '',
            date: sc.date || getTodayStr(),
            type: sc.type || '개인'
          }))
        : [],
      logs: raw.logs && typeof raw.logs === 'object' ? raw.logs : {},
      weeklyReport: raw.weeklyReport || ''
    };

    rolloverDayIfNeeded();
    saveState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function rolloverDayIfNeeded() {
    const todayStr = getTodayStr();
    if (state.today.date !== todayStr) {
      archiveTodayToLogs(state.today.date);
      const wknd = isWeekendDate(todayStr);
      state.today = {
        date: todayStr,
        hours: wknd ? state.settings.weekendHours : state.settings.weekdayHours,
        startTime: wknd ? state.settings.weekendStart : state.settings.weekdayStart,
        condition: 'mid',
        activeThemes: state.today.activeThemes,
        coachNote: '',
        blocks: []
      };
    }
  }

  function archiveTodayToLogs(dateStr) {
    const prev = state.logs[dateStr] || { reflection: '', completedBlocks: [], totalMinutes: 0 };
    const doneBlocks = (state.today.blocks || []).filter(b => b.done);
    const totalMinutes = doneBlocks.reduce((s, b) => s + Number(b.minutes || 0), 0);
    state.logs[dateStr] = {
      reflection: prev.reflection || '',
      completedBlocks: doneBlocks.map(b => ({ title: b.title, theme: b.theme, minutes: b.minutes })),
      totalMinutes
    };
  }

  function getMonthRange(startYM, endYM) {
    if (!startYM || !endYM || startYM > endYM) return [];
    const [sy, sm] = startYM.split('-').map(Number);
    const [ey, em] = endYM.split('-').map(Number);
    if (isNaN(sy) || isNaN(sm) || isNaN(ey) || isNaN(em)) return [];
    const list = [];
    let y = sy, m = sm, guard = 0;
    while ((y < ey || (y === ey && m <= em)) && guard < 60) {
      list.push(`${y}-${pad2(m)}`);
      m++;
      if (m > 12) { m = 1; y++; }
      guard++;
    }
    return list;
  }

  function computeDueEntries(cfg) {
    if (!cfg || !cfg.enabled || Number(cfg.monthlyAmount) <= 0 || !cfg.startMonth) return [];
    const now = new Date();
    const curYM = getCurrentYM();
    const todayDate = now.getDate();
    const effectiveEndYM = (cfg.endMonth && cfg.endMonth < curYM) ? cfg.endMonth : curYM;
    if (cfg.startMonth > effectiveEndYM) return [];

    const months = getMonthRange(cfg.startMonth, effectiveEndYM);
    const due = [];
    for (const ym of months) {
      const [y, m] = ym.split('-').map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      const dueDay = Math.min(Math.max(1, Number(cfg.depositDay) || 1), lastDay);
      if (ym < curYM || (ym === curYM && todayDate >= dueDay)) {
        due.push({ ym, dueDay, amount: Number(cfg.monthlyAmount) });
      }
    }
    return due;
  }

  function getFinanceRecordsSum() {
    const recs = state.finance.monthlyRecords || [];
    return Math.round(recs.reduce((s, r) => s + Number(r.amount || 0), 0) * 10) / 10;
  }

  function syncFinanceTotal() {
    const fin = state.finance;
    const baseBal = Math.max(0, Number(fin.baseBalance) || 0);
    const recSum = getFinanceRecordsSum();
    fin.baseBalance = baseBal;
    fin.currentAmount = Math.max(0, Math.round((baseBal + recSum) * 10) / 10);
    return fin.currentAmount;
  }

  function recalculateAutoSaving(cfgKey, showFeedback = true) {
    const fin = state.finance;
    const isMil = cfgKey === 'militarySaving';
    const sourceKey = isMil ? 'military' : 'base';
    const label = isMil ? '군적금 자동 납입' : '월 기본 자동저축';
    const cfg = fin[cfgKey];

    fin.monthlyRecords = (fin.monthlyRecords || []).filter(r => r.source !== sourceKey);
    fin.autoAppliedKeys = (fin.autoAppliedKeys || []).filter(k => !k.endsWith(':' + sourceKey));

    let newSum = 0;
    let count = 0;
    if (cfg && cfg.enabled && Number(cfg.monthlyAmount) > 0 && cfg.startMonth) {
      const dueList = computeDueEntries(cfg);
      for (const item of dueList) {
        fin.autoAppliedKeys.push(`${item.ym}:${sourceKey}`);
        fin.monthlyRecords.push({
          id: uid(isMil ? 'mr_mil' : 'mr_base'),
          month: item.ym,
          amount: item.amount,
          memo: `${label} (${item.dueDay}일)`,
          source: sourceKey
        });
        newSum += item.amount;
        count++;
      }
    }

    syncFinanceTotal();
    saveState();

    if (showFeedback) {
      if (!cfg.enabled) {
        showToast(`${label} 해제됨 (누적 ${fin.currentAmount.toLocaleString()}만원)`);
      } else if (count > 0) {
        const rangeLabel = cfg.endMonth ? `${cfg.startMonth}~${cfg.endMonth}` : `${cfg.startMonth}~현재`;
        showToast(`${label} (${rangeLabel}) ${count}회 · ${newSum.toLocaleString()}만원 반영`);
      } else {
        showToast(`설정된 기간(${cfg.startMonth}) 기준 도래한 회차가 없습니다.`);
      }
    }
    return { count, newSum };
  }

  function recalculateMilitarySavings(showFeedback = true) {
    const res = recalculateAutoSaving('militarySaving', showFeedback);
    renderThemes();
    return res;
  }

  function recalculateBaseSavings(showFeedback = true) {
    const res = recalculateAutoSaving('baseSaving', showFeedback);
    renderThemes();
    return res;
  }

  function processAutoSavings(silent = false) {
    const fin = state.finance;
    const prevTotal = Number(fin.currentAmount || 0);
    let addedTotal = 0;

    const rules = [
      { key: 'military', cfg: fin.militarySaving, label: '군적금 자동 납입' },
      { key: 'base',     cfg: fin.baseSaving,     label: '월 기본 자동저축' }
    ];

    for (const r of rules) {
      const dueList = computeDueEntries(r.cfg);
      for (const item of dueList) {
        const applyKey = `${item.ym}:${r.key}`;
        const exists = (fin.monthlyRecords || []).some(rec => rec.source === r.key && rec.month === item.ym);
        if (fin.autoAppliedKeys.includes(applyKey) || exists) {
          if (!fin.autoAppliedKeys.includes(applyKey)) fin.autoAppliedKeys.push(applyKey);
          continue;
        }
        fin.autoAppliedKeys.push(applyKey);
        fin.monthlyRecords.push({
          id: uid('mr_auto'),
          month: item.ym,
          amount: item.amount,
          memo: `${r.label} (${item.dueDay}일)`,
          source: r.key
        });
        addedTotal += item.amount;
      }
    }

    syncFinanceTotal();
    if (addedTotal > 0 || fin.currentAmount !== prevTotal) {
      saveState();
      if (!silent && addedTotal > 0) {
        showToast(`자동 저축 반영 완료 (+${addedTotal.toLocaleString()}만원)`);
      }
    }
    return addedTotal;
  }

  function getServiceMetrics() {
    const start = new Date(state.settings.startDate + 'T00:00:00');
    const end = new Date(state.settings.endDate + 'T00:00:00');
    const now = new Date();
    const todayZero = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const totalMs = Math.max(86400000, end - start);
    const elapsedMs = Math.max(0, Math.min(totalMs, todayZero - start));
    const remainDays = Math.max(0, Math.ceil((end - todayZero) / 86400000));
    const realPct = Math.round((elapsedMs / totalMs) * 1000) / 10;

    return {
      remainDays,
      realPct,
      effectivePct: previewPct !== null ? previewPct : realPct
    };
  }

  function getFitnessGrades() {
    const f = state.fitness;
    const pGrade = f.pushups >= 72 ? '특급' : f.pushups >= 64 ? '1급' : f.pushups >= 56 ? '2급' : f.pushups >= 48 ? '3급' : '불합격';
    const sGrade = f.situps >= 86 ? '특급' : f.situps >= 78 ? '1급' : f.situps >= 70 ? '2급' : f.situps >= 62 ? '3급' : '불합격';
    const rGrade = f.runSec <= 750 ? '특급' : f.runSec <= 812 ? '1급' : f.runSec <= 874 ? '2급' : f.runSec <= 936 ? '3급' : '불합격';
    return { pGrade, sGrade, rGrade };
  }

  function formatSecToMinSec(sec) {
    const s = Math.max(0, Math.round(sec));
    return `${Math.floor(s / 60)}:${pad2(s % 60)}`;
  }

  function calcCustomGoalPct(g) {
    const cur = Number(g.current || 0);
    const tgt = Math.max(0.1, Number(g.target || 1));
    if (g.direction === 'down') {
      if (cur <= 0) return 0;
      if (cur <= tgt) return 100;
      return Math.max(0, Math.min(100, Math.round((tgt / cur) * 100)));
    }
    return Math.max(0, Math.min(100, Math.round((cur / tgt) * 100)));
  }

  function getThemeProgress() {
    let fitnessPct = 0;
    if (state.fitness.mode === 'big3') {
      const total = state.fitness.bench + state.fitness.squat + state.fitness.deadlift;
      fitnessPct = Math.min(100, Math.round((total / Math.max(1, state.fitness.targetBig3)) * 100));
    } else if (state.fitness.mode === 'custom') {
      const cGoals = state.fitness.customGoals || [];
      if (cGoals.length > 0) {
        const sum = cGoals.reduce((acc, g) => acc + calcCustomGoalPct(g), 0);
        fitnessPct = Math.round(sum / cGoals.length);
      }
    } else {
      const { pGrade, sGrade, rGrade } = getFitnessGrades();
      const scoreMap = { '특급': 100, '1급': 85, '2급': 70, '3급': 55, '불합격': 25 };
      fitnessPct = Math.round((scoreMap[pGrade] + scoreMap[sGrade] + scoreMap[rGrade]) / 3);
    }

    // Reading: Target Books based (completed books + reading progress fraction)
    const books = state.reading.books || [];
    const targetBooks = Math.max(1, Number(state.reading.targetBooks || 12));
    let completedCount = 0;
    let inProgressFrac = 0;
    for (const b of books) {
      if (b.completed) {
        completedCount += 1;
      } else {
        const tot = Math.max(1, Number(b.totalPages) || 1);
        inProgressFrac += Math.min(1, Number(b.currentPage || 0) / tot);
      }
    }
    const readingPct = Math.min(100, Math.round(((completedCount + inProgressFrac) / targetBooks) * 100));

    const items = state.learning.items || [];
    let learningPct = 0;
    if (items.length > 0) {
      const sum = items.reduce((acc, it) => {
        const tot = Math.max(1, Number(it.total) || 1);
        return acc + Math.min(100, Math.round((Number(it.current || 0) / tot) * 100));
      }, 0);
      learningPct = Math.round(sum / items.length);
    }

    const financePct = Math.min(100, Math.round((state.finance.currentAmount / Math.max(1, state.finance.targetAmount)) * 100));

    const goals = state.discharge.goals || [];
    let totalMs = 0;
    let doneMs = 0;
    for (const g of goals) {
      for (const m of (g.milestones || [])) {
        totalMs++;
        if (m.done) doneMs++;
      }
    }
    const dischargePct = totalMs > 0 ? Math.round((doneMs / totalMs) * 100) : 0;

    return {
      fitness: fitnessPct,
      reading: readingPct,
      learning: learningPct,
      finance: financePct,
      discharge: dischargePct
    };
  }

  function syncSkyAndHeader(triggerTimelapse = false) {
    const svc = getServiceMetrics();
    const prog = getThemeProgress();
    const blocks = state.today.blocks || [];
    const completedToday = blocks.filter(b => b.done).length;

    const ddayEl = document.getElementById('header-dday');
    const pctEl = document.getElementById('header-pct');
    const dateEl = document.getElementById('header-date');

    if (ddayEl) ddayEl.textContent = `D-${svc.remainDays}`;
    if (pctEl) pctEl.textContent = `${svc.effectivePct.toFixed(1)}%`;
    if (dateEl) {
      const now = new Date();
      const dows = ['일', '월', '화', '수', '목', '금', '토'];
      dateEl.textContent = `${now.getMonth() + 1}.${now.getDate()} (${dows[now.getDay()]})`;
    }

    const nightBtn = document.getElementById('btn-night-peek');
    if (nightBtn) nightBtn.classList.toggle('active', forceNight);

    const avgGoalPct = Math.round(
      ((prog.fitness || 0) + (prog.reading || 0) + (prog.learning || 0) + (prog.finance || 0) + (prog.discharge || 0)) / 5
    );
    const dualSvcPct = document.getElementById('dual-service-pct');
    const dualSvcBar = document.getElementById('dual-service-bar');
    const dualGoalPct = document.getElementById('dual-goal-pct');
    const dualGoalBar = document.getElementById('dual-goal-bar');
    if (dualSvcPct) dualSvcPct.textContent = `${svc.effectivePct.toFixed(1)}%`;
    if (dualSvcBar) dualSvcBar.style.width = `${Math.max(0, Math.min(100, svc.effectivePct))}%`;
    if (dualGoalPct) dualGoalPct.textContent = `${avgGoalPct}%`;
    if (dualGoalBar) dualGoalBar.style.width = `${Math.max(0, Math.min(100, avgGoalPct))}%`;

    const stripEl = document.getElementById('constellation-strip');
    if (stripEl) {
      stripEl.innerHTML = Object.keys(THEME_META).map(key => {
        const p = prog[key] || 0;
        return `
          <button type="button" class="c-badge ${p > 0 ? 'lit' : ''}" onclick="ML.jumpToTheme('${key}')">
            <span>${THEME_META[key].short}</span>
            <span class="c-badge-pct">${p}%</span>
          </button>
        `;
      }).join('');
    }

    if (global.SkyCanvas) {
      global.SkyCanvas.update({
        servicePct: svc.effectivePct,
        themeProgress: prog,
        completedToday,
        totalToday: blocks.length,
        forceNight,
        triggerTimelapse
      });
    }
  }

  function switchTab(tab) {
    currentTab = tab;
    document.querySelectorAll('.tab-view').forEach(el => el.classList.remove('active'));
    const target = document.getElementById(`tab-${tab}`);
    if (target) target.classList.add('active');

    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    if (tab === 'home') renderHome();
    else if (tab === 'themes') renderThemes();
    else if (tab === 'calendar') renderCalendar();
    else if (tab === 'settings') renderSettings();
  }

  function jumpToTheme(themeKey) {
    switchTab('themes');
    setTimeout(() => {
      const card = document.getElementById(`theme-card-${themeKey}`);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.add('highlight-pulse');
        setTimeout(() => card.classList.remove('highlight-pulse'), 1400);
      }
    }, 60);
  }

  function initDragFloatingNav() {
    const nav = document.getElementById('floating-nav');
    if (!nav) return;
    let startX = 0;
    let moved = false;

    nav.addEventListener('pointerdown', (e) => {
      startX = e.clientX;
      moved = false;
    });

    nav.addEventListener('pointermove', (e) => {
      if (Math.abs(e.clientX - startX) > 22) moved = true;
    });

    nav.addEventListener('pointerup', (e) => {
      if (!moved) return;
      const rect = nav.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(0.99, (e.clientX - rect.left) / rect.width));
      const tabs = ['home', 'themes', 'calendar', 'settings'];
      const idx = Math.floor(ratio * tabs.length);
      switchTab(tabs[idx]);
    });
  }

  // =========================================================================
  // HOME TAB & AI FEEDBACK RE-PLANNING
  // =========================================================================
  function getScheduleDiffDays(dateStr) {
    const now = new Date();
    const todayZero = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const target = new Date(dateStr + 'T00:00:00');
    return Math.ceil((target - todayZero) / 86400000);
  }

  function renderHome() {
    rolloverDayIfNeeded();
    const curHours = Number(state.today.hours);
    document.getElementById('home-hours-display').textContent = curHours.toFixed(1);

    const isWknd = isWeekendDate(state.today.date);
    const curStart = normalizeTimeStr(
      state.today.startTime,
      isWknd ? state.settings.weekendStart : state.settings.weekdayStart
    );
    const dayTypeEl = document.getElementById('home-day-type');
    if (dayTypeEl) {
      dayTypeEl.textContent = `${isWknd ? '주말' : '주중'} · ${curStart}~`;
    }
    const startInputEl = document.getElementById('home-start-time');
    if (startInputEl && document.activeElement !== startInputEl) {
      startInputEl.value = curStart;
    }

    const sliderEl = document.getElementById('home-hours-slider');
    if (sliderEl) {
      sliderEl.max = String(Math.max(8, Math.ceil(curHours)));
      sliderEl.value = String(curHours);
    }

    const upEl = document.getElementById('home-upcoming-sched');
    if (upEl) {
      const upcoming = (state.schedules || [])
        .map(sc => ({ ...sc, diff: getScheduleDiffDays(sc.date) }))
        .filter(sc => sc.diff >= 0)
        .sort((a, b) => a.diff - b.diff);
      if (upcoming.length > 0) {
        const next = upcoming[0];
        const dLabel = next.diff === 0 ? 'D-Day' : `D-${next.diff}`;
        upEl.style.display = 'flex';
        upEl.innerHTML = `
          <div class="row-gap" style="min-width:0;">
            <span class="theme-tag">${escHtml(next.type)}</span>
            <strong style="font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escHtml(next.title)}</strong>
          </div>
          <div class="row-gap" style="flex-shrink:0;">
            <span class="text-xs num">${escHtml(next.date.slice(5).replace('-', '.'))}</span>
            <strong class="num" style="font-size:13px; color:var(--accent);">${dLabel}</strong>
          </div>
        `;
      } else {
        upEl.style.display = 'none';
      }
    }

    document.querySelectorAll('#home-cond-pills .pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.cond === state.today.condition);
    });

    const themePillsEl = document.getElementById('home-theme-pills');
    themePillsEl.innerHTML = Object.keys(THEME_META).map(key => {
      const active = state.today.activeThemes.includes(key);
      return `<button type="button" class="pill ${active ? 'active' : ''}" onclick="ML.toggleActiveTheme('${key}')">${THEME_META[key].label}</button>`;
    }).join('');

    const guideEl = document.getElementById('home-first-guide');
    if (guideEl) {
      const showGuide = state.onboarded && !state.firstRoutineGuideDone && (state.today.blocks || []).length === 0;
      guideEl.style.display = showGuide ? 'flex' : 'none';
    }

    const noteEl = document.getElementById('ai-coach-note');
    if (state.today.coachNote) {
      noteEl.style.display = 'block';
      noteEl.textContent = state.today.coachNote;
    } else {
      noteEl.style.display = 'none';
    }

    const listEl = document.getElementById('timeblock-list');
    const blocks = state.today.blocks || [];
    if (!blocks.length) {
      listEl.innerHTML = '<div class="empty-msg">배분된 일정이 없습니다. 위 버튼을 누르거나 항목을 추가하세요.</div>';
    } else {
      listEl.innerHTML = blocks.map(b => `
        <div class="block-item ${b.done ? 'done' : ''}">
          <div class="check-circle ${b.done ? 'checked' : ''}" onclick="ML.toggleBlockDone('${escHtml(b.id)}')">
            ${b.done ? ICONS.check : ''}
          </div>
          <div class="block-body">
            <div class="block-meta">
              <span class="theme-tag">${THEME_META[b.theme]?.label || '개인'}</span>
              <span>${escHtml(b.timeLabel || '')} (${b.minutes}분)</span>
            </div>
            <div class="block-title">${escHtml(b.title)}</div>
          </div>
          <button type="button" class="btn btn-xs btn-ghost" onclick="ML.deleteBlock('${escHtml(b.id)}')">${ICONS.trash}</button>
        </div>
      `).join('');
    }

    const todayLog = state.logs[state.today.date] || {};
    const refInput = document.getElementById('reflection-input');
    if (refInput && document.activeElement !== refInput) {
      refInput.value = todayLog.reflection || '';
    }
    const hintEl = document.getElementById('reflection-saved-hint');
    if (hintEl) hintEl.textContent = todayLog.reflection ? '저장됨' : '';

    syncSkyAndHeader(false);
  }

  function dismissFirstGuide() {
    state.firstRoutineGuideDone = true;
    saveState();
    const guideEl = document.getElementById('home-first-guide');
    if (guideEl) guideEl.style.display = 'none';
  }

  function editTodayHours() {
    openNumModal({
      title: '오늘 개인정비 시간',
      value: state.today.hours,
      unit: '시간',
      min: 0.5,
      max: 14,
      onConfirm: (v) => {
        state.today.hours = Math.round(v * 10) / 10;
        saveState();
        renderHome();
      }
    });
  }

  function onTodayHoursSlider(val) {
    state.today.hours = Math.round(Number(val) * 10) / 10;
    const disp = document.getElementById('home-hours-display');
    if (disp) disp.textContent = state.today.hours.toFixed(1);
    saveState();
  }

  function setTodayStartTime(val) {
    const fallback = isWeekendDate(state.today.date) ? state.settings.weekendStart : state.settings.weekdayStart;
    const normalized = normalizeTimeStr(val, fallback);
    state.today.startTime = normalized;
    saveState();
    renderHome();
    showToast(`오늘 시작 시각을 ${normalized}으로 변경했습니다.`);
  }

  function jumpToSchedules() {
    switchTab('calendar');
    setTimeout(() => {
      const card = document.getElementById('card-schedules');
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.add('highlight-pulse');
        setTimeout(() => card.classList.remove('highlight-pulse'), 1400);
      }
    }, 60);
  }

  function setCondition(cond) {
    state.today.condition = cond;
    saveState();
    renderHome();
  }

  function toggleActiveTheme(key) {
    const arr = state.today.activeThemes;
    const idx = arr.indexOf(key);
    if (idx >= 0) {
      if (arr.length === 1) {
        showToast('최소 1개 항목은 선택되어야 합니다.');
        return;
      }
      arr.splice(idx, 1);
    } else {
      arr.push(key);
    }
    saveState();
    renderHome();
  }

  async function generateRoutine(feedbackNote = '') {
    if (!state.firstRoutineGuideDone) {
      state.firstRoutineGuideDone = true;
      saveState();
    }

    const btn = document.getElementById('btn-ai-routine');
    const fbBtn = document.getElementById('btn-ai-feedback');
    if (btn) btn.disabled = true;
    if (fbBtn) fbBtn.disabled = true;
    showToast(feedbackNote ? '요청사항을 반영해 다시 배분 중...' : '일정을 구성하고 있습니다...');

    const recentReflections = Object.entries(state.logs)
      .filter(([, v]) => v && v.reflection)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 4)
      .map(([date, v]) => ({ date, text: v.reflection }));

    try {
      const res = await global.MilliAI.generateSmartRoutine({
        hours: state.today.hours,
        condition: state.today.condition,
        activeThemes: state.today.activeThemes,
        state,
        isWeekend: isWeekendDate(state.today.date),
        startTime: state.today.startTime,
        recentReflections,
        currentBlocks: state.today.blocks || [],
        feedbackNote,
        savedPreferences: state.aiPreferences || []
      });
      state.today.coachNote = res.coachNote;
      state.today.blocks = res.blocks;
      archiveTodayToLogs(state.today.date);
      saveState();
      renderHome();
      showToast(feedbackNote ? '요청을 반영해 일정을 수정했습니다.' : (res.source === 'gemini' ? 'AI 루틴이 배분되었습니다.' : '기본 루틴이 배분되었습니다.'));
    } finally {
      if (btn) btn.disabled = false;
      if (fbBtn) fbBtn.disabled = false;
    }
  }

  function openRoutineFeedbackModal() {
    const prefs = state.aiPreferences || [];
    const prefListHtml = prefs.length
      ? `<div style="margin-top:10px; padding-top:10px; border-top:1px solid var(--border);">
           <div class="row-between" style="margin-bottom:6px;">
             <span class="text-xs">저장된 내 성향 메모 (${prefs.length}건)</span>
             <button type="button" class="btn btn-xs" onclick="ML.clearAiPreferences()">초기화</button>
           </div>
           <div class="text-xs" style="line-height:1.5; color:var(--text-muted);">
             ${prefs.map(p => `• ${escHtml(p)}`).join('<br>')}
           </div>
         </div>`
      : '';

    openEditModal('AI 배분 조정 요청', `
      <p class="text-xs" style="margin:0 0 10px; line-height:1.5;">
        시간이나 분량이 어색할 때 구체적으로 적어주세요. 현재 일정을 즉시 수정하고, 체크 시 다음 배분에도 계속 반영합니다.
      </p>
      <div class="pill-row" style="margin-bottom:10px;">
        <button type="button" class="pill" onclick="ML.fillFeedbackPreset('독서는 30분당 20페이지 기준으로 잡아줘')">독서 속도 조정</button>
        <button type="button" class="pill" onclick="ML.fillFeedbackPreset('운동 비중을 더 늘려줘')">운동 비중 확대</button>
        <button type="button" class="pill" onclick="ML.fillFeedbackPreset('블록을 30분 단위로 짧게 쪼개줘')">30분 단위 분할</button>
      </div>
      <div class="form-field">
        <textarea id="ai-fb-text" class="textarea" placeholder="예: 책 20페이지는 30분이면 충분하니 30분으로 줄이고 남는 시간에 학습을 넣어줘"></textarea>
      </div>
      <label class="row-gap" style="font-size:12px; color:var(--text-sub); cursor:pointer;">
        <input id="ai-fb-remember" type="checkbox" checked style="accent-color:var(--accent);" />
        <span>다음 배분에도 이 기준 기억하기</span>
      </label>
      ${prefListHtml}
      <div class="modal-actions">
        <button type="button" class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button type="button" class="btn btn-primary btn-full" onclick="ML.submitRoutineFeedback()">반영해 다시 배분</button>
      </div>
    `);
  }

  function fillFeedbackPreset(text) {
    const el = document.getElementById('ai-fb-text');
    if (el) {
      el.value = text;
      el.focus();
    }
  }

  function submitRoutineFeedback() {
    const raw = (document.getElementById('ai-fb-text')?.value || '').trim();
    const remember = Boolean(document.getElementById('ai-fb-remember')?.checked);
    if (!raw) {
      showToast('조정 요청 내용을 입력해 주세요.');
      return;
    }
    if (!assertSafeText(raw, '조정 요청')) return;

    if (remember) {
      if (!Array.isArray(state.aiPreferences)) state.aiPreferences = [];
      if (!state.aiPreferences.includes(raw)) {
        state.aiPreferences.push(raw);
        if (state.aiPreferences.length > 8) state.aiPreferences.shift();
      }
      saveState();
    }

    closeEditModal();
    generateRoutine(raw);
  }

  function clearAiPreferences() {
    state.aiPreferences = [];
    saveState();
    closeEditModal();
    showToast('저장된 AI 성향 메모를 초기화했습니다.');
  }

  function toggleBlockDone(id) {
    const b = (state.today.blocks || []).find(x => sameId(x.id, id));
    if (!b) return;
    b.done = !b.done;
    archiveTodayToLogs(state.today.date);
    saveState();
    renderHome();
  }

  function deleteBlock(id) {
    state.today.blocks = (state.today.blocks || []).filter(x => !sameId(x.id, id));
    archiveTodayToLogs(state.today.date);
    saveState();
    renderHome();
  }

  function openAddBlockModal() {
    openEditModal('타임블록 추가', `
      <div class="form-field">
        <label class="form-label">항목 분류</label>
        <select id="nb-theme" class="select">
          ${Object.keys(THEME_META).map(k => `<option value="${k}">${THEME_META[k].label}</option>`).join('')}
        </select>
      </div>
      <div class="form-field">
        <label class="form-label">할 일</label>
        <input id="nb-title" class="input" placeholder="예: 영단어 30개 암기, 코어 20분" />
      </div>
      <div class="form-field">
        <label class="form-label">소요 시간</label>
        <div class="input-with-unit">
          <input id="nb-mins" type="number" class="input" value="40" />
          <span class="input-unit-suffix">분</span>
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button type="button" class="btn btn-primary btn-full" onclick="ML.submitAddBlock()">추가</button>
      </div>
    `);
  }

  function submitAddBlock() {
    const theme = document.getElementById('nb-theme').value;
    const title = document.getElementById('nb-title').value.trim();
    const minutes = Math.max(5, Math.min(240, parseInt(document.getElementById('nb-mins').value, 10) || 30));
    if (!title) { showToast('할 일을 입력해 주세요.'); return; }
    if (!assertSafeText(title, '할 일')) return;

    state.today.blocks.push({
      id: uid('tb'),
      theme,
      title,
      minutes,
      timeLabel: '직접 추가',
      done: false
    });
    archiveTodayToLogs(state.today.date);
    saveState();
    closeEditModal();
    renderHome();
  }

  function onReflectionInput(val) {
    const warn = document.getElementById('reflection-sec-warn');
    if (!warn || !global.MilliAI) return;
    const check = global.MilliAI.checkSecurity(val);
    if (!check.safe) {
      warn.textContent = `보안 제한 단어 포함: ${check.matches.join(', ')}`;
      warn.classList.add('show');
    } else {
      warn.classList.remove('show');
    }
  }

  function saveReflection() {
    const text = document.getElementById('reflection-input').value.trim();
    if (!assertSafeText(text, '오늘 한 줄')) return;
    const dateStr = state.today.date;
    const prev = state.logs[dateStr] || { reflection: '', completedBlocks: [], totalMinutes: 0 };
    state.logs[dateStr] = { ...prev, reflection: text };
    saveState();
    const hint = document.getElementById('reflection-saved-hint');
    if (hint) hint.textContent = text ? '저장됨' : '';
    showToast('기록이 저장되었습니다.');
  }

  function toggleNightPeek() {
    forceNight = !forceNight;
    syncSkyAndHeader(false);
  }

  // =========================================================================
  // THEMES TAB RENDER
  // =========================================================================
  function renderThemes() {
    const prog = getThemeProgress();
    const container = document.getElementById('themes-container');
    if (!container) return;

    container.innerHTML = [
      renderFitnessCard(prog.fitness),
      renderReadingCard(prog.reading),
      renderLearningCard(prog.learning),
      renderFinanceCard(prog.finance),
      renderDischargeCard(prog.discharge)
    ].join('');

    bindDischargeDrag();
    syncSkyAndHeader(false);
  }

  function renderFitnessGraph() {
    const f = state.fitness;
    const hist = [...(f.history || [])].sort((a, b) => a.date.localeCompare(b.date));
    const isBig3 = f.mode === 'big3';

    const metricTabs = !isBig3 ? `
      <div class="pill-row" style="margin-bottom:8px;">
        <button type="button" class="pill ${fitGraphMetric === 'pushups' ? 'active' : ''}" onclick="ML.setFitGraphMetric('pushups')">팔굽</button>
        <button type="button" class="pill ${fitGraphMetric === 'situps' ? 'active' : ''}" onclick="ML.setFitGraphMetric('situps')">윗몸</button>
        <button type="button" class="pill ${fitGraphMetric === 'runSec' ? 'active' : ''}" onclick="ML.setFitGraphMetric('runSec')">3km</button>
      </div>
    ` : '';

    if (!hist.length) {
      return `
        <div class="mt-12" style="padding-top:10px; border-top:1px solid var(--border);">
          <div class="row-between" style="margin-bottom:6px;">
            <span style="font-weight:700; font-size:13px;">성장 추이 그래프</span>
            <button type="button" class="btn btn-xs" onclick="ML.openFitnessHistoryModal()">+ 날짜별 추가</button>
          </div>
          <div class="empty-msg">상단 [기록 저장]을 누르면 측정 추이가 그래프로 쌓입니다.</div>
        </div>
      `;
    }

    const vals = hist.map(h => {
      if (isBig3) return Number(h.big3 || 0);
      if (fitGraphMetric === 'runSec') return Number(h.runSec || 810);
      return Number(h[fitGraphMetric] || 0);
    });

    const maxV = Math.max(1, ...vals);
    const minV = Math.min(...vals);

    const barsHtml = hist.map((h, i) => {
      const v = vals[i];
      let ratio = 0.5;
      if (!isBig3 && fitGraphMetric === 'runSec') {
        // Faster run (lower seconds) -> taller bar
        const span = Math.max(60, maxV - minV);
        ratio = maxV === minV ? 0.65 : 0.28 + 0.72 * ((maxV - v) / span);
      } else {
        ratio = maxV > 0 ? Math.max(0.18, v / maxV) : 0.2;
      }
      const hPx = Math.max(10, Math.round(ratio * 58));
      const valLabel = isBig3
        ? `${v}kg`
        : fitGraphMetric === 'runSec'
          ? formatSecToMinSec(v)
          : `${v}`;
      const dateLabel = h.date.length >= 10 ? `${h.date.slice(5, 7)}.${h.date.slice(8, 10)}` : h.date;
      return `
        <div class="fit-bar-col">
          <span class="num" style="font-size:10px; color:var(--accent); font-weight:700;">${valLabel}</span>
          <div class="fit-bar-pillar" style="height:${hPx}px;"></div>
          <span class="num" style="font-size:10px; color:var(--text-muted);">${dateLabel}</span>
        </div>
      `;
    }).join('');

    const histDesc = [...hist].reverse();
    const listHtml = showFitHistoryList ? `
      <div style="margin-top:8px; max-height:170px; overflow-y:auto;">
        ${histDesc.map(h => `
          <div class="stat-row" style="padding:6px 9px; margin-bottom:5px;">
            <div class="text-xs num">
              <strong style="color:var(--text-main);">${escHtml(h.date)}</strong>
              · 팔굽 ${h.pushups} / 윗몸 ${h.situps} / 3km ${formatSecToMinSec(h.runSec)} · 3대 ${h.big3}kg
            </div>
            <button type="button" class="btn btn-xs btn-ghost" onclick="ML.deleteFitnessHistory('${escHtml(h.id)}')">${ICONS.trash}</button>
          </div>
        `).join('')}
      </div>
    ` : '';

    return `
      <div class="mt-12" style="padding-top:10px; border-top:1px solid var(--border);">
        <div class="row-between" style="margin-bottom:8px;">
          <span style="font-weight:700; font-size:13px;">성장 추이 <span class="text-xs num">(${hist.length}회)</span></span>
          <div class="row-gap">
            <button type="button" class="btn btn-xs" onclick="ML.openFitnessHistoryModal()">+ 추가</button>
            <button type="button" class="btn btn-xs" onclick="ML.toggleFitHistoryList()">${showFitHistoryList ? '목록 닫기' : '내역 관리'}</button>
          </div>
        </div>
        ${metricTabs}
        <div class="graph-scroll-wrap">
          <div class="fit-bar-strip">${barsHtml}</div>
        </div>
        ${listHtml}
      </div>
    `;
  }

  function renderFitnessCard(pct) {
    const f = state.fitness;
    const { pGrade, sGrade, rGrade } = getFitnessGrades();
    const big3Total = f.bench + f.squat + f.deadlift;
    const cGoals = f.customGoals || [];

    let bodyHtml = '';
    if (f.mode === 'grade') {
      bodyHtml = `
        <div class="stat-row">
          <div>
            <div style="font-weight:600; font-size:13px;">팔굽혀펴기 <span class="grade-badge grade-${pGrade}">${pGrade}</span></div>
            <div class="text-xs">특급 72회 이상</div>
          </div>
          <div class="stepper">
            <button type="button" class="step-btn" onclick="ML.stepFitness('pushups', -1)">-</button>
            <span class="num-editable" onclick="ML.editFitnessNum('pushups')">${f.pushups}회</span>
            <button type="button" class="step-btn" onclick="ML.stepFitness('pushups', 1)">+</button>
          </div>
        </div>

        <div class="stat-row">
          <div>
            <div style="font-weight:600; font-size:13px;">윗몸일으키기 <span class="grade-badge grade-${sGrade}">${sGrade}</span></div>
            <div class="text-xs">특급 86회 이상</div>
          </div>
          <div class="stepper">
            <button type="button" class="step-btn" onclick="ML.stepFitness('situps', -1)">-</button>
            <span class="num-editable" onclick="ML.editFitnessNum('situps')">${f.situps}회</span>
            <button type="button" class="step-btn" onclick="ML.stepFitness('situps', 1)">+</button>
          </div>
        </div>

        <div class="stat-row" style="margin-bottom:0;">
          <div>
            <div style="font-weight:600; font-size:13px;">3km 달리기 <span class="grade-badge grade-${rGrade}">${rGrade}</span></div>
            <div class="text-xs">특급 12:30 이내</div>
          </div>
          <div class="stepper">
            <button type="button" class="step-btn" onclick="ML.stepFitness('runSec', -5)">-</button>
            <span class="num-editable" onclick="ML.editFitnessRun()">${formatSecToMinSec(f.runSec)}</span>
            <button type="button" class="step-btn" onclick="ML.stepFitness('runSec', 5)">+</button>
          </div>
        </div>
        ${renderFitnessGraph()}
      `;
    } else if (f.mode === 'big3') {
      bodyHtml = `
        <div class="row-between" style="margin-bottom:8px;">
          <span class="text-xs">현재 합계 <strong class="num" style="color:var(--accent);">${big3Total}kg</strong></span>
          <span class="text-xs">목표 <span class="num-editable subtle" onclick="ML.editFitnessNum('targetBig3')">${f.targetBig3}kg</span></span>
        </div>
        <div class="bar-track" style="margin-bottom:10px;"><div class="bar-fill" style="width:${pct}%;"></div></div>

        ${[
          { key: 'bench', label: '벤치프레스' },
          { key: 'squat', label: '스쿼트' },
          { key: 'deadlift', label: '데드리프트' }
        ].map(item => `
          <div class="stat-row">
            <strong style="font-size:13px;">${item.label}</strong>
            <div class="stepper">
              <button type="button" class="step-btn" onclick="ML.stepFitness('${item.key}', -5)">-</button>
              <span class="num-editable" onclick="ML.editFitnessNum('${item.key}')">${f[item.key]}kg</span>
              <button type="button" class="step-btn" onclick="ML.stepFitness('${item.key}', 5)">+</button>
            </div>
          </div>
        `).join('')}
        ${renderFitnessGraph()}
      `;
    } else {
      bodyHtml = `
        <div class="row-between" style="margin-bottom:8px;">
          <span class="text-xs">턱걸이, 10km 러닝, 체중 감량 등 나만의 체력 목표</span>
          <button type="button" class="btn btn-xs btn-gold" onclick="ML.openCustomFitnessModal()">+ 목표 추가</button>
        </div>
        ${cGoals.length ? cGoals.map(g => {
          const gid = escHtml(g.id);
          const gp = calcCustomGoalPct(g);
          const dirTag = g.direction === 'down' ? '이하 목표' : '이상 목표';
          return `
            <div class="sub-card">
              <div class="row-between" style="margin-bottom:6px;">
                <div class="row-gap" style="min-width:0;">
                  <strong style="font-size:13px;">${escHtml(g.title)}</strong>
                  <span class="theme-tag">${dirTag}</span>
                </div>
                <button type="button" class="btn btn-xs btn-ghost" onclick="ML.deleteCustomFitness('${gid}')">${ICONS.trash}</button>
              </div>
              <div class="row-between" style="margin-bottom:6px;">
                <span class="text-xs num">달성 ${gp}% · 목표 <span class="num-editable subtle" onclick="ML.editCustomFitnessVal('${gid}', 'target')">${g.target}${escHtml(g.unit)}</span></span>
                <div class="stepper">
                  <button type="button" class="step-btn" onclick="ML.stepCustomFitness('${gid}', -1)">-</button>
                  <span class="num-editable" onclick="ML.editCustomFitnessVal('${gid}', 'current')">${g.current}${escHtml(g.unit)}</span>
                  <button type="button" class="step-btn" onclick="ML.stepCustomFitness('${gid}', 1)">+</button>
                </div>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:${gp}%;"></div></div>
            </div>
          `;
        }).join('') : '<div class="empty-msg">등록된 자유 체력 목표가 없습니다. [+ 목표 추가]로 턱걸이·러닝·체중 등을 추가해 보세요.</div>'}
      `;
    }

    return `
      <div id="theme-card-fitness" class="card">
        <div class="card-head">
          <h2 class="card-title">${ICONS.fitness} 체력 <span class="text-xs num">· ${pct}%</span></h2>
          ${f.mode !== 'custom'
            ? '<button type="button" class="btn btn-xs btn-gold" onclick="ML.recordFitnessSnapshot()">기록 저장</button>'
            : '<button type="button" class="btn btn-xs btn-gold" onclick="ML.openCustomFitnessModal()">+ 목표 추가</button>'}
        </div>

        <div class="seg-tabs seg-tabs-3">
          <button type="button" class="seg-btn ${f.mode === 'grade' ? 'active' : ''}" onclick="ML.setFitnessMode('grade')">체력검정</button>
          <button type="button" class="seg-btn ${f.mode === 'big3' ? 'active' : ''}" onclick="ML.setFitnessMode('big3')">3대 중량</button>
          <button type="button" class="seg-btn ${f.mode === 'custom' ? 'active' : ''}" onclick="ML.setFitnessMode('custom')">자유 목표</button>
        </div>

        ${bodyHtml}
      </div>
    `;
  }

  function renderStarRating(rating) {
    const r = Math.max(0, Math.min(5, Number(rating) || 0));
    let stars = '';
    for (let i = 1; i <= 5; i++) {
      if (r >= i) stars += '<span>★</span>';
      else if (r >= i - 0.5) stars += '<span style="opacity:0.78;">★</span>';
      else stars += '<span class="star-dim">★</span>';
    }
    return `<span class="star-bar">${stars}<span class="text-xs num" style="margin-left:3px; color:${r > 0 ? 'var(--accent)' : 'var(--text-muted)'};">${r > 0 ? r.toFixed(1) : '평가'}</span></span>`;
  }

  function renderBookItem(b) {
    const bid = escHtml(b.id);
    const tot = Math.max(1, Number(b.totalPages) || 1);
    const bp = b.completed ? 100 : Math.min(100, Math.round((Number(b.currentPage || 0) / tot) * 100));
    return `
      <div class="sub-card">
        <div class="row-between" style="margin-bottom:6px;">
          <div style="min-width:0;">
            <strong style="font-size:13px;">${escHtml(b.title)}</strong>
            ${b.author ? `<span class="text-xs"> · ${escHtml(b.author)}</span>` : ''}
          </div>
          <div class="row-gap">
            <button type="button" class="btn btn-xs ${b.completed ? 'btn-gold' : ''}" onclick="ML.toggleBookDone('${bid}')">${b.completed ? '완독' : '읽는 중'}</button>
            <button type="button" class="btn btn-xs btn-ghost" onclick="ML.deleteBook('${bid}')">${ICONS.trash}</button>
          </div>
        </div>
        ${!b.completed ? `
          <div class="row-between" style="margin-bottom:6px;">
            <span class="text-xs num">진도 ${bp}%</span>
            <div class="stepper">
              <button type="button" class="step-btn" onclick="ML.stepBookPage('${bid}', -10)">-</button>
              <span class="num-editable" onclick="ML.editBookPage('${bid}')">${b.currentPage} / ${tot}p</span>
              <button type="button" class="step-btn" onclick="ML.stepBookPage('${bid}', 10)">+</button>
            </div>
          </div>
          <div class="bar-track" style="margin-bottom:8px;"><div class="bar-fill" style="width:${bp}%;"></div></div>
        ` : ''}
        <div class="row-between">
          <div onclick="ML.cycleBookRating('${bid}')">${renderStarRating(b.rating)}</div>
          <button type="button" class="btn btn-xs" onclick="ML.openBookReviewModal('${bid}')">${b.review ? '서평 수정' : '+ 한 줄 서평'}</button>
        </div>
        ${b.review ? `<div class="book-review-box">“${escHtml(b.review)}”</div>` : ''}
      </div>
    `;
  }

  function renderReadingCard(pct) {
    const books = state.reading.books || [];
    const targetBooks = Math.max(1, Number(state.reading.targetBooks || 12));
    const readingBooks = books.filter(b => !b.completed);
    const completedBooks = books.filter(b => b.completed);

    const completedSection = completedBooks.length ? `
      <button type="button" class="collapse-toggle" onclick="ML.toggleCompletedBooks()">
        <span>완독한 책 <strong class="num" style="color:var(--accent);">${completedBooks.length}권</strong></span>
        <span>${showCompletedBooks ? '접기 ▴' : '펼치기 ▾'}</span>
      </button>
      ${showCompletedBooks ? `<div class="collapse-body">${completedBooks.map(renderBookItem).join('')}</div>` : ''}
    ` : '';

    return `
      <div id="theme-card-reading" class="card">
        <div class="card-head">
          <h2 class="card-title">${ICONS.reading} 독서 <span class="text-xs num">· ${pct}%</span></h2>
          <button type="button" class="btn btn-xs btn-gold" onclick="ML.openBookModal()">+ 도서 추가</button>
        </div>

        <div class="row-between" style="margin-bottom:7px;">
          <span class="text-xs num">완독 <strong style="color:var(--accent);">${completedBooks.length}권</strong> · 읽는 중 ${readingBooks.length}권</span>
          <span class="text-xs">목표 <span class="num-editable subtle" onclick="ML.editReadingTarget()">${targetBooks}권</span></span>
        </div>
        <div class="bar-track" style="margin-bottom:11px;"><div class="bar-fill" style="width:${pct}%;"></div></div>

        ${readingBooks.length
          ? readingBooks.map(renderBookItem).join('')
          : `<div class="empty-msg">${completedBooks.length ? '현재 읽고 있는 도서가 없습니다. 새 책을 추가해 보세요.' : '등록된 도서가 없습니다.'}</div>`}

        ${completedSection}
      </div>
    `;
  }

  function renderLearningCard(pct) {
    const items = state.learning.items || [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return `
      <div id="theme-card-learning" class="card">
        <div class="card-head">
          <h2 class="card-title">${ICONS.learning} 학습 <span class="text-xs num">· ${pct}%</span></h2>
          <button type="button" class="btn btn-xs btn-gold" onclick="ML.openLearningModal()">+ 목표 추가</button>
        </div>
        ${items.length ? items.map(it => {
          const lid = escHtml(it.id);
          const tot = Math.max(1, Number(it.total) || 1);
          const lp = Math.min(100, Math.round((Number(it.current || 0) / tot) * 100));
          let ddayTag = '';
          if (it.examDate) {
            const diff = Math.ceil((new Date(it.examDate + 'T00:00:00') - today) / 86400000);
            ddayTag = `<span class="theme-tag num">${diff >= 0 ? `D-${diff}` : `D+${Math.abs(diff)}`}</span>`;
          }
          return `
            <div class="sub-card">
              <div class="row-between" style="margin-bottom:6px;">
                <div class="row-gap" style="min-width:0;">
                  <strong style="font-size:13px;">${escHtml(it.title)}</strong>
                  ${ddayTag}
                </div>
                <button type="button" class="btn btn-xs btn-ghost" onclick="ML.deleteLearning('${lid}')">${ICONS.trash}</button>
              </div>
              <div class="row-between" style="margin-bottom:6px;">
                <span class="text-xs num">진도 ${lp}%</span>
                <div class="stepper">
                  <button type="button" class="step-btn" onclick="ML.stepLearning('${lid}', -1)">-</button>
                  <span class="num-editable" onclick="ML.editLearningCurrent('${lid}')">${it.current} / ${tot}${escHtml(it.unit || '회')}</span>
                  <button type="button" class="step-btn" onclick="ML.stepLearning('${lid}', 1)">+</button>
                </div>
              </div>
              <div class="bar-track"><div class="bar-fill" style="width:${lp}%;"></div></div>
            </div>
          `;
        }).join('') : '<div class="empty-msg">등록된 학습·자격증 목표가 없습니다.</div>'}
      </div>
    `;
  }

  function renderFinanceCard(pct) {
    const fin = state.finance;
    const recordsSum = getFinanceRecordsSum();

    const byMonth = {};
    for (const r of (fin.monthlyRecords || [])) {
      byMonth[r.month] = Math.round(((byMonth[r.month] || 0) + Number(r.amount || 0)) * 10) / 10;
    }
    const monthKeys = Object.keys(byMonth).sort();
    const maxM = Math.max(1, ...monthKeys.map(k => byMonth[k]));

    const milDue = computeDueEntries(fin.militarySaving);
    const milTotal = milDue.reduce((s, d) => s + d.amount, 0);
    const baseDue = computeDueEntries(fin.baseSaving);
    const baseTotal = baseDue.reduce((s, d) => s + d.amount, 0);

    const chartHtml = monthKeys.length ? `
      <div class="graph-scroll-wrap" style="margin-bottom:6px;">
        <div class="finance-bar-strip">
          ${monthKeys.map(k => {
            const hPx = Math.max(8, Math.round((byMonth[k] / maxM) * 56));
            const shortLabel = `${k.slice(2, 4)}.${k.slice(5, 7)}`;
            return `
              <div class="finance-bar-col">
                <span style="font-size:10px; color:var(--accent); font-weight:700;">${byMonth[k]}</span>
                <div class="finance-bar-pillar" style="height:${hPx}px;"></div>
                <span style="font-size:10px; color:var(--text-muted);">${shortLabel}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    ` : '';

    const recSorted = [...(fin.monthlyRecords || [])].sort((a, b) => b.month.localeCompare(a.month));

    const renderAutoRuleCard = (cfgKey, title, subtitle, dueList, dueTotal, recalcFn) => {
      const cfg = fin[cfgKey];
      return `
        <div class="sub-card">
          <div class="row-between" style="margin-bottom:8px;">
            <div>
              <strong style="font-size:13px;">${title}</strong>
              <div class="text-xs">${subtitle}</div>
            </div>
            <label class="switch">
              <input type="checkbox" ${cfg.enabled ? 'checked' : ''} onchange="ML.toggleAutoSaving('${cfgKey}', this.checked)" />
              <span class="switch-slider"></span>
            </label>
          </div>

          <div class="row-between" style="margin-bottom:6px;">
            <span class="text-xs">시작월</span>
            <input type="month" class="input-compact-month" value="${escHtml(cfg.startMonth || getCurrentYM())}" onchange="ML.setAutoSavingMonth('${cfgKey}', 'startMonth', this.value)" />
          </div>

          <div class="row-between" style="margin-bottom:7px;">
            <span class="text-xs">종료월 (선택)</span>
            <div class="row-gap">
              <input type="month" class="input-compact-month" value="${escHtml(cfg.endMonth || '')}" min="${escHtml(cfg.startMonth || '')}" onchange="ML.setAutoSavingMonth('${cfgKey}', 'endMonth', this.value)" />
              ${cfg.endMonth ? `<button type="button" class="btn btn-xs" onclick="ML.setAutoSavingMonth('${cfgKey}', 'endMonth', '')">${ICONS.trash}</button>` : ''}
            </div>
          </div>

          <div class="row-between" style="margin-bottom:7px;">
            <span class="text-xs">월 저축액 <span class="num-editable" onclick="ML.editAutoSaving('${cfgKey}', 'monthlyAmount')">${cfg.monthlyAmount}만원</span></span>
            <span class="text-xs">매월 <span class="num-editable subtle" onclick="ML.editAutoSaving('${cfgKey}', 'depositDay')">${cfg.depositDay}일</span></span>
          </div>

          <div class="row-between" style="padding-top:6px; border-top:1px solid var(--border);">
            <span class="text-xs num" style="color:${cfg.enabled ? 'var(--emerald)' : 'var(--text-muted)'}; font-weight:600;">
              ${cfg.enabled ? `${dueList.length}회 · 총 ${dueTotal.toLocaleString()}만원 반영` : '비활성 상태'}
            </span>
            ${cfg.enabled ? `<button type="button" class="btn btn-xs" onclick="ML.${recalcFn}(true)">${ICONS.refresh} 재계산</button>` : ''}
          </div>
        </div>
      `;
    };

    const baseBalanceInfo = fin.baseBalance > 0 ? `
      <div class="row-between" style="margin-bottom:8px; padding:6px 9px; border-radius:8px; background:var(--surface-2); border:1px solid var(--border);">
        <span class="text-xs num">기초 잔액 ${fin.baseBalance.toLocaleString()}만 + 기록 합계 ${recordsSum.toLocaleString()}만</span>
        <button type="button" class="btn btn-xs" onclick="ML.resetBaseBalance()">기초잔액 0원</button>
      </div>
    ` : '';

    return `
      <div id="theme-card-finance" class="card">
        <div class="card-head">
          <h2 class="card-title">${ICONS.finance} 재테크 <span class="text-xs num">· ${pct}%</span></h2>
          <button type="button" class="btn btn-xs btn-gold" onclick="ML.openFinanceRecordModal()">+ 저축 기록</button>
        </div>

        <div class="row-between" style="margin-bottom:8px;">
          <div>
            <div class="text-xs">현재 누적 저축</div>
            <span class="num-editable" style="font-size:16px;" onclick="ML.editFinanceMain('currentAmount')">${fin.currentAmount.toLocaleString()}만원</span>
          </div>
          <div style="text-align:right;">
            <div class="text-xs">전역 목표 금액</div>
            <span class="num-editable subtle" style="font-size:15px;" onclick="ML.editFinanceMain('targetAmount')">${fin.targetAmount.toLocaleString()}만원</span>
          </div>
        </div>
        ${baseBalanceInfo}
        <div class="bar-track" style="margin-bottom:12px;">
          <div class="bar-fill" style="width:${pct}%;"></div>
        </div>

        ${renderAutoRuleCard('militarySaving', '군적금 자동 납입', '설정한 기간의 군적금 회차를 자동 합산', milDue, milTotal, 'recalculateMilitarySavings')}
        ${renderAutoRuleCard('baseSaving', '월 기본 자동저축', '군적금 외 고정 저축 자동 합산', baseDue, baseTotal, 'recalculateBaseSavings')}

        <div class="mt-12">
          <div class="row-between" style="margin-bottom:6px;">
            <span style="font-weight:700; font-size:13px;">월별 저축 내역</span>
            <span class="text-xs num">${recSorted.length}건 · ${recordsSum.toLocaleString()}만원</span>
          </div>
          ${chartHtml}
          <div style="max-height:240px; overflow-y:auto;">
            ${recSorted.length ? recSorted.map(rec => {
              const rid = escHtml(rec.id);
              return `
                <div class="stat-row" style="padding:7px 9px; margin-bottom:5px;">
                  <div style="min-width:0;">
                    <strong class="num" style="font-size:12px;">${escHtml(rec.month)}</strong>
                    <span class="num" style="color:var(--emerald); font-weight:700; margin-left:6px;">+${rec.amount}만원</span>
                    <div class="text-xs">${escHtml(rec.memo || (rec.source === 'manual' ? '수동 저축' : '자동 적립'))}</div>
                  </div>
                  <div class="row-gap">
                    <button type="button" class="btn btn-xs" onclick="ML.openFinanceRecordModal('${rid}')">수정</button>
                    <button type="button" class="btn btn-xs btn-ghost" onclick="ML.deleteFinanceRecord('${rid}')">${ICONS.trash}</button>
                  </div>
                </div>
              `;
            }).join('') : '<div class="empty-msg">저축 내역이 아직 없습니다.</div>'}
          </div>
        </div>
      </div>
    `;
  }

  function renderDischargeCard(pct) {
    const goals = state.discharge.goals || [];
    return `
      <div id="theme-card-discharge" class="card">
        <div class="card-head">
          <h2 class="card-title">${ICONS.discharge} 전역 준비 <span class="text-xs num">· ${pct}%</span></h2>
          <button type="button" class="btn btn-xs btn-gold" onclick="ML.openGoalModal()">+ 목표 추가</button>
        </div>
        ${goals.length > 1 ? '<div class="text-xs" style="margin:-4px 0 9px; color:var(--text-muted);">왼쪽 핸들(⋮⋮)을 꾹 누른 채 위아래로 드래그해 순서를 바꿀 수 있습니다.</div>' : ''}

        <div id="discharge-goals-list">
        ${goals.length ? goals.map(g => {
          const gid = escHtml(g.id);
          const ms = g.milestones || [];
          const doneCount = ms.filter(m => m.done).length;
          const gp = ms.length ? Math.round((doneCount / ms.length) * 100) : 0;

          return `
            <div class="sub-card goal-card" data-goal-id="${gid}">
              <div class="row-between" style="margin-bottom:6px;">
                <div class="row-gap" style="min-width:0; flex:1;">
                  <button type="button" class="drag-handle goal-drag-handle" aria-label="목표 순서 이동" title="꾹 눌러서 순서 이동">${ICONS.grip}</button>
                  <strong style="font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escHtml(g.title)}</strong>
                </div>
                <div class="row-gap" style="flex-shrink:0;">
                  <span class="text-xs num">${doneCount}/${ms.length} (${gp}%)</span>
                  <button type="button" class="btn btn-xs" onclick="ML.openMilestoneModal('${gid}')">+ 단계</button>
                  <button type="button" class="btn btn-xs btn-ghost" onclick="ML.deleteGoal('${gid}')">${ICONS.trash}</button>
                </div>
              </div>
              <div class="bar-track" style="margin-bottom:8px;"><div class="bar-fill" style="width:${gp}%;"></div></div>

              <div class="ms-list" data-goal-id="${gid}">
              ${ms.length ? ms.map(m => {
                const mid = escHtml(m.id);
                return `
                  <div class="milestone-row" data-ms-id="${mid}">
                    <button type="button" class="drag-handle ms-drag-handle" style="width:22px; height:24px;" aria-label="단계 순서 이동" title="꾹 눌러서 순서 이동">${ICONS.grip}</button>
                    <div class="row-gap" style="flex:1; min-width:0; cursor:pointer;" onclick="ML.toggleMilestone('${gid}', '${mid}')">
                      <span class="check-circle ${m.done ? 'checked' : ''}" style="width:18px; height:18px;">
                        ${m.done ? ICONS.check : ''}
                      </span>
                      <span style="font-size:12px; ${m.done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escHtml(m.text)}</span>
                    </div>
                    <button type="button" class="btn btn-xs btn-ghost" onclick="ML.deleteMilestone('${gid}', '${mid}')">${ICONS.trash}</button>
                  </div>
                `;
              }).join('') : '<div class="text-xs">세부 단계를 추가해 진행도를 체크하세요.</div>'}
              </div>
            </div>
          `;
        }).join('') : '<div class="empty-msg">등록된 전역 준비 목표가 없습니다.</div>'}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // LONG-PRESS DRAG-TO-REORDER ENGINE (Discharge Goals & Milestones)
  // =========================================================================
  function attachLongPressDrag({ container, itemSelector, handleSelector, onReorder }) {
    if (!container) return;
    const handles = container.querySelectorAll(handleSelector);
    handles.forEach(handle => {
      handle.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        const item = handle.closest(itemSelector);
        if (!item || item.parentElement !== container) return;

        e.preventDefault();
        e.stopPropagation();

        const pointerId = e.pointerId;
        let lastY = e.clientY;
        let isDragging = false;
        let scrollRaf = null;
        handle.classList.add('pressing');

        const autoScrollStep = () => {
          if (!isDragging) return;
          const edge = 88;
          if (lastY < edge) {
            window.scrollBy(0, -Math.max(4, (edge - lastY) * 0.22));
          } else if (lastY > window.innerHeight - edge) {
            window.scrollBy(0, Math.max(4, (lastY - (window.innerHeight - edge)) * 0.22));
          }
          scrollRaf = requestAnimationFrame(autoScrollStep);
        };

        const startDrag = () => {
          isDragging = true;
          item.classList.add('dragging');
          if (navigator.vibrate) {
            try { navigator.vibrate(15); } catch (err) {}
          }
          try { handle.setPointerCapture(pointerId); } catch (err) {}
          scrollRaf = requestAnimationFrame(autoScrollStep);
        };

        const holdTimer = setTimeout(startDrag, 150);

        const onMove = (ev) => {
          if (ev.pointerId !== pointerId) return;
          lastY = ev.clientY;
          if (!isDragging) return;
          ev.preventDefault();

          const siblings = Array.from(container.children).filter(
            el => el.matches(itemSelector) && el !== item
          );
          for (const sib of siblings) {
            const rect = sib.getBoundingClientRect();
            const midY = rect.top + rect.height / 2;
            if (ev.clientY < midY) {
              if (item.nextElementSibling !== sib) {
                container.insertBefore(item, sib);
              }
              return;
            }
          }
          if (siblings.length) {
            const lastSib = siblings[siblings.length - 1];
            const rect = lastSib.getBoundingClientRect();
            if (ev.clientY >= rect.top + rect.height / 2) {
              container.appendChild(item);
            }
          }
        };

        const cleanup = (ev) => {
          if (ev && ev.pointerId !== pointerId) return;
          clearTimeout(holdTimer);
          cancelAnimationFrame(scrollRaf);
          handle.classList.remove('pressing');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', cleanup);
          window.removeEventListener('pointercancel', cleanup);
          try { handle.releasePointerCapture(pointerId); } catch (err) {}

          if (isDragging) {
            item.classList.remove('dragging');
            const newOrder = Array.from(container.children).filter(el => el.matches(itemSelector));
            onReorder(newOrder);
          } else {
            showToast('왼쪽 핸들(⋮⋮)을 꾹 누른 채 위아래로 드래그해 순서를 바꾸세요.');
          }
        };

        window.addEventListener('pointermove', onMove, { passive: false });
        window.addEventListener('pointerup', cleanup);
        window.addEventListener('pointercancel', cleanup);
      });
    });
  }

  function bindDischargeDrag() {
    const goalsList = document.getElementById('discharge-goals-list');
    if (goalsList) {
      attachLongPressDrag({
        container: goalsList,
        itemSelector: '.goal-card',
        handleSelector: '.goal-drag-handle',
        onReorder: (orderedEls) => {
          const idOrder = orderedEls.map(el => el.dataset.goalId);
          const map = new Map((state.discharge.goals || []).map(g => [String(g.id), g]));
          const reordered = idOrder.map(id => map.get(String(id))).filter(Boolean);
          if (reordered.length === state.discharge.goals.length) {
            state.discharge.goals = reordered;
            saveState();
            renderThemes();
          }
        }
      });
    }

    document.querySelectorAll('.ms-list').forEach(msList => {
      const gid = msList.dataset.goalId;
      attachLongPressDrag({
        container: msList,
        itemSelector: '.milestone-row',
        handleSelector: '.ms-drag-handle',
        onReorder: (orderedEls) => {
          const g = (state.discharge.goals || []).find(x => sameId(x.id, gid));
          if (!g) return;
          const idOrder = orderedEls.map(el => el.dataset.msId);
          const map = new Map((g.milestones || []).map(m => [String(m.id), m]));
          const reordered = idOrder.map(id => map.get(String(id))).filter(Boolean);
          if (reordered.length === g.milestones.length) {
            g.milestones = reordered;
            saveState();
            renderThemes();
          }
        }
      });
    });
  }

  // =========================================================================
  // THEME ACTIONS
  // =========================================================================
  function setFitnessMode(mode) {
    state.fitness.mode = mode;
    saveState();
    renderThemes();
  }

  function setFitGraphMetric(metric) {
    fitGraphMetric = metric;
    renderThemes();
  }

  function toggleFitHistoryList() {
    showFitHistoryList = !showFitHistoryList;
    renderThemes();
  }

  function stepFitness(field, delta) {
    const min = field === 'runSec' ? 300 : 0;
    state.fitness[field] = Math.max(min, Number(state.fitness[field] || 0) + delta);
    saveState();
    renderThemes();
  }

  function editFitnessNum(field) {
    const labels = {
      pushups: ['팔굽혀펴기 기록', '회'],
      situps: ['윗몸일으키기 기록', '회'],
      bench: ['벤치프레스', 'kg'],
      squat: ['스쿼트', 'kg'],
      deadlift: ['데드리프트', 'kg'],
      targetBig3: ['3대 중량 목표', 'kg']
    };
    const [title, unit] = labels[field] || ['수치 입력', ''];
    openNumModal({
      title,
      value: state.fitness[field],
      unit,
      min: field === 'targetBig3' ? 1 : 0,
      max: 1000,
      integer: true,
      onConfirm: (v) => {
        state.fitness[field] = v;
        saveState();
        renderThemes();
      }
    });
  }

  function editFitnessRun() {
    const curMin = Math.floor(state.fitness.runSec / 60);
    const curSec = state.fitness.runSec % 60;
    openEditModal('3km 달리기 기록', `
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div class="form-field">
          <label class="form-label">분</label>
          <input id="run-min" type="number" class="input" value="${curMin}" />
        </div>
        <div class="form-field">
          <label class="form-label">초</label>
          <input id="run-sec" type="number" class="input" value="${curSec}" />
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button type="button" class="btn btn-primary btn-full" onclick="ML.submitFitnessRun()">저장</button>
      </div>
    `);
  }

  function submitFitnessRun() {
    const m = Math.max(5, Math.min(40, parseInt(document.getElementById('run-min').value, 10) || 13));
    const s = Math.max(0, Math.min(59, parseInt(document.getElementById('run-sec').value, 10) || 0));
    state.fitness.runSec = m * 60 + s;
    saveState();
    closeEditModal();
    renderThemes();
  }

  function recordFitnessSnapshot() {
    const today = getTodayStr();
    const big3 = state.fitness.bench + state.fitness.squat + state.fitness.deadlift;
    const existing = (state.fitness.history || []).find(h => h.date === today);
    if (existing) {
      existing.pushups = state.fitness.pushups;
      existing.situps = state.fitness.situps;
      existing.runSec = state.fitness.runSec;
      existing.big3 = big3;
    } else {
      state.fitness.history.push({
        id: uid('fh'),
        date: today,
        pushups: state.fitness.pushups,
        situps: state.fitness.situps,
        runSec: state.fitness.runSec,
        big3
      });
    }
    saveState();
    renderThemes();
    showToast('현재 체력 기록이 추이 그래프에 저장되었습니다.');
  }

  function openFitnessHistoryModal() {
    const f = state.fitness;
    const big3 = f.bench + f.squat + f.deadlift;
    const rMin = Math.floor(f.runSec / 60);
    const rSec = f.runSec % 60;
    openEditModal('측정 기록 날짜별 추가', `
      <div class="form-field">
        <label class="form-label">측정 날짜</label>
        <input id="fh-date" type="date" class="input" value="${getTodayStr()}" />
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div class="form-field">
          <label class="form-label">팔굽혀펴기 (회)</label>
          <input id="fh-push" type="number" class="input" value="${f.pushups}" />
        </div>
        <div class="form-field">
          <label class="form-label">윗몸일으키기 (회)</label>
          <input id="fh-sit" type="number" class="input" value="${f.situps}" />
        </div>
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px;">
        <div class="form-field">
          <label class="form-label">3km (분)</label>
          <input id="fh-rmin" type="number" class="input" value="${rMin}" />
        </div>
        <div class="form-field">
          <label class="form-label">3km (초)</label>
          <input id="fh-rsec" type="number" class="input" value="${rSec}" />
        </div>
        <div class="form-field">
          <label class="form-label">3대 합계 (kg)</label>
          <input id="fh-big3" type="number" class="input" value="${big3}" />
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button type="button" class="btn btn-primary btn-full" onclick="ML.submitFitnessHistory()">저장</button>
      </div>
    `);
  }

  function submitFitnessHistory() {
    const date = document.getElementById('fh-date').value || getTodayStr();
    const pushups = Math.max(0, parseInt(document.getElementById('fh-push').value, 10) || 0);
    const situps = Math.max(0, parseInt(document.getElementById('fh-sit').value, 10) || 0);
    const rMin = Math.max(5, parseInt(document.getElementById('fh-rmin').value, 10) || 13);
    const rSec = Math.max(0, Math.min(59, parseInt(document.getElementById('fh-rsec').value, 10) || 0));
    const big3 = Math.max(0, parseInt(document.getElementById('fh-big3').value, 10) || 0);

    const existing = (state.fitness.history || []).find(h => h.date === date);
    if (existing) {
      existing.pushups = pushups;
      existing.situps = situps;
      existing.runSec = rMin * 60 + rSec;
      existing.big3 = big3;
    } else {
      state.fitness.history.push({
        id: uid('fh'),
        date,
        pushups,
        situps,
        runSec: rMin * 60 + rSec,
        big3
      });
    }
    saveState();
    closeEditModal();
    renderThemes();
    showToast('측정 기록이 추가되었습니다.');
  }

  function deleteFitnessHistory(id) {
    state.fitness.history = (state.fitness.history || []).filter(h => !sameId(h.id, id));
    saveState();
    renderThemes();
  }

  // Custom Fitness Goals
  function openCustomFitnessModal() {
    openEditModal('자유 체력 목표 추가', `
      <div class="form-field">
        <label class="form-label">목표명</label>
        <input id="cf-title" class="input" placeholder="예: 턱걸이, 10km 러닝, 체중 감량" />
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div class="form-field">
          <label class="form-label">현재 수치</label>
          <input id="cf-cur" type="number" step="any" class="input" value="0" />
        </div>
        <div class="form-field">
          <label class="form-label">목표 수치</label>
          <input id="cf-tgt" type="number" step="any" class="input" value="20" />
        </div>
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div class="form-field">
          <label class="form-label">단위</label>
          <input id="cf-unit" class="input" value="회" placeholder="회, km, kg, 분" />
        </div>
        <div class="form-field">
          <label class="form-label">달성 방향</label>
          <select id="cf-dir" class="select">
            <option value="up">목표 이상 (증가)</option>
            <option value="down">목표 이하 (감소/단축)</option>
          </select>
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button type="button" class="btn btn-primary btn-full" onclick="ML.submitCustomFitness()">추가</button>
      </div>
    `);
  }

  function submitCustomFitness() {
    const title = document.getElementById('cf-title').value.trim();
    const current = Math.max(0, Number(document.getElementById('cf-cur').value) || 0);
    const target = Math.max(0.1, Number(document.getElementById('cf-tgt').value) || 10);
    const unit = document.getElementById('cf-unit').value.trim() || '회';
    const direction = document.getElementById('cf-dir').value === 'down' ? 'down' : 'up';
    if (!title) { showToast('목표명을 입력해 주세요.'); return; }
    if (!assertSafeText(title, '체력 목표')) return;

    if (!Array.isArray(state.fitness.customGoals)) state.fitness.customGoals = [];
    state.fitness.customGoals.push({
      id: uid('fg'),
      title,
      current,
      target,
      unit,
      direction
    });
    saveState();
    closeEditModal();
    renderThemes();
  }

  function stepCustomFitness(id, delta) {
    const g = (state.fitness.customGoals || []).find(x => sameId(x.id, id));
    if (!g) return;
    g.current = Math.max(0, Math.round((Number(g.current || 0) + delta) * 10) / 10);
    saveState();
    renderThemes();
  }

  function editCustomFitnessVal(id, field) {
    const g = (state.fitness.customGoals || []).find(x => sameId(x.id, id));
    if (!g) return;
    openNumModal({
      title: `${g.title} ${field === 'target' ? '목표 수치' : '현재 수치'}`,
      value: g[field],
      unit: g.unit || '',
      min: field === 'target' ? 0.1 : 0,
      max: 10000,
      onConfirm: (v) => {
        g[field] = v;
        saveState();
        renderThemes();
      }
    });
  }

  function deleteCustomFitness(id) {
    state.fitness.customGoals = (state.fitness.customGoals || []).filter(x => !sameId(x.id, id));
    saveState();
    renderThemes();
  }

  // Reading
  function editReadingTarget() {
    openNumModal({
      title: '전역 목표 독서 권수',
      value: state.reading.targetBooks || 12,
      unit: '권',
      min: 1,
      max: 500,
      integer: true,
      onConfirm: (v) => {
        state.reading.targetBooks = v;
        saveState();
        renderThemes();
      }
    });
  }

  function toggleCompletedBooks() {
    showCompletedBooks = !showCompletedBooks;
    renderThemes();
  }

  function openBookModal() {
    openEditModal('도서 추가', `
      <div class="form-field">
        <label class="form-label">도서명</label>
        <input id="bk-title" class="input" placeholder="책 제목" />
      </div>
      <div class="form-field">
        <label class="form-label">저자 (선택)</label>
        <input id="bk-author" class="input" placeholder="저자명" />
      </div>
      <div class="form-field">
        <label class="form-label">전체 페이지</label>
        <div class="input-with-unit">
          <input id="bk-total" type="number" class="input" value="300" />
          <span class="input-unit-suffix">쪽</span>
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button type="button" class="btn btn-primary btn-full" onclick="ML.submitBook()">추가</button>
      </div>
    `);
  }

  function submitBook() {
    const title = document.getElementById('bk-title').value.trim();
    const author = document.getElementById('bk-author').value.trim();
    const totalPages = Math.max(1, parseInt(document.getElementById('bk-total').value, 10) || 200);
    if (!title) { showToast('도서명을 입력해 주세요.'); return; }
    if (!assertSafeText(title + ' ' + author, '도서 정보')) return;

    state.reading.books.push({
      id: uid('bk'),
      title,
      author,
      currentPage: 0,
      totalPages,
      completed: false,
      rating: 0,
      review: ''
    });
    saveState();
    closeEditModal();
    renderThemes();
  }

  function stepBookPage(id, delta) {
    const b = state.reading.books.find(x => sameId(x.id, id));
    if (!b) return;
    b.currentPage = Math.max(0, Math.min(b.totalPages, Number(b.currentPage || 0) + delta));
    b.completed = b.currentPage >= b.totalPages;
    saveState();
    renderThemes();
    if (b.completed) showToast(`『${b.title}』 완독! 하단 완독 목록으로 이동했습니다.`);
  }

  function editBookPage(id) {
    const b = state.reading.books.find(x => sameId(x.id, id));
    if (!b) return;
    openNumModal({
      title: `『${b.title}』 현재 페이지`,
      value: b.currentPage,
      unit: '쪽',
      min: 0,
      max: b.totalPages,
      integer: true,
      onConfirm: (v) => {
        b.currentPage = v;
        b.completed = b.currentPage >= b.totalPages;
        saveState();
        renderThemes();
        if (b.completed) showToast(`『${b.title}』 완독! 하단 완독 목록으로 이동했습니다.`);
      }
    });
  }

  function toggleBookDone(id) {
    const b = state.reading.books.find(x => sameId(x.id, id));
    if (!b) return;
    b.completed = !b.completed;
    if (b.completed) b.currentPage = b.totalPages;
    saveState();
    renderThemes();
    if (b.completed) showToast(`『${b.title}』 완독 처리되었습니다.`);
  }

  function cycleBookRating(id) {
    const b = state.reading.books.find(x => sameId(x.id, id));
    if (!b) return;
    const cur = Number(b.rating || 0);
    b.rating = cur >= 5 ? 0 : Math.round((cur + 0.5) * 10) / 10;
    saveState();
    renderThemes();
  }

  function openBookReviewModal(id) {
    const b = state.reading.books.find(x => sameId(x.id, id));
    if (!b) return;
    const ratingOpts = [0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0];
    openEditModal(`『${b.title}』 평가 및 서평`, `
      <div class="form-field">
        <label class="form-label">별점</label>
        <select id="bkr-rating" class="select">
          ${ratingOpts.map(v => `<option value="${v}" ${Number(b.rating || 0) === v ? 'selected' : ''}>${v === 0 ? '미평가' : `${v.toFixed(1)}점`}</option>`).join('')}
        </select>
      </div>
      <div class="form-field">
        <label class="form-label">한 줄 서평</label>
        <textarea id="bkr-review" class="textarea" placeholder="인상 깊었던 문장이나 느낀 점을 남겨보세요.">${escHtml(b.review || '')}</textarea>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button type="button" class="btn btn-primary btn-full" onclick="ML.submitBookReview('${escHtml(id)}')">저장</button>
      </div>
    `);
  }

  function submitBookReview(id) {
    const b = state.reading.books.find(x => sameId(x.id, id));
    if (!b) return;
    const rating = Number(document.getElementById('bkr-rating').value) || 0;
    const review = document.getElementById('bkr-review').value.trim();
    if (!assertSafeText(review, '한 줄 서평')) return;

    b.rating = rating;
    b.review = review;
    saveState();
    closeEditModal();
    renderThemes();
    showToast('도서 평가가 저장되었습니다.');
  }

  function deleteBook(id) {
    state.reading.books = state.reading.books.filter(x => !sameId(x.id, id));
    saveState();
    renderThemes();
  }

  // Learning
  function openLearningModal() {
    openEditModal('학습·자격증 목표 추가', `
      <div class="form-field">
        <label class="form-label">목표명</label>
        <input id="ln-title" class="input" placeholder="예: 정보처리기사, 토익 RC" />
      </div>
      <div class="form-field">
        <label class="form-label">시험·목표일 (선택)</label>
        <input id="ln-date" type="date" class="input" />
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div class="form-field">
          <label class="form-label">목표 분량</label>
          <input id="ln-total" type="number" class="input" value="30" />
        </div>
        <div class="form-field">
          <label class="form-label">단위</label>
          <input id="ln-unit" class="input" value="강" placeholder="강, day, 챕터, page" />
        </div>
      </div>
      <div class="form-field" style="margin-top:-4px;">
        <div id="ln-unit-presets" class="pill-row">
          ${['강', 'day', '챕터', 'page', '회'].map(u =>
            `<button type="button" class="pill ${u === '강' ? 'active' : ''}" data-unit="${u}" onclick="ML.setLearningUnit('${u}')">${u}</button>`
          ).join('')}
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button type="button" class="btn btn-primary btn-full" onclick="ML.submitLearning()">추가</button>
      </div>
    `);
  }

  function setLearningUnit(unit) {
    const input = document.getElementById('ln-unit');
    if (input) input.value = unit;
    document.querySelectorAll('#ln-unit-presets .pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.unit === unit);
    });
  }

  function submitLearning() {
    const title = document.getElementById('ln-title').value.trim();
    const examDate = document.getElementById('ln-date').value || '';
    const total = Math.max(1, parseInt(document.getElementById('ln-total').value, 10) || 10);
    const unit = document.getElementById('ln-unit').value.trim() || '회';
    if (!title) { showToast('목표명을 입력해 주세요.'); return; }
    if (!assertSafeText(title, '학습 목표')) return;

    state.learning.items.push({
      id: uid('ln'),
      title,
      examDate,
      current: 0,
      total,
      unit
    });
    saveState();
    closeEditModal();
    renderThemes();
  }

  function stepLearning(id, delta) {
    const it = state.learning.items.find(x => sameId(x.id, id));
    if (!it) return;
    it.current = Math.max(0, Math.min(it.total, Number(it.current || 0) + delta));
    saveState();
    renderThemes();
  }

  function editLearningCurrent(id) {
    const it = state.learning.items.find(x => sameId(x.id, id));
    if (!it) return;
    openNumModal({
      title: `${it.title} 진행량`,
      value: it.current,
      unit: it.unit || '회',
      min: 0,
      max: it.total,
      integer: true,
      onConfirm: (v) => {
        it.current = v;
        saveState();
        renderThemes();
      }
    });
  }

  function deleteLearning(id) {
    state.learning.items = state.learning.items.filter(x => !sameId(x.id, id));
    saveState();
    renderThemes();
  }

  // Finance
  function editFinanceMain(field) {
    const isCur = field === 'currentAmount';
    openNumModal({
      title: isCur ? '현재 누적 저축액 보정' : '전역 목표 저축액',
      desc: isCur ? '입력한 금액에 맞춰 기초 잔액이 자동 조정됩니다' : '전역 전 목표 금액을 입력하세요',
      value: state.finance[field],
      unit: '만원',
      min: field === 'targetAmount' ? 1 : 0,
      max: 100000,
      onConfirm: (v) => {
        if (isCur) {
          const recSum = getFinanceRecordsSum();
          state.finance.baseBalance = Math.max(0, Math.round((v - recSum) * 10) / 10);
          syncFinanceTotal();
        } else {
          state.finance.targetAmount = v;
        }
        saveState();
        renderThemes();
      }
    });
  }

  function resetBaseBalance() {
    state.finance.baseBalance = 0;
    syncFinanceTotal();
    saveState();
    renderThemes();
    showToast('기초 잔액을 0원으로 초기화했습니다.');
  }

  function setAutoSavingMonth(cfgKey, field, ym) {
    const cfg = state.finance[cfgKey];
    if (!cfg) return;
    if (field === 'startMonth' && !ym) return;
    if (field === 'endMonth' && ym && cfg.startMonth && ym < cfg.startMonth) {
      showToast('종료월은 시작월보다 빠를 수 없습니다.');
      renderThemes();
      return;
    }
    cfg[field] = ym || '';
    if (field === 'startMonth' && cfg.endMonth && cfg.endMonth < cfg.startMonth) {
      cfg.endMonth = '';
    }
    if (cfg.enabled) {
      recalculateAutoSaving(cfgKey, true);
    } else {
      saveState();
      showToast('기간이 저장되었습니다.');
    }
    renderThemes();
  }

  function toggleAutoSaving(key, checked) {
    const cfg = state.finance[key];
    if (!cfg) return;
    cfg.enabled = checked;
    if (checked && !cfg.startMonth) {
      cfg.startMonth = getCurrentYM();
    }
    recalculateAutoSaving(key, true);
    renderThemes();
  }

  function editAutoSaving(key, field) {
    const isDay = field === 'depositDay';
    const label = key === 'militarySaving' ? '군적금' : '월 기본 자동저축';
    openNumModal({
      title: `${label} ${isDay ? '매월 납입일' : '월 저축액'}`,
      value: state.finance[key][field],
      unit: isDay ? '일' : '만원',
      min: isDay ? 1 : 0,
      max: isDay ? 31 : 10000,
      integer: isDay,
      onConfirm: (v) => {
        state.finance[key][field] = v;
        if (state.finance[key].enabled) {
          recalculateAutoSaving(key, true);
        } else {
          saveState();
        }
        renderThemes();
      }
    });
  }

  function openFinanceRecordModal(editId = null) {
    const ex = editId ? state.finance.monthlyRecords.find(r => sameId(r.id, editId)) : null;
    openEditModal(ex ? '저축 기록 수정' : '저축 기록 추가', `
      <div class="form-field">
        <label class="form-label">연-월</label>
        <input id="fr-month" type="month" class="input" value="${escHtml(ex?.month || getCurrentYM())}" />
      </div>
      <div class="form-field">
        <label class="form-label">금액</label>
        <div class="input-with-unit">
          <input id="fr-amt" type="number" step="any" class="input" value="${ex ? ex.amount : 20}" />
          <span class="input-unit-suffix">만원</span>
        </div>
      </div>
      <div class="form-field">
        <label class="form-label">메모 (선택)</label>
        <input id="fr-memo" class="input" value="${escHtml(ex?.memo || '')}" placeholder="예: 추가 저축" />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button type="button" class="btn btn-primary btn-full" onclick="ML.submitFinanceRecord('${escHtml(editId || '')}')">저장</button>
      </div>
    `);
  }

  function submitFinanceRecord(editId) {
    const month = document.getElementById('fr-month').value || getCurrentYM();
    const amount = Number(document.getElementById('fr-amt').value) || 0;
    const memo = document.getElementById('fr-memo').value.trim();
    if (!assertSafeText(memo, '저축 메모')) return;

    if (editId) {
      const rec = state.finance.monthlyRecords.find(x => sameId(x.id, editId));
      if (rec) {
        rec.month = month;
        rec.amount = amount;
        rec.memo = memo;
      }
    } else {
      state.finance.monthlyRecords.push({ id: uid('mr'), month, amount, memo, source: 'manual' });
    }
    syncFinanceTotal();
    saveState();
    closeEditModal();
    renderThemes();
    showToast(`누적 저축 ${state.finance.currentAmount.toLocaleString()}만원으로 반영되었습니다.`);
  }

  function deleteFinanceRecord(id) {
    state.finance.monthlyRecords = state.finance.monthlyRecords.filter(x => !sameId(x.id, id));
    syncFinanceTotal();
    saveState();
    renderThemes();
  }

  // Discharge
  function openGoalModal() {
    openEditModal('전역 준비 목표 추가', `
      <div class="form-field">
        <label class="form-label">목표 제목</label>
        <input id="dg-title" class="input" placeholder="예: 개발자 포트폴리오 완성, 복학 준비" />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button type="button" class="btn btn-primary btn-full" onclick="ML.submitGoal()">추가</button>
      </div>
    `);
  }

  function submitGoal() {
    const title = document.getElementById('dg-title').value.trim();
    if (!title) { showToast('목표 제목을 입력해 주세요.'); return; }
    if (!assertSafeText(title, '목표 제목')) return;

    state.discharge.goals.push({
      id: uid('dg'),
      title,
      milestones: []
    });
    saveState();
    closeEditModal();
    renderThemes();
  }

  function deleteGoal(id) {
    state.discharge.goals = state.discharge.goals.filter(x => !sameId(x.id, id));
    saveState();
    renderThemes();
  }

  function openMilestoneModal(goalId) {
    openEditModal('세부 단계 추가', `
      <div class="form-field">
        <label class="form-label">체크 항목</label>
        <input id="ms-text" class="input" placeholder="예: 프로젝트 1차 배포, 자기소개서 초안" />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button type="button" class="btn btn-primary btn-full" onclick="ML.submitMilestone('${escHtml(goalId)}')">추가</button>
      </div>
    `);
  }

  function submitMilestone(goalId) {
    const text = document.getElementById('ms-text').value.trim();
    if (!text) { showToast('항목 내용을 입력해 주세요.'); return; }
    if (!assertSafeText(text, '단계 항목')) return;

    const g = state.discharge.goals.find(x => sameId(x.id, goalId));
    if (g) {
      g.milestones.push({ id: uid('ms'), text, done: false });
      saveState();
    }
    closeEditModal();
    renderThemes();
  }

  function toggleMilestone(goalId, msId) {
    const g = state.discharge.goals.find(x => sameId(x.id, goalId));
    const m = g ? g.milestones.find(x => sameId(x.id, msId)) : null;
    if (!m) return;
    m.done = !m.done;
    saveState();
    renderThemes();
  }

  function deleteMilestone(goalId, msId) {
    const g = state.discharge.goals.find(x => sameId(x.id, goalId));
    if (!g) return;
    g.milestones = g.milestones.filter(x => !sameId(x.id, msId));
    saveState();
    renderThemes();
  }

  // =========================================================================
  // CALENDAR & WEEKLY REPORT
  // =========================================================================
  function getWeeklyStats() {
    const now = new Date();
    let weekMinutes = 0;
    let activeDays = 0;
    let completedBlocks = 0;

    for (let i = 0; i < 7; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const ds = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
      const log = state.logs[ds];
      if (log) {
        const mins = Number(log.totalMinutes || 0);
        const cnt = (log.completedBlocks || []).length;
        weekMinutes += mins;
        completedBlocks += cnt;
        if (mins > 0 || cnt > 0 || (log.reflection && log.reflection.trim())) {
          activeDays++;
        }
      }
    }
    return { weekMinutes, activeDays, completedBlocks };
  }

  function renderCalendar() {
    if (!selectedDateStr) selectedDateStr = getTodayStr();
    document.getElementById('cal-month-label').textContent = `${calYear}년 ${calMonth + 1}월`;

    const firstDay = new Date(calYear, calMonth, 1).getDay();
    const lastDate = new Date(calYear, calMonth + 1, 0).getDate();
    const todayStr = getTodayStr();

    const dows = ['일', '월', '화', '수', '목', '금', '토'];
    let html = dows.map(d => `<div class="cal-dow">${d}</div>`).join('');

    for (let i = 0; i < firstDay; i++) {
      html += '<div class="cal-cell empty"></div>';
    }

    const schedByDate = {};
    for (const sc of (state.schedules || [])) {
      if (!schedByDate[sc.date]) schedByDate[sc.date] = [];
      schedByDate[sc.date].push(sc);
    }

    for (let day = 1; day <= lastDate; day++) {
      const ds = `${calYear}-${pad2(calMonth + 1)}-${pad2(day)}`;
      const log = state.logs[ds];
      const hasActivity = log && ((log.completedBlocks || []).length > 0 || (log.reflection && log.reflection.trim()));
      const hasSched = Boolean(schedByDate[ds] && schedByDate[ds].length > 0);
      const isToday = ds === todayStr;
      const isSel = ds === selectedDateStr;

      html += `
        <div class="cal-cell ${isToday ? 'today' : ''} ${isSel ? 'selected' : ''}" onclick="ML.selectCalDate('${ds}')">
          <span>${day}</span>
          <div class="cal-dots">
            ${hasActivity ? '<span class="cal-dot"></span>' : ''}
            ${hasSched ? '<span class="cal-dot sched"></span>' : ''}
          </div>
        </div>
      `;
    }
    document.getElementById('cal-grid').innerHTML = html;

    const detailEl = document.getElementById('cal-day-detail');
    const log = state.logs[selectedDateStr];
    const dayScheds = schedByDate[selectedDateStr] || [];
    const hasLog = log && ((log.completedBlocks || []).length > 0 || (log.reflection && log.reflection.trim()));

    if (!hasLog && !dayScheds.length) {
      detailEl.innerHTML = `<div class="text-xs"><strong class="num">${selectedDateStr}</strong> · 기록된 내역이 없습니다.</div>`;
    } else {
      const schedHtml = dayScheds.map(sc =>
        `<div class="row-gap" style="margin-top:4px;"><span class="theme-tag" style="color:var(--emerald);">${escHtml(sc.type)}</span><span style="font-size:12px;">${escHtml(sc.title)}</span></div>`
      ).join('');
      const blocksHtml = (log?.completedBlocks || []).map(b =>
        `<div class="text-xs" style="margin-top:4px;">• [${THEME_META[b.theme]?.label || '개인'}] ${escHtml(b.title)} (${b.minutes}분)</div>`
      ).join('');
      detailEl.innerHTML = `
        <div class="row-between" style="margin-bottom:4px;">
          <strong class="num" style="font-size:13px;">${selectedDateStr}</strong>
          <span class="text-xs num">완료 ${(log?.completedBlocks || []).length}건 · ${log?.totalMinutes || 0}분</span>
        </div>
        ${schedHtml}
        ${log?.reflection ? `<div style="font-size:13px; margin:6px 0; color:var(--text-main);">“${escHtml(log.reflection)}”</div>` : ''}
        ${blocksHtml}
      `;
    }

    renderSchedules();

    const stats = getWeeklyStats();
    document.getElementById('weekly-summary-box').textContent =
      `최근 7일: 누적 ${(stats.weekMinutes / 60).toFixed(1)}시간 · 활동 ${stats.activeDays}일 · 완료 ${stats.completedBlocks}건`;

    const repBox = document.getElementById('weekly-report-box');
    repBox.textContent = state.weeklyReport || '상단 [리포트 생성] 버튼을 누르면 최근 7일 기록을 요약합니다.';
  }

  function changeCalMonth(delta) {
    calMonth += delta;
    if (calMonth < 0) { calMonth = 11; calYear--; }
    else if (calMonth > 11) { calMonth = 0; calYear++; }
    renderCalendar();
  }

  function selectCalDate(ds) {
    selectedDateStr = ds;
    renderCalendar();
  }

  function renderSchedules() {
    const listEl = document.getElementById('sched-list');
    if (!listEl) return;
    const dateInput = document.getElementById('sched-date');
    if (dateInput && !dateInput.value) dateInput.value = getTodayStr();

    const items = (state.schedules || []).map(sc => ({
      ...sc,
      diff: getScheduleDiffDays(sc.date)
    }));

    if (!items.length) {
      listEl.innerHTML = '<div class="empty-msg">등록된 개인 일정이 없습니다. 휴가나 시험일을 등록해 보세요.</div>';
      return;
    }

    const upcoming = items.filter(i => i.diff >= 0).sort((a, b) => a.diff - b.diff);
    const past = items.filter(i => i.diff < 0).sort((a, b) => b.diff - a.diff);
    const ordered = [...upcoming, ...past];

    listEl.innerHTML = ordered.map(sc => {
      const isPast = sc.diff < 0;
      const dLabel = sc.diff === 0 ? 'D-Day' : (sc.diff > 0 ? `D-${sc.diff}` : `D+${Math.abs(sc.diff)}`);
      return `
        <div class="stat-row" style="padding:8px 10px; margin-bottom:6px; ${isPast ? 'opacity:0.55;' : ''}">
          <div style="min-width:0; flex:1;">
            <div class="row-gap" style="margin-bottom:2px;">
              <span class="theme-tag" style="${isPast ? 'color:var(--text-muted);' : 'color:var(--emerald);'}">${escHtml(sc.type)}</span>
              <strong style="font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escHtml(sc.title)}</strong>
            </div>
            <div class="text-xs num">${escHtml(sc.date)}</div>
          </div>
          <div class="row-gap" style="flex-shrink:0;">
            <strong class="num" style="font-size:13px; color:${isPast ? 'var(--text-muted)' : 'var(--accent)'};">${dLabel}</strong>
            <button type="button" class="btn btn-xs btn-ghost" onclick="ML.deleteSchedule('${escHtml(sc.id)}')">${ICONS.trash}</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function addSchedule() {
    const titleEl = document.getElementById('sched-title');
    const typeEl = document.getElementById('sched-type');
    const dateEl = document.getElementById('sched-date');
    const title = (titleEl?.value || '').trim();
    const type = typeEl?.value || '개인';
    const date = dateEl?.value || '';

    if (!title) { showToast('일정 제목을 입력해 주세요.'); return; }
    if (!date) { showToast('날짜를 선택해 주세요.'); return; }
    if (!assertSafeText(title, '개인 일정')) return;

    if (!Array.isArray(state.schedules)) state.schedules = [];
    state.schedules.push({ id: uid('sc'), title, type, date });
    saveState();

    if (titleEl) titleEl.value = '';
    renderCalendar();
    showToast('개인 일정이 추가되었습니다.');
  }

  function deleteSchedule(id) {
    state.schedules = (state.schedules || []).filter(sc => !sameId(sc.id, id));
    saveState();
    renderCalendar();
  }

  async function generateWeeklyReport() {
    const btn = document.getElementById('btn-ai-weekly');
    if (btn) btn.disabled = true;
    showToast('주간 리포트를 생성하고 있습니다...');

    const recentReflections = Object.entries(state.logs)
      .filter(([, v]) => v && v.reflection)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 7)
      .map(([date, v]) => ({ date, text: v.reflection }));

    try {
      const res = await global.MilliAI.generateWeeklyReport({
        stats: getWeeklyStats(),
        themeProgress: getThemeProgress(),
        recentReflections
      });
      state.weeklyReport = res.text;
      saveState();
      renderCalendar();
      showToast('주간 리포트가 생성되었습니다.');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  // =========================================================================
  // SETTINGS & ONBOARDING & CONCEPT INTRO
  // =========================================================================
  function renderSettings() {
    const verEl = document.getElementById('app-version-label');
    if (verEl) verEl.textContent = `v${APP_VERSION}`;
    document.getElementById('set-start-date').value = state.settings.startDate;
    document.getElementById('set-end-date').value = state.settings.endDate;
    document.getElementById('set-weekday-hours').textContent = Number(state.settings.weekdayHours).toFixed(1);
    document.getElementById('set-weekend-hours').textContent = Number(state.settings.weekendHours).toFixed(1);
    const wkdayStartEl = document.getElementById('set-weekday-start');
    const wkndStartEl = document.getElementById('set-weekend-start');
    if (wkdayStartEl) wkdayStartEl.value = normalizeTimeStr(state.settings.weekdayStart, '18:00');
    if (wkndStartEl) wkndStartEl.value = normalizeTimeStr(state.settings.weekendStart, '09:00');
    document.getElementById('set-intro-toggle').checked = Boolean(state.settings.introEnabled);

    const svc = getServiceMetrics();
    const slider = document.getElementById('set-preview-pct');
    const lbl = document.getElementById('set-preview-pct-label');
    slider.value = Math.round(svc.effectivePct);
    lbl.textContent = previewPct !== null ? `미리보기 ${previewPct}%` : `실제 ${svc.realPct.toFixed(1)}%`;

    const key = global.MilliAI ? global.MilliAI.getApiKey() : '';
    document.getElementById('set-api-key').value = key;
    const info = global.MilliAI ? global.MilliAI.getModeInfo() : { active: false, statusText: '로컬 모드' };
    document.getElementById('set-ai-status').textContent = info.statusText;
    const dot = document.getElementById('set-ai-dot');
    if (dot) dot.classList.toggle('on', info.active);
  }

  function updateServiceDates() {
    const s = document.getElementById('set-start-date').value;
    const e = document.getElementById('set-end-date').value;
    if (s) state.settings.startDate = s;
    if (e) state.settings.endDate = e;
    previewPct = null;
    saveState();
    syncSkyAndHeader(false);
    renderSettings();
    showToast('복무 일정이 반영되었습니다.');
  }

  function editDefaultHours(field) {
    openNumModal({
      title: field === 'weekdayHours' ? '주중 기본 개인정비 시간' : '주말 기본 개인정비 시간',
      value: state.settings[field],
      unit: '시간',
      min: 0.5,
      max: 14,
      onConfirm: (v) => {
        state.settings[field] = Math.round(v * 10) / 10;
        saveState();
        renderSettings();
      }
    });
  }

  function updateDefaultStartTime(field, val) {
    if (field !== 'weekdayStart' && field !== 'weekendStart') return;
    const fallback = field === 'weekendStart' ? '09:00' : '18:00';
    const normalized = normalizeTimeStr(val, fallback);
    state.settings[field] = normalized;
    const wknd = isWeekendDate(state.today.date);
    if ((wknd && field === 'weekendStart') || (!wknd && field === 'weekdayStart')) {
      state.today.startTime = normalized;
    }
    saveState();
    renderSettings();
    showToast(`${field === 'weekendStart' ? '주말' : '주중'} 기본 시작 시각이 ${normalized}으로 저장되었습니다.`);
  }

  function onPreviewPct(val) {
    previewPct = Number(val);
    document.getElementById('set-preview-pct-label').textContent = `미리보기 ${previewPct}%`;
    syncSkyAndHeader(false);
  }

  function resetPreviewPct() {
    previewPct = null;
    syncSkyAndHeader(false);
    renderSettings();
  }

  function toggleIntroSetting(checked) {
    state.settings.introEnabled = checked;
    saveState();
  }

  function saveApiKeySetting() {
    const val = document.getElementById('set-api-key').value.trim();
    global.MilliAI.setApiKey(val);
    renderSettings();
    showToast(val ? '개인 API 키가 저장되었습니다.' : '개인 API 키가 비워졌습니다.');
  }

  function clearApiKeySetting() {
    document.getElementById('set-api-key').value = '';
    global.MilliAI.setApiKey('');
    const out = document.getElementById('api-test-result');
    if (out) out.style.display = 'none';
    renderSettings();
    showToast('개인 API 키를 삭제했습니다.');
  }

  async function testApiKey() {
    const val = document.getElementById('set-api-key').value.trim();
    if (val) global.MilliAI.setApiKey(val);
    const out = document.getElementById('api-test-result');
    out.style.display = 'block';
    out.style.color = 'var(--text-sub)';
    out.textContent = '연결 확인 중...';

    try {
      const res = await global.MilliAI.testConnection();
      const viaLabel = res.via === 'server' ? '서버 AI' : '개인 키';
      out.style.color = 'var(--emerald)';
      out.textContent = `${viaLabel} 연결 성공 (${res.model}): “${res.text.trim()}”`;
      renderSettings();
    } catch (err) {
      out.style.color = 'var(--danger)';
      out.textContent = `연결 실패: ${err.message}`;
    }
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `milli-log-backup-${getTodayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importData(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || typeof parsed !== 'object') throw new Error('INVALID');
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        loadAndMigrateState();
        renderHome();
        renderSettings();
        showToast('백업 데이터를 불러왔습니다.');
      } catch (e) {
        showToast('올바른 백업 JSON 파일이 아닙니다.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  function resetAllData() {
    if (!confirm('모든 기록과 설정을 초기화할까요?')) return;
    localStorage.removeItem(STORAGE_KEY);
    state = getDefaultState();
    state.onboarded = true;
    saveState();
    renderHome();
    renderSettings();
    showToast('초기화가 완료되었습니다.');
  }

  function renderOnboardingThemes() {
    const pillsEl = document.getElementById('ob-theme-pills');
    const hintEl = document.getElementById('ob-theme-hint');
    if (pillsEl) {
      pillsEl.innerHTML = Object.keys(THEME_META).map(key => {
        const active = obSelectedThemes.includes(key);
        return `<button type="button" class="pill ${active ? 'active' : ''}" onclick="ML.toggleObTheme('${key}')">${THEME_META[key].label}</button>`;
      }).join('');
    }
    if (hintEl) {
      hintEl.innerHTML = `<strong style="color:var(--accent);">${THEME_META[obHintKey].label}</strong> · ${THEME_HINTS[obHintKey]}`;
    }
  }

  function toggleObTheme(key) {
    obHintKey = key;
    const idx = obSelectedThemes.indexOf(key);
    if (idx >= 0) {
      if (obSelectedThemes.length === 1) {
        showToast('최소 1개 테마는 선택해 주세요.');
        renderOnboardingThemes();
        return;
      }
      obSelectedThemes.splice(idx, 1);
    } else {
      obSelectedThemes.push(key);
    }
    renderOnboardingThemes();
  }

  function openOnboardingIfNeeded() {
    if (state.onboarded) return false;
    document.getElementById('ob-start-date').value = state.settings.startDate;
    document.getElementById('ob-end-date').value = state.settings.endDate;
    obSelectedThemes = [...(state.today.activeThemes || Object.keys(THEME_META))];
    obHintKey = obSelectedThemes[0] || 'fitness';
    renderOnboardingThemes();
    document.getElementById('onboarding-backdrop').classList.add('open');
    return true;
  }

  function completeOnboarding(skip) {
    if (!skip) {
      const s = document.getElementById('ob-start-date').value;
      const e = document.getElementById('ob-end-date').value;
      if (s) state.settings.startDate = s;
      if (e) state.settings.endDate = e;
      if (obSelectedThemes.length > 0) {
        state.today.activeThemes = [...obSelectedThemes];
      }
    }
    state.onboarded = true;
    state.firstRoutineGuideDone = false;
    saveState();
    document.getElementById('onboarding-backdrop').classList.remove('open');
    showIntro(true);
    renderHome();
  }

  function pickIntroQuote() {
    const count = Number(localStorage.getItem('ml_intro_count') || 0);
    localStorage.setItem('ml_intro_count', String(count + 1));
    if (count === 0) return INTRO_QUOTES[0];
    if (count === 1) return INTRO_QUOTES[1];
    return INTRO_QUOTES[Math.floor(Math.random() * INTRO_QUOTES.length)];
  }

  function showIntro(force = false) {
    if (!force && !state.settings.introEnabled) {
      syncSkyAndHeader(true);
      return;
    }
    if (!force && sessionStorage.getItem('ml_intro_shown')) {
      syncSkyAndHeader(false);
      return;
    }
    sessionStorage.setItem('ml_intro_shown', '1');

    const q = pickIntroQuote();
    const svc = getServiceMetrics();
    document.getElementById('intro-quote-en').textContent = q.en;
    document.getElementById('intro-quote-ko').textContent = q.ko;
    document.getElementById('intro-dday').textContent = `D-${svc.remainDays}`;
    document.getElementById('intro-sub').textContent = `복무율 ${svc.realPct.toFixed(1)}%`;

    const overlay = document.getElementById('intro-overlay');
    overlay.classList.add('open');
    clearTimeout(introTimer);
    introTimer = setTimeout(skipIntro, 2100);
  }

  function previewIntro() {
    showIntro(true);
  }

  function skipIntro() {
    clearTimeout(introTimer);
    const overlay = document.getElementById('intro-overlay');
    if (!overlay || !overlay.classList.contains('open')) return;
    overlay.style.opacity = '0';
    setTimeout(() => {
      overlay.classList.remove('open');
      overlay.style.opacity = '1';
      syncSkyAndHeader(true);
    }, 320);
  }

  function openNumModal({ title, desc = '', value, unit = '', min = 0, max = 999999, integer = false, onConfirm }) {
    document.getElementById('num-modal-title').textContent = title;
    const descEl = document.getElementById('num-modal-desc');
    if (desc) {
      descEl.textContent = desc;
      descEl.style.display = 'block';
    } else {
      descEl.style.display = 'none';
    }
    const input = document.getElementById('num-modal-input');
    input.value = value;
    input.min = min;
    input.max = max;
    input.step = integer ? '1' : 'any';
    document.getElementById('num-modal-unit').textContent = unit;
    numModalCallback = { min, max, integer, onConfirm };
    document.getElementById('num-modal-backdrop').classList.add('open');
    setTimeout(() => input.focus(), 60);
  }

  function closeNumModal() {
    document.getElementById('num-modal-backdrop').classList.remove('open');
    numModalCallback = null;
  }

  function confirmNumModal() {
    if (!numModalCallback) return;
    const raw = Number(document.getElementById('num-modal-input').value);
    const { min, max, integer, onConfirm } = numModalCallback;
    const clamped = Math.max(min, Math.min(max, isNaN(raw) ? min : raw));
    const finalVal = integer ? Math.round(clamped) : Math.round(clamped * 10) / 10;
    closeNumModal();
    if (typeof onConfirm === 'function') onConfirm(finalVal);
  }

  function openEditModal(title, bodyHtml) {
    document.getElementById('edit-modal-title').textContent = title;
    document.getElementById('edit-modal-body').innerHTML = bodyHtml;
    document.getElementById('edit-modal-backdrop').classList.add('open');
  }

  function closeEditModal() {
    document.getElementById('edit-modal-backdrop').classList.remove('open');
  }

  function initApp() {
    loadAndMigrateState();
    processAutoSavings(true);

    if (global.SkyCanvas) {
      global.SkyCanvas.init('sky-canvas', {
        onConstellationClick: (key) => jumpToTheme(key)
      });
    }

    initDragFloatingNav();
    renderHome();

    const showedOnboarding = openOnboardingIfNeeded();
    if (!showedOnboarding) {
      showIntro(false);
    }

    if (global.MilliAI && global.MilliAI.probeServerStatus) {
      global.MilliAI.probeServerStatus().then(() => {
        if (currentTab === 'settings') renderSettings();
      });
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  global.ML = {
    switchTab,
    jumpToTheme,
    toggleNightPeek,
    skipIntro,
    previewIntro,
    toggleObTheme,
    completeOnboarding,
    dismissFirstGuide,
    editTodayHours,
    onTodayHoursSlider,
    setTodayStartTime,
    jumpToSchedules,
    setCondition,
    toggleActiveTheme,
    generateRoutine,
    openRoutineFeedbackModal,
    fillFeedbackPreset,
    submitRoutineFeedback,
    clearAiPreferences,
    toggleBlockDone,
    deleteBlock,
    openAddBlockModal,
    submitAddBlock,
    onReflectionInput,
    saveReflection,
    setFitnessMode,
    setFitGraphMetric,
    toggleFitHistoryList,
    stepFitness,
    editFitnessNum,
    editFitnessRun,
    submitFitnessRun,
    recordFitnessSnapshot,
    openFitnessHistoryModal,
    submitFitnessHistory,
    deleteFitnessHistory,
    openCustomFitnessModal,
    submitCustomFitness,
    stepCustomFitness,
    editCustomFitnessVal,
    deleteCustomFitness,
    editReadingTarget,
    toggleCompletedBooks,
    openBookModal,
    submitBook,
    stepBookPage,
    editBookPage,
    toggleBookDone,
    cycleBookRating,
    openBookReviewModal,
    submitBookReview,
    deleteBook,
    openLearningModal,
    setLearningUnit,
    submitLearning,
    stepLearning,
    editLearningCurrent,
    deleteLearning,
    editFinanceMain,
    resetBaseBalance,
    setAutoSavingMonth,
    recalculateMilitarySavings,
    recalculateBaseSavings,
    toggleAutoSaving,
    editAutoSaving,
    openFinanceRecordModal,
    submitFinanceRecord,
    deleteFinanceRecord,
    openGoalModal,
    submitGoal,
    deleteGoal,
    openMilestoneModal,
    submitMilestone,
    toggleMilestone,
    deleteMilestone,
    changeCalMonth,
    selectCalDate,
    addSchedule,
    deleteSchedule,
    generateWeeklyReport,
    updateServiceDates,
    editDefaultHours,
    updateDefaultStartTime,
    onPreviewPct,
    resetPreviewPct,
    toggleIntroSetting,
    saveApiKeySetting,
    clearApiKeySetting,
    testApiKey,
    exportData,
    importData,
    resetAllData,
    closeNumModal,
    confirmNumModal,
    closeEditModal
  };

  document.addEventListener('DOMContentLoaded', initApp);
})(window);
