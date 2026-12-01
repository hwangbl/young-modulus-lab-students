/* Photo-guided apparatus viewer. Geometry is shared by the overview and experiment. */
(function(global){
  'use strict';
  var PRESETS={
    overall:{title:'整体装置',center:[-.01,.76,.58],bounds:[[-.38,0,-.18],[.35,1.53,1.41]],yaw:-.90,pitch:.12,distance:7.5,photo:'apparatus-photo.jpeg',caption:'实验室实物：拉伸架与望远镜标尺组'},
    measurement:{title:'测量区域',center:[-.01,.87,.54],bounds:[[-.19,.65,-.095],[.14,1.11,1.23]],yaw:-1.16,pitch:.16,distance:5.8,photo:'apparatus-photo.jpeg',caption:'紧凑布置：近看光杠杆、望远镜与标尺'},
    lever:{title:'光杠杆特写',center:[0,.812,-.015],bounds:[[-.09,.752,-.076],[.09,.875,.039]],yaw:-1.02,pitch:.42,distance:.85,photo:'lever-detail-photo.jpeg',caption:'实物照片：圆镜、U 形支架与下夹头'},
    telescope:{title:'望远镜特写',center:[-.008,.833,1.05],bounds:[[-.072,.759,.901],[.048,.886,1.203]],yaw:1.35,pitch:.12,distance:.80,photo:'telescope-side-photo.jpeg',caption:'实物照片：镜筒、目镜及调焦手轮'},
    support:{title:'支架与标尺',center:[-.039,.828,1.05],bounds:[[-.205,.461,.885],[.140,1.11,1.202]],yaw:-2.45,pitch:.16,distance:1.8,photo:'apparatus-photo.jpeg',caption:'实物照片：共用立柱、侧置标尺和 Y 形底座'}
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
      '<div class="ya3d-view"><div class="ya3d-stage"><canvas class="ya3d-canvas" tabindex="0" role="img" aria-label="可旋转、缩放的实物结构模型：细长镀铬双立柱、圆形光杠杆、三足支承、加载砝码、银色望远镜与同柱标尺。单指拖动或方向键旋转，滚轮、双指或加减键缩放，Home复位。单击黑色目镜或按 Enter 观察目镜视野。"></canvas><span class="ya3d-view-tag">整体装置</span><span class="ya3d-mass" aria-live="polite"></span><div class="ya3d-eyepiece" role="region" aria-label="望远镜目镜视野" hidden><div class="ya3d-eyepiece-head"><div><strong>望远镜目镜视野</strong><span data-eye-reading></span></div><button type="button" data-view="eyepiece-close">返回装置</button></div><div class="ya3d-eyepiece-image" data-eye-image></div><p class="ya3d-eyepiece-status" data-eye-status aria-live="polite"></p></div></div><figure class="ya3d-reference" hidden><img alt="" loading="lazy"><figcaption></figcaption></figure></div>'+
      '<div class="ya3d-controls"><p>拖动旋转 · 滚轮 / 双指缩放 · 点击黑色目镜观察</p><label class="ya3d-zoom"><span>缩放</span><input type="range" data-zoom="range" min="50" max="400" step="1" value="100" aria-label="三维模型缩放比例" aria-valuetext="100%"><output data-zoom="value">100%</output></label><div class="ya3d-buttons" role="group" aria-label="三维视角控制"><button type="button" data-view="out" aria-label="缩小三维模型">−</button><button type="button" data-view="in" aria-label="放大三维模型">＋</button><button type="button" data-view="fit" title="保持当前朝向，把所选区域完整放回画面">适合窗口</button><button type="button" data-view="expand" aria-pressed="false">展开查看</button><button type="button" data-view="eyepiece" aria-pressed="false">看目镜</button><button type="button" data-view="side">转过 90°</button><button type="button" data-view="reset">复位</button><button type="button" data-view="photo" aria-pressed="false">实物对照</button><button type="button" data-view="rays" aria-pressed="false">显示光路</button></div></div>'+
      '<div class="ya3d-parts" role="group" aria-label="认识三维装置部件"><button type="button" data-part="wire" aria-pressed="false">金属丝</button><button type="button" data-part="lever" aria-pressed="false">光杠杆</button><button type="button" data-part="telescope" aria-pressed="false">望远镜与标尺</button></div><p class="ya3d-part-info" role="status" aria-live="polite" hidden></p>'+
      '<details class="ya3d-explain"><summary>查看结构与建模说明</summary><ul><li>外形参考教师提供的实验室照片：镀铬双立柱、带侧轴的圆镜、U 形镜架、阶梯镜筒、侧置立柱和铸造 Y 形底座。</li><li>前两足支承在固定平台上，后足接触可动下夹头；加卸载时细长后臂和镜架一起绕前足连线转动。</li><li>望远镜与标尺共用立柱，镜筒安装在侧向托座上；光线从侧置标尺经圆镜反射进入物镜。</li><li>部件外形参考实物照片。为便于观察，上下支架、悬挂段和装置间距作紧凑示意；展示长度不作为实测尺寸。金属丝伸长在模型中放大 3 倍，实验读数仍按原教学参数计算。</li></ul></details><p class="ya3d-note">照片参照建模 · 空间紧凑示意 · 伸长放大 3 倍</p>';
    var canvas=shell.querySelector('canvas'),ctx;
    try{ctx=canvas.getContext('2d',{alpha:false});}catch(e){}
    if(!ctx)return{update:function(){},destroy:function(){}};
    var original=Array.prototype.slice.call(element.childNodes);element.replaceChildren(shell);
    var stage=shell.querySelector('.ya3d-stage'),view=shell.querySelector('.ya3d-view'),photo=shell.querySelector('.ya3d-reference'),photoImage=photo.querySelector('img'),zoomRange=shell.querySelector('[data-zoom="range"]'),zoomValue=shell.querySelector('[data-zoom="value"]');
    var eyePanel=shell.querySelector('.ya3d-eyepiece'),eyeImage=shell.querySelector('[data-eye-image]'),eyeReading=shell.querySelector('[data-eye-reading]'),eyeStatus=shell.querySelector('[data-eye-status]');eyePanel.hidden=true;
    var depthRenderer=global.YoungApparatusRenderer?global.YoungApparatusRenderer.create(doc):null;
    var config={mass:2,step:0,extension:undefined,adjustment:{},onSelect:typeof options.onSelect==='function'?options.onSelect:null,getEyepieceView:typeof options.getEyepieceView==='function'?options.getEyepieceView:null};
    var preset='overall',camera={yaw:PRESETS.overall.yaw,pitch:PRESETS.overall.pitch,zoom:1},selectedPart='',compare=false,showRays=false;
    var w=640,h=480,dpr=1,fit=1,offsetX=0,offsetY=0,model,overviewBoxes=[],focusWheelAnchor=null,scheduled=null,dead=false,pointers=new Map(),gesture=null,observer;
    var framing=null,viewBounds=null,labelRects=[],expanded=false,previousBodyOverflow='',previousHostHeight='',previousFocus=null;
    var eyeOpen=false,eyeFrame=null,eyeLastPaint=0,eyePreviousFocus=null,tap=null;
    var raf=global.requestAnimationFrame?global.requestAnimationFrame.bind(global):function(fn){return global.setTimeout(fn,16);};
    var caf=global.cancelAnimationFrame?global.cancelAnimationFrame.bind(global):global.clearTimeout.bind(global);
    var cameraBasis={cy:1,sy:0,cp:1,sp:0,eye:[0,0,1]},light=norm([-.55,.83,1]);
    function refreshBasis(){cameraBasis={cy:Math.cos(camera.yaw),sy:Math.sin(camera.yaw),cp:Math.cos(camera.pitch),sp:Math.sin(camera.pitch)};cameraBasis.eye=[cameraBasis.sy*cameraBasis.cp,cameraBasis.sp,cameraBasis.cy*cameraBasis.cp];}
    function raw(p){var pr=framing||PRESETS[preset],a=cameraBasis,x=p[0]-pr.center[0],y=p[1]-pr.center[1],z=p[2]-pr.center[2],xx=a.cy*x-a.sy*z,zz=a.sy*x+a.cy*z,yy=a.cp*y-a.sp*zz,depth=a.sp*y+a.cp*zz,k=pr.distance/Math.max(pr.distance*.12,pr.distance-depth);return{x:xx*k,y:-yy*k,z:depth};}
    function project(p){var q=raw(p);return{x:q.x*fit+offsetX,y:q.y*fit+offsetY,z:q.z};}
    // Fit each apparatus assembly separately so empty corners between the tall
    // frame and the lower telescope do not make the whole model unnecessarily small.
    function sceneBoxes(scene){var groups={},wheel=null;function empty(){return[[Infinity,Infinity,Infinity],[-Infinity,-Infinity,-Infinity]];}function extend(b,p){for(var k=0;k<3;k++){b[0][k]=Math.min(b[0][k],p[k]);b[1][k]=Math.max(b[1][k],p[k]);}}scene.faces.forEach(function(f){if(f.line||f.ray||f.part==='ray')return;var b=groups[f.part]||(groups[f.part]=empty()),isWheel=f.subpart==='telescope_focus_wheel';if(isWheel&&!wheel)wheel=empty();f.v.forEach(function(p){extend(b,p);if(isWheel)extend(wheel,p);});});focusWheelAnchor=wheel?wheel[0].map(function(value,index){return(value+wheel[1][index])/2;}):null;return Object.keys(groups).map(function(key){return groups[key];});}
    // Capture the framing only when the user selects or fits a view. Geometry
    // may move inside it without making the camera chase a slider adjustment.
    function currentBounds(name){
      var p=PRESETS[name],b=p.bounds.map(function(v){return v.slice();}),a=model&&model.layout.adjustment||{};
      if(name==='lever'){var dy=(a.platformHeight||0)*.001;b[0][1]+=Math.min(0,dy)-.004;b[1][1]+=Math.max(0,dy)+.004;return b;}
      if(name==='telescope'||name==='support'){
        var lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],found=false;
        model.faces.forEach(function(f){if(f.line||f.part!=='telescope'&&(name!=='support'||f.part!=='ruler')||name==='telescope'&&f.subpart==='stand')return;found=true;f.v.forEach(function(v){for(var k=0;k<3;k++){lo[k]=Math.min(lo[k],v[k]);hi[k]=Math.max(hi[k],v[k]);}});});
        if(found){var pad=name==='telescope'?.009:.018;return[lo.map(function(v){return v-pad;}),hi.map(function(v){return v+pad;})];}
      }
      if(name==='measurement'){b[0][0]-=.04;b[1][0]+=.04;b[0][1]-=.04;b[1][1]+=.04;}
      return b;
    }
    function captureFraming(){var p=PRESETS[preset],b=currentBounds(preset);viewBounds=b;framing={center:preset==='overall'?p.center.slice():b[0].map(function(v,k){return(v+b[1][k])/2;}),distance:p.distance,bounds:b};if(preset==='overall')overviewBoxes=sceneBoxes(model);}
    function frameView(){refreshBasis();var boxes=preset==='overall'&&overviewBoxes.length?overviewBoxes:[framing?framing.bounds:PRESETS[preset].bounds],pts=[];boxes.forEach(function(b){[b[0][0],b[1][0]].forEach(function(x){[b[0][1],b[1][1]].forEach(function(y){[b[0][2],b[1][2]].forEach(function(z){pts.push(raw([x,y,z]));});});});});var xs=pts.map(function(p){return p.x;}),ys=pts.map(function(p){return p.y;}),x0=Math.min.apply(null,xs),x1=Math.max.apply(null,xs),y0=Math.min.apply(null,ys),y1=Math.max.apply(null,ys),pad=w<360?20:34;fit=Math.min((w-2*pad)/(x1-x0),(h-(h<240?48:76))/(y1-y0))*camera.zoom;offsetX=w/2-(x0+x1)*fit/2;offsetY=(h+16)/2-(y0+y1)*fit/2;}
    function path(points){ctx.beginPath();points.forEach(function(p,i){var q=project(p);if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);});}
    function visible(f){if(!showRays&&(f.part==='ray'||f.ray))return false;if(preset==='overall')return true;var allowed=preset==='lever'?['frame','lever','wire','mass','ray']:preset==='measurement'?['frame','lever','wire','telescope','ruler','ray']:['telescope','ruler','table','ray'];if(allowed.indexOf(f.part)<0)return false;var b=viewBounds||PRESETS[preset].bounds,pad=preset==='lever'?.035:.025;for(var k=0;k<3;k++){var vs=f.v.map(function(p){return p[k];});if(Math.max.apply(null,vs)<b[0][k]-pad||Math.min.apply(null,vs)>b[1][k]+pad)return false;}return true;}
    function surface(f){var m=MATERIALS[f.material]||MATERIALS.silver,n=f.n||[0,1,0],diff=Math.max(0,dot(n,light)),half=norm([light[0]+cameraBasis.eye[0],light[1]+cameraBasis.eye[1],light[2]+cameraBasis.eye[2]]),spec=Math.pow(Math.max(0,dot(n,half)),m.rough>.3?28:90),k=.62+.37*diff,base=m.rgb;if(f.material==='chrome'||f.material==='wire'){var r=[2*dot(n,cameraBasis.eye)*n[0]-cameraBasis.eye[0],2*dot(n,cameraBasis.eye)*n[1]-cameraBasis.eye[1],2*dot(n,cameraBasis.eye)*n[2]-cameraBasis.eye[2]],band=Math.pow(Math.max(0,1-Math.abs(r[0]-.34)*3.9),3);k=.35+.42*diff+.49*band+.30*Math.max(0,n[1]);spec*=1.5;}if(f.color&&/^#/.test(f.color)){base=[1,3,5].map(function(i){return parseInt(f.color.slice(i,i+2),16);});}return rgb(base.map(function(c){return c*k+(58+90*m.metal)*spec;}));}
    function shadow(cx,cz,rx,rz,groundY,alpha){var pts=[];for(var j=0;j<40;j++){var t=j*Math.PI/20;pts.push([cx+rx*Math.cos(t),groundY,cz+rz*Math.sin(t)]);}path(pts);ctx.closePath();ctx.fillStyle='rgba(28,40,45,'+alpha+')';ctx.fill();}
    function ground(){var grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#f7f9fa');grad.addColorStop(1,'#e6ecee');ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);if(preset==='overall'){ctx.strokeStyle='rgba(91,112,121,.075)';ctx.lineWidth=.7;for(var x=-.6;x<=.61;x+=.2){path([[x,0,-.3],[x,0,1.6]]);ctx.stroke();}for(var z=-.2;z<=1.61;z+=.2){path([[-.6,0,z],[.6,0,z]]);ctx.stroke();}shadow(0,0,.21,.105,.003,.14);shadow(-.015,1.04,.38,.38,.002,.055);}}
    function mirrorFill(f){var pts=f.v.map(project),xs=pts.map(function(p){return p.x;}),ys=pts.map(function(p){return p.y;}),lo=Math.min.apply(null,xs),hi=Math.max.apply(null,xs),top=Math.min.apply(null,ys),bottom=Math.max.apply(null,ys),shift=.08*Math.sin(camera.yaw),grad=ctx.createLinearGradient(lo,top,hi,bottom*.08+top*.92);[[0,'#627379'],[.17,'#bec8cc'],[.32+shift,'#f4f7f7'],[.45+shift,'#b8c1c3'],[.58+shift,'#536164'],[.69+shift,'#d7dfe0'],[1,'#9eabad']].forEach(function(s){grad.addColorStop(clamp(s[0],0,1),s[1]);});ctx.fillStyle=grad;ctx.fill();ctx.clip();var mid=lo+(hi-lo)*(.49+shift),sw=Math.max(2,(hi-lo)*.15);ctx.fillStyle='rgba(230,235,233,.52)';ctx.fillRect(mid-sw/2,top,sw,bottom-top);if(hi-lo>48){ctx.strokeStyle='rgba(70,80,80,.44)';ctx.lineWidth=.65;for(var i=0;i<16;i++){var yy=top+(i+1)*(bottom-top)/17;ctx.beginPath();ctx.moveTo(mid-sw*.38,yy);ctx.lineTo(mid+sw*(i%5===0?.35:.02),yy);ctx.stroke();}}}
    function arrowHead(a,b,color){var p=project(a),q=project(b),angle=Math.atan2(q.y-p.y,q.x-p.x),x=p.x+(q.x-p.x)*.61,y=p.y+(q.y-p.y)*.61;ctx.setLineDash([]);ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-Math.cos(angle-.42)*6,y-Math.sin(angle-.42)*6);ctx.moveTo(x,y);ctx.lineTo(x-Math.cos(angle+.42)*6,y-Math.sin(angle+.42)*6);ctx.stroke();}
    function label(point,text,dx,dy){if(!point)return;var q=project(point);if(q.x<-20||q.x>w+20||q.y<-20||q.y>h+20)return;ctx.save();ctx.font='500 14px "Microsoft YaHei","PingFang SC",sans-serif';var tw=ctx.measureText(text).width,bw=tw+16,bx=clamp(q.x+dx,7,w-bw-7),by=clamp(q.y+dy,44,h-36);var candidates=[by,by-31,by+31,by-62,by+62];for(var j=0;j<candidates.length;j++){var cy=clamp(candidates[j],44,h-36);if(!labelRects.some(function(r){return bx<r[0]+r[2]+5&&bx+bw+5>r[0]&&cy<r[1]+r[3]+5&&cy+28+5>r[1];})){by=cy;break;}}labelRects.push([bx,by,bw,28]);ctx.strokeStyle='rgba(67,101,115,.54)';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(q.x,q.y);ctx.lineTo(clamp(q.x,bx,bx+bw),by+14);ctx.stroke();ctx.fillStyle='rgba(255,255,255,.94)';ctx.fillRect(bx,by,bw,28);ctx.strokeStyle='rgba(131,155,164,.46)';ctx.strokeRect(bx,by,bw,28);ctx.fillStyle='#284c5c';ctx.fillText(text,bx+8,by+19);ctx.fillStyle='#3b7283';ctx.beginPath();ctx.arc(q.x,q.y,2,0,Math.PI*2);ctx.fill();ctx.restore();}
    function labels(){var L=model.layout||{},a=model.anchors||{};if(preset==='overall'){label(a.wire||[0,1.08,-.05],'待测金属丝',18,-16);label(L.center||a.mirror,'圆镜光杠杆',-100,18);label(a.telescope||[0,.827,1.05],'望远镜与标尺',18,-55);}else if(preset==='measurement'){label(L.center||a.mirror,'光杠杆与下夹头',-95,38);label(a.telescope,'望远镜',-35,45);label(a.ruler,'竖直标尺',20,-68);}else if(preset==='lever'){if(L.adjustment&&L.adjustment.leverPlaced===false){label([0,L.platform.topY,-.01],'实体支承平台',40,-30);label([L.lowerClamp.centerX,L.lowerClamp.topY,-.05],'下夹头与圆孔',-90,30);return;}label(L.center||a.mirror,'圆镜与侧轴',20,-85);var feet=L.feet||{};label(L.frontA||feet.frontA,'固定前足',-86,26);label(L.rear||feet.rear,'后足接触下夹头',15,36);}else if(preset==='telescope'){label(L.objective||[0,.827,.912],'扩径物镜筒',-105,-38);label(focusWheelAnchor||[.032,.827,1.046],'调焦手轮',-28,44);label(a.scopeEyepiece||[0,.827,1.190],'黑色目镜 · 点击观察',12,-30);}else{var mast=a.mast||[-.039,.99,1.05];label(a.ruler||[-.063,.955,1.025],'同柱侧置标尺',-108,-20);label(mast,'镀铬立柱',16,-10);label([mast[0],.493,mast[2]],'铸造 Y 形底座',20,10);}}
    function draw(){scheduled=null;if(dead||!model)return;labelRects=[];ctx.setTransform(dpr,0,0,dpr,0,0);frameView();ground();var active=selectedPart||['frame','lever','telescope','mass','wire',''][config.step];var image=depthRenderer&&depthRenderer.render(model,{width:w,height:h,dpr:dpr,basis:cameraBasis,center:(framing||PRESETS[preset]).center,distance:(framing||PRESETS[preset]).distance,fit:fit,offsetX:offsetX,offsetY:offsetY,active:active,selected:!!selectedPart},visible,preset+'-'+showRays);if(image){ctx.drawImage(image,0,0,w,h);canvas.dataset.renderer=depthRenderer.kind||'webgl-depth';}else{canvas.dataset.renderer='canvas';canvas.dataset.renderFallback=global.YoungApparatusRenderer&&global.YoungApparatusRenderer.lastError||'missing';var faces=model.faces.filter(visible).map(function(f){return{f:f,z:f.v.reduce(function(sum,p){return sum+raw(p).z;},0)/f.v.length};}).sort(function(a,b){return a.z-b.z;});faces.forEach(function(item){var f=item.f;if(f.n&&!f.line&&dot(f.n,cameraBasis.eye)<-.02&&!f.doubleSided)return;ctx.save();path(f.v);if(f.line){ctx.strokeStyle=f.color||'#657478';ctx.lineWidth=f.width||1;ctx.setLineDash(f.dash||[]);ctx.lineCap='round';ctx.stroke();if(f.arrow&&f.v.length>1)arrowHead(f.v[0],f.v[f.v.length-1],f.color||'#ae863d');}else{ctx.closePath();if(f.glass||f.material==='glass')mirrorFill(f);else{ctx.fillStyle=surface(f);ctx.fill();if(f.edges===false){ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.55;ctx.stroke();}if(f.edges!==false&&f.material!=='chrome'){ctx.strokeStyle='rgba(23,37,43,.12)';ctx.lineWidth=.35;ctx.stroke();}}var active=selectedPart||['frame','lever','telescope','mass','wire',''][config.step];if(active&&(f.part===active||(active==='telescope'&&f.part==='ruler'))){ctx.fillStyle=selectedPart?'rgba(32,142,164,.13)':'rgba(32,142,164,.035)';ctx.fill();if(f.edges!==false){ctx.strokeStyle='rgba(41,125,146,.40)';ctx.lineWidth=.6;ctx.stroke();}}}ctx.restore();});}labels();if(h>=240&&(preset==='overall'||preset==='measurement')){ctx.save();ctx.font='12px "Microsoft YaHei",sans-serif';ctx.fillStyle='#67808b';ctx.fillText(preset==='measurement'?'紧凑布置 · 点击黑色目镜观察':'紧凑布置 · 点击黑色目镜观察标尺像',12,h-13);ctx.restore();}canvas.dataset.modelVersion=modelAPI.version||'photo-guided-20261130';canvas.dataset.focus=preset;}
    function requestDraw(){if(!dead&&scheduled===null)scheduled=raf(draw);}
    function resize(){if(dead)return;var r=stage.getBoundingClientRect();w=Math.max(180,Math.round(r.width||element.clientWidth||640));h=Math.max(120,Math.round(r.height||480));dpr=clamp(global.devicePixelRatio||1,1,2);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);requestDraw();}
    function setPhoto(){var p=PRESETS[preset];photoImage.src=(options.assetMap&&options.assetMap[p.photo])||(options.assetBase||'assets/')+p.photo;photoImage.alt=p.caption;photo.querySelector('figcaption').textContent=p.caption;}
    function syncZoom(){var percent=Math.round(camera.zoom*100);zoomRange.value=String(percent);zoomRange.setAttribute('aria-valuetext',percent+'%');zoomValue.textContent=percent+'%';canvas.dataset.zoom=String(percent);}
    function setZoom(value){var next=Number(value);if(!Number.isFinite(next)){syncZoom();return;}camera.zoom=clamp(next,.5,4);syncZoom();rebaseGesture();requestDraw();}
    function rangeZoom(){setZoom(Number(zoomRange.value)/100);}
    function refreshEyepiece(){
      if(dead||!eyeOpen)return;
      if(eyeFrame!==null){caf(eyeFrame);eyeFrame=null;}
      var state=null,context={mass:config.mass,extension:model.layout.extensionMM,adjustment:Object.assign({},config.adjustment)};
      if(config.getEyepieceView)state=config.getEyepieceView(context);
      if(!state&&global.YoungAdjustmentSim&&global.YoungAdjustmentSim.eyepieceView)state=global.YoungAdjustmentSim.eyepieceView(context);
      eyeImage.innerHTML=state&&state.svg||'';
      eyeReading.textContent=state&&state.reading||'总质量 '+config.mass.toFixed(2)+' kg';
      eyeStatus.textContent=state&&state.status||'当前目镜视野不可用，请返回装置后重新打开。';
      eyeLastPaint=Date.now();
      if(state&&state.live){
        var animate=function(){eyeFrame=null;if(dead||!eyeOpen)return;if(Date.now()-eyeLastPaint>=60)refreshEyepiece();else eyeFrame=raf(animate);};
        eyeFrame=raf(animate);
      }
    }
    function setEyepiece(value){
      var next=!!value;if(dead||next===eyeOpen)return;
      if(next)eyePreviousFocus=doc.activeElement;
      eyeOpen=next;eyePanel.hidden=!next;stage.classList.toggle('is-looking',next);shell.classList.toggle('is-looking',next);
      canvas.setAttribute('aria-hidden',String(next));canvas.setAttribute('tabindex',next?'-1':'0');
      Array.prototype.forEach.call(shell.querySelectorAll('[data-view]'),function(b){
        if(b.dataset.view==='eyepiece')b.setAttribute('aria-pressed',String(next));
        if(['in','out','fit','side','reset','rays'].indexOf(b.dataset.view)>=0)b.disabled=next;
      });
      zoomRange.disabled=next;clearPointers();
      if(next){refreshEyepiece();var close=shell.querySelector('[data-view="eyepiece-close"]');if(close&&close.focus)close.focus({preventScroll:true});}
      else{if(eyeFrame!==null){caf(eyeFrame);eyeFrame=null;}var target=eyePreviousFocus&&shell.contains(eyePreviousFocus)?eyePreviousFocus:canvas;if(target&&target.focus)target.focus({preventScroll:true});requestDraw();}
    }
    // Test the visible mesh, so clicking through the objective or mast cannot
    // activate an eyepiece hidden behind it. A small margin aids touch at overview scale.
    function eyepieceHit(clientX,clientY){
      if(eyeOpen||!model||preset==='lever')return false;
      var rect=canvas.getBoundingClientRect(),x=(clientX-(rect.left||0))*w/(rect.width||w),y=(clientY-(rect.top||0))*h/(rect.height||h),lo=[Infinity,Infinity],hi=[-Infinity,-Infinity],found=false;
      frameView();
      model.faces.forEach(function(f){if(f.line||f.subpart!=='telescope_ocular'||!visible(f))return;found=true;f.v.forEach(function(v){var p=project(v);lo[0]=Math.min(lo[0],p.x);lo[1]=Math.min(lo[1],p.y);hi[0]=Math.max(hi[0],p.x);hi[1]=Math.max(hi[1],p.y);});});
      if(!found||hi[0]<0||lo[0]>w||hi[1]<0||lo[1]>h||x<lo[0]-12||x>hi[0]+12||y<lo[1]-12||y>hi[1]+12)return false;
      function nearest(px,py){
        var depth=-Infinity,part=null,d=(framing||PRESETS[preset]).distance;
        model.faces.forEach(function(f){
          if(f.line||!visible(f))return;var v=f.v.map(project);
          for(var i=1;i<v.length-1;i++){
            var a=v[0],b=v[i],c=v[i+1],den=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);if(Math.abs(den)<1e-8)continue;
            var u=((b.y-c.y)*(px-c.x)+(c.x-b.x)*(py-c.y))/den,vv=((c.y-a.y)*(px-c.x)+(a.x-c.x)*(py-c.y))/den,t=1-u-vv;
            if(u<-.00001||vv<-.00001||t<-.00001)continue;
            var inverse=u/(d-a.z)+vv/(d-b.z)+t/(d-c.z),z=d-1/inverse;
            if(inverse>0&&z>depth){depth=z;part=f.subpart;}
          }
        });return part;
      }
      var part=nearest(x,y);if(part)return part==='telescope_ocular';
      return nearest((lo[0]+hi[0])/2,(lo[1]+hi[1])/2)==='telescope_ocular';
    }
    // Repeating a recommended view during a data refresh must not erase a manual orbit.
    function focus(name,forceReset){if(dead||!PRESETS[name]||(!forceReset&&name===preset))return;if(eyeOpen)setEyepiece(false);preset=name;captureFraming();camera.yaw=PRESETS[name].yaw;camera.pitch=PRESETS[name].pitch;setZoom(1);shell.querySelector('.ya3d-view-tag').textContent=PRESETS[name].title;Array.prototype.forEach.call(shell.querySelectorAll('[data-focus]'),function(b){b.setAttribute('aria-pressed',String(b.dataset.focus===name));});if(compare)setPhoto();requestDraw();}
    function reset(){focus(preset,true);}
    function expandedButton(){return Array.prototype.find.call(shell.querySelectorAll('[data-view]'),function(b){return b.dataset.view==='expand';});}
    function setExpanded(value){
      var next=!!value;if(next===expanded)return;var button=expandedButton();
      if(next){
        previousFocus=doc.activeElement||button;
        if(element.style){previousHostHeight=element.style.minHeight||'';element.style.minHeight=Math.ceil(shell.getBoundingClientRect().height)+'px';}
        if(doc.body&&doc.body.style){previousBodyOverflow=doc.body.style.overflow;doc.body.style.overflow='hidden';}
      }
      expanded=next;shell.classList.toggle('ya3d--expanded',expanded);
      shell.setAttribute('role',expanded?'dialog':'region');if(expanded)shell.setAttribute('aria-modal','true');else if(shell.removeAttribute)shell.removeAttribute('aria-modal');
      if(button){button.setAttribute('aria-pressed',String(expanded));button.textContent=expanded?'返回页面':'展开查看';}
      if(!expanded){if(element.style)element.style.minHeight=previousHostHeight;if(doc.body&&doc.body.style)doc.body.style.overflow=previousBodyOverflow;}
      clearPointers();resize();
      var target=expanded?button:previousFocus;if(target&&target.focus)target.focus({preventScroll:true});
    }
    function expandedKeys(e){
      if(eyeOpen&&e.key==='Escape'){e.preventDefault();setEyepiece(false);return;}
      if(!expanded)return;
      if(e.key==='Escape'){e.preventDefault();setExpanded(false);return;}
      if(e.key==='Tab'){
        var nodes=Array.prototype.filter.call(shell.querySelectorAll('button,input,summary,canvas[tabindex]'),function(el){return !el.disabled&&el.getClientRects&&el.getClientRects().length;}),first=nodes[0],last=nodes[nodes.length-1];
        if(e.shiftKey&&doc.activeElement===first&&last){e.preventDefault();last.focus();}else if(!e.shiftKey&&doc.activeElement===last&&first){e.preventDefault();first.focus();}
      }
    }
    // Rebase after touch-count changes and zoom limits so gestures resume without jumps.
    function rebaseGesture(){
      var active=Array.from(pointers.values());
      if(active.length>1){var a=active[0],b=active[1];gesture={kind:'pinch',a:a.id,b:b.id,distance:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)),zoom:camera.zoom};}
      else if(active.length===1){var p=active[0];gesture={kind:'rotate',id:p.id,x:p.x,y:p.y,yaw:camera.yaw,pitch:camera.pitch};}
      else gesture=null;
      canvas.classList.toggle('is-dragging',active.length>0);
    }
    function releasePointer(id){if(canvas.releasePointerCapture)try{canvas.releasePointerCapture(id);}catch(err){}}
    function clearPointers(){var ids=Array.from(pointers.keys());pointers.clear();gesture=null;tap=null;canvas.classList.remove('is-dragging');ids.forEach(releasePointer);}
    function down(e){
      if(dead||eyeOpen||(e.button!==undefined&&e.button!==0)||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return;
      pointers.set(e.pointerId,{id:e.pointerId,x:e.clientX,y:e.clientY,type:e.pointerType||'mouse'});rebaseGesture();
      tap=pointers.size===1?{id:e.pointerId,x:e.clientX,y:e.clientY,yaw:camera.yaw,pitch:camera.pitch,moved:false}:null;
      if(canvas.setPointerCapture)try{canvas.setPointerCapture(e.pointerId);}catch(err){}
    }
    function move(e){
      var p=pointers.get(e.pointerId);if(dead||!p||!gesture||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return;
      if(p.type==='mouse'&&e.buttons===0){tap=null;up(e);return;}
      p.x=e.clientX;p.y=e.clientY;
      if(tap&&Math.hypot(p.x-tap.x,p.y-tap.y)>7)tap.moved=true;
      // Keep a small tap stationary; once dragging starts use its full displacement.
      if(tap&&!tap.moved&&gesture.kind==='rotate'){if(e.cancelable)e.preventDefault();return;}
      if(gesture.kind==='pinch'){var a=pointers.get(gesture.a),b=pointers.get(gesture.b);if(a&&b)setZoom(gesture.zoom*Math.hypot(b.x-a.x,b.y-a.y)/gesture.distance);}
      else{camera.yaw=gesture.yaw+(p.x-gesture.x)*.009;camera.pitch=clamp(gesture.pitch+(p.y-gesture.y)*.006,-.25,.85);requestDraw();}
      if(e.cancelable)e.preventDefault();
    }
    function up(e){if(!pointers.has(e.pointerId))return;var hit=tap,touch=pointers.get(e.pointerId),x=Number.isFinite(e.clientX)?e.clientX:touch.x,y=Number.isFinite(e.clientY)?e.clientY:touch.y,clicked=hit&&!hit.moved&&hit.id===e.pointerId&&pointers.size===1&&(!e.type||e.type==='pointerup')&&Math.hypot(x-hit.x,y-hit.y)<=7;pointers.delete(e.pointerId);tap=null;rebaseGesture();releasePointer(e.pointerId);if(clicked&&eyepieceHit(x,y)){camera.yaw=hit.yaw;camera.pitch=hit.pitch;setEyepiece(true);}}
    function wheel(e){
      var delta=Number(e.deltaY);if(dead||eyeOpen||!Number.isFinite(delta)||delta===0)return;
      var unit=e.deltaMode===1?16:e.deltaMode===2?h:1,pixels=clamp(delta*unit,-1000,1000);
      if(e.cancelable)e.preventDefault();setZoom(camera.zoom*Math.exp(-pixels*.0015));
    }
    function keys(e){if(e.altKey||e.ctrlKey||e.metaKey)return;if(e.key==='Enter'){e.preventDefault();setEyepiece(true);return;}if(eyeOpen)return;var used=true;if(e.key==='ArrowLeft')camera.yaw-=.12;else if(e.key==='ArrowRight')camera.yaw+=.12;else if(e.key==='ArrowUp')camera.pitch=clamp(camera.pitch+.07,-.25,.85);else if(e.key==='ArrowDown')camera.pitch=clamp(camera.pitch-.07,-.25,.85);else if(e.key==='+'||e.key==='=')setZoom(camera.zoom+.14);else if(e.key==='-'||e.key==='_')setZoom(camera.zoom-.14);else if(e.key==='Home')reset();else used=false;if(used){e.preventDefault();rebaseGesture();requestDraw();}}
    function controls(e){var f=e.target.closest('[data-focus]');if(f&&shell.contains(f)){focus(f.dataset.focus);return;}var part=e.target.closest('[data-part]');if(part&&shell.contains(part)){selectedPart=selectedPart===part.dataset.part?'':part.dataset.part;Array.prototype.forEach.call(shell.querySelectorAll('[data-part]'),function(b){b.setAttribute('aria-pressed',String(b.dataset.part===selectedPart));});requestDraw();if(selectedPart&&typeof config.onSelect==='function')config.onSelect(selectedPart);else{var info=shell.querySelector('.ya3d-part-info');info.textContent={wire:'有效原长取上、下两个夹紧位置之间的金属丝长度；下夹头随加卸载下降或回升。',lever:'前两足固定，后足落在下夹头端面；圆镜、U 形支架和细长后臂共同转动。',telescope:'望远镜与竖直标尺装在同一立柱两侧，镜筒由侧向托板支撑；底部为带调平脚的铸造 Y 形座。'}[selectedPart]||'';info.hidden=!selectedPart;}return;}var b=e.target.closest('[data-view]');if(!b||!shell.contains(b))return;var key=b.dataset.view;if(key==='eyepiece'){setEyepiece(!eyeOpen);return;}else if(key==='eyepiece-close'){setEyepiece(false);return;}else if(key==='reset')reset();else if(key==='fit'){captureFraming();setZoom(1);}else if(key==='expand')setExpanded(!expanded);else if(key==='side'){camera.yaw+=Math.PI/2;rebaseGesture();requestDraw();}else if(key==='photo'){compare=!compare;photo.hidden=!compare;view.classList.toggle('has-photo',compare);b.setAttribute('aria-pressed',String(compare));if(compare)setPhoto();resize();}else if(key==='rays'){showRays=!showRays;b.setAttribute('aria-pressed',String(showRays));b.textContent=showRays?'隐藏光路':'显示光路';requestDraw();}else if(key==='in'||key==='out')setZoom(camera.zoom+(key==='in'?.14:-.14));}
    function update(next){if(dead)return;next=next||{};if(next.adjustment&&typeof next.adjustment==='object')config.adjustment=Object.assign({},config.adjustment,next.adjustment);if(typeof next.onSelect==='function')config.onSelect=next.onSelect;if(typeof next.getEyepieceView==='function')config.getEyepieceView=next.getEyepieceView;if(next.mass!==undefined){var m=Number(next.mass);config.mass=Number.isFinite(m)?clamp(m,2,10):2;}if(next.step!==undefined){var s=Number(next.step);config.step=Number.isFinite(s)?clamp(Math.floor(s),0,5):0;}if(next.extension!==undefined){var e=Number(next.extension);config.extension=Number.isFinite(e)?Math.max(0,e):undefined;}else if(next.mass!==undefined)config.extension=undefined;model=modelAPI.build(config);var currentBoxes=sceneBoxes(model);if(!overviewBoxes.length)overviewBoxes=currentBoxes;if(!framing)captureFraming();viewBounds=currentBounds(preset);shell.querySelector('.ya3d-mass').textContent='总质量 '+config.mass.toFixed(2)+' kg';if(eyeOpen)refreshEyepiece();requestDraw();}
    canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move,{passive:false});canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('lostpointercapture',up);canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('keydown',keys);zoomRange.addEventListener('input',rangeZoom);shell.addEventListener('click',controls);
    if(global.ResizeObserver){observer=new global.ResizeObserver(resize);observer.observe(stage);}else global.addEventListener('resize',resize);
    global.addEventListener('blur',clearPointers);global.addEventListener('keydown',expandedKeys);
    syncZoom();update(options);resize();
    return{update:update,focus:focus,inspect:function(){return model&&model.layout;},destroy:function(){if(dead)return;if(eyeOpen)setEyepiece(false);if(expanded)setExpanded(false);dead=true;if(depthRenderer){depthRenderer.destroy();depthRenderer=null;}if(scheduled!==null)caf(scheduled);scheduled=null;if(observer)observer.disconnect();else global.removeEventListener('resize',resize);global.removeEventListener('blur',clearPointers);global.removeEventListener('keydown',expandedKeys);canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',up);canvas.removeEventListener('lostpointercapture',up);canvas.removeEventListener('wheel',wheel);canvas.removeEventListener('keydown',keys);zoomRange.removeEventListener('input',rangeZoom);shell.removeEventListener('click',controls);clearPointers();if(shell.parentNode===element)element.replaceChildren.apply(element,original);}};
  }
  global.YoungApparatus3D={mount:mount,inspect:inspect};
})(window);
