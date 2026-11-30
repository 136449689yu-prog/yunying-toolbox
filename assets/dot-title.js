/* 点阵标题：鼠标靠近推开、离开归位；无 JS / 无 canvas 时原文字照常显示 */
(function(){
  'use strict';
  if(!document.createElement('canvas').getContext) return;
  var reduce=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var titles=[].slice.call(document.querySelectorAll('h1, h2'));
  if(!titles.length) return;
  document.documentElement.classList.add('dt-ok');

  var insts=[];

  function rgb(str){
    var m=String(str).match(/rgba?\(([^)]+)\)/);
    if(!m) return [29,29,31];
    var p=m[1].split(',').map(function(s){return parseFloat(s);});
    return [p[0],p[1],p[2]];
  }
  function bright(c){ return (c[0]*299+c[1]*587+c[2]*114)/1000>140; }

  function create(title){
    if(title.querySelector('.dt-text')) return;
    var origColor=getComputedStyle(title).color;
    var raw=title.innerHTML;
    var text=raw.replace(/<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&');
    var lines=text.split('\n').map(function(s){return s.replace(/\s+/g,' ').trim();}).filter(Boolean);
    if(!lines.length||lines.join('').length<2) return;

    var span=document.createElement('span');
    span.className='dt-text';
    span.innerHTML=raw;
    title.textContent='';
    title.appendChild(span);
    var cv=document.createElement('canvas');
    cv.className='dt-canvas';
    cv.setAttribute('aria-hidden','true');
    title.appendChild(cv);
    title.classList.add('dt-title');

    var ctx=cv.getContext('2d');
    if(!ctx) return;
    var c=rgb(origColor);
    var inst={
      title:title,span:span,cv:cv,ctx:ctx,lines:lines,
      dots:[],w:0,h:0,gap:3,mx:-9999,my:-9999,raf:0,visible:false,ready:false,
      base:'rgba('+c[0]+','+c[1]+','+c[2]+',.92)',
      accent:bright(c)?'#2997ff':'#0071e3'
    };
    insts.push(inst);
    size(inst);
    bind(inst);
  }

  function size(inst){
    var r=inst.span.getBoundingClientRect();
    var w=Math.round(r.width),h=Math.round(r.height);
    if(!w||!h) return;
    inst.w=w;inst.h=h;
    var dpr=Math.min(window.devicePixelRatio||1,2);
    inst.dpr=dpr;
    inst.cv.width=Math.round(w*dpr);inst.cv.height=Math.round(h*dpr);
    inst.ctx.setTransform(dpr,0,0,dpr,0,0);

    var off=document.createElement('canvas');off.width=w;off.height=h;
    var o=off.getContext('2d');
    var cs=getComputedStyle(inst.span);
    var fs=parseFloat(cs.fontSize)||32;
    var lh=parseFloat(cs.lineHeight);
    if(!lh||cs.lineHeight==='normal') lh=fs*1.2;
    var ls=parseFloat(cs.letterSpacing);
    if(isNaN(ls)) ls=0;
    o.font=cs.fontWeight+' '+fs+'px '+cs.fontFamily;
    if('letterSpacing' in o) o.letterSpacing=ls+'px';
    o.fillStyle='#fff';
    o.textAlign=cs.textAlign==='start'?'center':cs.textAlign;
    o.textBaseline='middle';
    var total=lh*inst.lines.length;
    var y0=(h-total)/2+lh/2;
    var x=o.textAlign==='left'?0:(o.textAlign==='right'?w:w/2);
    for(var i=0;i<inst.lines.length;i++) o.fillText(inst.lines[i],x,y0+i*lh);

    var px=o.getImageData(0,0,w,h).data;
    var gap=fs>=40?3:2;
    var dots=[];
    for(var y=0;y<h;y+=gap)for(var x2=0;x2<w;x2+=gap){
      if(px[(y*w+x2)*4+3]>110){
        var n=Math.sin(x2*12.9898+y*78.233)*43758.5453;n-=Math.floor(n);
        dots.push({ox:x2,oy:y,x:x2,y:y,blue:n<.045});
      }
    }
    inst.dots=dots;inst.gap=gap;inst.ready=true;
    inst.title.classList.add('dt-ready');
    paint(inst);
  }

  function paint(inst){
    var ctx=inst.ctx;
    ctx.clearRect(0,0,inst.w,inst.h);
    var ps=inst.gap===3?2:1.5;
    ctx.fillStyle=inst.base;
    for(var i=0;i<inst.dots.length;i++){
      var d=inst.dots[i];
      if(!d.blue) ctx.fillRect(d.x,d.y,ps,ps);
    }
    ctx.fillStyle=inst.accent;
    for(var j=0;j<inst.dots.length;j++){
      var b=inst.dots[j];
      if(b.blue){ctx.beginPath();ctx.arc(b.x+ps/2,b.y+ps/2,ps*.9,0,6.283);ctx.fill();}
    }
  }

  function step(inst){
    var moving=false,R=64;
    for(var i=0;i<inst.dots.length;i++){
      var d=inst.dots[i],tx=d.ox,ty=d.oy;
      var dx=d.ox-inst.mx,dy=d.oy-inst.my,dist=Math.sqrt(dx*dx+dy*dy);
      if(dist<R&&dist>.01){
        var push=(R-dist)/R*R*.8;
        tx=d.ox+dx/dist*push;ty=d.oy+dy/dist*push;
      }
      var k=(tx===d.ox&&ty===d.oy)?.08:.18;
      d.x+=(tx-d.x)*k;d.y+=(ty-d.y)*k;
      if(Math.abs(d.x-tx)>.1||Math.abs(d.y-ty)>.1) moving=true;
    }
    paint(inst);
    return moving;
  }

  function loop(inst){
    if(!inst.visible){inst.raf=0;return;}
    if(reduce){paint(inst);inst.raf=0;return;}
    var moving=step(inst);
    if(!moving&&inst.mx<-1000){inst.raf=0;return;}
    inst.raf=requestAnimationFrame(function(){loop(inst);});
  }
  function wake(inst){
    if(!inst.ready||!inst.visible) return;
    if(!inst.raf) inst.raf=requestAnimationFrame(function(){loop(inst);});
  }

  function bind(inst){
    inst.title.addEventListener('mousemove',function(e){
      var r=inst.title.getBoundingClientRect();
      inst.mx=e.clientX-r.left;inst.my=e.clientY-r.top;wake(inst);
    },{passive:true});
    inst.title.addEventListener('mouseleave',function(){
      inst.mx=-9999;inst.my=-9999;wake(inst);
    },{passive:true});
    inst.title.addEventListener('pointermove',function(e){
      if(e.pointerType==='touch')return;
      var r=inst.title.getBoundingClientRect();
      inst.mx=e.clientX-r.left;inst.my=e.clientY-r.top;wake(inst);
    },{passive:true});
    var tsx=0,tsy=0;
    inst.title.addEventListener('touchstart',function(e){
      var t=e.touches[0];if(!t)return;tsx=t.clientX;tsy=t.clientY;
    },{passive:true});
    inst.title.addEventListener('touchmove',function(e){
      var t=e.touches[0];if(!t)return;
      if(Math.abs(t.clientX-tsx)>Math.abs(t.clientY-tsy)&&e.cancelable)e.preventDefault();
      var r=inst.title.getBoundingClientRect();
      inst.mx=t.clientX-r.left;inst.my=t.clientY-r.top;wake(inst);
    },{passive:false});
    inst.title.addEventListener('touchend',function(){
      inst.mx=-9999;inst.my=-9999;wake(inst);
    },{passive:true});
  }

  titles.forEach(create);

  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){
      es.forEach(function(e){
        var inst=null;
        for(var i=0;i<insts.length;i++) if(insts[i].title===e.target){inst=insts[i];break;}
        if(!inst) return;
        inst.visible=e.isIntersecting;
        if(inst.visible){if(!inst.ready) size(inst);wake(inst);}
        else if(inst.raf){cancelAnimationFrame(inst.raf);inst.raf=0;}
      });
    },{rootMargin:'120px 0px',threshold:0});
    insts.forEach(function(x){io.observe(x.title);});
  } else {
    insts.forEach(function(x){x.visible=true;wake(x);});
  }

  var rt;
  window.addEventListener('resize',function(){
    clearTimeout(rt);
    rt=setTimeout(function(){insts.forEach(function(x){if(x.visible) size(x);});},160);
  },{passive:true});
})();
