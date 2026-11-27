/* ============================================================================
 * Milli-Log v2.0 — skyCanvas.js
 * 1) Night March Intro Canvas (Soldier with Helmet & Full Pack gazing at Stars)
 * 2) Main Night-to-Dawn Sky Canvas (Milky Way, 5 Minimal Symbol Constellations,
 *    Gold-Foil Hybrid Astronomical Chart >= 60%, Lake Starflower & Timelapse)
 * ============================================================================ */
(function (global) {
  'use strict';

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerpRgb(c1, c2, t) {
    const k = clamp(t, 0, 1);
    return [
      Math.round(lerp(c1[0], c2[0], k)),
      Math.round(lerp(c1[1], c2[1], k)),
      Math.round(lerp(c1[2], c2[2], k))
    ];
  }

  function rgbStr(arr, alpha) {
    if (alpha === undefined) return `rgb(${arr[0]},${arr[1]},${arr[2]})`;
    return `rgba(${arr[0]},${arr[1]},${arr[2]},${alpha})`;
  }

  // =========================================================================
  // 1. NIGHT MARCH INTRO CANVAS (야간행군 병사 뒷모습 + 은하수 + 유성)
  // =========================================================================
  let introRaf = null;
  let introRunning = false;

  function startIntro(canvasEl) {
    if (!canvasEl) return;
    stopIntro();
    introRunning = true;

    const ctx = canvasEl.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
      const rect = canvasEl.getBoundingClientRect();
      canvasEl.width = Math.max(1, Math.floor(rect.width * dpr));
      canvasEl.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();

    // Generate starry sky & Milky Way dots
    const stars = [];
    for (let i = 0; i < 150; i++) {
      stars.push({
        x: Math.random(),
        y: Math.random() * 0.72,
        r: Math.random() * 1.45 + 0.35,
        phase: Math.random() * Math.PI * 2,
        speed: 0.8 + Math.random() * 1.8,
        tint: Math.random() > 0.8 ? '#fde68a' : (Math.random() > 0.5 ? '#dbeafe' : '#ffffff')
      });
    }

    const milkyDots = [];
    for (let i = 0; i < 190; i++) {
      const t = Math.random();
      const spread = (Math.random() - 0.5) * 0.22;
      milkyDots.push({
        x: clamp(0.1 + t * 0.85 + spread * 0.5, 0, 1),
        y: clamp(0.62 - t * 0.54 + spread, 0.02, 0.7),
        r: Math.random() * 1.2 + 0.3,
        a: Math.random() * 0.45 + 0.1
      });
    }

    const startTime = performance.now();

    function drawSoldierRear(ctx, w, h, tSec) {
      // Gentle marching stride cycle (~1.45 steps/sec)
      const stride = tSec * 4.4;
      const bob = Math.abs(Math.sin(stride)) * 3.8;
      const sway = Math.sin(stride) * 1.6;
      const leftLeg = Math.sin(stride);
      const rightLeg = -leftLeg;

      const cx = w * 0.5;
      const groundY = h * 0.90;
      const scale = Math.min(w, h) / 420;

      ctx.save();
      ctx.translate(cx + sway, groundY - bob);
      ctx.scale(scale, scale);

      // Soft ground shadow under boots
      const shGrad = ctx.createRadialGradient(0, 6, 4, 0, 6, 46);
      shGrad.addColorStop(0, 'rgba(0,0,0,0.65)');
      shGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(0, 8, 44, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle silver-gold rim-light glow behind soldier from night sky
      const aura = ctx.createRadialGradient(0, -108, 10, 0, -108, 92);
      aura.addColorStop(0, 'rgba(186, 214, 255, 0.16)');
      aura.addColorStop(0.6, 'rgba(246, 224, 141, 0.06)');
      aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -108, 92, 0, Math.PI * 2);
      ctx.fill();

      const darkFill = '#060a14';
      const packFill = '#0a1020';
      const rimStroke = 'rgba(219, 234, 254, 0.42)';
      const goldRim = 'rgba(246, 224, 141, 0.38)';

      // --- LEGS & COMBAT BOOTS (animated walking stride) ---
      ctx.fillStyle = darkFill;
      // Left leg
      ctx.save();
      ctx.translate(-12, -52);
      ctx.rotate(leftLeg * 0.14);
      ctx.beginPath();
      ctx.roundRect(-8, 0, 15, 42, 6);
      ctx.fill();
      // Left boot
      ctx.beginPath();
      ctx.roundRect(-9, 38, 17, 15, 5);
      ctx.fill();
      ctx.restore();

      // Right leg
      ctx.save();
      ctx.translate(12, -52);
      ctx.rotate(rightLeg * 0.14);
      ctx.beginPath();
      ctx.roundRect(-7, 0, 15, 42, 6);
      ctx.fill();
      // Right boot
      ctx.beginPath();
      ctx.roundRect(-8, 38, 17, 15, 5);
      ctx.fill();
      ctx.restore();

      // --- ARMS & SHOULDERS ---
      ctx.fillStyle = darkFill;
      // Left arm swinging
      ctx.save();
      ctx.translate(-30, -104);
      ctx.rotate(rightLeg * 0.12 - 0.08);
      ctx.beginPath();
      ctx.roundRect(-7, 0, 13, 46, 6);
      ctx.fill();
      ctx.restore();

      // Right arm swinging + rifle barrel peeking subtly over right shoulder
      ctx.save();
      ctx.translate(30, -104);
      ctx.rotate(leftLeg * 0.12 + 0.08);
      ctx.beginPath();
      ctx.roundRect(-6, 0, 13, 46, 6);
      ctx.fill();
      ctx.restore();

      // Upper torso base
      ctx.fillStyle = darkFill;
      ctx.beginPath();
      ctx.moveTo(-29, -110);
      ctx.quadraticCurveTo(0, -119, 29, -110);
      ctx.lineTo(24, -48);
      ctx.lineTo(-24, -48);
      ctx.closePath();
      ctx.fill();

      // --- HEAD & BALLISTIC HELMET (방탄모 - slightly tilted upward gazing at stars) ---
      ctx.save();
      ctx.translate(0, -126);
      ctx.rotate(-0.03 + Math.sin(tSec * 0.9) * 0.02);

      // Neck
      ctx.fillStyle = darkFill;
      ctx.fillRect(-7, 2, 14, 14);

      // Ballistic helmet dome (rear view, tilted up slightly)
      ctx.beginPath();
      ctx.moveTo(-20, -2);
      ctx.quadraticCurveTo(-22, -26, 0, -28);
      ctx.quadraticCurveTo(22, -26, 20, -2);
      ctx.quadraticCurveTo(15, 4, 0, 3);
      ctx.quadraticCurveTo(-15, 4, -20, -2);
      ctx.closePath();
      ctx.fill();

      // Helmet starlight rim highlight on top curve
      ctx.strokeStyle = goldRim;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-17, -14);
      ctx.quadraticCurveTo(0, -29, 17, -14);
      ctx.stroke();

      // Subtle helmet strap / goggle band silhouette
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-19, -6);
      ctx.quadraticCurveTo(0, -3, 19, -6);
      ctx.stroke();
      ctx.restore();

      // --- FULL COMBAT RUCKSACK / PACK (완전군장 뒷모습) ---
      ctx.save();
      ctx.translate(0, -1); // subtle micro pack sway
      // Rolled sleeping mat / poncho on top of rucksack (모포/판초우의 롤)
      ctx.fillStyle = '#0d1528';
      ctx.beginPath();
      ctx.roundRect(-27, -122, 54, 14, 7);
      ctx.fill();
      ctx.strokeStyle = rimStroke;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-23, -122);
      ctx.lineTo(23, -122);
      ctx.stroke();

      // Main rucksack body
      ctx.fillStyle = packFill;
      ctx.beginPath();
      ctx.roundRect(-25, -110, 50, 56, 9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(186, 214, 255, 0.25)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Side pouches (좌우 보조 주머니)
      ctx.fillStyle = '#080e1c';
      ctx.beginPath();
      ctx.roundRect(-32, -96, 8, 30, 4);
      ctx.roundRect(24, -96, 8, 30, 4);
      ctx.fill();

      // Top flap + dual vertical compression straps
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.16)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, -122);
      ctx.lineTo(-12, -56);
      ctx.moveTo(12, -122);
      ctx.lineTo(12, -56);
      ctx.stroke();

      // Subtle reflective cat-eye / night-march safety glow strip on pack (야간행군 야광띠 느낌)
      ctx.fillStyle = 'rgba(246, 224, 141, 0.55)';
      ctx.beginPath();
      ctx.roundRect(-9, -86, 18, 2.5, 1.2);
      ctx.fill();

      ctx.restore();
      ctx.restore();
    }

    function frame(now) {
      if (!introRunning) return;
      const tSec = (now - startTime) / 1000;
      const w = canvasEl.width / dpr;
      const h = canvasEl.height / dpr;

      // Deep night sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, '#020612');
      skyGrad.addColorStop(0.42, '#09152f');
      skyGrad.addColorStop(0.75, '#13254a');
      skyGrad.addColorStop(1, '#081020');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Diagonal Milky Way nebula glow
      ctx.save();
      ctx.translate(w * 0.5, h * 0.34);
      ctx.rotate(-0.48);
      const mwGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, Math.max(w, h) * 0.52);
      mwGrad.addColorStop(0, 'rgba(147, 197, 253, 0.14)');
      mwGrad.addColorStop(0.45, 'rgba(196, 181, 253, 0.06)');
      mwGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = mwGrad;
      ctx.scale(1.6, 0.42);
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(w, h) * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Milky way star dust
      for (const d of milkyDots) {
        ctx.fillStyle = `rgba(224, 242, 254, ${d.a})`;
        ctx.beginPath();
        ctx.arc(d.x * w, d.y * h, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Twinkling stars
      for (const s of stars) {
        const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(tSec * s.speed + s.phase));
        ctx.globalAlpha = a;
        ctx.fillStyle = s.tint;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Periodic shooting star (starts around 0.45s and repeats gently)
      const meteorCycle = (tSec - 0.35) % 2.9;
      if (meteorCycle > 0 && meteorCycle < 0.72) {
        const p = meteorCycle / 0.72;
        const sx = lerp(w * 0.82, w * 0.24, p);
        const sy = lerp(h * 0.11, h * 0.31, p);
        const tailX = sx + 68;
        const tailY = sy - 23;
        const mGrad = ctx.createLinearGradient(sx, sy, tailX, tailY);
        mGrad.addColorStop(0, `rgba(255, 250, 220, ${1 - p})`);
        mGrad.addColorStop(1, 'rgba(255, 250, 220, 0)');
        ctx.strokeStyle = mGrad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
      }

      // Distant mountain range silhouette
      ctx.fillStyle = '#070f21';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.73);
      ctx.lineTo(w * 0.18, h * 0.65);
      ctx.lineTo(w * 0.38, h * 0.72);
      ctx.lineTo(w * 0.62, h * 0.63);
      ctx.lineTo(w * 0.84, h * 0.71);
      ctx.lineTo(w, h * 0.66);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Subtle horizon dawn mist
      const mistGrad = ctx.createLinearGradient(0, h * 0.62, 0, h * 0.82);
      mistGrad.addColorStop(0, 'rgba(147, 197, 253, 0)');
      mistGrad.addColorStop(0.5, 'rgba(147, 197, 253, 0.08)');
      mistGrad.addColorStop(1, 'rgba(8, 14, 28, 0.7)');
      ctx.fillStyle = mistGrad;
      ctx.fillRect(0, h * 0.62, w, h * 0.22);

      // Foreground hill + night march trail converging toward horizon
      ctx.fillStyle = '#050914';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.78);
      ctx.quadraticCurveTo(w * 0.5, h * 0.73, w, h * 0.79);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Subtle starlit path under soldier's feet
      const roadGrad = ctx.createLinearGradient(w * 0.5, h * 0.75, w * 0.5, h);
      roadGrad.addColorStop(0, 'rgba(148, 163, 184, 0.04)');
      roadGrad.addColorStop(1, 'rgba(148, 163, 184, 0.14)');
      ctx.fillStyle = roadGrad;
      ctx.beginPath();
      ctx.moveTo(w * 0.48, h * 0.75);
      ctx.lineTo(w * 0.52, h * 0.75);
      ctx.lineTo(w * 0.68, h);
      ctx.lineTo(w * 0.32, h);
      ctx.closePath();
      ctx.fill();

      // Soldier silhouette marching into the starry night
      drawSoldierRear(ctx, w, h, tSec);

      introRaf = requestAnimationFrame(frame);
    }

    introRaf = requestAnimationFrame(frame);
  }

  function stopIntro() {
    introRunning = false;
    if (introRaf) {
      cancelAnimationFrame(introRaf);
      introRaf = null;
    }
  }

  // =========================================================================
  // 2. MAIN DASHBOARD SKY CANVAS (5대 미니멀 심볼 별자리 + 여명 타임랩스)
  // =========================================================================
  const CONSTELLATIONS = {
    fitness: {
      label: '체력',
      sub: '아령',
      color: '#fbbf24',
      cx: 0.16,
      cy: 0.36,
      scale: 0.095,
      // Minimal Dumbbell silhouette (6 stars)
      pts: [
        [-0.78, -0.32], [-0.78, 0.32], [-0.42, 0.0],
        [0.42, 0.0], [0.78, -0.32], [0.78, 0.32]
      ],
      edges: [[0, 1], [0, 2], [1, 2], [2, 3], [3, 4], [3, 5], [4, 5]]
    },
    learning: {
      label: '학습',
      sub: '학사모',
      color: '#60a5fa',
      cx: 0.34,
      cy: 0.22,
      scale: 0.098,
      // Minimal Graduation Cap silhouette (7 stars)
      pts: [
        [0.0, -0.52], [-0.82, -0.10], [0.0, 0.25], [0.82, -0.10],
        [-0.44, 0.42], [0.44, 0.42], [0.82, 0.46]
      ],
      edges: [[0, 1], [1, 2], [2, 3], [3, 0], [1, 4], [4, 5], [5, 3], [3, 6]]
    },
    reading: {
      label: '독서',
      sub: '펼친 책',
      color: '#c084fc',
      cx: 0.52,
      cy: 0.35,
      scale: 0.10,
      // Minimal Open Book silhouette (6 stars)
      pts: [
        [-0.82, -0.26], [-0.04, -0.05], [0.82, -0.26],
        [-0.74, 0.34], [0.0, 0.46], [0.74, 0.34]
      ],
      edges: [[0, 1], [1, 2], [0, 3], [3, 4], [4, 5], [5, 2], [1, 4]]
    },
    finance: {
      label: '재테크',
      sub: '다이아',
      color: '#34d399',
      cx: 0.70,
      cy: 0.23,
      scale: 0.095,
      // Minimal Diamond silhouette (6 stars)
      pts: [
        [-0.44, -0.46], [0.44, -0.46], [0.80, -0.06],
        [0.0, 0.62], [-0.80, -0.06], [0.0, -0.06]
      ],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [4, 5], [5, 2], [0, 5], [1, 5], [5, 3]]
    },
    discharge: {
      label: '전역준비',
      sub: '종이비행기',
      color: '#fb7185',
      cx: 0.85,
      cy: 0.36,
      scale: 0.098,
      // Minimal Paper Airplane silhouette (6 stars)
      pts: [
        [0.78, -0.42], [-0.78, -0.02], [-0.14, 0.14],
        [0.34, 0.50], [-0.12, 0.46], [0.10, 0.25]
      ],
      edges: [[0, 1], [1, 2], [2, 0], [0, 3], [3, 5], [2, 4], [4, 5], [5, 0]]
    }
  };

  let mainCanvas = null;
  let mainCtx = null;
  let mainRaf = null;
  let mainDpr = 1;
  let mainState = {
    serviceRate: 0.35, // 0..1
    themeProgress: { fitness: 40, reading: 30, learning: 50, finance: 45, discharge: 25 },
    todayCompletion: 0.3, // 0..1 for golden starflower
    nightVision: false
  };
  let onConstellationTap = null;

  // Timelapse animation state
  let timelapseActive = false;
  let timelapseStart = 0;
  const TIMELAPSE_DURATION = 2500;
  let displayRate = 0;

  // Background stars & particles
  const bgStars = [];
  for (let i = 0; i < 110; i++) {
    bgStars.push({
      x: Math.random(),
      y: Math.random() * 0.65,
      r: Math.random() * 1.2 + 0.3,
      p: Math.random() * Math.PI * 2,
      s: 0.7 + Math.random() * 1.6
    });
  }
  const clouds = [
    { x: 0.12, y: 0.22, w: 0.32, speed: 0.004, alpha: 0.08 },
    { x: 0.62, y: 0.42, w: 0.38, speed: 0.0028, alpha: 0.07 },
    { x: 0.38, y: 0.54, w: 0.42, speed: 0.0035, alpha: 0.06 }
  ];
  let burstParticles = [];
  let hitZones = [];

  function getSkyPalette(rate) {
    // 0.0: deep indigo night | 0.48: purple-rose dawn | 0.80+: warm morning sky
    const nightTop = [4, 8, 20], nightMid = [14, 28, 58], nightBot = [22, 41, 82];
    const dawnTop = [24, 25, 62], dawnMid = [78, 52, 98], dawnBot = [194, 112, 102];
    const mornTop = [32, 82, 148], mornMid = [104, 158, 206], mornBot = [246, 202, 138];

    if (rate < 0.5) {
      const t = rate / 0.5;
      return {
        top: lerpRgb(nightTop, dawnTop, t),
        mid: lerpRgb(nightMid, dawnMid, t),
        bot: lerpRgb(nightBot, dawnBot, t)
      };
    } else {
      const t = (rate - 0.5) / 0.5;
      return {
        top: lerpRgb(dawnTop, mornTop, t),
        mid: lerpRgb(dawnMid, mornMid, t),
        bot: lerpRgb(dawnBot, mornBot, t)
      };
    }
  }

  function resizeMainCanvas() {
    if (!mainCanvas) return;
    mainDpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = mainCanvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    mainCanvas.width = Math.floor(rect.width * mainDpr);
    mainCanvas.height = Math.floor(rect.height * mainDpr);
    mainCtx.setTransform(mainDpr, 0, 0, mainDpr, 0, 0);
  }

  function drawStarFlower(ctx, cx, cy, completion, tSec) {
    const c = clamp(completion, 0, 1);
    const petals = 6;
    const baseR = 5 + c * 7.5;
    const pulse = 1 + Math.sin(tSec * 2.4) * 0.08;

    // Water shimmer reflection lines
    ctx.save();
    for (let i = 0; i < 4; i++) {
      const rw = (14 + c * 22) * (1 - i * 0.22);
      ctx.fillStyle = `rgba(246, 224, 141, ${(0.28 + c * 0.35) * (1 - i * 0.22)})`;
      ctx.fillRect(cx - rw / 2, cy + 5 + i * 3.5, rw, 1.4);
    }

    // Golden halo
    const halo = ctx.createRadialGradient(cx, cy, 1, cx, cy, baseR * 2.8);
    halo.addColorStop(0, `rgba(254, 240, 138, ${0.25 + c * 0.55})`);
    halo.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, baseR * 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Starflower petals
    ctx.translate(cx, cy);
    ctx.rotate(Math.sin(tSec * 0.7) * 0.08);
    ctx.scale(pulse, pulse);
    for (let i = 0; i < petals; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / petals);
      ctx.fillStyle = i % 2 === 0
        ? `rgba(253, 224, 71, ${0.42 + c * 0.55})`
        : `rgba(254, 249, 195, ${0.35 + c * 0.55})`;
      ctx.beginPath();
      ctx.ellipse(0, -baseR * 0.58, baseR * 0.24, baseR * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Core jewel
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.arc(0, 0, 2.3 + c * 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function renderMain(now) {
    if (!mainCanvas || !mainCtx) return;
    const tSec = now / 1000;
    const w = mainCanvas.width / mainDpr;
    const h = mainCanvas.height / mainDpr;
    if (w <= 0 || h <= 0) {
      mainRaf = requestAnimationFrame(renderMain);
      return;
    }

    // Determine effective sky rate (nightVision overrides to 0.04)
    const targetRate = mainState.nightVision ? 0.04 : clamp(mainState.serviceRate, 0, 1);
    if (timelapseActive) {
      const elapsed = now - timelapseStart;
      const p = clamp(elapsed / TIMELAPSE_DURATION, 0, 1);
      // Smooth cubic ease-out after 0.35s hold in night sky
      const delayed = clamp((p - 0.14) / 0.86, 0, 1);
      const eased = 1 - Math.pow(1 - delayed, 3);
      displayRate = lerp(0.02, targetRate, eased);
      if (p >= 1) timelapseActive = false;
    } else {
      displayRate = lerp(displayRate, targetRate, 0.08);
    }

    const pal = getSkyPalette(displayRate);
    const horizonY = h * 0.72;

    // 1. Sky gradient
    const skyGrad = mainCtx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, rgbStr(pal.top));
    skyGrad.addColorStop(0.55, rgbStr(pal.mid));
    skyGrad.addColorStop(1, rgbStr(pal.bot));
    mainCtx.fillStyle = skyGrad;
    mainCtx.fillRect(0, 0, w, horizonY + 2);

    // 2. Milky Way (fades gracefully in morning sky)
    const nightVis = clamp(1 - displayRate * 1.15, 0.08, 1);
    if (nightVis > 0.1) {
      mainCtx.save();
      mainCtx.translate(w * 0.5, horizonY * 0.45);
      mainCtx.rotate(-0.36);
      const mw = mainCtx.createRadialGradient(0, 0, 8, 0, 0, w * 0.55);
      mw.addColorStop(0, `rgba(147, 197, 253, ${0.14 * nightVis})`);
      mw.addColorStop(0.5, `rgba(196, 181, 253, ${0.06 * nightVis})`);
      mw.addColorStop(1, 'rgba(0,0,0,0)');
      mainCtx.fillStyle = mw;
      mainCtx.scale(1.6, 0.38);
      mainCtx.beginPath();
      mainCtx.arc(0, 0, w * 0.52, 0, Math.PI * 2);
      mainCtx.fill();
      mainCtx.restore();
    }

    // 3. Background twinkling stars
    for (const s of bgStars) {
      const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(tSec * s.s + s.p));
      mainCtx.fillStyle = `rgba(226, 238, 255, ${tw * nightVis * 0.85})`;
      mainCtx.beginPath();
      mainCtx.arc(s.x * w, s.y * horizonY, s.r, 0, Math.PI * 2);
      mainCtx.fill();
    }

    // 4. Rising Dawn Sun (when displayRate > 0.35)
    if (displayRate > 0.35) {
      const sunT = clamp((displayRate - 0.35) / 0.65, 0, 1);
      const sunX = w * 0.5;
      const sunY = lerp(horizonY + 24, horizonY - h * 0.22, sunT);
      const sunR = 16 + sunT * 10;

      const glow = mainCtx.createRadialGradient(sunX, sunY, 2, sunX, sunY, sunR * 5.2);
      glow.addColorStop(0, `rgba(255, 244, 198, ${0.75 * sunT})`);
      glow.addColorStop(0.35, `rgba(251, 191, 36, ${0.32 * sunT})`);
      glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
      mainCtx.fillStyle = glow;
      mainCtx.beginPath();
      mainCtx.arc(sunX, sunY, sunR * 5.2, 0, Math.PI * 2);
      mainCtx.fill();

      mainCtx.fillStyle = `rgba(255, 251, 235, ${0.88 * sunT})`;
      mainCtx.beginPath();
      mainCtx.arc(sunX, sunY, sunR * 0.62, 0, Math.PI * 2);
      mainCtx.fill();
    }

    // 5. Soft drifting night/dawn clouds
    for (const c of clouds) {
      const cx = ((c.x + tSec * c.speed) % 1.35) - 0.18;
      const cg = mainCtx.createRadialGradient(cx * w, c.y * horizonY, 4, cx * w, c.y * horizonY, c.w * w * 0.5);
      const cCol = displayRate > 0.55 ? '255, 237, 213' : '186, 214, 255';
      cg.addColorStop(0, `rgba(${cCol}, ${c.alpha})`);
      cg.addColorStop(1, `rgba(${cCol}, 0)`);
      mainCtx.fillStyle = cg;
      mainCtx.beginPath();
      mainCtx.ellipse(cx * w, c.y * horizonY, c.w * w * 0.5, 16, 0, 0, Math.PI * 2);
      mainCtx.fill();
    }

    // 6. 5 Minimal Symbol Constellations (Hybrid Gold-Foil Astronomical Chart >= 60%)
    const isGoldFoil = displayRate >= 0.60;
    const minDim = Math.min(w, h);
    hitZones = [];

    for (const [key, cfg] of Object.entries(CONSTELLATIONS)) {
      const pct = clamp(Number(mainState.themeProgress[key] || 0), 0, 100);
      const frac = pct / 100;
      const cx = cfg.cx * w;
      const cy = cfg.cy * h;
      const sc = cfg.scale * minDim;

      hitZones.push({ key, cx, cy, r: sc * 1.18 });

      const screenPts = cfg.pts.map(([px, py]) => [cx + px * sc, cy + py * sc]);
      const litStarCount = Math.round(frac * screenPts.length);
      const litEdgeCount = Math.round(frac * cfg.edges.length);

      // 100% completion aura
      if (pct >= 100) {
        const aura = mainCtx.createRadialGradient(cx, cy, 2, cx, cy, sc * 1.25);
        aura.addColorStop(0, isGoldFoil ? 'rgba(246, 224, 141, 0.34)' : 'rgba(246, 224, 141, 0.24)');
        aura.addColorStop(1, 'rgba(246, 224, 141, 0)');
        mainCtx.fillStyle = aura;
        mainCtx.beginPath();
        mainCtx.arc(cx, cy, sc * 1.25, 0, Math.PI * 2);
        mainCtx.fill();
      }

      // Draw edges
      cfg.edges.forEach(([a, b], idx) => {
        const p1 = screenPts[a];
        const p2 = screenPts[b];
        const isLit = idx < litEdgeCount || pct >= 100;

        if (isGoldFoil) {
          // Dark navy back-stroke for crisp visibility on bright morning sky
          mainCtx.strokeStyle = isLit ? 'rgba(15, 23, 42, 0.72)' : 'rgba(15, 23, 42, 0.25)';
          mainCtx.lineWidth = isLit ? 3.2 : 1.8;
          mainCtx.beginPath();
          mainCtx.moveTo(p1[0], p1[1]);
          mainCtx.lineTo(p2[0], p2[1]);
          mainCtx.stroke();

          // Gold foil inner line
          mainCtx.strokeStyle = isLit ? '#F6E08D' : 'rgba(246, 224, 141, 0.40)';
          mainCtx.lineWidth = isLit ? 1.5 : 0.9;
          mainCtx.beginPath();
          mainCtx.moveTo(p1[0], p1[1]);
          mainCtx.lineTo(p2[0], p2[1]);
          mainCtx.stroke();
        } else {
          mainCtx.strokeStyle = isLit
            ? (pct >= 100 ? '#F6E08D' : cfg.color)
            : 'rgba(148, 163, 184, 0.24)';
          mainCtx.globalAlpha = isLit ? 0.85 : 0.5;
          mainCtx.lineWidth = isLit ? 1.4 : 0.9;
          mainCtx.beginPath();
          mainCtx.moveTo(p1[0], p1[1]);
          mainCtx.lineTo(p2[0], p2[1]);
          mainCtx.stroke();
          mainCtx.globalAlpha = 1;
        }
      });

      // Draw stars
      screenPts.forEach(([sx, sy], idx) => {
        const isLit = idx < litStarCount || pct >= 100;
        const tw = 0.88 + 0.12 * Math.sin(tSec * 2.5 + idx * 1.3);

        if (isGoldFoil) {
          mainCtx.fillStyle = isLit ? '#0f172a' : 'rgba(15,23,42,0.4)';
          mainCtx.beginPath();
          mainCtx.arc(sx, sy, isLit ? 3.8 : 2.2, 0, Math.PI * 2);
          mainCtx.fill();

          mainCtx.fillStyle = isLit ? '#F6E08D' : 'rgba(255,255,255,0.55)';
          mainCtx.beginPath();
          mainCtx.arc(sx, sy, isLit ? 2.3 : 1.3, 0, Math.PI * 2);
          mainCtx.fill();
        } else {
          if (isLit) {
            const sg = mainCtx.createRadialGradient(sx, sy, 0.5, sx, sy, 6.5 * tw);
            sg.addColorStop(0, '#fffbeb');
            sg.addColorStop(0.45, cfg.color);
            sg.addColorStop(1, 'rgba(0,0,0,0)');
            mainCtx.fillStyle = sg;
            mainCtx.beginPath();
            mainCtx.arc(sx, sy, 6.5 * tw, 0, Math.PI * 2);
            mainCtx.fill();
          }
          mainCtx.fillStyle = isLit ? '#ffffff' : 'rgba(203, 213, 225, 0.36)';
          mainCtx.beginPath();
          mainCtx.arc(sx, sy, isLit ? 2.0 : 1.3, 0, Math.PI * 2);
          mainCtx.fill();
        }

        // 4-point star sparkle on primary vertex if 100%
        if (pct >= 100 && idx === 0) {
          const arm = 7 + Math.sin(tSec * 3.2) * 2;
          mainCtx.strokeStyle = '#fffbeb';
          mainCtx.lineWidth = 1.1;
          mainCtx.beginPath();
          mainCtx.moveTo(sx - arm, sy);
          mainCtx.lineTo(sx + arm, sy);
          mainCtx.moveTo(sx, sy - arm);
          mainCtx.lineTo(sx, sy + arm);
          mainCtx.stroke();
        }
      });

      // Constellation subtle label below
      mainCtx.font = '600 10px -apple-system, BlinkMacSystemFont, "Noto Sans KR", sans-serif';
      mainCtx.textAlign = 'center';
      if (isGoldFoil) {
        mainCtx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        mainCtx.fillText(`${cfg.label} ${Math.round(pct)}%`, cx + 0.6, cy + sc * 0.92 + 0.6);
        mainCtx.fillStyle = '#FEF3C7';
      } else {
        mainCtx.fillStyle = pct > 0 ? 'rgba(241, 245, 249, 0.88)' : 'rgba(148, 163, 184, 0.65)';
      }
      mainCtx.fillText(`${cfg.label} ${Math.round(pct)}%`, cx, cy + sc * 0.92);
    }

    // 7. Misty Snow-Capped Mountain Ridge
    const mtCol = lerpRgb([9, 17, 36], [36, 48, 76], displayRate);
    mainCtx.fillStyle = rgbStr(mtCol);
    mainCtx.beginPath();
    mainCtx.moveTo(0, horizonY + 2);
    mainCtx.lineTo(0, horizonY - 14);
    mainCtx.lineTo(w * 0.14, horizonY - 38);
    mainCtx.lineTo(w * 0.28, horizonY - 18);
    mainCtx.lineTo(w * 0.44, horizonY - 44);
    mainCtx.lineTo(w * 0.58, horizonY - 22);
    mainCtx.lineTo(w * 0.76, horizonY - 40);
    mainCtx.lineTo(w * 0.90, horizonY - 20);
    mainCtx.lineTo(w, horizonY - 28);
    mainCtx.lineTo(w, horizonY + 2);
    mainCtx.closePath();
    mainCtx.fill();

    // Faint starlit snow rim on mountain peaks
    mainCtx.strokeStyle = displayRate > 0.55 ? 'rgba(254, 240, 199, 0.35)' : 'rgba(191, 219, 254, 0.24)';
    mainCtx.lineWidth = 1;
    mainCtx.beginPath();
    mainCtx.moveTo(w * 0.14, horizonY - 38);
    mainCtx.lineTo(w * 0.19, horizonY - 29);
    mainCtx.moveTo(w * 0.44, horizonY - 44);
    mainCtx.lineTo(w * 0.49, horizonY - 33);
    mainCtx.moveTo(w * 0.76, horizonY - 40);
    mainCtx.lineTo(w * 0.82, horizonY - 30);
    mainCtx.stroke();

    // 8. Calm Water Reflection below horizon
    const waterGrad = mainCtx.createLinearGradient(0, horizonY, 0, h);
    waterGrad.addColorStop(0, rgbStr(lerpRgb([10, 20, 44], [110, 118, 138], displayRate), 0.95));
    waterGrad.addColorStop(1, rgbStr(lerpRgb([4, 8, 20], [22, 34, 62], displayRate), 1));
    mainCtx.fillStyle = waterGrad;
    mainCtx.fillRect(0, horizonY, w, h - horizonY);

    // Subtle horizontal water ripples
    mainCtx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    mainCtx.lineWidth = 1;
    for (let y = horizonY + 8; y < h; y += 9) {
      const shift = Math.sin(tSec * 1.4 + y * 0.15) * 6;
      mainCtx.beginPath();
      mainCtx.moveTo(w * 0.15 + shift, y);
      mainCtx.lineTo(w * 0.85 + shift, y);
      mainCtx.stroke();
    }

    // Small contemplative silhouette standing on left shore looking up at constellations
    const px = w * 0.14;
    const py = horizonY + 8;
    mainCtx.fillStyle = '#050914';
    mainCtx.beginPath();
    mainCtx.ellipse(px, py + 2, 18, 4, 0, 0, Math.PI * 2);
    mainCtx.fill();
    mainCtx.beginPath();
    mainCtx.arc(px, py - 15, 3.2, 0, Math.PI * 2); // head
    mainCtx.fill();
    mainCtx.fillRect(px - 2.6, py - 11, 5.2, 11); // body

    // 9. Golden Starflower blooming on lake center
    drawStarFlower(mainCtx, w * 0.5, horizonY + (h - horizonY) * 0.48, mainState.todayCompletion, tSec);

    // 10. Rising star burst particles (when completing a block)
    if (burstParticles.length > 0) {
      for (let i = burstParticles.length - 1; i >= 0; i--) {
        const pt = burstParticles[i];
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.life -= 0.016;
        if (pt.life <= 0) {
          burstParticles.splice(i, 1);
          continue;
        }
        mainCtx.fillStyle = `rgba(254, 240, 138, ${pt.life})`;
        mainCtx.beginPath();
        mainCtx.arc(pt.x, pt.y, pt.r * pt.life, 0, Math.PI * 2);
        mainCtx.fill();
      }
    }

    mainRaf = requestAnimationFrame(renderMain);
  }

  function initMainSky(canvasEl, onClickCallback) {
    if (!canvasEl) return;
    mainCanvas = canvasEl;
    mainCtx = canvasEl.getContext('2d');
    onConstellationTap = onClickCallback;
    resizeMainCanvas();

    window.addEventListener('resize', resizeMainCanvas);
    canvasEl.addEventListener('click', (e) => {
      const rect = canvasEl.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      for (const hz of hitZones) {
        const dx = x - hz.cx;
        const dy = y - hz.cy;
        if (Math.hypot(dx, dy) <= Math.max(hz.r, 26)) {
          if (typeof onConstellationTap === 'function') {
            onConstellationTap(hz.key);
          }
          break;
        }
      }
    });

    if (mainRaf) cancelAnimationFrame(mainRaf);
    mainRaf = requestAnimationFrame(renderMain);
  }

  function updateState(partial) {
    Object.assign(mainState, partial);
  }

  function playTimelapse() {
    timelapseActive = true;
    timelapseStart = performance.now();
    displayRate = 0.02;
  }

  function toggleNightVision() {
    mainState.nightVision = !mainState.nightVision;
    return mainState.nightVision;
  }

  function triggerStarBurst() {
    if (!mainCanvas) return;
    const w = mainCanvas.width / mainDpr;
    const h = mainCanvas.height / mainDpr;
    const ox = w * 0.5;
    const oy = h * 0.85;
    for (let i = 0; i < 24; i++) {
      burstParticles.push({
        x: ox + (Math.random() - 0.5) * 24,
        y: oy,
        vx: (Math.random() - 0.5) * 1.4,
        vy: -(1.2 + Math.random() * 2.4),
        r: 1.5 + Math.random() * 2.2,
        life: 0.9 + Math.random() * 0.5
      });
    }
  }

  global.MilliSky = {
    startIntro,
    stopIntro,
    initMainSky,
    resizeMainCanvas,
    updateState,
    playTimelapse,
    toggleNightVision,
    triggerStarBurst
  };
})(window);
