(function (global) {
  'use strict';

  let serial = 0;
  const finite = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const fixed = (value, places) => (Math.abs(value) < Math.pow(10, -places) / 2 ? 0 : value).toFixed(places);

  function mount(host, options) {
    if (!host || !host.ownerDocument) throw new TypeError('YoungObservation.mount requires a host element.');
    const doc = host.ownerDocument;
    const id = 'yo-' + (++serial);
    const root = doc.createElement('section');
    root.className = 'yo-observation';
    root.setAttribute('aria-label', '加减砝码与望远镜观察');
    root.innerHTML = `
      <div class="yo-mass-panel">
        <div class="yo-heading"><h3>砝码</h3><span class="yo-direction"></span></div>
        <p class="yo-mass-readout">总质量 <output class="yo-mass-value"></output><span class="yo-unit"> kg</span></p>
        <div class="yo-free-controls">
          <div class="yo-mass-buttons" role="group" aria-label="改变砝码总质量">
            <button type="button" data-yo-action="decrease">− 减 1 kg</button>
            <button type="button" data-yo-action="increase">＋ 加 1 kg</button>
          </div>
          <label class="yo-range-label" for="${id}-mass">选择总质量 <span class="yo-range-limits"></span></label>
          <input class="yo-mass-range" id="${id}-mass" type="range" step="1" aria-describedby="${id}-guide">
          <button type="button" class="yo-reset" data-yo-action="reset">恢复 2 kg 预载</button>
        </div>
        <div class="yo-sequence-controls" hidden>
          <button type="button" class="yo-advance" data-yo-action="advance"></button>
        </div>
        <p class="yo-guide" id="${id}-guide">2–9 kg 为 8 个读数点；10 kg 仅用于换向，不记录读数。</p>
        <p class="yo-state-note" role="status" aria-live="polite" aria-atomic="true"></p>
      </div>
      <div class="yo-scope-panel">
        <div class="yo-heading"><h3>目镜视野</h3><span class="yo-scope-tag">固定叉丝 · 标尺像移动</span></div>
        <div class="yo-scope-content">
          <svg class="yo-scope" viewBox="0 0 380 380" role="img" aria-labelledby="${id}-scope-title ${id}-scope-desc">
            <title id="${id}-scope-title">望远镜中的标尺像与固定叉丝</title>
            <desc id="${id}-scope-desc"></desc>
            <defs>
              <clipPath id="${id}-field"><circle cx="190" cy="190" r="162"/></clipPath>
              <radialGradient id="${id}-glass"><stop stop-color="#d4d8d4"/><stop offset=".68" stop-color="#b6bfbf"/><stop offset="1" stop-color="#555f66"/></radialGradient>
              <radialGradient id="${id}-shade"><stop offset=".65" stop-color="#081015" stop-opacity="0"/><stop offset="1" stop-color="#081015" stop-opacity=".88"/></radialGradient>
              <linearGradient id="${id}-ruler"><stop stop-color="#e3e6dc"/><stop offset=".5" stop-color="#f4f3e9"/><stop offset="1" stop-color="#cdd4cd"/></linearGradient>
            </defs>
            <circle cx="190" cy="190" r="180" fill="#131e25"/>
            <circle cx="190" cy="190" r="168" fill="#070d12"/>
            <g clip-path="url(#${id}-field)">
              <circle cx="190" cy="190" r="162" fill="url(#${id}-glass)"/>
              <path d="M67 -20h35v430H67z M285 -20h22v430h-22z" fill="#657077" opacity=".35"/>
              <path d="M35 254h310v17H35z" fill="#ced4d3" opacity=".35"/>
              <rect x="153" y="-30" width="74" height="440" fill="url(#${id}-ruler)"/>
              <path d="M154 -30v440" stroke="#8d9898"/>
              <g class="yo-ruler"></g>
              <g class="yo-crosshair" stroke="#172123" stroke-width="1.15"><path d="M28 190H352M190 28V352"/><path d="M164 150h52M164 230h52" stroke-width=".8"/></g>
              <circle cx="190" cy="190" r="162" fill="url(#${id}-shade)"/>
            </g>
          </svg>
          <div class="yo-scope yo-optical-view" hidden></div>
          <div class="yo-scope-data">
            <p class="yo-reading-label">标尺读数 <i>n</i></p>
            <p class="yo-reading-value"><output class="yo-reading-number"></output><span class="yo-reading-unit yo-unit"> mm</span></p>
            <p class="yo-baseline">基准读数 <i>n</i><sub>0</sub> = <span class="yo-baseline-number"></span><span class="yo-unit"> mm</span></p>
            <p class="yo-delta">读数变化 Δ<i>n</i> = <span class="yo-delta-number"></span><span class="yo-unit"> mm</span></p>
            <p class="yo-scope-help">以水平叉丝对应的刻度读数，估读到 0.1 mm。</p>
          </div>
        </div>
      </div>
      <p class="yo-simulation-note">理想线弹性教学模拟；形变与视野变化用于观察规律。模拟读数不写入实测数据。</p>`;
    host.appendChild(root);

    const find = selector => root.querySelector(selector);
    const el = {
      direction: find('.yo-direction'), mass: find('.yo-mass-value'), free: find('.yo-free-controls'),
      sequence: find('.yo-sequence-controls'), decrease: find('[data-yo-action="decrease"]'),
      increase: find('[data-yo-action="increase"]'), reset: find('[data-yo-action="reset"]'),
      advance: find('[data-yo-action="advance"]'), range: find('.yo-mass-range'),
      limits: find('.yo-range-limits'), guide: find('.yo-guide'), note: find('.yo-state-note'),
      ruler: find('.yo-ruler'), desc: find('desc'), reading: find('.yo-reading-number'),
      unit: find('.yo-reading-unit'), baseline: find('.yo-baseline-number'),
      delta: find('.yo-delta-number'), deltaRow: find('.yo-delta'), scopeData: find('.yo-scope-data'),
      idealScope: find('.yo-scope'), opticalScope: find('.yo-optical-view'),
      baselineRow: find('.yo-baseline'), scopeHelp: find('.yo-scope-help')
    };
    const motion = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const raf = global.requestAnimationFrame ? global.requestAnimationFrame.bind(global) : cb => global.setTimeout(() => cb(Date.now()), 16);
    const caf = global.cancelAnimationFrame ? global.cancelAnimationFrame.bind(global) : global.clearTimeout.bind(global);
    let state = {}, visualReading, frame = null, destroyed = false, movingTo, opticalView = null;
    let scaleLow = NaN, scaleHigh = NaN;

    function normalize(patch) {
      state = Object.assign({}, state, patch || {});
      const low = Math.round(finite(state.minMass, 2));
      state.minMass = low;
      state.maxMass = Math.max(low, Math.round(finite(state.maxMass, 10)));
      state.mass = clamp(Math.round(finite(state.mass, low)), low, state.maxMass);
      state.reading = finite(state.reading, 20);
      state.baselineReading = finite(state.baselineReading, 20);
      state.mode = state.mode === 'sequence' ? 'sequence' : 'free';
      state.direction = ['加载', '减载', '换向'].includes(state.direction) ? state.direction : '加载';
    }

    // Match the adjustment eyepiece: 6 px/mm, values increasing upward.
    // Only the scale group moves; the crosshair stays at the 190 px optical center.
    function prepareScale(from, to) {
      const low = Math.floor((Math.min(from, to) - 34) / 10) * 10;
      const high = Math.ceil((Math.max(from, to) + 34) / 10) * 10;
      if (scaleLow === low && scaleHigh === high) return;
      scaleLow = low; scaleHigh = high;
      let content = '';
      for (let value = low; value <= high; value += 1) {
        const y = -value * 6;
        const major = value % 10 === 0, half = value % 5 === 0;
        content += '<path d="M157 ' + y.toFixed(2) + 'h' + (major ? 30 : half ? 23 : 15) + '" stroke="#394343" stroke-width="' + (major ? 1.3 : .8) + '"/>';
        if (major) content += '<text x="195" y="' + (y + 4.5).toFixed(2) + '" fill="#805f57" font-size="14" font-family="Georgia,serif">' + value + '</text>';
      }
      el.ruler.innerHTML = content;
    }

    function paintScale(value) {
      visualReading = value;
      el.ruler.setAttribute('transform', 'translate(0 ' + (190 + value * 6) + ')');
      paintOpticalView(value);
    }

    function paintOpticalView(value) {
      const view = typeof state.getOpticalView === 'function'
        ? state.getOpticalView({ mass: state.mass, reading: value, targetReading: state.reading, extension: state.extension }) : null;
      opticalView = view && view.svg ? view : null;
      el.opticalScope.hidden = !opticalView;
      el.idealScope.classList.toggle('yo-scope--hidden', !!opticalView);
      el.idealScope.setAttribute('aria-hidden', String(!!opticalView));
      if (!opticalView) {
        el.baselineRow.hidden = false;
        el.scopeHelp.textContent = '以水平叉丝对应的刻度读数，估读到 0.1 mm。';
        return;
      }
      el.opticalScope.innerHTML = opticalView.svg;
      const turning = state.mass === 10, readable = opticalView.clear === true;
      const reading = finite(opticalView.readingMM, state.reading);
      const baseline = finite(opticalView.baselineReadingMM, state.baselineReading);
      el.reading.textContent = turning ? '换向点，不记录' : !readable
        ? (opticalView.visible === false ? '标尺像未入视场' : '待对准与调清') : fixed(reading, 1);
      el.reading.classList.toggle('yo-reading-number--notice', turning || !readable);
      el.unit.hidden = turning || !readable;
      el.baseline.textContent = fixed(baseline, 1);
      el.baselineRow.hidden = !readable;
      el.delta.textContent = fixed(reading - baseline, 1);
      el.deltaRow.hidden = turning || !readable;
      el.scopeHelp.textContent = opticalView.status || '调节元件，观察镜内标尺像的变化。';
      el.scopeData.setAttribute('aria-label', el.reading.textContent + (readable && !turning ? ' 毫米' : ''));
    }

    function moveScale(target, previousReading) {
      if (frame !== null) { caf(frame); frame = null; }
      const from = visualReading === undefined ? finite(previousReading, target) : visualReading;
      movingTo = target;
      prepareScale(from, target);
      if ((motion && motion.matches) || Math.abs(from - target) < 1e-8) { paintScale(target); return; }
      paintScale(from);
      let started;
      const tick = timestamp => {
        if (destroyed) return;
        if (started === undefined) started = timestamp;
        const progress = clamp((timestamp - started) / 360, 0, 1);
        const ease = 1 - Math.pow(1 - progress, 3);
        paintScale(from + (target - from) * ease);
        if (progress < 1) frame = raf(tick);
        else frame = null;
      };
      frame = raf(tick);
    }

    function sequenceAction() {
      if (state.finished) return { label: '本轮测量已完成', allowed: false };
      if (state.direction === '换向') return { label: '卸下 1 kg，开始减载', allowed: state.mass === 10 };
      if (state.direction === '加载') return { label: state.mass === 9 ? '记录读数，并加至 10 kg 换向' : '记录读数，并加 1 kg', allowed: state.mass >= 2 && state.mass <= 9 };
      return { label: state.mass === 2 ? '记录最后一组读数，完成测量' : '记录读数，并减 1 kg', allowed: state.mass >= 2 && state.mass <= 9 };
    }

    function update(patch) {
      if (destroyed) return;
      const first = visualReading === undefined;
      normalize(patch);
      const turning = state.mass === 10;
      const canChange = typeof state.onMassChange === 'function';
      root.classList.toggle('yo-observation--sequence', state.mode === 'sequence');
      root.classList.toggle('yo-observation--turning', turning);
      el.mass.textContent = fixed(state.mass, 2);
      el.direction.textContent = state.finished ? '已完成' : turning ? '换向点' : state.mode === 'sequence' ? state.direction : '自由观察';
      el.free.hidden = state.mode !== 'free';
      el.sequence.hidden = state.mode !== 'sequence';
      el.decrease.disabled = !canChange || state.mass <= state.minMass;
      el.increase.disabled = !canChange || state.mass >= state.maxMass;
      el.reset.disabled = !canChange || state.mass === state.minMass;
      el.reset.textContent = '恢复 ' + state.minMass + ' kg 预载';
      el.range.min = String(state.minMass); el.range.max = String(state.maxMass); el.range.value = String(state.mass);
      el.range.disabled = !canChange;
      el.range.setAttribute('aria-valuetext', '总质量 ' + fixed(state.mass, 2) + ' 千克' + (turning ? '，换向点，不记录读数' : ''));
      el.limits.textContent = state.minMass + '–' + state.maxMass + ' kg';
      const action = sequenceAction();
      el.advance.textContent = action.label;
      el.advance.disabled = !action.allowed || state.canAdvance === false || typeof state.onAdvance !== 'function';
      const note = state.finished ? '已完成 8 个质量点的加载和减载记录。' : turning ? '10 kg 为换向点，不记录；卸回 9 kg 后开始减载读数。' : state.mass === 2 ? '2 kg 为预载起点。改变砝码时，观察标尺像相对叉丝的移动。' : '每次改变 1 kg；水平叉丝保持不动，标尺像随载荷移动。';
      if (el.note.textContent !== note) el.note.textContent = note;
      el.reading.textContent = turning ? '换向点，不记录' : fixed(state.reading, 1);
      el.reading.classList.toggle('yo-reading-number--notice', turning);
      el.unit.hidden = turning;
      el.baseline.textContent = fixed(state.baselineReading, 1);
      el.delta.textContent = fixed(state.reading - state.baselineReading, 1);
      el.deltaRow.hidden = turning;
      el.scopeData.setAttribute('aria-label', turning ? '换向点，不记录读数' : '标尺读数 ' + fixed(state.reading, 1) + ' 毫米，基准读数 ' + fixed(state.baselineReading, 1) + ' 毫米');
      el.desc.textContent = turning ? '总质量 10 千克。标尺像已移动到换向位置，固定十字叉丝保持清晰；本点不记录读数。' : '固定的水平叉丝对应 ' + fixed(state.reading, 1) + ' 毫米。刻度数字向上递增；增加砝码时，标尺像向下移动，叉丝对应的读数增大；减小砝码时相反。';
      if (first || movingTo !== state.reading) moveScale(state.reading, first ? state.previousReading : undefined);
      else paintOpticalView(visualReading);
    }

    function changeMass(value) {
      if (state.mode !== 'free' || typeof state.onMassChange !== 'function') return;
      const next = clamp(Math.round(value), state.minMass, state.maxMass);
      if (next !== state.mass) state.onMassChange(next);
    }

    function click(event) {
      const button = event.target.closest('[data-yo-action]');
      if (!button || !root.contains(button) || button.disabled || destroyed) return;
      const action = button.getAttribute('data-yo-action');
      if (action === 'increase') changeMass(state.mass + 1);
      else if (action === 'decrease') changeMass(state.mass - 1);
      else if (action === 'reset') changeMass(state.minMass);
      else if (action === 'advance' && state.mode === 'sequence' && !el.advance.disabled) state.onAdvance();
    }

    function input(event) {
      if (event.target === el.range && !el.range.disabled && !destroyed) changeMass(Number(el.range.value));
    }

    function motionChanged() {
      if (motion && motion.matches && frame !== null) { caf(frame); frame = null; paintScale(state.reading); }
    }

    root.addEventListener('click', click);
    root.addEventListener('input', input);
    if (motion && motion.addEventListener) motion.addEventListener('change', motionChanged);
    update(options);
    return {
      update,
      getEyepieceView() {
        if (destroyed) return null;
        if (opticalView) {
          const svg = opticalView.svg.replace(/\bid="([^"]+)"/g, 'id="$1-peek"')
            .replace(/url\(#([^)]+)\)/g, 'url(#$1-peek)');
          return Object.assign({}, opticalView, { svg, live: frame !== null });
        }
        // Clone the currently painted frame, including its in-flight scale motion.
        // Give every SVG definition and ARIA reference a separate namespace.
        const source = find('.yo-scope');
        return { svg: source.outerHTML.split(id + '-').join(id + '-peek-'),
          status: el.desc.textContent,
          reading: state.mass === 10 ? '10 kg · 换向点，不记录' : '标尺读数 ' + fixed(state.reading, 1) + ' mm',
          live: frame !== null };
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        if (frame !== null) caf(frame);
        root.removeEventListener('click', click); root.removeEventListener('input', input);
        if (motion && motion.removeEventListener) motion.removeEventListener('change', motionChanged);
        root.remove();
      }
    };
  }

  global.YoungObservation = Object.freeze({ mount });
})(window);
