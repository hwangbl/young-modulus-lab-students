/* Photo-guided apparatus viewer. Geometry is shared by the overview and experiment. */
(function(global){
  'use strict';
  var PRESETS={
    overall:{title:'整体装置',center:[-.01,1.02,.88],bounds:[[-.38,0,-.18],[.35,2.05,2.01]],yaw:-.68,pitch:.12,distance:5.5,photo:'apparatus-photo.jpeg',caption:'实验室实物：拉伸架与望远镜标尺组'},
    lever:{title:'光杠杆特写',center:[0,1.092,-.015],bounds:[[-.09,1.032,-.076],[.09,1.155,.039]],yaw:-.45,pitch:.28,distance:.70,photo:'lever-detail-photo.jpeg',caption:'实物照片：圆镜、U 形支架与下夹头'},
    telescope:{title:'望远镜特写',center:[-.008,1.113,1.65],bounds:[[-.072,1.039,1.501],[.048,1.166,1.803]],yaw:1.35,pitch:.12,distance:.80,photo:'telescope-side-photo.jpeg',caption:'实物照片：镜筒、目镜及调焦手轮'},
    support:{title:'支架与标尺',center:[-.039,1.108,1.65],bounds:[[-.18,.741,1.485],[.115,1.39,1.802]],yaw:.26,pitch:.13,distance:1.8,photo:'apparatus-photo.jpeg',caption:'实物照片：共用立柱、侧置标尺和 Y 形底座'}
  };
  var MATERIALS={
    chrome:{rgb:[171,181,187],metal:1,rough:.12},
    silver:{rgb:[187,191,192],metal:.55,rough:.40},
    black:{rgb:[32,36,39],metal:.15,rough:.55},
    cast:{rgb:[110,116,113],metal:.35,rough:.57},
    glass:{rgb:[195,206,209],metal:1,rough:.03},
    lens:{rgb:[24,46,53],metal:.7,rough:.08},
    wire:{rgb:[156,164,164],metal:1,rough:.18},
    weight:{rgb:[50,54,55],metal:.3,rough:.43},
    table:{rgb:[209,213,212],metal:.04,rough:.85}
  };
  function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
  function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
  function norm(a){var d=Math.hypot(a[0],a[1],a[2])||1;return a.map(function(x){return x/d;});}
  function rgb(c){return 'rgb('+c.map(function(x){return clamp(Math.round(x),0,255);}).join(',')+')';}
  function inspect(opts){return global.YoungApparatusModel?global.YoungApparatusModel.inspect(opts||{}):null;}
  function mount(element,options){
    if(!element||!element.ownerDocument)return{update:function(){},destroy:function(){}};
    var doc=element.ownerDocument,modelAPI=global.YoungApparatusModel;
    if(!modelAPI)return{update:function(){},destroy:function(){}};
    options=options||{};
    var shell=doc.createElement('section');
    shell.className='ya3d'+(options.compact?' ya3d--compact':'');
    shell.setAttribute('aria-label','根据实物照片重建的杨氏模量实验装置');
    shell.innerHTML='<div class="ya3d-presets" role="group" aria-label="选择装置观察位置">'+Object.keys(PRESETS).map(function(k){return '<button type="button" data-focus="'+k+'" aria-pressed="'+(k==='overall')+'">'+PRESETS[k].title+'</button>';}).join('')+'</div>'+
      '<div class="ya3d-view"><div class="ya3d-stage"><canvas class="ya3d-canvas" tabindex="0" role="img" aria-label="可旋转、缩放的实物结构模型：细长镀铬双立柱、圆形光杠杆、三足支承、加载砝码、银色望远镜与同柱标尺。单指拖动或方向键旋转，滚轮、双指或加减键缩放，Home复位。"></canvas><span class="ya3d-view-tag">整体装置</span><span class="ya3d-mass" aria-live="polite"></span></div><figure class="ya3d-reference" hidden><img alt="" loading="lazy"><figcaption></figcaption></figure></div>'+
      '<div class="ya3d-controls"><p>单指拖动旋转 · 滚轮 / 双指缩放 · 方向键微调</p><label class="ya3d-zoom"><span>缩放</span><input type="range" data-zoom="range" min="50" max="400" step="1" value="100" aria-label="三维模型缩放比例" aria-valuetext="100%"><output data-zoom="value">100%</output></label><div class="ya3d-buttons" role="group" aria-label="三维视角控制"><button type="button" data-view="out" aria-label="缩小三维模型">−</button><button type="button" data-view="in" aria-label="放大三维模型">＋</button><button type="button" data-view="side">转过 90°</button><button type="button" data-view="reset">复位</button><button type="button" data-view="photo" aria-pressed="false">实物对照</button><button type="button" data-view="rays" aria-pressed="false">显示光路</button></div></div>'+
      '<div class="ya3d-parts" role="group" aria-label="认识三维装置部件"><button type="button" data-part="wire" aria-pressed="false">金属丝</button><button type="button" data-part="lever" aria-pressed="false">光杠杆</button><button type="button" data-part="telescope" aria-pressed="false">望远镜与标尺</button></div><p class="ya3d-part-info" role="status" aria-live="polite" hidden></p>'+
      '<details class="ya3d-explain"><summary>查看结构与建模说明</summary><ul><li>外形参考教师提供的实验室照片：镀铬双立柱、带侧轴的圆镜、U 形镜架、阶梯镜筒、侧置立柱和铸造 Y 形底座。</li><li>前两足支承在固定平台上，后足接触可动下夹头；加卸载时细长后臂和镜架一起绕前足连线转动。</li><li>望远镜与标尺共用立柱，镜筒安装在侧向托座上；光线从侧置标尺经圆镜反射进入物镜。</li><li>照片用于恢复外观与相对比例，未标定尺寸的部件采用近似尺寸。金属丝伸长在模型中放大 3 倍，实验读数仍按原教学参数计算。</li></ul></details><p class="ya3d-note">照片参照建模 · 外形比例近似 · 伸长放大 3 倍</p>';
    var canvas=shell.querySelector('canvas'),ctx;
    try{ctx=canvas.getContext('2d',{alpha:false});}catch(e){}
    if(!ctx)return{update:function(){},destroy:function(){}};
    var original=Array.prototype.slice.call(element.childNodes);element.replaceChildren(shell);
    var stage=shell.querySelector('.ya3d-stage'),view=shell.querySelector('.ya3d-view'),photo=shell.querySelector('.ya3d-reference'),photoImage=photo.querySelector('img'),zoomRange=shell.querySelector('[data-zoom="range"]'),zoomValue=shell.querySelector('[data-zoom="value"]');
    var depthRenderer=global.YoungApparatusRenderer?global.YoungApparatusRenderer.create(doc):null;
    var config={mass:2,step:0,extension:undefined,adjustment:{},onSelect:typeof options.onSelect==='function'?options.onSelect:null};
    var preset='overall',camera={yaw:PRESETS.overall.yaw,pitch:PRESETS.overall.pitch,zoom:1},selectedPart='',compare=false,showRays=false;
    var w=640,h=480,dpr=1,fit=1,offsetX=0,offsetY=0,model,scheduled=null,dead=false,pointers=new Map(),gesture=null,observer;
    var raf=global.requestAnimationFrame?global.requestAnimationFrame.bind(global):function(fn){return global.setTimeout(fn,16);};
    var caf=global.cancelAnimationFrame?global.cancelAnimationFrame.bind(global):global.clearTimeout.bind(global);
    var cameraBasis={cy:1,sy:0,cp:1,sp:0,eye:[0,0,1]},light=norm([-.55,.83,1]);
    function refreshBasis(){cameraBasis={cy:Math.cos(camera.yaw),sy:Math.sin(camera.yaw),cp:Math.cos(camera.pitch),sp:Math.sin(camera.pitch)};cameraBasis.eye=[cameraBasis.sy*cameraBasis.cp,cameraBasis.sp,cameraBasis.cy*cameraBasis.cp];}
    function raw(p){var pr=PRESETS[preset],a=cameraBasis,x=p[0]-pr.center[0],y=p[1]-pr.center[1],z=p[2]-pr.center[2],xx=a.cy*x-a.sy*z,zz=a.sy*x+a.cy*z,yy=a.cp*y-a.sp*zz,depth=a.sp*y+a.cp*zz,k=pr.distance/Math.max(pr.distance*.12,pr.distance-depth);return{x:xx*k,y:-yy*k,z:depth};}
    function project(p){var q=raw(p);return{x:q.x*fit+offsetX,y:q.y*fit+offsetY,z:q.z};}
    function frameView(){refreshBasis();var b=PRESETS[preset].bounds,pts=[];[b[0][0],b[1][0]].forEach(function(x){[b[0][1],b[1][1]].forEach(function(y){[b[0][2],b[1][2]].forEach(function(z){pts.push(raw([x,y,z]));});});});var xs=pts.map(function(p){return p.x;}),ys=pts.map(function(p){return p.y;}),x0=Math.min.apply(null,xs),x1=Math.max.apply(null,xs),y0=Math.min.apply(null,ys),y1=Math.max.apply(null,ys),pad=w<360?20:34;fit=Math.min((w-2*pad)/(x1-x0),(h-65)/(y1-y0))*camera.zoom;offsetX=w/2-(x0+x1)*fit/2;offsetY=(h+18)/2-(y0+y1)*fit/2;}
    function path(points){ctx.beginPath();points.forEach(function(p,i){var q=project(p);if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);});}
    function visible(f){if(!showRays&&(f.part==='ray'||f.ray))return false;if(preset==='overall')return true;var allowed=preset==='lever'?['frame','lever','wire','mass','ray']:['telescope','ruler','table','ray'];if(allowed.indexOf(f.part)<0)return false;var b=PRESETS[preset].bounds,pad=preset==='lever'?.035:.025;for(var k=0;k<3;k++){var vs=f.v.map(function(p){return p[k];});if(Math.max.apply(null,vs)<b[0][k]-pad||Math.min.apply(null,vs)>b[1][k]+pad)return false;}return true;}
    function surface(f){var m=MATERIALS[f.material]||MATERIALS.silver,n=f.n||[0,1,0],diff=Math.max(0,dot(n,light)),half=norm([light[0]+cameraBasis.eye[0],light[1]+cameraBasis.eye[1],light[2]+cameraBasis.eye[2]]),spec=Math.pow(Math.max(0,dot(n,half)),m.rough>.3?28:90),k=.62+.37*diff,base=m.rgb;if(f.material==='chrome'||f.material==='wire'){var r=[2*dot(n,cameraBasis.eye)*n[0]-cameraBasis.eye[0],2*dot(n,cameraBasis.eye)*n[1]-cameraBasis.eye[1],2*dot(n,cameraBasis.eye)*n[2]-cameraBasis.eye[2]],band=Math.pow(Math.max(0,1-Math.abs(r[0]-.34)*3.9),3);k=.35+.42*diff+.49*band+.30*Math.max(0,n[1]);spec*=1.5;}if(f.color&&/^#/.test(f.color)){base=[1,3,5].map(function(i){return parseInt(f.color.slice(i,i+2),16);});}return rgb(base.map(function(c){return c*k+(58+90*m.metal)*spec;}));}
    function shadow(cx,cz,rx,rz,groundY,alpha){var pts=[];for(var j=0;j<40;j++){var t=j*Math.PI/20;pts.push([cx+rx*Math.cos(t),groundY,cz+rz*Math.sin(t)]);}path(pts);ctx.closePath();ctx.fillStyle='rgba(28,40,45,'+alpha+')';ctx.fill();}
    function ground(){var grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#f7f9fa');grad.addColorStop(1,'#e6ecee');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);if(preset==='overall'){ctx.strokeStyle='rgba(91,112,121,.075)';ctx.lineWidth=.7;for(var x=-.6;x<=.61;x+=.2){path([[x,0,-.3],[x,0,2.2]]);ctx.stroke();}for(var z=-.2;z<=2.21;z+=.2){path([[-.6,0,z],[.6,0,z]]);ctx.stroke();}shadow(0,0,.21,.105,.003,.14);shadow(-.015,1.64,.38,.38,.002,.055);}}
    function mirrorFill(f){var pts=f.v.map(project),xs=pts.map(function(p){return p.x;}),ys=pts.map(function(p){return p.y;}),lo=Math.min.apply(null,xs),hi=Math.max.apply(null,xs),top=Math.min.apply(null,ys),bottom=Math.max.apply(null,ys),shift=.08*Math.sin(camera.yaw),grad=ctx.createLinearGradient(lo,top,hi,bottom*.08+top*.92);[[0,'#627379'],[.17,'#bec8cc'],[.32+shift,'#f4f7f7'],[.45+shift,'#b8c1c3'],[.58+shift,'#536164'],[.69+shift,'#d7dfe0'],[1,'#9eabad']].forEach(function(s){grad.addColorStop(clamp(s[0],0,1),s[1]);});ctx.fillStyle=grad;ctx.fill();ctx.clip();var mid=lo+(hi-lo)*(.49+shift),sw=Math.max(2,(hi-lo)*.15);ctx.fillStyle='rgba(230,235,233,.52)';ctx.fillRect(mid-sw/2,top,sw,bottom-top);if(hi-lo>48){ctx.strokeStyle='rgba(70,80,80,.44)';ctx.lineWidth=.65;for(var i=0;i<16;i++){var yy=top+(i+1)*(bottom-top)/17;ctx.beginPath();ctx.moveTo(mid-sw*.38,yy);ctx.lineTo(mid+sw*(i%5===0?.35:.02),yy);ctx.stroke();}}}
    function arrowHead(a,b,color){var p=project(a),q=project(b),angle=Math.atan2(q.y-p.y,q.x-p.x),x=p.x+(q.x-p.x)*.61,y=p.y+(q.y-p.y)*.61;ctx.setLineDash([]);ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-Math.cos(angle-.42)*6,y-Math.sin(angle-.42)*6);ctx.moveTo(x,y);ctx.lineTo(x-Math.cos(angle+.42)*6,y-Math.sin(angle+.42)*6);ctx.stroke();}
    function label(point,text,dx,dy){if(!point)return;var q=project(point);if(q.x<-20||q.x>w+20||q.y<-20||q.y>h+20)return;ctx.save();ctx.font='500 12px "Microsoft YaHei","PingFang SC",sans-serif';var tw=ctx.measureText(text).width,bw=tw+14,bx=clamp(q.x+dx,7,w-bw-7),by=clamp(q.y+dy,42,h-31);ctx.strokeStyle='rgba(67,101,115,.54)';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(clamp(q.x,bx,bx+bw),by+12);ctx.stroke();ctx.fillStyle='rgba(255,255,255,.94)';ctx.fillRect(bx,by,bw,24);ctx.strokeStyle='rgba(131,155,164,.46)';ctx.strokeRect(bx,by,bw,24);ctx.fillStyle='#284c5c';ctx.fillText(text,bx+7,by+16);ctx.fillStyle='#3b7283';ctx.beginPath();ctx.arc(q.x,q.y,2,0,Math.PI*2);ctx.fill();ctx.restore();}
    function labels(){var L=model.layout||{},a=model.anchors||{};if(preset==='overall'){label(a.wire||[0,1.48,-.05],'待测金属丝',18,-16);label(L.center||a.mirror,'圆镜光杠杆',w<400?-88:18,8);label(a.telescope||[0,1.107,1.65],'望远镜与标尺',-40,-55);}else if(preset==='lever'){if(L.adjustment&&L.adjustment.leverPlaced===false){label([0,L.platform.topY,-.01],'实体支承平台',40,-30);label([L.lowerClamp.centerX,L.lowerClamp.topY,-.05],'下夹头与圆孔',-90,30);return;}label(L.center||a.mirror,'圆镜与侧轴',20,-85);var feet=L.feet||{};label(L.frontA||feet.frontA,'固定前足',-86,26);label(L.rear||feet.rear,'后足接触下夹头',15,36);}else if(preset==='telescope'){label([0,1.107,1.53],'扩径物镜筒',-105,-38);label([.032,1.107,1.646],'调焦手轮',-28,44);label([0,1.107,1.782],'黑色目镜',12,-30);}else{label(a.ruler||[-.063,1.235,1.625],'同柱侧置标尺',-108,-20);label([-.039,1.23,1.65],'镀铬立柱',16,-10);label([-.039,.773,1.65],'铸造 Y 形底座',20,10);}}
    function draw(){scheduled=null;if(dead||!model)return;ctx.setTransform(dpr,0,0,dpr,0,0);frameView();ground();var active=selectedPart||['frame','lever','telescope','mass','wire',''][config.step];var image=depthRenderer&&depthRenderer.render(model,{width:w,height:h,dpr:dpr,basis:cameraBasis,center:PRESETS[preset].center,distance:PRESETS[preset].distance,fit:fit,offsetX:offsetX,offsetY:offsetY,active:active,selected:!!selectedPart},visible,preset+'-'+showRays);if(image){ctx.drawImage(image,0,0,w,h);canvas.dataset.renderer=depthRenderer.kind||'webgl-depth';}else{canvas.dataset.renderer='canvas';canvas.dataset.renderFallback=global.YoungApparatusRenderer&&global.YoungApparatusRenderer.lastError||'missing';var faces=model.faces.filter(visible).map(function(f){return{f:f,z:f.v.reduce(function(sum,p){return sum+raw(p).z;},0)/f.v.length};}).sort(function(a,b){return a.z-b.z;});faces.forEach(function(item){var f=item.f;if(f.n&&!f.line&&dot(f.n,cameraBasis.eye)<-.02&&!f.doubleSided)return;ctx.save();path(f.v);if(f.line){ctx.strokeStyle=f.color||'#657478';ctx.lineWidth=f.width||1;ctx.setLineDash(f.dash||[]);ctx.lineCap='round';ctx.stroke();if(f.arrow&&f.v.length>1)arrowHead(f.v[0],f.v[f.v.length-1],f.color||'#ae863d');}else{ctx.closePath();if(f.glass||f.material==='glass')mirrorFill(f);else{ctx.fillStyle=surface(f);ctx.fill();if(f.edges===false){ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.55;ctx.stroke();}if(f.edges!==false&&f.material!=='chrome'){ctx.strokeStyle='rgba(23,37,43,.12)';ctx.lineWidth=.35;ctx.stroke();}}var active=selectedPart||['frame','lever','telescope','mass','wire',''][config.step];if(active&&(f.part===active||(active==='telescope'&&f.part==='ruler'))){ctx.fillStyle=selectedPart?'rgba(32,142,164,.13)':'rgba(32,142,164,.035)';ctx.fill();if(f.edges!==false){ctx.strokeStyle='rgba(41,125,146,.40)';ctx.lineWidth=.6;ctx.stroke();}}}ctx.restore();});}labels();if(preset==='overall'){ctx.save();ctx.font='11px "Microsoft YaHei",sans-serif';ctx.fillStyle='#67808b';ctx.fillText('拉伸架落地 · 望远镜安装于实验台',12,h-13);ctx.restore();}canvas.dataset.modelVersion=modelAPI.version||'photo-guided-20261130';canvas.dataset.focus=preset;}
    function requestDraw(){if(!dead&&scheduled===null)scheduled=raf(draw);}
    function resize(){if(dead)return;var r=stage.getBoundingClientRect();w=Math.max(180,Math.round(r.width||element.clientWidth||640));h=Math.max(280,Math.round(r.height||480));dpr=clamp(global.devicePixelRatio||1,1,2);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);requestDraw();}
    function setPhoto(){var p=PRESETS[preset];photoImage.src=(options.assetMap&&options.assetMap[p.photo])||(options.assetBase||'assets/')+p.photo;photoImage.alt=p.caption;photo.querySelector('figcaption').textContent=p.caption;}
    function syncZoom(){var percent=Math.round(camera.zoom*100);zoomRange.value=String(percent);zoomRange.setAttribute('aria-valuetext',percent+'%');zoomValue.textContent=percent+'%';canvas.dataset.zoom=String(percent);}
    function setZoom(value){var next=Number(value);if(!Number.isFinite(next)){syncZoom();return;}camera.zoom=clamp(next,.5,4);syncZoom();rebaseGesture();requestDraw();}
    function rangeZoom(){setZoom(Number(zoomRange.value)/100);}
    function focus(name){if(!PRESETS[name])return;preset=name;camera.yaw=PRESETS[name].yaw;camera.pitch=PRESETS[name].pitch;setZoom(1);shell.querySelector('.ya3d-view-tag').textContent=PRESETS[name].title;Array.prototype.forEach.call(shell.querySelectorAll('[data-focus]'),function(b){b.setAttribute('aria-pressed',String(b.dataset.focus===name));});if(compare)setPhoto();requestDraw();}
    function reset(){focus(preset);}
    // Rebase after touch-count changes and zoom limits so gestures resume without jumps.
    function rebaseGesture(){
      var active=Array.from(pointers.values());
      if(active.length>1){var a=active[0],b=active[1];gesture={kind:'pinch',a:a.id,b:b.id,distance:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)),zoom:camera.zoom};}
      else if(active.length===1){var p=active[0];gesture={kind:'rotate',id:p.id,x:p.x,y:p.y,yaw:camera.yaw,pitch:camera.pitch};}
      else gesture=null;
      canvas.classList.toggle('is-dragging',active.length>0);
    }
    function releasePointer(id){if(canvas.releasePointerCapture)try{canvas.releasePointerCapture(id);}catch(err){}}
    function clearPointers(){var ids=Array.from(pointers.keys());pointers.clear();gesture=null;canvas.classList.remove('is-dragging');ids.forEach(releasePointer);}
    function down(e){
      if(dead||(e.button!==undefined&&e.button!==0)||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return;
      pointers.set(e.pointerId,{id:e.pointerId,x:e.clientX,y:e.clientY});rebaseGesture();
      if(canvas.setPointerCapture)try{canvas.setPointerCapture(e.pointerId);}catch(err){}
    }
    function move(e){
      var p=pointers.get(e.pointerId);if(dead||!p||!gesture||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return;
      p.x=e.clientX;p.y=e.clientY;
      if(gesture.kind==='pinch'){var a=pointers.get(gesture.a),b=pointers.get(gesture.b);if(a&&b)setZoom(gesture.zoom*Math.hypot(b.x-a.x,b.y-a.y)/gesture.distance);}
      else{camera.yaw=gesture.yaw+(p.x-gesture.x)*.009;camera.pitch=clamp(gesture.pitch+(p.y-gesture.y)*.006,-.25,.85);requestDraw();}
      if(e.cancelable)e.preventDefault();
    }
    function up(e){if(!pointers.has(e.pointerId))return;pointers.delete(e.pointerId);rebaseGesture();releasePointer(e.pointerId);}
    function wheel(e){
      var delta=Number(e.deltaY);if(dead||!Number.isFinite(delta)||delta===0)return;
      var unit=e.deltaMode===1?16:e.deltaMode===2?h:1,pixels=clamp(delta*unit,-1000,1000);
      if(e.cancelable)e.preventDefault();setZoom(camera.zoom*Math.exp(-pixels*.0015));
    }
    function keys(e){if(e.altKey||e.ctrlKey||e.metaKey)return;var used=true;if(e.key==='ArrowLeft')camera.yaw-=.12;else if(e.key==='ArrowRight')camera.yaw+=.12;else if(e.key==='ArrowUp')camera.pitch=clamp(camera.pitch+.07,-.25,.85);else if(e.key==='ArrowDown')camera.pitch=clamp(camera.pitch-.07,-.25,.85);else if(e.key==='+'||e.key==='=')setZoom(camera.zoom+.14);else if(e.key==='-'||e.key==='_')setZoom(camera.zoom-.14);else if(e.key==='Home')reset();else used=false;if(used){e.preventDefault();rebaseGesture();requestDraw();}}
    function controls(e){var f=e.target.closest('[data-focus]');if(f&&shell.contains(f)){focus(f.dataset.focus);return;}var part=e.target.closest('[data-part]');if(part&&shell.contains(part)){selectedPart=selectedPart===part.dataset.part?'':part.dataset.part;Array.prototype.forEach.call(shell.querySelectorAll('[data-part]'),function(b){b.setAttribute('aria-pressed',String(b.dataset.part===selectedPart));});requestDraw();if(selectedPart&&typeof config.onSelect==='function')config.onSelect(selectedPart);else{var info=shell.querySelector('.ya3d-part-info');info.textContent={wire:'有效原长取上、下两个夹紧位置之间的金属丝长度；下夹头随加卸载下降或回升。',lever:'前两足固定，后足落在下夹头端面；圆镜、U 形支架和细长后臂共同转动。',telescope:'望远镜与竖直标尺装在同一立柱两侧，镜筒由侧向托板支撑；底部为带调平脚的铸造 Y 形座。'}[selectedPart]||'';info.hidden=!selectedPart;}return;}var b=e.target.closest('[data-view]');if(!b||!shell.contains(b))return;var key=b.dataset.view;if(key==='reset')reset();else if(key==='side'){camera.yaw+=Math.PI/2;rebaseGesture();requestDraw();}else if(key==='photo'){compare=!compare;photo.hidden=!compare;view.classList.toggle('has-photo',compare);b.setAttribute('aria-pressed',String(compare));if(compare)setPhoto();resize();}else if(key==='rays'){showRays=!showRays;b.setAttribute('aria-pressed',String(showRays));b.textContent=showRays?'隐藏光路':'显示光路';requestDraw();}else if(key==='in'||key==='out')setZoom(camera.zoom+(key==='in'?.14:-.14));}
    function update(next){if(dead)return;next=next||{};if(next.adjustment&&typeof next.adjustment==='object')config.adjustment=Object.assign({},config.adjustment,next.adjustment);if(typeof next.onSelect==='function')config.onSelect=next.onSelect;if(next.mass!==undefined){var m=Number(next.mass);config.mass=Number.isFinite(m)?clamp(m,2,10):2;}if(next.step!==undefined){var s=Number(next.step);config.step=Number.isFinite(s)?clamp(Math.floor(s),0,5):0;}if(next.extension!==undefined){var e=Number(next.extension);config.extension=Number.isFinite(e)?Math.max(0,e):undefined;}else if(next.mass!==undefined)config.extension=undefined;model=modelAPI.build(config);shell.querySelector('.ya3d-mass').textContent='总质量 '+config.mass.toFixed(2)+' kg';requestDraw();}
    canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move,{passive:false});canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('lostpointercapture',up);canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('keydown',keys);zoomRange.addEventListener('input',rangeZoom);shell.addEventListener('click',controls);
    if(global.ResizeObserver){observer=new global.ResizeObserver(resize);observer.observe(stage);}else global.addEventListener('resize',resize);
    syncZoom();update(options);resize();
    return{update:update,focus:focus,inspect:function(){return model&&model.layout;},destroy:function(){if(dead)return;dead=true;if(depthRenderer){depthRenderer.destroy();depthRenderer=null;}if(scheduled!==null)caf(scheduled);scheduled=null;if(observer)observer.disconnect();else global.removeEventListener('resize',resize);canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',up);canvas.removeEventListener('lostpointercapture',up);canvas.removeEventListener('wheel',wheel);canvas.removeEventListener('keydown',keys);zoomRange.removeEventListener('input',rangeZoom);shell.removeEventListener('click',controls);clearPointers();if(shell.parentNode===element)element.replaceChildren.apply(element,original);}};
  }
  global.YoungApparatus3D={mount:mount,inspect:inspect};
})(window);
