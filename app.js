/* ============================================================================
 * Milli-Log v2.1 — app.js
 * Bug Fixes & Upgrades:
 * 1) Bulletproof String ID normalization (fixes v1 migrated book delete & milestone toggle)
 * 2) Reading auto-archive: completed books move automatically to Reading Logs
 * 3) Military Saving: First Deposit Month auto-calc + Horizontal Scrollable ALL-Months Chart
 * 4) Discharge Milestones: Reliable Check/Uncheck + Long-Press Drag & Auto-Scroll Reorder
 * 5) Starlight Calendar: Single-Day & Multi-Day (연일) Personal Schedule Spans
 * 6) Timeblock Deduplication Guard + Leak-free Graph Drag + Accurate AI Mode Feedback
 * ============================================================================ */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'milli_log_v1_state';
  const INTRO_SEEN_KEY = 'milli_log_intro_seen_v2';
  const INTRO_VISIT_KEY = 'milli_log_intro_visits';

  const THEME_META = {
    fitness:   { label: '체력',    icon: '💪', color: '#fbbf24', symbol: '아령' },
    reading:   { label: '독서',    icon: '📚', color: '#c084fc', symbol: '펼친 책' },
    learning:  { label: '학습',    icon: '🎓', color: '#60a5fa', symbol: '학사모' },
    finance:   { label: '재테크',  icon: '💰', color: '#34d399', symbol: '다이아몬드' },
    discharge: { label: '전역준비', icon: '✈️', color: '#fb7185', symbol: '종이비행기' }
  };

  const INTRO_QUOTES = [
    { en: 'Same road, different stride.', ko: '같은 길이라도, 다른 발걸음으로.' },
    { en: 'Your shining days shall gather into a Milky Way.', ko: '너의 반짝이는 하루가 모여 은하수가 되리라.' },
    { en: 'Every step in the dark brings you closer to the dawn.', ko: '어둠 속의 모든 걸음이 너를 여명으로 이끈다.' },
    { en: 'Per aspera ad astra.', ko: '고난을 넘어 별을 향해.' },
    { en: 'Nulla dies sine linea.', ko: '단 하루도 기록 없이 흘려보내지 마라.' },
    { en: 'Non quam diu, sed quam bene.', ko: '얼마나 오래가 아니라, 얼마나 잘.' }
  ];

  // Global flag so floating nav stays hidden while reordering milestones
  let isMilestoneDragging = false;

  // =========================================================================
  // UTILITIES
  // =========================================================================
  function pad2(n) { return String(n).padStart(2, '0'); }

  function getTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function getCurrentYM() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  }

  function shiftYM(ym, deltaMonths) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, (m - 1) + deltaMonths, 1);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  }

  function isWeekendDate(d = new Date()) {
    const day = d.getDay();
    return day === 0 || day === 6;
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function sameId(a, b) {
    return String(a) === String(b);
  }

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatSecToMMSS(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${pad2(r)}`;
  }

  function parseMMSSorSec(input) {
    const str = String(input || '').trim();
    if (str.includes(':')) {
      const [mStr, sStr] = str.split(':');
      const m = parseInt(mStr, 10);
      const s = parseInt(sStr, 10);
      if (!isNaN(m) && !isNaN(s)) return Math.max(60, m * 60 + s);
    }
    const num = Number(str);
    if (!isNaN(num) && num > 0) {
      return num <= 40 ? Math.round(num * 60) : Math.round(num);
    }
    return null;
  }

  function calcDDay(dateStr) {
    if (!dateStr) return null;
    const today = new Date(getTodayStr() + 'T00:00:00');
    const target = new Date(dateStr + 'T00:00:00');
    if (isNaN(target.getTime())) return null;
    return Math.round((target - today) / 86400000);
  }

  function daysInclusive(startStr, endStr) {
    if (!startStr || !endStr || endStr <= startStr) return 1;
    const a = new Date(startStr + 'T00:00:00');
    const b = new Date(endStr + 'T00:00:00');
    if (isNaN(a.getTime()) || isNaN(b.getTime())) return 1;
    return Math.max(1, Math.round((b - a) / 86400000) + 1);
  }

  function formatScheduleStatusBadge(s) {
    const today = getTodayStr();
    const start = s.date;
    const end = (s.endDate && s.endDate > start) ? s.endDate : start;
    if (today >= start && today <= end) {
      if (end > start) {
        const dayNum = daysInclusive(start, today);
        return { text: `진행중 ${dayNum}일차`, cls: 'grade-2급' };
      }
      return { text: 'D-Day', cls: 'grade-특급' };
    }
    const diffStart = calcDDay(start);
    if (diffStart > 0) return { text: `D-${diffStart}`, cls: 'grade-특급' };
    const diffEnd = calcDDay(end);
    return { text: `D+${Math.abs(diffEnd)}`, cls: 'grade-1급' };
  }

  function formatDDayBadge(diff) {
    if (diff === null) return '';
    if (diff > 0) return `D-${diff}`;
    if (diff === 0) return 'D-Day';
    return `D+${Math.abs(diff)}`;
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function assertSafeText(text, label = '입력 내용') {
    if (!global.MilliAI) return true;
    const res = global.MilliAI.checkSecurity(text);
    if (!res.safe) {
      showToast(`⚠️ 보안 키워드(${res.matches.slice(0, 2).join(', ')})가 감지되어 ${label}을 저장할 수 없습니다.`);
      return false;
    }
    return true;
  }

  // Leak-free horizontal mouse drag scrolling helper
  function attachHorizontalDragScroll(scroller) {
    if (!scroller) return;
    scroller.scrollLeft = scroller.scrollWidth;

    let active = false;
    let startX = 0;
    let startScroll = 0;

    function onMove(e) {
      if (!active) return;
      e.preventDefault();
      const x = e.pageX - scroller.offsetLeft;
      scroller.scrollLeft = startScroll - (x - startX) * 1.25;
    }
    function onUp() {
      active = false;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    }
    scroller.addEventListener('mousedown', (e) => {
      active = true;
      startX = e.pageX - scroller.offsetLeft;
      startScroll = scroller.scrollLeft;
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
  }

  // =========================================================================
  // INITIAL STATE & v1.0 / v2.0 -> v2.1 SAFE MIGRATION
  // =========================================================================
  function getDefaultState() {
    const today = getTodayStr();
    const ym = getCurrentYM();
    const startMilYM = shiftYM(ym, -2); // 기본 3개월치 자동 계산 데모
    const dEnlist = new Date();
    dEnlist.setMonth(dEnlist.getMonth() - 6);
    const dDischarge = new Date();
    dDischarge.setMonth(dDischarge.getMonth() + 12);
    const toISO = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

    return {
      version: 2.1,
      profile: {
        enlistDate: toISO(dEnlist),
        dischargeDate: toISO(dDischarge)
      },
      settings: {
        weekdayHours: 2.0,
        weekendHours: 4.0,
        introEnabled: true,
        skyPreviewRate: null
      },
      planner: {
        availableHours: isWeekendDate() ? 4.0 : 2.0,
        condition: 'mid',
        activeThemes: ['fitness', 'reading', 'learning'],
        lastCoachNote: ''
      },
      fitness: {
        mode: 'army',
        graphMetric: 'pushups',
        pushups: 64,
        situps: 78,
        run3kmSec: 810,
        squat: 110,
        bench: 80,
        deadlift: 130,
        big3Target: 400,
        history: [
          { id: 'fh_1', date: toISO(new Date(Date.now() - 28 * 86400000)), pushups: 54, situps: 68, run3kmSec: 875, big3: 290 },
          { id: 'fh_2', date: toISO(new Date(Date.now() - 14 * 86400000)), pushups: 60, situps: 73, run3kmSec: 840, big3: 305 },
          { id: 'fh_3', date: today, pushups: 64, situps: 78, run3kmSec: 810, big3: 320 }
        ]
      },
      reading: {
        targetBooks: 20,
        completedBase: 0,
        books: [
          {
            id: 'bk_1',
            title: '역행자',
            author: '자청',
            totalPages: 312,
            currentPage: 140,
            rating: 4.5,
            completed: false
          }
        ],
        logs: []
      },
      learning: {
        items: [
          {
            id: 'lr_1',
            type: '강의',
            title: '정보처리기사 필기 인강',
            unit: '강',
            current: 12,
            total: 30,
            targetDate: ''
          }
        ]
      },
      finance: {
        baseBalance: 0, // 월별 기록 외 기초 잔액
        currentAmount: 0, // baseBalance + monthlyRecords 합계로 자동 동기화
        targetAmount: 1500,
        militarySaving: {
          enabled: true,
          monthlyAmount: 55,
          depositDay: 10,
          startMonth: startMilYM,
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
            id: 'dg_1',
            title: '복학 · 전공 준비',
            milestones: [
              { id: 'ms_1', text: '전공 기초 서적 1회독 정리', done: true },
              { id: 'ms_2', text: '수강신청 로드맵 및 학점 계획 수립', done: false }
            ]
          },
          {
            id: 'dg_2',
            title: '포트폴리오 & 진로',
            milestones: [
              { id: 'ms_3', text: '군 생활 성장 프로젝트 GitHub 배포', done: true },
              { id: 'ms_4', text: '이력서 및 핵심 경험 STAR 정리', done: false }
            ]
          }
        ]
      },
      dailyLogs: {
        [today]: {
          blocks: [],
          reflection: ''
        }
      },
      schedules: []
    };
  }

  function loadAndMigrateState() {
    const def = getDefaultState();
    let raw = null;
    try {
      const str = localStorage.getItem(STORAGE_KEY);
      if (str) raw = JSON.parse(str);
    } catch (e) {
      raw = null;
    }
    if (!raw || typeof raw !== 'object') return def;

    const profile = {
      enlistDate: raw.profile?.enlistDate || raw.enlistDate || def.profile.enlistDate,
      dischargeDate: raw.profile?.dischargeDate || raw.dischargeDate || def.profile.dischargeDate
    };

    const settings = {
      weekdayHours: Number(raw.settings?.weekdayHours ?? raw.defaultMaintenance?.weekday ?? def.settings.weekdayHours),
      weekendHours: Number(raw.settings?.weekendHours ?? raw.defaultMaintenance?.weekend ?? def.settings.weekendHours),
      introEnabled: raw.settings?.introEnabled !== undefined ? Boolean(raw.settings.introEnabled) : true,
      skyPreviewRate: null
    };

    const rawThemes = Array.isArray(raw.planner?.activeThemes)
      ? raw.planner.activeThemes.map(t => (t === 'cert' ? 'learning' : t)).filter(t => THEME_META[t])
      : def.planner.activeThemes;
    const planner = {
      availableHours: isWeekendDate() ? settings.weekendHours : settings.weekdayHours,
      condition: raw.planner?.condition || 'mid',
      activeThemes: rawThemes.length ? Array.from(new Set(rawThemes)) : def.planner.activeThemes,
      lastCoachNote: raw.planner?.lastCoachNote || ''
    };

    // Fitness migration (normalize all IDs to String)
    const rf = raw.fitness || {};
    const fitness = {
      mode: rf.mode || 'army',
      graphMetric: rf.graphMetric || 'pushups',
      pushups: Number(rf.pushups ?? rf.army?.pushups ?? def.fitness.pushups),
      situps: Number(rf.situps ?? rf.army?.situps ?? def.fitness.situps),
      run3kmSec: Number(rf.run3kmSec ?? rf.army?.run3kmSec ?? def.fitness.run3kmSec),
      squat: Number(rf.squat ?? def.fitness.squat),
      bench: Number(rf.bench ?? def.fitness.bench),
      deadlift: Number(rf.deadlift ?? def.fitness.deadlift),
      big3Target: Number(rf.big3Target ?? 400),
      history: Array.isArray(rf.history) && rf.history.length
        ? rf.history.map((h, i) => ({
            id: String(h.id != null ? h.id : uid('fh' + i)),
            date: h.date || getTodayStr(),
            pushups: Number(h.pushups ?? 0),
            situps: Number(h.situps ?? 0),
            run3kmSec: Number(h.run3kmSec ?? 840),
            big3: Number(h.big3 ?? ((rf.squat || 100) + (rf.bench || 70) + (rf.deadlift || 120)))
          }))
        : def.fitness.history
    };

    // Reading migration: String IDs + auto-move already-completed books to reading.logs!
    const rr = raw.reading || {};
    const rawBooks = Array.isArray(rr.books) ? rr.books : def.reading.books;
    const activeBooks = [];
    const readingLogs = Array.isArray(rr.logs || rr.reviews)
      ? (rr.logs || rr.reviews).map((l, i) => ({
          id: String(l.id != null ? l.id : uid('rl' + i)),
          bookTitle: l.bookTitle || l.book || '',
          author: l.author || '',
          totalPages: Number(l.totalPages || 0),
          rating: Number(l.rating ?? 0),
          text: l.text || l.content || '',
          date: l.date || getTodayStr(),
          isCompletedBook: Boolean(l.isCompletedBook)
        }))
      : [];

    rawBooks.forEach((b, i) => {
      const totalPages = Math.max(1, Number(b.totalPages || 250));
      const currentPage = Math.max(0, Number(b.currentPage || 0));
      const isDone = Boolean(b.completed || currentPage >= totalPages);
      if (isDone) {
        readingLogs.unshift({
          id: uid('rl_done_' + i),
          bookTitle: b.title || '제목 없음',
          author: b.author || '',
          totalPages,
          rating: Number(b.rating ?? 0),
          text: '',
          date: getTodayStr(),
          isCompletedBook: true
        });
      } else {
        activeBooks.push({
          id: String(b.id != null ? b.id : uid('bk' + i)),
          title: b.title || '제목 없음',
          author: b.author || '',
          totalPages,
          currentPage,
          rating: Number(b.rating ?? 0),
          completed: false
        });
      }
    });

    const reading = {
      targetBooks: Math.max(1, Number(rr.targetBooks ?? def.reading.targetBooks)),
      completedBase: Math.max(0, Number(rr.completedBase ?? 0)),
      books: activeBooks,
      logs: readingLogs
    };

    // Learning migration
    let learningItems = def.learning.items;
    if (Array.isArray(raw.learning?.items)) {
      learningItems = raw.learning.items.map((it, i) => ({
        id: String(it.id != null ? it.id : uid('lr' + i)),
        type: it.type === '교재' ? '교재' : '강의',
        title: it.title || '학습 항목',
        unit: it.unit || '강',
        current: Math.max(0, Number(it.current ?? 0)),
        total: Math.max(1, Number(it.total ?? 10)),
        targetDate: it.targetDate || ''
      }));
    } else if (raw.cert) {
      learningItems = [{
        id: 'lr_migrated',
        type: '강의',
        title: raw.cert.name || raw.cert.title || '자격증 학습',
        unit: '강',
        current: Math.max(0, Number(raw.cert.currentLessons ?? raw.cert.current ?? 0)),
        total: Math.max(1, Number(raw.cert.totalLessons ?? raw.cert.total ?? 30)),
        targetDate: raw.cert.examDate || ''
      }];
    }
    const learning = { items: learningItems };

    // Finance migration (baseBalance + startMonth/endMonth for both auto-savings)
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

    const finance = {
      baseBalance: migratedBaseBalance,
      currentAmount: Math.max(0, Math.round((migratedBaseBalance + migratedRecSum) * 10) / 10),
      targetAmount: Math.max(1, Number(rfin.targetAmount ?? def.finance.targetAmount)),
      militarySaving: {
        enabled: rfin.militarySaving?.enabled !== undefined ? Boolean(rfin.militarySaving.enabled) : true,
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
    };

    // Discharge migration (normalize EVERY goal id & milestone id to String!)
    let goals = def.discharge.goals;
    if (Array.isArray(raw.discharge?.goals)) {
      goals = raw.discharge.goals.map((g, gi) => ({
        id: String(g.id != null ? g.id : uid('dg' + gi)),
        title: g.title || '전역 목표',
        milestones: Array.isArray(g.milestones)
          ? g.milestones.map((m, mi) => ({
              id: String(m.id != null ? m.id : uid('ms' + gi + '_' + mi)),
              text: typeof m === 'string' ? m : (m.text || ''),
              done: Boolean(m.done)
            }))
          : []
      }));
    } else if (raw.dischargePrep) {
      goals = [{
        id: 'dg_migrated',
        title: raw.dischargePrep.goalName || '전역 준비 목표',
        milestones: Array.isArray(raw.dischargePrep.milestones)
          ? raw.dischargePrep.milestones.map((m, mi) => ({
              id: String(m.id != null ? m.id : uid('ms' + mi)),
              text: typeof m === 'string' ? m : (m.text || ''),
              done: Boolean(m.done)
            }))
          : []
      }];
    }
    const discharge = { goals };

    // Daily logs (normalize block IDs to String)
    const dailyLogs = {};
    if (raw.dailyLogs && typeof raw.dailyLogs === 'object') {
      for (const [dk, dv] of Object.entries(raw.dailyLogs)) {
        dailyLogs[dk] = {
          blocks: Array.isArray(dv?.blocks)
            ? dv.blocks.map((b, bi) => Object.assign({}, b, { id: String(b.id != null ? b.id : uid('tb' + bi)) }))
            : [],
          reflection: dv?.reflection || ''
        };
      }
    } else {
      Object.assign(dailyLogs, def.dailyLogs);
    }

    // Schedules (normalize IDs + support multi-day endDate)
    const schedules = Array.isArray(raw.schedules)
      ? raw.schedules.map((s, si) => ({
          id: String(s.id != null ? s.id : uid('sc' + si)),
          title: s.title || '일정',
          type: s.type || '개인',
          date: s.date || getTodayStr(),
          endDate: (s.endDate && s.endDate > (s.date || '')) ? s.endDate : ''
        }))
      : [];

    return {
      version: 2.1,
      profile,
      settings,
      planner,
      fitness,
      reading,
      learning,
      finance,
      discharge,
      dailyLogs,
      schedules
    };
  }

  let state = loadAndMigrateState();
  let currentTab = 'home';
  let calYear = new Date().getFullYear();
  let calMonth = new Date().getMonth();
  let selectedCalDate = getTodayStr();
  let numModalCallback = null;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('localStorage save failed', e);
    }
  }

  function ensureTodayLog() {
    const today = getTodayStr();
    if (!state.dailyLogs[today]) {
      state.dailyLogs[today] = { blocks: [], reflection: '' };
    }
    return state.dailyLogs[today];
  }

  // =========================================================================
  // AUTO-SAVINGS ENGINE (군적금 & 월 기본 자동저축 시기 설정 + 누적액 자동 동기화)
  // =========================================================================
  function getMonthRange(startYM, endYM) {
    if (!startYM || !endYM || startYM > endYM) return [];
    const [sy, sm] = startYM.split('-').map(Number);
    const [ey, em] = endYM.split('-').map(Number);
    if (isNaN(sy) || isNaN(sm) || isNaN(ey) || isNaN(em)) return [];
    const list = [];
    let y = sy, m = sm;
    let guard = 0;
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
      const isPastMonth = ym < curYM;
      const isDueReached = ym === curYM && todayDate >= dueDay;
      if (isPastMonth || isDueReached) {
        due.push({ ym, dueDay, amount: Number(cfg.monthlyAmount) });
      }
    }
    return due;
  }

  // 현재 누적 저축 = 기초 잔액(baseBalance) + 월별 저축 기록 합계 (항상 자동 동기화)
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

  // 군적금 또는 월 기본 자동저축을 시기(시작월~종료월)·금액·납입일 기준으로 즉시 재계산
  function recalculateAutoSaving(cfgKey, showFeedback = true) {
    const fin = state.finance;
    const isMil = cfgKey === 'militarySaving';
    const sourceKey = isMil ? 'military' : 'base';
    const label = isMil ? '군적금 자동납입' : '월 기본 자동저축';
    const icon = isMil ? '🏦' : '💳';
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
        showToast(`${icon} ${label} 해제 — 누적 저축 ${fin.currentAmount.toLocaleString()}만원으로 갱신됨`);
      } else if (count > 0) {
        const rangeLabel = cfg.endMonth ? `${cfg.startMonth}~${cfg.endMonth}` : `${cfg.startMonth}~현재`;
        showToast(`${icon} ${label} (${rangeLabel}) ${count}회 · ${newSum.toLocaleString()}만원 반영됨`);
      } else {
        showToast(`${icon} 설정된 시기(${cfg.startMonth}) 기준 도래한 납입 회차가 없습니다.`);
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

  // 앱 실행 시 미반영된 자동 저축 회차를 누락 없이 반영하고 누적 총액 동기화
  function processAutoSavings(silent = false) {
    const fin = state.finance;
    const prevTotal = Number(fin.currentAmount || 0);
    let addedTotal = 0;

    const rules = [
      { key: 'military', cfg: fin.militarySaving, label: '군적금 자동납입' },
      { key: 'base',     cfg: fin.baseSaving,     label: '월 기본 자동저축' }
    ];

    for (const r of rules) {
      const dueList = computeDueEntries(r.cfg);
      for (const item of dueList) {
        const applyKey = `${item.ym}:${r.key}`;
        const alreadyInRecords = (fin.monthlyRecords || []).some(
          rec => rec.source === r.key && rec.month === item.ym
        );
        if (fin.autoAppliedKeys.includes(applyKey) || alreadyInRecords) {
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
        showToast(`💰 자동 저축 반영 완료 (+${addedTotal.toLocaleString()}만원)`);
      }
    }
    return addedTotal;
  }

  // =========================================================================
  // PROGRESS & GRADING CALCULATIONS
  // =========================================================================
  function getServiceStats() {
    const start = new Date(state.profile.enlistDate + 'T00:00:00');
    const end = new Date(state.profile.dischargeDate + 'T00:00:00');
    const today = new Date(getTodayStr() + 'T00:00:00');
    if (isNaN(start) || isNaN(end) || end <= start) {
      return { rate: 0.35, dday: 180 };
    }
    const total = end - start;
    const elapsed = Math.max(0, Math.min(total, today - start));
    const rate = elapsed / total;
    const dday = Math.ceil((end - today) / 86400000);
    return { rate, dday };
  }

  function gradePushups(n) {
    if (n >= 72) return '특급';
    if (n >= 64) return '1급';
    if (n >= 56) return '2급';
    if (n >= 48) return '3급';
    return '불합격';
  }
  function gradeSitups(n) {
    if (n >= 86) return '특급';
    if (n >= 78) return '1급';
    if (n >= 70) return '2급';
    if (n >= 62) return '3급';
    return '불합격';
  }
  function gradeRun3km(sec) {
    if (sec <= 750) return '특급';
    if (sec <= 810) return '1급';
    if (sec <= 870) return '2급';
    if (sec <= 930) return '3급';
    return '불합격';
  }
  function gradeToScore(g) {
    return { '특급': 100, '1급': 82, '2급': 64, '3급': 45, '불합격': 20 }[g] || 20;
  }
  function getOverallArmyGrade() {
    const g1 = gradePushups(state.fitness.pushups);
    const g2 = gradeSitups(state.fitness.situps);
    const g3 = gradeRun3km(state.fitness.run3kmSec);
    const order = ['특급', '1급', '2급', '3급', '불합격'];
    const worstIdx = Math.max(order.indexOf(g1), order.indexOf(g2), order.indexOf(g3));
    return { g1, g2, g3, overall: order[worstIdx] };
  }

  function getCompletedBooksCount() {
    const r = state.reading;
    const archivedDone = (r.logs || []).filter(l => l.isCompletedBook).length;
    const legacyDone = (r.books || []).filter(b => b.completed).length;
    return (r.completedBase || 0) + archivedDone + legacyDone;
  }

  function getThemeProgress() {
    // 1. Fitness
    let fitnessPct = 0;
    if (state.fitness.mode === 'big3') {
      const total = state.fitness.squat + state.fitness.bench + state.fitness.deadlift;
      fitnessPct = Math.min(100, (total / Math.max(1, state.fitness.big3Target)) * 100);
    } else {
      const { g1, g2, g3 } = getOverallArmyGrade();
      fitnessPct = (gradeToScore(g1) + gradeToScore(g2) + gradeToScore(g3)) / 3;
    }

    // 2. Reading (archived completed books + in-progress pages)
    let equivBooks = getCompletedBooksCount();
    for (const b of (state.reading.books || [])) {
      if (!b.completed) {
        equivBooks += Math.min(1, (b.currentPage || 0) / Math.max(1, b.totalPages || 1));
      }
    }
    const readingPct = Math.min(100, (equivBooks / Math.max(1, state.reading.targetBooks)) * 100);

    // 3. Learning
    const lItems = state.learning.items || [];
    const learningPct = lItems.length
      ? lItems.reduce((acc, it) => acc + Math.min(100, (it.current / Math.max(1, it.total)) * 100), 0) / lItems.length
      : 0;

    // 4. Finance
    const financePct = Math.min(100, (state.finance.currentAmount / Math.max(1, state.finance.targetAmount)) * 100);

    // 5. Discharge
    const goals = state.discharge.goals || [];
    let dischargePct = 0;
    if (goals.length) {
      const goalPcts = goals.map(g => {
        const ms = g.milestones || [];
        if (!ms.length) return 0;
        return (ms.filter(m => m.done).length / ms.length) * 100;
      });
      dischargePct = goalPcts.reduce((a, b) => a + b, 0) / goals.length;
    }

    return {
      fitness: Math.round(fitnessPct),
      reading: Math.round(readingPct),
      learning: Math.round(learningPct),
      finance: Math.round(financePct),
      discharge: Math.round(dischargePct)
    };
  }

  function getTodayCompletionRatio() {
    const log = ensureTodayLog();
    if (!log.blocks || !log.blocks.length) return log.reflection ? 0.35 : 0.12;
    const done = log.blocks.filter(b => b.done).length;
    return done / log.blocks.length;
  }

  // =========================================================================
  // NIGHT MARCH INTRO CONTROLLER
  // =========================================================================
  let introAutoTimer = null;

  function pickIntroQuote() {
    let visits = 0;
    try {
      visits = parseInt(localStorage.getItem(INTRO_VISIT_KEY) || '0', 10) || 0;
      localStorage.setItem(INTRO_VISIT_KEY, String(visits + 1));
    } catch (e) {}

    if (visits === 0) return INTRO_QUOTES[0];
    if (visits === 1) return INTRO_QUOTES[1];
    const weighted = [0, 0, 1, 1, 2, 3, 4, 5];
    return INTRO_QUOTES[weighted[Math.floor(Math.random() * weighted.length)]];
  }

  function showIntro(force = false) {
    const overlay = document.getElementById('intro-overlay');
    const canvas = document.getElementById('intro-canvas');
    if (!overlay || !canvas) return;

    const alreadySeen = sessionStorage.getItem(INTRO_SEEN_KEY) === '1';
    if (!force && (!state.settings.introEnabled || alreadySeen)) {
      if (global.MilliSky) global.MilliSky.playTimelapse();
      return;
    }

    const q = pickIntroQuote();
    const { dday } = getServiceStats();
    document.getElementById('intro-quote-en').textContent = q.en;
    document.getElementById('intro-quote-ko').textContent = q.ko;
    document.getElementById('intro-dday').textContent =
      dday > 0 ? `전역까지 D-${dday}` : (dday === 0 ? '전역 D-Day' : '여명의 아침');

    overlay.classList.remove('hidden', 'fade-out');
    sessionStorage.setItem(INTRO_SEEN_KEY, '1');

    if (global.MilliSky) global.MilliSky.startIntro(canvas);

    clearTimeout(introAutoTimer);
    introAutoTimer = setTimeout(() => dismissIntro(), 3400);
  }

  function dismissIntro() {
    clearTimeout(introAutoTimer);
    const overlay = document.getElementById('intro-overlay');
    if (!overlay || overlay.classList.contains('hidden')) return;
    overlay.classList.add('fade-out');
    setTimeout(() => {
      overlay.classList.add('hidden');
      overlay.classList.remove('fade-out');
      if (global.MilliSky) {
        global.MilliSky.stopIntro();
        global.MilliSky.playTimelapse();
      }
    }, 340);
  }

  // =========================================================================
  // DRAG-TRIGGERED FLOATING BOTTOM NAVIGATION BAR
  // =========================================================================
  let navHideTimer = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let isPointerDragging = false;

  function showFloatingNav(extend = false) {
    if (isMilestoneDragging) return;
    const nav = document.getElementById('floating-nav');
    const peek = document.getElementById('nav-peek-handle');
    if (!nav) return;
    nav.classList.add('visible');
    if (peek) peek.classList.add('hidden');
    clearTimeout(navHideTimer);
    navHideTimer = setTimeout(() => hideFloatingNav(), extend ? 4800 : 3800);
  }

  function hideFloatingNav() {
    const nav = document.getElementById('floating-nav');
    const peek = document.getElementById('nav-peek-handle');
    if (!nav) return;
    nav.classList.remove('visible');
    if (peek) peek.classList.remove('hidden');
  }

  function initDragFloatingNav() {
    document.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1 || isMilestoneDragging) return;
      if (e.target.closest('.modal-backdrop.open') || e.target.closest('#intro-overlay:not(.hidden)')) return;
      dragStartX = e.touches[0].clientX;
      dragStartY = e.touches[0].clientY;
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
      if (e.touches.length !== 1 || isMilestoneDragging) return;
      if (e.target.closest('.modal-backdrop.open') || e.target.closest('#intro-overlay:not(.hidden)')) return;
      if (e.target.closest('.drag-handle')) return;
      const dx = Math.abs(e.touches[0].clientX - dragStartX);
      const dy = Math.abs(e.touches[0].clientY - dragStartY);
      if (e.target.closest('[data-no-nav-drag]')) {
        if (dy > 24 && dy > dx) showFloatingNav();
        return;
      }
      if (dy > 16 || dx > 26) {
        showFloatingNav();
      }
    }, { passive: true });

    document.addEventListener('mousedown', (e) => {
      if (isMilestoneDragging) return;
      if (e.target.closest('.modal-backdrop.open') || e.target.closest('input, textarea, select, button, .milestone-row')) return;
      isPointerDragging = true;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
    });
    document.addEventListener('mousemove', (e) => {
      if (!isPointerDragging || isMilestoneDragging) return;
      if (e.target.closest('[data-no-nav-drag]') || e.target.closest('.drag-handle')) return;
      if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 18) {
        showFloatingNav();
        isPointerDragging = false;
      }
    });
    document.addEventListener('mouseup', () => { isPointerDragging = false; });

    document.addEventListener('wheel', (e) => {
      if (isMilestoneDragging || e.target.closest('.modal-backdrop.open')) return;
      if (Math.abs(e.deltaY) > 8) showFloatingNav();
    }, { passive: true });

    const navEl = document.getElementById('floating-nav');
    if (navEl) {
      navEl.addEventListener('pointerdown', () => showFloatingNav(true));
    }
  }

  // =========================================================================
  // GLOBAL DIRECT NUMBER INPUT MODAL
  // =========================================================================
  function openNumModal({ title, desc, value, unit = '', min = 0, max = 999999, integer = false, onConfirm }) {
    numModalCallback = { min, max, integer, onConfirm };
    document.getElementById('num-modal-title').textContent = title || '숫자 직접 입력';
    document.getElementById('num-modal-desc').textContent = desc || '새 값을 입력하고 적용을 누르세요';
    const inp = document.getElementById('num-modal-input');
    inp.value = value;
    inp.step = integer ? '1' : 'any';
    document.getElementById('num-modal-unit').textContent = unit;
    document.getElementById('num-modal').classList.add('open');
    setTimeout(() => { inp.focus(); inp.select(); }, 60);
  }

  function closeNumModal() {
    document.getElementById('num-modal').classList.remove('open');
    numModalCallback = null;
  }

  function confirmNumModal() {
    if (!numModalCallback) return;
    const raw = document.getElementById('num-modal-input').value;
    let val = Number(raw);
    if (isNaN(val)) {
      showToast('올바른 숫자를 입력해 주세요.');
      return;
    }
    if (numModalCallback.integer) val = Math.round(val);
    val = Math.max(numModalCallback.min, Math.min(numModalCallback.max, val));
    const cb = numModalCallback.onConfirm;
    closeNumModal();
    cb(val);
  }

  function openEditModal(title, bodyHtml) {
    document.getElementById('edit-modal-title').textContent = title;
    document.getElementById('edit-modal-body').innerHTML = bodyHtml;
    document.getElementById('edit-modal').classList.add('open');
  }

  function closeEditModal() {
    document.getElementById('edit-modal').classList.remove('open');
  }

  // =========================================================================
  // TAB NAVIGATION & SYNC
  // =========================================================================
  function switchTab(tab, scrollThemeKey = null) {
    currentTab = tab;
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    const targetPane = document.getElementById(`tab-${tab}`);
    if (targetPane) targetPane.classList.add('active');

    document.querySelectorAll('#floating-nav .nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    if (tab === 'home') {
      renderHome();
      if (global.MilliSky) {
        global.MilliSky.resizeMainCanvas();
        global.MilliSky.playTimelapse();
      }
    } else if (tab === 'themes') {
      renderThemes();
      if (scrollThemeKey) {
        setTimeout(() => {
          const card = document.getElementById(`theme-card-${scrollThemeKey}`);
          if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
      }
    } else if (tab === 'calendar') {
      renderCalendar();
    } else if (tab === 'settings') {
      renderSettings();
    }

    showFloatingNav(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function syncSkyAndHeader() {
    const { rate, dday } = getServiceStats();
    const effectiveRate = state.settings.skyPreviewRate !== null
      ? state.settings.skyPreviewRate / 100
      : rate;
    const progress = getThemeProgress();
    const avgGoal = Math.round(
      (progress.fitness + progress.reading + progress.learning + progress.finance + progress.discharge) / 5
    );

    const aiBadge = document.getElementById('ai-mode-badge');
    if (aiBadge && global.MilliAI) {
      const info = global.MilliAI.getModeInfo();
      aiBadge.textContent = info.badge;
      aiBadge.classList.toggle('gemini-on', info.active);
    }

    const ddayEl = document.getElementById('sky-dday');
    if (ddayEl) ddayEl.textContent = dday > 0 ? `전역 D-${dday}` : (dday === 0 ? '전역 D-Day 🎉' : '전역 완료 🌅');

    const svcPct = Math.round(effectiveRate * 100);
    const svcEl = document.getElementById('sky-service-pct');
    const goalEl = document.getElementById('sky-goal-pct');
    const svcBar = document.getElementById('sky-service-bar');
    const goalBar = document.getElementById('sky-goal-bar');
    if (svcEl) svcEl.textContent = `${svcPct}%`;
    if (goalEl) goalEl.textContent = `${avgGoal}%`;
    if (svcBar) svcBar.style.width = `${svcPct}%`;
    if (goalBar) goalBar.style.width = `${avgGoal}%`;

    if (global.MilliSky) {
      global.MilliSky.updateState({
        serviceRate: effectiveRate,
        themeProgress: progress,
        todayCompletion: getTodayCompletionRatio()
      });
    }
  }

  // =========================================================================
  // TAB 1: HOME (오늘의 정비)
  // =========================================================================
  function renderHome() {
    syncSkyAndHeader();
    const weekend = isWeekendDate();
    const dayBadge = document.getElementById('home-day-type-badge');
    if (dayBadge) dayBadge.textContent = weekend ? '주말 · 13:00~' : '주중 · 18:00~';

    const avail = Number(state.planner.availableHours || 2);
    document.getElementById('home-avail-display').textContent = `${avail.toFixed(1)}시간`;
    document.getElementById('home-avail-slider').value = Math.min(6, Math.max(0.5, avail));

    document.querySelectorAll('#home-cond-group .pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.cond === state.planner.condition);
    });

    const pillWrap = document.getElementById('home-theme-pills');
    pillWrap.innerHTML = Object.entries(THEME_META).map(([k, m]) => {
      const on = state.planner.activeThemes.includes(k);
      return `<button class="pill ${on ? 'active' : ''}" onclick="ML.toggleActiveTheme('${k}')">${m.icon} ${m.label}</button>`;
    }).join('');

    const noteEl = document.getElementById('home-coach-note');
    if (state.planner.lastCoachNote) {
      noteEl.style.display = 'block';
      noteEl.textContent = state.planner.lastCoachNote;
    } else {
      noteEl.style.display = 'none';
    }

    const log = ensureTodayLog();
    const listEl = document.getElementById('home-blocks-list');
    if (!log.blocks.length) {
      listEl.innerHTML = `<div class="empty-msg">위 버튼으로 오늘의 스마트 루틴을 배분하거나<br/>직접 타임블록을 추가해 보세요.</div>`;
    } else {
      listEl.innerHTML = log.blocks.map(b => {
        const meta = THEME_META[b.theme] || THEME_META.fitness;
        const bid = escHtml(b.id);
        return `
          <div class="block-item ${b.done ? 'done' : ''}">
            <button type="button" class="check-circle ${b.done ? 'checked' : ''}" onclick="ML.toggleBlock('${bid}')">${b.done ? '✓' : ''}</button>
            <div class="block-body">
              <div class="block-meta">
                <span style="color:${meta.color}; font-weight:700;">${meta.icon} ${meta.label}</span>
                <span>${escHtml(b.timeLabel || '')}</span>
                <span class="num-editable subtle" style="font-size:11px; padding:1px 5px;" onclick="ML.editBlockMinutes('${bid}')">${b.minutes}분</span>
              </div>
              <div class="block-title">${escHtml(b.title)}</div>
            </div>
            <button type="button" class="btn btn-xs btn-danger" onclick="ML.deleteBlock('${bid}')">✕</button>
          </div>
        `;
      }).join('');
    }

    const refInput = document.getElementById('home-reflection-input');
    if (refInput && document.activeElement !== refInput) {
      refInput.value = log.reflection || '';
    }
  }

  function onAvailSlider(val) {
    state.planner.availableHours = Number(val);
    document.getElementById('home-avail-display').textContent = `${Number(val).toFixed(1)}시간`;
    saveState();
  }

  function editHomeAvailHours() {
    openNumModal({
      title: '오늘 가용 자유시간',
      desc: '0.5 ~ 12시간 사이로 입력하세요',
      value: state.planner.availableHours,
      unit: '시간',
      min: 0.5,
      max: 12,
      onConfirm: (v) => {
        state.planner.availableHours = Math.round(v * 10) / 10;
        saveState();
        renderHome();
      }
    });
  }

  function setCondition(c) {
    state.planner.condition = c;
    saveState();
    renderHome();
  }

  function toggleActiveTheme(key) {
    const arr = state.planner.activeThemes;
    const idx = arr.indexOf(key);
    if (idx >= 0) {
      if (arr.length === 1) { showToast('최소 1개 테마는 선택되어 있어야 합니다.'); return; }
      arr.splice(idx, 1);
    } else {
      arr.push(key);
    }
    saveState();
    renderHome();
  }

  function getRecentReflections(limit = 7) {
    return Object.entries(state.dailyLogs || {})
      .filter(([, v]) => v && v.reflection && v.reflection.trim())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, limit)
      .map(([date, v]) => ({ date, text: v.reflection.trim() }));
  }

  async function generateRoutine() {
    const btn = document.getElementById('btn-gen-routine');
    if (btn) {
      btn.disabled = true;
      btn.textContent = global.MilliAI.hasApiKey() ? '✨ Gemini AI가 루틴을 설계하는 중...' : '⚡ 루틴 배분 중...';
    }
    try {
      const res = await global.MilliAI.generateSmartRoutine({
        hours: state.planner.availableHours,
        condition: state.planner.condition,
        activeThemes: state.planner.activeThemes,
        state,
        isWeekend: isWeekendDate(),
        recentReflections: getRecentReflections(4)
      });
      const log = ensureTodayLog();
      log.blocks = res.blocks;
      const prefix = res.source === 'gemini' ? '🤖 [Gemini AI] ' : '⚡ [로컬 스마트] ';
      state.planner.lastCoachNote = prefix + res.coachNote;
      if (res.fallbackReason) {
        showToast('Gemini 응답 지연/오류로 로컬 스마트 루틴으로 배분했습니다.');
      } else {
        showToast(res.source === 'gemini' ? '✨ Gemini AI 맞춤 루틴 생성 완료!' : '⚡ 오늘의 타임블록이 배분되었습니다.');
      }
      saveState();
      renderHome();
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = '✨ AI 스마트 루틴 자동 배분하기';
      }
    }
  }

  function toggleBlock(id) {
    const log = ensureTodayLog();
    const b = log.blocks.find(x => sameId(x.id, id));
    if (!b) return;
    b.done = !b.done;
    if (b.done && global.MilliSky) global.MilliSky.triggerStarBurst();
    saveState();
    renderHome();
  }

  function editBlockMinutes(id) {
    const log = ensureTodayLog();
    const b = log.blocks.find(x => sameId(x.id, id));
    if (!b) return;
    openNumModal({
      title: '타임블록 시간 수정',
      desc: b.title,
      value: b.minutes,
      unit: '분',
      min: 5,
      max: 360,
      integer: true,
      onConfirm: (v) => {
        b.minutes = v;
        saveState();
        renderHome();
      }
    });
  }

  function deleteBlock(id) {
    const log = ensureTodayLog();
    log.blocks = log.blocks.filter(x => !sameId(x.id, id));
    saveState();
    renderHome();
  }

  function openAddBlockModal() {
    const opts = Object.entries(THEME_META)
      .map(([k, m]) => `<option value="${k}">${m.icon} ${m.label}</option>`).join('');
    openEditModal('새 타임블록 추가', `
      <div class="form-field">
        <label class="form-label">테마</label>
        <select id="mb-theme" class="select">${opts}</select>
      </div>
      <div class="form-field">
        <label class="form-label">활동 내용</label>
        <input id="mb-title" class="input" placeholder="예: 독서 30페이지, 팔굽혀펴기 5세트" />
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div class="form-field">
          <label class="form-label">시간대 (선택)</label>
          <input id="mb-time" class="input" placeholder="예: 19:00~19:45" />
        </div>
        <div class="form-field">
          <label class="form-label">소요 시간</label>
          <div class="input-with-unit">
            <input id="mb-min" type="number" class="input" value="40" min="5" max="300" />
            <span class="input-unit-suffix">분</span>
          </div>
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button class="btn btn-primary btn-full" onclick="ML.submitAddBlock()">추가</button>
      </div>
    `);
  }

  function submitAddBlock() {
    const theme = document.getElementById('mb-theme').value;
    const title = document.getElementById('mb-title').value.trim();
    const timeLabel = document.getElementById('mb-time').value.trim();
    const minutes = Math.max(5, parseInt(document.getElementById('mb-min').value, 10) || 30);
    if (!title) { showToast('활동 내용을 입력해 주세요.'); return; }
    if (!assertSafeText(title, '타임블록')) return;

    const log = ensureTodayLog();
    const normNew = title.replace(/\s+/g, '').toLowerCase();
    const isDup = log.blocks.some(b => String(b.title || '').replace(/\s+/g, '').toLowerCase() === normNew);
    if (isDup) {
      showToast('이미 오늘 타임블록에 같은 내용이 등록되어 있습니다.');
      return;
    }

    log.blocks.push({ id: uid('tb'), theme, title, timeLabel, minutes, done: false });
    saveState();
    closeEditModal();
    renderHome();
  }

  function checkReflectionInput(val) {
    const warn = document.getElementById('home-sec-warn');
    if (!warn || !global.MilliAI) return;
    const res = global.MilliAI.checkSecurity(val);
    if (!res.safe) {
      warn.textContent = `⚠️ 군사 보안 민감 키워드 감지 (${res.matches.join(', ')}) — 개인적인 표현으로 수정해 주세요.`;
      warn.classList.add('show');
    } else {
      warn.classList.remove('show');
    }
  }

  function saveTodayReflection() {
    const text = (document.getElementById('home-reflection-input').value || '').trim();
    if (text && !assertSafeText(text, '별빛 기록지')) return;
    const log = ensureTodayLog();
    log.reflection = text;
    saveState();
    syncSkyAndHeader();
    showToast('✨ 오늘의 별빛 기록지가 저장되었습니다.');
  }

  function toggleNightVision() {
    if (!global.MilliSky) return;
    const on = global.MilliSky.toggleNightVision();
    const btn = document.getElementById('btn-night-sky');
    if (btn) btn.classList.toggle('active', on);
  }

  function replaySky() {
    if (global.MilliSky) global.MilliSky.playTimelapse();
  }

  // =========================================================================
  // TAB 2: THEMES (5대 테마)
  // =========================================================================
  function renderStarBar(rating, onClickFnName, argId) {
    const safeId = escHtml(argId);
    let html = `<span class="star-bar" title="별점 변경">`;
    for (let i = 1; i <= 5; i++) {
      const filled = rating >= i;
      const half = !filled && rating >= i - 0.5;
      const glyph = filled ? '★' : (half ? '⯪' : '★');
      const cls = (filled || half) ? '' : 'star-dim';
      html += `<span class="${cls}" onclick="${onClickFnName}('${safeId}', ${i})">${glyph}</span>`;
    }
    html += `<span class="text-xs" style="margin-left:4px; color:var(--gold);">${rating > 0 ? rating.toFixed(1) : '미평가'}</span></span>`;
    return html;
  }

  function buildFitnessTrendSvg() {
    const hist = [...(state.fitness.history || [])].sort((a, b) => a.date.localeCompare(b.date));
    const metric = state.fitness.graphMetric || 'pushups';
    if (!hist.length) {
      return `<div class="empty-msg">측정 기록을 추가하면 가로로 드래그 가능한 추이 그래프가 표시됩니다.</div>`;
    }

    const vals = hist.map(h => {
      if (metric === 'pushups') return Number(h.pushups || 0);
      if (metric === 'situps') return Number(h.situps || 0);
      if (metric === 'run3km') return Number(h.run3kmSec || 840);
      return Number(h.big3 || 0);
    });

    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const span = Math.max(1, maxV - minV);
    const padX = 36;
    const stepX = 76;
    const svgW = Math.max(360, padX * 2 + Math.max(0, hist.length - 1) * stepX);
    const svgH = 148;
    const topY = 26;
    const botY = 112;

    const coords = hist.map((h, i) => {
      const x = hist.length === 1 ? svgW / 2 : padX + i * stepX;
      const norm = metric === 'run3km'
        ? (maxV - vals[i]) / span
        : (vals[i] - minV) / span;
      const y = maxV === minV ? (topY + botY) / 2 : botY - norm * (botY - topY);
      const valLabel = metric === 'run3km'
        ? formatSecToMMSS(vals[i])
        : (metric === 'big3' ? `${vals[i]}kg` : `${vals[i]}회`);
      return { x, y, dateLabel: h.date.slice(5), valLabel };
    });

    const linePts = coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const areaPts = `${coords[0].x.toFixed(1)},${botY + 12} ${linePts} ${coords[coords.length - 1].x.toFixed(1)},${botY + 12}`;
    const colorMap = { pushups: '#fbbf24', situps: '#60a5fa', run3km: '#34d399', big3: '#c084fc' };
    const col = colorMap[metric] || '#fbbf24';

    const dotsHtml = coords.map(c => `
      <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4.5" fill="${col}" stroke="#040814" stroke-width="2" />
      <text x="${c.x.toFixed(1)}" y="${(c.y - 10).toFixed(1)}" text-anchor="middle" fill="#f8fafc" font-size="11" font-weight="700">${c.valLabel}</text>
      <text x="${c.x.toFixed(1)}" y="${svgH - 8}" text-anchor="middle" fill="#94a3b8" font-size="10">${c.dateLabel}</text>
    `).join('');

    return `
      <div id="fitness-graph-scroller" class="graph-scroll-wrap" data-no-nav-drag="true">
        <svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" style="display:block;">
          <defs>
            <linearGradient id="fitGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${col}" stop-opacity="0.32" />
              <stop offset="100%" stop-color="${col}" stop-opacity="0.0" />
            </linearGradient>
          </defs>
          <line x1="12" y1="${botY + 12}" x2="${svgW - 12}" y2="${botY + 12}" stroke="rgba(148,163,184,0.18)" stroke-width="1" />
          ${coords.length > 1 ? `<polygon points="${areaPts}" fill="url(#fitGrad)" />` : ''}
          ${coords.length > 1 ? `<polyline points="${linePts}" fill="none" stroke="${col}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />` : ''}
          ${dotsHtml}
        </svg>
      </div>
      <div class="text-xs" style="text-align:right; margin-top:4px;">← 그래프를 좌우로 드래그해 이전 기록 확인 →</div>
    `;
  }

  function renderFitnessCard(pct) {
    const f = state.fitness;
    const grades = getOverallArmyGrade();
    const big3Total = f.squat + f.bench + f.deadlift;
    const histSorted = [...(f.history || [])].sort((a, b) => b.date.localeCompare(a.date));

    const armyHtml = `
      <div class="row-between" style="margin-bottom:10px;">
        <span class="card-sub">종합 체력등급 판정</span>
        <span class="grade-badge grade-${grades.overall}">${grades.overall}</span>
      </div>
      <div class="stat-row">
        <div>
          <div style="font-weight:600;">팔굽혀펴기 (2분) <span class="grade-badge grade-${grades.g1}">${grades.g1}</span></div>
          <div class="text-xs">특급 72 · 1급 64 · 2급 56</div>
        </div>
        <div class="stepper">
          <button class="step-btn" onclick="ML.stepFitness('pushups', -1)">-</button>
          <span class="num-editable" onclick="ML.editFitnessNum('pushups')">${f.pushups}회</span>
          <button class="step-btn" onclick="ML.stepFitness('pushups', 1)">+</button>
        </div>
      </div>
      <div class="stat-row">
        <div>
          <div style="font-weight:600;">윗몸일으키기 (2분) <span class="grade-badge grade-${grades.g2}">${grades.g2}</span></div>
          <div class="text-xs">특급 86 · 1급 78 · 2급 70</div>
        </div>
        <div class="stepper">
          <button class="step-btn" onclick="ML.stepFitness('situps', -1)">-</button>
          <span class="num-editable" onclick="ML.editFitnessNum('situps')">${f.situps}회</span>
          <button class="step-btn" onclick="ML.stepFitness('situps', 1)">+</button>
        </div>
      </div>
      <div class="stat-row">
        <div>
          <div style="font-weight:600;">3km 뜀걸음 <span class="grade-badge grade-${grades.g3}">${grades.g3}</span></div>
          <div class="text-xs">특급 12:30 · 1급 13:30</div>
        </div>
        <div class="stepper">
          <button class="step-btn" onclick="ML.stepFitness('run3kmSec', -5)">-</button>
          <span class="num-editable" onclick="ML.editRunTime()">${formatSecToMMSS(f.run3kmSec)}</span>
          <button class="step-btn" onclick="ML.stepFitness('run3kmSec', 5)">+</button>
        </div>
      </div>
    `;

    const presets = [300, 350, 400, 450, 500];
    const big3Html = `
      <div class="row-between" style="margin-bottom:8px;">
        <span class="card-sub">3대 합계 / 목표 중량</span>
        <div>
          <strong style="font-size:15px; color:var(--gold);">${big3Total}kg</strong>
          <span class="text-xs"> / </span>
          <span class="num-editable" onclick="ML.editFitnessNum('big3Target')">${f.big3Target}kg</span>
        </div>
      </div>
      <div class="pill-row" style="margin-bottom:10px;">
        ${presets.map(p => `<button class="pill ${f.big3Target === p ? 'active' : ''}" onclick="ML.setBig3Target(${p})">${p}kg</button>`).join('')}
        <button class="pill" onclick="ML.editFitnessNum('big3Target')">직접입력</button>
      </div>
      ${[['squat', '스쿼트'], ['bench', '벤치프레스'], ['deadlift', '데드리프트']].map(([k, lbl]) => `
        <div class="stat-row">
          <div style="font-weight:600;">${lbl}</div>
          <div class="stepper">
            <button class="step-btn" onclick="ML.stepFitness('${k}', -2.5)">-</button>
            <span class="num-editable" onclick="ML.editFitnessNum('${k}')">${f[k]}kg</span>
            <button class="step-btn" onclick="ML.stepFitness('${k}', 2.5)">+</button>
          </div>
        </div>
      `).join('')}
    `;

    return `
      <div id="theme-card-fitness" class="card">
        <div class="card-head">
          <h2 class="card-title">💪 체력 <span class="text-xs">(아령 별자리 · ${pct}%)</span></h2>
          <button class="btn btn-xs btn-gold" onclick="ML.openAddFitnessLogModal()">+ 측정 기록</button>
        </div>
        <div class="seg-tabs">
          <button class="seg-btn ${f.mode === 'army' ? 'active' : ''}" onclick="ML.setFitnessMode('army')">🎖️ 군 체력등급</button>
          <button class="seg-btn ${f.mode === 'big3' ? 'active' : ''}" onclick="ML.setFitnessMode('big3')">🏋️ 3대 중량</button>
        </div>
        ${f.mode === 'army' ? armyHtml : big3Html}

        <div class="mt-12">
          <div class="row-between" style="margin-bottom:6px;">
            <span style="font-weight:700; font-size:13px;">📈 기록 추이</span>
            <div class="pill-row">
              ${[['pushups','팔굽'], ['situps','윗몸'], ['run3km','3km'], ['big3','3대']].map(([mk, ml]) =>
                `<button class="pill ${f.graphMetric === mk ? 'active' : ''}" style="padding:3px 8px; font-size:11px;" onclick="ML.setFitnessGraphMetric('${mk}')">${ml}</button>`
              ).join('')}
            </div>
          </div>
          ${buildFitnessTrendSvg()}
        </div>

        <div class="mt-12">
          <div class="text-xs" style="margin-bottom:6px; font-weight:600;">기록 히스토리 (${histSorted.length}건)</div>
          ${histSorted.length ? histSorted.map(h => `
            <div class="stat-row" style="padding:7px 9px; margin-bottom:5px;">
              <div style="font-size:12px;">
                <strong>${escHtml(h.date)}</strong>
                <span class="text-xs" style="margin-left:6px;">팔굽 ${h.pushups} · 윗몸 ${h.situps} · 3km ${formatSecToMMSS(h.run3kmSec)} · 3대 ${h.big3}kg</span>
              </div>
              <button class="btn btn-xs btn-danger" onclick="ML.deleteFitnessLog('${escHtml(h.id)}')">✕</button>
            </div>
          `).join('') : '<div class="empty-msg">아직 측정 기록이 없습니다.</div>'}
        </div>
      </div>
    `;
  }

  function renderReadingCard(pct) {
    const r = state.reading;
    const completedCount = getCompletedBooksCount();
    const inProgressBooks = (r.books || []).filter(b => !b.completed);

    const booksHtml = inProgressBooks.length ? inProgressBooks.map(b => {
      const bid = escHtml(b.id);
      const bpct = Math.min(100, Math.round((b.currentPage / Math.max(1, b.totalPages)) * 100));
      return `
        <div class="sub-card">
          <div class="row-between" style="margin-bottom:4px;">
            <div style="min-width:0;">
              <strong style="font-size:14px;">${escHtml(b.title)}</strong>
              ${b.author ? `<span class="text-xs" style="margin-left:5px;">· ${escHtml(b.author)}</span>` : ''}
            </div>
            <div class="row-gap">
              <button class="btn btn-xs" onclick="ML.openBookModal('${bid}')">수정</button>
              <button class="btn btn-xs btn-danger" onclick="ML.deleteBook('${bid}')">✕</button>
            </div>
          </div>

          <div class="row-between" style="margin-bottom:7px;">
            ${renderStarBar(b.rating || 0, 'ML.setBookRating', b.id)}
            <span class="text-xs" style="color:var(--gold); font-weight:700;">진행중 ${bpct}%</span>
          </div>

          <div class="bar-track" style="margin-bottom:8px;">
            <div class="bar-fill" style="width:${bpct}%; background:linear-gradient(90deg,#a855f7,#f6e08d);"></div>
          </div>

          <div class="row-between">
            <div class="row-gap">
              <span class="num-editable" onclick="ML.editBookPage('${bid}', 'currentPage')">${b.currentPage}p</span>
              <span class="text-xs">/</span>
              <span class="num-editable subtle" onclick="ML.editBookPage('${bid}', 'totalPages')">${b.totalPages}p</span>
            </div>
            <div class="row-gap">
              <button class="btn btn-xs" onclick="ML.stepBookPage('${bid}', -10)">-10p</button>
              <button class="btn btn-xs" onclick="ML.stepBookPage('${bid}', 20)">+20p</button>
              <button class="btn btn-xs btn-gold" onclick="ML.completeBook('${bid}')">완독 ✓</button>
            </div>
          </div>
        </div>
      `;
    }).join('') : '<div class="empty-msg">현재 읽고 있는 책이 없습니다. <strong>+ 책 추가</strong>로 새 책을 등록해 보세요.</div>';

    const logsHtml = (r.logs || []).length ? r.logs.map(l => {
      const lid = escHtml(l.id);
      return `
        <div class="sub-card" style="padding:9px 10px;">
          <div class="row-between" style="margin-bottom:4px;">
            <div style="font-size:12px; font-weight:700; color:#e9d5ff; min-width:0;">
              ${l.isCompletedBook ? '<span class="grade-badge grade-2급" style="margin-right:4px;">완독</span>' : ''}
              『${escHtml(l.bookTitle || '독서 기록')}』
              ${l.author ? `<span class="text-xs" style="font-weight:400;">· ${escHtml(l.author)}</span>` : ''}
            </div>
            <div class="row-gap">
              <span class="text-xs">${escHtml(l.date)}</span>
              <button class="btn btn-xs" onclick="ML.openReadingLogModal('${lid}')">수정</button>
              <button class="btn btn-xs btn-danger" onclick="ML.deleteReadingLog('${lid}')">✕</button>
            </div>
          </div>
          <div class="row-between" style="margin-bottom:4px;">
            ${renderStarBar(l.rating || 0, 'ML.setReadingLogRating', l.id)}
            ${l.totalPages > 0 ? `<span class="text-xs">${l.totalPages}p</span>` : ''}
          </div>
          <div style="font-size:13px; color:${l.text ? 'var(--text-main)' : 'var(--text-muted)'};">
            ${l.text ? escHtml(l.text) : '수정 버튼을 눌러 인상 깊은 구절이나 한 줄 서평을 남겨보세요.'}
          </div>
        </div>
      `;
    }).join('') : '<div class="empty-msg">완독한 책이나 인상 깊은 한 줄 서평이 여기에 쌓입니다.</div>';

    return `
      <div id="theme-card-reading" class="card">
        <div class="card-head">
          <h2 class="card-title">📚 독서 <span class="text-xs">(펼친 책 별자리 · ${pct}%)</span></h2>
          <button class="btn btn-xs btn-gold" onclick="ML.openBookModal()">+ 책 추가</button>
        </div>

        <div class="row-between" style="margin-bottom:10px;">
          <span class="card-sub">완독 ${completedCount}권 / 목표 권수</span>
          <span class="num-editable" onclick="ML.editTargetBooks()">${r.targetBooks}권</span>
        </div>

        <div class="text-xs" style="margin-bottom:6px; font-weight:600;">📖 읽는 중인 책 (${inProgressBooks.length}권) · 완독 시 독서 기록으로 자동 이동</div>
        ${booksHtml}

        <div class="mt-12">
          <div class="row-between" style="margin-bottom:7px;">
            <span style="font-weight:700; font-size:13px;">📝 독서 기록 · 완독 아카이브 (${(r.logs || []).length})</span>
            <button class="btn btn-xs btn-gold" onclick="ML.openReadingLogModal()">+ 기록 추가</button>
          </div>
          ${logsHtml}
        </div>
      </div>
    `;
  }

  function renderLearningCard(pct) {
    const items = state.learning.items || [];
    const itemsHtml = items.length ? items.map(it => {
      const iid = escHtml(it.id);
      const ipct = Math.min(100, Math.round((it.current / Math.max(1, it.total)) * 100));
      const dday = calcDDay(it.targetDate);
      const dBadge = dday !== null ? `<span class="grade-badge grade-1급" style="margin-left:4px;">${formatDDayBadge(dday)}</span>` : '';
      return `
        <div class="sub-card">
          <div class="row-between" style="margin-bottom:6px;">
            <div style="min-width:0;">
              <span class="grade-badge ${it.type === '강의' ? 'grade-1급' : 'grade-2급'}">${escHtml(it.type)}</span>
              <strong style="margin-left:5px; font-size:14px;">${escHtml(it.title)}</strong>
              ${dBadge}
            </div>
            <div class="row-gap">
              <button class="btn btn-xs" onclick="ML.openLearningModal('${iid}')">수정</button>
              <button class="btn btn-xs btn-danger" onclick="ML.deleteLearningItem('${iid}')">✕</button>
            </div>
          </div>

          <div class="bar-track" style="margin-bottom:8px;">
            <div class="bar-fill" style="width:${ipct}%; background:linear-gradient(90deg,#3b82f6,#93c5fd);"></div>
          </div>

          <div class="row-between">
            <div class="row-gap">
              <span class="num-editable" onclick="ML.editLearningNum('${iid}', 'current')">${it.current}${escHtml(it.unit)}</span>
              <span class="text-xs">/</span>
              <span class="num-editable subtle" onclick="ML.editLearningNum('${iid}', 'total')">${it.total}${escHtml(it.unit)}</span>
              <span class="text-xs" style="color:var(--blue); font-weight:700;">(${ipct}%)</span>
            </div>
            <div class="stepper">
              <button class="step-btn" onclick="ML.stepLearning('${iid}', -1)">-</button>
              <button class="step-btn" onclick="ML.stepLearning('${iid}', 1)">+</button>
            </div>
          </div>
        </div>
      `;
    }).join('') : '<div class="empty-msg">강의나 교재/책을 여러 개 등록하고 원하는 단위(강·day·챕터·page·직접입력)로 관리하세요.</div>';

    return `
      <div id="theme-card-learning" class="card">
        <div class="card-head">
          <h2 class="card-title">🎓 학습 <span class="text-xs">(학사모 별자리 · ${pct}%)</span></h2>
          <button class="btn btn-xs btn-gold" onclick="ML.openLearningModal()">+ 강의/교재 추가</button>
        </div>
        ${itemsHtml}
      </div>
    `;
  }

  function renderFinanceCard(pct) {
    const fin = state.finance;
    const recordsSum = getFinanceRecordsSum();

    // ALL months aggregated chronologically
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
      <div id="finance-graph-scroller" class="graph-scroll-wrap" data-no-nav-drag="true" style="margin-bottom:4px;">
        <div class="finance-bar-strip">
          ${monthKeys.map(k => {
            const hPx = Math.max(8, Math.round((byMonth[k] / maxM) * 58));
            const shortLabel = `${k.slice(2, 4)}.${k.slice(5, 7)}`;
            return `
              <div class="finance-bar-col">
                <span style="font-size:10px; color:var(--gold); font-weight:700;">${byMonth[k]}</span>
                <div class="finance-bar-pillar" style="height:${hPx}px;"></div>
                <span style="font-size:10px; color:var(--text-sub);">${shortLabel}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
      <div class="text-xs" style="text-align:right; margin-bottom:10px;">← 좌우로 스크롤해 전체 월별 저축액(${monthKeys.length}개월) 확인 →</div>
    ` : '';

    const recSorted = [...(fin.monthlyRecords || [])].sort((a, b) => b.month.localeCompare(a.month));

    const renderAutoRuleCard = (cfgKey, icon, title, subtitle, dueList, dueTotal, recalcFn) => {
      const cfg = fin[cfgKey];
      return `
        <div class="sub-card">
          <div class="row-between" style="margin-bottom:8px;">
            <div>
              <strong style="font-size:13px;">${icon} ${title}</strong>
              <div class="text-xs">${subtitle}</div>
            </div>
            <label class="switch">
              <input type="checkbox" ${cfg.enabled ? 'checked' : ''} onchange="ML.toggleAutoSaving('${cfgKey}', this.checked)" />
              <span class="switch-slider"></span>
            </label>
          </div>

          <div class="row-between" style="margin-bottom:6px;">
            <span class="text-xs">시작월 (첫 납입월)</span>
            <input type="month" class="input-compact-month" value="${escHtml(cfg.startMonth || getCurrentYM())}" onchange="ML.setAutoSavingMonth('${cfgKey}', 'startMonth', this.value)" />
          </div>

          <div class="row-between" style="margin-bottom:7px;">
            <span class="text-xs">종료월 (선택 · 비우면 현재까지)</span>
            <div class="row-gap">
              <input type="month" class="input-compact-month" value="${escHtml(cfg.endMonth || '')}" min="${escHtml(cfg.startMonth || '')}" onchange="ML.setAutoSavingMonth('${cfgKey}', 'endMonth', this.value)" />
              ${cfg.endMonth ? `<button type="button" class="btn btn-xs" style="padding:2px 6px;" title="종료월 비우기" onclick="ML.setAutoSavingMonth('${cfgKey}', 'endMonth', '')">✕</button>` : ''}
            </div>
          </div>

          <div class="row-between" style="margin-bottom:7px;">
            <span class="text-xs">월 저축액 <span class="num-editable" onclick="ML.editAutoSaving('${cfgKey}', 'monthlyAmount')">${cfg.monthlyAmount}만원</span></span>
            <span class="text-xs">매월 <span class="num-editable subtle" onclick="ML.editAutoSaving('${cfgKey}', 'depositDay')">${cfg.depositDay}일</span></span>
          </div>

          <div class="row-between" style="padding-top:6px; border-top:1px solid var(--border);">
            <span class="text-xs" style="color:${cfg.enabled ? 'var(--emerald)' : 'var(--text-muted)'}; font-weight:600;">
              ${cfg.enabled ? `자동 계산: ${dueList.length}회 · 총 ${dueTotal.toLocaleString()}만원` : '자동 저축 꺼짐 (누적액 제외)'}
            </span>
            ${cfg.enabled ? `<button type="button" class="btn btn-xs" onclick="ML.${recalcFn}(true)">↻ 재계산</button>` : ''}
          </div>
        </div>
      `;
    };

    const baseBalanceInfo = fin.baseBalance > 0 ? `
      <div class="row-between" style="margin-bottom:8px; padding:5px 8px; border-radius:8px; background:rgba(6,12,26,0.6); border:1px solid var(--border);">
        <span class="text-xs">기초 잔액 ${fin.baseBalance.toLocaleString()}만 + 기록 합계 ${recordsSum.toLocaleString()}만</span>
        <button type="button" class="btn btn-xs" onclick="ML.resetBaseBalance()">기초잔액 0원</button>
      </div>
    ` : '';

    return `
      <div id="theme-card-finance" class="card">
        <div class="card-head">
          <h2 class="card-title">💰 재테크 <span class="text-xs">(다이아 별자리 · ${pct}%)</span></h2>
          <button class="btn btn-xs btn-gold" onclick="ML.openFinanceRecordModal()">+ 저축 기록</button>
        </div>

        <div class="row-between" style="margin-bottom:8px;">
          <div>
            <div class="text-xs">현재 누적 저축 (자동 합산)</div>
            <span class="num-editable" style="font-size:16px;" onclick="ML.editFinanceMain('currentAmount')">${fin.currentAmount.toLocaleString()}만원</span>
          </div>
          <div style="text-align:right;">
            <div class="text-xs">전역 목표 금액</div>
            <span class="num-editable subtle" style="font-size:15px;" onclick="ML.editFinanceMain('targetAmount')">${fin.targetAmount.toLocaleString()}만원</span>
          </div>
        </div>
        ${baseBalanceInfo}
        <div class="bar-track" style="margin-bottom:12px;">
          <div class="bar-fill" style="width:${pct}%; background:linear-gradient(90deg,#10b981,#f6e08d);"></div>
        </div>

        ${renderAutoRuleCard('militarySaving', '🏦', '군적금 자동 납입', '설정한 기간의 군적금 회차를 자동 합산', milDue, milTotal, 'recalculateMilitarySavings')}
        ${renderAutoRuleCard('baseSaving', '💳', '월 기본 자동저축', '군적금 외 고정 저축도 기간 설정·자동 합산', baseDue, baseTotal, 'recalculateBaseSavings')}

        <!-- 월별 저축액 기록 -->
        <div class="mt-12">
          <div class="row-between" style="margin-bottom:6px;">
            <span style="font-weight:700; font-size:13px;">📊 월별 저축액 기록</span>
            <span class="text-xs">총 ${recSorted.length}건 · 합계 ${recordsSum.toLocaleString()}만원</span>
          </div>
          ${chartHtml}
          <div style="max-height:260px; overflow-y:auto; padding-right:2px;">
            ${recSorted.length ? recSorted.map(rec => {
              const rid = escHtml(rec.id);
              return `
                <div class="stat-row" style="padding:7px 9px; margin-bottom:5px;">
                  <div style="min-width:0;">
                    <strong style="font-size:12px;">${escHtml(rec.month)}</strong>
                    <span style="color:var(--emerald); font-weight:700; margin-left:6px;">+${rec.amount}만원</span>
                    <div class="text-xs">${escHtml(rec.memo || (rec.source === 'manual' ? '수동 저축' : '자동 적립'))}</div>
                  </div>
                  <div class="row-gap">
                    <button class="btn btn-xs" onclick="ML.openFinanceRecordModal('${rid}')">수정</button>
                    <button class="btn btn-xs btn-danger" onclick="ML.deleteFinanceRecord('${rid}')">✕</button>
                  </div>
                </div>
              `;
            }).join('') : '<div class="empty-msg">월별 저축 내역이 아직 없습니다.</div>'}
          </div>
        </div>
      </div>
    `;
  }

  function renderDischargeCard(pct) {
    const goals = state.discharge.goals || [];
    const goalsHtml = goals.length ? goals.map(g => {
      const gid = escHtml(g.id);
      const ms = g.milestones || [];
      const doneCnt = ms.filter(m => m.done).length;
      const gpct = ms.length ? Math.round((doneCnt / ms.length) * 100) : 0;

      return `
        <div class="sub-card" data-goal-id="${gid}">
          <div class="row-between" style="margin-bottom:6px;">
            <div>
              <strong style="font-size:14px; color:#fecdd3;">✈️ ${escHtml(g.title)}</strong>
              <span class="text-xs" style="margin-left:5px;">(${doneCnt}/${ms.length} · ${gpct}%)</span>
            </div>
            <div class="row-gap">
              <button class="btn btn-xs" onclick="ML.openGoalModal('${gid}')">이름수정</button>
              <button class="btn btn-xs btn-danger" onclick="ML.deleteGoal('${gid}')">✕</button>
            </div>
          </div>
          <div class="bar-track" style="margin-bottom:9px;">
            <div class="bar-fill" style="width:${gpct}%; background:linear-gradient(90deg,#fb7185,#f6e08d);"></div>
          </div>

          <div class="milestone-list" data-goal-id="${gid}">
            ${ms.length ? ms.map((m, idx) => {
              const mid = escHtml(m.id);
              return `
                <div class="milestone-row" data-goal-id="${gid}" data-ms-id="${mid}" data-idx="${idx}">
                  <span class="drag-handle" title="꾹 눌러 순서 이동">≡</span>
                  <button type="button" class="check-circle ${m.done ? 'checked' : ''}" aria-label="완료 토글" onclick="event.stopPropagation(); ML.toggleMilestone('${gid}', '${mid}')">${m.done ? '✓' : ''}</button>
                  <div class="milestone-text ${m.done ? 'done' : ''}" onclick="ML.onMilestoneTextTap('${gid}', '${mid}')">${escHtml(m.text)}</div>
                  <button type="button" class="btn btn-xs btn-danger" style="padding:3px 7px;" onclick="event.stopPropagation(); ML.deleteMilestone('${gid}', '${mid}')">✕</button>
                </div>
              `;
            }).join('') : '<div class="text-xs" style="padding:6px 2px;">아래에서 이 목표의 마일스톤을 추가하세요.</div>'}
          </div>

          <div class="row-gap mt-8">
            <input id="ms-input-${gid}" class="input" style="padding:7px 10px;" placeholder="새 마일스톤 입력..." onkeydown="if(event.key==='Enter') ML.addMilestone('${gid}')" />
            <button class="btn btn-sm btn-gold" onclick="ML.addMilestone('${gid}')">추가</button>
          </div>
        </div>
      `;
    }).join('') : '<div class="empty-msg">전역 후 이루고 싶은 목표를 2개 이상 자유롭게 등록해 보세요.</div>';

    return `
      <div id="theme-card-discharge" class="card">
        <div class="card-head">
          <h2 class="card-title">✈️ 전역 준비 <span class="text-xs">(종이비행기 별자리 · ${pct}%)</span></h2>
          <button class="btn btn-xs btn-gold" onclick="ML.openGoalModal()">+ 목표 추가</button>
        </div>
        <div class="text-xs" style="margin-bottom:9px;">
          항목을 <strong>꾹 누른 채 위아래로 드래그</strong>하면 스크롤하며 자유롭게 순서를 바꿀 수 있습니다.
        </div>
        ${goalsHtml}
      </div>
    `;
  }

  function renderThemes() {
    syncSkyAndHeader();
    const prog = getThemeProgress();
    const wrap = document.getElementById('themes-container');
    wrap.innerHTML =
      renderFitnessCard(prog.fitness) +
      renderReadingCard(prog.reading) +
      renderLearningCard(prog.learning) +
      renderFinanceCard(prog.finance) +
      renderDischargeCard(prog.discharge);

    attachHorizontalDragScroll(document.getElementById('fitness-graph-scroller'));
    attachHorizontalDragScroll(document.getElementById('finance-graph-scroller'));
    bindMilestoneLongPressReorder();
  }

  // =========================================================================
  // LONG-PRESS DRAG & AUTO-SCROLL REORDERING FOR DISCHARGE MILESTONES
  // =========================================================================
  let suppressNextMilestoneTap = false;

  function bindMilestoneLongPressReorder() {
    document.querySelectorAll('.milestone-row').forEach(row => {
      const list = row.closest('.milestone-list');
      if (!list) return;

      let pressTimer = null;
      let dragActive = false;
      let movedDuringDrag = false;
      let startX = 0;
      let startY = 0;
      let lastClientY = 0;
      let scrollRaf = null;
      const goalId = row.dataset.goalId;

      function getCurrentIndex() {
        return Array.from(list.querySelectorAll('.milestone-row')).indexOf(row);
      }

      function trySwapAtY(clientY) {
        const rows = Array.from(list.querySelectorAll('.milestone-row'));
        const curIdx = rows.indexOf(row);
        if (curIdx < 0) return;

        for (let i = 0; i < rows.length; i++) {
          if (i === curIdx) continue;
          const rect = rows[i].getBoundingClientRect();
          const mid = rect.top + rect.height / 2;
          if (clientY < mid && i < curIdx) {
            swapMilestoneSilent(goalId, curIdx, i);
            list.insertBefore(row, rows[i]);
            movedDuringDrag = true;
            if (navigator.vibrate) navigator.vibrate(10);
            break;
          } else if (clientY > mid && i > curIdx) {
            swapMilestoneSilent(goalId, curIdx, i);
            list.insertBefore(row, rows[i].nextSibling);
            movedDuringDrag = true;
            if (navigator.vibrate) navigator.vibrate(10);
            break;
          }
        }
      }

      function autoScrollLoop() {
        if (!dragActive) return;
        const topZone = 95;
        const botZone = window.innerHeight - 95;
        if (lastClientY < topZone) {
          const speed = Math.max(3, Math.round(((topZone - lastClientY) / topZone) * 14));
          window.scrollBy(0, -speed);
          trySwapAtY(lastClientY);
        } else if (lastClientY > botZone) {
          const speed = Math.max(3, Math.round(((lastClientY - botZone) / 95) * 14));
          window.scrollBy(0, speed);
          trySwapAtY(lastClientY);
        }
        scrollRaf = requestAnimationFrame(autoScrollLoop);
      }

      function activateDrag() {
        dragActive = true;
        movedDuringDrag = false;
        isMilestoneDragging = true;
        suppressNextMilestoneTap = true;
        hideFloatingNav();
        row.classList.add('dragging');
        if (navigator.vibrate) navigator.vibrate(25);
        scrollRaf = requestAnimationFrame(autoScrollLoop);
      }

      function endDrag() {
        clearTimeout(pressTimer);
        pressTimer = null;
        if (scrollRaf) {
          cancelAnimationFrame(scrollRaf);
          scrollRaf = null;
        }
        if (dragActive) {
          dragActive = false;
          isMilestoneDragging = false;
          row.classList.remove('dragging');
          if (movedDuringDrag) {
            saveState();
            renderThemes();
            showToast('✈️ 마일스톤 순서를 변경했습니다.');
          }
          setTimeout(() => { suppressNextMilestoneTap = false; }, 120);
        }
      }

      // ---- TOUCH EVENTS (Mobile Long-Press + Scroll) ----
      row.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        if (e.target.closest('.check-circle, button, input')) return;
        const touch = e.touches[0];
        startX = touch.clientX;
        startY = touch.clientY;
        lastClientY = touch.clientY;
        const delay = e.target.closest('.drag-handle') ? 90 : 300;
        clearTimeout(pressTimer);
        pressTimer = setTimeout(() => activateDrag(), delay);
      }, { passive: true });

      row.addEventListener('touchmove', (e) => {
        if (e.touches.length !== 1) return;
        const touch = e.touches[0];
        lastClientY = touch.clientY;
        if (!dragActive) {
          // 아직 꾹 누르기가 완료되기 전에 손가락이 움직이면 일반 페이지 스크롤로 양보
          if (Math.hypot(touch.clientX - startX, touch.clientY - startY) > 10) {
            clearTimeout(pressTimer);
            pressTimer = null;
          }
          return;
        }
        e.preventDefault();
        trySwapAtY(touch.clientY);
      }, { passive: false });

      row.addEventListener('touchend', endDrag);
      row.addEventListener('touchcancel', endDrag);

      // ---- MOUSE EVENTS (PC Long-Press / Handle Drag) ----
      row.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        if (e.target.closest('.check-circle, button, input')) return;
        startX = e.clientX;
        startY = e.clientY;
        lastClientY = e.clientY;
        const delay = e.target.closest('.drag-handle') ? 60 : 280;

        function onMouseMove(ev) {
          lastClientY = ev.clientY;
          if (!dragActive) {
            if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 10) {
              clearTimeout(pressTimer);
              pressTimer = null;
            }
            return;
          }
          ev.preventDefault();
          trySwapAtY(ev.clientY);
        }
        function onMouseUp() {
          document.removeEventListener('mousemove', onMouseMove);
          document.removeEventListener('mouseup', onMouseUp);
          endDrag();
        }

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
        clearTimeout(pressTimer);
        pressTimer = setTimeout(() => activateDrag(), delay);
      });
    });
  }

  function swapMilestoneSilent(goalId, fromIdx, toIdx) {
    const g = state.discharge.goals.find(x => sameId(x.id, goalId));
    if (!g) return;
    const [item] = g.milestones.splice(fromIdx, 1);
    g.milestones.splice(toIdx, 0, item);
  }

  // ---- Fitness Actions ----
  function setFitnessMode(mode) { state.fitness.mode = mode; saveState(); renderThemes(); }
  function setFitnessGraphMetric(m) { state.fitness.graphMetric = m; saveState(); renderThemes(); }

  function stepFitness(field, delta) {
    const minMap = { pushups: 0, situps: 0, run3kmSec: 480, squat: 0, bench: 0, deadlift: 0 };
    state.fitness[field] = Math.max(minMap[field] ?? 0, Math.round((state.fitness[field] + delta) * 10) / 10);
    saveState();
    renderThemes();
  }

  function setBig3Target(val) {
    state.fitness.big3Target = val;
    saveState();
    renderThemes();
  }

  function editFitnessNum(field) {
    const labels = {
      pushups: ['팔굽혀펴기 (2분)', '회', true],
      situps: ['윗몸일으키기 (2분)', '회', true],
      squat: ['스쿼트 중량', 'kg', false],
      bench: ['벤치프레스 중량', 'kg', false],
      deadlift: ['데드리프트 중량', 'kg', false],
      big3Target: ['3대 중량 목표치', 'kg', true]
    };
    const [title, unit, integer] = labels[field] || ['수치 입력', '', false];
    openNumModal({
      title,
      value: state.fitness[field],
      unit,
      min: field === 'big3Target' ? 100 : 0,
      max: 1500,
      integer,
      onConfirm: (v) => {
        state.fitness[field] = v;
        saveState();
        renderThemes();
      }
    });
  }

  function editRunTime() {
    openEditModal('3km 뜀걸음 기록 직접 입력', `
      <div class="form-field">
        <label class="form-label">기록 입력 (분:초 형식 예: 12:45 또는 총 초)</label>
        <input id="run-time-inp" class="input" value="${formatSecToMMSS(state.fitness.run3kmSec)}" placeholder="12:30" />
      </div>
      <div class="modal-actions">
        <button class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button class="btn btn-primary btn-full" onclick="ML.submitRunTime()">적용</button>
      </div>
    `);
    setTimeout(() => { const el = document.getElementById('run-time-inp'); if (el) { el.focus(); el.select(); } }, 50);
  }

  function submitRunTime() {
    const sec = parseMMSSorSec(document.getElementById('run-time-inp').value);
    if (!sec) { showToast('예: 12:45 형식으로 입력해 주세요.'); return; }
    state.fitness.run3kmSec = sec;
    saveState();
    closeEditModal();
    renderThemes();
  }

  function openAddFitnessLogModal() {
    const f = state.fitness;
    const big3 = f.squat + f.bench + f.deadlift;
    openEditModal('체력 측정 기록 생성', `
      <div class="form-field">
        <label class="form-label">측정 날짜</label>
        <input id="fl-date" type="date" class="input" value="${getTodayStr()}" />
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div class="form-field">
          <label class="form-label">팔굽혀펴기</label>
          <div class="input-with-unit">
            <input id="fl-push" type="number" class="input" value="${f.pushups}" />
            <span class="input-unit-suffix">회</span>
          </div>
        </div>
        <div class="form-field">
          <label class="form-label">윗몸일으키기</label>
          <div class="input-with-unit">
            <input id="fl-sit" type="number" class="input" value="${f.situps}" />
            <span class="input-unit-suffix">회</span>
          </div>
        </div>
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div class="form-field">
          <label class="form-label">3km 뜀걸음 (분:초)</label>
          <input id="fl-run" class="input" value="${formatSecToMMSS(f.run3kmSec)}" />
        </div>
        <div class="form-field">
          <label class="form-label">3대 중량 합계</label>
          <div class="input-with-unit">
            <input id="fl-big3" type="number" class="input" value="${big3}" />
            <span class="input-unit-suffix">kg</span>
          </div>
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button class="btn btn-primary btn-full" onclick="ML.submitFitnessLog()">기록 저장</button>
      </div>
    `);
  }

  function submitFitnessLog() {
    const date = document.getElementById('fl-date').value || getTodayStr();
    const pushups = Math.max(0, parseInt(document.getElementById('fl-push').value, 10) || 0);
    const situps = Math.max(0, parseInt(document.getElementById('fl-sit').value, 10) || 0);
    const run3kmSec = parseMMSSorSec(document.getElementById('fl-run').value) || state.fitness.run3kmSec;
    const big3 = Math.max(0, Number(document.getElementById('fl-big3').value) || 0);

    state.fitness.history.push({ id: uid('fh'), date, pushups, situps, run3kmSec, big3 });
    state.fitness.pushups = pushups;
    state.fitness.situps = situps;
    state.fitness.run3kmSec = run3kmSec;
    saveState();
    closeEditModal();
    renderThemes();
    showToast('💪 측정 기록이 추이 그래프에 추가되었습니다.');
  }

  function deleteFitnessLog(id) {
    state.fitness.history = state.fitness.history.filter(h => !sameId(h.id, id));
    saveState();
    renderThemes();
    showToast('측정 기록을 삭제했습니다.');
  }

  // ---- Reading Actions (Auto-Archive on Complete + Bulletproof Delete) ----
  function archiveCompletedBook(book) {
    if (!book) return;
    state.reading.books = state.reading.books.filter(b => !sameId(b.id, book.id));
    if (!Array.isArray(state.reading.logs)) state.reading.logs = [];
    state.reading.logs.unshift({
      id: uid('rl'),
      bookTitle: book.title || '제목 없음',
      author: book.author || '',
      totalPages: Number(book.totalPages || 0),
      rating: Number(book.rating || 0),
      text: '',
      date: getTodayStr(),
      isCompletedBook: true
    });
    if (global.MilliSky) global.MilliSky.triggerStarBurst();
    saveState();
    renderThemes();
    showToast(`🎉 『${book.title}』 완독! 독서 기록으로 자동 이동했습니다.`);
  }

  function editTargetBooks() {
    openNumModal({
      title: '전역 전 독서 목표 권수',
      value: state.reading.targetBooks,
      unit: '권',
      min: 1,
      max: 500,
      integer: true,
      onConfirm: (v) => { state.reading.targetBooks = v; saveState(); renderThemes(); }
    });
  }

  function openBookModal(editId = null) {
    const existing = editId ? state.reading.books.find(b => sameId(b.id, editId)) : null;
    openEditModal(existing ? '도서 정보 수정' : '새 책 추가', `
      <div class="form-field">
        <label class="form-label">책 제목 (필수)</label>
        <input id="bk-title" class="input" value="${escHtml(existing?.title || '')}" placeholder="예: 데미안, 사피엔스" />
      </div>
      <div class="form-field">
        <label class="form-label">저자 (선택 입력)</label>
        <input id="bk-author" class="input" value="${escHtml(existing?.author || '')}" placeholder="예: 헤르만 헤세 (비워두어도 됩니다)" />
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div class="form-field">
          <label class="form-label">현재 읽은 쪽수</label>
          <div class="input-with-unit">
            <input id="bk-cur" type="number" class="input" value="${existing ? existing.currentPage : 0}" min="0" />
            <span class="input-unit-suffix">p</span>
          </div>
        </div>
        <div class="form-field">
          <label class="form-label">전체 쪽수</label>
          <div class="input-with-unit">
            <input id="bk-tot" type="number" class="input" value="${existing ? existing.totalPages : 300}" min="1" />
            <span class="input-unit-suffix">p</span>
          </div>
        </div>
      </div>
      <div class="form-field">
        <label class="form-label">별점 평가 (0 ~ 5점, 0.5 단위)</label>
        <select id="bk-rating" class="select">
          ${[0, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map(v =>
            `<option value="${v}" ${(existing?.rating ?? 0) === v ? 'selected' : ''}>${v === 0 ? '미평가' : `★ ${v.toFixed(1)}점`}</option>`
          ).join('')}
        </select>
      </div>
      <div class="modal-actions">
        <button class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button class="btn btn-primary btn-full" onclick="ML.submitBook('${escHtml(editId || '')}')">${existing ? '수정 완료' : '책 추가'}</button>
      </div>
    `);
  }

  function submitBook(editId) {
    const title = document.getElementById('bk-title').value.trim();
    const author = document.getElementById('bk-author').value.trim();
    const currentPage = Math.max(0, parseInt(document.getElementById('bk-cur').value, 10) || 0);
    const totalPages = Math.max(1, parseInt(document.getElementById('bk-tot').value, 10) || 200);
    const rating = Number(document.getElementById('bk-rating').value) || 0;
    if (!title) { showToast('책 제목을 입력해 주세요.'); return; }
    if (!assertSafeText(title + ' ' + author, '도서 정보')) return;

    let targetBook = null;
    if (editId) {
      targetBook = state.reading.books.find(x => sameId(x.id, editId));
      if (targetBook) {
        targetBook.title = title;
        targetBook.author = author;
        targetBook.totalPages = totalPages;
        targetBook.currentPage = Math.min(totalPages, currentPage);
        targetBook.rating = rating;
      }
    } else {
      targetBook = {
        id: uid('bk'),
        title,
        author,
        totalPages,
        currentPage: Math.min(totalPages, currentPage),
        rating,
        completed: false
      };
      state.reading.books.push(targetBook);
    }

    closeEditModal();
    if (targetBook && targetBook.currentPage >= targetBook.totalPages) {
      archiveCompletedBook(targetBook);
      return;
    }

    saveState();
    renderThemes();
    showToast(editId ? '도서 정보를 수정했습니다.' : '📚 새 책이 등록되었습니다.');
  }

  function deleteBook(id) {
    state.reading.books = state.reading.books.filter(b => !sameId(b.id, id));
    saveState();
    renderThemes();
    showToast('도서를 삭제했습니다.');
  }

  function stepBookPage(id, delta) {
    const b = state.reading.books.find(x => sameId(x.id, id));
    if (!b) return;
    b.currentPage = Math.max(0, Math.min(b.totalPages, b.currentPage + delta));
    if (b.currentPage >= b.totalPages) {
      archiveCompletedBook(b);
      return;
    }
    saveState();
    renderThemes();
  }

  function editBookPage(id, field) {
    const b = state.reading.books.find(x => sameId(x.id, id));
    if (!b) return;
    openNumModal({
      title: field === 'currentPage' ? `『${b.title}』 읽은 쪽수` : `『${b.title}』 전체 쪽수`,
      value: b[field],
      unit: 'p',
      min: field === 'totalPages' ? 1 : 0,
      max: 9999,
      integer: true,
      onConfirm: (v) => {
        b[field] = v;
        if (b.currentPage >= b.totalPages) {
          b.currentPage = b.totalPages;
          archiveCompletedBook(b);
          return;
        }
        saveState();
        renderThemes();
      }
    });
  }

  function completeBook(id) {
    const b = state.reading.books.find(x => sameId(x.id, id));
    if (!b) return;
    b.currentPage = b.totalPages;
    archiveCompletedBook(b);
  }

  function setBookRating(id, starVal) {
    const b = state.reading.books.find(x => sameId(x.id, id));
    if (!b) return;
    b.rating = (b.rating === starVal) ? Math.max(0.5, starVal - 0.5) : starVal;
    saveState();
    renderThemes();
  }

  function setReadingLogRating(id, starVal) {
    const l = (state.reading.logs || []).find(x => sameId(x.id, id));
    if (!l) return;
    l.rating = (l.rating === starVal) ? Math.max(0.5, starVal - 0.5) : starVal;
    saveState();
    renderThemes();
  }

  function openReadingLogModal(editId = null) {
    const existing = editId ? (state.reading.logs || []).find(l => sameId(l.id, editId)) : null;
    const bookNames = state.reading.books.map(b => b.title);
    const defaultBook = existing?.bookTitle || bookNames[0] || '';
    openEditModal(existing ? '독서 기록 수정' : '독서 기록 · 서평 작성', `
      <div class="form-field">
        <label class="form-label">도서명</label>
        <input id="rl-book" class="input" list="reading-book-datalist" value="${escHtml(defaultBook)}" placeholder="도서 선택 또는 직접 입력" />
        <datalist id="reading-book-datalist">
          ${bookNames.map(n => `<option value="${escHtml(n)}"></option>`).join('')}
        </datalist>
      </div>
      <div class="form-field">
        <label class="form-label">별점</label>
        <select id="rl-rating" class="select">
          ${[0, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5].map(v =>
            `<option value="${v}" ${(existing?.rating ?? 4.5) === v ? 'selected' : ''}>${v === 0 ? '별점 없음' : `★ ${v.toFixed(1)}점`}</option>`
          ).join('')}
        </select>
      </div>
      <div class="form-field">
        <label class="form-label">인상 깊은 문장 / 한 줄 서평</label>
        <textarea id="rl-text" class="textarea" rows="3" placeholder="기억에 남는 구절이나 느낀 점을 적어보세요.">${escHtml(existing?.text || '')}</textarea>
      </div>
      <div class="modal-actions">
        <button class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button class="btn btn-primary btn-full" onclick="ML.submitReadingLog('${escHtml(editId || '')}')">저장</button>
      </div>
    `);
  }

  function submitReadingLog(editId) {
    const bookTitle = document.getElementById('rl-book').value.trim();
    const rating = Number(document.getElementById('rl-rating').value) || 0;
    const text = document.getElementById('rl-text').value.trim();
    if (!editId && !text) { showToast('독서 기록 내용을 입력해 주세요.'); return; }
    if (!assertSafeText(bookTitle + ' ' + text, '독서 기록')) return;

    if (!Array.isArray(state.reading.logs)) state.reading.logs = [];
    if (editId) {
      const l = state.reading.logs.find(x => sameId(x.id, editId));
      if (l) { l.bookTitle = bookTitle || l.bookTitle; l.rating = rating; l.text = text; }
    } else {
      state.reading.logs.unshift({
        id: uid('rl'),
        bookTitle,
        author: '',
        totalPages: 0,
        rating,
        text,
        date: getTodayStr(),
        isCompletedBook: false
      });
    }
    saveState();
    closeEditModal();
    renderThemes();
    showToast(editId ? '독서 기록을 수정했습니다.' : '📝 독서 기록이 저장되었습니다.');
  }

  function deleteReadingLog(id) {
    state.reading.logs = (state.reading.logs || []).filter(l => !sameId(l.id, id));
    saveState();
    renderThemes();
    showToast('독서 기록을 삭제했습니다.');
  }

  // ---- Learning (학습) Actions ----
  function openLearningModal(editId = null) {
    const ex = editId ? state.learning.items.find(i => sameId(i.id, editId)) : null;
    const stdUnits = ['강', 'day', '챕터', 'page'];
    const isCustom = ex && !stdUnits.includes(ex.unit);
    openEditModal(ex ? '학습 항목 수정' : '새 강의 / 교재 추가', `
      <div class="form-field">
        <label class="form-label">구분</label>
        <select id="lr-type" class="select">
          <option value="강의" ${(!ex || ex.type === '강의') ? 'selected' : ''}>🎥 강의 (인강)</option>
          <option value="교재" ${ex?.type === '교재' ? 'selected' : ''}>📘 교재 / 책</option>
        </select>
      </div>
      <div class="form-field">
        <label class="form-label">강의명 또는 교재명</label>
        <input id="lr-title" class="input" value="${escHtml(ex?.title || '')}" placeholder="예: 토익 해커스 RC, 정보처리기사 실기" />
      </div>
      <div class="form-field">
        <label class="form-label">진도율 단위</label>
        <select id="lr-unit-sel" class="select" onchange="document.getElementById('lr-unit-custom-wrap').style.display = this.value==='__custom__' ? 'block' : 'none'">
          ${stdUnits.map(u => `<option value="${u}" ${(!isCustom && (ex?.unit || '강') === u) ? 'selected' : ''}>${u}</option>`).join('')}
          <option value="__custom__" ${isCustom ? 'selected' : ''}>직접 입력...</option>
        </select>
      </div>
      <div id="lr-unit-custom-wrap" class="form-field" style="display:${isCustom ? 'block' : 'none'};">
        <label class="form-label">사용자 지정 단위</label>
        <input id="lr-unit-custom" class="input" value="${isCustom ? escHtml(ex.unit) : ''}" placeholder="예: 회독, 문제, 단원, 세트" />
      </div>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
        <div class="form-field">
          <label class="form-label">현재 진도</label>
          <input id="lr-cur" type="number" class="input" value="${ex ? ex.current : 0}" min="0" />
        </div>
        <div class="form-field">
          <label class="form-label">전체 분량</label>
          <input id="lr-tot" type="number" class="input" value="${ex ? ex.total : 30}" min="1" />
        </div>
      </div>
      <div class="form-field">
        <label class="form-label">목표일 / 시험일 (선택)</label>
        <input id="lr-date" type="date" class="input" value="${escHtml(ex?.targetDate || '')}" />
      </div>
      <div class="modal-actions">
        <button class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button class="btn btn-primary btn-full" onclick="ML.submitLearningItem('${escHtml(editId || '')}')">${ex ? '수정' : '등록'}</button>
      </div>
    `);
  }

  function submitLearningItem(editId) {
    const type = document.getElementById('lr-type').value;
    const title = document.getElementById('lr-title').value.trim();
    const selUnit = document.getElementById('lr-unit-sel').value;
    const customUnit = document.getElementById('lr-unit-custom').value.trim();
    const unit = selUnit === '__custom__' ? (customUnit || '회') : selUnit;
    const current = Math.max(0, Number(document.getElementById('lr-cur').value) || 0);
    const total = Math.max(1, Number(document.getElementById('lr-tot').value) || 10);
    const targetDate = document.getElementById('lr-date').value || '';

    if (!title) { showToast('강의명 또는 교재명을 입력해 주세요.'); return; }
    if (!assertSafeText(title + ' ' + unit, '학습 항목')) return;

    if (editId) {
      const it = state.learning.items.find(x => sameId(x.id, editId));
      if (it) Object.assign(it, { type, title, unit, current: Math.min(total, current), total, targetDate });
    } else {
      state.learning.items.push({ id: uid('lr'), type, title, unit, current: Math.min(total, current), total, targetDate });
    }
    saveState();
    closeEditModal();
    renderThemes();
    showToast(editId ? '학습 항목을 수정했습니다.' : '🎓 새 학습 항목이 등록되었습니다.');
  }

  function deleteLearningItem(id) {
    state.learning.items = state.learning.items.filter(x => !sameId(x.id, id));
    saveState();
    renderThemes();
  }

  function stepLearning(id, delta) {
    const it = state.learning.items.find(x => sameId(x.id, id));
    if (!it) return;
    it.current = Math.max(0, Math.min(it.total, it.current + delta));
    saveState();
    renderThemes();
  }

  function editLearningNum(id, field) {
    const it = state.learning.items.find(x => sameId(x.id, id));
    if (!it) return;
    openNumModal({
      title: `${it.title} (${field === 'current' ? '현재 진도' : '전체 분량'})`,
      value: it[field],
      unit: it.unit,
      min: field === 'total' ? 1 : 0,
      max: 99999,
      onConfirm: (v) => {
        it[field] = v;
        if (it.current > it.total) it.current = it.total;
        saveState();
        renderThemes();
      }
    });
  }

  // ---- Finance (재테크) Actions ----
  function editFinanceMain(field) {
    const isCur = field === 'currentAmount';
    openNumModal({
      title: isCur ? '현재 누적 저축액 직접 맞추기' : '전역 목표 저축액',
      desc: isCur ? '입력한 금액에 맞춰 기초 잔액이 자동 보정됩니다' : '전역 전 목표 저축액을 입력하세요',
      value: state.finance[field],
      unit: '만원',
      min: field === 'targetAmount' ? 1 : 0,
      max: 100000,
      onConfirm: (v) => {
        if (isCur) {
          const recSum = getFinanceRecordsSum();
          state.finance.baseBalance = Math.max(0, Math.round((v - recSum) * 10) / 10);
          syncFinanceTotal();
          if (v < recSum) {
            showToast(`월별 기록 합계(${recSum.toLocaleString()}만원)가 더 커서 기초 잔액을 0원으로 맞췄습니다.`);
          }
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
    showToast(`💰 기초 잔액을 0원으로 맞추고 누적 저축을 ${state.finance.currentAmount.toLocaleString()}만원으로 동기화했습니다.`);
  }

  function setAutoSavingMonth(cfgKey, field, ym) {
    const cfg = state.finance[cfgKey];
    if (!cfg) return;
    if (field === 'startMonth' && !ym) return;
    if (field === 'endMonth' && ym && cfg.startMonth && ym < cfg.startMonth) {
      showToast('종료월이 시작월보다 빠를 수 없습니다.');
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
      showToast('시기가 저장되었습니다. 스위치를 켜면 누적 저축에 자동 합산됩니다.');
    }
    renderThemes();
  }

  function setMilitaryStartMonth(ym) {
    setAutoSavingMonth('militarySaving', 'startMonth', ym);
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
    openEditModal(ex ? '월별 저축 기록 수정' : '월별 저축 기록 추가', `
      <div class="form-field">
        <label class="form-label">연-월 (YYYY-MM)</label>
        <input id="fr-month" type="month" class="input" value="${escHtml(ex?.month || getCurrentYM())}" />
      </div>
      <div class="form-field">
        <label class="form-label">저축 금액</label>
        <div class="input-with-unit">
          <input id="fr-amt" type="number" step="any" class="input" value="${ex ? ex.amount : 20}" />
          <span class="input-unit-suffix">만원</span>
        </div>
      </div>
      <div class="form-field">
        <label class="form-label">메모 (선택)</label>
        <input id="fr-memo" class="input" value="${escHtml(ex?.memo || '')}" placeholder="예: 추가 저축, 월급 잔여금" />
      </div>
      <div class="modal-actions">
        <button class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button class="btn btn-primary btn-full" onclick="ML.submitFinanceRecord('${escHtml(editId || '')}')">저장</button>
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
    showToast(`💰 누적 저축 ${state.finance.currentAmount.toLocaleString()}만원으로 자동 반영되었습니다.`);
  }

  function deleteFinanceRecord(id) {
    const rec = state.finance.monthlyRecords.find(x => sameId(x.id, id));
    if (rec) {
      state.finance.monthlyRecords = state.finance.monthlyRecords.filter(x => !sameId(x.id, id));
      syncFinanceTotal();
      saveState();
      renderThemes();
      showToast(`저축 기록을 삭제했습니다. (현재 누적 ${state.finance.currentAmount.toLocaleString()}만원)`);
    }
  }

  // ---- Discharge (전역 준비) Actions ----
  function openGoalModal(editId = null) {
    const ex = editId ? state.discharge.goals.find(g => sameId(g.id, editId)) : null;
    openEditModal(ex ? '전역 목표 이름 수정' : '새 전역 준비 목표 추가', `
      <div class="form-field">
        <label class="form-label">목표명</label>
        <input id="dg-title" class="input" value="${escHtml(ex?.title || '')}" placeholder="예: 복학 준비, 전역 여행, 창업 아이디어" />
      </div>
      <div class="modal-actions">
        <button class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button class="btn btn-primary btn-full" onclick="ML.submitGoal('${escHtml(editId || '')}')">저장</button>
      </div>
    `);
  }

  function submitGoal(editId) {
    const title = document.getElementById('dg-title').value.trim();
    if (!title) { showToast('목표명을 입력해 주세요.'); return; }
    if (!assertSafeText(title, '전역 목표')) return;

    if (editId) {
      const g = state.discharge.goals.find(x => sameId(x.id, editId));
      if (g) g.title = title;
    } else {
      state.discharge.goals.push({ id: uid('dg'), title, milestones: [] });
    }
    saveState();
    closeEditModal();
    renderThemes();
  }

  function deleteGoal(id) {
    if (!confirm('이 목표와 하위 마일스톤을 삭제할까요?')) return;
    state.discharge.goals = state.discharge.goals.filter(g => !sameId(g.id, id));
    saveState();
    renderThemes();
  }

  function addMilestone(goalId) {
    const inp = document.getElementById(`ms-input-${goalId}`);
    if (!inp) return;
    const text = inp.value.trim();
    if (!text) return;
    if (!assertSafeText(text, '마일스톤')) return;
    const g = state.discharge.goals.find(x => sameId(x.id, goalId));
    if (!g) return;
    g.milestones.push({ id: uid('ms'), text, done: false });
    saveState();
    renderThemes();
  }

  function toggleMilestone(goalId, msId) {
    const g = state.discharge.goals.find(x => sameId(x.id, goalId));
    const m = g?.milestones.find(x => sameId(x.id, msId));
    if (!m) return;
    m.done = !m.done;
    saveState();
    renderThemes();
  }

  function onMilestoneTextTap(goalId, msId) {
    if (suppressNextMilestoneTap) return;
    openEditMilestoneModal(goalId, msId);
  }

  function openEditMilestoneModal(goalId, msId) {
    const g = state.discharge.goals.find(x => sameId(x.id, goalId));
    const m = g?.milestones.find(x => sameId(x.id, msId));
    if (!m) return;
    openEditModal('마일스톤 내용 수정', `
      <div class="form-field">
        <label class="form-label">마일스톤</label>
        <input id="ms-edit-text" class="input" value="${escHtml(m.text)}" />
      </div>
      <div class="modal-actions">
        <button class="btn btn-full" onclick="ML.closeEditModal()">취소</button>
        <button class="btn btn-primary btn-full" onclick="ML.submitEditMilestone('${escHtml(goalId)}', '${escHtml(msId)}')">수정</button>
      </div>
    `);
  }

  function submitEditMilestone(goalId, msId) {
    const text = document.getElementById('ms-edit-text').value.trim();
    if (!text) return;
    if (!assertSafeText(text, '마일스톤')) return;
    const g = state.discharge.goals.find(x => sameId(x.id, goalId));
    const m = g?.milestones.find(x => sameId(x.id, msId));
    if (m) m.text = text;
    saveState();
    closeEditModal();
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
  // TAB 3: CALENDAR & MULTI-DAY SCHEDULES & WEEKLY REPORT
  // =========================================================================
  function getSchedulesCoveringDate(ds) {
    return (state.schedules || []).filter(s => {
      const start = s.date;
      const end = (s.endDate && s.endDate > start) ? s.endDate : start;
      return start <= ds && ds <= end;
    });
  }

  function renderCalendar() {
    document.getElementById('cal-month-label').textContent = `${calYear}년 ${calMonth + 1}월`;
    const grid = document.getElementById('cal-grid');
    const dows = ['일', '월', '화', '수', '목', '금', '토'];
    let html = dows.map(d => `<div class="cal-dow">${d}</div>`).join('');

    const firstDow = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const todayStr = getTodayStr();

    for (let i = 0; i < firstDow; i++) html += `<div class="cal-cell empty"></div>`;

    for (let day = 1; day <= daysInMonth; day++) {
      const ds = `${calYear}-${pad2(calMonth + 1)}-${pad2(day)}`;
      const log = state.dailyLogs[ds];
      const hasStar = log && ((log.blocks || []).some(b => b.done) || (log.reflection && log.reflection.trim()));
      const dayScheds = getSchedulesCoveringDate(ds);
      const cls = ['cal-cell'];
      if (ds === todayStr) cls.push('today');
      if (ds === selectedCalDate) cls.push('selected');

      let schedBarHtml = '';
      if (dayScheds.length > 0) {
        const s = dayScheds[0];
        const end = (s.endDate && s.endDate > s.date) ? s.endDate : s.date;
        let spanCls = '';
        if (end > s.date) {
          if (ds === s.date) spanCls = 'span-start';
          else if (ds === end) spanCls = 'span-end';
          else spanCls = 'span-mid';
        }
        schedBarHtml = `<span class="cal-sched-bar type-${escHtml(s.type)} ${spanCls}" title="${escHtml(s.title)}"></span>`;
      }

      html += `
        <div class="${cls.join(' ')}" onclick="ML.selectCalDate('${ds}')">
          <span>${day}</span>
          ${hasStar ? '<span class="cal-star-dot"></span>' : ''}
          ${schedBarHtml}
        </div>
      `;
    }
    grid.innerHTML = html;

    // Selected Date Detail (Personal Schedules + Timeblocks + Reflection)
    const detailEl = document.getElementById('cal-day-detail');
    const log = state.dailyLogs[selectedCalDate] || { blocks: [], reflection: '' };
    const doneBlocks = (log.blocks || []).filter(b => b.done);
    const totalMin = doneBlocks.reduce((s, b) => s + Number(b.minutes || 0), 0);
    const selScheds = getSchedulesCoveringDate(selectedCalDate);

    const selSchedHtml = selScheds.length ? `
      <div style="margin-bottom:8px;">
        ${selScheds.map(s => {
          const isMulti = s.endDate && s.endDate > s.date;
          const rangeText = isMulti ? `${s.date.slice(5)} ~ ${s.endDate.slice(5)} (${daysInclusive(s.date, s.endDate)}일간)` : s.date.slice(5);
          return `<div class="text-xs" style="padding:5px 8px; border-radius:8px; background:rgba(52,211,153,0.12); border:1px solid rgba(52,211,153,0.3); color:#a7f3d0; margin-bottom:4px;">📌 <strong>${escHtml(s.title)}</strong> · ${escHtml(s.type)} (${rangeText})</div>`;
        }).join('')}
      </div>
    ` : '';

    detailEl.innerHTML = `
      <div class="card-head">
        <h3 class="card-title">✨ ${selectedCalDate} 기록</h3>
        <span class="text-xs" style="color:var(--gold);">완료 ${doneBlocks.length}개 · ${totalMin}분</span>
      </div>
      ${selSchedHtml}
      ${(log.blocks || []).length ? log.blocks.map(b => {
        const m = THEME_META[b.theme] || THEME_META.fitness;
        return `<div class="text-xs" style="margin-bottom:4px; color:${b.done ? '#e2e8f0' : '#64748b'};">${b.done ? '✓' : '○'} ${m.icon} ${escHtml(b.title)} (${b.minutes}분)</div>`;
      }).join('') : '<div class="text-xs">기록된 타임블록이 없습니다.</div>'}
      <div class="mt-8" style="padding:9px 10px; border-radius:10px; background:rgba(6,12,26,0.72); border:1px solid var(--border); font-size:13px;">
        ${log.reflection ? `“${escHtml(log.reflection)}”` : '<span class="text-xs">남겨둔 한 줄 기록지가 없습니다.</span>'}
      </div>
    `;

    // Schedules list (single & multi-day)
    const schedWrap = document.getElementById('sched-list');
    const sorted = [...(state.schedules || [])].sort((a, b) => a.date.localeCompare(b.date));
    schedWrap.innerHTML = sorted.length ? sorted.map(s => {
      const sid = escHtml(s.id);
      const isMulti = s.endDate && s.endDate > s.date;
      const dateText = isMulti
        ? `${escHtml(s.date)} ~ ${escHtml(s.endDate)} (${daysInclusive(s.date, s.endDate)}일간)`
        : escHtml(s.date);
      const badge = formatScheduleStatusBadge(s);
      return `
        <div class="stat-row">
          <div style="min-width:0;">
            <strong>${escHtml(s.title)}</strong>
            <div class="text-xs">${escHtml(s.type)} · ${dateText}</div>
          </div>
          <div class="row-gap" style="flex-shrink:0;">
            <span class="grade-badge ${badge.cls}">${badge.text}</span>
            <button class="btn btn-xs btn-danger" onclick="ML.deleteSchedule('${sid}')">✕</button>
          </div>
        </div>
      `;
    }).join('') : '<div class="empty-msg">정기휴가(연일), 외박, 자격증 시험일 등 개인 일정을 등록해 보세요.</div>';
  }

  function moveCalMonth(delta) {
    calMonth += delta;
    if (calMonth < 0) { calMonth = 11; calYear--; }
    else if (calMonth > 11) { calMonth = 0; calYear++; }
    renderCalendar();
  }

  function selectCalDate(ds) {
    selectedCalDate = ds;
    renderCalendar();
  }

  function onSchedStartChange(startVal) {
    const endEl = document.getElementById('sched-end-date');
    if (!endEl) return;
    endEl.min = startVal || '';
    if (endEl.value && startVal && endEl.value < startVal) {
      endEl.value = '';
    }
  }

  function addSchedule() {
    const title = document.getElementById('sched-title').value.trim();
    const type = document.getElementById('sched-type').value;
    const date = document.getElementById('sched-date').value;
    const endDateRaw = (document.getElementById('sched-end-date')?.value || '').trim();

    if (!title || !date) { showToast('일정 제목과 시작일을 입력해 주세요.'); return; }
    if (endDateRaw && endDateRaw < date) {
      showToast('종료일이 시작일보다 빠를 수 없습니다.');
      return;
    }
    if (!assertSafeText(title, '개인 일정')) return;

    const endDate = (endDateRaw && endDateRaw > date) ? endDateRaw : '';
    state.schedules.push({ id: uid('sc'), title, type, date, endDate });
    document.getElementById('sched-title').value = '';
    if (document.getElementById('sched-end-date')) {
      document.getElementById('sched-end-date').value = '';
    }
    saveState();
    renderCalendar();
    showToast(endDate ? `📌 연일 일정(${daysInclusive(date, endDate)}일간)이 추가되었습니다.` : '📌 개인 일정이 추가되었습니다.');
  }

  function deleteSchedule(id) {
    state.schedules = state.schedules.filter(s => !sameId(s.id, id));
    saveState();
    renderCalendar();
  }

  async function generateWeeklyReport() {
    const btn = document.getElementById('btn-gen-weekly');
    const box = document.getElementById('weekly-report-box');
    btn.disabled = true;
    btn.textContent = '분석 중...';

    let weekMinutes = 0, activeDays = 0, completedBlocks = 0;
    const today = new Date(getTodayStr() + 'T00:00:00');
    for (let i = 0; i < 7; i++) {
      const d = new Date(today.getTime() - i * 86400000);
      const ds = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
      const log = state.dailyLogs[ds];
      if (log) {
        const done = (log.blocks || []).filter(b => b.done);
        if (done.length || (log.reflection && log.reflection.trim())) activeDays++;
        completedBlocks += done.length;
        weekMinutes += done.reduce((s, b) => s + Number(b.minutes || 0), 0);
      }
    }

    try {
      const res = await global.MilliAI.generateWeeklyReport({
        stats: { weekMinutes, activeDays, completedBlocks },
        themeProgress: getThemeProgress(),
        recentReflections: getRecentReflections(7)
      });
      const header = res.source === 'gemini' ? '🤖 [Gemini AI 주간 성장 리포트]\n' : '✨ [로컬 주간 성장 리포트]\n';
      box.textContent = header + res.text;
    } finally {
      btn.disabled = false;
      btn.textContent = '리포트 생성';
    }
  }

  // =========================================================================
  // TAB 4: SETTINGS & GEMINI API & BACKUP
  // =========================================================================
  function renderSettings() {
    document.getElementById('set-enlist').value = state.profile.enlistDate;
    document.getElementById('set-discharge').value = state.profile.dischargeDate;

    const { rate } = getServiceStats();
    const pv = state.settings.skyPreviewRate;
    document.getElementById('set-preview-slider').value = pv !== null ? pv : Math.round(rate * 100);
    document.getElementById('set-preview-val').textContent = pv !== null ? `미리보기 ${pv}%` : `실제 ${Math.round(rate * 100)}%`;

    document.getElementById('set-weekday-hours').textContent = `${state.settings.weekdayHours.toFixed(1)}시간`;
    document.getElementById('set-weekend-hours').textContent = `${state.settings.weekendHours.toFixed(1)}시간`;
    document.getElementById('set-intro-toggle').checked = state.settings.introEnabled;

    const key = global.MilliAI ? global.MilliAI.getApiKey() : '';
    document.getElementById('set-api-key').value = key;
    const info = global.MilliAI ? global.MilliAI.getModeInfo() : { statusText: '미연동 (로컬 모드)' };
    document.getElementById('set-ai-status').textContent = info.statusText;
  }

  function updateServiceDates() {
    state.profile.enlistDate = document.getElementById('set-enlist').value;
    state.profile.dischargeDate = document.getElementById('set-discharge').value;
    state.settings.skyPreviewRate = null;
    saveState();
    syncSkyAndHeader();
    renderSettings();
    showToast('복무 기간이 반영되었습니다.');
  }

  function onSkyPreviewSlide(val) {
    state.settings.skyPreviewRate = Number(val);
    document.getElementById('set-preview-val').textContent = `미리보기 ${val}%`;
    syncSkyAndHeader();
  }

  function resetSkyPreview() {
    state.settings.skyPreviewRate = null;
    syncSkyAndHeader();
    renderSettings();
    showToast('실제 복무율 하늘로 복원했습니다.');
  }

  function editDefaultHours(kind) {
    const isWd = kind === 'weekday';
    openNumModal({
      title: isWd ? '주중 기본 개인정비 시간' : '주말 기본 개인정비 시간',
      value: isWd ? state.settings.weekdayHours : state.settings.weekendHours,
      unit: '시간',
      min: 0.5,
      max: 12,
      onConfirm: (v) => {
        const rounded = Math.round(v * 10) / 10;
        if (isWd) state.settings.weekdayHours = rounded;
        else state.settings.weekendHours = rounded;
        if ((isWd && !isWeekendDate()) || (!isWd && isWeekendDate())) {
          state.planner.availableHours = rounded;
        }
        saveState();
        renderSettings();
        showToast('기본 개인정비 시간이 저장되었습니다.');
      }
    });
  }

  function toggleIntroSetting(checked) {
    state.settings.introEnabled = checked;
    saveState();
    showToast(checked ? '야간행군 인트로가 켜졌습니다.' : '입장 인트로가 꺼졌습니다.');
  }

  function previewIntro() {
    showIntro(true);
  }

  function toggleApiKeyVis() {
    const inp = document.getElementById('set-api-key');
    inp.type = inp.type === 'password' ? 'text' : 'password';
  }

  function saveApiKey() {
    const val = document.getElementById('set-api-key').value.trim();
    global.MilliAI.setApiKey(val);
    syncSkyAndHeader();
    renderSettings();
    if (val) {
      showToast('🔐 개인 API 키가 내 기기 브라우저에 저장되었습니다.');
    } else {
      const info = global.MilliAI.getModeInfo();
      showToast(info.mode === 'shared'
        ? '개인 키를 삭제했습니다. 공용 Gemini AI 모드로 작동합니다.'
        : 'API 키를 삭제하고 로컬 모드로 전환했습니다.');
    }
  }

  async function testApiKey() {
    const val = document.getElementById('set-api-key').value.trim();
    if (val) global.MilliAI.setApiKey(val);
    const out = document.getElementById('api-test-result');
    out.style.display = 'block';
    out.style.color = '#93c5fd';
    out.textContent = val ? '개인 API 키 연결 테스트 중...' : '공용 서버 AI 연결 테스트 중...';
    try {
      const res = await global.MilliAI.testConnection();
      const viaLabel = res.via === 'server' ? '공용 서버' : '개인 키';
      out.style.color = '#6ee7b7';
      out.textContent = `✓ ${viaLabel} 연결 성공 (${res.model}): “${res.text.trim()}”`;
      syncSkyAndHeader();
      renderSettings();
    } catch (err) {
      out.style.color = '#fda4af';
      out.textContent = `✕ 연결 실패: ${err.message}`;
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
    showToast('📤 백업 JSON 파일을 저장했습니다.');
  }

  function importData(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        state = loadAndMigrateState();
        processAutoSavings(true);
        saveState();
        renderHome();
        renderSettings();
        showToast('📥 백업 데이터를 성공적으로 복원했습니다.');
      } catch (e) {
        showToast('올바른 백업 JSON 파일이 아닙니다.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  function resetAllData() {
    if (!confirm('모든 기록을 초기화할까요? (백업을 먼저 권장합니다)')) return;
    localStorage.removeItem(STORAGE_KEY);
    state = getDefaultState();
    processAutoSavings(true);
    saveState();
    switchTab('home');
    showToast('전체 데이터를 초기화했습니다.');
  }

  // =========================================================================
  // BOOTSTRAP
  // =========================================================================
  function initApp() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    // Save normalized v2.1 migrated IDs immediately so numeric IDs never persist
    saveState();
    processAutoSavings(false);

    const skyCanvas = document.getElementById('main-sky-canvas');
    if (global.MilliSky && skyCanvas) {
      global.MilliSky.initMainSky(skyCanvas, (themeKey) => {
        switchTab('themes', themeKey);
      });
    }

    initDragFloatingNav();
    renderHome();
    showIntro(false);

    if (global.MilliAI && global.MilliAI.probeServerStatus) {
      global.MilliAI.probeServerStatus().then(() => {
        syncSkyAndHeader();
        if (currentTab === 'settings') renderSettings();
      });
    }
  }

  // Public handlers
  global.ML = {
    dismissIntro,
    showFloatingNav,
    hideFloatingNav,
    switchTab,
    closeNumModal,
    confirmNumModal,
    closeEditModal,
    // Home
    onAvailSlider,
    editHomeAvailHours,
    setCondition,
    toggleActiveTheme,
    generateRoutine,
    toggleBlock,
    editBlockMinutes,
    deleteBlock,
    openAddBlockModal,
    submitAddBlock,
    checkReflectionInput,
    saveTodayReflection,
    toggleNightVision,
    replaySky,
    // Fitness
    setFitnessMode,
    setFitnessGraphMetric,
    stepFitness,
    setBig3Target,
    editFitnessNum,
    editRunTime,
    submitRunTime,
    openAddFitnessLogModal,
    submitFitnessLog,
    deleteFitnessLog,
    // Reading
    editTargetBooks,
    openBookModal,
    submitBook,
    deleteBook,
    stepBookPage,
    editBookPage,
    completeBook,
    setBookRating,
    setReadingLogRating,
    openReadingLogModal,
    submitReadingLog,
    deleteReadingLog,
    // Learning
    openLearningModal,
    submitLearningItem,
    deleteLearningItem,
    stepLearning,
    editLearningNum,
    // Finance
    editFinanceMain,
    resetBaseBalance,
    setAutoSavingMonth,
    setMilitaryStartMonth,
    recalculateMilitarySavings,
    recalculateBaseSavings,
    toggleAutoSaving,
    editAutoSaving,
    openFinanceRecordModal,
    submitFinanceRecord,
    deleteFinanceRecord,
    // Discharge
    openGoalModal,
    submitGoal,
    deleteGoal,
    addMilestone,
    toggleMilestone,
    onMilestoneTextTap,
    openEditMilestoneModal,
    submitEditMilestone,
    deleteMilestone,
    // Calendar
    moveCalMonth,
    selectCalDate,
    onSchedStartChange,
    addSchedule,
    deleteSchedule,
    generateWeeklyReport,
    // Settings
    updateServiceDates,
    onSkyPreviewSlide,
    resetSkyPreview,
    editDefaultHours,
    toggleIntroSetting,
    previewIntro,
    toggleApiKeyVis,
    saveApiKey,
    testApiKey,
    exportData,
    importData,
    resetAllData
  };

  global.switchTab = switchTab;

  document.addEventListener('DOMContentLoaded', initApp);
})(window);
