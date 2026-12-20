(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  // ===================== 常量 =====================
  var GRAV = 30;          // 重力 u/s²
  var THRUST = 40;        // 点火加速度
  var DRAG = 0.30;        // 空气阻力（指数衰减 /s）
  var CHUTE = 3.0;        // 减速伞
  var VMAX = 60;
  var YAW_RATE = 1.9;     // 左右转向 rad/s
  var PITCH_RATE = 1.6;   // 俯仰 rad/s
  var ALIGN = 5;          // 速度方向向机头对齐的速率 /s
  var PITCH_MAX = 1.35;
  var RADIUS = 0.9;       // 导弹碰撞半径
  var BOOST_DUR = 0.9;    // 超冲持续秒数
  var BOOST_THRUST = 150; // 超冲减速度（平时 THRUST 40）
  var BOOST_VMAX = 92;    // 超冲时的速度上限
  var BOOST_CD = 4.0;     // 超冲冷却秒数
  var SLOW_FACTOR = 0.35; // 慢动作：按住 Q / 「慢」时世界时间流速
  var HOOK_RANGE = 75;    // 抓钩射程
  var HOOK_STANDOFF = 3;  // 锚点悬在表面前这么多（摆荡球面不蹭墙）
  var HOOK_MAX_T = 2.4;   // 满能量能挂多少秒
  var HOOK_RECOVER = 0.5; // 没挂时每秒回多少格（0–1）
  var HOOK_REEL = 14;     // 收绳速度 u/s（绳短的时候）
  var HOOK_TIGHT = 15;    // 绳长超过这个就快速收（套索）
  var HOOK_REEL_FAST = 70; // 长绳时收绳速度 u/s
  var HOOK_MIN_LEN = 11;  // 最短绳长
  var HOOK_STEER = 1.7;   // 挂着时转向把速度方向扳过去的速度 rad/s
  var HOOK_COMBO = 2.5;   // 松钩后多少秒内命中算「抓钩摆撞」
  var HOOK_COMBO_PTS = 200;
  var NEAR = 0.3;
  var VFOV = 62 * Math.PI / 180;
  var CAM_BACK = 9.5;
  var CAM_UP = 2.6;
  var FAR = 280;

  var COLORS = {
    floor: [176, 188, 202],
    ceil: [214, 232, 248],
    wall: [232, 227, 221],
    obs: [232, 148, 158],
    obs2: [172, 182, 198],
    target: [228, 62, 50],
    end: [208, 220, 236]
  };
  var FOG = [224, 237, 250];

  // ===================== 关卡 =====================
  // 走廊：x ∈ [-15, 15]，y ∈ [0, 16]，沿 +z 前进。
  // 盒子：{x,y,z} 最小角 + {w,h,d} 尺寸，c 是颜色名。
  function tube(len) {
    var out = [];
    var step = 36;
    for (var z = -30; z < len; z += step) {
      out.push({ x: -15, y: -2, z: z, w: 30, h: 2, d: step, c: 'floor' });
      // 白天 Dumbfire 风：不要天花板，改成矮护栏，头顶是开阔天空
      out.push({ x: -17, y: -2, z: z, w: 2, h: 5, d: step, c: 'wall' });
      out.push({ x: 15, y: -2, z: z, w: 2, h: 5, d: step, c: 'wall' });
    }
    out.push({ x: -15, y: -2, z: len, w: 30, h: 20, d: 2, c: 'end' });
    return out;
  }

  var LEVELS = [
    {
      name: '第 1 关 · 热身',
      len: 300,
      obs: [],
      target: { x: -5, y: 0, z: 276, w: 10, h: 8, d: 10 },
      cps: [{ x: 0, y: 6, z: 70 }, { x: 0, y: 6, z: 140 }, { x: 0, y: 6, z: 210 }],
      start: { x: 0, y: 6.5, z: 0, yaw: 0, pitch: 0 }
    },
    {
      name: '第 2 关 · 一堵墙',
      len: 420,
      obs: [
        { x: -15, y: 0, z: 180, w: 30, h: 4.5, d: 6, c: 'obs' },
        { x: -15, y: 11.5, z: 180, w: 30, h: 4.5, d: 6, c: 'obs' },
        { x: -15, y: 4.5, z: 180, w: 10, h: 7, d: 6, c: 'obs2' },
        { x: 5, y: 4.5, z: 180, w: 10, h: 7, d: 6, c: 'obs2' }
      ],
      target: { x: -5, y: 0, z: 380, w: 10, h: 8, d: 10 },
      cps: [{ x: 0, y: 6, z: 90 }, { x: 0, y: 8, z: 180 }, { x: 0, y: 6, z: 300 }],
      start: { x: 0, y: 6.5, z: 0, yaw: 0, pitch: 0 }
    },
    {
      name: '第 3 关 · 峡谷',
      len: 520,
      obs: [
        { x: -15, y: 0, z: 110, w: 17, h: 9.5, d: 6, c: 'obs' },
        { x: 0, y: 6.5, z: 200, w: 15, h: 9.5, d: 6, c: 'obs' },
        { x: -8, y: 0, z: 310, w: 23, h: 10, d: 6, c: 'obs' },
        { x: -15, y: 6, z: 400, w: 15, h: 10, d: 6, c: 'obs' }
      ],
      target: { x: -5, y: 0, z: 500, w: 10, h: 8, d: 10 },
      cps: [{ x: 8, y: 5, z: 70 }, { x: -6, y: 4, z: 200 }, { x: -11, y: 5, z: 310 }],
      start: { x: 0, y: 6.5, z: 0, yaw: 0, pitch: 0 }
    },
    {
      name: '第 4 关 · 楼里有个洞',
      len: 420,
      obs: [
        { x: -15, y: 0, z: 200, w: 30, h: 5, d: 60, c: 'obs2' },
        { x: -15, y: 10, z: 200, w: 30, h: 6, d: 60, c: 'obs2' },
        { x: -15, y: 5, z: 200, w: 15, h: 5, d: 60, c: 'obs' },
        { x: 6, y: 5, z: 200, w: 9, h: 5, d: 60, c: 'obs' }
      ],
      target: { x: -5, y: 0, z: 392, w: 10, h: 8, d: 10 },
      cps: [{ x: 0, y: 6, z: 100 }, { x: 3, y: 7.5, z: 230 }, { x: 0, y: 6, z: 330 }],
      start: { x: 0, y: 6.5, z: 0, yaw: 0, pitch: 0 }
    },
    {
      name: '第 5 关 · 打飞机',
      len: 540,
      obs: [
        { x: -15, y: 0, z: 130, w: 20, h: 6, d: 6, c: 'obs' },
        { x: -5, y: 0, z: 280, w: 20, h: 6, d: 6, c: 'obs' },
        { x: -15, y: 8.5, z: 420, w: 20, h: 7.5, d: 6, c: 'obs' }
      ],
      target: { x: -6, y: 10.5, z: 500, w: 12, h: 5, d: 10 },
      cps: [{ x: 10, y: 6, z: 70 }, { x: -10, y: 6, z: 210 }, { x: 10, y: 6, z: 350 }],
      start: { x: 0, y: 6.5, z: 0, yaw: 0, pitch: 0 }
    },
    {
      name: '第 6 关 · 工厂',
      len: 780,
      obs: [
        { x: -2, y: 8, z: 120, w: 17, h: 8, d: 6, c: 'obs' },
        { x: -15, y: 0, z: 240, w: 17, h: 8, d: 6, c: 'obs2' },
        { x: -15, y: 0, z: 370, w: 30, h: 4, d: 6, c: 'obs' },
        { x: -15, y: 12, z: 370, w: 30, h: 4, d: 6, c: 'obs' },
        { x: -15, y: 4, z: 370, w: 12, h: 8, d: 6, c: 'obs2' },
        { x: 5, y: 4, z: 370, w: 10, h: 8, d: 6, c: 'obs2' },
        { x: -2, y: 8, z: 500, w: 17, h: 8, d: 6, c: 'obs' },
        { x: -15, y: 0, z: 620, w: 17, h: 8, d: 6, c: 'obs2' }
      ],
      target: { x: -5, y: 0, z: 760, w: 10, h: 8, d: 10 },
      cps: [{ x: -8, y: 6, z: 60 }, { x: 8, y: 6, z: 180 }, { x: 1, y: 8, z: 370 }],
      start: { x: 0, y: 6.5, z: 0, yaw: 0, pitch: 0 }
    }
  ];

  // ===================== 建面 =====================
  function addFace(out, col, isT, nx, ny, nz, sh, a, win) {
    var cx = (a[0] + a[3] + a[6] + a[9]) / 4;
    var cy = (a[1] + a[4] + a[7] + a[10]) / 4;
    var cz = (a[2] + a[5] + a[8] + a[11]) / 4;
    var eu = Math.sqrt(Math.pow(a[3] - a[0], 2) + Math.pow(a[4] - a[1], 2) + Math.pow(a[5] - a[2], 2));
    var ev = Math.sqrt(Math.pow(a[6] - a[3], 2) + Math.pow(a[7] - a[4], 2) + Math.pow(a[8] - a[5], 2));
    out.push({
      nx: nx, ny: ny, nz: nz,
      cx: cx, cy: cy, cz: cz,
      r: Math.min(255, Math.round(col[0] * sh)),
      g: Math.min(255, Math.round(col[1] * sh)),
      b: Math.min(255, Math.round(col[2] * sh)),
      t: isT ? 1 : 0,
      win: win ? 1 : 0, u: eu, w: ev,
      v: [[a[0], a[1], a[2]], [a[3], a[4], a[5]], [a[6], a[7], a[8]], [a[9], a[10], a[11]]]
    });
  }

  function pushBox(out, b) {
    var x0 = b.x, x1 = b.x + b.w, y0 = b.y, y1 = b.y + b.h, z0 = b.z, z1 = b.z + b.d;
    var col = COLORS[b.c] || COLORS.obs;
    var isT = b.c === 'target';
    var isWin = (b.c === 'obs' || b.c === 'obs2');   // 楼/墙的立面开窗格（Dumbfire 风）
    addFace(out, col, isT, 0, 1, 0, 0.98, [x0, y1, z0, x0, y1, z1, x1, y1, z1, x1, y1, z0]);
    addFace(out, col, isT, 0, -1, 0, 0.40, [x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1]);
    addFace(out, col, isT, 1, 0, 0, 0.80, [x1, y0, z0, x1, y1, z0, x1, y1, z1, x1, y0, z1], isWin);
    addFace(out, col, isT, -1, 0, 0, 0.62, [x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0], isWin);
    addFace(out, col, isT, 0, 0, 1, 0.88, [x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1], isWin);
    addFace(out, col, isT, 0, 0, -1, 0.55, [x0, y0, z0, x0, y1, z0, x1, y1, z0, x1, y0, z0], isWin);
  }

  function buildLevel(L) {
    var solids = tube(L.len).concat(L.obs);
    var faces = [];
    for (var i = 0; i < solids.length; i++) pushBox(faces, solids[i]);
    var tb = { x: L.target.x, y: L.target.y, z: L.target.z, w: L.target.w, h: L.target.h, d: L.target.d, c: 'target' };
    pushBox(faces, tb);
    L.solids = solids;
    L.faces = faces;
  }
  var BASE_N = LEVELS.length;   // 原版 6 关；自制关卡（关卡工坊）追加在后面
  for (var li = 0; li < LEVELS.length; li++) buildLevel(LEVELS[li]);

  // ===================== 存档 =====================
  var STORE = 'dumbfire3d_best_v1';
  var bests = {};
  try { bests = JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { bests = {}; }

  // 幽灵回放：每关最佳成绩那条轨迹（30Hz 采样：[t, x, y, z]）
  var GHOST_STORE = 'dumbfire3d_ghost_v1';
  var ghosts = {};
  try { ghosts = JSON.parse(localStorage.getItem(GHOST_STORE)) || {}; } catch (e) { ghosts = {}; }

  // ===================== 导弹涂装（菜单里点按钮循环切换）=====================
  // 每套涂装是 6 段弹身色带（鼻前/鼻后/身前/身中/身后/尾段）+ 尾翼 + 尾盖。
  var SKINS = [
    { name: '红白',   seg: [[232, 82, 63], [232, 82, 63], [242, 248, 255], [242, 248, 255], [242, 248, 255], [150, 165, 185]], cap: [196, 208, 224], fin: [186, 200, 222] },
    { name: '深灰红', seg: [[230, 72, 60], [230, 72, 60], [96, 104, 120], [96, 104, 120], [96, 104, 120], [60, 68, 82]], cap: [128, 138, 154], fin: [74, 82, 98] },
    { name: '土豪金', seg: [[255, 190, 70], [255, 190, 70], [255, 235, 160], [255, 235, 160], [255, 235, 160], [196, 150, 50]], cap: [255, 220, 120], fin: [214, 170, 70] },
    { name: '天蓝',   seg: [[255, 255, 255], [255, 255, 255], [90, 190, 255], [90, 190, 255], [90, 190, 255], [50, 120, 200]], cap: [140, 210, 255], fin: [70, 150, 230] }
  ];
  var SKIN_CUSTOM_KEY = 'dumbfire3d_skin_custom_v1';
  var SK_SEG_N = 6;
  function isRgb(c) {
    return !!c && c.length === 3 && c.every(function (v) { return typeof v === 'number' && v >= 0 && v <= 255; });
  }
  function validSkin(o) {
    if (!o || !o.seg || o.seg.length !== SK_SEG_N) return false;
    for (var i = 0; i < SK_SEG_N; i++) if (!isRgb(o.seg[i])) return false;
    return isRgb(o.fin) && isRgb(o.cap);
  }
  function cloneSkin(src) {
    return { name: '自定', seg: src.seg.map(function (c) { return c.slice(); }), fin: src.fin.slice(), cap: src.cap.slice() };
  }
  function copySkinInto(src) {
    customSkin.seg = src.seg.map(function (c) { return c.slice(); });
    customSkin.fin = src.fin.slice();
    customSkin.cap = src.cap.slice();
  }
  var customSkin = cloneSkin(SKINS[0]);
  try {
    var cj = JSON.parse(localStorage.getItem(SKIN_CUSTOM_KEY));
    if (validSkin(cj)) customSkin = { name: '自定', seg: cj.seg, fin: cj.fin, cap: cj.cap };
  } catch (e) {}
  SKINS.push(customSkin);
  var CUSTOM_IDX = SKINS.length - 1;
  var skinIdx = 0;
  try { skinIdx = (parseInt(localStorage.getItem('dumbfire3d_skin_v1'), 10) || 0) % SKINS.length; } catch (e) { skinIdx = 0; }
  function saveCustomSkin() {
    try { localStorage.setItem(SKIN_CUSTOM_KEY, JSON.stringify({ seg: customSkin.seg, fin: customSkin.fin, cap: customSkin.cap })); } catch (e) {}
  }

  // ===================== 画布 =====================
  var cv = $('cv');
  var ctx = cv.getContext('2d');
  var W = 800, H = 450, F = 400, W2 = 400, H2 = 225;
  var bgGrad = null;

  function resize() {
    W = cv.width = Math.max(320, Math.round(window.innerWidth * 0.7));
    H = cv.height = Math.max(180, Math.round(window.innerHeight * 0.7));
    W2 = W / 2; H2 = H / 2;
    F = H2 / Math.tan(VFOV / 2);
    bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#3f9be0');
    bgGrad.addColorStop(0.5, '#8fcbf3');
    bgGrad.addColorStop(1, '#e8f4fd');
    haloGrad = null;
  }
  window.addEventListener('resize', resize);
  resize();

  // 星空（方向向量）
  var STARS = [];
  for (var si = 0; si < 170; si++) {
    var sa = Math.random() * Math.PI * 2;
    var su = Math.random() * 2 - 1;
    var sr = Math.sqrt(Math.max(0, 1 - su * su));
    STARS.push({
      x: Math.cos(sa) * sr, y: su, z: Math.sin(sa) * sr,
      s: Math.random() < 0.8 ? 1 : 2,
      c: 'rgba(190,215,255,' + (0.25 + Math.random() * 0.65).toFixed(2) + ')'
    });
  }

  // Dumbfire 风：天边的白色高楼剪影（方向角固定，纯背景）
  var SKYLINE = [];
  for (var sk = 0; sk < 90; sk++) {
    SKYLINE.push({
      a: (sk / 90) * Math.PI * 2 + (Math.random() - 0.5) * 0.04,
      w: 0.018 + Math.random() * 0.035,
      h: 0.06 + Math.random() * 0.34
    });
  }

  function drawSkyline() {
    if (!S) return;
    var yaw = S.camYaw, pitch = S.camPitch;
    var cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    if (cp < 0.05) return;
    for (var i = 0; i < SKYLINE.length; i++) {
      var c = SKYLINE[i];
      var dx = Math.sin(c.a), dz = Math.cos(c.a);
      var x1 = dx * cyaw - dz * syaw;
      var z1 = dx * syaw + dz * cyaw;
      if (z1 < 0.1) continue;
      var y2 = -z1 * sp;
      var z2 = z1 * cp;
      var sx = W2 + F * x1 / z2;
      var sy = H2 - F * y2 / z2;
      var wpx = F * c.w / z2;
      var hpx = F * c.h / z2;
      if (sx + wpx < 0 || sx - wpx > W) continue;
      ctx.fillStyle = (i & 1) ? 'rgba(248,251,255,0.95)' : 'rgba(230,243,253,0.95)';
      ctx.fillRect(sx - wpx / 2, sy - hpx, wpx, hpx);
    }
  }

  // ===================== 状态 =====================
  var S = null;
  var input = { thrust: false, chute: false, yaw: 0, pitch: 0, slow: false };
  var drag = { id: null, x0: 0, y0: 0, yaw: 0, pitch: 0 };

  function loadLevel(i) {
    i = clamp(i, 0, LEVELS.length - 1);
    var L = LEVELS[i];
    S = {
      idx: i, L: L,
      state: 'menu',
      x: L.start.x, y: L.start.y, z: L.start.z,
      yaw: L.start.yaw, pitch: L.start.pitch,
      vx: 0, vy: 0, vz: 0, spd: 0,
      timer: 0, fired: false,
      dead: false, won: false, newBest: false,
      shake: 0, flash: 0,
      sq: 0, sqV: 0,        // Q 弹形变弹簧：>0 压扁，<0 拉长
      bend: 0, bendV: 0,    // 惯性弯曲弹簧：转弯时弹体被甩向弯外
      boostT: 0, boostCd: 0, // 超冲：剩余时长 / 冷却
      hook: null, hookE: 1, hookChain: 0, hookMiss: 0, // 抓钩：挂着的锚点 / 能量 0–1 / 松钩连击窗口 / 钩空
      rec: [], _recAcc: 0,   // 本局轨迹录制（幽灵回放用）
      cpGot: (L.cps || []).map(function () { return false; }),
      cpN: 0, style: 0,
      toasts: [],
      cool: { skim: 0, prox: 0, g: 0 },
      parts: [],
      cam: { x: 0, y: 0, z: 0 },
      camYaw: L.start.yaw, camPitch: L.start.pitch
    };
    input.thrust = input.chute = false; input.slow = false; input.yaw = 0; input.pitch = 0;
    drag.id = null; drag.yaw = 0; drag.pitch = 0;
    updateCam();
  }

  function startPlay() {
    $('menu').classList.add('hidden');
    $('result').classList.add('hidden');
    $('levels').classList.add('hidden');
    $('hud').classList.remove('hidden');
    $('pad').classList.remove('hidden');
    $('idleHint').classList.remove('hidden');
    S.state = 'play';
  }

  function toMenu() {
    $('hud').classList.add('hidden');
    $('pad').classList.add('hidden');
    $('idleHint').classList.add('hidden');
    $('result').classList.add('hidden');
    $('levels').classList.add('hidden');
    $('menu').classList.remove('hidden');
    S.state = 'menu';
    input.thrust = input.chute = false; input.slow = false; input.yaw = 0; input.pitch = 0;
  }

  // ===================== 物理 =====================
  function physicsStep(h) {
    var yy = clamp(input.yaw + drag.yaw, -1, 1);
    var pp = clamp(input.pitch + drag.pitch, -1, 1);

    if (S.hook) {
      // 挂着抓钩：绕着锚点摆荡（自己积分速度，不再走机头对齐那套）
      hookStep(h, yy, pp);
    } else {
      S.yaw += yy * YAW_RATE * h;
      S.pitch = clamp(S.pitch + pp * PITCH_RATE * h, -PITCH_MAX, PITCH_MAX);

      var cp = Math.cos(S.pitch), sp = Math.sin(S.pitch);
      var syw = Math.sin(S.yaw), cyw = Math.cos(S.yaw);
      var dx = syw * cp, dy = sp, dz = cyw * cp;

      if (input.thrust) S.spd += THRUST * h;
      if (S.boostT > 0) S.spd += BOOST_THRUST * h;
      var kk = input.chute ? CHUTE : DRAG;
      S.spd *= Math.exp(-kk * h);
      var vmax = S.boostT > 0 ? BOOST_VMAX : VMAX;
      if (S.spd > vmax) S.spd = S.boostT > 0 ? vmax : Math.max(VMAX, S.spd - 60 * h);

      // 速度方向向机头对齐：导弹拐弯快
      var k = 1 - Math.exp(-ALIGN * h);
      S.vx += (dx * S.spd - S.vx) * k;
      S.vy += (dy * S.spd - S.vy) * k;
      S.vz += (dz * S.spd - S.vz) * k;

      S.vy -= GRAV * h;

      S.x += S.vx * h; S.y += S.vy * h; S.z += S.vz * h;
    }

    // 红白 checkpoint 靶：贴近就算吃到
    var cps = S.L.cps;
    if (cps) {
      for (var ci = 0; ci < cps.length; ci++) {
        if (S.cpGot[ci]) continue;
        var cpk = cps[ci];
        var kx = S.x - cpk.x, ky = S.y - cpk.y, kz = S.z - cpk.z;
        if (kx * kx + ky * ky + kz * kz < 2.6 * 2.6) {
          S.cpGot[ci] = true; S.cpN++;
          boom(cpk.x, cpk.y, cpk.z, 14, false);
          if (S.cpN >= cps.length) { S.style += 500; toast('ALL CHECKPOINTS! +500', '#ffd166'); }
          else { S.style += 100; toast('CHECKPOINT ' + S.cpN + '/' + cps.length + ' +100', '#7dffa8'); }
        }
      }
    }

    // 命中目标？
    var tg = S.L.target, pad = 1.2;
    if (S.x > tg.x - pad && S.x < tg.x + tg.w + pad &&
        S.y > tg.y - pad && S.y < tg.y + tg.h + pad &&
        S.z > tg.z - pad && S.z < tg.z + tg.d + pad) { win(); return; }

    // 撞地形？→ 直接爆炸：没到目标就撞墙 = 坠毁
    var bs = S.L.solids;
    for (var i = 0; i < bs.length; i++) {
      if (touchesBox(bs[i])) { die(); return; }
    }

    // 出界？→ 直接爆炸：飞出场地边界也是坠毁
    if (S.x < -20 || S.x > 20 || S.y < -4 || S.y > 24 || S.z < -30) { die(); return; }
  }

  // 碰没碰到盒子（AABB 放大一个导弹半径）：碰到就坠毁
  function touchesBox(b) {
    var R = RADIUS;
    return S.x > b.x - R && S.x < b.x + b.w + R &&
           S.y > b.y - R && S.y < b.y + b.h + R &&
           S.z > b.z - R && S.z < b.z + b.d + R;
  }

  // ===================== 抓钩：钩住表面，绕着锚点甩过去 =====================
  // 射线 × AABB（slab 法）：返回最近命中的 t 与面法线
  function rayBox(ox, oy, oz, dx, dy, dz, b, maxT) {
    var tmin = 0, tmax = maxT, nx = 0, ny = 0, nz = 0;
    if (Math.abs(dx) < 1e-8) { if (ox < b.x || ox > b.x + b.w) return null; }
    else {
      var t1 = (b.x - ox) / dx, t2 = (b.x + b.w - ox) / dx, n = -1;
      if (t1 > t2) { var s1 = t1; t1 = t2; t2 = s1; n = 1; }
      if (t1 > tmin) { tmin = t1; nx = n; ny = 0; nz = 0; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return null;
    }
    if (Math.abs(dy) < 1e-8) { if (oy < b.y || oy > b.y + b.h) return null; }
    else {
      var t3 = (b.y - oy) / dy, t4 = (b.y + b.h - oy) / dy, n2 = -1;
      if (t3 > t4) { var s2 = t3; t3 = t4; t4 = s2; n2 = 1; }
      if (t3 > tmin) { tmin = t3; nx = 0; ny = n2; nz = 0; }
      if (t4 < tmax) tmax = t4;
      if (tmin > tmax) return null;
    }
    if (Math.abs(dz) < 1e-8) { if (oz < b.z || oz > b.z + b.d) return null; }
    else {
      var t5 = (b.z - oz) / dz, t6 = (b.z + b.d - oz) / dz, n3 = -1;
      if (t5 > t6) { var s3 = t5; t5 = t6; t6 = s3; n3 = 1; }
      if (t5 > tmin) { tmin = t5; nx = 0; ny = 0; nz = n3; }
      if (t6 < tmax) tmax = t6;
      if (tmin > tmax) return null;
    }
    return tmin > 0.01 ? { t: tmin, nx: nx, ny: ny, nz: nz } : null;
  }

  // 发射 / 放开抓钩（同一个键切换）
  function fireHook() {
    if (!S || S.state !== 'play' || !S.fired) return false;
    if (S.hook) { releaseHook(); return 'release'; }
    if (S.hookE < 0.25) { S.hookMiss = 0.25; return false; }

    var cp = Math.cos(S.pitch), sp = Math.sin(S.pitch);
    var dx = Math.sin(S.yaw) * cp, dy = sp, dz = Math.cos(S.yaw) * cp;
    var ox = S.x + dx * 1.2, oy = S.y + dy * 1.2, oz = S.z + dz * 1.2;
    var best = null, i, b;
    for (i = 0; i < S.L.solids.length; i++) {
      b = S.L.solids[i];
      var hh = rayBox(ox, oy, oz, dx, dy, dz, b, HOOK_RANGE);
      if (hh && (!best || hh.t < best.t)) best = hh;
    }
    if (!best || best.t < 6) { S.hookMiss = 0.25; return false; }

    // 锚点 = 射线方向上、离表面 HOOK_STANDOFF 的前一点（摆荡的球面不蹭墙）
    var len = best.t + 1.2 - HOOK_STANDOFF;
    var ax = S.x + dx * len, ay = S.y + dy * len, az = S.z + dz * len;

    // 切向：水平、垂直于绳。锚点不在正前方时顺着机头往前；正前方时听左右输入，没按默认向右
    var rx = -dx, rz = -dz;
    var tx = -rz, tz = rx, tl = Math.sqrt(tx * tx + tz * tz);
    var hx = Math.sin(S.yaw), hz = Math.cos(S.yaw);
    var yy = clamp(input.yaw + drag.yaw, -1, 1);
    if (tl < 0.2) {
      tx = hx; tz = hz;
    } else {
      tx /= tl; tz /= tl;
      var dotH = tx * hx + tz * hz;
      if (Math.abs(dotH) < 0.15) {
        var rightx = Math.cos(S.yaw), rightz = -Math.sin(S.yaw);
        var wantRight = yy < -0.1 ? -1 : 1;
        if ((tx * rightx + tz * rightz) * wantRight < 0) { tx = -tx; tz = -tz; }
      } else if (dotH < 0) { tx = -tx; tz = -tz; }
    }

    // 原速保留，把速度掰到切向 —— 「甩」的那一下
    var spd0 = Math.sqrt(S.vx * S.vx + S.vy * S.vy + S.vz * S.vz);
    if (S.spd > spd0) spd0 = S.spd;
    if (spd0 < 6) spd0 = 6;
    S.vx = tx * spd0; S.vy = 0; S.vz = tz * spd0;
    S.spd = spd0;
    S.yaw = Math.atan2(tx, tz);
    S.pitch = 0;
    S.hook = { ax: ax, ay: ay, az: az, nx: best.nx, ny: best.ny, nz: best.nz, len: len, min: Math.min(HOOK_MIN_LEN, len), t: 0 };
    S.hookChain = 0;
    S.sqV -= 4;
    S.shake = Math.max(S.shake, 2.5);
    toast('GRAPPLE!', '#8be9ff');
    return true;
  }

  function releaseHook() {
    var H = S.hook;
    if (!H) return;
    S.hook = null;
    S.hookChain = HOOK_COMBO;
    if (H.t > 0.3) { S.style += 60; toast('GRAPPLE SWING +60', '#8be9ff'); }
    var sp = Math.sqrt(S.vx * S.vx + S.vy * S.vy + S.vz * S.vz);
    if (sp > 0.5) {
      S.yaw = Math.atan2(S.vx, S.vz);
      S.pitch = clamp(Math.asin(clamp(S.vy / sp, -1, 1)), -PITCH_MAX, PITCH_MAX);
      S.spd = sp;
    }
  }

  // 挂着时每步：重力 / 推力 / 转向 / 收绳 / 绳约束
  function hookStep(h, yy, pp) {
    var H = S.hook;
    H.t += h;
    S.hookE -= h / HOOK_MAX_T;
    if (S.hookE <= 0) { S.hookE = 0; releaseHook(); return; }

    // 收绳：长绳先快速套紧，短绳慢慢收 → 绕着锚点转得越来越快
    var reel = H.len > HOOK_TIGHT ? HOOK_REEL_FAST : HOOK_REEL;
    H.len = Math.max(H.min, H.len - reel * h);

    S.vy -= GRAV * h;

    // 推力沿速度方向（切线）加
    var sp0 = Math.sqrt(S.vx * S.vx + S.vy * S.vy + S.vz * S.vz);
    if (sp0 > 0.1) {
      var add = 0;
      if (input.thrust) add += THRUST * 0.9;
      if (S.boostT > 0) add += BOOST_THRUST * 0.35;
      if (add > 0) {
        var ak = add * h / sp0;
        S.vx += S.vx * ak; S.vy += S.vy * ak; S.vz += S.vz * ak;
      }
    }
    var dr = Math.exp(-(input.chute ? CHUTE : DRAG * 0.8) * h);
    S.vx *= dr; S.vy *= dr; S.vz *= dr;

    // 玩家转向：把速度方向扳过去（左右绕世界上轴，上下绕机体右轴）
    if (yy !== 0 || pp !== 0) {
      var vx = S.vx, vy = S.vy, vz = S.vz;
      if (yy !== 0) {
        var a = yy * HOOK_STEER * h, ca = Math.cos(a), sa = Math.sin(a);
        var nx2 = vx * ca + vz * sa, nz2 = -vx * sa + vz * ca;
        vx = nx2; vz = nz2;
      }
      if (pp !== 0) {
        var rx2 = Math.cos(S.yaw), rz2 = -Math.sin(S.yaw);   // 机体右轴
        var b2 = -pp * HOOK_STEER * h, cb = Math.cos(b2), sb = Math.sin(b2);
        var dot = rx2 * vx + rz2 * vz;
        var cx = -rz2 * vy, cy = rz2 * vx - rx2 * vz, cz = rx2 * vy;
        var vx3 = vx * cb + cx * sb + rx2 * dot * (1 - cb);
        var vy3 = vy * cb + cy * sb;
        var vz3 = vz * cb + cz * sb + rz2 * dot * (1 - cb);
        vx = vx3; vy = vy3; vz = vz3;
      }
      S.vx = vx; S.vy = vy; S.vz = vz;
    }

    // 限速
    var sp = Math.sqrt(S.vx * S.vx + S.vy * S.vy + S.vz * S.vz);
    var cap = S.boostT > 0 ? BOOST_VMAX : VMAX;
    if (sp > cap) { var sc = cap / sp; S.vx *= sc; S.vy *= sc; S.vz *= sc; sp = cap; }

    S.x += S.vx * h; S.y += S.vy * h; S.z += S.vz * h;

    // 绳约束：超出绳长就拉回球面、抹掉往外的径向速度 → 绕锚点摆
    var rx = S.x - H.ax, ry = S.y - H.ay, rz = S.z - H.az;
    var d = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
    if (d > H.len) {
      var sf = H.len / d;
      S.x = H.ax + rx * sf; S.y = H.ay + ry * sf; S.z = H.az + rz * sf;
      rx /= d; ry /= d; rz /= d;
      var vr = S.vx * rx + S.vy * ry + S.vz * rz;
      if (vr > 0) { S.vx -= rx * vr; S.vy -= ry * vr; S.vz -= rz * vr; }
    }

    // 机头跟着速度转
    sp = Math.sqrt(S.vx * S.vx + S.vy * S.vy + S.vz * S.vz);
    if (sp > 0.5) {
      S.yaw = Math.atan2(S.vx, S.vz);
      S.pitch = clamp(Math.asin(clamp(S.vy / sp, -1, 1)), -PITCH_MAX, PITCH_MAX);
    }
    S.spd = sp;
  }

  function toast(txt, col) {
    S.toasts.push({ txt: txt, col: col || '#fff', t: 0, life: 1.7 });
    if (S.toasts.length > 6) S.toasts.shift();
  }

  // STYLE 分：贴地、贴墙、高 G 转弯 —— 原版 HUD 里的加分项
  function updateStyle(dt) {
    var c = S.cool;
    c.skim -= dt; c.prox -= dt; c.g -= dt;
    if (S.state !== 'play' || !S.fired || S.dead || S.won) return;
    var yy = clamp(input.yaw + drag.yaw, -1, 1);
    var pp = clamp(input.pitch + drag.pitch, -1, 1);
    var g = S.spd * (Math.abs(yy) * YAW_RATE + Math.abs(pp) * PITCH_RATE) / 25;
    if (g >= 3.5 && c.g <= 0) {
      c.g = 1.0;
      S.style += 40;
      toast(g.toFixed(1) + 'G PULL +40', '#ffb3f0');
    }
    if (S.y < 2.9 && S.spd > 14 && c.skim <= 0) {
      c.skim = 1.0;
      S.style += 25;
      toast('GROUND SKIM +25', '#8fe3ff');
    }
    if (S.spd > 14 && c.prox <= 0) {
      var ss = S.L.solids, dmin = 1e9;
      for (var i = 0; i < ss.length; i++) {
        var b = ss[i];
        if (S.y < b.y - 0.3 || S.y > b.y + b.h + 0.3) continue;
        var ddx = Math.max(b.x - S.x, 0, S.x - (b.x + b.w));
        var ddz = Math.max(b.z - S.z, 0, S.z - (b.z + b.d));
        var dd = Math.sqrt(ddx * ddx + ddz * ddz);
        if (dd < dmin) dmin = dd;
      }
      if (dmin > 0.05 && dmin < 1.6) {
        c.prox = 1.2;
        S.style += 30;
        toast('PROXIMITY FLIGHT +30', '#ffe08a');
      }
    }
  }

  function boom(x, y, z, n, big) {
    var cols = ['#ffd166', '#ff7b32', '#ff4030', '#f4f7ff', '#8fa3bd'];
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283;
      var u = Math.random() * 2 - 1;
      var r = Math.sqrt(Math.max(0, 1 - u * u));
      var sp = 8 + Math.random() * (big ? 34 : 20);
      S.parts.push({
        x: x, y: y, z: z,
        vx: Math.cos(a) * r * sp, vy: u * sp + 4, vz: Math.sin(a) * r * sp,
        life: 0.35 + Math.random() * 0.8,
        c: cols[(Math.random() * cols.length) | 0],
        s: 0.25 + Math.random() * 0.3
      });
    }
  }

  function win() {
    if (S.won || S.dead) return;
    S.won = true;
    var t = S.L.target;
    boom(t.x + t.w / 2, t.y + t.h / 2, t.z + t.d / 2, 60, true);
    S.shake = 14; S.flash = 1;
    S.newBest = false;
    if (!bests[S.idx] || S.timer < bests[S.idx]) {
      bests[S.idx] = S.timer;
      S.newBest = true;
      try { localStorage.setItem(STORE, JSON.stringify(bests)); } catch (e) {}
      // 新纪录 → 这条轨迹存成幽灵，下次跑时陪跑
      if (S.rec.length > 1) {
        ghosts[S.idx] = { t: +S.timer.toFixed(3), p: S.rec.slice() };
        try { localStorage.setItem(GHOST_STORE, JSON.stringify(ghosts)); } catch (e) {}
      }
    }
    if (S.hookChain > 0) { S.style += HOOK_COMBO_PTS; toast('GRAPPLE INTO A HIT +' + HOOK_COMBO_PTS, '#ffd166'); }
    S.state = 'win';
    showResult(true);
  }

  function die() {
    if (S.dead || S.won) return;
    S.dead = true;
    boom(S.x, S.y, S.z, 44, false);
    S.shake = 12; S.flash = 0.8;
    S.state = 'dead';
    showResult(false);
  }

  // ===================== 界面 =====================
  function showResult(ok) {
    var rt = $('resTitle');
    rt.textContent = ok ? '命中！' : '坠毁';
    rt.className = ok ? '' : 'bad';

    $('resTime').textContent = ok ? S.timer.toFixed(2) + 's' : '—';
    $('resStyle').textContent = ok ? 'STYLE ' + Math.floor(S.style) : '';

    var rb = $('resBest');
    rb.className = '';
    if (ok) {
      if (S.newBest) { rb.textContent = '新纪录！'; rb.className = 'new'; }
      else if (bests[S.idx]) rb.textContent = '最佳 ' + bests[S.idx].toFixed(2) + 's';
      else rb.textContent = '';
      if (S.idx === BASE_N - 1) rt.textContent = '全部通关！';
    } else {
      rb.textContent = '再来一次吧';
    }

    var hasNext = ok && S.idx < BASE_N - 1;
    $('resNext').style.display = hasNext ? '' : 'none';

    $('result').classList.remove('hidden');
  }

  function buildLevelGrid() {
    var g = $('lvGrid');
    g.innerHTML = '';
    for (var i = 0; i < LEVELS.length; i++) {
      (function (idx) {
        var L = LEVELS[idx];
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'lvbtn';
        var shortName = L.name.replace(/^第\s*\d+\s*关\s*·\s*/, '');
        b.innerHTML = '<b>' + (idx + 1) + '</b><span>' + shortName + '</span><em>' +
          (bests[idx] ? bests[idx].toFixed(2) + 's' : '—') + '</em>';
        b.addEventListener('click', function () {
          $('levels').classList.add('hidden');
          loadLevel(idx);
          startPlay();
        });
        g.appendChild(b);
      })(i);
    }
  }

  function syncHUD() {
    if (!S) return;
    $('lvName').textContent = S.L.name;
    $('hudTime').textContent = S.timer.toFixed(2) + 's';
    $('hudBest').textContent = bests[S.idx] ? '最佳 ' + bests[S.idx].toFixed(2) + 's' + (ghosts[S.idx] ? ' · 幽灵' : '') : '';
    $('hudSpeed').textContent = Math.round(S.spd * 3.6);
    $('hudCp').textContent = S.cpN + '/' + (S.L.cps ? S.L.cps.length : 0);
    $('hudStyle').textContent = Math.floor(S.style);
    var bb = $('btnBoost');
    if (bb) {
      if (S.boostT > 0) { bb.textContent = '冲!'; bb.classList.remove('cd'); }
      else if (S.boostCd > 0) { bb.textContent = Math.ceil(S.boostCd) + ''; bb.classList.add('cd'); }
      else { bb.textContent = '冲'; bb.classList.remove('cd'); }
    }
    var bh = $('btnHook');
    if (bh) {
      if (S.hook) { bh.textContent = '松'; bh.classList.add('down'); bh.classList.remove('cd'); }
      else if (S.hookE < 0.25) { bh.textContent = '…'; bh.classList.add('cd'); bh.classList.remove('down'); }
      else { bh.textContent = '钩'; bh.classList.remove('down'); bh.classList.remove('cd'); }
    }
  }

  // ===================== 输入 =====================
  function holdBtn(el, key) {
    el.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      input[key] = true;
      el.classList.add('down');
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    });
    var up = function () { input[key] = false; el.classList.remove('down'); };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  }

  holdBtn($('btnThrust'), 'thrust');
  holdBtn($('btnChute'), 'chute');
  holdBtn($('btnSlow'), 'slow');

  // 抓钩：点一下甩出去 / 再点一下放开（键盘 F）
  var btnHook = $('btnHook');
  if (btnHook) btnHook.addEventListener('pointerdown', function (e) { e.preventDefault(); fireHook(); });

  // 超冲：点一下（或按 E）→ 0.9 秒强推，之后 4 秒冷却
  function fireBoost() {
    if (!S || S.state !== 'play' || !S.fired) return false;
    if (S.boostT > 0 || S.boostCd > 0) return false;
    S.boostT = BOOST_DUR;
    S.boostCd = BOOST_CD;
    S.sqV -= 7;
    S.shake = Math.max(S.shake, 4);
    toast('SUPER BOOST!', '#ffd166');
    return true;
  }
  var btnBoost = $('btnBoost');
  if (btnBoost) btnBoost.addEventListener('pointerdown', function (e) { e.preventDefault(); fireBoost(); });

  // 屏幕拖拽转向
  cv.addEventListener('pointerdown', function (e) {
    drag.id = e.pointerId;
    drag.x0 = e.clientX; drag.y0 = e.clientY;
    drag.yaw = 0; drag.pitch = 0;
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  });
  cv.addEventListener('pointermove', function (e) {
    if (drag.id !== e.pointerId) return;
    var dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    drag.yaw = clamp(dx / 70, -1, 1);
    drag.pitch = clamp(-dy / 70, -1, 1);
  });
  function endDrag(e) {
    if (drag.id === e.pointerId) { drag.id = null; drag.yaw = 0; drag.pitch = 0; }
  }
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);

  document.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') input.yaw = -1;
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') input.yaw = 1;
    else if (k === 'ArrowUp' || k === 'w' || k === 'W') input.pitch = 1;
    else if (k === 'ArrowDown' || k === 's' || k === 'S') input.pitch = -1;
    else if (k === ' ') { input.thrust = true; e.preventDefault(); }
    else if (k === 'Shift') input.chute = true;
    else if (k === 'e' || k === 'E') fireBoost();
    else if (k === 'q' || k === 'Q') input.slow = true;
    else if (k === 'f' || k === 'F') fireHook();
  });
  document.addEventListener('keyup', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') { if (input.yaw < 0) input.yaw = 0; }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { if (input.yaw > 0) input.yaw = 0; }
    else if (k === 'ArrowUp' || k === 'w' || k === 'W') { if (input.pitch > 0) input.pitch = 0; }
    else if (k === 'ArrowDown' || k === 's' || k === 'S') { if (input.pitch < 0) input.pitch = 0; }
    else if (k === ' ') input.thrust = false;
    else if (k === 'Shift') input.chute = false;
    else if (k === 'q' || k === 'Q') input.slow = false;
  });
  window.addEventListener('blur', function () {
    input.thrust = input.chute = false; input.slow = false; input.yaw = 0; input.pitch = 0;
    drag.id = null; drag.yaw = 0; drag.pitch = 0;
  });
  document.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });

  $('btnStart').addEventListener('click', function () { loadLevel(0); startPlay(); });
  $('btnLevels').addEventListener('click', function () { buildLevelGrid(); $('levels').classList.remove('hidden'); });
  function skinLabel() {
    var b = $('btnSkin');
    if (b) b.textContent = '涂装：' + SKINS[skinIdx].name;
  }
  skinLabel();
  var btnSkin = $('btnSkin');
  if (btnSkin) btnSkin.addEventListener('click', function () {
    skinIdx = (skinIdx + 1) % SKINS.length;
    MM = null;   // 重建网格用新配色
    try { localStorage.setItem('dumbfire3d_skin_v1', String(skinIdx)); } catch (e) {}
    skinLabel();
  });
  // ===================== 涂装工坊（自绘弹身色带）=====================
  var SK_PALETTE = [
    [255, 255, 255], [196, 206, 220], [128, 138, 158], [52, 58, 72],
    [232, 82, 63],   [255, 140, 60],  [255, 208, 80],  [128, 224, 120],
    [60, 190, 140],  [72, 172, 240],  [50, 100, 220],  [112, 82, 226],
    [224, 92, 184],  [255, 150, 172], [255, 216, 168], [18, 18, 22]
  ];
  var SK_SEG_NAMES = ['鼻前', '鼻后', '身前', '身中', '身后', '尾段'];
  var skEditOpen = false;
  var skSel = 'seg2';
  var skUIReady = false;
  function rgbCss(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
  function rgbHex(c) {
    function h(v) { var s = Math.round(v).toString(16); return s.length < 2 ? '0' + s : s; }
    return '#' + h(c[0]) + h(c[1]) + h(c[2]);
  }
  function skPartColor(part) {
    if (part === 'fin') return customSkin.fin;
    if (part === 'cap') return customSkin.cap;
    return customSkin.seg[+part.slice(3)];
  }
  function skSetPartColor(part, col) {
    if (part === 'fin') customSkin.fin = col.slice();
    else if (part === 'cap') customSkin.cap = col.slice();
    else customSkin.seg[+part.slice(3)] = col.slice();
  }
  function buildSkinEditorUI() {
    if (skUIReady) return;
    skUIReady = true;
    var segs = $('skSegs'); var i;
    for (i = 0; i < SK_SEG_N; i++) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'sk-cell';
      b.setAttribute('data-part', 'seg' + i);
      b.title = SK_SEG_NAMES[i];
      segs.appendChild(b);
    }
    var ex = $('skExtras');
    ['fin', 'cap'].forEach(function (p) {
      var b2 = document.createElement('button');
      b2.type = 'button'; b2.className = 'sk-cell sk-wide';
      b2.setAttribute('data-part', p);
      b2.textContent = p === 'fin' ? '尾翼' : '尾盖';
      ex.appendChild(b2);
    });
    var pal = $('skPal');
    SK_PALETTE.forEach(function (c, ci) {
      var pb = document.createElement('button');
      pb.type = 'button'; pb.className = 'sk-sw';
      pb.setAttribute('data-ci', String(ci));
      pb.style.background = rgbCss(c);
      pal.appendChild(pb);
    });
    var pick = document.createElement('input');
    pick.type = 'color'; pick.id = 'skColor'; pick.className = 'sk-sw sk-cpick';
    pick.title = '自己挑颜色';
    pal.appendChild(pick);

    $('skinEdit').addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
      var part = t.getAttribute('data-part');
      if (part) { skSel = part; renderSkinEditor(); return; }
      var ci = t.getAttribute('data-ci');
      if (ci != null) { skinEditApply(SK_PALETTE[+ci]); return; }
    });
    pick.addEventListener('input', function () {
      var v = pick.value || '#ffffff';
      skinEditApply([parseInt(v.slice(1, 3), 16) || 0, parseInt(v.slice(3, 5), 16) || 0, parseInt(v.slice(5, 7), 16) || 0]);
    });
    $('skRand').addEventListener('click', function () { randomSkinEdit(); });
    $('skReset').addEventListener('click', function () { copySkinInto(SKINS[0]); skinEditChanged(); });
    $('skClose').addEventListener('click', closeSkinEdit);
  }
  function renderSkinEditor() {
    var cells = document.querySelectorAll('#skinEdit .sk-cell');
    for (var i = 0; i < cells.length; i++) {
      var p = cells[i].getAttribute('data-part');
      cells[i].style.background = rgbCss(skPartColor(p));
      cells[i].classList.toggle('sel', p === skSel);
    }
    var pick = $('skColor');
    if (pick) pick.value = rgbHex(skPartColor(skSel));
  }
  function skinEditChanged() {
    skinIdx = CUSTOM_IDX;
    MM = null;
    saveCustomSkin();
    try { localStorage.setItem('dumbfire3d_skin_v1', String(skinIdx)); } catch (e) {}
    skinLabel();
    renderSkinEditor();
  }
  function skinEditApply(col) {
    if (!skEditOpen) return;
    skSetPartColor(skSel, col);
    skinEditChanged();
  }
  function randomSkinEdit() {
    function pick1() { return SK_PALETTE[(Math.random() * SK_PALETTE.length) | 0].slice(); }
    var a = pick1(), b2 = pick1();
    for (var i = 0; i < SK_SEG_N; i++) customSkin.seg[i] = (i % 2 === 0 ? a : b2).slice();
    customSkin.fin = pick1();
    customSkin.cap = pick1();
    skinEditChanged();
  }
  function openSkinEdit() {
    buildSkinEditorUI();
    if (skinIdx !== CUSTOM_IDX) {
      copySkinInto(SKINS[skinIdx]); skinIdx = CUSTOM_IDX; MM = null; saveCustomSkin();
      try { localStorage.setItem('dumbfire3d_skin_v1', String(skinIdx)); } catch (e) {}
      skinLabel();
    }
    skEditOpen = true;
    $('skinEdit').classList.remove('hidden');
    renderSkinEditor();
  }
  function closeSkinEdit() {
    skEditOpen = false;
    $('skinEdit').classList.add('hidden');
  }
  var btnSkinEdit = $('btnSkinEdit');
  if (btnSkinEdit) btnSkinEdit.addEventListener('click', openSkinEdit);

  // 旋转的 3D 小预览
  function drawSkinPreview(ts) {
    var c = $('skPrev');
    if (!c) return;
    var g = c.getContext('2d');
    var w = c.width, h = c.height;
    var bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#182644'); bg.addColorStop(0.6, '#0d162b'); bg.addColorStop(1, '#080d1a');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    var M = buildMissileMesh();
    var ang = ts * 0.0009 + 0.5;
    var ca = Math.cos(ang), sa = Math.sin(ang);
    var tilt = 0.30, ct = Math.cos(tilt), st = Math.sin(tilt);
    var pts = new Array(M.pts.length), i;
    for (i = 0; i < M.pts.length; i++) {
      var p = M.pts[i];
      var x1 = p[0] * ca + p[2] * sa;
      var z1 = -p[0] * sa + p[2] * ca;
      pts[i] = [x1, p[1] * ct - z1 * st, p[1] * st + z1 * ct];
    }
    var sc = Math.min(w / 3.4, h / 2.6);
    var d = 5.4;
    var list = [];
    for (i = 0; i < M.faces.length; i++) {
      var f = M.faces[i];
      var a = pts[f.p[0]], b = pts[f.p[1]], cc = pts[f.p[2]], dd = pts[f.p[3]];
      list.push({ f: f, a: a, b: b, c: cc, d: dd, z: (a[2] + b[2] + cc[2] + dd[2]) / 4 });
    }
    list.sort(function (u, v) { return v.z - u.z; });
    for (i = 0; i < list.length; i++) {
      var it = list[i];
      var e1x = it.b[0] - it.a[0], e1y = it.b[1] - it.a[1], e1z = it.b[2] - it.a[2];
      var e2x = it.c[0] - it.a[0], e2y = it.c[1] - it.a[1], e2z = it.c[2] - it.a[2];
      var nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      var lum = 0.56 + 0.44 * Math.abs(nx * 0.25 + ny * 0.62 - nz * 0.74);
      var col = it.f.c;
      g.fillStyle = 'rgb(' + Math.min(255, (col[0] * lum) | 0) + ',' + Math.min(255, (col[1] * lum) | 0) + ',' + Math.min(255, (col[2] * lum) | 0) + ')';
      g.beginPath();
      var q = it.a, pp = d / (d + q[2]); g.moveTo(w / 2 + q[0] * pp * sc, h / 2 - q[1] * pp * sc);
      q = it.b; pp = d / (d + q[2]); g.lineTo(w / 2 + q[0] * pp * sc, h / 2 - q[1] * pp * sc);
      q = it.c; pp = d / (d + q[2]); g.lineTo(w / 2 + q[0] * pp * sc, h / 2 - q[1] * pp * sc);
      q = it.d; pp = d / (d + q[2]); g.lineTo(w / 2 + q[0] * pp * sc, h / 2 - q[1] * pp * sc);
      g.closePath(); g.fill();
      g.strokeStyle = g.fillStyle; g.lineWidth = 1; g.stroke();
    }
  }

  // ===================== 关卡工坊（自制关卡：3 列 × 10 行格子墙）=====================
  var LVEDIT_KEY = 'dumbfire3d_custom_level_v1';
  var LV_COLS = 3, LV_ROWS = 10, LV_ROW0 = 60, LV_STEPZ = 24, LV_LEN = 360;
  var LV_CELLW = 320 / LV_COLS;
  var lvEditOpen = false;
  var editGrid = [];
  for (var lvi = 0; lvi < LV_ROWS; lvi++) editGrid.push([false, false, false]);
  try {
    var lg = JSON.parse(localStorage.getItem(LVEDIT_KEY));
    if (lg && lg.grid && lg.grid.length === LV_ROWS) {
      for (var lgi = 0; lgi < LV_ROWS; lgi++) for (var lgj = 0; lgj < LV_COLS; lgj++) editGrid[lgi][lgj] = !!lg.grid[lgi][lgj];
    }
  } catch (e) {}
  function lvRowTop(i) { return (LV_ROW0 + i * LV_STEPZ) / LV_LEN * 300; }
  function lvRowBot(i) { return (LV_ROW0 + i * LV_STEPZ + LV_STEPZ) / LV_LEN * 300; }
  function lvCount() {
    var n = 0;
    for (var i = 0; i < LV_ROWS; i++) for (var j = 0; j < LV_COLS; j++) if (editGrid[i][j]) n++;
    return n;
  }
  function lvSaveGrid() { try { localStorage.setItem(LVEDIT_KEY, JSON.stringify({ grid: editGrid })); } catch (e) {} }
  function lvRR(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }
  function drawLvMap() {
    var c = $('lvMap');
    if (!c) return;
    var g = c.getContext('2d');
    var w = c.width, h = c.height;
    g.fillStyle = '#0d1528'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(70,110,170,0.18)'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(125,255,168,0.20)'; g.fillRect(0, 0, w, 22);
    g.fillStyle = '#7dffa8'; g.font = '600 12px "Microsoft YaHei", sans-serif';
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText('▲ 起点', 8, 11);
    g.fillStyle = 'rgba(228,62,50,0.42)'; g.fillRect(w / 2 - 28, 272, 56, 24);
    g.fillStyle = '#ffb3a8'; g.textAlign = 'center';
    g.fillText('靶', w / 2, 284);
    for (var i = 0; i < LV_ROWS; i++) {
      var y0 = lvRowTop(i), hh = lvRowBot(i) - lvRowTop(i);
      for (var j = 0; j < LV_COLS; j++) {
        var x0 = j * LV_CELLW;
        g.fillStyle = editGrid[i][j] ? '#e8949e' : 'rgba(120,150,200,0.16)';
        lvRR(g, x0 + 3, y0 + 2, LV_CELLW - 6, hh - 4, 4);
        g.fill();
      }
    }
  }
  function lvCountLabel() {
    var el = $('lvCount');
    if (el) el.textContent = '墙 ' + lvCount() + ' 堵';
  }
  function lvToggle(i, j) {
    if (i < 0 || i >= LV_ROWS || j < 0 || j >= LV_COLS) return;
    editGrid[i][j] = !editGrid[i][j];
    lvSaveGrid();
    drawLvMap();
    lvCountLabel();
  }
  function lvBuildCustomLevel() {
    var obs = [];
    for (var i = 0; i < LV_ROWS; i++) {
      for (var j = 0; j < LV_COLS; j++) {
        if (!editGrid[i][j]) continue;
        obs.push({ x: -15 + j * 10, y: 0, z: LV_ROW0 + i * LV_STEPZ, w: 10, h: 6, d: 6, c: j === 1 ? 'obs2' : 'obs' });
      }
    }
    return {
      name: '第 7 关 · 自制', len: LV_LEN, obs: obs,
      target: { x: -5, y: 0, z: 330, w: 10, h: 8, d: 10 },
      cps: [{ x: 0, y: 9, z: 90 }, { x: 0, y: 9, z: 180 }, { x: 0, y: 9, z: 270 }],
      start: { x: 0, y: 6.5, z: 0, yaw: 0, pitch: 0 }
    };
  }
  var customIdx = -1;
  function lvApply() {
    var L = lvBuildCustomLevel();
    if (customIdx < 0) { customIdx = LEVELS.length; LEVELS.push(L); }
    else LEVELS[customIdx] = L;
    buildLevel(L);
    return customIdx;
  }
  function openLvEdit() {
    lvEditOpen = true;
    $('lvEdit').classList.remove('hidden');
    drawLvMap();
    lvCountLabel();
  }
  function closeLvEdit() {
    lvEditOpen = false;
    $('lvEdit').classList.add('hidden');
  }
  if (lvCount() > 0) lvApply();
  var lvMapEl = $('lvMap');
  if (lvMapEl) lvMapEl.addEventListener('click', function (e) {
    var r = this.getBoundingClientRect();
    var mx = (e.clientX - r.left) / r.width * this.width;
    var my = (e.clientY - r.top) / r.height * this.height;
    for (var i = 0; i < LV_ROWS; i++) {
      if (my < lvRowTop(i) || my >= lvRowBot(i)) continue;
      for (var j = 0; j < LV_COLS; j++) {
        if (mx >= j * LV_CELLW && mx < (j + 1) * LV_CELLW) { lvToggle(i, j); return; }
      }
    }
  });
  var lvEditBtn = $('lvEditBtn');
  if (lvEditBtn) lvEditBtn.addEventListener('click', openLvEdit);
  $('lvBack').addEventListener('click', closeLvEdit);
  $('lvClear').addEventListener('click', function () {
    for (var i = 0; i < LV_ROWS; i++) for (var j = 0; j < LV_COLS; j++) editGrid[i][j] = false;
    lvSaveGrid(); drawLvMap(); lvCountLabel();
  });
  $('lvTest').addEventListener('click', function () {
    var idx = lvApply();
    closeLvEdit();
    $('levels').classList.add('hidden');
    loadLevel(idx);
    startPlay();
  });

  $('lvClose').addEventListener('click', function () { $('levels').classList.add('hidden'); });
  $('btnRestart').addEventListener('click', function () { loadLevel(S.idx); startPlay(); });
  $('btnMenu').addEventListener('click', toMenu);
  $('resRetry').addEventListener('click', function () { loadLevel(S.idx); startPlay(); });
  $('resNext').addEventListener('click', function () {
    if (S.idx < LEVELS.length - 1) { loadLevel(S.idx + 1); startPlay(); }
  });
  var resMenu = $('resMenu');
  if (resMenu) resMenu.addEventListener('click', toMenu);

  // ===================== 相机 =====================
  function updateCam() {
    var cp = Math.cos(S.pitch), sp = Math.sin(S.pitch);
    var syw = Math.sin(S.yaw), cyw = Math.cos(S.yaw);
    var dx = syw * cp, dy = sp, dz = cyw * cp;
    S.cam.x = S.x - dx * CAM_BACK;
    S.cam.y = S.y - dy * CAM_BACK + CAM_UP;
    S.cam.z = S.z - dz * CAM_BACK;
    S.camYaw = S.yaw;
    S.camPitch = S.pitch;
  }

  // ===================== 更新 =====================
  function update(dt) {
    if (!S) return;

    if (S.state === 'play') {
      if (!S.fired) {
        if (input.thrust) {
          S.fired = true;
          $('idleHint').classList.add('hidden');
        }
      }
      if (S.fired) {
        S.timer += dt;   // 计时始终走真实时间：慢动作拿时间换操控
        var pdt = input.slow ? dt * SLOW_FACTOR : dt;
        var steps = Math.max(1, Math.ceil(pdt / 0.008));
        var h = pdt / steps;
        for (var i = 0; i < steps && S.state === 'play'; i++) physicsStep(h);
      }
      if (S.state === 'play') updateStyle(dt);
      // 幽灵轨迹录制：点火后每 ~30ms 记一个点
      if (S.fired) {
        S._recAcc += dt;
        if (S._recAcc >= 0.033) {
          S._recAcc -= 0.033;
          S.rec.push([+S.timer.toFixed(3), +S.x.toFixed(2), +S.y.toFixed(2), +S.z.toFixed(2)]);
          if (S.rec.length > 2400) S.rec.shift();
        }
      }
    }

    // toast 计时
    for (var ti = S.toasts.length - 1; ti >= 0; ti--) {
      var tt = S.toasts[ti];
      tt.t += dt;
      if (tt.t > tt.life) S.toasts.splice(ti, 1);
    }

    // 推进尾迹粒子（机尾冒火星，跟着重力落下）
    if (S.state === 'play' && S.fired && input.thrust) {
      S._trailAcc = (S._trailAcc || 0) + dt;
      while (S._trailAcc > 0.016) {
        S._trailAcc -= 0.016;
        if (S.parts.length < 220) {
          var tcp = Math.cos(S.pitch), tsp2 = Math.sin(S.pitch);
          var tfx = Math.sin(S.yaw) * tcp, tfy = tsp2, tfz = Math.cos(S.yaw) * tcp;
          S.parts.push({
            x: S.x - tfx * 1.35 + (Math.random() - 0.5) * 0.3,
            y: S.y - tfy * 1.35 + (Math.random() - 0.5) * 0.3,
            z: S.z - tfz * 1.35 + (Math.random() - 0.5) * 0.3,
            vx: -tfx * 6 + (Math.random() - 0.5) * 4,
            vy: -tfy * 6 + (Math.random() - 0.5) * 4,
            vz: -tfz * 6 + (Math.random() - 0.5) * 4,
            life: 0.16 + Math.random() * 0.2,
            c: Math.random() < 0.5 ? '#ffd166' : '#ff8a3d',
            s: 0.10 + Math.random() * 0.14
          });
        }
      }
    } else {
      S._trailAcc = 0;
    }

    // 粒子
    for (var p = S.parts.length - 1; p >= 0; p--) {
      var q = S.parts[p];
      q.life -= dt;
      if (q.life <= 0) { S.parts.splice(p, 1); continue; }
      q.vy -= 18 * dt;
      q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    }

    if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 30);
    if (S.boostT > 0) S.boostT = Math.max(0, S.boostT - dt);
    if (S.boostCd > 0) S.boostCd = Math.max(0, S.boostCd - dt);
    if (S.hookE < 1 && !S.hook) S.hookE = Math.min(1, S.hookE + HOOK_RECOVER * dt);
    if (S.hookChain > 0) S.hookChain = Math.max(0, S.hookChain - dt);
    if (S.hookMiss > 0) S.hookMiss = Math.max(0, S.hookMiss - dt);
    if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 2.4);

    // Q 弹形变弹簧：点火被拉长、收油/踩伞回弹
    var sqT = 0;
    if (S.state === 'play') {
      if (input.thrust) sqT -= 0.28;
      if (input.chute) sqT += 0.15;
    }
    S.sqV += (sqT - S.sq) * 70 * dt;
    S.sqV *= Math.exp(-7 * dt);
    S.sq += S.sqV * dt;
    if (S.sq > 0.78) S.sq = 0.78; else if (S.sq < -0.55) S.sq = -0.55;

    // 惯性弯曲弹簧：转弯时弹体像果冻一样甩向弯外，松手再弹回来
    var bendT = 0;
    if (S.state === 'play') bendT = -clamp(input.yaw + drag.yaw, -1, 1) * 0.42;
    S.bendV += (bendT - S.bend) * 110 * dt;
    S.bendV *= Math.exp(-8 * dt);
    S.bend += S.bendV * dt;
    if (S.bend > 0.7) S.bend = 0.7; else if (S.bend < -0.7) S.bend = -0.7;

    updateCam();
  }

  // ===================== 渲染 =====================
  function clipNear(pts) {
    var out = [];
    var n = pts.length;
    for (var i = 0; i < n; i += 3) {
      var j = (i + 3) % n;
      var ax = pts[i], ay = pts[i + 1], az = pts[i + 2];
      var bx = pts[j], by = pts[j + 1], bz = pts[j + 2];
      var ain = az >= NEAR, bin = bz >= NEAR;
      if (ain) out.push(ax, ay, az);
      if (ain !== bin) {
        var t = (NEAR - az) / (bz - az);
        out.push(ax + (bx - ax) * t, ay + (by - ay) * t, NEAR);
      }
    }
    return out;
  }

  function drawStars(yaw, pitch) {
    var cy = Math.cos(yaw), sy = Math.sin(yaw);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);
    for (var i = 0; i < STARS.length; i++) {
      var st = STARS[i];
      var x1 = st.x * cy - st.z * sy;
      var z1 = st.x * sy + st.z * cy;
      var y2 = st.y * cp - z1 * sp;
      var z2 = st.y * sp + z1 * cp;
      if (z2 <= 0.05) continue;
      var sx = W2 + F * x1 / z2;
      var sy2 = H2 - F * y2 / z2;
      if (sx < 0 || sx >= W || sy2 < 0 || sy2 >= H) continue;
      ctx.fillStyle = st.c;
      ctx.fillRect(sx | 0, sy2 | 0, st.s, st.s);
    }
  }

  // Dumbfire 风的青蓝窗格：在立面四边形上按网格画窗
  function drawWindows(it, f) {
    var s = it.scr;
    if (s.length !== 8) return;          // 被近裁剪的面先不画
    if (it.d > 170) return;              // 太远看不清
    var cols = Math.max(1, Math.round(f.u / 3.6));
    var rows = Math.max(1, Math.round(f.w / 3.6));
    if (cols * rows > 140) return;
    // 屏幕面积太小就不画
    var area = Math.abs((s[2] - s[0]) * (s[5] - s[1]) - (s[4] - s[0]) * (s[3] - s[1])) * 0.5
             + Math.abs((s[4] - s[0]) * (s[7] - s[1]) - (s[6] - s[0]) * (s[5] - s[1])) * 0.5;
    if (area < 2600) return;

    var seed = Math.abs(Math.floor(f.cx * 7 + f.cy * 13 + f.cz * 31)) | 0;
    for (var r = 0; r < rows; r++) {
      var v0 = (r + 0.24) / rows, v1 = (r + 0.76) / rows;
      for (var c = 0; c < cols; c++) {
        var hsh = (seed + r * 37 + c * 101) & 15;
        if (hsh === 0 || hsh === 5) continue;     // 稀疏几格没窗
        var u0 = (c + 0.24) / cols, u1 = (c + 0.76) / cols;
        var t0x = s[0] + (s[2] - s[0]) * u0, t0y = s[1] + (s[3] - s[1]) * u0;
        var b0x = s[6] + (s[4] - s[6]) * u0, b0y = s[7] + (s[5] - s[7]) * u0;
        var t1x = s[0] + (s[2] - s[0]) * u1, t1y = s[1] + (s[3] - s[1]) * u1;
        var b1x = s[6] + (s[4] - s[6]) * u1, b1y = s[7] + (s[5] - s[7]) * u1;
        var q1x = t0x + (b0x - t0x) * v0, q1y = t0y + (b0y - t0y) * v0;
        var q2x = t1x + (b1x - t1x) * v0, q2y = t1y + (b1y - t1y) * v0;
        var q3x = t1x + (b1x - t1x) * v1, q3y = t1y + (b1y - t1y) * v1;
        var q4x = t0x + (b0x - t0x) * v1, q4y = t0y + (b0y - t0y) * v1;
        ctx.fillStyle = (hsh & 3) === 0 ? '#a4f2ff' : ((hsh & 3) === 1 ? '#3fb6d6' : '#63d5ee');
        ctx.beginPath();
        ctx.moveTo(q1x, q1y); ctx.lineTo(q2x, q2y);
        ctx.lineTo(q3x, q3y); ctx.lineTo(q4x, q4y);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  function renderScene() {
    var cam = S.cam, yaw = S.camYaw, pitch = S.camPitch;
    var cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);

    drawSkyline();

    var faces = S.L.faces;
    var list = [];
    for (var i = 0; i < faces.length; i++) {
      var fc = faces[i];
      // 这一面朝不朝相机？
      if ((cam.x - fc.cx) * fc.nx + (cam.y - fc.cy) * fc.ny + (cam.z - fc.cz) * fc.nz <= 0) continue;

      var pts = [];
      var zsum = 0, behind = false, infront = false;
      for (var v = 0; v < 4; v++) {
        var vv = fc.v[v];
        var dx = vv[0] - cam.x, dy = vv[1] - cam.y, dz = vv[2] - cam.z;
        var x1 = dx * cyaw - dz * syaw;
        var z1 = dx * syaw + dz * cyaw;
        var y2 = dy * cp - z1 * sp;
        var z2 = dy * sp + z1 * cp;
        pts.push(x1, y2, z2);
        zsum += z2;
        if (z2 < NEAR) behind = true; else infront = true;
      }
      if (!infront) continue;
      var depth = zsum / 4;
      if (depth > FAR) continue;

      if (behind) {
        pts = clipNear(pts);
        if (pts.length < 9) continue;
      }

      var scr = [];
      var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
      for (var k = 0; k < pts.length; k += 3) {
        var px = W2 + F * pts[k] / pts[k + 2];
        var py = H2 - F * pts[k + 1] / pts[k + 2];
        scr.push(px, py);
        if (px < minx) minx = px; if (px > maxx) maxx = px;
        if (py < miny) miny = py; if (py > maxy) maxy = py;
      }
      if (maxx < 0 || minx > W || maxy < 0 || miny > H) continue;

      list.push({ d: depth, scr: scr, fc: fc });
    }

    list.sort(function (a, b) { return b.d - a.d; });

    for (var n = 0; n < list.length; n++) {
      var it = list[n], f = it.fc;
      var t = (it.d - 25) / 250;
      if (t < 0) t = 0; if (t > 0.9) t = 0.9;
      var rr = (f.r + (FOG[0] - f.r) * t) | 0;
      var gg = (f.g + (FOG[1] - f.g) * t) | 0;
      var bb = (f.b + (FOG[2] - f.b) * t) | 0;
      ctx.fillStyle = 'rgb(' + rr + ',' + gg + ',' + bb + ')';
      var s = it.scr;
      ctx.beginPath();
      ctx.moveTo(s[0], s[1]);
      for (var m = 2; m < s.length; m += 2) ctx.lineTo(s[m], s[m + 1]);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 1;
      ctx.stroke();

      if (f.win) drawWindows(it, f);
    }
  }

  // 红白同心圆 checkpoint 靶（没吃到的才画）
  function drawCheckpoints() {
    if (!S || S.state !== 'play' || S.dead) return;
    var cps = S.L.cps;
    if (!cps || !cps.length) return;
    var cam = S.cam;
    var cyaw = Math.cos(S.camYaw), syaw = Math.sin(S.camYaw);
    var cp = Math.cos(S.camPitch), sp = Math.sin(S.camPitch);
    var now = performance.now();
    for (var i = 0; i < cps.length; i++) {
      if (S.cpGot[i]) continue;
      var p = cps[i];
      var dx = p.x - cam.x, dy = p.y - cam.y, dz = p.z - cam.z;
      var x1 = dx * cyaw - dz * syaw;
      var z1 = dx * syaw + dz * cyaw;
      var y2 = dy * cp - z1 * sp;
      var z2 = dy * sp + z1 * cp;
      if (z2 < 1.2) continue;
      var sx = W2 + F * x1 / z2;
      var sy2 = H2 - F * y2 / z2;
      var r = F * 2.3 / z2;
      if (r < 2.5) continue;
      if (sx + r < 0 || sx - r > W || sy2 + r < 0 || sy2 - r > H) continue;
      if (r > 420) r = 420;

      ctx.save();
      ctx.globalAlpha = clamp(1.05 - z2 / FAR, 0.35, 1);
      // 光晕
      var glow = ctx.createRadialGradient(sx, sy2, r * 0.5, sx, sy2, r * 1.45);
      glow.addColorStop(0, 'rgba(255,80,70,0.22)');
      glow.addColorStop(1, 'rgba(255,80,70,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(sx, sy2, r * 1.45, 0, 6.2832); ctx.fill();

      // 同心圆：红-白-红-白-红
      var rings = [[1.00, '#ff4b45'], [0.80, '#f6f9ff'], [0.60, '#ff4b45'], [0.40, '#f6f9ff'], [0.20, '#ff4b45']];
      for (var k = 0; k < rings.length; k++) {
        ctx.fillStyle = rings[k][1];
        ctx.beginPath(); ctx.arc(sx, sy2, r * rings[k][0], 0, 6.2832); ctx.fill();
      }
      // 外圈描边
      ctx.lineWidth = Math.max(1, r * 0.045);
      ctx.strokeStyle = 'rgba(80,12,14,0.65)';
      ctx.beginPath(); ctx.arc(sx, sy2, r, 0, 6.2832); ctx.stroke();

      // 呼吸脉冲圈
      var ph = (now % 1300) / 1300;
      ctx.globalAlpha *= (1 - ph) * 0.75;
      ctx.lineWidth = Math.max(1, r * 0.06);
      ctx.strokeStyle = '#ffe27a';
      ctx.beginPath(); ctx.arc(sx, sy2, r * (0.75 + ph * 0.75), 0, 6.2832); ctx.stroke();
      ctx.restore();
    }
  }

  // ===================== 幽灵回放（上次最佳轨迹，半透明陪跑）=====================
  function ghostSample(g, t) {
    var p = g.p;
    var lo = 0, hi = p.length - 1;
    if (t <= p[0][0]) return p[0];
    if (t >= p[hi][0]) return p[hi];
    while (hi - lo > 1) {
      var mid = (lo + hi) >> 1;
      if (p[mid][0] <= t) lo = mid; else hi = mid;
    }
    var a = p[lo], b = p[hi];
    var k = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
    return [t, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
  }

  function ghostProj(wx, wy, wz) {
    var cam = S.cam;
    var cyaw = Math.cos(S.camYaw), syaw = Math.sin(S.camYaw);
    var cp = Math.cos(S.camPitch), sp = Math.sin(S.camPitch);
    var dx = wx - cam.x, dy = wy - cam.y, dz = wz - cam.z;
    var x1 = dx * cyaw - dz * syaw;
    var z1 = dx * syaw + dz * cyaw;
    var y2 = dy * cp - z1 * sp;
    var z2 = dy * sp + z1 * cp;
    if (z2 < 0.8) return null;
    return [W2 + F * x1 / z2, H2 - F * y2 / z2, z2];
  }

  function drawGhost() {
    if (!S || S.state !== 'play' || S.dead) return;
    var g = ghosts[S.idx];
    if (!g || !g.p || g.p.length < 2) return;
    if (!S.fired || S.timer > g.t) return;     // 没点火、或幽灵已到终点
    var q = ghostSample(g, S.timer);

    ctx.save();
    // 未来 ~0.6 秒的虚线尾迹，看清幽灵往哪飞
    ctx.lineCap = 'round';
    ctx.setLineDash([6, 7]);
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    var started = false;
    for (var k = 0; k <= 10; k++) {
      var tt = Math.min(S.timer + k * 0.06, g.t);
      var v = ghostSample(g, tt);
      var pj = ghostProj(v[1], v[2], v[3]);
      if (!pj) { started = false; continue; }
      if (!started) { ctx.moveTo(pj[0], pj[1]); started = true; } else ctx.lineTo(pj[0], pj[1]);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // 幽灵本体：淡青半透明球 + 深青环
    var h = ghostProj(q[1], q[2], q[3]);
    if (h) {
      var r = clamp(F * 1.15 / h[2], 4, 90);
      var gr = ctx.createRadialGradient(h[0], h[1], r * 0.1, h[0], h[1], r);
      gr.addColorStop(0, 'rgba(200,248,255,0.80)');
      gr.addColorStop(0.55, 'rgba(90,200,255,0.42)');
      gr.addColorStop(1, 'rgba(90,200,255,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(h[0], h[1], r, 0, 6.2832); ctx.fill();
      ctx.lineWidth = Math.max(1, r * 0.12);
      ctx.strokeStyle = 'rgba(30,140,215,0.75)';
      ctx.beginPath(); ctx.arc(h[0], h[1], r * 0.96, 0, 6.2832); ctx.stroke();
    }
    ctx.restore();
  }

  // ===================== 3D 导弹低模（自己造的网格：鼻锥 + 弹身 + 4 片尾翼）=====================
  var MSIZE = 1.25;
  var MM = null;
  function buildMissileMesh() {
    if (MM) return MM;
    var SEG = 14;
    var sk = SKINS[skinIdx];
    var rings = [[0.0, 1.15], [0.20, 0.80], [0.42, 0.50], [0.46, 0.15], [0.46, -0.70], [0.34, -1.00], [0.22, -1.12]];
    var pts = [], faces = [];
    for (var ri = 0; ri < rings.length; ri++) {
      for (var i = 0; i < SEG; i++) {
        var a = i / SEG * 6.2832;
        pts.push([Math.cos(a) * rings[ri][0], Math.sin(a) * rings[ri][0], rings[ri][1]]);
      }
    }
    function quad(a, b, c, d, col) { faces.push({ p: [a, b, c, d], c: col }); }
    for (var ri2 = 0; ri2 < rings.length - 1; ri2++) {
      var col = sk.seg[ri2];
      for (var i2 = 0; i2 < SEG; i2++) {
        var i3 = (i2 + 1) % SEG;
        quad(ri2 * SEG + i2, ri2 * SEG + i3, (ri2 + 1) * SEG + i3, (ri2 + 1) * SEG + i2, col);
      }
    }
    // 尾盖封口（深色圆盘，看上去像喷口）
    var tc = pts.length;
    pts.push([0, -0.02, -1.16]);
    for (var i4 = 0; i4 < SEG; i4++) {
      faces.push({ p: [6 * SEG + i4, 6 * SEG + (i4 + 1) % SEG, tc, tc], c: sk.cap });
    }
    // 4 片尾翼（X 字排）
    for (var wi = 0; wi < 4; wi++) {
      var wa = wi * 1.5708 + 0.7854;
      var cx = Math.cos(wa), cy = Math.sin(wa);
      var b0 = pts.length;
      pts.push([cx * 0.43, cy * 0.43, -0.66]);
      pts.push([cx * 0.98, cy * 0.98, -0.44]);
      pts.push([cx * 0.98, cy * 0.98, -1.13]);
      pts.push([cx * 0.43, cy * 0.43, -1.02]);
      faces.push({ p: [b0, b0 + 1, b0 + 2, b0 + 3], c: sk.fin });
    }
    MM = { pts: pts, faces: faces };
    return MM;
  }

  function drawMissile3D() {
    var M = buildMissileMesh();
    var cam = S.cam;
    var cyaw = Math.cos(S.camYaw), syaw = Math.sin(S.camYaw);
    var cp = Math.cos(S.camPitch), sp = Math.sin(S.camPitch);
    var ys = Math.sin(S.yaw), yc = Math.cos(S.yaw);
    var ps = Math.sin(S.pitch), pc = Math.cos(S.pitch);
    var fx = ys * pc, fy = ps, fz = yc * pc;           // 机头方向
    var rx = yc, ry = 0, rz = -ys;                      // 右
    var ux = -ps * ys, uy = pc, uz = -ps * yc;           // 上

    var sq = clamp(S.sq, -0.5, 0.7);
    var sqx = MSIZE * (1 + sq * 0.5), sqy = MSIZE * (1 - sq * 0.45), sqz = MSIZE;
    var roll = clamp((input.yaw + drag.yaw) * 0.18, -0.35, 0.35) + S.bend * 0.3;
    var rc = Math.cos(roll), rs = Math.sin(roll);

    function toCam(p) {
      var lx = p[0] * sqx, ly = p[1] * sqy, lz = p[2] * sqz;
      var ax = lx * rc - ly * rs, ay = lx * rs + ly * rc;
      var wx = S.x + rx * ax + ux * ay + fx * lz;
      var wy = S.y + ry * ax + uy * ay + fy * lz;
      var wz = S.z + rz * ax + uz * ay + fz * lz;
      var dx = wx - cam.x, dy = wy - cam.y, dz = wz - cam.z;
      var x1 = dx * cyaw - dz * syaw;
      var z1 = dx * syaw + dz * cyaw;
      var y2 = dy * cp - z1 * sp;
      var z2 = dy * sp + z1 * cp;
      return [x1, y2, z2];
    }

    // 尾焰先画（在弹体后面，弹体画上去时把它挡掉一部分）
    if (input.thrust && S.state === 'play') {
      var t0 = toCam([0, 0, -1.05 * MSIZE]);
      if (t0[2] > 0.5) {
        var tsx0 = W2 + F * t0[0] / t0[2];
        var tsy0 = H2 - F * t0[1] / t0[2];
        var tr0 = F * 0.40 / t0[2];
        var fg0 = ctx.createRadialGradient(tsx0, tsy0, 0, tsx0, tsy0, tr0 * (1.05 + Math.random() * 0.25));
        fg0.addColorStop(0, 'rgba(255,246,200,0.95)');
        fg0.addColorStop(0.38, 'rgba(255,150,50,0.72)');
        fg0.addColorStop(1, 'rgba(255,70,30,0)');
        ctx.fillStyle = fg0;
        ctx.beginPath(); ctx.arc(tsx0, tsy0, tr0 * 1.5, 0, 6.2832); ctx.fill();
      }
    }

    var cpts = [], i;
    for (i = 0; i < M.pts.length; i++) cpts.push(toCam(M.pts[i]));

    var list = [];
    for (i = 0; i < M.faces.length; i++) {
      var f = M.faces[i];
      var a = cpts[f.p[0]], b = cpts[f.p[1]], c = cpts[f.p[2]], d = cpts[f.p[3]];
      if (a[2] < NEAR || b[2] < NEAR || c[2] < NEAR || d[2] < NEAR) continue;
      list.push({ f: f, a: a, b: b, c: c, d: d, z: (a[2] + b[2] + c[2] + d[2]) / 4 });
    }
    list.sort(function (p, q) { return q.z - p.z; });

    for (i = 0; i < list.length; i++) {
      var it = list[i];
      var e1x = it.b[0] - it.a[0], e1y = it.b[1] - it.a[1], e1z = it.b[2] - it.a[2];
      var e2x = it.c[0] - it.a[0], e2y = it.c[1] - it.a[1], e2z = it.c[2] - it.a[2];
      var nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      var nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      // 光从相机后上方来（camera 坐标：z 负 = 朝相机）
      var lum = 0.60 + 0.40 * Math.abs(nx * 0.25 + ny * 0.62 - nz * 0.74);
      var cc = it.f.c;
      var rr = Math.min(255, (cc[0] * lum) | 0), gg = Math.min(255, (cc[1] * lum) | 0), bb = Math.min(255, (cc[2] * lum) | 0);
      var s = it.a, s2 = it.b, s3 = it.c, s4 = it.d;
      ctx.fillStyle = 'rgb(' + rr + ',' + gg + ',' + bb + ')';
      ctx.beginPath();
      ctx.moveTo(W2 + F * s[0] / s[2], H2 - F * s[1] / s[2]);
      ctx.lineTo(W2 + F * s2[0] / s2[2], H2 - F * s2[1] / s2[2]);
      ctx.lineTo(W2 + F * s3[0] / s3[2], H2 - F * s3[1] / s3[2]);
      ctx.lineTo(W2 + F * s4[0] / s4[2], H2 - F * s4[1] / s4[2]);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

  }

  function drawMissile() {
    var cam = S.cam;
    var cyaw = Math.cos(S.camYaw), syaw = Math.sin(S.camYaw);
    var cp = Math.cos(S.camPitch), sp = Math.sin(S.camPitch);
    var dx = S.x - cam.x, dy = S.y - cam.y, dz = S.z - cam.z;
    var x1 = dx * cyaw - dz * syaw;
    var z1 = dx * syaw + dz * cyaw;
    var y2 = dy * cp - z1 * sp;
    var z2 = dy * sp + z1 * cp;
    if (z2 < 0.2) return;
    var sx = W2 + F * x1 / z2;
    var sy2 = H2 - F * y2 / z2;
    var k = F / z2 * 1.5;                 // 放大 1.5 倍，导弹才看得清

    // Q 弹形变：sq>0 压扁（横向宽、纵向短），sq<0 拉长
    var sq = clamp(S.sq, -0.5, 0.7);
    var xs = 1 + sq * 0.5, ys = 1 - sq * 0.45;
    // 转向时整颗导弹歪一点（带惯性弹簧：转弯被甩出去，松手弹回来）
    var tilt = clamp((input.yaw + drag.yaw) * 0.22, -0.4, 0.4) + S.bend * 0.35;

    ctx.save();
    ctx.translate(sx, sy2);
    ctx.transform(1, 0, S.bend * 0.8, 1, 0, 0);   // 惯性剪切：弹头甩向弯外
    ctx.rotate(tilt);
    ctx.scale(xs, ys);

    // ---- 尾焰（画在弹体后面，往下喷）----
    if (input.thrust && S.state === 'play') {
      var fl = (1.0 + Math.random() * 1.1) * k * 0.8;
      var fg = ctx.createLinearGradient(0, 0.34 * k, 0, 0.34 * k + fl);
      fg.addColorStop(0, 'rgba(255,230,140,0.95)');
      fg.addColorStop(0.45, 'rgba(255,125,45,0.75)');
      fg.addColorStop(1, 'rgba(255,60,30,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-0.30 * k, 0.34 * k);
      ctx.lineTo(0.30 * k, 0.34 * k);
      ctx.lineTo(0, 0.34 * k + fl);
      ctx.closePath();
      ctx.fill();
    }

    // ---- 尾翼（三片，从追尾角度看：左右 + 下）----
    ctx.fillStyle = '#b9c7dc';
    ctx.beginPath();                       // 左翼
    ctx.moveTo(-0.42 * k, -0.02 * k);
    ctx.lineTo(-0.88 * k, 0.30 * k);
    ctx.lineTo(-0.38 * k, 0.42 * k);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();                       // 右翼
    ctx.moveTo(0.42 * k, -0.02 * k);
    ctx.lineTo(0.88 * k, 0.30 * k);
    ctx.lineTo(0.38 * k, 0.42 * k);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();                       // 下翼
    ctx.moveTo(-0.16 * k, 0.30 * k);
    ctx.lineTo(0.16 * k, 0.30 * k);
    ctx.lineTo(0, 0.78 * k);
    ctx.closePath(); ctx.fill();

    // ---- 弹体：圆滚滚的胶囊 + 高光 ----
    var bg = ctx.createLinearGradient(-0.55 * k, 0, 0.55 * k, 0);
    bg.addColorStop(0, '#8ea2bd');
    bg.addColorStop(0.35, '#f4f9ff');
    bg.addColorStop(0.7, '#dbe6f5');
    bg.addColorStop(1, '#7e93ad');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(0, -0.02 * k, 0.55 * k, 0.80 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(1, 0.045 * k);
    ctx.strokeStyle = 'rgba(18,28,48,0.55)';
    ctx.stroke();

    // 高光（果冻的亮面）
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(-0.17 * k, -0.28 * k, 0.13 * k, 0.30 * k, -0.28, 0, Math.PI * 2);
    ctx.fill();

    // 弹头红点（正面看就是那个红色尖头）
    ctx.fillStyle = '#e8523f';
    ctx.beginPath();
    ctx.ellipse(0, -0.50 * k, 0.24 * k, 0.20 * k, 0, 0, Math.PI * 2);
    ctx.fill();

    // ---- 尾喷口 ----
    ctx.fillStyle = '#26324a';
    ctx.beginPath();
    ctx.arc(0, 0.44 * k, 0.26 * k, 0, 6.3);
    ctx.fill();
    ctx.fillStyle = input.thrust ? '#ffd166' : '#ff5b4d';
    ctx.beginPath();
    ctx.arc(0, 0.44 * k, 0.15 * k, 0, 6.3);
    ctx.fill();

    ctx.restore();
  }

  // 抓钩绳：锚点 → 导弹（松的时候垂一点）
  function projCam(wx, wy, wz, minZ) {
    var cam = S.cam;
    var cyaw = Math.cos(S.camYaw), syaw = Math.sin(S.camYaw);
    var cp = Math.cos(S.camPitch), sp = Math.sin(S.camPitch);
    var dx = wx - cam.x, dy = wy - cam.y, dz = wz - cam.z;
    var x1 = dx * cyaw - dz * syaw;
    var z1 = dx * syaw + dz * cyaw;
    var y2 = dy * cp - z1 * sp;
    var z2 = dy * sp + z1 * cp;
    if (z2 < minZ) z2 = minZ;
    return [W2 + F * x1 / z2, H2 - F * y2 / z2, z2];
  }

  function drawHookRope() {
    var H = S && S.hook;
    if (!H || S.state !== 'play' || S.dead) return;
    var a = projCam(H.ax, H.ay, H.az, 0.5);
    var m = projCam(S.x, S.y, S.z, 0.5);
    var rx = S.x - H.ax, ry = S.y - H.ay, rz = S.z - H.az;
    var d = Math.sqrt(rx * rx + ry * ry + rz * rz);
    var slack = Math.max(0, H.len - d);
    var mx = (a[0] + m[0]) / 2, my = (a[1] + m[1]) / 2 + slack * 5;
    var w = clamp(150 / Math.max(4, m[2]), 2, 9);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(14,30,52,0.55)';
    ctx.lineWidth = w + 2.5;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(mx, my, m[0], m[1]); ctx.stroke();
    var g = ctx.createLinearGradient(a[0], a[1], m[0], m[1]);
    g.addColorStop(0, '#e6fbff'); g.addColorStop(0.5, '#7fe3ff'); g.addColorStop(1, '#3fb8ff');
    ctx.strokeStyle = g;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(mx, my, m[0], m[1]); ctx.stroke();
    // 锚点：钩子圆点 + 光晕
    var ar = clamp(F * 0.35 / a[2], 3, 18);
    ctx.fillStyle = 'rgba(140,235,255,0.28)';
    ctx.beginPath(); ctx.arc(a[0], a[1], ar * 2.4, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#eafcff';
    ctx.beginPath(); ctx.arc(a[0], a[1], ar, 0, 6.2832); ctx.fill();
    ctx.lineWidth = Math.max(1, ar * 0.4);
    ctx.strokeStyle = '#2196c8';
    ctx.stroke();
    ctx.restore();
  }

  function drawParticles() {
    var cam = S.cam;
    var cyaw = Math.cos(S.camYaw), syaw = Math.sin(S.camYaw);
    var cp = Math.cos(S.camPitch), sp = Math.sin(S.camPitch);
    var ps = S.parts;
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      var dx = p.x - cam.x, dy = p.y - cam.y, dz = p.z - cam.z;
      var x1 = dx * cyaw - dz * syaw;
      var z1 = dx * syaw + dz * cyaw;
      var y2 = dy * cp - z1 * sp;
      var z2 = dy * sp + z1 * cp;
      if (z2 < 0.2) continue;
      var sx = W2 + F * x1 / z2;
      var sy2 = H2 - F * y2 / z2;
      var sz = F / z2 * p.s;
      if (sz < 1) sz = 1; if (sz > 7) sz = 7;
      ctx.globalAlpha = Math.min(1, p.life * 2.2);
      ctx.fillStyle = p.c;
      ctx.fillRect(sx - sz / 2, sy2 - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  // Dumbfire 风的彩虹光晕：画面四周一圈淡彩
  var haloGrad = null;
  function drawHalo() {
    if (!haloGrad) {
      var r0 = Math.min(W, H) * 0.30;
      var r1 = Math.sqrt(W2 * W2 + H2 * H2);
      haloGrad = ctx.createRadialGradient(W2, H2, r0, W2, H2, r1);
      haloGrad.addColorStop(0, 'rgba(255,255,255,0)');
      haloGrad.addColorStop(0.50, 'rgba(120,255,190,0.05)');
      haloGrad.addColorStop(0.68, 'rgba(100,210,255,0.13)');
      haloGrad.addColorStop(0.84, 'rgba(190,130,255,0.20)');
      haloGrad.addColorStop(1, 'rgba(255,110,190,0.36)');
    }
    ctx.fillStyle = haloGrad;
    ctx.fillRect(0, 0, W, H);
  }

  // STYLE 加分提示：画布中上部弹出，飘一下淡出（最新的在最上面）
  function drawToasts() {
    if (!S || !S.toasts.length) return;
    var fs = Math.round(clamp(W * 0.026, 16, 30));
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 ' + fs + 'px "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
    ctx.lineJoin = 'round';
    var y0 = H * 0.30;
    for (var j = 0; j < S.toasts.length; j++) {
      var i = S.toasts.length - 1 - j;
      var tt = S.toasts[i];
      var k = tt.t / tt.life;                     // 0→1
      var a = k < 0.1 ? k / 0.1 : (k > 0.65 ? Math.max(0, (1 - k) / 0.35) : 1);
      if (a <= 0) continue;
      var pop = k < 0.16 ? 1 + (0.16 - k) * 2.2 : 1;
      ctx.save();
      ctx.globalAlpha = Math.min(1, a);
      ctx.translate(W2, y0 + j * fs * 1.55);
      ctx.scale(pop, pop);
      ctx.lineWidth = Math.max(3, fs * 0.18);
      ctx.strokeStyle = 'rgba(6,10,20,0.72)';
      ctx.strokeText(tt.txt, 0, 0);
      ctx.fillStyle = tt.col;
      ctx.fillText(tt.txt, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  function render() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!S) { ctx.fillStyle = '#05080f'; ctx.fillRect(0, 0, W, H); return; }

    var shx = 0, shy = 0;
    if (S.shake > 0.3) {
      shx = (Math.random() - 0.5) * S.shake;
      shy = (Math.random() - 0.5) * S.shake;
    }
    ctx.save();
    ctx.translate(shx, shy);

    ctx.fillStyle = bgGrad || '#0a1020';
    ctx.fillRect(-20, -20, W + 40, H + 40);

    renderScene();
    drawCheckpoints();
    drawGhost();
    if (S.state === 'play' && !S.dead) drawHookRope();

    if (S.state === 'play' && !S.dead) drawMissile3D();
    drawParticles();
    drawHalo();

    if (S.flash > 0) {
      ctx.fillStyle = 'rgba(255,235,195,' + (S.flash * 0.45).toFixed(3) + ')';
      ctx.fillRect(-20, -20, W + 40, H + 40);
    }

    ctx.restore();
    drawSlowFx();
    drawToasts();
  }

  // 慢动作滤镜：屏幕边缘泛蓝 + 底部 SLOW-MO 字
  function drawSlowFx() {
    if (!S || S.state !== 'play' || !input.slow) return;
    ctx.save();
    var rg = ctx.createRadialGradient(W2, H2, Math.min(W, H) * 0.30, W2, H2, Math.max(W, H) * 0.62);
    rg.addColorStop(0, 'rgba(110,190,255,0)');
    rg.addColorStop(1, 'rgba(80,160,255,0.30)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
    var fs = Math.round(clamp(W * 0.020, 12, 20));
    ctx.font = '900 ' + fs + 'px Consolas, "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(190,235,255,0.92)';
    ctx.fillText('S L O W - M O', W2, H - Math.round(clamp(H * 0.14, 34, 110)));
    ctx.restore();
  }

  // ===================== 主循环 =====================
  var lastT = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!lastT) lastT = ts;
    var dt = (ts - lastT) / 1000;
    lastT = ts;
    if (dt > 0.1) dt = 0.1;
    update(dt);
    render();
    syncHUD();
    if (skEditOpen) drawSkinPreview(ts);
  }

  // ===================== 启动 =====================
  loadLevel(0);
  S.state = 'menu';
  requestAnimationFrame(loop);

  // 调试 / 测试接口
  window.__df3 = {
    level: function (i) { loadLevel(i); startPlay(); },
    menu: function () { toMenu(); },
    state: function () {
      return S ? {
        idx: S.idx, state: S.state,
        x: S.x, y: S.y, z: S.z, yaw: S.yaw, pitch: S.pitch,
        vx: S.vx, vy: S.vy, vz: S.vz, spd: S.spd, sq: S.sq,
        timer: S.timer, fired: S.fired, dead: S.dead, won: S.won,
        style: Math.floor(S.style), cpN: S.cpN,
        cpTotal: S.L.cps ? S.L.cps.length : 0,
        toasts: S.toasts.length,
        lastToast: S.toasts.length ? S.toasts[S.toasts.length - 1].txt : '',
        boostT: S.boostT, boostCd: S.boostCd,
        slow: input.slow,
        hook: S.hook ? { t: +S.hook.t.toFixed(2), len: +S.hook.len.toFixed(2), ax: S.hook.ax, ay: S.hook.ay, az: S.hook.az } : null,
        hookE: S.hookE, hookChain: S.hookChain,
        rec: S.rec.length
      } : null;
    },
    set: function (k, v) {
      if (k === 'yaw' || k === 'pitch') input[k] = +v;
      else input[k] = !!v;
    },
    target: function () { return S ? S.L.target : null; },
    cps: function () { return S ? (S.L.cps || []) : []; },
    cpGot: function () { return S ? S.cpGot : []; },
    boost: fireBoost,
    hook: fireHook,
    ghost: function () {
      var g = S ? ghosts[S.idx] : null;
      return g ? { has: true, t: g.t, n: g.p.length } : { has: false };
    },
    skin: function (i) {
      if (i == null) return { idx: skinIdx, name: SKINS[skinIdx].name, count: SKINS.length };
      skinIdx = ((i % SKINS.length) + SKINS.length) % SKINS.length;
      MM = null;
      try { localStorage.setItem('dumbfire3d_skin_v1', String(skinIdx)); } catch (e) {}
      skinLabel();
      return skinIdx;
    },
    skinEdit: function () {
      return {
        open: skEditOpen, sel: skSel,
        seg: customSkin.seg.map(function (c) { return c.join(','); }),
        fin: customSkin.fin.join(','), cap: customSkin.cap.join(','),
        palette: SK_PALETTE.length, customIdx: CUSTOM_IDX
      };
    },
    lvEdit: function () {
      return {
        open: lvEditOpen, count: lvCount(), customIdx: customIdx, total: LEVELS.length,
        grid: editGrid.map(function (r) { return r.map(function (v) { return v ? 1 : 0; }); })
      };
    },
    lvToggle: function (i, j) { lvToggle(i, j); return lvCount(); }
  };
})();
