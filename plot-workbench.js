/* 学生制图工作台。工作表、绘图元素和手动执行的拟合分别保存。 */
(function(global) {
  'use strict';
  const MAX_ROWS = 160, MAX_LAYERS = 48;
  const fitEngine = global.YoungPlotFit;
  const TT=global.ScientificPlot.typography;
  const esc = v => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const finite = v => /^(?:[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)$/i.test(String(v).trim()) && Number.isFinite(Number(v));
  const fmt = (v, digits = 6) => Number.isFinite(v) ? String(Number(v.toPrecision(digits))) : '—';
  const limited = (v, n = 80) => typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : '';
  const textField = (key, label, value = '', placeholder = '') => ({key, label, value, placeholder, type:'text'});
  const numberField = (key, label, value = '', placeholder = '自动') => ({key, label, value, placeholder, type:'number'});
  const selectField = (key, label, value, options) => ({key, label, value, options, type:'select'});
  const color = value => ({key:'color', label:'颜色', type:'color', value});
  const width = () => selectField('width', '线宽 / px', '2', ['1','1.5','2','3','4','5']);
  const font = value => numberField('size','字号 / px',value);
  const line = () => selectField('dash', '线型', 'solid', [['solid','实线'],['dash','虚线'],['dot','点线']]);
  const position = (x, y) => [numberField('left','水平位置 / %',x), numberField('top','垂直位置 / %',y)];
  const axisFields = () => [numberField('min','最小值'), numberField('max','最大值'), color('#355e76'), width()];
  const tickFields = () => [numberField('step','主刻度间隔'), selectField('side','刻度方向','out',[['out','向外'],['in','向内']]), font('16'), color('#355e76')];
  const labelFields = (label, unit) => [textField('text','轴名','',label), textField('symbol','物理量符号',''), textField('unit','单位','',unit), font('20'), color('#224b69')];
  const sizes = Array.from({length:15}, (_, i) => String(i+4));
  const symbols = [['circle','○ 圆形'],['square','□ 方块'],['triangle','△ 三角形'],['triangle-down','▽ 倒三角形'],['diamond','◇ 菱形'],['cross','× 叉号']];
  const kinds = {
    xAxis: {label:'横轴', group:'坐标', fields:axisFields()},
    yAxis: {label:'纵轴', group:'坐标', fields:axisFields()},
    xTicks: {label:'横轴刻度', group:'坐标', fields:tickFields()},
    yTicks: {label:'纵轴刻度', group:'坐标', fields:tickFields()},
    xLabel: {label:'横轴名称与单位', group:'坐标', fields:labelFields('如 砝码总质量 M', 'kg')},
    yLabel: {label:'纵轴名称与单位', group:'坐标', fields:labelFields('如 标尺均值 n̄', 'mm')},
    series: {label:'散点', group:'数据与拟合', multi:true, fields:[textField('name','图例名称','实验点'),selectField('symbol','散点符号','circle',symbols),selectField('size','符号大小 / px','10',sizes),selectField('fill','符号填充','open',[['open','空心'],['solid','实心']]),color('#17648a'),selectField('connect','点间连线','none',[['none','无'],['solid','实线'],['dash','虚线']])]},
    fit: {label:'拟合曲线', group:'数据与拟合', multi:true, fields:[textField('name','图例名称','拟合曲线'),color('#ba5a3e'), width(),line(),selectField('extent','绘制区间','data',[['data','散点的横坐标范围'],['axis','整个横轴范围']])]},
    equation: {label:'拟合公式标注', group:'数据与拟合', multi:true, fields:[...position('50','92'),font('18'),color('#355e76')]},
    r2: {label:'R² 标注', group:'数据与拟合', multi:true, fields:[...position('50','97'),font('16'),color('#355e76')]},
    title: {label:'图名', group:'图面', fields:[textField('text','图名','','输入图名'),...position('50','7'),font('24'),color('#163f64')]},
    grid: {label:'网格线', group:'图面', fields:[selectField('direction','网格方向','both',[['both','横向和纵向'],['horizontal','横向'],['vertical','纵向']]), color('#dce7ee'),line(),selectField('width','线宽 / px','1',['0.5','1','1.5','2'])]},
    frame: {label:'外框', group:'图面', fields:[color('#7692a2'),width(),line()]},
    legend: {label:'图例', group:'图面', fields:[selectField('corner','位置','tl',[['tl','左上'],['tr','右上'],['bl','左下'],['br','右下']]),font('16'),color('#355e76')]},
    note: {label:'文字标注', group:'图面', multi:true, fields:[textField('text','标注文字','','输入标注'),...position('50','24'),font('18'),color('#355e76')]}
  };
  const palette = ['#17648a','#c16b36','#247e6a','#80529a','#8d6346'];
  const defaults = kind => Object.fromEntries(kinds[kind].fields.map(f => [f.key,f.value]));
  const one = (chart, kind) => chart.layers.find(l => l.kind === kind);
  const byId = (chart, id) => chart.layers.find(l => l.id === id);
  const is = (value, kind) => value && value.kind === kind;
  const emptySheet = () => ({name:'', columns:['X','Y'], rows:[], demo:false, experiment:false});
  function normalize(value) {
    const raw = value && typeof value === 'object' ? value : {};
    const chart = {next:1, layers:[], sheet:emptySheet(), selected:''};
    const s = raw.sheet;
    if (s && Array.isArray(s.columns) && s.columns.length >= 2 && Array.isArray(s.rows)) {
      const columns = s.columns.slice(0, 12).map((c, i) => limited(c, 48) || '列 ' + (i + 1));
      chart.sheet = {name:limited(s.name), columns, demo:s.demo === true, experiment:s.experiment === true, rows:[]};
      for (const r of s.rows.slice(0, MAX_ROWS)) if (r && Array.isArray(r.v)) chart.sheet.rows.push({v:columns.map((_, i) => limited(r.v[i], 32)), record:Number.isInteger(r.record) && r.record >= 0 && r.record < 8 ? r.record : null});
    }
    if (!Array.isArray(raw.layers)) return chart;
    for (const l of raw.layers.slice(0, MAX_LAYERS)) {
      if (!l || !Object.hasOwn(kinds,l.kind) || !/^el-[1-9]\d{0,6}$/.test(l.id) || byId(chart,l.id) || (!kinds[l.kind].multi && one(chart,l.kind))) continue;
      const result = {kind:l.kind, id:l.id, typography:TT.restore(l.typography)};
      for (const f of kinds[l.kind].fields) {
        let v = l[f.key] == null ? f.value : limited(l[f.key]);
        if (f.type === 'color' && !/^#[0-9a-f]{6}$/i.test(v)) v = f.value;
        if (f.type === 'select' && !f.options.some(opt => v === (Array.isArray(opt) ? opt[0] : opt))) v = f.value;
        result[f.key] = v;
      }
      if (is(l,'series')) {
        result.points = (Array.isArray(l.points) ? l.points : []).slice(0, MAX_ROWS).filter(p => p && Number.isFinite(p.x) && Number.isFinite(p.y)).map(p => ({x:p.x, y:p.y, record:Number.isInteger(p.record) && p.record >= 0 && p.record < 8 ? p.record : null, demo:p.demo === true}));
        result.xcol = Number.isInteger(l.xcol) ? l.xcol : 0;
        result.ycol = Number.isInteger(l.ycol) ? l.ycol : 1;
      }
      if (['fit','equation','r2'].includes(l.kind)) result.target = limited(l.target, 16);
      if (is(l,'fit')) {
        result.formula = limited(l.formula, 160); result.initial = limited(l.initial, 100);
        const fit = l.solution;
        result.solution = fit && typeof fit.key === 'string' && fit.key.length < 16000 && Array.isArray(fit.values) && fit.values.length <= 4 && fit.values.every(Number.isFinite) ? {key:fit.key, values:fit.values.slice()} : null;
      }
      chart.layers.push(result);
      chart.next = Math.max(chart.next, Number(l.id.slice(3)) + 1);
    }
    if (Number.isInteger(raw.next) && raw.next < 1e7) chart.next = Math.max(chart.next,raw.next);
    chart.selected = byId(chart, raw.selected) ? raw.selected : chart.layers.at(-1)?.id || '';
    return chart;
  }
  function makeLayer(chart, kind, oldStyle) {
    const n = chart.layers.filter(l => l.kind === kind).length;
    function freeName(base) {
      let i=1;
      while(chart.layers.some(l=>l.name===base+' '+i)) i++;
      return base+' '+i;
    }
    const l = {kind, id:'el-' + chart.next++, typography:{}, ...defaults(kind)};
    if (kind === 'series') {
      Object.assign(l, {name:freeName('散点'), points:[], xcol:0, ycol:chart.sheet.experiment ? 3 : 1, color:palette[n % palette.length]});
      if (oldStyle && symbols.some(([key]) => key === oldStyle.symbol)) l.symbol = oldStyle.symbol;
      if (oldStyle && sizes.includes(String(oldStyle.size))) l.size = String(oldStyle.size);
    }
    if (kind === 'fit') Object.assign(l, {name:freeName('拟合'), color:['#ba5a3e','#286f94','#77528b'][n%3], target:chart.layers.filter(s => is(s,'series')).at(-1)?.id || '',formula:'',initial:'',solution:null});
    if (kind === 'r2' || kind === 'equation') l.target = chart.layers.filter(s => is(s,'fit')).at(-1)?.id || '';
    return l;
  }
  function typographyParts(chart,l){
    if(!l)return [];
    if(['xTicks','yTicks'].includes(l.kind))return [['ticks','刻度数字（整轴）']];
    if(['xLabel','yLabel'].includes(l.kind))return [['title','轴名称'],['symbol','物理量符号'],['unit','单位']];
    if(l.kind==='legend')return [['text','全部图例文字'],...chart.layers.filter(v=>['series','fit'].includes(v.kind)).map(v=>['entry-'+v.id,v.name||kinds[v.kind].label])];
    return ['title','note','equation','r2'].includes(l.kind)?[['text',kinds[l.kind].label]]:[];
  }
  function fontStyle(l,part){
    const base={family:'Arial',size:Number(l.size)||16,color:l.color,bold:l.kind==='title',italic:part==='symbol'};
    const fallback=part.startsWith('entry-')?TT.style(l.typography?.text,base):base;
    return TT.style(l.typography?.[part],fallback);
  }
  function basicChart(c,style){
    c.layers=[];
    for(const kind of ['xAxis','yAxis','xTicks','yTicks','xLabel','yLabel','series']){
      const l=makeLayer(c,kind,style);
      if(kind==='xLabel'||kind==='yLabel'){l.text=kind==='xLabel'?'X':'Y';l.symbol='';l.unit='';}
      if(kind==='series'){l.color='#222222';l.fill='solid';l.symbol='circle';l.size='7';l.points=available(c.sheet,l).map(r=>r.point);l.name='数据点';}
      c.layers.push(l);
    }c.selected=c.layers.at(-1).id;
  }
  function fitKey(l, series) { return JSON.stringify([l.target,l.formula.trim(),l.initial.trim(),series.points.map(p => [p.x,p.y])]); }
  function fitted(chart, l) {
    const series = byId(chart,l.target);
    if (!is(series,'series') || !series.points.length || !l.solution || l.solution.key !== fitKey(l,series)) return null;
    try {
      const model = fitEngine.compile(l.formula), values = l.solution.values;
      if (model.names.length !== values.length) return null;
      const r2 = fitEngine.determination(model,series.points.map(p => [p.x,p.y]),values);
      if (r2 !== null && !Number.isFinite(r2)) return null;
      return {model,values,r2,series};
    } catch { return null; }
  }
  const sameReading = (a,b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a-b) <= 4*Number.EPSILON*Math.max(1,Math.abs(a),Math.abs(b));
  function measurementFit(fit, raw) {
    if (!fit || !fit.model.straight || !fit.series.points.every(p => p.record !== null && sameReading(raw.masses[p.record],p.x) && sameReading(raw.means[p.record],p.y) && p.demo === !!raw.demo)) return null;
    const intercept = fit.model.value(0,fit.values), slope = fit.model.value(1,fit.values) - intercept;
    return Number.isFinite(slope) && Number.isFinite(intercept) ? {slope,intercept,r2:fit.r2,rows:fit.series.points.map(p => p.record).sort((a,b) => a-b)} : null;
  }
  function describe(chart, l, raw, physicalDisplay) {
    const fit = fitted(chart,l);
    if (!fit) return null;
    const physical = measurementFit(fit,raw);
    const shown = physical && physicalDisplay ? physicalDisplay(physical) : null;
    const shownValues = fit.values.map(v => shown && Math.abs(v-physical.slope) <= 1e-10*Math.max(1,Math.abs(v)) ? shown.slope : shown && Math.abs(v-physical.intercept) <= 1e-10*Math.max(1,Math.abs(v)) ? shown.intercept : fmt(v));
    const symbols = fit.model.tokens.map(t => {
      const i = fit.model.names.indexOf(t);
      if (i >= 0) return '(' + shownValues[i] + ')';
      return ({'*':' × ','/':' / ','+':' + ','-':' − '})[t] || t;
    });
    return {...fit, physical, shown, params:fit.model.names.map((s,i) => s + ' = ' + shownValues[i]).join('，'), equation:shown?.equation || 'y = ' + symbols.join(''), r2Text:fit.r2 === null ? '未定义（纵坐标恒定）' : fit.r2.toFixed(5)};
  }
  function recordsSheet(raw, fields, formatMean) {
    if (!raw.masses.some((m,i) => Number.isFinite(m) && (finite(fields['up'+i]) || finite(fields['down'+i])))) throw Error('请先在标尺读数记录中填写数据，或导入坐标文件。');
    const rows = raw.masses.map((x,i) => {
      const up=fields['up'+i], down=fields['down'+i], y=raw.means[i];
      const display = formatMean(up,down);
      const yText = Number.isFinite(y) ? (sameReading(Number(display),y) ? display : fmt(y,15)) : '';
      const xText = Number.isFinite(x) ? (sameReading(Number(x.toFixed(2)),x) ? x.toFixed(2) : String(x)) : '';
      return {record:i,v:[xText,up,down,yText,Number.isFinite(x) && Number.isFinite(raw.g) ? fmt(x*raw.g,15) : '']};
    });
    return {name:'标尺读数记录', experiment:true, demo:!!raw.demo, columns:['总质量 M / kg','增载 n′ / mm','减载 n″ / mm','标尺均值 n̄ / mm','拉力 F / N'],rows};
  }
  function fileSheet(text, name) {
    const lines = text.replace(/^\uFEFF/,'').trim().split(/\r\n|\n|\r/).filter(row => row.trim());
    if (!lines.length) throw Error('文件为空。');
    const separator = lines[0].includes('\t') ? '\t' : lines[0].includes(',') ? ',' : '，';
    function cells(row) {
      const result = []; let field = '', quoted = false;
      for (let i=0;i<row.length;i++) {
        const c = row[i];
        if (c === '"') { if (quoted && row[i+1] === '"') { field += '"'; i++; } else quoted = !quoted; }
        else if (!quoted && c === separator) { result.push(field.trim()); field=''; } else field+=c;
      }
      if (quoted) throw Error('文件中的引号未配对。');
      result.push(field.trim()); return result;
    }
    const first = cells(lines[0]), count = first.length;
    if (count < 2 || count > 12) throw Error('坐标文件需要 2 至 12 列，用逗号或制表符分隔。');
    const hasHeader = first.some(v => v && !finite(v));
    const columns = hasHeader ? first.map((s,i) => s.slice(0,48) || '列 '+(i+1)) : first.map((_,i) => i < 2 ? ['X','Y'][i] : '列 '+(i+1));
    const rows = lines.slice(hasHeader ? 1 : 0).map((row,i) => {
      const v = cells(row);
      if (v.length !== count || v.some(s => s.length > 32 || (s && !finite(s)))) throw Error('文件第 ' + (i+(hasHeader?2:1)) + ' 行的列数或数值有误。');
      return {v,record:null};
    });
    if (!rows.length || rows.length > MAX_ROWS) throw Error('坐标文件需要 1 至 ' + MAX_ROWS + ' 行数据。');
    return {name:limited(name),columns,rows,experiment:false,demo:false};
  }
  function available(sheet, series) {
    if (!series || series.xcol === series.ycol) return [];
    return sheet.rows.flatMap((row,i) => {
      const x=row.v[series.xcol], y=row.v[series.ycol];
      if (!finite(x) || !finite(y)) return [];
      return [{i, point:{x:Number(x),y:Number(y),demo:sheet.demo,record:sheet.experiment && series.xcol === 0 && series.ycol === 3 ? row.record : null}}];
    });
  }
  const plot = {left:114,right:916,top:82,bottom:496};
  const dashAttr = style => style === 'dash' ? ' stroke-dasharray="9 6"' : style === 'dot' ? ' stroke-dasharray="2 5"' : '';
  const coord = n => Number(n.toFixed(3));
  const svgText = value => '<tspan>' + (global.YoungMath ? global.YoungMath.svgText(String(value)) : esc(value)) + '</tspan>';
  function niceStep(span) {
    const approx = span/6, power = 10 ** Math.floor(Math.log10(approx));
    return ([1,2,2.5,5,10].find(n => n*power >= approx) || 10)*power;
  }
  function scale(points, key, axis, ticks, errors) {
    const base = key === 'x' ? 10 : 100, name = key === 'x' ? '横轴' : '纵轴';
    const values = points.map(p => p[key]);
    let low = values.length ? Math.min(...values) : 0, high = values.length ? Math.max(...values) : base;
    const span = high-low || Math.abs(low)*0.2 || base;
    if (values.length) { low -= span*0.07; high += span*0.07; }
    let interval = niceStep(high-low);
    low = Math.floor(low/interval)*interval;
    high = Math.ceil(high/interval)*interval;
    for (const [key,value] of [['最小值',axis?.min],['最大值',axis?.max],['刻度间隔',ticks?.step]]) {
      if (value && !finite(value)) errors.push(name+key+'须为有限数值。');
    }
    if (axis?.min && finite(axis.min)) low = Number(axis.min);
    if (axis?.max && finite(axis.max)) high = Number(axis.max);
    interval = ticks?.step && finite(ticks.step) ? Number(ticks.step) : niceStep(high-low);
    if (!Number.isFinite(high-low) || !(high>low)) { errors.push(name+'最大值须大于最小值，请检查范围。'); return {low:0,high:base,ticks:[]}; }
    if (!Number.isFinite(interval) || !(interval>0) || (high-low)/interval > 55 || low+interval === low) { errors.push(name+'刻度间隔须为正数，每轴最多显示 56 个主刻度。'); return {low,high,ticks:[]}; }
    const start = Math.ceil(low/interval-1e-10)*interval, marks=[];
    for(let i=0;i<57;i++) {
      const v=start+i*interval;
      if(v>high+interval*1e-9) break;
      marks.push(Math.abs(v)<interval*1e-10 ? 0 : Number(v.toPrecision(13)));
    }
    return {low,high,ticks:marks};
  }
  function marker(l,x,y,hint='') {
    const r=Number(l.size)/2, edges = l.symbol === 'diamond' ? [[0,-1],[1,0],[0,1],[-1,0]] : l.symbol === 'triangle-down' ? [[-1,-0.86],[1,-0.86],[0,0.86]] : [[0,-0.86],[1,0.86],[-1,0.86]];
    let shape;
    if(l.symbol === 'circle') shape=`<circle r="${r}"/>`;
    else if(l.symbol === 'square') shape=`<rect x="${-r}" y="${-r}" width="${2*r}" height="${2*r}"/>`;
    else if(l.symbol === 'cross') shape=`<path d="M ${-r} ${-r} L ${r} ${r} M ${r} ${-r} L ${-r} ${r}"/>`;
    else shape=`<polygon points="${edges.map(([a,b])=>[a*r,b*r].join(',')).join(' ')}"/>`;
    return `<g transform="translate(${coord(x)} ${coord(y)})" fill="${l.fill === 'solid' ? l.color : '#fff'}" stroke="${l.color}" stroke-linejoin="round" stroke-width="2"${hint?' data-plotted-point=""':''}>${hint?'<title>'+esc(hint)+'</title>':''}${shape}</g>`;
  }
  function scene(chart, raw, physicalDisplay, uid='yp-figure', held=null) {
    const errors=[], reports = new Map();
    const series = chart.layers.filter(l => is(l,'series'));
    const points = series.flatMap(l => l.points);
    const limits = key => held ? {min:String(held[key].low),max:String(held[key].high)} : one(chart,key+'Axis');
    const x=scale(points,'x',limits('x'),one(chart,'xTicks'),errors), y=scale(points,'y',limits('y'),one(chart,'yTicks'),errors);
    const {left,right,top,bottom} = plot, w=right-left, h=bottom-top;
    const px=v=>left+w*((v-x.low)/(x.high-x.low)), py=v=>bottom-h*((v-y.low)/(y.high-y.low));
    const inside=p=>p.x>=x.low && p.x<=x.high && p.y>=y.low && p.y<=y.high;
    const lineTag=(x1,y1,x2,y2,l)=>`<line x1="${coord(x1)}" y1="${coord(y1)}" x2="${coord(x2)}" y2="${coord(y2)}" stroke="${l.color}" stroke-width="${l.width||1.5}"${dashAttr(l.dash)}/>`;
    const hit=(l,part)=>' data-yp-font-owner="'+l.id+'" data-yp-font-target="'+part+'"';
    const styledValue=(l,part,value)=>{const raw=svgText(value);return l.typography?.[part]?raw.replace(/ font-style="(?:italic|normal)"/g,''):raw;};
    const label=(tx,ty,value,l,extra='',part='text',anchor='middle')=>'<text x="'+coord(tx)+'" y="'+coord(ty)+'" text-anchor="'+anchor+'" aria-label="'+esc(value)+'"'+TT.attrs(fontStyle(l,part))+hit(l,part)+extra+'>'+styledValue(l,part,value)+'</text>';
    const axisLabel=(l,x,y,extra='')=>{
      const span=(part,value)=>value?'<tspan'+TT.attrs(fontStyle(l,part))+hit(l,part)+'>'+esc(value)+'</tspan>':'';
      const content=span('title',l.text+(l.text&&l.symbol?' ':''))+span('symbol',l.symbol||'')+span('unit',l.unit?' / '+l.unit:'');
      return '<text x="'+coord(x)+'" y="'+coord(y)+'" text-anchor="middle" xml:space="preserve"'+hit(l,l.text?'title':l.symbol?'symbol':'unit')+extra+'>'+content+'</text>';
    };
    const groups=[];
    const add=(l,markup) => { if (markup) groups.push(`<g data-layer="${l.kind}" data-layer-id="${l.id}">${markup}</g>`); };
    const clipped=markup=>`<g clip-path="url(#${uid}-clip)">${markup}</g>`;
    for(const l of chart.layers.filter(l => is(l,'fit'))) { const report=describe(chart,l,raw,physicalDisplay); if(report) reports.set(l.id,report); }
    if (!errors.length) {
      const grid=one(chart,'grid');
      if(grid) add(grid,(grid.direction==='horizontal'?'':x.ticks.map(v=>lineTag(px(v),top,px(v),bottom,grid)).join(''))+(grid.direction==='vertical'?'':y.ticks.map(v=>lineTag(left,py(v),right,py(v),grid)).join('')));
      const frame=one(chart,'frame');
      if(frame) add(frame,`<rect x="${left}" y="${top}" width="${w}" height="${h}" fill="none" stroke="${frame.color}" stroke-width="${frame.width}"${dashAttr(frame.dash)}/>`);
      const horizontal=one(chart,'xAxis'), vertical=one(chart,'yAxis');
      if(horizontal) add(horizontal,lineTag(left,bottom,right,bottom,horizontal));
      if(vertical) add(vertical,lineTag(left,top,left,bottom,vertical));
      const xt=one(chart,'xTicks'), yt=one(chart,'yTicks');
      if(xt) add(xt,x.ticks.map(v=>lineTag(px(v),bottom,px(v),bottom+(xt.side==='in'?-7:7),xt)+label(px(v),bottom+10+fontStyle(xt,'ticks').size,fmt(v,10),xt,'','ticks')).join(''));
      if(yt) add(yt,y.ticks.map(v=>lineTag(left,py(v),left+(yt.side==='in'?7:-7),py(v),yt)+label(left-13,py(v),fmt(v,10),yt,' dy=".35em"','ticks','end')).join(''));
      const xl=one(chart,'xLabel'), yl=one(chart,'yLabel');
      const axisText=l=>[l.text,l.symbol,l.unit].filter(Boolean).join(' ');
      if(xl && axisText(xl)) add(xl,axisLabel(xl,(left+right)/2,558));
      if(yl && axisText(yl)) add(yl,axisLabel(yl,0,0,` transform="translate(30 ${(top+bottom)/2}) rotate(-90)"`));
      for(const l of chart.layers.filter(l=>is(l,'fit'))) {
        const f=reports.get(l.id); if(!f) continue;
        const dataX=f.series.points.map(p=>p.x);
        const a=l.extent==='axis'?x.low:Math.max(x.low,Math.min(...dataX)), b=l.extent==='axis'?x.high:Math.min(x.high,Math.max(...dataX));
        if(!(a<b)) continue;
        const parts=[]; let previous=null;
        for(let i=0;i<=300;i++) {
          const vx=a+(b-a)*(i/300), vy=f.model.value(vx,f.values), cy=py(vy);
          if(!Number.isFinite(cy) || Math.abs(cy)>1e7) { previous=null; continue; }
          const jump=previous!==null && (previous<top && cy>bottom || previous>bottom && cy<top);
          parts.push(`${previous===null||jump?'M':'L'}${coord(px(vx))} ${coord(cy)}`); previous=cy;
        }
        if(parts.length) add(l,clipped(`<path d="${parts.join(' ')}" fill="none" stroke="${l.color}" stroke-width="${l.width}"${dashAttr(l.dash)}/>`));
      }
      for(const l of series) {
        let marks='';
        if(l.connect!=='none' && l.points.length>1) {
          const coords=l.points.map(p=>[px(p.x),py(p.y)]);
          if(coords.every(pair=>pair.every(v=>Number.isFinite(v)&&Math.abs(v)<1e7))) marks+=clipped(`<polyline points="${coords.map(p=>p.map(coord).join(',')).join(' ')}" fill="none" stroke="${l.color}" stroke-width="1.5"${dashAttr(l.connect)}/>`);
        }
        add(l,marks+l.points.filter(inside).map(p=>marker(l,px(p.x),py(p.y),`x = ${fmt(p.x)}，y = ${fmt(p.y)}`)).join(''));
      }
      const legend=one(chart,'legend');
      if(legend) {
        const entries=chart.layers.filter(l=>is(l,'series') && l.points.length || is(l,'fit') && reports.has(l.id));
        if(entries.length) {
          const fs=Math.max(...entries.map(v=>fontStyle(legend,'entry-'+v.id).size)), rowH=fs*1.55, maxRows=Math.max(1,Math.floor((h-36)/rowH)), columns=Math.ceil(entries.length/maxRows);
          const charWidth=s=>Array.from(s).reduce((v,c)=>v+(/[^\x00-\xff]/.test(c)?1:0.6),0);
          const colW=Math.min((w-32)/columns,Math.max(105,Math.max(...entries.map(l=>charWidth(l.name || kinds[l.kind].label)))*fs+55)), height=Math.min(maxRows,entries.length)*rowH+14;
          const ox=legend.corner.endsWith('l')?left+13:right-colW*columns-13, oy=legend.corner.startsWith('t')?top+13:bottom-height-13;
          let body=`<rect x="${ox}" y="${oy}" width="${colW*columns}" height="${height}" rx="3" fill="#fff" fill-opacity=".95" stroke="#ccdce5"/>`;
          entries.forEach((l,i)=>{
            const lx=ox+Math.floor(i/maxRows)*colW, ly=oy+7+(i%maxRows+0.5)*rowH;
            body+=is(l,'series')?marker(l,lx+18,ly):lineTag(lx+8,ly,lx+29,ly,l);
            let name=l.name||kinds[l.kind].label;
            const entryPart='entry-'+l.id,entrySize=fontStyle(legend,entryPart).size;if(charWidth(name)*entrySize>colW-39) { while(name.length && charWidth(name+'…')*entrySize>colW-39) name=name.slice(0,-1); name+='…'; }
            body+=label(lx+35,ly,name,legend,' dy=".35em"',entryPart,'start');
          });
          add(legend,body);
        }
      }
    }
    for(const l of chart.layers.filter(l=>['title','note','equation','r2'].includes(l.kind))) {
      const value=l.kind==='equation'?reports.get(l.target)?.equation:l.kind==='r2'? (reports.has(l.target)?'R² = '+reports.get(l.target).r2Text:'') : l.text;
      if(!value) continue;
      if(![l.left,l.top].every(v=>finite(v) && Number(v)>=0 && Number(v)<=100)) { errors.push(kinds[l.kind].label+'的位置须在 0 至 100% 之间。'); continue; }
      add(l,label(9.6*Number(l.left),6.4*Number(l.top),value,l));
    }
    const title = one(chart,'title')?.text || '学生制图';
    const demo=points.some(p=>p.demo);
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="640" viewBox="0 0 960 640" role="img" aria-label="${esc(title)}" style="font-family:Arial,'PingFang SC','Microsoft YaHei',sans-serif"><title>${esc(title)}</title><desc>${chart.layers.length} 个自选元素，${points.length} 个数据点，${reports.size} 条已拟合曲线。</desc><defs><clipPath id="${uid}-clip"><rect x="${left}" y="${top}" width="${w}" height="${h}"/></clipPath></defs><rect width="960" height="640" fill="#fff"/>${groups.join('')}${demo?'<text x="938" y="624" text-anchor="end" fill="#93551a" font-size="14">演示数据</text>':''}</svg>`;
    return {svg, x, y, reports, errors, painted:groups.length>0, outside:points.filter(p=>!inside(p)).length, pointCount:points.length};
  }
  const button=(action,label,primary=false)=>`<button type="button" class="yd-button${primary?'':' yd-quiet'}" data-paction="${action}">${label}</button>`;
  const options=(items,selected)=>items.map(item=>{ const [v,label]=Array.isArray(item)?item:[item,item]; return `<option value="${esc(v)}"${String(v)===String(selected)?' selected':''}>${esc(label)}</option>`; }).join('');
  function field(f,l) {
    const attrs=`data-prop="${f.key}"`, val=esc(l[f.key]);
    const input=f.type==='select'?`<select ${attrs}>${options(f.options,l[f.key])}</select>`:
      `<input ${attrs} type="${f.type==='color'?'color':'text'}" value="${val}"${f.type==='number'?' inputmode="decimal"':''} placeholder="${esc(f.placeholder||'')}" maxlength="${f.type==='number'?32:80}">`;
    return `<label>${f.label}${input}</label>`;
  }
  function mount(host, api, uid) {
    host.classList.add('yp','ym-no-typeset');
    host.innerHTML=`<style>${TT.css+'.yp-paper [data-yp-font-target]{cursor:text}'}</style><div class="yp-head"><div><div class="yd-kicker">实验制图</div><h3>制图工作台</h3></div>${button('expand','展开工作区')}</div>
      <p class="yp-intro">导入数据后可从 X、Y 基础散点图开始。点击图中的文字可修改字体，其他图形元素可自由添加和调整。</p>
      <div class="yp-home"><div class="yp-panels"><div class="yp-modes" role="group" aria-label="制图方式"><button type="button" data-paction="guided" aria-pressed="true">分步制图</button><button type="button" data-paction="general" aria-pressed="false" title="误差棒、项目文件与已有图稿">通用制图与项目</button></div><div class="yp-body">
        <section class="yp-sheet-area" aria-label="制图数据"><div class="yp-section-head"><h4>工作表</h4><span data-sheet-status></span></div>
          <div class="yp-actions">${button('load-records','导入实验记录')}${button('load-file','导入坐标文件')}${button('basic','生成基础图')}<input type="file" data-plot-file accept=".csv,.tsv,.txt,text/csv" hidden></div>
          <p class="yp-help">可一键取用上方读数，或导入以逗号、制表符分隔的数值列。</p>
          <details class="yp-sheet-details"><summary>查看与编辑数据</summary><div data-sheet-table></div><div class="yp-actions">${button('add-row','添加空白行')}</div></details>
        </section>
        <section class="yp-chart-area" aria-label="制图画布"><div class="yp-section-head"><h4>画布</h4><span data-canvas-status></span></div>
          <div class="yp-add"><label>图形元素<select data-kind></select></label>${button('add','添加元素',true)}</div>
          <div class="yp-chips" role="group" aria-label="选择已添加的元素"></div>
          <div data-yp-fontbar></div><div class="yp-paper"><div data-plot-preview></div><div class="yp-empty" data-empty><b>空白画布</b><span>从上方选一个元素开始作图</span></div></div>
          <p class="yp-warning" data-plot-warning aria-live="polite" hidden></p>
          <div class="yp-export">${button('svg','导出 SVG')}${button('png','导出高清 PNG')}</div>
        </section>
        <section class="yp-inspector" data-inspector aria-label="元素设置" hidden><div class="yp-section-head"><h4 data-editor-heading>元素设置</h4>${button('remove','移除此元素')}</div><div data-editor></div></section>
        <p class="yp-message" role="status" aria-live="polite" data-message></p>
      </div><div data-general-panel hidden></div></div></div><dialog class="yp-dialog" aria-label="制图工作台"><div class="yp-dialog-head"><h3>制图工作台</h3>${button('collapse','收起工作区')}</div><div class="yp-dialog-slot"></div></dialog>`;
    const $=s=>host.querySelector(s), sheetTable=$('[data-sheet-table]'), editor=$('[data-editor]'), preview=$('[data-plot-preview]');
    const panels=$('.yp-panels'), body=$('.yp-body'), general=$('[data-general-panel]'), dialog=$('.yp-dialog'), picker=$('[data-kind]');
    const chart=()=>api.getChart(), active=()=>byId(chart(),chart().selected);
    let current=null, picking=false, held=null, editingPoint=null, previous=null, ticket=0, destroyed=false, generalController=null,fontSelection=null;
    const message=(s='')=>{ $('[data-message]').textContent=s; };
    function persist() {
      const c=chart();
      for(const l of c.layers.filter(s=>is(s,'fit') && s.solution && s.solution.key)) {
        const source=byId(c,l.target);
        if(!is(source,'series') || l.solution.key!==fitKey(l,source)) l.solution={key:'',values:[]};
      }
      api.changed();
    }
    const snapshot=()=>{ previous=JSON.stringify(chart()); };
    const title=l=>l.name || (is(l,'note') && l.text ? l.text.slice(0,12) : kinds[l.kind].label);
    function renderSheet(rebuild=true) {
      const s=chart().sheet;
      $('[data-sheet-status]').textContent=(s.name ? s.name+' · ' : '')+s.rows.length+' 行 × '+s.columns.length+' 列'+(s.demo?' · 演示':'');
      if(!rebuild) return;
      sheetTable.innerHTML=`<div class="yp-table-scroll"><table><thead><tr><th scope="col">行</th>${s.columns.map(c=>`<th scope="col">${esc(c)}</th>`).join('')}<th scope="col"><span class="yp-sr">操作</span></th></tr></thead><tbody>${s.rows.map((r,i)=>`<tr><th scope="row">${i+1}</th>${r.v.map((v,j)=>`<td><input data-cell="${i},${j}" inputmode="decimal" aria-label="第 ${i+1} 行 ${esc(s.columns[j])}" value="${esc(v)}" maxlength="32"${v&&!finite(v)?' aria-invalid="true"':''}></td>`).join('')}<td><button type="button" class="yp-link" data-delete-row="${i}" aria-label="删除第 ${i+1} 行">删除</button></td></tr>`).join('')}</tbody></table></div>`;
    }
    function renderPicker(preferred) {
      const c=chart(), chosen=preferred||picker.value;
      const groups=['坐标','数据与拟合','图面'];
      picker.innerHTML=groups.map(group=>`<optgroup label="${group}">${Object.entries(kinds).filter(([,def])=>def.group===group).map(([k,def])=>`<option value="${k}"${!def.multi && one(c,k)?' disabled':''}>${esc(def.label)}</option>`).join('')}</optgroup>`).join('');
      picker.value=Array.from(picker.options).some(o=>o.value===chosen && !o.disabled)?chosen:Array.from(picker.options).find(o=>!o.disabled)?.value||'';
    }
    function chips() {
      const c=chart(), box=$('.yp-chips');
      box.hidden=!c.layers.length;
      box.innerHTML=c.layers.map(l=>`<button type="button" data-select-layer="${l.id}" aria-pressed="${l.id===c.selected}" title="编辑${esc(kinds[l.kind].label)}">${esc(title(l))}</button>`).join('');
    }
    function targetSelect(l,kind,label) {
      const items=chart().layers.filter(s=>s.kind===kind).map(s=>[s.id,title(s)]);
      return `<label>${label}<select data-prop="target">${options([['','请选择'+(kind==='fit'?'拟合曲线':'散点组')],...items],l.target)}</select></label>`;
    }
    function seriesEditor(l) {
      const s=chart().sheet;
      const cols=s.columns.map((v,i)=>[i,v]);
      return `<div class="yp-coordinates"><div class="yp-fields"><label>X 数据列<select data-col="xcol">${options(cols,l.xcol)}</select></label><label>Y 数据列<select data-col="ycol">${options(cols,l.ycol)}</select></label></div>
        <div class="yp-rowplot"><label>工作表数据行<select data-source-row></select></label>${button('plot-row','描入这一行')}${button('plot-all','绘制整组')}</div>
        <p class="yp-help" data-column-hint></p>
        <div class="yp-fields yp-manual"><label>X 坐标<input data-manual-x inputmode="decimal" maxlength="32"></label><label>Y 坐标<input data-manual-y inputmode="decimal" maxlength="32"></label></div>
        <div class="yp-actions">${button('manual','添加坐标点')}${button('cancel-edit','取消修改')}${button('pick','在画布上描点')}</div>
        <details class="yp-points"><summary data-point-count>已描点</summary><div data-point-list></div></details></div>`;
    }
    function updateSeries(l) {
      if(!is(l,'series') || !$('[data-source-row]')) return;
      const rows=available(chart().sheet,l), sel=$('[data-source-row]'), old=sel.value;
      const ordered=rows.map(({i,point:p})=>[i,`第 ${i+1} 行　(${fmt(p.x)}, ${fmt(p.y)})`]);
      sel.innerHTML=options(ordered.length?ordered:[['','暂无可用数据行']],old);
      const same=l.xcol===l.ycol;
      $('[data-column-hint]').textContent=same?'请为 X、Y 选择不同的数据列。':rows.length?`可用 ${rows.length} 行。“绘制整组”会用这些坐标替换本组散点。`:'可导入工作表，或在下方直接填写坐标。';
      for(const a of ['plot-row','plot-all']) $(`[data-paction="${a}"]`).disabled=!rows.length;
      $('[data-point-count]').textContent='已描点（'+l.points.length+'）';
      $('[data-point-list]').innerHTML=l.points.length?`<div class="yp-table-scroll"><table><thead><tr><th>点</th><th>X</th><th>Y</th><th>操作</th></tr></thead><tbody>${l.points.map((p,i)=>`<tr><th>${i+1}</th><td>${fmt(p.x,12)}</td><td>${fmt(p.y,12)}</td><td><button type="button" class="yp-link" data-edit-point="${i}">修改</button><button type="button" class="yp-link" data-delete-point="${i}">移除</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="yp-help">本组尚未描点。</p>';
      $('[data-paction="manual"]').textContent=editingPoint===null?'添加坐标点':'保存坐标';
      $('[data-paction="cancel-edit"]').hidden=editingPoint===null;
      $('[data-paction="pick"]').setAttribute('aria-pressed',String(picking));
      $('.yp-paper').classList.toggle('yp-picking',picking);
    }
    function fitEditor(l) {
      return `<div class="yp-model">${targetSelect(l,'series','拟合数据组')}
        <label>自定义拟合公式<input data-prop="formula" class="yp-formula" placeholder="例如 y = k*x + b" value="${esc(l.formula)}" maxlength="160" spellcheck="false" autocomplete="off"></label>
        <p class="yp-help">x 或 M 表示横坐标。可输入 y = kx、y = ax² + bx + c 或 y = a*exp(b*x)。</p>
        <details><summary>函数与参数初值</summary><p class="yp-help">支持四则运算、幂、括号、exp、ln、log（常用对数）、sqrt、abs、sin 和 cos。可用 a、b、c、d、k、m、p 及数字后缀，最多同时拟合 4 个参数。</p><label>非线性拟合初值（可选）<input data-prop="initial" value="${esc(l.initial)}" placeholder="a=1, b=0.1" maxlength="100"></label></details>
        <div class="yp-actions">${button('fit','执行拟合',true)}</div><div class="yp-fit-result" data-fit-status aria-live="polite"></div></div>`;
    }
    function renderFontbar(){
      const l=active(),parts=typographyParts(chart(),l),bar=$('[data-yp-fontbar]');
      if(!parts.length){bar.innerHTML='<p class="plot-font-hint">点击图中的文字、刻度或图例即可设置字体。</p>';fontSelection=null;return;}
      if(!fontSelection||fontSelection.id!==l.id||!parts.some(([v])=>v===fontSelection.part))fontSelection={id:l.id,part:parts[0][0]};
      bar.innerHTML=TT.controls(fontStyle(l,fontSelection.part),parts,fontSelection.part,'yp',uid+'-fonts',kinds[l.kind].label);
    }
    function renderEditor() {
      const l=active(); $('[data-inspector]').hidden=!l;renderFontbar();
      $('.yp-paper').classList.toggle('yp-picking',!!l && is(l,'series') && picking);
      if(!l) { editor.innerHTML=''; return; }
      $('[data-editor-heading]').textContent='编辑'+kinds[l.kind].label;
      const fields=`<div class="yp-fields">${kinds[l.kind].fields.filter(f=>!(typographyParts(chart(),l).length&&['size','color'].includes(f.key))).map(f=>field(f,l)).join('')}</div>`;
      let content='';
      if(is(l,'series')) content=seriesEditor(l);
      if(is(l,'fit')) content=fitEditor(l);
      if(is(l,'equation') || is(l,'r2')) content=`<div class="yp-model">${targetSelect(l,'fit','标注哪条拟合曲线')}</div>`;
      editor.innerHTML=content+(is(l,'series')||is(l,'fit')?`<details class="yp-style"><summary>样式与图例名称</summary>${fields}</details>`:fields);
      updateSeries(l);
    }
    function paint() {
      const c=chart(),l=active(), raw=api.getResult();
      current=scene(c,raw,api.physicalDisplay,uid,picking?held:null);
      preview.innerHTML=current.svg;if(fontSelection&&preview.querySelectorAll)preview.querySelectorAll('[data-yp-font-owner="'+fontSelection.id+'"][data-yp-font-target="'+fontSelection.part+'"]').forEach(n=>n.classList.add('plot-font-active'));
      $('[data-canvas-status]').textContent=c.layers.length+' 个元素 · '+current.pointCount+' 个点';
      const empty=$('[data-empty]'); empty.hidden=current.painted || !!current.errors.length;
      empty.querySelector('b').textContent=c.layers.length?'等待绘制':'空白画布';
      empty.querySelector('span').textContent=!l?'从上方选一个元素开始作图':is(l,'series')?'在元素设置中选列描点或填写坐标':is(l,'fit')?'选择散点组，输入公式并执行拟合':['equation','r2','legend'].includes(l.kind)?'添加散点或完成拟合后可显示此元素':'在元素设置中填写内容';
      const issues=current.errors.slice();
      if(current.outside) issues.push(current.outside+' 个散点在当前范围外，可调整坐标轴范围。');
      const warn=$('[data-plot-warning]'); warn.hidden=!issues.length; warn.textContent=issues.join(' ');
      for(const a of ['svg','png']) $(`[data-paction="${a}"]`).disabled=!current.painted || !!current.errors.length;
      if(is(l,'fit') && $('[data-fit-status]')) {
        const f=current.reports.get(l.id);
        let status=f?`${f.series.points.length} 个点　${f.params}　R² = ${f.r2Text}`:l.solution?'数据或公式已改动，请重新执行拟合。':'等待执行拟合';
        if(f?.shown) status+='\n'+f.shown.equation+(f.shown.modulus?'　E = '+f.shown.modulus+' GPa':'');
        $('[data-fit-status]').textContent=status;
      }
    }
    function rebuild() { renderSheet(); renderPicker(); chips(); renderEditor(); paint(); }
    function changeStructure() { persist(); renderPicker(); chips(); renderEditor(); paint(); }
    function select(id,part) { chart().selected=id; fontSelection=part?{id,part}:null;picking=false; editingPoint=null; message(); changeStructure(); }
    function setSheet(sheet) {
      const c=chart(); c.sheet=sheet;
      if(!c.layers.length)basicChart(c,api.legacyStyle());
      for(const l of c.layers.filter(s=>is(s,'series'))) {
        l.xcol=Math.min(l.xcol,sheet.columns.length-1);
        l.ycol=sheet.experiment ? 3 : Math.min(l.ycol,sheet.columns.length-1);
      }
      persist(); rebuild(); $('.yp-sheet-details').open=true;
      message('工作表已载入。首次导入生成 X/Y 基础图；已有图稿保持原图层。也可点击“生成基础图”重新开始。');
    }
    function addPoint(l,p) {
      if(l.points.length>=MAX_ROWS) throw Error('每组最多可绘制 '+MAX_ROWS+' 个点。');
      l.points.push(p);
    }
    function editedPoints(l, msg) { persist(); updateSeries(l); paint(); message(msg); }
    function cancelEdit() {
      editingPoint=null;
      if($('[data-manual-x]')) { $('[data-manual-x]').value=''; $('[data-manual-y]').value=''; }
    }
    function picked(event) {
      const l=active(), svg=preview.querySelector('svg');
      if(!picking || !is(l,'series') || !svg || current.errors.length) return;
      const pos=svg.createSVGPoint(), matrix=svg.getScreenCTM();
      if(!matrix) return;
      pos.x=event.clientX; pos.y=event.clientY;
      const p=pos.matrixTransform(matrix.inverse());
      if(p.x<plot.left || p.x>plot.right || p.y<plot.top || p.y>plot.bottom) { message('请在坐标绘图区内点击。'); return; }
      const x=current.x.low+(p.x-plot.left)/(plot.right-plot.left)*(current.x.high-current.x.low);
      const y=current.y.low+(plot.bottom-p.y)/(plot.bottom-plot.top)*(current.y.high-current.y.low);
      addPoint(l,{x:Number(x.toPrecision(6)),y:Number(y.toPrecision(6)),demo:false,record:null});
      editedPoints(l,'已在画布上描点。可在“已描点”中精确修改坐标。');
    }
    function change(event) {
      const t=event.target, c=chart(), l=active();
      if(t.dataset.ypFontPart!==undefined){if(event.type!=='change'||!l)return;const part=t.value;if(typographyParts(c,l).some(([v])=>v===part)){fontSelection={id:l.id,part};renderFontbar();paint();}return;}
      if(t.dataset.ypFontKey!==undefined){if(event.type!=='change'||!l||!fontSelection||fontSelection.id!==l.id)return;const key=t.dataset.ypFontKey,part=fontSelection.part,value=t.type==='checkbox'?t.checked:key==='size'?Number(t.value):t.value;if(key==='size'&&(!Number.isFinite(value)||value<6||value>96)){message('字号须为 6–96 px。');renderFontbar();return;}if(key==='family'&&(!String(value).trim()||String(value).trim().length>80||!/^[\p{L}\p{N} _.-]+$/u.test(String(value).trim()))){message('请输入有效字体名称。');renderFontbar();return;}if(!Object.hasOwn(fontStyle(l,part),key))return;
        if(l.kind==='legend'&&part==='text'){const old=TT.style({...fontStyle(l,part),[key]:value});l.typography={...(l.typography||{}),text:old};for(const k of Object.keys(l.typography))if(k.startsWith('entry-'))l.typography[k]=TT.style({...l.typography[k],[key]:value});}else l.typography={...(l.typography||{}),[part]:TT.style({...fontStyle(l,part),[key]:value})};
        persist();renderFontbar();paint();message('已更新选中文字的字体。');return;
      }
      if(t.dataset.cell!==undefined) {
        if(event.type!=='input') return;
        ticket++;
        const [i,j]=t.dataset.cell.split(',').map(Number); c.sheet.rows[i].v[j]=t.value; c.sheet.rows[i].record=null;
        t.setAttribute('aria-invalid',String(!!t.value&&!finite(t.value))); persist(); updateSeries(l);
      } else if(t.dataset.col && l && event.type==='change') {
        l[t.dataset.col]=Number(t.value); persist(); updateSeries(l);
      } else if(t.dataset.prop && l) {
        if((t.tagName==='SELECT') !== (event.type==='change')) return;
        l[t.dataset.prop]=t.value; persist(); paint(); message();
        if(t.dataset.prop==='name' || (t.dataset.prop==='text' && l.kind==='note')) chips();
      }
    }
    async function loadFile(file) {
      const turn=++ticket, original=chart().sheet;
      if(!file) return;
      if(file.size>128*1024) {message('文件超过 128 KB。');return;}
      try {
        const raw=await file.text(); if(turn!==ticket || destroyed || chart().sheet!==original) return;
        setSheet(fileSheet(raw,file.name));
      } catch(e) { if(!destroyed && turn===ticket) message(e.message); }
    }
    function mode(generic) {
      if(generic && !generalController) generalController=api.openGeneral(general);
      body.hidden=generic;
      general.hidden=!generic;
      $('[data-paction="guided"]').setAttribute('aria-pressed', String(!generic));
      $('[data-paction="general"]').setAttribute('aria-pressed', String(generic));
    }
    function open() {
      if(dialog.open) return;
      $('.yp-dialog-slot').appendChild(panels); dialog.showModal();
    }
    function collapse() {
      mode(false);
      $('.yp-home').appendChild(panels);
      if(dialog.open) dialog.close();
      $('[data-paction="expand"]').focus();
    }
    dialog.addEventListener('cancel',e=>{e.preventDefault();collapse();});
    const fileInput=$('[data-plot-file]');
    fileInput.addEventListener('change',()=>{loadFile(fileInput.files[0]);fileInput.value='';});
    host.addEventListener('input',change); host.addEventListener('change',change);
    host.addEventListener('click',event=>{
      const t=event.target.closest('button'), c=chart(), l=active();
      try {
        if(!t) {
          if(event.target.closest('.yp-paper')) {
            const drawn=event.target.closest('[data-layer-id]');
            const text=event.target.closest('[data-yp-font-target]');if(picking) picked(event);
            else if(text)select(text.dataset.ypFontOwner,text.dataset.ypFontTarget);
            else if(drawn) select(drawn.dataset.layerId);
          }
          return;
        }
        if(t.hasAttribute('data-select-layer')) { select(t.dataset.selectLayer); return; }
        if(t.hasAttribute('data-delete-row')) {
          ticket++; c.sheet.rows.splice(Number(t.dataset.deleteRow),1); persist(); renderSheet(); updateSeries(l); message('已删除工作表中的一行。'); return;
        }
        if(t.hasAttribute('data-edit-point') && is(l,'series')) {
          editingPoint=Number(t.dataset.editPoint); const p=l.points[editingPoint];
          $('[data-manual-x]').value=p.x; $('[data-manual-y]').value=p.y; updateSeries(l); $('[data-manual-x]').focus(); return;
        }
        if(t.hasAttribute('data-delete-point') && is(l,'series')) { l.points.splice(Number(t.dataset.deletePoint),1); cancelEdit(); editedPoints(l,'已移除散点。'); return; }
        const a=t.dataset.paction;
        if(a==='guided' || a==='general') { if(a==='general') open(); mode(a==='general'); return; }
        if(a==='expand') { open(); return; }
        if(a==='collapse') { collapse(); return; }
        if(a==='basic'){if(c.layers.length&&!global.confirm('重新生成基础图？现有图形将被替换，可撤销移除操作不可用于此项。'))return;basicChart(c,api.legacyStyle());select(c.selected);message('已生成仅含 X/Y 坐标轴与散点的基础图。');return;}
        if(a==='load-records') { ticket++; setSheet(api.records()); return; }
        if(a==='load-file') { fileInput.click(); return; }
        if(a==='add-row') {
          if(c.sheet.rows.length>=MAX_ROWS) throw Error('工作表最多容纳 '+MAX_ROWS+' 行。');
          ticket++; c.sheet.rows.push({v:c.sheet.columns.map(()=>''),record:null}); persist(); renderSheet(); updateSeries(l);
          $(`[data-cell="${c.sheet.rows.length-1},0"]`).focus(); return;
        }
        if(a==='add') {
          const kind=picker.value;
          if(!Object.hasOwn(kinds,kind) || (!kinds[kind].multi && one(c,kind))) return;
          if(c.layers.length>=MAX_LAYERS) throw Error('画布最多可添加 '+MAX_LAYERS+' 个元素。');
          const element=makeLayer(c,kind,api.legacyStyle());
          c.layers.push(element);select(element.id);
          if(['title','xLabel','yLabel','note'].includes(kind)) $('[data-prop="text"]').focus({preventScroll:true});
          return;
        }
        if(a==='remove' && l) {
          snapshot(); c.layers=c.layers.filter(s=>s!==l); select(c.layers.at(-1)?.id||'');
          $('[data-message]').innerHTML='已移除元素。 <button type="button" class="yp-link" data-paction="undo-remove">撤销移除</button>'; return;
        }
        if(a==='undo-remove' && previous) { api.replace(normalize(JSON.parse(previous)));previous=null;rebuild();message('已恢复元素。');return; }
        if(a==='svg'||a==='png') { if(current.painted && !current.errors.length) api.exportGraph(a,current.svg,message);return; }
        if(a==='fit' && is(l,'fit')) {
          const s=byId(c,l.target);
          if(!is(s,'series')) throw Error('请先添加一组散点，并选择拟合数据组。');
          const f=fitEngine.fit(l.formula,s.points.map(p=>[p.x,p.y]),l.initial);
          l.solution={key:fitKey(l,s), values:f.values}; persist();paint();message('已按输入的公式完成最小二乘拟合。');return;
        }
        if(!is(l,'series')) return;
        if(a==='plot-row' || a==='plot-all') {
          const rows=available(c.sheet,l);
          if(a==='plot-all') { if(!rows.length) return; l.points=rows.map(r=>r.point); }
          else {
            const selected=rows.find(r=>String(r.i)===$('[data-source-row]').value); if(!selected) return;
            if(l.points.some(p=>p.x===selected.point.x && p.y===selected.point.y)) throw Error('本组已描有这个坐标。');
            addPoint(l,selected.point);
            const next=rows.find(r=>r.i>selected.i); if(next) $('[data-source-row]').value=String(next.i);
          }
          cancelEdit();editedPoints(l,'本组已绘制 '+l.points.length+' 个散点。');return;
        }
        if(a==='manual') {
          const x=$('[data-manual-x]').value, y=$('[data-manual-y]').value;
          if(!finite(x)||!finite(y)) throw Error('请为 X、Y 各填写一个有限数值。');
          const p={x:Number(x),y:Number(y),demo:editingPoint===null?false:l.points[editingPoint].demo,record:null};
          if(editingPoint===null) addPoint(l,p); else l.points[editingPoint]=p;
          cancelEdit();editedPoints(l,'已保存坐标。');return;
        }
        if(a==='cancel-edit') { cancelEdit();updateSeries(l);return; }
        if(a==='pick') { picking=!picking;held=picking?{x:current.x,y:current.y}:null;updateSeries(l);paint();message(picking?'当前量程已锁定，点击画布确定点的位置。':'已结束画布描点。'); }
      } catch(e) { message(e.message); if(t?.dataset.paction==='fit') $('[data-fit-status]').textContent=e.message; }
    });
    rebuild();
    return {open,sync:()=>{ticket++; picking=false;editingPoint=null;previous=null;message();rebuild();},destroy:()=>{destroyed=true;ticket++;if(generalController) generalController.destroy();if(dialog.open) dialog.close();}};
  }
  global.YoungPlot = {normalize, recordsSheet, mount, scene, describe, fitted, measurementFit,basicChart,typographyParts,fontStyle};
})(window);
