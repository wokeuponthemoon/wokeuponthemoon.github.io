(() => {
  const root = document.documentElement, intro = document.querySelector('#studio-intro');
  if (!intro || !root.classList.contains('intro-active')) return;
  window.clearTimeout(window.studioIntroGuard);
  const button = intro.querySelector('.intro-continue');
  const content = [...document.body.children].filter(e => e !== intro && !['SCRIPT','STYLE'].includes(e.tagName));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = intro.querySelector('canvas'), ctx = canvas.getContext('2d', {alpha:true});
  let done = false, started = 0, raf = 0, timeout = 0, width = 0, height = 0, ratio = 1, stamp = null, dots = [], splashes = [], texture = null, lastDraw = 0, timeOrigin = performance.now(), box = null;
  let motionAllowed = !reduced.matches;
  const rand = (a,b) => a+Math.random()*(b-a);
  const clamp = (x,a,b) => Math.max(a,Math.min(b,x));
  const ease = x => { x=clamp(x,0,1); return x*x*(3-2*x) };
  content.forEach(e=>e.inert=true);
  window.studioIntroReady=true;
  const finish = () => {
    if(done) return;
    done=true;
    cancelAnimationFrame(raf); clearTimeout(timeout);
    window.removeEventListener('resize',resize);
    window.removeEventListener('keydown',key);
    document.removeEventListener('visibilitychange',visibility);
    reduced.removeEventListener?.('change',motionChange);
    intro.remove(); root.classList.remove('intro-active');
    content.forEach(e=>e.inert=false);
    window.scrollTo({top:0,left:0,behavior:'instant'});
    document.querySelector('header .brand')?.focus({preventScroll:true});
  };
  function reveal() {
    if(done || intro.classList.contains('reveal'))return;
    if(!motionAllowed){finish();return}
    intro.classList.add('reveal');
    timeout=setTimeout(finish,670);
  }
  function key(e) { if(e.key==='Escape'){e.preventDefault();finish()} }
  function motionChange(e){motionAllowed=!e.matches;if(started&&!motionAllowed)finish();else if(!motionAllowed){cancelAnimationFrame(raf);raf=0;draw(performance.now())}else schedule()}
  function visibility(){if(document.hidden){cancelAnimationFrame(raf);raf=0}else if(!done){if(started && performance.now()-started>2800)finish();else schedule()}}
  button.addEventListener('click',()=>{
    if(done||started)return;
    if(!ctx||!motionAllowed){finish();return}
    started=performance.now(); intro.classList.add('is-entering');
    button.disabled=true; createSplash();
    schedule();
  });
  window.addEventListener('keydown',key);
  window.addEventListener('resize',resize,{passive:true});
  document.addEventListener('visibilitychange',visibility);
  reduced.addEventListener?.('change',motionChange);
  if(!ctx){intro.focus({preventScroll:true});return}
  // The text is painted into a transparent bitmap, sliced, and sampled.
  // Every disintegration particle starts in a real, visible part of a letter.
  const source = document.createElement('canvas'), glyph = source.getContext('2d',{willReadFrequently:true});
  function logo() {
    const mobile=width<=600 && height>width;
    const rows=mobile?['EleForss','Studio.']:['EleForss Studio.'];
    const target=Math.min(width*(mobile?.86:.82),1100);
    const base=100;
    const font = n => '700 '+n+'px StudioDisplay, Arial, Helvetica, sans-serif';
    const spacing=-.055;
    function lineWidth(c,s,n){c.font=font(n);return [...s].reduce((a,ch,i)=>a+c.measureText(ch).width+(i?s.length&&n*spacing:0),0)}
    let n=base*target/Math.max(...rows.map(s=>lineWidth(glyph,s,base)));
    n=Math.min(n,mobile?98:150,height*(mobile?.145:.23));
    const gap=n*.13, lineHeight=n*.81, bw=Math.ceil(target+n*.18), bh=Math.ceil(rows.length*lineHeight+(rows.length-1)*gap+n*.25);
    const res=2;
    source.width=bw*res;source.height=bh*res;glyph.setTransform(res,0,0,res,0,0);glyph.font=font(n);glyph.textBaseline='alphabetic';glyph.fillStyle='#080808';glyph.strokeStyle='#080808';glyph.lineJoin='round';glyph.lineWidth=n*.024;
    const metrics=glyph.measureText('EleForss Studio.');
    const asc=metrics.actualBoundingBoxAscent||n*.77,desc=metrics.actualBoundingBoxDescent||n*.012;
    const textHeight=asc+desc+glyph.lineWidth;
    const total=rows.length*lineHeight+(rows.length-1)*gap;
    const start=(bh-total)/2;
    let slices=[];
    rows.forEach((s,i)=>{
      const baseline=start+i*(lineHeight+gap)+(lineHeight-textHeight)/2+asc+glyph.lineWidth/2;
      let x=(bw-lineWidth(glyph,s,n))/2;
      [...s].forEach(ch=>{glyph.strokeText(ch,x,baseline);glyph.fillText(ch,x,baseline);x+=glyph.measureText(ch).width+n*spacing});
      const top=baseline-asc-glyph.lineWidth,bottom=baseline+desc+glyph.lineWidth;
      const h=bottom-top;
      const cuts=[0,.47,.59,.72,1],shift=[0,.072,-.054,.015];
      for(let j=0;j<4;j++)slices.push({top:top+cuts[j]*h+(j?1.1:0),bottom:top+cuts[j+1]*h-(j<3?1.1:0),dx:n*shift[j]});
    });
    stamp=document.createElement('canvas');stamp.width=source.width;stamp.height=source.height;
    const sctx=stamp.getContext('2d',{willReadFrequently:true});
    slices.forEach(s=>{const sy=Math.max(0,Math.floor(s.top*res)),sh=Math.max(1,Math.floor((s.bottom-s.top)*res));sctx.drawImage(source,0,sy,source.width,sh,s.dx*res,sy,source.width,sh)});
    const renderedW=bw,renderedH=bh;
    box={x:(width-renderedW)/2,y:height*(mobile?.405:.42)-renderedH/2,w:renderedW,h:renderedH};
    const pixels=sctx.getImageData(0,0,stamp.width,stamp.height).data;
    const step=width>900?3:2.4,step2=Math.round(step*res);
    dots=[];
    for(let y=1;y<stamp.height;y+=step2)for(let x=1;x<stamp.width;x+=step2){
      const alpha=pixels[(y*stamp.width+x)*4+3]/255;
      if(alpha<.30)continue;
      const px=box.x+x/res,py=box.y+y/res;
      const side=(px-width/2)/(width/2);
      dots.push({x:px,y:py,alpha,size:rand(step*.65,step*1.14),
        delay:.025+(.20*(1-y/stamp.height))+.10*(1-Math.cos(side*3)) +rand(0,.15),
        vx:side*rand(70,230)+rand(-145,145),vy:-rand(45,235),
        drift:rand(-38,38),life:rand(.8,1.35),spin:rand(-3,3)});
    }
    intro.classList.add('canvas-ready');
  }
  function resize(){
    if(done)return;
    width=intro.clientWidth;height=intro.clientHeight;
    if(!width||!height)return;
    ratio=Math.min(devicePixelRatio||1,1.5,1920/width,1400/height);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    logo(); if(started)createSplash();
    draw(performance.now());schedule();
  }
  // The original photograph is remapped so the actual ocean foam forms the
  // leading edge of the wave, not a featureless animated shape.
  const photo=new Image();
  photo.onload=()=>{
    try{
      const tex=document.createElement('canvas');tex.width=1152;tex.height=440;
      const tctx=tex.getContext('2d');
      const coast=[.388,.425,.485,.53,.585,.635,.675,.68,.68];
      tctx.translate(0,tex.height);tctx.scale(1,-1);
      const n=tex.width/4;
      for(let i=0;i<n;i++){
        const f=(i+.5)/n,u=f*(coast.length-1),k=Math.min(coast.length-2,Math.floor(u));
        const edge=coast[k]+(coast[k+1]-coast[k])*(u-k);
        tctx.drawImage(photo,i*photo.width/n,0,photo.width/n+1,photo.height*edge,i*4,0,5,tex.height);
      }
      tctx.setTransform(1,0,0,1,0,0);tctx.globalCompositeOperation='destination-in';
      const mask=tctx.createLinearGradient(0,0,0,tex.height);
      mask.addColorStop(0,'rgba(255,255,255,0)');mask.addColorStop(.035,'rgba(255,255,255,.19)');mask.addColorStop(.12,'#fff');mask.addColorStop(1,'#fff');
      tctx.fillStyle=mask;tctx.fillRect(0,0,tex.width,tex.height);
      texture=tex;if(!motionAllowed)draw(performance.now());
    }catch{}
  };
  photo.src='black-sand.webp';
  function waveY(x,t,progress){
    const u=x/width;
    const amp=Math.min(36,height*.035);
    const rise=progress<.95?ease(progress/.95):1-.16*ease((progress-.95)/.85);
    const idle=height*.835+amp*(.58*Math.sin(u*6+t*.9)+.25*Math.sin(u*15-t*1.24)+.12*Math.sin(u*29+t*1.7));
    const crest=(height*.428+height*.065*Math.cos(u*5.2+t*.9)+amp*.55*Math.sin(u*15-t*1.55));
    const base=idle+(crest-idle)*(started?rise:0);
    return base+Math.sin(u*48-t*2.7)*amp*.10;
  }
  function wave(t,p){
    const strip=width>900?5:4;
    if(texture){
      const tx=texture.width/width;
      for(let x=0;x<width;x+=strip){
        const y=waveY(x+strip*.5,t,p);
        const h=Math.max(130,height-y+7);
        const left=Math.round(x*ratio)/ratio,right=Math.min(canvas.width,Math.round((x+strip)*ratio))/ratio;
        const sx=clamp(left*tx,0,texture.width-1),sw=Math.min((right-left)*tx,texture.width-sx);
        if(sw>0&&right>left)ctx.drawImage(texture,sx,0,sw,texture.height,left,y,right-left,h);
      }
    }else{
      // A procedural gradient fallback is visible even if the image cannot load.
      ctx.beginPath();ctx.moveTo(0,height);
      for(let x=0;x<=width+strip;x+=strip)ctx.lineTo(x,waveY(x,t,p));
      ctx.lineTo(width,height);ctx.closePath();
      const g=ctx.createLinearGradient(0,height*.4,0,height);g.addColorStop(0,'#c6d5dc');g.addColorStop(.35,'#c5d6e0');g.addColorStop(.6,'#526e7f');g.addColorStop(1,'#192e39');ctx.fillStyle=g;ctx.fill();
    }
    // A second shifting foam line gives the surface a living, layered edge.
    for(let k=0;k<2;k++){
      ctx.beginPath();
      for(let x=0;x<=width+6;x+=6){
        const y=waveY(x,t,p)+10+k*15+4*Math.sin(x*.025+t*2+k);
        x===0?ctx.moveTo(x,y):ctx.lineTo(x,y);
      }
      ctx.lineWidth=k===0?1.4:.8;ctx.strokeStyle=k?'rgba(234,244,249,.18)':'rgba(235,247,252,.37)';ctx.stroke();
    }
  }
  function createSplash(){
    splashes=[];
    if(!started||!box)return;
    const n=width>800?190:110;
    for(let i=0;i<n;i++){
      const x=rand(Math.max(0,box.x), Math.min(width,box.x+box.w));
      splashes.push({x,delay:rand(.38,.93),vx:rand(-85,85),vy:-rand(height*.14,height*.40),r:rand(.7,3.8),life:rand(.55,1.12),color:i%4===0?'#ffffff':i%3===0?'#526e80':'#adc6d2'});
    }
  }
  function draw(now){
    if(done||!width||!height||!stamp)return;
    const t=(now-timeOrigin)/1000,p=started?(now-started)/1000:0;
    ctx.clearRect(0,0,width,height);
    wave(t,p);
    const impact=.73;
    if(!started||p<impact){
      ctx.drawImage(stamp,box.x,box.y,box.w,box.h);
    }else{
      const dt=p-impact;
      ctx.fillStyle='#080808';
      for(const d of dots){
        const age=dt-d.delay;
        if(age>d.life)continue;
        if(age<=0){ctx.globalAlpha=d.alpha;ctx.fillRect(d.x,d.y,d.size,d.size);continue}
        const drift=d.drift*Math.sin(age*5+d.spin);
        const x=d.x+d.vx*age+drift*age,y=d.y+d.vy*age+145*age*age;
        const alpha=d.alpha*Math.pow(Math.max(0,1-age/d.life),.85);
        ctx.globalAlpha=alpha;ctx.fillStyle=age>.26?'#263c4b':'#080808';
        const s=d.size*(1-.45*age/d.life);
        ctx.fillRect(x,y,s,s);
      }
      ctx.globalAlpha=1;
    }
    if(started){
      for(const s of splashes){
        const age=p-s.delay;if(age<0||age>s.life)continue;
        const x=s.x+s.vx*age;
        const y=waveY(s.x,t,s.delay)+s.vy*age+height*.25*age*age;
        ctx.globalAlpha=.80*(1-age/s.life);
        ctx.fillStyle=s.color;ctx.beginPath();
        ctx.ellipse(x,y,s.r*.7,s.r*(1.1+.6*age),s.vx*.008,0,Math.PI*2);ctx.fill();
      }
      ctx.globalAlpha=1;
      if(p>2.18)reveal();
    }
  }
  function animate(now){
    raf=0;if(done||document.hidden)return;
    if(now-lastDraw>=1000/(width<650?32:48)-2){draw(now);lastDraw=now}
    if(!done&&(motionAllowed||started))schedule();
  }
  function schedule(){if(!raf&&!done&&!document.hidden&&motionAllowed)raf=requestAnimationFrame(animate)}
  resize();
  // Rebuild after the embedded font has loaded; no platform font mismatch.
  document.fonts?.load('700 100px StudioDisplay').then(()=>{if(!done&&!started){logo();draw(performance.now())}}).catch(()=>{});
  if(!motionAllowed)draw(performance.now());
  intro.focus({preventScroll:true});
})();
