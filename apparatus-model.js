(function (global) {
  'use strict';

  // Parts retain their photo-guided dimensions in local coordinates. The compact
  // presentation shortens empty support lengths and translates whole assemblies;
  // the independent teaching parameters still determine extension and readings.
  var VERSION = 'photo-apparatus-20261202-v7';
  var PI = Math.PI;
  var TEACHING = {wireLengthM:.8,rulerDistanceM:1.5,leverArmM:.07,wireDiameterM:.0006,youngModulusPa:200e9,gravity:9.79,preloadKg:2};
  var PRESENTATION = {kind:'compact-display',opticalHeightShift:-.280,upperFrameShift:-.240,scopeShiftZ:-.600,loadingLift:.120,tableTopY:.470,frameTopY:1.500,wireDisplayLength:.560,physicsIsIndependent:true};
  var materials = {
    chrome: { color: '#b8c1c5', metalness: .95, roughness: .16 },
    silver: { color: '#b8bdbe', metalness: .72, roughness: .42 },
    satin: { color: '#bfc2be', metalness: .82, roughness: .34 },
    black: { color: '#252b2d', metalness: .20, roughness: .52 },
    cast: { color: '#838d8d', metalness: .46, roughness: .63 },
    glass: { color: '#c4d0d1', metalness: .94, roughness: .10 },
    lens: { color: '#14262b', metalness: .70, roughness: .12 },
    wire: { color: '#899393', metalness: .92, roughness: .18 },
    weight: { color: '#34393b', metalness: .50, roughness: .51 },
    darkSteel: { color: '#54504a', metalness: .75, roughness: .48 },
    groove: { color: '#626766', metalness: .45, roughness: .66 },
    table: { color: '#e3e4e2', metalness: .02, roughness: .78 }
  };
  var PLATFORM = { bottomY: 1.045, topY: 1.055, xMin: -.156, xMax: .156, zMin: -.079, zMax: .041,
    hole: { shape: 'circle', centerX: 0, centerZ: -.05, radius: .0165, xMin: -.0165, xMax: .0165, zMin: -.0665, zMax: -.0335 } };
  var RULER = { xMin: -.078, xMax: -.048, yMin: .91, yMax: 1.28, frontPlaneZ: 1.625, backPlaneZ: 1.628, xCenter: -.063, rayX: -.052 };
  var OBJECTIVE = [0, 1.107, 1.512];
  var SCOPE_PIVOT = [0, 1.107, 1.59], BARREL_RADIUS = .023;
  var MIRROR_CENTER = [0, 1.107, 0];
  var MIRROR_RADIUS = .0308;
  var PIVOT = [0, 1.055, .02];
  var FRONT_A = [-.024, 1.055, .02], FRONT_B = [.024, 1.055, .02], REAR = [.006, 1.055, -.05];
  var MAST = { x: -.039, z: 1.65, radius: .012, bottomY: .775, topY: 1.355 };
  var BASE_FEET = [[MAST.x - .103, .751, MAST.z + .082], [MAST.x + .103, .751, MAST.z + .082], [MAST.x, .751, MAST.z - .105]];
  var presets = {
    overall: { center: [0, .765, .66], bounds: { min: [-.40, 0, -.12], max: [.38, 1.53, 1.42] }, yaw: -.64, pitch: .15 },
    lever: { center: [0, .823, -.005], bounds: { min: [-.19, .68, -.09], max: [.19, .95, .075] }, yaw: -.48, pitch: .16 },
    telescope: { center: [-.023, .855, 1.045], bounds: { min: [-.17, .61, .87], max: [.10, 1.21, 1.22] }, yaw: -.76, pitch: .14 }
  };

  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function length(a) { return Math.hypot(a[0], a[1], a[2]); }
  function unit(a) { var n = length(a) || 1; return mul(a, 1 / n); }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function presentationPoint(point,tag,L){
    var p=point.slice(),v=PRESENTATION,dy=v.opticalHeightShift;
    if(tag==='ray')return p; // The reflected ray is solved directly in display space.
    if(tag==='frame_base'||tag==='table_foot'){}
    else if(tag==='frame_rod')p[1]=.025+(p[1]-.025)*(v.frameTopY-.025)/(2.02-.025);
    else if(tag==='frame_upper')p[1]+=dy+v.upperFrameShift;
    else if(tag==='table_leg')p[1]=.012+(p[1]-.012)*(.703+dy)/.703;
    else if(tag==='loading_wire'){
      var bottom=1.055-L.shift,scale=(.8+L.shift+v.upperFrameShift)/(.8+L.shift);
      p[1]=bottom+dy+(p[1]-bottom)*scale;
    }else if(tag==='loading_stem'){
      var base=.99-L.shift;p[1]=base+dy+(p[1]-base)*(.35-v.loadingLift)/.35;
    }else if(tag==='loading_mass')p[1]+=dy+v.loadingLift;
    else p[1]+=dy;
    if(tag==='scope'||tag==='stand'||tag.indexOf('telescope_')===0||tag.indexOf('ruler_')===0||tag.indexOf('table_')===0)p[2]+=v.scopeShiftZ;
    return p;
  }
  function adjustment(options) {
    var a=(options&&options.adjustment)||{}, out={};
    var limits={platformHeight:[-8,8,0],columnOffset:[-4,4,0],mirrorPitch:[-4,4,0],telescopeHeight:[-40,40,0],telescopeYaw:[-3,3,0],telescopePitch:[-3,3,0],baseShift:[-40,40,0],rulerHeight:[-60,60,0],eyepiece:[0,100,50],objectiveFocus:[0,100,65],crosshairRoll:[-8,8,0],eyeX:[-1,1,0],eyeY:[-1,1,0]};
    Object.keys(limits).forEach(function(k){var q=limits[k],v=Number(a[k]);out[k]=a[k]!==undefined&&Number.isFinite(v)?clamp(v,q[0],q[1]):q[2];});
    out.leverPlaced=a.leverPlaced!==false;
    return out;
  }
  function rotateX(p,origin,angle){var y=p[1]-origin[1],z=p[2]-origin[2],c=Math.cos(angle),s=Math.sin(angle);return[p[0],origin[1]+c*y-s*z,origin[2]+s*y+c*z];}
  function rotateY(p,origin,angle){var x=p[0]-origin[0],z=p[2]-origin[2],c=Math.cos(angle),s=Math.sin(angle);return[origin[0]+c*x+s*z,p[1],origin[2]-s*x+c*z];}
  function scopePoint(p,a,pitch){var q=pitch?rotateX(p,SCOPE_PIVOT,a.telescopePitch*PI/180):p.slice();q=rotateY(q,[MAST.x,OBJECTIVE[1],MAST.z],a.telescopeYaw*PI/180);return[q[0]+a.baseShift*.001,q[1]+a.telescopeHeight*.001,q[2]];}
  function barrelUndersideY(z,pitch){return SCOPE_PIVOT[1]-Math.tan(pitch)*(z-SCOPE_PIVOT[2])-BARREL_RADIUS/Math.cos(pitch);}
  function input(options) {
    var o = options || {}, m = Number(o.mass), supplied = o.extension !== undefined && o.extension !== null && Number.isFinite(Number(o.extension));
    m = Number.isFinite(m) ? clamp(m, 2, 10) : 2;
    var t=TEACHING,physical = supplied ? Math.max(0, Number(o.extension)) * .001 : (m-t.preloadKg)*t.gravity*t.wireLengthM/(t.youngModulusPa*PI*t.wireDiameterM*t.wireDiameterM/4);
    var shift = clamp(physical * 3, 0, .0036);
    return { mass: m, discCount: Math.round(m), extensionMM: physical * 1000, wireExtensionM: physical, shift: shift, displayScale: 3, displaySaturated: physical * 3 > .0036, adjustment:adjustment(o) };
  }
  function layout(options) {
    var s = input(options), a=s.adjustment, height=a.platformHeight*.001, theta = Math.asin((s.shift+height) / .07), co = Math.cos(theta), si = Math.sin(theta);
    function turn(p) { var y = p[1] - PIVOT[1], z = p[2] - PIVOT[2]; return [p[0], PIVOT[1]+height + co * y + si * z, PIVOT[2] - si * y + co * z]; }
    function mirrorTurn(p){return turn(rotateX(p,MIRROR_CENTER,-a.mirrorPitch*PI/180));}
    var center = turn(MIRROR_CENTER), angle=theta+a.mirrorPitch*PI/180, normal = [0, Math.sin(angle), Math.cos(angle)], objective=scopePoint(OBJECTIVE,a,true);
    var displayCenter=presentationPoint(center,'lever',s),displayObjective=presentationPoint(objective,'scope',s),dy=displayObjective[1]-displayCenter[1],dz=displayObjective[2]-displayCenter[2];
    var projection = dy * normal[1] + dz * normal[2], qZ = 2 * projection * normal[2] - dz, qY = 2 * projection * normal[1] - dy;
    var rulerPoint=presentationPoint(scopePoint([RULER.rayX,0,RULER.frontPlaneZ],a,false),'scope',s),range=rulerPoint[2]-displayCenter[2],ratio=range/qZ;
    var point = [(rulerPoint[0]+ratio*displayObjective[0])/(1+ratio), displayCenter[1], displayCenter[2]];
    var scale = [rulerPoint[0], displayCenter[1] + range * qY / qZ, rulerPoint[2]];
    var incident = unit(sub(point, scale)), outgoing = unit(sub(displayObjective, point)), reflected = sub(incident, mul(normal, 2 * dot(incident, normal)));
    var top = [[-.024, 1.064, .02], [.024, 1.064, .02], [0, 1.064, -.05]].map(turn);
    var bottom = [[-.024, 1.0615, .02], [.024, 1.0615, .02], [0, 1.0615, -.05]].map(turn);
    s.theta = theta; s.normal = normal; s.center = center; s.turn = turn; s.mirrorTurn=mirrorTurn; s.pivot = add(PIVOT,[0,height,0]);s.objective=objective;
    s.frontA = turn(FRONT_A); s.frontB = turn(FRONT_B); s.rear = turn(REAR); s.plate = { top: top, bottom: bottom };
    s.ray = { scale: scale, mirror: point, objective: displayObjective, incident: incident, outgoing: outgoing, reflected: reflected, reflectionResidual: length(sub(reflected, outgoing)) };
    s.distanceD = RULER.frontPlaneZ+PRESENTATION.scopeShiftZ-displayCenter[2];
    return s;
  }

  function mesh() {
    var faces = [],subpart='';
    function face(v, material, part, extra, transform) {
      var points = transform ? v.map(transform) : v;
      var n = cross(sub(points[1], points[0]), sub(points[2], points[0]));
      if (length(n) < 1e-15) return;
      var f = { v: points, n: unit(n), material: material, part: part, subpart:subpart, edges: false };
      if (extra) Object.keys(extra).forEach(function (key) { f[key] = extra[key]; });
      if(f.vertexNormals&&transform)f.vertexNormals=f.vertexNormals.map(function(normal,i){return unit(sub(transform(add(v[i],normal)),points[i]));});
      faces.push(f);
    }
    function box(x, y, z, w, h, d, material, part, transform) {
      var a = [[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z],[x,y,z+d],[x+w,y,z+d],[x+w,y+h,z+d],[x,y+h,z+d]];
      [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]].forEach(function (indices) { face(indices.map(function (i) { return a[i]; }), material, part, null, transform); });
    }
    function basis(a, b) { var axis = unit(sub(b, a)), u = unit(cross(axis, Math.abs(axis[1]) < .85 ? [0,1,0] : [1,0,0])); return { axis: axis, u: u, v: cross(axis, u) }; }
    function circle(center, radius, axes, count) {
      var result = [];
      for (var i = 0; i < count; i++) { var t = 2 * PI * i / count; result.push(add(center, add(mul(axes.u, radius * Math.cos(t)), mul(axes.v, radius * Math.sin(t))))); }
      return result;
    }
    function cylinder(a, b, radius, material, part, segments, transform, endRadius) {
      var count = (radius > .006 && (material === 'chrome' || material === 'silver')) ? Math.max(48, segments || 20) : (segments || 20), axes = basis(a, b), ra = radius, rb = endRadius === undefined ? radius : endRadius;
      var aa = circle(a, ra, axes, count), bb = circle(b, rb, axes, count);
      var slope=(ra-rb)/length(sub(b,a)),normals=[];
      for(var ni=0;ni<count;ni++){var angle=2*PI*ni/count;normals.push(unit(add(add(mul(axes.u,Math.cos(angle)),mul(axes.v,Math.sin(angle))),mul(axes.axis,slope))));}
      // Short axial patches keep side-mounted controls in front of the barrel
      // when the Canvas painter orders faces from an oblique camera angle.
      var strips = part === 'telescope' && Math.abs(axes.axis[2]) > .9 ? Math.max(1, Math.ceil(length(sub(b,a))/.018)) : 1;
      for (var s = 0; s < strips; s++) {
        var t0 = s/strips, t1 = (s+1)/strips;
        var lower = s === 0 ? aa : circle(add(a,mul(sub(b,a),t0)),ra+(rb-ra)*t0,axes,count);
        var upper = s === strips-1 ? bb : circle(add(a,mul(sub(b,a),t1)),ra+(rb-ra)*t1,axes,count);
        for (var j = 0; j < count; j++) { var k = (j + 1) % count; face(ra===0?[lower[j],upper[k],upper[j]]:[lower[j],lower[k],upper[k],upper[j]], material, part, {vertexNormals:ra===0?[unit(add(normals[j],normals[k])),normals[k],normals[j]]:[normals[j],normals[k],normals[k],normals[j]]}, transform); }
      }
      if (ra > 0) face(aa.slice().reverse(), material, part, null, transform);
      if (rb > 0) face(bb, material, part, null, transform);
    }
    function ring(a, b, outer, inner, material, part, segments, transform) {
      var count = segments || 32, axes = basis(a,b), ao = circle(a,outer,axes,count), bo = circle(b,outer,axes,count), ai = circle(a,inner,axes,count), bi = circle(b,inner,axes,count);
      for (var j=0; j<count; j++) { var k=(j+1)%count;
        var nj=unit(sub(ao[j],a)),nk=unit(sub(ao[k],a));
        face([ao[j],ao[k],bo[k],bo[j]],material,part,{vertexNormals:[nj,nk,nk,nj]},transform);
        face([ai[k],ai[j],bi[j],bi[k]],material,part,{vertexNormals:[mul(nk,-1),mul(nj,-1),mul(nj,-1),mul(nk,-1)]},transform);
        face([ao[k],ao[j],ai[j],ai[k]],material,part,null,transform);
        face([bo[j],bo[k],bi[k],bi[j]],material,part,null,transform);
      }
    }
    function line(a, b, color, width, part, dash, arrow, transform) {
      faces.push({ v: transform ? [transform(a),transform(b)] : [a,b], line: true, color: color || '#404b50', width: width || .7, dash: dash || [], arrow: !!arrow, part: part || '', subpart:subpart, material: part === 'wire' ? 'wire' : 'silver', edges: false });
    }
    function disc(center, normal, radius, material, part, count, extra, transform) {
      var axes = basis(center,add(center,normal)); face(circle(center,radius,axes,count||40),material,part,extra,transform);
    }
    function knurl(a,b,radius,material,part,count,transform) {
      cylinder(a,b,radius,material,part,count||24,transform);
      var axes=basis(a,b),aa=circle(a,radius*1.002,axes,count||24),bb=circle(b,radius*1.002,axes,count||24);
      for(var i=0;i<aa.length;i++) line(aa[i],bb[i],material==='black'?'#5a6061':'#717c7f',.48,part,[],false,transform);
    }
    function polygonPrism(points, offset, material, part, transform) {
      // points are counterclockwise when viewed from the positive offset side.
      var far=points.map(function(p){return add(p,offset);});
      face(points.slice().reverse(),material,part,null,transform); face(far,material,part,null,transform);
      for(var i=0;i<points.length;i++){var j=(i+1)%points.length;face([points[i],points[j],far[j],far[i]],material,part,null,transform);}
    }
    function capsuleY(a,b,radius,y0,y1,material,part) {
      var angle=Math.atan2(b[1]-a[1],b[0]-a[0]),outline=[],i,t;
      for(i=0;i<=10;i++){t=angle-PI/2+i*PI/10;outline.push([b[0]+Math.cos(t)*radius,y0,b[1]+Math.sin(t)*radius]);}
      for(i=0;i<=10;i++){t=angle+PI/2+i*PI/10;outline.push([a[0]+Math.cos(t)*radius,y0,a[1]+Math.sin(t)*radius]);}
      // Positive winding in x,z points toward -y, hence reverse for +y extrusion.
      polygonPrism(outline.reverse(),[0,y1-y0,0],material,part);
    }
    return { faces: faces, tag:function(value){subpart=value;}, face: face, box: box, cylinder: cylinder, ring: ring, line: line, disc: disc, knurl: knurl, prism: polygonPrism, capsuleY: capsuleY };
  }

  // Mechanically modelled hardware; all optical reference planes and teaching
  // dimensions remain unchanged. The supplied close-ups determine proportions,
  // not calibrated dimensions or material composition.
  function starKnob(g,a,b,r,material,part){
    var n=40,sign=b[0]>a[0]?1:-1,aa=[],bb=[];
    for(var i=0;i<n;i++){var t=2*PI*i/n,rr=r*(.88+.12*Math.cos(5*t));aa.push([a[0],a[1]+rr*Math.cos(t),a[2]+rr*Math.sin(t)]);bb.push([b[0],b[1]+rr*Math.cos(t),b[2]+rr*Math.sin(t)]);}
    for(i=0;i<n;i++){var j=(i+1)%n;var side=[aa[i],aa[j],bb[j],bb[i]],capA=[a,aa[j],aa[i]],capB=[b,bb[i],bb[j]];if(sign<0){side.reverse();capA.reverse();capB.reverse();}g.face(side,material,part);g.face(capA,material,part);g.face(capB,material,part);}
  }
  function diamondSleeve(g,a,b,r,material,part){
    g.cylinder(a,b,r,material,part,48);
    var axis=unit(sub(b,a)),u=unit(cross(axis,[0,0,1])),v=cross(axis,u),n=30;
    for(var i=0;i<n;i++){var t=2*PI*i/n;[-1,1].forEach(function(dir){var p=[];for(var k=0;k<=5;k++){var q=k/5,ang=t+dir*q*PI/3;p.push(add(add(a,mul(sub(b,a),q)),add(mul(u,r*1.002*Math.cos(ang)),mul(v,r*1.002*Math.sin(ang)))));}for(k=0;k<5;k++)g.line(p[k],p[k+1],'#8b8a85',.38,part);});}
  }
  // An annular sector is a solid piece, not a dark marking over a full disc.
  // It is used for the three-jaw collet and for real open-slot weights.
  function annularSector(g,c,y0,y1,ri,ro,a0,a1,n,material,part){
    function p(r,t,y){return[c[0]+r*Math.cos(t),y,c[1]+r*Math.sin(t)];}
    for(var i=0;i<n;i++){var a=a0+(a1-a0)*i/n,b=a0+(a1-a0)*(i+1)/n;
      var ia=p(ri,a,y0),ib=p(ri,b,y0),oa=p(ro,a,y0),ob=p(ro,b,y0),it=p(ri,a,y1),jt=p(ri,b,y1),ot=p(ro,a,y1),pt=p(ro,b,y1);
      g.face([it,jt,pt,ot],material,part);g.face([ia,oa,ob,ib],material,part);g.face([oa,ot,pt,ob],material,part);g.face([ia,ib,jt,it],material,part);
      if(i===0)g.face([ia,it,ot,oa],material,part);if(i===n-1)g.face([ib,ob,pt,jt],material,part);
    }
  }
  function makeFrame(g) {
    // Open triangular casting connects the two uprights and a third levelling foot.
    g.tag('frame_base');var feet=[[-.135,0],[.135,0],[0,.135]];
    for(var k=0;k<3;k++){var a=feet[k],b=feet[(k+1)%3];g.capsuleY(a,b,.019,.006,.026,'cast','frame');g.cylinder([a[0],0,a[1]],[a[0],.009,a[1]],.024,'black','frame',24);g.cylinder([a[0],.008,a[1]],[a[0],.030,a[1]],.004,'chrome','frame',16);}
    [-.135,.135].forEach(function(x){
      g.tag('frame_base');
      g.cylinder([x,0,0],[x,.026,0],.031,'cast','frame',24);
      g.tag('frame_rod');
      g.cylinder([x,.025,0],[x,2.02,0],.0125,'chrome','frame',24);
      g.tag('frame_upper');
      g.cylinder([x,2.02,0],[x,2.039,0],.0135,'black','frame',24);
      [1.045,1.885].forEach(function(y){
        g.tag(y>1.5?'frame_upper':'frame_lower');
        g.cylinder([x,y-.022,0],[x,y+.022,0],.019,'silver','frame',24);
        var side=x<0?-1:1;
        g.cylinder([x+side*.016,y,0],[x+side*.031,y,0],.004,'chrome','frame',12);
        starKnob(g,[x+side*.028,y,0],[x+side*.044,y,0],.017,'black','frame');
      });
    });
    g.tag('frame_upper');
    g.box(-.157,1.875,-.019,.314,.023,.038,'silver','frame');
    g.box(-.018,1.877,-.063,.036,.023,.079,'silver','frame');
    // Separate upper collet nut, knurled clamping sleeve and top tensioning nut.
    diamondSleeve(g,[0,1.855,-.05],[0,1.868,-.05],.0102,'darkSteel','wire');
    g.cylinder([0,1.868,-.05],[0,1.871,-.05],.0085,'chrome','wire',32);
    diamondSleeve(g,[0,1.871,-.05],[0,1.892,-.05],.0102,'darkSteel','wire');
    g.cylinder([0,1.892,-.05],[0,1.913,-.05],.009,'chrome','wire',32);
    diamondSleeve(g,[0,1.913,-.05],[0,1.931,-.05],.013,'silver','wire');
    // Real pulley, axle and a continuous supply-wire arc above the crossbar.
    var px=-.034,py=1.967,pz=-.007,pr=.034;
    g.prism([[-.052,1.897,-.014],[-.016,1.897,-.014],[-.026,1.958,-.014],[-.042,1.958,-.014]],[0,0,.008],'silver','frame');
    g.cylinder([px,py,pz-.009],[px,py,pz+.012],.005,'chrome','frame',24);
    g.cylinder([px,py,pz-.004],[px,py,pz+.004],pr-.0015,'black','frame',64);
    g.ring([px,py,pz-.006],[px,py,pz-.003],pr,pr-.003,'black','frame',64);
    g.ring([px,py,pz+.003],[px,py,pz+.006],pr,pr-.003,'black','frame',64);
    g.disc([px,py,pz+.0121],[0,0,1],.0046,'chrome','frame',24);
    var cable=[];for(var ci=0;ci<=32;ci++){var ct=PI*ci/32;cable.push([px+pr*Math.cos(ct),py+pr*Math.sin(ct),pz]);}
    for(ci=0;ci<cable.length-1;ci++)g.line(cable[ci],cable[ci+1],'#8e9492',.68,'frame');
    g.line(cable[0],[0,1.931,-.05],'#8e9492',.68,'frame');g.line(cable[cable.length-1],[-.068,1.898,-.007],'#8e9492',.68,'frame');
    // Solid support plate. Only the moving lower clamp has a small round bore.
    // Connecting each circular sector to the rectangular perimeter avoids the
    // former open rectangular window and leaves a real, closed metal sidewall.
    g.tag('platform');
    var p=PLATFORM,h=p.hole,dy=p.topY-p.bottomY,outline=[],inner=[],count=64,neck=-.006;
    for(var k=0;k<count;k++){
      var a=2*PI*k/count,dx=Math.cos(a),dz=Math.sin(a),tx=dx>0?(p.xMax-h.centerX)/dx:dx<0?(p.xMin-h.centerX)/dx:Infinity,tz=dz>0?(neck-h.centerZ)/dz:dz<0?(p.zMin-h.centerZ)/dz:Infinity,t=Math.min(tx,tz);
      outline.push([h.centerX+dx*t,p.topY,h.centerZ+dz*t]);inner.push([h.centerX+dx*h.radius,p.topY,h.centerZ+dz*h.radius]);
    }
    for(k=0;k<count;k++){var j=(k+1)%count,top=[inner[k],outline[k],outline[j],inner[j]],bottom=top.map(function(q){return[q[0],p.bottomY,q[2]];});
      g.face(top.slice().reverse(),'silver','frame');g.face(bottom,'cast','frame');
      g.face([inner[k],inner[j],[inner[j][0],p.bottomY,inner[j][2]],[inner[k][0],p.bottomY,inner[k][2]]].reverse(),'cast','frame');
      g.face([outline[j],outline[k],[outline[k][0],p.bottomY,outline[k][2]],[outline[j][0],p.bottomY,outline[j][2]]].reverse(),'silver','frame');
    }
    // T-shaped projecting tray with three actual shallow machined channels.
    // The central channel floor remains exactly at the two front-foot contacts.
    var x0=-.084,w=.168,land=p.topY+.0013,profile=[[neck,land]],grooves=[.009,.020,.031];
    grooves.forEach(function(z){profile.push([z-.002,land],[z-.00085,p.topY],[z+.00085,p.topY],[z+.002,land]);});profile.push([p.zMax,land]);
    for(var q=0;q<profile.length-1;q++){var a=profile[q],b=profile[q+1];g.prism([[x0,a[1],a[0]],[x0,b[1],b[0]],[x0,p.bottomY,b[0]],[x0,p.bottomY,a[0]]],[w,0,0],a[1]===p.topY||b[1]===p.topY?'groove':'silver','frame');}
    [-.135,.135].forEach(function(x){g.disc([x,p.topY+.0002,.013],[0,1,0],.003,'chrome','frame',16);});
  }

  function makeLever(g,L) {
    var turn=L.turn,mirrorTurn=L.mirrorTurn;
    g.tag('lever_body');
    // The photographed lever uses a removable bent steel rod, not a washer
    // around the wire. The rod extends forward through a rectangular clamp.
    g.box(-.027,1.0615,-.006,.054,.0025,.032,'silver','lever',turn);
    var x=REAR[0],joint=[x,1.069,-.048],tail=[x,1.069,.037];
    g.cylinder(joint,tail,.00225,'darkSteel','lever',24,turn);
    g.cylinder(joint,[x,1.064,-.050],.00225,'darkSteel','lever',20,turn,.0016);
    g.cylinder([x,1.064,-.050],[x,1.0615,-.050],.0016,'darkSteel','lever',16,turn);
    g.cylinder(REAR,[x,1.0615,REAR[2]],0,'black','lever',16,turn,.0015);
    g.box(-.003,1.064,-.008,.018,.013,.023,'cast','lever',turn);
    g.cylinder([.015,1.070,.003],[.020,1.070,.003],.0022,'chrome','lever',16,turn);
    g.knurl([.019,1.070,.003],[.024,1.070,.003],.0049,'silver','lever',24,turn);
    // Drilled mounting ears on the yoke, distinct from the two pointed feet.
    [-.030,.030].forEach(function(xx){g.ring([xx,1.064,.012],[xx,1.069,.012],.0065,.0022,'silver','lever',28,turn);});
    [FRONT_A,FRONT_B].forEach(function(p){g.cylinder(p,[p[0],1.064,p[2]],0,'black','lever',12,turn,.0026);});
    // The mirror's casting flares smoothly into the two forward foot supports.
    g.prism([[-.032,1.064,-.0034],[.032,1.064,-.0034],[.032,1.073,-.0034],[.019,1.080,-.0034],[-.019,1.080,-.0034],[-.032,1.073,-.0034]],[0,0,.0068],'silver','lever',turn);
    var center=MIRROR_CENTER,outer=.0383,inner=.0337,n=24;
    for(var i=0;i<n;i++){
      var a=PI+i*PI/n,b=PI+(i+1)*PI/n;
      var quad=[[outer*Math.cos(a),center[1]+outer*Math.sin(a),-.0028],[outer*Math.cos(b),center[1]+outer*Math.sin(b),-.0028],[inner*Math.cos(b),center[1]+inner*Math.sin(b),-.0028],[inner*Math.cos(a),center[1]+inner*Math.sin(a),-.0028]];
      g.prism(quad,[0,0,.0056],'silver','lever',turn);
    }
    g.tag('mirror');
    g.ring([0,center[1],-.010],[0,center[1],.0003],.033,MIRROR_RADIUS+.00015,'black','lever',64,mirrorTurn);
    g.ring([0,center[1],-.0006],[0,center[1],.0007],.0333,MIRROR_RADIUS+.0001,'black','lever',64,mirrorTurn);
    g.disc([0,center[1],-.0101],[0,0,-1],.0327,'black','lever',64,null,mirrorTurn);
    g.disc(center,[0,0,1],MIRROR_RADIUS,'glass','lever',64,{glass:true,edges:false},mirrorTurn);
    g.tag('mirror_spindle');
    [-1,1].forEach(function(side){
      g.cylinder([side*.0327,center[1],0],[side*.042,center[1],0],.0028,'chrome','lever',12,turn);
      g.cylinder([side*.036,center[1],0],[side*.041,center[1],0],.0063,'silver','lever',28,turn);g.knurl([side*.042,center[1],0],[side*.047,center[1],0],.0058,'darkSteel','lever',32,turn);
    });
    g.tag('lever_body');g.disc([0,1.0707,.0035],[0,0,1],.0022,'black','lever',16,null,turn);
    // Silver reflection bands stay on the mirror plane and retain its round outline.
    g.tag('mirror');
    g.line([-.009,1.083,.00004],[-.009,1.131,.00004],'rgba(246,249,247,.65)',.85,'lever',[],false,mirrorTurn);
    g.line([.014,1.085,.00004],[.014,1.129,.00004],'rgba(255,255,255,.38)',.6,'lever',[],false,mirrorTurn);
  }

  function makeLoading(g,L) {
    var dy=L.shift,top=1.055-dy,base=.99-dy;
    g.tag('loading_wire');
    g.cylinder([0,top,-.05],[0,1.855,-.05],.00029,'wire','wire',8);
    g.tag('loading_clamp');
    g.cylinder([0,top-.018,-.05],[0,top-.003,-.05],.0108,'chrome','wire',40);
    g.ring([0,top-.003,-.05],[0,top,-.05],.0125,.0096,'chrome','wire',64);
    for(var jaw=0;jaw<3;jaw++){var ja=2*PI*jaw/3+.018;annularSector(g,[0,-.05],top-.003,top,.00065,.00958,ja,ja+2*PI/3-.036,16,'darkSteel','wire');}
    g.knurl([0,base+.012,-.05],[0,top-.018,-.05],.0125,'cast','wire',24);
    g.cylinder([0,base,-.05],[0,base+.013,-.05],.0106,'silver','wire',18);
    g.tag('loading_stem');g.cylinder([0,.64-dy,-.05],[0,base,-.05],.0008,'wire','mass',12);
    g.cylinder([0,.640-dy,-.05],[0,.655-dy,-.05],.0068,'black','mass',24);
    g.cylinder([-.008,.648-dy,-.05],[-.004,.648-dy,-.05],.002,'chrome','mass',12);
    g.tag('loading_mass');
    // Open J-hook and single hanger stem, with a small bottom retaining disc.
    // All masses have a genuine radial loading slot and a central bore.
    var hc=[.002,.629-dy,-.05],hr=.0094,hook=[];
    for(var i=0;i<=20;i++){var ha=-PI/2+i*1.64*PI/20;hook.push([hc[0]+hr*Math.cos(ha),hc[1]+hr*Math.sin(ha),hc[2]]);}
    for(i=0;i<hook.length-1;i++)g.cylinder(hook[i],hook[i+1],.0023,'darkSteel','mass',12);
    g.cylinder([0,.464-dy,-.05],hook[0],.0031,'darkSteel','mass',20);
    g.cylinder([0,.46-dy,-.05],[0,.465-dy,-.05],.018,'weight','mass',40);
    for(i=0;i<L.discCount;i++){
      var y=.4665+i*.0145-dy,slit=PI/9,az=PI/2+i*.18;
      annularSector(g,[0,-.05],y,y+.014,.0045,.042,az+slit/2,az+2*PI-slit/2,48,'weight','mass');
      g.disc([-.018,y+.01405,-.061],[0,1,0],.0025,'silver','mass',14);
    }
  }

  // Real chamfered outline rather than stacked rectangular blocks.
  function chamferTray(g,x0,x1,z0,z1,y0,y1,r,material,part){
    var q=[[x0+r,y0,z0],[x0,y0,z0+r],[x0,y0,z1-r],[x0+r,y0,z1],[x1-r,y0,z1],[x1,y0,z1-r],[x1,y0,z0+r],[x1-r,y0,z0]];
    g.prism(q,[0,y1-y0,0],material,part);
  }
  // Machined axial ribs: a true corrugated surface with bevelled ends, not
  // dark strokes on a featureless cylinder. Convex face patches stay portable.
  function ribbedSleeve(g,a,b,r,n,material,part){
    var axis=unit(sub(b,a)),u=unit(cross(axis,Math.abs(axis[1])<.85?[0,1,0]:[1,0,0])),v=cross(axis,u);
    var d=length(sub(b,a)),bevel=Math.min(.0009,d*.17),inner=r-.00065,N=n*4;
    function p(t,rr,k){var ang=2*PI*k/N;return add(add(a,mul(axis,t)),add(mul(u,rr*Math.cos(ang)),mul(v,rr*Math.sin(ang))));}
    function radius(k){return k%4===1||k%4===2?r:inner;}
    for(var i=0;i<N;i++){var j=(i+1)%N,ri=radius(i),rj=radius(j);
      g.face([p(bevel,ri,i),p(bevel,rj,j),p(d-bevel,rj,j),p(d-bevel,ri,i)],material,part);
      g.face([p(0,inner,i),p(0,inner,j),p(bevel,rj,j),p(bevel,ri,i)],material,part);
      g.face([p(d-bevel,ri,i),p(d-bevel,rj,j),p(d,inner,j),p(d,inner,i)],material,part);
    }
    g.disc(a,mul(axis,-1),inner,material,part,64);
    g.disc(b,axis,inner,material,part,64);
  }
  function makeTableAndStand(g,L) {
    g.tag('table_top');
    g.box(-.36,.715,1.30,.70,.035,.69,'table','table');
    g.box(-.36,.704,1.30,.70,.011,.025,'cast','table');
    g.box(-.36,.704,1.965,.70,.011,.025,'cast','table');
    [[-.312,1.348],[.292,1.348],[-.312,1.942],[.292,1.942]].forEach(function(p){
      g.tag('table_leg');
      g.box(p[0]-.014,.012,p[1]-.014,.028,.703,.028,'silver','table');
      g.tag('table_foot');
      g.box(p[0]-.015,0,p[1]-.015,.030,.015,.030,'black','table');
    });
    g.tag('stand');BASE_FEET.forEach(function(p){
      g.capsuleY([MAST.x,MAST.z],[p[0],p[2]],.022,.762,.784,'cast','telescope');
      g.cylinder([p[0],.7505,p[2]],[p[0],.763,p[2]],.016,'black','telescope',18);
      g.cylinder([p[0],.777,p[2]],[p[0],.788,p[2]],.0042,'chrome','telescope',12);
      g.disc([p[0],.7881,p[2]],[0,1,0],.0031,'silver','telescope',12);
    });
    g.cylinder([MAST.x,.772,MAST.z],[MAST.x,.802,MAST.z],.026,'cast','telescope',28);
    g.cylinder([MAST.x,MAST.bottomY,MAST.z],[MAST.x,MAST.topY,MAST.z],MAST.radius,'chrome','telescope',28);
    g.cylinder([MAST.x,MAST.topY,MAST.z],[MAST.x,MAST.topY+.016,MAST.z],.0131,'black','telescope',24);
    g.tag('telescope_carrier');
    // Cylindrical split collar and integral short cantilever, rather than two
    // oversized slabs. A single shallow chamfered cradle carries the tube.
    g.ring([MAST.x,1.039,MAST.z],[MAST.x,1.080,MAST.z],.0235,.0122,'cast','telescope',64);
    g.ring([MAST.x,1.0765,MAST.z],[MAST.x,1.0805,MAST.z],.024,.0122,'silver','telescope',48);
    chamferTray(g,-.051,.021,1.620,1.680,1.058,1.071,.010,'cast','telescope');
    chamferTray(g,-.031,.031,1.578,1.705,1.071,1.077,.0035,'satin','telescope');
    g.ring([MAST.x,1.053,1.6264],[MAST.x,1.053,1.6248],.0105,.0075,'cast','telescope',40);
    g.disc([MAST.x,1.053,1.6262],[0,0,-1],.0075,'black','telescope',40);
    [-.022,.022].forEach(function(xx){g.disc([xx,1.0771,1.694],[0,1,0],.0024,'chrome','telescope',16);g.line([xx-.0015,1.0772,1.694],[xx+.0015,1.0772,1.694],'#555b5b',.6,'telescope');});
    g.cylinder([-.059,1.056,1.65],[-.073,1.056,1.65],.0045,'chrome','telescope',12);
    g.knurl([-.069,1.056,1.65],[-.080,1.056,1.65],.013,'black','telescope',20);
    // A U-shaped fork joins the tray to the two side pivots. Its arms remain
    // outside the 23 mm barrel radius throughout the allowed pitch adjustment.
    g.tag('telescope_fork');
    chamferTray(g,-.028,.028,1.584,1.596,1.077,1.081,.0015,'satin','telescope');
    [-.028,.024].forEach(function(x){
      // Rounded cheeks with sloping shoulders and a circular axle boss.
      g.prism([[x,1.081,1.584],[x,1.081,1.596],[x,1.101,1.598],[x,1.111,1.596],[x,1.114,1.590],[x,1.111,1.584],[x,1.101,1.582]],[.004,0,0],'satin','telescope');
    });
    // The leaf is fixed to the tray at one end; its other end follows the tube.
    // Its upper edge touches the underside without entering the cylinder.
    var pitch=L.adjustment.telescopePitch*PI/180;
    var leafTop=rotateX([-.009,OBJECTIVE[1]-BARREL_RADIUS,1.681],SCOPE_PIVOT,pitch);
    var leafBottom=rotateX([-.009,OBJECTIVE[1]-BARREL_RADIUS-.002,1.681],SCOPE_PIVOT,pitch);
    g.tag('telescope_spring');
    g.prism([[-.009,1.077,1.620],[-.009,1.079,1.620],leafTop,leafBottom],[.018,0,0],'black','telescope');
    // A point tip represents the levelling screw contact. A broad flat end
    // would cut into a tilted barrel even when its centre touches correctly.
    g.tag('telescope_tilt_screw');
    var screwTop=barrelUndersideY(1.696,pitch);
    g.cylinder([0,1.049,1.696],[0,screwTop-.0025,1.696],.0027,'black','telescope',12);
    g.cylinder([0,screwTop-.0025,1.696],[0,screwTop,1.696],.0027,'silver','telescope',12,null,0);
    g.knurl([0,1.043,1.696],[0,1.055,1.696],.0065,'silver','telescope',18);
  }

  function makeTelescope(g) {
    var y=OBJECTIVE[1];
    g.tag('telescope_barrel');
    // Machined front bezel, narrow shoulder seam, curved bell shoulder and
    // satin cast tube. The optical reference plane itself is unchanged.
    g.cylinder([0,y,1.522],[0,y,1.546],.032,'satin','telescope',64);
    var shoulder=[[1.546,.032],[1.551,.0318],[1.558,.0305],[1.566,.0275],[1.574,.0245],[1.58,.023]];
    for(var sh=0;sh<shoulder.length-1;sh++){var aa=shoulder[sh],bb=shoulder[sh+1];g.cylinder([0,y,aa[0]],[0,y,bb[0]],aa[1],'satin','telescope',64,null,bb[1]);}
    g.cylinder([0,y,1.58],[0,y,1.718],.023,'satin','telescope',64);
    g.ring([0,y,1.514],[0,y,1.5218],.0324,.0277,'chrome','telescope',64);
    g.ring([0,y,1.5218],[0,y,1.523],.0322,.0277,'darkSteel','telescope',64);
    g.ring([0,y,1.5115],[0,y,1.514],.0319,.0278,'chrome','telescope',64);
    g.ring([0,y,1.5117],[0,y,1.514],.0278,.0258,'black','telescope',64);
    g.disc(OBJECTIVE,[0,0,-1],.0258,'lens','telescope',64,{edges:false});
    g.ring([0,y,1.5448],[0,y,1.5456],.03206,.0317,'darkSteel','telescope',64);
    g.line([-.015,y+.011,1.5119],[.010,y+.018,1.5119],'rgba(148,179,179,.65)',.8,'telescope');
    // Machined concentric threads visible on the objective bezel.
    for(var ri=0;ri<4;ri++){var rr=.0285+ri*.00095;for(var ti=0;ti<64;ti++){var ta=2*PI*ti/64,tb=2*PI*(ti+1)/64;g.line([rr*Math.cos(ta),y+rr*Math.sin(ta),1.5129],[rr*Math.cos(tb),y+rr*Math.sin(tb),1.5129],ri%2?'#a0a5a6':'#737a7d',.43,'telescope');}}
    g.cylinder([0,y,1.718],[0,y,1.726],.023,'satin','telescope',64,null,.0216);
    g.cylinder([0,y,1.726],[0,y,1.733],.0216,'chrome','telescope',64);
    g.tag('telescope_ocular');
    g.cylinder([0,y,1.732],[0,y,1.743],.0183,'black','telescope',48);
    g.cylinder([0,y,1.743],[0,y,1.761],.017,'black','telescope',48,null,.0158);
    ribbedSleeve(g,[0,y,1.761],[0,y,1.781],.0172,48,'black','telescope');
    g.ring([0,y,1.781],[0,y,1.790],.0164,.0105,'black','telescope',64);
    g.ring([0,y,1.787],[0,y,1.7888],.0109,.0105,'darkSteel','telescope',64);
    g.disc([0,y,1.789],[0,0,1],.0105,'lens','telescope',48);
    [{z:1.646,r:.017},{z:1.59,r:.010}].forEach(function(wheel){
      // The large focusing wheel is on the outside only. A duplicated wheel
      // on the column side would intersect the chrome mast in this instrument.
      g.tag(wheel.r>.012?'telescope_focus_wheel':'telescope_barrel');
      (wheel.r>.012?[1]:[-1,1]).forEach(function(side){
        var a=[side*.024,y,wheel.z],b=[side*.032,y,wheel.z],screw=[side*.0334,y,wheel.z];
        g.cylinder([side*.020,y,wheel.z],a,.0055,'chrome','telescope',32);
        // Small pivot knobs sit outside the fork cheeks; main focus wheel
        // has a recessed centre and a proper fine ribbed rim.
        var outer=wheel.r>.012?wheel.r:.0095;
        ribbedSleeve(g,a,b,outer,wheel.r>.012?52:36,'chrome','telescope');
        g.ring(b,[side*.033,y,wheel.z],outer-.00065,outer-.0020,'chrome','telescope',64);
        g.disc([side*.0322,y,wheel.z],[side,0,0],outer-.0020,'satin','telescope',64);
        g.ring([side*.0323,y,wheel.z],[side*.033,y,wheel.z],.0044,.0028,'darkSteel','telescope',32);
        g.disc(screw,[side,0,0],.0028,'silver','telescope',24);
        g.line([screw[0]+side*.0001,y-.0018,wheel.z-.001],[screw[0]+side*.0001,y+.0018,wheel.z+.001],'#353b3c',.85,'telescope');
        if(wheel.r>.012){g.ring([side*.0324,y+.006,wheel.z+.006],[side*.0329,y+.006,wheel.z+.006],.0025,.0017,'darkSteel','telescope',24);g.disc([side*.0325,y+.006,wheel.z+.006],[side,0,0],.0017,'black','telescope',24);}
      });
    });
    // Rear L sight and pointed front sight are different pieces. Both apertures
    // lie on the same rough-aim line, as shown in the close-up photographs.
    g.tag('telescope_barrel');
    [1.535,1.713].forEach(function(z,index){
      var cy=1.154,base=index?1.130:1.139,r=.0036,w=index?.006:.0065;
      g.box(-w,base,z-.012,w*2,.002,.014,'black','telescope');
      // Four sectors between the circular aperture and the outer plate leave
      // an actual through-hole; it is not a dark disc painted on a solid block.
      var sides=32;
      for(var j=0;j<sides;j++){
        var q0=2*PI*j/sides,q1=2*PI*(j+1)/sides;
        function edge(t){var dx=Math.cos(t),dy=Math.sin(t),tx=Math.abs(dx)>1e-8?w/Math.abs(dx):Infinity,ty=dy<0?(base+.002-cy)/dy:((index?1.163:1.165)-cy)/dy,scale=Math.min(tx,ty),xx=dx*scale,yy=cy+dy*scale;
          if(!index&&dy>0){var roof=(1.165-cy)/(dy+Math.abs(dx)*1.7);if(roof<scale){xx=dx*roof;yy=cy+dy*roof;}}return[xx,yy,z-.001];}
        g.prism([[r*Math.cos(q0),cy+r*Math.sin(q0),z-.001],edge(q0),edge(q1),[r*Math.cos(q1),cy+r*Math.sin(q1),z-.001]],[0,0,.002],'black','telescope');
      }
      [z-.009,z-.005].forEach(function(zz){g.disc([0,base+.0021,zz],[0,1,0],.0015,'chrome','telescope',10);});
    });
    [1.608,1.690].forEach(function(z){g.disc([0,y+.02308,z],[0,1,0],.0027,'darkSteel','telescope',24);g.disc([0,y+.02326,z],[0,1,0],.0021,'chrome','telescope',24);g.line([-.00145,y+.02337,z-.0003],[.00145,y+.02337,z+.0003],'#444949',.72,'telescope');});
  }

  function makeRuler(g) {
    var r=RULER;
    g.tag('ruler_scale');
    g.box(r.xMin,r.yMin,r.frontPlaneZ,r.xMax-r.xMin,r.yMax-r.yMin,r.backPlaneZ-r.frontPlaneZ,'silver','ruler');
    // The physical ruler has a central zero and mirror-written numerals,
    // centimetre labels and millimetre graduations at BOTH edges.
    var mid=(r.yMin+r.yMax)/2,z=r.frontPlaneZ-.00012;
    var glyph={0:[[0,0],[0,1],[.65,1],[.65,0],[0,0]],1:[[.08,.76],[.33,1],[.33,0]],2:[[0,.77],[.12,1],[.55,1],[.65,.8],[.65,.63],[0,0],[.65,0]],3:[[0,.94],[.55,1],[.65,.78],[.35,.5],[.65,.27],[.55,0],[0,.03]],4:[[.55,0],[.55,1],[0,.28],[.65,.28]],5:[[.65,1],[0,1],[0,.5],[.55,.5],[.65,.33],[.55,0],[0,0]],6:[[.55,1],[.12,.82],[0,.4],[0,.1],[.15,0],[.55,0],[.65,.15],[.65,.39],[.5,.52],[0,.4]],7:[[0,1],[.65,1],[.12,0]],8:[[.13,.5],[0,.67],[0,.88],[.13,1],[.52,1],[.65,.88],[.65,.67],[.13,.5],[0,.32],[0,.12],[.13,0],[.52,0],[.65,.12],[.65,.32],[.52,.5],[.13,.5]],9:[[.65,.6],[.15,.5],[0,.65],[0,.9],[.15,1],[.55,1],[.65,.85],[.65,.4],[.52,.12],[.1,0]]};
    for(var i=-150;i<=150;i++){
      var y=mid+i*.001,major=i%10===0,medium=i%5===0,len=major?.0082:medium?.0055:.0037,col=i<0?'#8a4843':'#42484a';
      g.line([r.xMin+.0008,y,z],[r.xMin+len,y,z],col,major?.78:.42,'ruler');g.line([r.xMax-len,y,z],[r.xMax-.0008,y,z],col,major?.78:.42,'ruler');
      if(major){var label=String(Math.abs(i/10)),h=.0068,spacing=.0052;
        for(var j=0;j<label.length;j++){var points=glyph[label[j]],cx=r.xCenter-(label.length-1)*spacing/2+j*spacing;
          // The engraved face is viewed from -z: camera right is -world x.
          // Positive world-x glyph strokes and ascending world-x digit order
          // therefore render as the complete horizontally mirrored label.
          for(var k=0;k<points.length-1;k++){var a=points[k],b=points[k+1];g.line([cx+(a[0]-.325)*h,y+(a[1]-.5)*h,z-.00002],[cx+(b[0]-.325)*h,y+(b[1]-.5)*h,z-.00002],col,.78,'ruler');}}
      }
    }
    // Compact vertical side bracket fixed to the telescope's carriage. The
    // photo shows two short U clamps near the carriage, not high outrigger arms.
    g.tag('ruler_mount');
    g.box(-.046, .987,1.625,.006,.136,.009,'silver','ruler');
    g.box(-.047,1.052,1.633,.013,.012,.017,'silver','ruler');
    [.995,1.115].forEach(function(y){
      // The two circular pressure pads are behind the ruler. Only the short
      // outer lips of the U-clamps reach the graduated front surface.
      g.box(r.xMin-.004,y-.008,1.622,.004,.016,.011,'silver','ruler');
      g.box(-.048,y-.008,1.622,.004,.016,.011,'silver','ruler');
      g.box(r.xMin-.004,y-.008,1.629,.039,.016,.004,'silver','ruler');
      g.box(r.xMin-.004,y-.006,1.622,.006,.012,.003,'silver','ruler');
      g.box(-.050,y-.006,1.622,.006,.012,.003,'silver','ruler');
      g.cylinder([r.xCenter,y,1.6281],[r.xCenter,y,1.632],.0115,'silver','ruler',48);
      g.ring([r.xCenter,y,1.632],[r.xCenter,y,1.633],.0115,.0086,'chrome','ruler',40);
      g.cylinder([r.xCenter,y,1.632],[r.xCenter,y,1.641],.0024,'chrome','ruler',16);
      g.knurl([r.xCenter,y,1.639],[r.xCenter,y,1.645],.0074,'silver','ruler',32);
    });
  }

  function clippedPlate(L) {
    var topY=PLATFORM.topY+L.adjustment.platformHeight*.001,vertices=L.plate.top.concat(L.plate.bottom),edges=[[0,1],[1,2],[2,0],[3,4],[4,5],[5,3],[0,3],[1,4],[2,5]],points=vertices.filter(function(p){return p[1]<=topY+1e-12;});
    edges.forEach(function(e){var a=vertices[e[0]],b=vertices[e[1]];if((a[1]<topY&&b[1]>topY)||(b[1]<topY&&a[1]>topY)){var t=(topY-a[1])/(b[1]-a[1]);points.push(add(a,mul(sub(b,a),t)));}});
    return points;
  }
  function diagnostics(L) {
    var a=L.adjustment,h=PLATFORM.hole,clipped=clippedPlate(L),rearRadial=Math.hypot(L.rear[0]-a.columnOffset*.001,L.rear[2]+.05),displayCenter=presentationPoint(L.center,'lever',L),objective=presentationPoint(L.objective,'scope',L),hit=sub(L.ray.mirror,displayCenter);
    var incomingAtObjective=add(L.ray.mirror,mul(sub(L.ray.scale,L.ray.mirror),(objective[2]-L.ray.mirror[2])/(L.ray.scale[2]-L.ray.mirror[2])));
    var slotClear=clipped.every(function(p){return Math.hypot(p[0]-h.centerX,p[2]-h.centerZ)<h.radius&&p[1]>=PLATFORM.bottomY+a.platformHeight*.001;});
    return {
      reflectionResidual:L.ray.reflectionResidual,
      mirrorPlaneResidual:Math.abs(dot(hit,L.normal)),
      mirrorHitRadius:length(hit),mirrorHitClearance:MIRROR_RADIUS-length(hit),
      frontContactResidual:Math.max(Math.abs(L.frontA[1]-PLATFORM.topY-a.platformHeight*.001),Math.abs(L.frontB[1]-PLATFORM.topY-a.platformHeight*.001)),
      rearContactResidual:Math.abs(L.rear[1]-(1.055-L.shift)),rearFootRadialOffset:rearRadial,rearFootSupportClearance:.0125-rearRadial-.0016,
      leverPlateClearsPlatform:slotClear,clippedPlateVertexCount:clipped.length,
      lowerClampClearsSlot:Math.abs(a.columnOffset*.001)+.0125<h.radius,
      clampBoreClearance:h.radius-.0125-Math.abs(a.columnOffset*.001),
      wireRearFootClearance:Math.abs(REAR[0]-a.columnOffset*.001)-.00225-.00029,
      scaleWithinRuler:L.ray.scale[1]>=RULER.yMin+PRESENTATION.opticalHeightShift+(a.telescopeHeight+a.rulerHeight)*.001&&L.ray.scale[1]<=RULER.yMax+PRESENTATION.opticalHeightShift+(a.telescopeHeight+a.rulerHeight)*.001,
      incomingRayBodyClearance:Math.hypot(incomingAtObjective[0]-objective[0],incomingAtObjective[1]-objective[1])-.0324,
      mastBarrelClearance:Math.abs(MAST.x)-MAST.radius-.023,
      displayScale:L.displayScale,displaySaturated:L.displaySaturated,
      dimensionsArePhotoApproximate:true
    };
  }
  function inspection(L) {
    var A=L.adjustment,platform=copy(PLATFORM);platform.topY+=A.platformHeight*.001;platform.bottomY+=A.platformHeight*.001;
    var boundary=[];for(var i=0;i<64;i++){var a=i*2*PI/64;boundary.push(L.mirrorTurn([MIRROR_RADIUS*Math.cos(a),MIRROR_CENTER[1]+MIRROR_RADIUS*Math.sin(a),0]));}
    var info = {
      version:VERSION,geometryVersion:VERSION,mass:L.mass,discCount:L.discCount,extensionMM:L.extensionMM,wireExtensionM:L.wireExtensionM,shift:L.shift,theta:L.theta,adjustment:copy(A),
      // axis is the legacy optical-axis alias; the lever rotates about x.
      displayScale:3,displaySaturated:L.displaySaturated,axis:[0,0,1],opticalAxis:[0,0,1],rotationAxis:[1,0,0],rotationAngle:-L.theta,framePlane:{point:[0,1.107,0],normal:[0,0,1],z:0},
      rods:{centers:[[-.135,0,0],[.135,0,0]],radius:.0125,bottomY:.025,topY:2.02,spacing:.27,height:1.995},
      center:L.center.slice(),normal:L.normal.slice(),frontA:L.frontA.slice(),frontB:L.frontB.slice(),rear:L.rear.slice(),
      pivot:L.pivot.slice(),pivotAxis:[L.frontA.slice(),L.frontB.slice()],feet:{frontA:L.frontA.slice(),frontB:L.frontB.slice(),rear:L.rear.slice(),tipRadius:.0016},
      platform:Object.assign(platform,{shape:'T-shaped',grooveCentersZ:[.009,.020,.031],grooveDepth:.0013}),plate:copy(L.plate),leverStructure:{rearArm:'bent-rod',rearWireHoleRadius:0,rearRodRadius:.00225,frontFeet:2,rearContact:'point-foot-beside-wire',frontSeatZ:.02},lowerClamp:{centerX:A.columnOffset*.001,centerZ:-.05,radius:.0125,topY:1.055-L.shift,bottomY:.99-L.shift},
      mirror:{shape:'circle',center:L.center.slice(),normal:L.normal.slice(),radius:MIRROR_RADIUS,rimOuterRadius:.0333,backHousingDepth:.010,boundary:boundary},
      ruler:copy(RULER),rulerMount:{clampHeights:[.995,1.115],verticalRail:true,shortArmLength:.025,scaleOnFrontOnly:true,mirroredNumerals:true,divisionM:.001},objective:L.objective.slice(),ray:copy(L.ray),distanceD:L.distanceD,
      telescope:{axis:{point:L.objective.slice(),direction:unit(sub(scopePoint([0,1.107,1.79],A,true),L.objective))},barrelRadius:.023,objectiveOuterRadius:.0324,zMin:1.5115,zMax:1.790,mast:copy(MAST),baseFeet:copy(BASE_FEET),sharedRulerStand:true,largeFocusWheelSide:1},
      table:{topY:.75,bottomY:.715,xMin:-.36,xMax:.34,zMin:1.30,zMax:1.99},
      wire:{top:[0,1.855,-.05],bottom:[A.columnOffset*.001,1.055-L.shift,-.05],initialLength:.8,displayLength:.8+L.shift,physicalExtensionM:L.wireExtensionM},
      massAssembly:{panBottomY:.46-L.shift,panTopY:.465-L.shift,discRadius:.042,discThickness:.014,slotAngleDeg:20,discCount:L.discCount,stemBottomY:.64-L.shift},
      diagnostics:diagnostics(L)
    };
    var dy=PRESENTATION.opticalHeightShift,dz=PRESENTATION.scopeShiftZ,lift=PRESENTATION.loadingLift;
    function apparatus(p){return presentationPoint(p,'lever',L);}
    function scope(p){return presentationPoint(p,'scope',L);}
    info.presentationLayout=copy(PRESENTATION);info.teachingParameters=copy(TEACHING);
    info.framePlane.point=apparatus(info.framePlane.point);
    info.rods.topY=PRESENTATION.frameTopY;info.rods.height=info.rods.topY-info.rods.bottomY;
    ['center','frontA','frontB','rear','pivot'].forEach(function(k){info[k]=apparatus(info[k]);});
    info.pivotAxis=info.pivotAxis.map(apparatus);
    ['frontA','frontB','rear'].forEach(function(k){info.feet[k]=apparatus(info.feet[k]);});
    info.platform.topY+=dy;info.platform.bottomY+=dy;
    info.plate.top=info.plate.top.map(apparatus);info.plate.bottom=info.plate.bottom.map(apparatus);
    info.lowerClamp.topY+=dy;info.lowerClamp.bottomY+=dy;
    info.mirror.center=apparatus(info.mirror.center);info.mirror.boundary=info.mirror.boundary.map(apparatus);
    info.ruler.yMin+=dy;info.ruler.yMax+=dy;info.ruler.frontPlaneZ+=dz;info.ruler.backPlaneZ+=dz;
    info.rulerMount.clampHeights=info.rulerMount.clampHeights.map(function(y){return y+dy;});
    info.objective=scope(info.objective);info.displayDistanceD=info.distanceD;
    info.telescope.axis.point=scope(info.telescope.axis.point);info.telescope.zMin+=dz;info.telescope.zMax+=dz;
    info.telescope.mast.x+=A.baseShift*.001;info.telescope.mast.z+=dz;info.telescope.mast.bottomY+=dy;info.telescope.mast.topY+=dy;
    info.telescope.baseFeet=info.telescope.baseFeet.map(function(p){var q=scope(p);q[0]+=A.baseShift*.001;return q;});
    info.table.topY+=dy;info.table.bottomY+=dy;info.table.zMin+=dz;info.table.zMax+=dz;info.table.legHeight=.703+dy;
    info.wire.top=presentationPoint(info.wire.top,'frame_upper',L);info.wire.bottom=apparatus(info.wire.bottom);
    info.wire.physicalInitialLength=TEACHING.wireLengthM;info.wire.displayInitialLength=PRESENTATION.wireDisplayLength;info.wire.displayLength=info.wire.displayInitialLength+L.shift;
    info.massAssembly.panBottomY+=dy+lift;info.massAssembly.panTopY+=dy+lift;info.massAssembly.stemBottomY+=dy+lift;info.massAssembly.stemLength=.35-lift;
    return info;
  }
  function adjustFaces(faces,L){
    var a=L.adjustment;
    return faces.filter(function(f){return a.leverPlaced||f.part!=='lever';}).map(function(f){
      var tag=f.subpart,original=f.v;
      function adjustPoint(point){var p=point.slice();
        if(tag==='platform')p[1]+=a.platformHeight*.001;
        else if(tag==='stand')p[0]+=a.baseShift*.001;
        else if(tag==='loading_clamp'||tag==='loading_mass'||tag==='loading_stem')p[0]+=a.columnOffset*.001;
        else if(tag==='loading_wire')p[0]+=a.columnOffset*.001*clamp((1.855-p[1])/(.8+L.shift),0,1);
        else if(tag==='ruler_scale'){p[1]+=a.rulerHeight*.001;p=scopePoint(p,a,false);}
        else if(tag==='ruler_mount'||tag==='telescope_carrier'||tag==='telescope_fork'||tag==='telescope_spring'||tag==='telescope_tilt_screw')p=scopePoint(p,a,false);
        else if(tag==='telescope_barrel'||tag==='telescope_focus_wheel'||tag==='telescope_ocular'){
          if(tag==='telescope_ocular')p[2]+=(a.eyepiece-50)*.00004;
          if(tag==='telescope_focus_wheel')p=rotateX(p,[0,OBJECTIVE[1],1.646],(a.objectiveFocus-65)*.07);
          p=scopePoint(p,a,true);
        }
        return p;
      }
      f.v=original.map(adjustPoint);
      if(f.vertexNormals)f.vertexNormals=f.vertexNormals.map(function(n,i){
        // The wire is the one non-rigid transform: use its shear's inverse
        // transpose rather than rotating a normal as if it were a position.
        if(tag==='loading_wire')return unit([n[0],n[1]+a.columnOffset*.001*n[0]/(PRESENTATION.wireDisplayLength+L.shift),n[2]]);
        return unit(sub(adjustPoint(add(original[i],n)),f.v[i]));
      });
      f.v=f.v.map(function(p){return presentationPoint(p,tag,L);});
      if(!f.line)f.n=unit(cross(sub(f.v[1],f.v[0]),sub(f.v[2],f.v[0])));
      return f;
    });
  }
  function build(options) {
    var L=layout(options),g=mesh();
    makeTableAndStand(g,L);makeFrame(g);makeLoading(g,L);makeLever(g,L);makeTelescope(g);makeRuler(g);
    g.tag('ray');
    g.line(L.ray.scale,L.ray.mirror,'#a77027',1.15,'ray',[5,4],true);
    g.line(L.ray.mirror,L.ray.objective,'#357c88',1.15,'ray',[5,4],true);
    g.faces=adjustFaces(g.faces,L);
    var min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    g.faces.forEach(function(f){f.v.forEach(function(p){for(var k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k]);}});});
    var info=inspection(L);
    function scopeAnchor(p,pitch){return presentationPoint(scopePoint(p,L.adjustment,pitch),'scope',L);}
    return {faces:g.faces,layout:info,anchors:{frame:presentationPoint([0,1.885,0],'frame_upper',L),wire:mul(add(info.wire.top,info.wire.bottom),.5),lever:info.center.slice(),mirror:info.center.slice(),telescope:scopeAnchor([0,1.107,1.64],true),ruler:scopeAnchor([RULER.xCenter,1.235+L.adjustment.rulerHeight*.001,RULER.frontPlaneZ],false),mass:presentationPoint([L.adjustment.columnOffset*.001,.50-L.shift,-.05],'loading_mass',L),mast:presentationPoint([MAST.x+L.adjustment.baseShift*.001,1.27,MAST.z],'scope',L),scopeEyepiece:scopeAnchor([0,1.107,1.790+(L.adjustment.eyepiece-50)*.00004],true),sightRear:scopeAnchor([0,1.154,1.713],true),sightFront:scopeAnchor([0,1.154,1.535],true),carrier:scopeAnchor([0,1.063,1.65],false),frontFoot:info.frontA.slice(),rearFoot:info.rear.slice()},bounds:{min:min,max:max},diagnostics:info.diagnostics};
  }
  global.YoungApparatusModel={build:build,inspect:function(options){return inspection(layout(options));},version:VERSION,presets:presets,materials:materials,presentationLayout:copy(PRESENTATION),teachingParameters:copy(TEACHING)};
})(typeof window!=='undefined'?window:globalThis);
