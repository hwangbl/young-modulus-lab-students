(function (global) {
  'use strict';

  // This exercise has its own state and never writes into real laboratory data.
  var VERSION = 'adjustment-practice-20261201-components-v4';
  var serial = 0, eyepieceSerial = 0;
  var DEG = Math.PI / 180;
  var PX_PER_MM = 6;
  var PARAMS = {
    platformHeight: [-8, 8, .1, '平台高度差', 'mm', 0],
    columnOffset: [-4, 4, .1, '下夹头横向偏心', 'mm', 0],
    mirrorPitch: [-4, 4, .05, '光杠杆镜面俯仰', '°', 2],
    telescopeHeight: [-40, 40, .5, '望远镜高度差', 'mm', 3],
    telescopeYaw: [-3, 3, .05, '望远镜水平转角', '°', 3],
    telescopePitch: [-3, 3, .05, '望远镜俯仰', '°', 3],
    baseShift: [-40, 40, .5, '望远镜与支架左右移动', 'mm', 3],
    rulerHeight: [-60, 60, .5, '标尺高度', 'mm', 3],
    eyepiece: [0, 100, 1, '目镜调焦', '', 4],
    objectiveFocus: [0, 100, .2, '物镜调焦', '', 5],
    crosshairRoll: [-8, 8, .1, '叉丝水平微调', '°', 6],
    eyeX: [-1, 1, .05, '眼位左右移动', '', 6],
    eyeY: [-1, 1, .05, '眼位上下移动', '', 6]
  };
  var STEPS = [
    ['预载与平台', '先确认总质量 2 kg 预载，使金属丝伸直。微调平台，保证下夹头在孔中自由移动，顶面与平台基本等高。', 'lever'],
    ['放置光杠杆', '将两前足轻放在固定平台上，后足落在金属丝下夹头的端面。前两足连线就是光杠杆的转轴。', 'lever'],
    ['镜面竖直', '转动圆镜的侧轴，使镜面近似竖直；随后固定侧轴。加减载时，整套光杠杆仍随后足一起转动。', 'lever'],
    ['等高与粗调', '升降望远镜，使物镜与圆镜中心基本等高；利用顶部准星找正方向，再调俯仰，让标尺像进入视场。', 'telescope'],
    ['目镜调焦', '先转动黑色目镜，使固定叉丝清晰。此时可以暂时不管标尺像是否清楚。', 'telescope'],
    ['物镜调焦', '保持目镜不动，转动调焦手轮，使标尺像清晰。物镜调焦改变像面位置，不改变金属丝伸长。', 'telescope'],
    ['检查并消除视差', '左右或上下移动眼睛。若标尺像相对固定叉丝移动，继续微调物镜；叉丝应保持水平。', 'telescope'],
    ['加减载读数', '调节已经锁定。逐级加卸载，等待稳定后读取水平叉丝对应的刻度；总质量 10 kg 只换向，不读数。', 'overall']
  ];
  var SEQUENCE = [];
  for (var mass = 2; mass <= 9; mass++) SEQUENCE.push({ mass: mass, direction: 'up', label: '加载' });
  SEQUENCE.push({ mass: 10, direction: 'turn', label: '换向' });
  for (mass = 9; mass >= 2; mass--) SEQUENCE.push({ mass: mass, direction: 'down', label: '减载' });
  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function finite(value, fallback) { return Number.isFinite(Number(value)) ? Number(value) : fallback; }
  function escape(text) { return String(text).replace(/[&<>"']/g, function (s) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[s]; }); }
  function initial() {
    return {
      step: 0, maxStep: 0, preloaded: false, seqIndex: 0, settled: true, done: false,
      entry: '', note: '', recorded: false, records: { up: {}, down: {} },
      eyeRange: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
      adjustment: { platformHeight: 5.5, columnOffset: 4, leverPlaced: false,
        mirrorPitch: 2.1, telescopeHeight: 24, telescopeYaw: 1.4, telescopePitch: -1.1,
        baseShift: 22, rulerHeight: -24, eyepiece: 18, objectiveFocus: 27,
        crosshairRoll: 3.5, eyeX: 0, eyeY: 0 }
    };
  }
  function physics(m) {
    m = clamp(finite(m, 2), 2, 10);
    var L = .8, D = 1.5, b = .07, d = .0006, Y = 200e9, g = 9.79;
    var area = Math.PI * d * d / 4;
    var extensionM = (m - 2) * g * L / (Y * area);
    return { mass: m, L: L, D: D, b: b, d: d, Y: Y, g: g, area: area,
      extensionMM: extensionM * 1000, deltaMM: 2 * D * extensionM / b * 1000,
      idealReadingMM: 20 + 2 * D * extensionM / b * 1000, theta: extensionM / b };
  }
  function normalized(values) {
    var out = {}, source = values || {}, defaults = initial().adjustment;
    Object.keys(PARAMS).forEach(function (key) {
      out[key] = clamp(finite(source[key], defaults[key]), PARAMS[key][0], PARAMS[key][1]);
    });
    out.leverPlaced = !!source.leverPlaced;
    return out;
  }
  function evaluate(state) {
    state = state || initial();
    var a = normalized(state.adjustment), q = SEQUENCE[clamp(Math.floor(finite(state.seqIndex, 0)), 0, 16)];
    var p = physics(state.step === 7 ? q.mass : 2);
    var initialLeverAngle = Math.asin(a.platformHeight / 70);
    var initialMirrorAngle = initialLeverAngle + a.mirrorPitch * DEG;
    var mirrorHeightMM = a.platformHeight + 52 * (Math.cos(initialLeverAngle) - 1) - 20 * Math.sin(initialLeverAngle);
    var heightError = a.telescopeHeight - mirrorHeightMM;
    // Signed direction error at the mirror plane, in millimetres. A lateral
    // translation can be compensated by aiming, just as on the real apparatus.
    var horizontalMiss = a.baseShift + 39 * (1 / Math.cos(a.telescopeYaw * DEG) - 1) - 1650 * Math.tan(a.telescopeYaw * DEG);
    var verticalMiss = heightError + 1590 * Math.tan(a.telescopePitch * DEG);
    var reticleBlur = Math.abs(a.eyepiece - 50) * .11;
    var imageBlur = Math.abs(a.objectiveFocus - 65) * .105;
    // Defocus and parallax share the same image-plane error. Eye motion moves
    // only the ruler image; the reticle remains fixed in the eyepiece.
    var parallaxMM = (a.objectiveFocus - 65) * .075;
    var imageX = 190 + horizontalMiss * 3.5 + a.eyeX * parallaxMM * PX_PER_MM;
    // A coarse pitch error shifts the aiming point and the reflected image.
    // Telescope and ruler rise on their common carrier, so that common height
    // primarily changes visibility rather than the graduation's zero reading.
    var zeroOffsetMM = 1590 * Math.tan(a.telescopePitch * DEG)
      + 1500 * Math.tan(2 * initialMirrorAngle + a.telescopePitch * DEG) - a.rulerHeight;
    var readingMM = p.idealReadingMM + zeroOffsetMM + a.eyeY * parallaxMM
      - Math.tan(a.crosshairRoll * DEG) * (imageX - 190) / PX_PER_MM;
    var range = state.eyeRange || {}, tested = (finite(range.maxX, 0) - finite(range.minX, 0) >= 1.2)
      || (finite(range.maxY, 0) - finite(range.minY, 0) >= 1.2);
    var platformReady = !!state.preloaded && Math.abs(a.platformHeight) <= .5 && Math.abs(a.columnOffset) <= 1;
    var mirrorReady = platformReady && a.leverPlaced && Math.abs(initialMirrorAngle / DEG) <= .25;
    var coarseReady = mirrorReady && Math.abs(heightError) <= 3 && Math.abs(horizontalMiss) <= 8
      && Math.abs(verticalMiss) <= 8 && Math.abs(a.telescopePitch) <= .3;
    var eyeReady = reticleBlur <= .45;
    var objectiveReady = imageBlur <= .36;
    var noParallax = Math.abs(parallaxMM) <= .06;
    var horizontalReticle = Math.abs(a.crosshairRoll) <= .5;
    var visible = !!state.preloaded && a.leverPlaced && Math.hypot(horizontalMiss, verticalMiss) < 31
      && Math.abs(zeroOffsetMM) < 145;
    var gates = [platformReady, platformReady && a.leverPlaced, mirrorReady, coarseReady,
      coarseReady && eyeReady, coarseReady && eyeReady && objectiveReady,
      coarseReady && eyeReady && objectiveReady && noParallax && horizontalReticle && tested, false];
    var issue = !state.preloaded ? '先核对 2 kg 预载。' : !platformReady ? '先调平平台，并让下夹头处于孔的中央。'
      : !a.leverPlaced ? '请放置光杠杆，建立三足接触。' : !mirrorReady ? '镜面尚未竖直。'
      : !coarseReady ? '调整等高和方向，使标尺像进入视场。' : !eyeReady ? '固定叉丝还不清楚，先调目镜。'
      : !objectiveReady ? '标尺像仍模糊，继续调物镜。' : !noParallax ? '移动眼睛仍会产生视差，请细调物镜。'
      : !horizontalReticle ? '叉丝略倾斜，请调至水平。' : !tested ? '请把眼睛向两侧移动，实际完成视差检查。' : '叉丝与标尺像清晰，视差检查通过。';
    return { adjustment: a, physics: p, horizontalMissMM: horizontalMiss, verticalMissMM: verticalMiss,
      heightErrorMM: heightError, initialMirrorAngleDegrees: initialMirrorAngle / DEG, mirrorHeightMM: mirrorHeightMM, reticleBlur: reticleBlur, imageBlur: imageBlur,
      parallaxMM: parallaxMM, imageX: imageX, readingMM: readingMM, zeroOffsetMM: zeroOffsetMM,
      visible: visible, platformReady: platformReady, mirrorReady: mirrorReady, coarseReady: coarseReady,
      eyeReady: eyeReady, objectiveReady: objectiveReady, noParallax: noParallax,
      tested: tested, horizontalReticle: horizontalReticle, ready: gates[state.step] || false, gates: gates, issue: issue };
  }
  function scopeSVG(e, vibration, uid) {
    var a = e.adjustment, imageX = e.imageX, reading = e.readingMM + (vibration || 0), ticks = '';
    // Keep the graduation itself static in world units; increased readings
    // translate its image against the fixed horizontal reticle.
    var lo = Math.floor(reading - 34), hi = Math.ceil(reading + 34);
    for (var mm = lo; mm <= hi; mm++) {
      var y = 190 - (mm - reading) * PX_PER_MM, major = mm % 10 === 0, half = mm % 5 === 0;
      ticks += '<path d="M' + (imageX - 33) + ' ' + y.toFixed(2) + 'h' + (major ? 30 : half ? 23 : 15) + '" stroke="#394343" stroke-width="' + (major ? 1.3 : .8) + '"/>';
      if (major) ticks += '<text x="' + (imageX + 5) + '" y="' + (y + 4.5).toFixed(2) + '" fill="#805f57" font-size="14" font-family="Georgia,serif">' + mm + '</text>';
    }
    return '<svg viewBox="0 0 380 380" role="img" aria-label="目镜视野：' + escape(e.issue) + '"><defs>' +
      '<clipPath id="' + uid + '-field"><circle cx="190" cy="190" r="162"/></clipPath>' +
      '<radialGradient id="' + uid + '-glass"><stop stop-color="#d4d8d4"/><stop offset=".68" stop-color="#b6bfbf"/><stop offset="1" stop-color="#555f66"/></radialGradient>' +
      '<radialGradient id="' + uid + '-shade"><stop offset=".65" stop-color="#081015" stop-opacity="0"/><stop offset="1" stop-color="#081015" stop-opacity=".88"/></radialGradient>' +
      '<linearGradient id="' + uid + '-ruler"><stop stop-color="#e3e6dc"/><stop offset=".5" stop-color="#f4f3e9"/><stop offset="1" stop-color="#cdd4cd"/></linearGradient>' +
      '<filter id="' + uid + '-reticle"><feGaussianBlur stdDeviation="' + e.reticleBlur.toFixed(3) + '"/></filter>' +
      '<filter id="' + uid + '-image" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="' + e.imageBlur.toFixed(3) + '"/></filter></defs>' +
      '<circle cx="190" cy="190" r="180" fill="#131e25"/><circle cx="190" cy="190" r="168" fill="#070d12"/>' +
      '<g clip-path="url(#' + uid + '-field)"><circle cx="190" cy="190" r="162" fill="' + (e.visible ? 'url(#' + uid + '-glass)' : '#303d44') + '"/>' +
      (e.visible ? '<g filter="url(#' + uid + '-image)"><path d="M67 -20h35v430H67z M285 -20h22v430h-22z" fill="#657077" opacity=".35"/><path d="M35 254h310v17H35z" fill="#ced4d3" opacity=".35"/><rect x="' + (imageX - 37).toFixed(2) + '" y="-30" width="74" height="440" fill="url(#' + uid + '-ruler)"/><path d="M' + (imageX - 36).toFixed(2) + ' -30v440" stroke="#8d9898"/>' + ticks + '</g>' : '<text x="190" y="239" fill="#b8c7ce" text-anchor="middle" font-size="12">' + (!a.leverPlaced ? '尚未放置光杠杆' : '标尺像尚未进入视场') + '</text>') +
      '<g transform="rotate(' + a.crosshairRoll + ' 190 190)" filter="url(#' + uid + '-reticle)" stroke="#172123" stroke-width="1.15"><path d="M28 190H352M190 28V352"/><path d="M164 150h52M164 230h52" stroke-width=".8"/></g><circle cx="190" cy="190" r="162" fill="url(#' + uid + '-shade)"/></g></svg>';
  }

  // This is the ideal, already-aligned view used by the standalone apparatus.
  // The guided exercise provides its own getter, so missing setup stays missing.
  function eyepieceView(context) {
    context = context || {};
    var state = initial(), aligned = {};
    Object.keys(PARAMS).forEach(function (key) { aligned[key] = 0; });
    aligned.eyepiece = 50; aligned.objectiveFocus = 65; aligned.leverPlaced = true;
    state.adjustment = Object.assign(aligned, context.adjustment || {});
    state.preloaded = true; state.eyeRange = { minX: -1, maxX: 1, minY: 0, maxY: 0 };
    var e = evaluate(state), p = physics(context.mass), oldIdeal = e.physics.idealReadingMM;
    if (context.extension !== undefined && context.extension !== null && Number.isFinite(Number(context.extension))) {
      p.extensionMM = Math.max(0, Number(context.extension));
      p.deltaMM = 2 * p.D * p.extensionMM / p.b;
      p.idealReadingMM = 20 + p.deltaMM; p.theta = p.extensionMM * .001 / p.b;
    }
    e.readingMM += p.idealReadingMM - oldIdeal; e.physics = p;
    var clear = e.visible && e.coarseReady && e.eyeReady && e.objectiveReady && e.noParallax && e.horizontalReticle;
    if (clear) e.issue = '水平叉丝固定，标尺像随载荷移动；按叉丝交点读数。';
    return { svg: scopeSVG(e, 0, 'yeye-' + (++eyepieceSerial)), status: e.issue,
      reading: !e.visible ? '标尺像尚未进入视场' : !e.coarseReady ? '完成对准后估读标尺' : !clear ? '先调焦，再估读标尺' : p.mass === 10 ? '10 kg · 换向点，不记录' : '总质量 ' + p.mass.toFixed(2) + ' kg · 标尺读数 ' + e.readingMM.toFixed(1) + ' mm',
      readingMM: e.readingMM, baselineReadingMM: e.readingMM - p.deltaMM, visible: e.visible, clear: clear, live: false };
  }
  function mount(host, options) {
    if (!host || !host.ownerDocument) return { destroy: function () {}, inspect: initial };
    options = options || {};
    var uid = 'yadj-' + (++serial), state = initial(), dead = false, viewer = null, settleTimer = null, rafId = null;
    var timeout = global.setTimeout.bind(global), clearTimeout = global.clearTimeout.bind(global);
    var request = global.requestAnimationFrame ? global.requestAnimationFrame.bind(global) : function (fn) { return timeout(fn, 16); };
    var cancel = global.cancelAnimationFrame ? global.cancelAnimationFrame.bind(global) : clearTimeout;
    var settleDelay = clamp(finite(options.settleDelay, 950), 0, 5000), settleStarted = 0;
    var now = function () { return global.performance && global.performance.now ? global.performance.now() : Date.now(); };
    host.classList.add('yadj');
    host.innerHTML = '<div class="yadj-intro"><div><p class="yadj-eyebrow">FROM SETUP TO READING</p><h2>亲手调好，再开始测量</h2><p>逐个操作真实仪器上的调节点，观察三维装置和目镜视野一起变化。</p></div><button type="button" class="yadj-quiet" data-adj-action="reset">恢复未调状态</button></div>' +
      '<ol class="yadj-steps" aria-label="实验调节流程">' + STEPS.map(function (step, i) { return '<li data-adj-step="' + i + '"><span>' + (i + 1) + '</span><b>' + step[0] + '</b><small></small></li>'; }).join('') + '</ol>' +
      '<div class="yadj-layout"><div class="yadj-workspace" role="group" aria-label="目镜观察与当前调节"><section class="yadj-scope-panel"><div class="yadj-section-title"><div><p class="yadj-eyebrow">EYEPIECE VIEW</p><h3>目镜视野</h3></div><span data-adj-scope-badge></span></div><div class="yadj-scope-body"><div class="yadj-scope" data-adj-scope></div><div class="yadj-scope-caption"><p data-adj-scope-note></p><dl><div><dt>叉丝</dt><dd data-adj-reticle></dd></div><div><dt>标尺像</dt><dd data-adj-image></dd></div><div><dt>视差</dt><dd data-adj-parallax></dd></div></dl><p class="yadj-subtle">细刻度 1 mm，估读到 0.1 mm。模拟刻度沿用课程的零点约定。</p></div></div></section>' +
      '<section id="' + uid + '-controls" class="yadj-control-panel" aria-labelledby="' + uid + '-title"><div class="yadj-control-scroll" tabindex="0" role="region" aria-label="当前步骤调节内容"><div data-adj-controls></div><details class="yadj-settings"><summary>已锁定的调节与模拟参数</summary><div data-adj-locks></div><p>L = 0.800 m，D = 1.500 m，b = 70.0 mm，d = 0.600 mm，Y = 200 GPa，g = 9.79 m/s²。</p><p>ΔL = (m − 2)gL / (YS)，Δn ≈ 2DΔL / b。调焦的清晰度和视差为定性教学模拟；伸长与位移按上述参数计算。</p></details></div><p class="yadj-feedback" data-adj-feedback role="status" aria-live="polite"></p><div class="yadj-actions"><button type="button" class="yadj-primary" data-adj-action="next"></button><button type="button" class="yadj-secondary" data-adj-action="guide">示范本步</button></div></section></div>' +
      '<section class="yadj-model-panel" aria-label="装置调节模型"><div class="yadj-model-actions" role="group" aria-label="装置调节入口"><button type="button" data-adj-action="adjust-lever" aria-controls="' + uid + '-controls">调整光杠杆</button><button type="button" data-adj-action="move-stand" aria-controls="' + uid + '-controls">移动望远镜与支架</button></div><p class="yadj-model-feedback" data-adj-model-feedback role="status" aria-live="polite" hidden></p><div data-adj-viewer></div><p class="yadj-camera-note">三维缩放只改变观察画面的大小；镜面侧轴和支架平移可从模型上方入口调整。伸长显示放大，读数保持真实数量级。</p></section></div>' +
      '<section class="yadj-record-panel" data-adj-record-panel hidden><div class="yadj-section-title"><div><p class="yadj-eyebrow">PRACTICE RECORD</p><h3>本轮加减载记录</h3></div><span data-adj-count>0 / 16</span></div><p>独立练习记录；不会自动写入“数据处理”的实测数据。</p><div class="yadj-table-wrap"><table><caption>2–9 kg 各记录加载、减载一次；10 kg 无读数行</caption><thead><tr><th>总质量 / kg</th><th>加载 / mm</th><th>减载 / mm</th><th>平均 / mm</th></tr></thead><tbody data-adj-table></tbody></table></div><div class="yadj-complete" data-adj-complete hidden></div></section>';
    var $ = function (selector) { return host.querySelector(selector); };
    var controls = $('[data-adj-controls]'), feedback = $('[data-adj-feedback]'), scope = $('[data-adj-scope]');
    var workspace = $('.yadj-workspace'), controlScroll = $('.yadj-control-scroll');
    var next = $('[data-adj-action="next"]'), guide = $('[data-adj-action="guide"]');
    var shortcutNotice = '';
    if (global.YoungApparatus3D && global.YoungApparatus3D.mount) {
      viewer = global.YoungApparatus3D.mount($('[data-adj-viewer]'), { mass: 2, adjustment: clone(state.adjustment), interactive: false, assetBase: options.assetBase || 'assets/', assetMap: options.assetMap, getEyepieceView: getEyepieceView });
    } else $('[data-adj-viewer]').innerHTML = '<p class="yadj-fallback">三维模型暂不可用；仍可练习调节顺序与目镜观察。</p>';

    function slider(key, help) {
      var p = PARAMS[key], value = state.adjustment[key], id = uid + '-' + key;
      var html = '<label class="yadj-slider" for="' + id + '"><span><b>' + p[3] + '</b><output data-adj-output="' + key + '">' + format(key, value) + '</output></span><input id="' + id + '" data-adj-param="' + key + '" type="range" min="' + p[0] + '" max="' + p[1] + '" step="' + p[2] + '" value="' + value + '" aria-label="' + p[3] + '"><small>' + help + '</small></label>';
      if (key === 'baseShift' || key === 'mirrorPitch') {
        var distance = key === 'baseShift' ? 2 : .1;
        var labels = key === 'baseShift' ? ['← 向左 2 mm', '向右 2 mm →'] : ['− 0.1°', '＋ 0.1°'];
        var names = key === 'baseShift' ? ['望远镜与支架向左移动 2 毫米', '望远镜与支架向右移动 2 毫米'] : ['减小镜面侧轴俯仰 0.1 度', '增大镜面侧轴俯仰 0.1 度'];
        html += '<div class="yadj-nudges" role="group" aria-label="' + p[3] + '微调">' + [-1, 1].map(function (sign, i) {
          return '<button type="button" data-adj-action="nudge" data-adj-nudge="' + key + '" data-adj-delta="' + (sign * distance) + '" aria-label="' + names[i] + '">' + labels[i] + '</button>';
        }).join('') + '</div>';
      }
      return html;
    }
    function format(key, value) {
      var p = PARAMS[key], digits = p[2] >= 1 ? 0 : p[2] >= .1 ? 1 : 2;
      return (value > 0 && p[0] < 0 ? '+' : '') + Number(value).toFixed(digits) + (p[4] ? ' ' + p[4] : '');
    }
    function stepBody() {
      var s = state.step, body = '<p class="yadj-eyebrow">STEP ' + String(s + 1).padStart(2, '0') + ' / 08</p><h3 id="' + uid + '-title" tabindex="-1">' + STEPS[s][0] + '</h3><p class="yadj-instruction">' + STEPS[s][1] + '</p>';
      if (s === 0) body += '<button type="button" class="yadj-setup-button" data-adj-action="preload" aria-pressed="' + state.preloaded + '">' + (state.preloaded ? '✓ 已确认总质量 2 kg 预载' : '确认总质量 2 kg 预载') + '</button>' + slider('platformHeight', '零位表示平台与下夹头顶面等高。') + slider('columnOffset', '圆柱应处于孔内中央，不能与孔壁摩擦。');
      if (s === 1) body += '<div class="yadj-contact-sketch" aria-label="三足接触关系"><span>前足 A · 固定平台</span><span>前足 B · 固定平台</span><b>前足连线：转轴</b><span>后足 C · 下夹头端面</span></div><button type="button" class="yadj-setup-button" data-adj-action="place" aria-pressed="' + state.adjustment.leverPlaced + '">' + (state.adjustment.leverPlaced ? '✓ 光杠杆已轻放，三足就位' : '轻放光杠杆，让三足就位') + '</button><p class="yadj-tip">后足接触下夹头；金属丝位于圆镜后方。加卸载会带动后足，前两足保持支承。</p>';
      if (s === 2) body += slider('mirrorPitch', '圆镜绕两侧轴俯仰；用滑杆或每次 0.1° 的按钮，把镜面调至竖直。') + '<p class="yadj-tip">把镜面调直后锁紧侧轴。开始加减载之前，可从模型上方“调整光杠杆”返回本步。</p>';
      if (s === 3) body += slider('telescopeHeight', '物镜中心与圆镜中心基本等高。') + slider('baseShift', '以装置正面为左右方向，整套望远镜、立柱、标尺和底座一起移动。') + slider('telescopeYaw', '水平转动，让光轴指向圆镜。') + slider('telescopePitch', '小幅调俯仰，把标尺像带入视野。') + slider('rulerHeight', '升降标尺只改变读数起点，零刻线不必对准叉丝。');
      if (s === 4) body += slider('eyepiece', '只看中央叉丝，调到边缘清楚为止。') + '<p class="yadj-tip">标尺像此时可能仍模糊。目镜清晰后保持不动，再进行物镜调焦。</p>';
      if (s === 5) body += slider('objectiveFocus', '观察刻度线和数字是否清楚，先找到清晰范围。') + '<p class="yadj-tip">看清刻度后还需检查视差；“看起来清楚”不等于像面已完全重合。</p>';
      if (s === 6) body += slider('objectiveFocus', '边移动眼睛边细调，直到标尺像不再相对叉丝移动。') + slider('crosshairRoll', '将水平叉丝调平，避免斜线读数。') + '<div class="yadj-eye-pad">' + slider('eyeX', '至少从左侧移动到右侧一次。') + slider('eyeY', '也可以从下方移到上方检查。') + '<button type="button" class="yadj-quiet" data-adj-action="eye">切换左 / 右观察眼位</button></div><p class="yadj-tip">移动的是眼睛，叉丝固定在目镜里。只有未消除视差的标尺像会跟着眼位偏移。</p>';
      if (s === 7) body += measurementBody();
      controls.innerHTML = body;
    }
    function measurementBody() {
      var q = SEQUENCE[state.seqIndex], p = physics(q.mass);
      return '<div class="yadj-load"><span>' + (state.done ? '本轮完成' : q.label + ' · 第 ' + (state.seqIndex + 1) + ' / 17 站') + '</span><strong>' + q.mass.toFixed(2) + ' <small>kg</small></strong><b data-adj-stability></b></div>' +
        '<dl class="yadj-physics"><div><dt>真实数量级伸长 ΔL</dt><dd>' + p.extensionMM.toFixed(3) + ' mm</dd></div><div><dt>相对预载点位移 Δn</dt><dd>' + p.deltaMM.toFixed(2) + ' mm</dd></div></dl>' +
        (q.direction === 'turn' ? '<p class="yadj-turn">10 kg 仅用于换向，不设读数输入。待稳定后，卸下 1 kg 回到 9 kg，开始减载读数。</p>' : '<label class="yadj-reading"><span>水平叉丝对应的标尺读数 / mm</span><input type="number" step="0.1" inputmode="decimal" data-adj-entry placeholder="估读到 0.1 mm" value="' + escape(state.entry) + '" ' + (state.recorded || state.done ? 'disabled' : '') + '></label><button type="button" class="yadj-setup-button" data-adj-action="record" ' + (state.recorded || state.done || !state.settled ? 'disabled' : '') + '>' + (state.recorded ? '✓ 本点已记录' : '记录当前读数') + '</button>') +
        '<details class="yadj-measure-eyes"><summary>移动眼睛复核视差</summary>' + slider('eyeX', '调节已锁定；允许移动眼睛复核，不改变仪器设置。') + slider('eyeY', '无视差时，刻度与叉丝的对应关系保持不变。') + '</details><button type="button" class="yadj-quiet yadj-restart" data-adj-action="restart">保留调节，重测一轮</button>';
    }
    function renderScope(e, vibration) { scope.innerHTML = scopeSVG(e, vibration, uid); }
    function getEyepieceView() {
      var e = evaluate(state), current = scope.innerHTML || scopeSVG(e, 0, uid);
      return { svg: current.split(uid + '-').join(uid + '-peek-'),
        status: state.step === 7 && !state.settled ? '载荷刚改变，请等待装置稳定后读数。' : e.issue,
        reading: massAtStep().toFixed(2) + ' kg · ' + (massAtStep() === 10 ? '换向点，不记录' : '读取水平叉丝与标尺的交点'),
        live: state.step === 7 && !state.settled };
    }
    function massAtStep() { return state.step === 7 ? SEQUENCE[state.seqIndex].mass : 2; }
    function countRecords() { return Object.keys(state.records.up).length + Object.keys(state.records.down).length; }
    function updateViewer() {
      if (viewer && viewer.update) viewer.update({ mass: massAtStep(), extension: physics(massAtStep()).extensionMM, adjustment: clone(state.adjustment), step: state.step <= 1 ? 1 : state.step < 7 ? 2 : 3 });
    }
    function syncFocus(forceReset) {
      if (viewer && typeof viewer.focus === 'function') viewer.focus(STEPS[state.step][2], !!forceReset);
    }
    function render(full, focusHeading) {
      if (dead) return;
      state.maxStep = Math.max(state.maxStep, state.step);
      if (full) { stepBody(); if (controlScroll) controlScroll.scrollTop = 0; }
      var e = evaluate(state), q = SEQUENCE[state.seqIndex];
      Array.prototype.forEach.call(host.querySelectorAll('[data-adj-step]'), function (item) {
        var index = Number(item.dataset.adjStep), active = index === state.step;
        item.classList.toggle('is-active', active); item.classList.toggle('is-done', index < state.step || state.done);
        if (active) item.setAttribute('aria-current', 'step'); else item.removeAttribute('aria-current');
        item.querySelector('small').textContent = index < state.step || state.done ? '已完成' : active ? '进行中' : '';
      });
      Object.keys(PARAMS).forEach(function (key) {
        var input = $('[data-adj-param="' + key + '"]'), output = $('[data-adj-output="' + key + '"]');
        if (input && String(input.value) !== String(state.adjustment[key])) input.value = state.adjustment[key];
        if (input) input.setAttribute('aria-valuetext', format(key, state.adjustment[key]));
        if (output) output.textContent = format(key, state.adjustment[key]);
      });
      Array.prototype.forEach.call(host.querySelectorAll('[data-adj-nudge]'), function (button) {
        var key = button.dataset.adjNudge, delta = Number(button.dataset.adjDelta), p = PARAMS[key];
        button.disabled = !editable(key) || (delta < 0 ? state.adjustment[key] <= p[0] : state.adjustment[key] >= p[1]);
      });
      var shortcutFeedback = $('[data-adj-model-feedback]');
      shortcutFeedback.textContent = shortcutNotice === state.note ? shortcutNotice : '';
      shortcutFeedback.hidden = !shortcutFeedback.textContent;
      var placed = $('[data-adj-action="place"]'), preloaded = $('[data-adj-action="preload"]');
      if (placed) { placed.textContent = state.adjustment.leverPlaced ? '✓ 光杠杆已轻放，三足就位' : '轻放光杠杆，让三足就位'; placed.setAttribute('aria-pressed', String(state.adjustment.leverPlaced)); }
      if (preloaded) { preloaded.textContent = state.preloaded ? '✓ 已确认总质量 2 kg 预载' : '确认总质量 2 kg 预载'; preloaded.setAttribute('aria-pressed', String(state.preloaded)); }
      feedback.textContent = state.note || (state.step === 7 ? state.done ? '已完成 16 次读数，加载和减载各 8 次。' : !state.settled ? '载荷刚改变，请等待装置稳定后读数。' : q.direction === 'turn' ? '已到 10 kg 换向点，请卸载回 9 kg。' : state.recorded ? '本点已记录，可以改变载荷。' : '读取水平叉丝所对应的刻度，估读到 0.1 mm。' : e.ready ? '本步条件已满足，可以锁定并继续。' : e.issue);
      feedback.classList.toggle('is-ready', state.step === 7 ? state.done || state.recorded : e.ready);
      next.hidden = state.done; guide.hidden = state.done;
      next.disabled = state.step === 7 ? !state.settled || (q.direction !== 'turn' && !state.recorded) : !e.ready;
      next.textContent = state.step < 7 ? ['锁紧平台，继续', '确认三足接触，继续', '固定镜面，继续', '锁定位置，继续', '保持目镜，继续', '继续检查视差', '确认无视差，开始读数'][state.step] : q.direction === 'turn' ? '卸下 1 kg，开始减载' : q.direction === 'up' ? q.mass === 9 ? '加到 10 kg 换向' : '增加 1 kg' : '卸下 1 kg';
      guide.textContent = state.step === 7 ? q.direction === 'turn' ? '查看换向说明' : '显示本次读数示例' : '示范本步';
      guide.disabled = state.step === 7 && !state.settled;
      $('[data-adj-reticle]').textContent = e.eyeReady ? '清晰' : '模糊';
      $('[data-adj-image]').textContent = !e.visible ? '未入视场' : e.objectiveReady ? '清晰' : '模糊';
      $('[data-adj-parallax]').textContent = !e.tested ? '待移动眼睛检查' : e.noParallax ? '未观察到相对移动' : '标尺像随眼位移动';
      $('[data-adj-scope-note]').textContent = state.step < 4 ? '先观察装置位置。对准后，标尺反射像才会进入目镜视场。' : state.step === 4 ? '此步只看固定叉丝的清晰程度。' : state.step === 5 ? '保持叉丝清晰，观察标尺像。' : '水平叉丝固定，读它与标尺刻度的交点；移动眼睛检查两者的相对位置。';
      $('[data-adj-scope-badge]').textContent = state.step === 7 ? q.mass.toFixed(2) + ' kg · ' + q.label : e.visible ? '已找到标尺像' : '正在调整';
      $('[data-adj-locks]').innerHTML = '<ul>' + Object.keys(PARAMS).filter(function (key) {
        return key !== 'eyeX' && key !== 'eyeY' && PARAMS[key][5] < state.step && !(key === 'objectiveFocus' && state.step === 6);
      }).map(function (key) { return '<li><span>' + PARAMS[key][3] + '</span><b>' + format(key, state.adjustment[key]) + '</b></li>'; }).join('') + '</ul>' + (state.step < 1 ? '<p>完成当前步骤后，将保留并锁定设置。</p>' : '');
      if (state.step === 7) {
        var stability = $('[data-adj-stability]'); if (stability) stability.textContent = state.settled ? '已稳定' : '等待稳定…';
        var record = $('[data-adj-action="record"]'); if (record) { record.disabled = !state.settled || state.recorded || state.done; record.textContent = state.recorded ? '✓ 本点已记录' : '记录当前读数'; }
        var entry = $('[data-adj-entry]'); if (entry) { entry.disabled = !state.settled || state.recorded || state.done; if (entry.value !== String(state.entry)) entry.value = state.entry; }
      }
      $('[data-adj-record-panel]').hidden = state.step !== 7;
      $('[data-adj-count]').textContent = countRecords() + ' / 16';
      $('[data-adj-table]').innerHTML = Array.from({ length: 8 }, function (_, i) {
        var m = i + 2, up = state.records.up[m], down = state.records.down[m];
        return '<tr' + (state.step === 7 && q.mass === m && !state.done ? ' class="is-current"' : '') + '><th scope="row">' + m.toFixed(2) + '</th><td>' + (up === undefined ? '—' : up.toFixed(1)) + '</td><td>' + (down === undefined ? '—' : down.toFixed(1)) + '</td><td>' + (up === undefined || down === undefined ? '—' : ((up + down) / 2).toFixed(2)) + '</td></tr>';
      }).join('');
      $('[data-adj-complete]').hidden = !state.done;
      $('[data-adj-complete]').innerHTML = '<strong>一轮实验流程已完成</strong><p>2–9 kg 的加载与减载共 16 个读数。10 kg 已完成换向，调节在整个加载过程中保持锁定。理想线弹性模拟不额外加入随机误差或滞后。</p>';
      renderScope(e, 0); updateViewer();
      if (focusHeading) {
        var title = $('#' + uid + '-title');
        if (title && title.focus) title.focus({ preventScroll: true });
        if (workspace && workspace.scrollIntoView) workspace.scrollIntoView({ block: 'start', behavior: 'auto' });
      }
    }
    function editable(key) {
      if (!PARAMS[key]) return false;
      if (key === 'eyeX' || key === 'eyeY') return state.step >= 6;
      if (state.step === 7) return false;
      return PARAMS[key][5] === state.step || (key === 'objectiveFocus' && state.step === 6);
    }
    function set(key, value) {
      if (dead || !editable(key) || !Number.isFinite(Number(value))) return false;
      var p = PARAMS[key], previous = state.adjustment[key];
      state.adjustment[key] = clamp(Number(value), p[0], p[1]);
      if ((key === 'objectiveFocus' || key === 'crosshairRoll') && state.step === 6 && previous !== state.adjustment[key]) {
        state.eyeRange = { minX: state.adjustment.eyeX, maxX: state.adjustment.eyeX, minY: state.adjustment.eyeY, maxY: state.adjustment.eyeY };
      }
      if (state.step === 6 && (key === 'eyeX' || key === 'eyeY')) {
        var axis = key === 'eyeX' ? 'X' : 'Y';
        state.eyeRange['min' + axis] = Math.min(state.eyeRange['min' + axis], state.adjustment[key]);
        state.eyeRange['max' + axis] = Math.max(state.eyeRange['max' + axis], state.adjustment[key]);
      }
      state.note = ''; render(false); return true;
    }
    function clearMotion() {
      if (settleTimer !== null) clearTimeout(settleTimer);
      if (rafId !== null) cancel(rafId);
      settleTimer = null; rafId = null;
    }
    function settle() {
      clearMotion(); state.settled = settleDelay === 0;
      if (state.settled) return;
      settleStarted = now();
      function animate() {
        rafId = null; if (dead || state.settled) return;
        var t = Math.max(0, now() - settleStarted) / 1000;
        renderScope(evaluate(state), .65 * Math.exp(-4 * t) * Math.sin(18 * t));
        rafId = request(animate);
      }
      rafId = request(animate);
      settleTimer = timeout(function () { settleTimer = null; if (dead) return; state.settled = true; if (rafId !== null) cancel(rafId); rafId = null; render(false); }, settleDelay);
    }
    function guideStep() {
      var s = state.step, a = state.adjustment;
      if (s === 0) { state.preloaded = true; a.platformHeight = 0; a.columnOffset = 0; state.note = '示范：确认 2 kg 预载，调平台等高，并把下夹头置于孔中央；请观察接触位置后继续。'; }
      if (s === 1) { a.leverPlaced = true; state.note = '示范：前两足落在固定平台，后足落在下夹头端面。加载时后足下移，前足连线保持固定。'; }
      if (s === 2) { a.mirrorPitch = -Math.asin(a.platformHeight / 70) / DEG; state.note = '示范：利用圆镜两侧轴把镜面调至竖直，然后固定。'; }
      if (s === 3) { a.telescopeHeight = evaluate(state).mirrorHeightMM; a.baseShift = 0; a.telescopeYaw = 0; a.telescopePitch = 0; a.rulerHeight = 0; state.note = '示范：调等高、水平对准并小幅调俯仰，标尺反射像进入视场；初始读数保留为非零值。'; }
      if (s === 4) { a.eyepiece = 50; state.note = '示范：转动目镜到叉丝清晰。接下来保持目镜不动。'; }
      if (s === 5) { a.objectiveFocus = 67.4; state.note = '示范：已调到标尺像看起来清晰的附近。下一步移动眼睛，还会发现小幅视差，需要继续细调。'; }
      if (s === 6) { a.objectiveFocus = 65; a.crosshairRoll = 0; state.eyeRange = { minX: a.eyeX, maxX: a.eyeX, minY: a.eyeY, maxY: a.eyeY }; state.note = '示范：已细调物镜并调平叉丝。请亲自左右移动眼位，确认标尺像相对叉丝不再移动，才可进入读数。'; }
      if (s === 7) {
        if (!state.settled) return false;
        if (SEQUENCE[state.seqIndex].direction === 'turn') state.note = '10 kg 只是改变加载方向的顶点；本轮的测量点始终为 2–9 kg。';
        else { state.entry = evaluate(state).readingMM.toFixed(1); state.note = '读数示例已填入：' + state.entry + ' mm。先对照水平叉丝与标尺刻度，再点击记录。'; }
      }
      render(false); return true;
    }
    function jumpToAdjustment(target) {
      var e = evaluate(state), changed = target !== state.step;
      if (state.step === 7) {
        shortcutNotice = '加减载读数期间仪器已锁定。请点击“恢复未调状态”开始新练习后，再调整光杠杆或移动望远镜与支架。';
        state.note = shortcutNotice; render(false); return false;
      }
      if (state.maxStep < target || !e.platformReady || !state.adjustment.leverPlaced || (target === 3 && !e.mirrorReady)) {
        shortcutNotice = target === 2 ? '请先完成 2 kg 预载、平台等高和三足放置，再进入“镜面竖直”调整光杠杆。' : '请先完成预载、三足放置和镜面竖直，进入“等高与粗调”后即可左右移动望远镜与支架。';
        state.note = shortcutNotice; render(false); return false;
      }
      if (changed) {
        state.step = target;
        state.eyeRange = { minX: state.adjustment.eyeX, maxX: state.adjustment.eyeX, minY: state.adjustment.eyeY, maxY: state.adjustment.eyeY };
      }
      shortcutNotice = (target === 2 ? '可调节光杠杆镜面侧轴。' : '可用滑杆或左右按钮移动整套望远镜与支架。') + (changed ? '其他设置已保留；调整后请重新完成后续对准、调焦和视差检查。' : '微调时会保留当前三维观察角度。');
      state.note = shortcutNotice; render(changed, true);
      // These named entrances are explicit view selections. Routine edits and
      // advancing the experiment never reset the user's rotation or zoom.
      if (viewer && typeof viewer.focus === 'function') viewer.focus(target === 3 ? 'support' : 'lever');
      return true;
    }
    function act(name, value) {
      if (dead) return false;
      if (name === 'adjust-lever') return jumpToAdjustment(2);
      if (name === 'move-stand') return jumpToAdjustment(3);
      if (name === 'nudge') {
        var key = value && value.key, delta = Number(value && value.delta), amount = key === 'baseShift' ? 2 : key === 'mirrorPitch' ? .1 : 0;
        if (!amount || !Number.isFinite(delta) || Math.abs(delta) !== amount) return false;
        return set(key, Math.round((state.adjustment[key] + delta) * 1000) / 1000);
      }
      if (name === 'reset') { clearMotion(); state = initial(); render(true); syncFocus(true); return true; }
      if (name === 'preload' && state.step === 0) { state.preloaded = true; state.note = ''; render(false); return true; }
      if (name === 'place' && state.step === 1 && evaluate(state).platformReady) { state.adjustment.leverPlaced = true; state.note = ''; render(false); return true; }
      if (name === 'guide') return guideStep();
      if (name === 'eye' && state.step >= 6) return set('eyeX', state.adjustment.eyeX > 0 ? -.9 : .9);
      if (name === 'entry' && state.step === 7 && !state.recorded && SEQUENCE[state.seqIndex].direction !== 'turn') {
        state.entry = String(value === undefined ? '' : value); state.note = ''; render(false); return true;
      }
      if (name === 'record' && state.step === 7 && state.settled && !state.recorded && !state.done) {
        var q = SEQUENCE[state.seqIndex]; if (q.direction === 'turn') return false;
        var reading = Number(state.entry), expected = evaluate(state).readingMM;
        if (state.entry.trim() === '' || !Number.isFinite(reading)) { state.note = '请先填写水平叉丝对应的读数。'; render(false); return false; }
        if (Math.abs(reading - expected) > .35) { state.note = '这个数值与当前叉丝位置不一致。细刻度为 1 mm，请重新观察并估读到 0.1 mm；也可查看读数示例。'; render(false); return false; }
        state.records[q.direction][q.mass] = Math.round(reading * 10) / 10; state.recorded = true; state.note = '';
        if (state.seqIndex === SEQUENCE.length - 1) state.done = true;
        render(false); return true;
      }
      if (name === 'next') {
        if (state.step < 7) {
          if (!evaluate(state).ready) { state.note = evaluate(state).issue; render(false); return false; }
          state.step++; state.note = ''; state.adjustment.eyeX = 0; state.adjustment.eyeY = 0;
          if (state.step === 6) state.eyeRange = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
          render(true, true); return true;
        }
        var current = SEQUENCE[state.seqIndex];
        if (state.done || !state.settled || (current.direction !== 'turn' && !state.recorded)) return false;
        state.seqIndex++; state.entry = ''; state.recorded = false; state.note = ''; settle(); render(true); return true;
      }
      if (name === 'restart' && state.step === 7) {
        clearMotion(); state.seqIndex = 0; state.settled = true; state.done = false; state.entry = ''; state.note = '调节参数已保留，从 2 kg 重新记录本轮数据。'; state.recorded = false; state.records = { up: {}, down: {} };
        render(true); return true;
      }
      return false;
    }
    function onInput(event) {
      var target = event.target;
      if (target && target.dataset && target.dataset.adjParam) set(target.dataset.adjParam, target.value);
      if (target && target.hasAttribute && target.hasAttribute('data-adj-entry')) { state.entry = target.value; state.note = ''; feedback.textContent = '输入读数后，点击“记录当前读数”。'; }
    }
    function onClick(event) {
      var button = event.target.closest && event.target.closest('[data-adj-action]');
      if (button && host.contains(button) && !button.disabled) act(button.dataset.adjAction, button.dataset.adjAction === 'nudge' ? { key: button.dataset.adjNudge, delta: button.dataset.adjDelta } : undefined);
    }
    function onKey(event) {
      if (event.key === 'Enter' && event.target.hasAttribute && event.target.hasAttribute('data-adj-entry')) { event.preventDefault(); act('record'); }
    }
    host.addEventListener('input', onInput); host.addEventListener('click', onClick); host.addEventListener('keydown', onKey);
    render(true); syncFocus();
    return {
      set: set, act: act,
      inspect: function () { return { version: VERSION, state: clone(state), evaluation: evaluate(state), records: countRecords(), destroyed: dead }; },
      reset: function () { return act('reset'); },
      destroy: function () {
        if (dead) return; dead = true; clearMotion();
        host.removeEventListener('input', onInput); host.removeEventListener('click', onClick); host.removeEventListener('keydown', onKey);
        if (viewer && viewer.destroy) viewer.destroy(); viewer = null;
      }
    };
  }
  global.YoungAdjustmentSim = { version: VERSION, mount: mount, physics: physics, evaluate: evaluate, eyepieceView: eyepieceView, initial: initial, sequence: clone(SEQUENCE) };
})(window);
