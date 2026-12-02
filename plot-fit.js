/* 最小二乘拟合。公式只由下列数学运算解析和求值。 */
(function (global) {
  'use strict';
  const functions = { exp: Math.exp, ln: Math.log, log: Math.log10, sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, abs: Math.abs };
  const identifier = /^(?:[abcdkmpABCDK]\d*|x|M)$/;
  const numeric = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/;
  const error = message => { throw new Error(message); };

  function compile(formula) {
    if (typeof formula !== 'string' || !formula.trim()) error('请先输入拟合公式。');
    if (formula.length > 160) error('公式最多可输入 160 个字符。');
    const parts = formula.replace(/²/g, '^2').replace(/³/g, '^3').normalize('NFKC')
      .replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').trim().split('=');
    if (parts.length > 2 || (parts.length === 2 && !/^(?:y|n\u0304?|ȳ)$/i.test(parts[0].trim()))) error('等号左边可写 y 或 n̄，右边填写一个表达式。');
    const tokens = [];
    let tail = parts.pop().trim();
    while (tail) {
      const digit = tail.match(numeric);
      const word = tail.match(/^[A-Za-z][A-Za-z0-9]*/);
      let token;
      if (digit) token = digit[0];
      else if (word) {
        token = word[0];
        if (!Object.hasOwn(functions, token) && !['pi', 'e'].includes(token)) {
          const letters = token.match(/[abcdkmpABCDK]\d*|[xM]/g);
          if (!letters || letters.join('') !== token) error('无法识别“' + token + '”。自变量用 x 或 M，参数可用 a、b、c、k 等。');
          tokens.push(...letters);
          tail = tail.slice(token.length).trimStart();
          continue;
        }
      } else if ('+-*/^()'.includes(tail[0])) token = tail[0];
      else error('公式中有无法识别的符号“' + tail[0] + '”。');
      tokens.push(token);
      tail = tail.slice(token.length).trimStart();
    }

    let cursor = 0;
    const names = [];
    function take(value) {
      if (tokens[cursor] !== value) return false;
      cursor++;
      return true;
    }
    const node = (value, paramDegree, xDegree) => ({ value, paramDegree, xDegree });
    const constant = value => node(() => value, 0, 0);
    const order = degree => degree ? Infinity : 0;
    function atom() {
      const token = tokens[cursor++];
      if (!token) error('请补全公式末尾的表达式。');
      if (token === '(') {
        const inner = sum();
        if (!take(')')) error('请补上右括号。');
        return inner;
      }
      if (numeric.test(token)) {
        const value = Number(token);
        if (!Number.isFinite(value)) error('公式中的数值超出范围。');
        return constant(value);
      }
      if (token === 'pi' || token === 'e') return constant(token === 'pi' ? Math.PI : Math.E);
      if (token === 'x' || token === 'M') return node(x => x, 0, 1);
      if (Object.hasOwn(functions, token)) {
        if (!take('(')) error('请用括号写出 ' + token + ' 的自变量。');
        const arg = sum();
        if (!take(')')) error('请补上函数的右括号。');
        return node((x, p) => functions[token](arg.value(x, p)), order(arg.paramDegree), order(arg.xDegree));
      }
      if (!identifier.test(token)) error('请检查运算符和括号的位置。');
      if (!names.includes(token)) names.push(token);
      const index = names.indexOf(token);
      return node((x, p) => p[index], 1, 0);
    }
    function power() {
      const base = atom();
      if (!take('^')) return base;
      const exponent = unary();
      function degree(baseOrder, exponentOrder) {
        if (exponentOrder) return Infinity;
        if (!baseOrder) return 0;
        if (exponent.paramDegree || exponent.xDegree) return Infinity;
        const fixedPower = exponent.value(0, []);
        if (fixedPower === 1) return baseOrder;
        return fixedPower === 0 ? 0 : Infinity;
      }
      return node((x, p) => Math.pow(base.value(x, p), exponent.value(x, p)), degree(base.paramDegree, exponent.paramDegree), degree(base.xDegree, exponent.xDegree));
    }
    function unary() {
      if (take('+')) return unary();
      if (take('-')) { const term = unary(); return node((x, p) => -term.value(x, p), term.paramDegree, term.xDegree); }
      return power();
    }
    function product() {
      let left = unary();
      while (cursor < tokens.length) {
        const next = tokens[cursor];
        const divide = next === '/';
        if (divide || next === '*') cursor++;
        else if (!(next === '(' || /^[A-Za-z]/.test(next))) break;
        const a = left, b = unary();
        left = divide
          ? node((x, p) => a.value(x, p) / b.value(x, p), a.paramDegree + order(b.paramDegree), a.xDegree + order(b.xDegree))
          : node((x, p) => a.value(x, p) * b.value(x, p), a.paramDegree + b.paramDegree, a.xDegree + b.xDegree);
      }
      return left;
    }
    function sum() {
      let left = product();
      while (tokens[cursor] === '+' || tokens[cursor] === '-') {
        const sign = tokens[cursor++] === '+' ? 1 : -1;
        const a = left, b = product();
        left = node((x, p) => a.value(x, p) + sign * b.value(x, p), Math.max(a.paramDegree, b.paramDegree), Math.max(a.xDegree, b.xDegree));
      }
      return left;
    }
    const root = sum();
    if (cursor !== tokens.length) error('请检查括号及相邻数字之间的运算符。');
    if (!names.length) error('式中至少需要一个待拟合的参数，例如 k。');
    if (names.length > 4) error('每个模型最多可拟合 4 个参数。');
    return { names, tokens, value: root.value, affine: root.paramDegree <= 1, straight: root.xDegree <= 1 };
  }

  const dot = (a, b) => a.reduce((total, value, i) => total + value * b[i], 0);
  // Column scaling and twice-orthogonalized QR avoid forming the normal equations.
  function leastSquares(rows, target) {
    const count = rows[0].length, q = [], r = [], scales = [], result = [];
    for (let column = 0; column < count; column++) {
      const v = rows.map(row => row[column]);
      const scale = Math.hypot(...v);
      if (!(scale > 0) || !Number.isFinite(scale)) return null;
      scales.push(scale);
      for (let i = 0; i < v.length; i++) v[i] /= scale;
      r.push(Array(count).fill(0));
      for (let pass = 0; pass < 2; pass++) {
        for (let k = 0; k < column; k++) {
          const projection = dot(q[k], v);
          r[k][column] += projection;
          for (let i = 0; i < v.length; i++) v[i] -= projection * q[k][i];
        }
      }
      const norm = Math.hypot(...v);
      if (!(norm > 1e-9)) return null;
      r[column][column] = norm;
      q.push(v.map(value => value / norm));
    }
    for (let i = count - 1; i >= 0; i--) {
      let value = dot(q[i], target);
      for (let j = i + 1; j < count; j++) value -= r[i][j] * result[j];
      result[i] = value / r[i][i];
    }
    const scaled = result.map((value, i) => value / scales[i]);
    return scaled.every(Number.isFinite) ? scaled : null;
  }

  function jacobian(model, points, params) {
    return points.map(([x]) => params.map((v, i) => {
      const step = 6e-6 * Math.max(1, Math.abs(v));
      const sample = params.slice();
      sample[i] = v + step;
      const hi = model.value(x, sample);
      sample[i] = v - step;
      const lo = model.value(x, sample);
      if (Number.isFinite(hi) && Number.isFinite(lo)) return (hi - lo) / (2 * step);
      const center = model.value(x, params);
      return Number.isFinite(hi) ? (hi - center) / step : (center - lo) / step;
    }));
  }
  function nonlinear(model, points, start) {
    const residuals = params => points.map(([x, y]) => y - model.value(x, params));
    let params = start.slice(), residual = residuals(params), cost = dot(residual, residual), damping = 0.001;
    if (!Number.isFinite(cost)) return null;
    for (let iteration = 0; iteration < 100; iteration++) {
      const j = jacobian(model, points, params);
      const scales = params.map((_, i) => Math.hypot(...j.map(row => row[i])));
      if (!scales.every(Number.isFinite)) return null;
      const gradient = Math.max(...params.map((_, i) => Math.abs(dot(j.map(row => row[i]), residual)) / (scales[i] || 1)));
      if (cost === 0 || gradient <= 1e-9 * Math.max(Math.sqrt(cost), 1e-12)) {
        return leastSquares(j, residual) ? { params, cost } : null;
      }
      const penalty = scales.map((scale, i) => scales.map((_, k) => i === k ? Math.sqrt(damping) * (scale || 1) : 0));
      const step = leastSquares(j.concat(penalty), residual.concat(scales.map(() => 0)));
      if (!step) return null;
      const trial = params.map((v, i) => v + step[i]), next = residuals(trial), nextCost = dot(next, next);
      if (Number.isFinite(nextCost) && nextCost < cost) {
        const converged = cost - nextCost <= 1e-12 * cost && Math.max(...step.map((s, i) => Math.abs(s) / (1 + Math.abs(trial[i])))) <= 1e-7;
        params = trial; residual = next; cost = nextCost; damping = Math.max(1e-12, damping / 3);
        if (converged && leastSquares(jacobian(model, points, params), residual)) return { params, cost };
      } else if ((damping *= 8) > 1e14) return null;
    }
    return null;
  }
  function parseStart(text, names) {
    const values = names.map(() => 1), seen = new Set();
    for (const pair of text.trim().split(/[,，;\s]+/)) {
      const parts = pair.split('='), i = names.indexOf(parts[0]);
      if (i < 0 || seen.has(i) || parts.length !== 2 || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(parts[1]) || !Number.isFinite(Number(parts[1]))) {
        error('初值请按“a=1, b=0.1”填写，只填写当前公式中的参数。');
      }
      values[i] = Number(parts[1]); seen.add(i);
    }
    return values;
  }
  function fit(formula, points, initial = '') {
    const model = compile(formula), n = model.names.length;
    if (points.length < Math.max(2, n)) error('这个模型至少需要 ' + Math.max(2, n) + ' 个已描的数据点。');
    if (!points.every(p => p.length === 2 && p.every(Number.isFinite))) error('部分实验点缺少读数，请补全或移除这些点。');
    let values;
    if (model.affine) {
      const zero = Array(n).fill(0), units = zero.map((_, i) => zero.map((v, j) => i === j ? 1 : 0));
      const offset = points.map(([x]) => model.value(x, zero));
      const rows = points.map(([x], i) => units.map(unit => model.value(x, unit) - offset[i]));
      if (!offset.every(Number.isFinite) || !rows.every(row => row.every(Number.isFinite))) error('公式在部分数据点上无定义，请检查对数、根号和分母。');
      values = leastSquares(rows, points.map((p, i) => p[1] - offset[i]));
      if (!values) error('这些数据无法独立确定每个参数，请检查横坐标或简化公式。');
    } else {
      const starts = initial.trim() ? [parseStart(initial, model.names)] : [Array(n).fill(1), Array(n).fill(0.1), Array.from({length:n}, (_, i) => i % 2 ? -0.1 : 1)];
      let best = null;
      for (const start of starts) {
        const trial = nonlinear(model, points, start);
        if (trial && (!best || trial.cost < best.cost)) best = trial;
      }
      if (!best) error('未得到可确定的非线性拟合。请检查数据范围、参数初值或简化公式。');
      values = best.params;
    }
    const r2 = determination(model, points, values);
    if (r2 !== null && !Number.isFinite(r2)) error('计算超出数值范围，请检查坐标和公式。');
    return { model, values, r2 };
  }
  function determination(model, points, values) {
    const average = points.reduce((total, p) => total + p[1] / points.length, 0);
    const residual = points.map(([x, y]) => y - model.value(x, values)), sse = dot(residual, residual);
    const centered = points.map(p => p[1] - average), sst = dot(centered, centered);
    if (!Number.isFinite(sse) || !Number.isFinite(sst)) return NaN;
    return points.every(p => p[1] === points[0][1]) || sst === 0 ? null : 1 - sse / sst;
  }
  global.YoungPlotFit = { compile, fit, determination };
})(window);
