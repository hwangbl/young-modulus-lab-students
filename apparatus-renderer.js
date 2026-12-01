/* Depth-tested rendering for the photo-based apparatus. No external dependency. */
(function(global){
  'use strict';
  var PARTS={frame:1,lever:2,telescope:3,ruler:3,wire:4,mass:5,table:6,ray:7};
  var VERTEX='attribute vec3 aPosition;attribute vec3 aNormal;attribute vec4 aColor;attribute vec3 aSurface;attribute vec2 aMirror;uniform mat3 uBasis;uniform vec3 uCenter;uniform vec2 uSize;uniform vec2 uOffset;uniform float uFit;uniform float uDistance;uniform float uBias;varying vec3 vNormal;varying vec4 vColor;varying vec3 vSurface;varying vec2 vMirror;void main(){vec3 q=uBasis*(aPosition-uCenter);float d=uDistance;float w=max(d*.12,d-q.z);float n=d*.08;float f=d*12.;vec2 xy=vec2(q.x,q.y)*d*uFit*2./uSize+uOffset*w;float z=(f+n)/(f-n)*w-2.*f*n/(f-n);gl_Position=vec4(xy,z-uBias*w,w);vNormal=aNormal;vColor=aColor;vSurface=aSurface;vMirror=aMirror;}';
  var FRAGMENT='precision mediump float;uniform vec3 uEye;uniform float uActive;uniform float uHighlight;varying vec3 vNormal;varying vec4 vColor;varying vec3 vSurface;varying vec2 vMirror;void main(){vec3 base=vColor.rgb;float kind=vSurface.x;vec3 color;if(kind>3.5){color=base;}else{vec3 n=normalize(vNormal);if(!gl_FrontFacing)n=-n;vec3 light=normalize(vec3(-.55,.83,1.));float diffuse=max(0.,dot(n,light));vec3 halfV=normalize(light+uEye);float spec=pow(max(0.,dot(n,halfV)),kind<.5?90.:34.);float brightness=.62+.37*diffuse;if(kind<.5){vec3 r=reflect(-uEye,n);float band=pow(max(0.,1.-abs(r.x-.34)*3.9),3.);brightness=.35+.42*diffuse+.49*band+.30*max(0.,n.y);spec*=1.5;}color=base*brightness+vec3((.23+.35*vSurface.y)*spec);if(kind>1.5&&kind<2.5){float x=vMirror.x;float shift=.08*uEye.x;float broad=.5+.5*sin((x+shift)*11.);float stripe=smoothstep(.05,.08,x)* (1.-smoothstep(.20,.23,x));color=mix(vec3(.36,.43,.46),vec3(.89,.93,.93),broad*.74+.16);color=mix(color,vec3(.94,.96,.94),stripe*.66);float ticks=step(.92,fract(vMirror.y*17.))*step(.05,x)*step(x,.23);color=mix(color,vec3(.44,.49,.48),ticks*.36);}if(abs(vSurface.z-uActive)<.1&&uActive>.5)color=mix(color,vec3(.13,.56,.64),uHighlight);}gl_FragColor=vec4(clamp(color,0.,1.),vColor.a);}';
  function rgb(text){
    if(/^#[0-9a-f]{6}$/i.test(text||''))return[parseInt(text.slice(1,3),16)/255,parseInt(text.slice(3,5),16)/255,parseInt(text.slice(5,7),16)/255,1];
    var m=String(text||'').match(/rgba?\(([^)]+)\)/);if(m){var v=m[1].split(',').map(Number);return[v[0]/255,v[1]/255,v[2]/255,v.length>3?v[3]:1];}return[.68,.73,.75,1];
  }
  function create(doc){
    var canvas=doc.createElement('canvas'),gl;
    try{gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:true,depth:true,stencil:false});}catch(error){}
    if(!gl||typeof gl.createShader!=='function'){global.YoungApparatusRenderer.lastError='WebGL context unavailable';return global.YoungApparatusSoftwareRenderer?global.YoungApparatusSoftwareRenderer.create(doc):null;}
    var shaders=[];
    function compile(type,source){var s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){var message=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error(message);}shaders.push(s);return s;}
    var program=gl.createProgram();
    try{gl.attachShader(program,compile(gl.VERTEX_SHADER,VERTEX));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,FRAGMENT));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));}catch(error){global.YoungApparatusRenderer.lastError=String(error);shaders.forEach(function(s){gl.deleteShader(s);});gl.deleteProgram(program);return global.YoungApparatusSoftwareRenderer?global.YoungApparatusSoftwareRenderer.create(doc):null;}
    var u={},a={};['Basis','Center','Size','Offset','Fit','Distance','Bias','Eye','Active','Highlight'].forEach(function(k){u[k]=gl.getUniformLocation(program,'u'+k);});['Position','Normal','Color','Surface','Mirror'].forEach(function(k){a[k]=gl.getAttribLocation(program,'a'+k);});
    var buffer=gl.createBuffer(),lineBuffer=gl.createBuffer(),cacheModel=null,cacheKey='',triCount=0,lineCount=0,disposed=false,software=null;
    function bind(b){gl.bindBuffer(gl.ARRAY_BUFFER,b);var stride=15*4;[[a.Position,3,0],[a.Normal,3,3],[a.Color,4,6],[a.Surface,3,10],[a.Mirror,2,13]].forEach(function(item){gl.enableVertexAttribArray(item[0]);gl.vertexAttribPointer(item[0],item[1],gl.FLOAT,false,stride,item[2]*4);});}
    function upload(model,filter,key){
      if(model===cacheModel&&key===cacheKey)return;cacheModel=model;cacheKey=key;
      var tris=[],lines=[],materials=global.YoungApparatusModel.materials,mirror=model.layout.mirror,normal=mirror.normal,up=[0,normal[2],-normal[1]];
      function push(list,p,f,plain,vertexNormal){var m=materials[f.material]||materials.silver,c=rgb(f.color||m.color),n=vertexNormal||f.n||[0,1,0],kind=plain?4:f.material==='glass'?2:(f.material==='chrome'||f.material==='wire')?0:1;
        var x=(p[0]-mirror.center[0])/mirror.radius,y=((p[1]-mirror.center[1])*up[1]+(p[2]-mirror.center[2])*up[2])/mirror.radius;
        list.push(p[0],p[1],p[2],n[0],n[1],n[2],c[0],c[1],c[2],c[3],kind,m.metalness||0,PARTS[f.part]||0,x,y);
      }
      model.faces.forEach(function(f){if(!filter(f))return;if(f.line){
        if(f.dash&&f.dash.length){var a=f.v[0],b=f.v[1],pieces=40;for(var k=0;k<pieces;k+=2){var p=a.map(function(v,i){return v+(b[i]-v)*k/pieces;}),q=a.map(function(v,i){return v+(b[i]-v)*(k+1)/pieces;});push(lines,p,f,true);push(lines,q,f,true);}}
        else for(var j=1;j<f.v.length;j++){push(lines,f.v[j-1],f,true);push(lines,f.v[j],f,true);}return;
      }for(var i=1;i<f.v.length-1;i++){var vn=f.vertexNormals;push(tris,f.v[0],f,false,vn&&vn[0]);push(tris,f.v[i],f,false,vn&&vn[i]);push(tris,f.v[i+1],f,false,vn&&vn[i+1]);}});
      // At full-apparatus scale the real wire is subpixel thin. Its central
      // segment is still depth-tested, so it never shows through the mirror.
      var wire={part:'wire',subpart:'loading_wire',material:'wire',color:'#737d7f',v:[model.layout.wire.top,model.layout.wire.bottom],line:true};
      if(filter(wire)){push(lines,wire.v[0],wire,true);push(lines,wire.v[1],wire,true);}
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(tris),gl.STATIC_DRAW);triCount=tris.length/15;
      gl.bindBuffer(gl.ARRAY_BUFFER,lineBuffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(lines),gl.STATIC_DRAW);lineCount=lines.length/15;
    }
    function render(model,view,filter,key){
      if(disposed)return null;
      if(gl.isContextLost()){if(!software&&global.YoungApparatusSoftwareRenderer)software=global.YoungApparatusSoftwareRenderer.create(doc);return software?software.render(model,view,filter,key):null;}
      var width=Math.max(1,Math.round(view.width*view.dpr)),height=Math.max(1,Math.round(view.height*view.dpr));if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
      gl.viewport(0,0,width,height);gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(program);
      upload(model,filter,key);
      var b=view.basis;gl.uniformMatrix3fv(u.Basis,false,new Float32Array([b.cy,-b.sp*b.sy,b.cp*b.sy,0,b.cp,b.sp,-b.sy,-b.sp*b.cy,b.cp*b.cy]));gl.uniform3fv(u.Center,view.center);gl.uniform2f(u.Size,view.width,view.height);gl.uniform2f(u.Offset,view.offsetX*2/view.width-1,1-view.offsetY*2/view.height);gl.uniform1f(u.Fit,view.fit);gl.uniform1f(u.Distance,view.distance);gl.uniform3fv(u.Eye,b.eye);gl.uniform1f(u.Active,PARTS[view.active]||0);gl.uniform1f(u.Highlight,view.selected?.13:.035);
      gl.uniform1f(u.Bias,0);bind(buffer);gl.drawArrays(gl.TRIANGLES,0,triCount);
      // A minute bias prevents engraved lines from z-fighting with their own
      // face. It is far smaller than any gap between separate apparatus parts.
      gl.uniform1f(u.Bias,.000008);bind(lineBuffer);gl.lineWidth(Math.max(1,view.dpr));gl.drawArrays(gl.LINES,0,lineCount);gl.flush();return canvas;
    }
    return{get kind(){return software?'software-depth':'webgl-depth';},render:render,destroy:function(){if(disposed)return;disposed=true;if(software)software.destroy();cacheModel=null;gl.deleteBuffer(buffer);gl.deleteBuffer(lineBuffer);gl.deleteProgram(program);shaders.forEach(function(s){gl.deleteShader(s);});var ext=gl.getExtension('WEBGL_lose_context');if(ext)ext.loseContext();}};
  }
  global.YoungApparatusRenderer={create:create};
})(typeof window!=='undefined'?window:globalThis);
