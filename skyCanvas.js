/* ============================================================================
 * Milli-Log v2.3.1 — skyCanvas.js
 * Night-to-Dawn Sky Canvas with 5 Interactive Constellation Symbols,
 * Horizon Star-Flower Bloom, Night-Sky Peek Mode & Gold-Foil Chart Transition.
 * ============================================================================ */
(function (global) {
  'use strict';

  const CONSTELLATIONS = [
    {
      key: 'fitness',
      label: '체력',
      cx: 0.14,
      cy: 0.30,
      stars: [
        [-0.036, -0.022], [-0.036, 0.022], [-0.022, 0.0],
        [0.022, 0.0], [0.036, -0.022], [0.036, 0.022]
      ],
      edges: [[0, 1], [0, 2], [1, 2], [2, 3], [3, 4], [3, 5], [4, 5]]
    },
    {
      key: 'reading',
      label: '독서',
      cx: 0.32,
      cy: 0.22,
      stars: [
        [-0.038, -0.020], [0.0, -0.010], [0.038, -0.020],
        [-0.038, 0.022], [0.0, 0.030], [0.038, 0.022]
      ],
      edges: [[0, 1], [1, 2], [0, 3], [1, 4], [2, 5], [3, 4], [4, 5]]
    },
    {
      key: 'learning',
      label: '학습',
      cx: 0.50,
      cy: 0.19,
      stars: [
        [0.0, -0.032], [0.042, -0.008], [0.0, 0.014],
        [-0.042, -0.008], [-0.022, 0.026], [0.022, 0.026]
      ],
      edges: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 1]]
    },
    {
      key: 'finance',
      label: '재테크',
      cx: 0.68,
      cy: 0.23,
      stars: [
        [-0.024, -0.024], [0.024, -0.024], [0.040, -0.002],
        [0.0, 0.034], [-0.040, -0.002]
      ],
      edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [4, 2]]
    },
    {
      key: 'discharge',
      label: '전역 준비',
      cx: 0.86,
      cy: 0.30,
      stars: [
        [0.038, -0.026], [-0.038, -0.004], [-0.008, 0.010],
        [-0.004, 0.030], [0.016, 0.018]
      ],
      edges: [[0, 1], [1, 2], [2, 0], [2, 3], [3, 4], [4, 0]]
    }
  ];

  let canvas = null;
  let ctx = null;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let rafId = null;
  let onConstellationClick = null;

  const state = {
    targetPct: 0,
    displayPct: 0,
    timelapseStart: 0,
    timelapseDuration: 2200,
    forceNight: false,
    themeProgress: {
      fitness: 0,
      reading: 0,
      learning: 0,
      finance: 0,
      discharge: 0
    },
    completedToday: 0,
    totalToday: 0
  };

  const bgStars = Array.from({ length: 78 }, (_, i) => {
    const s1 = Math.sin(i * 12.9898) * 43758.5453;
    const s2 = Math.sin(i * 78.233) * 29413.1234;
    const s3 = Math.sin(i * 45.164) * 19283.9182;
    return {
      x: s1 - Math.floor(s1),
      y: (s2 - Math.floor(s2)) * 0.72,
      r: 0.6 + (s3 - Math.floor(s3)) * 1.1,
      phase: (i % 17) * 0.4,
      milky: Math.abs((s1 - Math.floor(s1)) - (1 - (s2 - Math.floor(s2)))) < 0.22
    };
  });

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function lerpColor(hexA, hexB, t) {
    const [r1, g1, b1] = hexToRgb(hexA);
    const [r2, g2, b2] = hexToRgb(hexB);
    const r = Math.round(lerp(r1, r2, t));
    const g = Math.round(lerp(g1, g2, t));
    const b = Math.round(lerp(b1, b2, t));
    return `rgb(${r}, ${g}, ${b})`;
  }

  function getSkyPalette(pct) {
    if (pct <= 35) {
      const t = pct / 35;
      return {
        top: lerpColor('#060913', '#0B1326', t),
        mid: lerpColor('#0E1933', '#1B2849', t),
        horizon: lerpColor('#162447', '#33365C', t),
        starAlpha: lerp(0.95, 0.78, t),
        goldChart: false
      };
    } else if (pct <= 70) {
      const t = (pct - 35) / 35;
      return {
        top: lerpColor('#0B1326', '#1A2D52', t),
        mid: lerpColor('#1B2849', '#3D4870', t),
        horizon: lerpColor('#33365C', '#9E685B', t),
        starAlpha: lerp(0.78, 0.42, t),
        goldChart: pct >= 60
      };
    } else {
      const t = (pct - 70) / 30;
      return {
        top: lerpColor('#1A2D52', '#264978', t),
        mid: lerpColor('#3D4870', '#587CA3', t),
        horizon: lerpColor('#9E685B', '#DF9E6C', t),
        starAlpha: lerp(0.42, 0.22, t),
        goldChart: true
      };
    }
  }

  function drawSky(now) {
    const pct = state.forceNight ? 0 : state.displayPct;
    const pal = getSkyPalette(pct);

    const grad = ctx.createLinearGradient(0, 0, 0, height * 0.78);
    grad.addColorStop(0, pal.top);
    grad.addColorStop(0.55, pal.mid);
    grad.addColorStop(1, pal.horizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (pal.starAlpha > 0.25) {
      ctx.save();
      ctx.translate(width * 0.5, height * 0.34);
      ctx.rotate(-0.32);
      const mw = ctx.createLinearGradient(0, -34, 0, 34);
      mw.addColorStop(0, 'rgba(148, 179, 235, 0)');
      mw.addColorStop(0.5, `rgba(148, 179, 235, ${0.07 * pal.starAlpha})`);
      mw.addColorStop(1, 'rgba(148, 179, 235, 0)');
      ctx.fillStyle = mw;
      ctx.fillRect(-width * 0.8, -34, width * 1.6, 68);
      ctx.restore();
    }

    for (const st of bgStars) {
      const twinkle = 0.65 + 0.35 * Math.sin(now * 0.002 + st.phase);
      const alpha = pal.starAlpha * twinkle * (st.milky ? 1 : 0.72);
      if (alpha <= 0.04) continue;
      ctx.beginPath();
      ctx.arc(st.x * width, st.y * height, st.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(241, 245, 249, ${alpha.toFixed(3)})`;
      ctx.fill();
    }

    if (pct > 45) {
      const sunT = clamp((pct - 45) / 55, 0, 1);
      const sunX = width * 0.5;
      const sunY = height * (0.80 - sunT * 0.14);
      const sunR = 34 + sunT * 26;
      const sunGlow = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, sunR * 2.2);
      sunGlow.addColorStop(0, `rgba(253, 230, 138, ${0.42 * sunT})`);
      sunGlow.addColorStop(0.5, `rgba(235, 168, 108, ${0.18 * sunT})`);
      sunGlow.addColorStop(1, 'rgba(235, 168, 108, 0)');
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunR * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    drawConstellations(now, pal.goldChart);
    drawLandscape(pct);
  }

  function drawConstellations(now, goldChart) {
    const scale = Math.min(width, height * 1.65);

    for (const c of CONSTELLATIONS) {
      const prog = clamp(Number(state.themeProgress[c.key] || 0), 0, 100);
      const totalStars = c.stars.length;
      const litCount = prog >= 100 ? totalStars : Math.floor((prog / 100) * totalStars);
      const cx = c.cx * width;
      const cy = c.cy * height;

      const pts = c.stars.map(([dx, dy]) => [cx + dx * scale, cy + dy * scale]);

      ctx.lineWidth = goldChart ? 1.25 : 1.05;
      for (const [a, b] of c.edges) {
        const bothLit = a < litCount && b < litCount;
        ctx.beginPath();
        ctx.moveTo(pts[a][0], pts[a][1]);
        ctx.lineTo(pts[b][0], pts[b][1]);
        if (bothLit) {
          ctx.strokeStyle = goldChart ? 'rgba(229, 193, 112, 0.88)' : 'rgba(229, 193, 112, 0.68)';
        } else {
          ctx.strokeStyle = goldChart ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.12)';
        }
        ctx.stroke();
      }

      pts.forEach(([px, py], idx) => {
        const isLit = idx < litCount;
        const pulse = isLit ? (0.85 + 0.15 * Math.sin(now * 0.003 + idx)) : 1;
        ctx.beginPath();
        ctx.arc(px, py, isLit ? 2.7 * pulse : 1.6, 0, Math.PI * 2);
        if (isLit) {
          ctx.fillStyle = '#F6DF9B';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(px, py, 5.5 * pulse, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(229, 193, 112, 0.18)';
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(203, 213, 225, 0.28)';
          ctx.fill();
        }
      });

      ctx.font = '600 10px Pretendard, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = litCount > 0 ? 'rgba(243, 244, 246, 0.82)' : 'rgba(156, 163, 175, 0.52)';
      ctx.fillText(c.label, cx, cy + scale * 0.068);
    }
  }

  function drawLandscape(pct) {
    const horizonY = height * 0.74;

    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(width * 0.15, horizonY - 18);
    ctx.lineTo(width * 0.34, horizonY - 8);
    ctx.lineTo(width * 0.54, horizonY - 24);
    ctx.lineTo(width * 0.76, horizonY - 11);
    ctx.lineTo(width * 0.92, horizonY - 19);
    ctx.lineTo(width, horizonY - 9);
    ctx.lineTo(width, horizonY);
    ctx.closePath();
    ctx.fillStyle = pct > 60 ? '#182438' : '#0B111E';
    ctx.fill();

    const waterGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    waterGrad.addColorStop(0, pct > 60 ? '#1C2B42' : '#090E1A');
    waterGrad.addColorStop(1, '#070A11');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, horizonY, width, height - horizonY);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      const ry = horizonY + 10 + i * 11;
      const rw = 26 + i * 14;
      ctx.beginPath();
      ctx.moveTo(width * 0.5 - rw, ry);
      ctx.lineTo(width * 0.5 + rw, ry);
      ctx.stroke();
    }

    const ratio = state.totalToday > 0 ? clamp(state.completedToday / state.totalToday, 0, 1) : 0;
    const fx = width * 0.5;
    const fy = horizonY + 14;
    const petals = 5;
    const radius = 3.5 + ratio * 3.5;

    ctx.save();
    ctx.translate(fx, fy);
    for (let i = 0; i < petals; i++) {
      const ang = (i * Math.PI * 2) / petals - Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(
        Math.cos(ang) * radius * 0.65,
        Math.sin(ang) * radius * 0.65,
        radius * 0.55,
        radius * 0.25,
        ang,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = ratio > 0 ? `rgba(229, 193, 112, ${0.35 + ratio * 0.6})` : 'rgba(156, 163, 175, 0.25)';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = ratio > 0 ? '#FEF3C7' : '#9CA3AF';
    ctx.fill();
    ctx.restore();
  }

  function tick(now) {
    if (state.timelapseStart > 0) {
      const elapsed = now - state.timelapseStart;
      const t = clamp(elapsed / state.timelapseDuration, 0, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      state.displayPct = state.targetPct * eased;
      if (t >= 1) {
        state.displayPct = state.targetPct;
        state.timelapseStart = 0;
      }
    } else {
      state.displayPct = lerp(state.displayPct, state.targetPct, 0.14);
    }

    if (ctx && width > 0 && height > 0) {
      drawSky(now);
    }
    rafId = requestAnimationFrame(tick);
  }

  function resize() {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function handleCanvasClick(e) {
    if (!canvas || typeof onConstellationClick !== 'function') return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    let closest = null;
    let minDist = 42;
    for (const c of CONSTELLATIONS) {
      const cx = c.cx * rect.width;
      const cy = c.cy * rect.height;
      const d = Math.hypot(x - cx, y - cy);
      if (d < minDist) {
        minDist = d;
        closest = c.key;
      }
    }
    if (closest) {
      onConstellationClick(closest);
    }
  }

  function init(canvasId, opts = {}) {
    canvas = document.getElementById(canvasId);
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    onConstellationClick = opts.onConstellationClick || null;

    resize();
    window.addEventListener('resize', resize);
    canvas.addEventListener('click', handleCanvasClick);

    if (!rafId) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function update(patch = {}) {
    if (typeof patch.servicePct === 'number') {
      state.targetPct = clamp(patch.servicePct, 0, 100);
      if (patch.triggerTimelapse) {
        state.displayPct = 0;
        state.timelapseStart = performance.now();
      } else if (state.timelapseStart === 0) {
        state.displayPct = state.targetPct;
      }
    }
    if (patch.themeProgress) {
      state.themeProgress = { ...state.themeProgress, ...patch.themeProgress };
    }
    if (typeof patch.completedToday === 'number') state.completedToday = patch.completedToday;
    if (typeof patch.totalToday === 'number') state.totalToday = patch.totalToday;
    if (typeof patch.forceNight === 'boolean') state.forceNight = patch.forceNight;
  }

  global.SkyCanvas = {
    CONSTELLATIONS,
    init,
    update,
    resize
  };
})(window);
