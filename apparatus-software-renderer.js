/* Canvas fallback with per-pixel depth. No external dependency or painter sorting. */
(function(global){
  'use strict';
  // Local built-ins keep the tight raster loops fast in isolated JS contexts.
  var math=Math,finiteNumber=Number.isFinite;
  var PARTS={frame:1,lever:2,telescope:3,ruler:3,wire:4,mass:5,table:6,ray:7};
  var FALLBACK={chrome:{color:'#b8c1c5',metalness:.95},silver:{color:'#b8bdbe',metalness:.72},black:{color:'#252b2d',metalness:.2},cast:{color:'#838d8d',metalness:.46},glass:{color:'#c4d0d1',metalness:.94},lens:{color:'#14262b',metalness:.7},wire:{color:'#899393',metalness:.92},weight:{color:'#34393b',metalness:.5},table:{color:'#e3e4e2',metalness:.02}};
  var lightLength=math.hypot(-.55,.83,1),LIGHT=[-.55/lightLength,.83/lightLength,1/lightLength];
  var littleEndian=new Uint8Array(new Uint32Array([0x01020304]).buffer)[0]===4;
  function clamp(v,a,b){return math.max(a,math.min(b,v));}
  function pack(r,g,b,a){r=clamp(math.round(r),0,255);g=clamp(math.round(g),0,255);b=clamp(math.round(b),0,255);a=clamp(math.round(a===undefined?255:a),0,255);return littleEndian?(r|(g<<8)|(b<<16)|(a<<24)):(a|(b<<8)|(g<<16)|(r<<24));}
  function rgba(value){
    var text=String(value||''),hex=text.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if(hex){var s=hex[1];if(s.length===3)s=s.split('').map(function(c){return c+c;}).join('');return[parseInt(s.slice(0,2),16),parseInt(s.slice(2,4),16),parseInt(s.slice(4,6),16),1];}
    var m=text.match(/rgba?\(([^)]+)\)/);if(m){var v=m[1].split(',').map(Number);return[v[0],v[1],v[2],v.length>3?clamp(v[3],0,1):1];}
    return[174,186,191,1];
  }
  function triangulate(points,normal){
    var count=points.length;if(count<3)return[];if(count===3)return[[0,1,2]];
    var n=normal||[0,1,0],drop=math.abs(n[0])>math.abs(n[1])?(math.abs(n[0])>math.abs(n[2])?0:2):(math.abs(n[1])>math.abs(n[2])?1:2);
    var q=points.map(function(p){return drop===0?[p[1],p[2]]:drop===1?[p[0],p[2]]:[p[0],p[1]];}),area=0,i;
    for(i=0;i<count;i++){var j=(i+1)%count;area+=q[i][0]*q[j][1]-q[j][0]*q[i][1];}
    var sign=area<0?-1:1,eps=1e-15;
    function turn(a,b,c){return((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]))*sign;}
    var convex=true;for(i=0;i<count;i++)if(turn(q[(i+count-1)%count],q[i],q[(i+1)%count])<-eps){convex=false;break;}
    var out=[];if(convex){for(i=1;i<count-1;i++)out.push([0,i,i+1]);return out;}
    var ids=points.map(function(_,k){return k;});
    function inside(p,a,b,c){return turn(a,b,p)>=-eps&&turn(b,c,p)>=-eps&&turn(c,a,p)>=-eps;}
    while(ids.length>3){
      var found=false;
      for(i=0;i<ids.length;i++){
        var ia=ids[(i+ids.length-1)%ids.length],ib=ids[i],ic=ids[(i+1)%ids.length],bend=turn(q[ia],q[ib],q[ic]);
        if(math.abs(bend)<=eps){ids.splice(i,1);found=true;break;}
        if(bend<0)continue;var occupied=false;
        for(j=0;j<ids.length;j++){var id=ids[j];if(id!==ia&&id!==ib&&id!==ic&&inside(q[id],q[ia],q[ib],q[ic])){occupied=true;break;}}
        if(occupied)continue;out.push([ia,ib,ic]);ids.splice(i,1);found=true;break;
      }
      // Never fill a concavity with an incorrect triangle fan.
      if(!found)return out;
    }
    if(ids.length===3)out.push(ids.slice());return out;
  }
  function create(doc){
    var canvas,ctx;
    try{canvas=doc.createElement('canvas');ctx=canvas.getContext('2d',{alpha:true,willReadFrequently:true});}catch(error){}
    if(!ctx||typeof ctx.createImageData!=='function'||typeof ctx.putImageData!=='function'){global.YoungApparatusSoftwareRenderer.lastError='Canvas pixel APIs unavailable';return null;}
    var disposed=false,cacheModel=null,cacheKey='',polygons=[],lines=[],imageData=null,pixels=null,depth=null,width=0,height=0,ratio=1,view=null;
    var mirrorColors=new Uint32Array(1024),mirrorTicks=new Uint32Array(1024),mirrorReady=false;
    var halfX=0,halfY=0,halfZ=1;
    function compile(model,filter,key){
      if(model===cacheModel&&key===cacheKey)return;
      cacheModel=model;cacheKey=key;polygons=[];lines=[];
      var materials=global.YoungApparatusModel&&global.YoungApparatusModel.materials||FALLBACK;
      var mirror=model.layout&&model.layout.mirror||{center:[0,0,0],normal:[0,0,1],radius:1};
      function record(f){
        var material=materials[f.material]||materials.silver||FALLBACK.silver;
        var color=rgba(f.color||material.color),vertices=f.v;
        var uv=vertices.map(function(p){return[(p[0]-mirror.center[0])/mirror.radius,((p[1]-mirror.center[1])*mirror.normal[2]-(p[2]-mirror.center[2])*mirror.normal[1])/mirror.radius];});
        return{face:f,vertices:vertices,vertexNormals:f.vertexNormals||null,uv:uv,screen:vertices.map(function(){return{x:0,y:0,z:0,u:0,v:0,w:0,qx:0,qy:0,mu:0,mv:0,mnx:0,mny:0,mnz:0,nx:0,ny:0,nz:0};}),color:color,
          normal:f.n||[0,1,0],metal:material.metalness||0,part:PARTS[f.part]||0,glass:!!f.glass||f.material==='glass',chrome:f.material==='chrome'||f.material==='wire'};
      }
      model.faces.forEach(function(f){
        if(!filter(f)||!f.v||f.v.length<2)return;
        var item=record(f);
        if(f.line)lines.push(item);
        else{item.triangles=triangulate(f.v,f.n);polygons.push(item);}
      });
      // The real wire can be narrower than one screen pixel in the whole view.
      // This centre line uses the same depth test; it cannot pierce a mirror.
      var wire=model.layout&&model.layout.wire;
      if(wire){var f={part:'wire',subpart:'loading_wire',material:'wire',color:'#737d7f',v:[wire.top,wire.bottom],line:true,width:1};if(filter(f))lines.push(record(f));}
    }
    function projectVertex(out,p,uv,normal){
      var b=view.basis,c=view.center,x=p[0]-c[0],y=p[1]-c[1],z=p[2]-c[2],zz=b.sy*x+b.cy*z;
      out.qx=b.cy*x-b.sy*z;out.qy=b.cp*y-b.sp*zz;out.w=view.distance-(b.sp*y+b.cp*zz);out.mu=uv[0];out.mv=uv[1];
      out.mnx=normal?normal[0]:0;out.mny=normal?normal[1]:0;out.mnz=normal?normal[2]:0;
      projected(out);return out;
    }
    function projected(p){
      var inv=1/math.max(view.distance*.12,p.w),k=view.distance*view.fit*ratio*inv;
      p.x=p.qx*k+view.offsetX*ratio;p.y=-p.qy*k+view.offsetY*ratio;p.z=inv;p.u=p.mu*inv;p.v=p.mv*inv;
      p.nx=p.mnx*inv;p.ny=p.mny*inv;p.nz=p.mnz*inv;
    }
    function intersection(a,b,near){
      var t=(near-a.w)/(b.w-a.w),p={w:near,qx:a.qx+(b.qx-a.qx)*t,qy:a.qy+(b.qy-a.qy)*t,mu:a.mu+(b.mu-a.mu)*t,mv:a.mv+(b.mv-a.mv)*t,mnx:a.mnx+(b.mnx-a.mnx)*t,mny:a.mny+(b.mny-a.mny)*t,mnz:a.mnz+(b.mnz-a.mnz)*t};projected(p);return p;
    }
    function shade(item,back){
      var n=item.normal,sign=back?-1:1;return shadeNormal(item,n[0]*sign,n[1]*sign,n[2]*sign,false);
    }
    function shadeNormal(item,nx,ny,nz,normalize){
      if(normalize){var inv=1/(math.sqrt(nx*nx+ny*ny+nz*nz)||1);nx*=inv;ny*=inv;nz*=inv;}
      var e=view.basis.eye,diffuse=math.max(0,nx*LIGHT[0]+ny*LIGHT[1]+nz*LIGHT[2]);
      // The fixed integer exponents match the WebGL shader without a costly
      // general-purpose pow call for each visible curved-surface pixel.
      var h=math.max(0,nx*halfX+ny*halfY+nz*halfZ),h2=h*h,h4=h2*h2,h8=h4*h4,h16=h8*h8,h32=h16*h16;
      var spec=item.chrome?h32*h32*h16*h8*h2:h32*h2,brightness=.62+.37*diffuse;
      if(item.chrome){var ne=nx*e[0]+ny*e[1]+nz*e[2],rx=2*ne*nx-e[0],band=math.max(0,1-math.abs(rx-.34)*3.9);brightness=.35+.42*diffuse+.49*band*band*band+.30*math.max(0,ny);spec*=1.5;}
      var c=item.color,shine=(.23+.35*item.metal)*255*spec,r=c[0]*brightness+shine,g=c[1]*brightness+shine,b=c[2]*brightness+shine;
      if(item.highlight){var h=item.highlight;r=r*(1-h)+33.15*h;g=g*(1-h)+142.8*h;b=b*(1-h)+163.2*h;}
      return pack(r,g,b);
    }
    function smooth(a,b,v){var t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);}
    function prepareMirror(item){
      var shift=.08*view.basis.eye[0],highlight=item.part&&item.part===(PARTS[view.active]||0)?(view.selected?.13:.035):0;
      for(var i=0;i<1024;i++){
        var x=i/1023*2-1,broad=(.5+.5*math.sin((x+shift)*11))*.74+.16,stripe=smooth(.05,.08,x)*(1-smooth(.20,.23,x))*.66;
        var r=(.36+(.89-.36)*broad)*(1-stripe)+.94*stripe,g=(.43+(.93-.43)*broad)*(1-stripe)+.96*stripe,b=(.46+(.93-.46)*broad)*(1-stripe)+.94*stripe;
        var rt=r*.64+.44*.36,gt=g*.64+.49*.36,bt=b*.64+.48*.36;
        mirrorColors[i]=pack((r*(1-highlight)+.13*highlight)*255,(g*(1-highlight)+.56*highlight)*255,(b*(1-highlight)+.64*highlight)*255);
        mirrorTicks[i]=pack((rt*(1-highlight)+.13*highlight)*255,(gt*(1-highlight)+.56*highlight)*255,(bt*(1-highlight)+.64*highlight)*255);
      }
      mirrorReady=true;
    }
    function raster(a,b,c,item,color){
      var area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);if(!finiteNumber(area)||math.abs(area)<1e-10)return;
      if(area<0){var swap=b;b=c;c=swap;area=-area;}
      var x0=math.max(0,math.ceil(math.min(a.x,b.x,c.x)-.5)),x1=math.min(width-1,math.floor(math.max(a.x,b.x,c.x)-.5));
      var y0=math.max(0,math.ceil(math.min(a.y,b.y,c.y)-.5)),y1=math.min(height-1,math.floor(math.max(a.y,b.y,c.y)-.5));
      if(x0>x1||y0>y1)return;
      var e0x=b.y-c.y,e0y=c.x-b.x,e1x=c.y-a.y,e1y=a.x-c.x,e2x=a.y-b.y,e2y=b.x-a.x;
      var px=x0+.5,py=y0+.5,E0=(c.x-b.x)*(py-b.y)-(c.y-b.y)*(px-b.x),E1=(a.x-c.x)*(py-c.y)-(a.y-c.y)*(px-c.x),E2=(b.x-a.x)*(py-a.y)-(b.y-a.y)*(px-a.x);
      var inverse=1/area,dX=(e0x*a.z+e1x*b.z+e2x*c.z)*inverse,dY=(e0y*a.z+e1y*b.z+e2y*c.z)*inverse,rowDepth=(E0*a.z+E1*b.z+E2*c.z)*inverse;
      var glass=item.glass,smoothNormals=!!item.vertexNormals&&!glass,uX=0,uY=0,vX=0,vY=0,rowU=0,rowV=0;
      if(glass){uX=(e0x*a.u+e1x*b.u+e2x*c.u)*inverse;uY=(e0y*a.u+e1y*b.u+e2y*c.u)*inverse;vX=(e0x*a.v+e1x*b.v+e2x*c.v)*inverse;vY=(e0y*a.v+e1y*b.v+e2y*c.v)*inverse;rowU=(E0*a.u+E1*b.u+E2*c.u)*inverse;rowV=(E0*a.v+E1*b.v+E2*c.v)*inverse;}
      var nxX=0,nxY=0,nyX=0,nyY=0,nzX=0,nzY=0,rowNX=0,rowNY=0,rowNZ=0;
      if(smoothNormals){
        nxX=(e0x*a.nx+e1x*b.nx+e2x*c.nx)*inverse;nxY=(e0y*a.nx+e1y*b.nx+e2y*c.nx)*inverse;rowNX=(E0*a.nx+E1*b.nx+E2*c.nx)*inverse;
        nyX=(e0x*a.ny+e1x*b.ny+e2x*c.ny)*inverse;nyY=(e0y*a.ny+e1y*b.ny+e2y*c.ny)*inverse;rowNY=(E0*a.ny+E1*b.ny+E2*c.ny)*inverse;
        nzX=(e0x*a.nz+e1x*b.nz+e2x*c.nz)*inverse;nzY=(e0y*a.nz+e1y*b.nz+e2y*c.nz)*inverse;rowNZ=(E0*a.nz+E1*b.nz+E2*c.nz)*inverse;
      }
      for(var y=y0;y<=y1;y++){
        // Solve the three edge inequalities once per scanline. Long, narrow
        // rods then visit only their covered pixels, not their large rectangles.
        var start=0,end=x1-x0;
        if(e0x>0)start=math.max(start,math.ceil((-1e-7-E0)/e0x));else if(e0x<0)end=math.min(end,math.floor((-1e-7-E0)/e0x));else if(E0< -1e-7)end=-1;
        if(e1x>0)start=math.max(start,math.ceil((-1e-7-E1)/e1x));else if(e1x<0)end=math.min(end,math.floor((-1e-7-E1)/e1x));else if(E1< -1e-7)end=-1;
        if(e2x>0)start=math.max(start,math.ceil((-1e-7-E2)/e2x));else if(e2x<0)end=math.min(end,math.floor((-1e-7-E2)/e2x));else if(E2< -1e-7)end=-1;
        var d=rowDepth+dX*start,index=y*width+x0+start;
        if(glass){
          var u=rowU+uX*start,v=rowV+vX*start;
          for(var x=start;x<=end;x++,index++,d+=dX,u+=uX,v+=vX){
            if(d<depth[index])continue;depth[index]=d;
            var mu=u/d,mv=v/d,lut=clamp(math.round((mu+1)*511.5),0,1023),tick=mv*17;
            pixels[index]=(mu>=.05&&mu<=.23&&tick-math.floor(tick)>=.92)?mirrorTicks[lut]:mirrorColors[lut];
          }
        }else if(smoothNormals){
          var nx=rowNX+nxX*start,ny=rowNY+nyX*start,nz=rowNZ+nzX*start,sign=item.normalSign;
          // Normals/w interpolate with the same perspective correction as the
          // depth and mirror coordinates. Normalization cancels the common /w.
          for(x=start;x<=end;x++,index++,d+=dX,nx+=nxX,ny+=nyX,nz+=nzX)if(d>=depth[index]){depth[index]=d;pixels[index]=shadeNormal(item,nx*sign,ny*sign,nz*sign,true);}
        }else{
          for(x=start;x<=end;x++,index++,d+=dX)if(d>=depth[index]){depth[index]=d;pixels[index]=color;}
        }
        E0+=e0y;E1+=e1y;E2+=e2y;rowDepth+=dY;rowU+=uY;rowV+=vY;rowNX+=nxY;rowNY+=nyY;rowNZ+=nzY;
      }
    }
    function triangle(a,b,c,item,color){
      var near=view.distance*.12;if(a.w>=near&&b.w>=near&&c.w>=near){raster(a,b,c,item,color);return;}
      var input=[a,b,c],output=[],previous=c,inside=previous.w>=near;
      for(var i=0;i<3;i++){var current=input[i],next=current.w>=near;if(next!==inside)output.push(intersection(previous,current,near));if(next)output.push(current);previous=current;inside=next;}
      for(i=1;i<output.length-1;i++)raster(output[0],output[i],output[i+1],item,color);
    }
    function blend(index,color,coverage){
      var alpha=clamp(color[3]*coverage,0,1);if(alpha>=.999){pixels[index]=pack(color[0],color[1],color[2]);return;}
      var offset=index*4,data=imageData.data,old=data[offset+3]/255,out=alpha+old*(1-alpha);
      if(out<=0)return;var retained=old*(1-alpha);
      pixels[index]=pack((color[0]*alpha+data[offset]*retained)/out,(color[1]*alpha+data[offset+1]*retained)/out,(color[2]*alpha+data[offset+2]*retained)/out,out*255);
    }
    function line(a,b,item){
      var near=view.distance*.12;if(a.w<near&&b.w<near)return;if(a.w<near)a=intersection(a,b,near);else if(b.w<near)b=intersection(b,a,near);
      var dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;if(!finiteNumber(len2)||len2<1e-12)return;
      var radius=math.max(.75,item.face.width||1)*ratio/2,majorX=math.abs(dx)>=math.abs(dy),length=math.sqrt(len2);
      var first=majorX?a.x:a.y,last=majorX?b.x:b.y,limit=majorX?width:height;
      var from=math.max(0,math.floor(math.min(first,last)-radius-.5)),to=math.min(limit-1,math.ceil(math.max(first,last)+radius-.5));
      var dash=item.face.dash&&item.face.dash.length?math.max(3,5*ratio):0;
      for(var major=from;major<=to;major++){
        var mt=clamp((major+.5-first)/(last-first),0,1),minor=majorX?a.y+dy*mt:a.x+dx*mt;
        var lower=math.max(0,math.floor(minor-radius-1)),upper=math.min((majorX?height:width)-1,math.ceil(minor+radius));
        for(var j=lower;j<=upper;j++){
          var x=majorX?major:j,y=majorX?j:major,px=x+.5,py=y+.5,t=clamp(((px-a.x)*dx+(py-a.y)*dy)/len2,0,1);
          if(dash&&math.floor(t*length/dash)%2)continue;
          var distance=math.hypot(px-a.x-dx*t,py-a.y-dy*t),coverage=clamp(radius+.5-distance,0,1);if(coverage<=0)continue;
          var z=a.z+(b.z-a.z)*t,index=y*width+x;
          // 0.1 micrometre of world-space bias only prevents a mark fighting its
          // own face; it cannot bring the rear wire through a solid front part.
          var biased=z+z*z*1e-7;if(biased<depth[index])continue;depth[index]=biased;blend(index,item.color,coverage);
        }
      }
    }
    function render(model,nextView,filter,key){
      if(disposed||!model||!model.faces||!nextView)return null;
      var cssWidth=Number(nextView.width),cssHeight=Number(nextView.height);
      if(!finiteNumber(cssWidth)||!finiteNumber(cssHeight)||cssWidth<=0||cssHeight<=0||!finiteNumber(nextView.distance)||nextView.distance<=0)return null;
      view=nextView;ratio=math.min(1.25,math.max(.25,math.sqrt(650000/(cssWidth*cssHeight))));
      var w=math.max(1,math.round(cssWidth*ratio)),h=math.max(1,math.round(cssHeight*ratio));
      if(w!==width||h!==height){width=w;height=h;canvas.width=w;canvas.height=h;try{imageData=ctx.createImageData(w,h);}catch(error){global.YoungApparatusSoftwareRenderer.lastError=String(error);return null;}pixels=new Uint32Array(imageData.data.buffer,imageData.data.byteOffset,w*h);depth=new Float64Array(w*h);}
      pixels.fill(0);depth.fill(0);compile(model,filter||function(){return true;},key||'');mirrorReady=false;
      var eye=view.basis.eye,hx=LIGHT[0]+eye[0],hy=LIGHT[1]+eye[1],hz=LIGHT[2]+eye[2],hn=math.hypot(hx,hy,hz)||1;halfX=hx/hn;halfY=hy/hn;halfZ=hz/hn;
      for(var i=0;i<polygons.length;i++){
        var item=polygons[i],screen=item.screen;
        for(var j=0;j<screen.length;j++)projectVertex(screen[j],item.vertices[j],item.uv[j],item.vertexNormals&&item.vertexNormals[j]);
        if(item.glass&&!mirrorReady)prepareMirror(item);
        var n=item.normal,back=n[0]*eye[0]+n[1]*eye[1]+n[2]*eye[2]<0;item.normalSign=back?-1:1;item.highlight=item.part&&item.part===(PARTS[view.active]||0)?(view.selected?.13:.035):0;
        var color=shade(item,back);
        for(j=0;j<item.triangles.length;j++){var t=item.triangles[j];triangle(screen[t[0]],screen[t[1]],screen[t[2]],item,color);}
      }
      for(i=0;i<lines.length;i++){
        item=lines[i];for(j=0;j<item.screen.length;j++)projectVertex(item.screen[j],item.vertices[j],item.uv[j]);
        for(j=1;j<item.screen.length;j++)line(item.screen[j-1],item.screen[j],item);
      }
      ctx.putImageData(imageData,0,0);return canvas;
    }
    return{kind:'software-depth',render:render,destroy:function(){if(disposed)return;disposed=true;cacheModel=null;polygons=[];lines=[];imageData=null;pixels=null;depth=null;canvas.width=1;canvas.height=1;}};
  }
  global.YoungApparatusSoftwareRenderer={create:create};
})(typeof window!=='undefined'?window:globalThis);
