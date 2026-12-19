(() => {
  const scene = document.querySelector('.ocean-scene');
  const canvas = document.querySelector('#ocean');
  const button = document.querySelector('#motion');
  if (!scene || !canvas || !button) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches, visible = true, elapsed = 0, last = 0, frame = 0;
  let fallback = false, draw = null;
  function updateButton() {
    button.setAttribute('aria-pressed', String(paused));
    button.setAttribute('aria-label', paused ? 'Включить анимацию прибоя' : 'Приостановить анимацию прибоя');
    button.querySelector('.motion-symbol').textContent = paused ? '▶' : 'Ⅱ';
    button.querySelector('.motion-label').textContent = paused ? 'Воспроизвести' : 'Пауза';
    if (fallback) scene.style.animationPlayState = paused ? 'paused' : 'running';
  }
  function stop() { if (frame) cancelAnimationFrame(frame); frame = 0; last = 0; }
  function animate(now) {
    frame = 0;
    if (paused || !visible || document.hidden || !draw) { last = 0; return; }
    if (last) elapsed += Math.min((now-last)/1000,.065);
    last = now;
    draw(elapsed);
    frame = requestAnimationFrame(animate);
  }
  function resume() { if (!paused && visible && !document.hidden && draw && !frame) frame=requestAnimationFrame(animate); }
  button.addEventListener('click', () => { paused = !paused; updateButton(); paused ? stop() : resume(); });
  reduced.addEventListener('change', e => { paused = e.matches; updateButton(); paused ? stop() : resume(); });
  document.addEventListener('visibilitychange', () => document.hidden ? stop() : resume());
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) resume(); else stop(); }, {threshold:.02}).observe(scene);
  }
  updateButton();
  function useFallback() { fallback = true; scene.classList.remove('ready'); scene.classList.add('fallback'); stop(); updateButton(); }
  const gl = canvas.getContext('webgl', { alpha:false, antialias:false, preserveDrawingBuffer:false, powerPreference:'low-power' });
  if (!gl) { useFallback(); return; }
  const vertexSource = `
    attribute vec2 a_position;
    varying vec2 v_uv;
    void main() {
      gl_Position=vec4(a_position,0.0,1.0);
      v_uv=vec2((a_position.x+1.0)*.5,(1.0-a_position.y)*.5);
    }
  `;
  // Animate the photographic shoreline itself, while the deeper dry sand remains fixed.
  const fragmentSource = `
    precision mediump float;
    varying vec2 v_uv;
    uniform sampler2D u_photo;
    uniform vec2 u_size;
    uniform vec2 u_image;
    uniform float u_time;
    void main() {
      float cover=max(u_size.x/u_image.x,u_size.y/u_image.y);
      vec2 crop=u_size/(u_image*cover);
      vec2 uv=(v_uv-.5)*crop+.5;
      float time=u_time;
      float edge=.51 + .115*sin(uv.x*2.7-1.0);
      float shore=exp(-pow((uv.y-edge)/.32,2.0));
      float wash=(sin(time*.61-uv.x*2.2)*.054 + sin(time*.31+uv.x*3.1)*.025);
      float current=sin(uv.x*16.0 + time*.52 + uv.y*7.0)*.005
        +sin(uv.x*31.0 - time*.75 + uv.y*22.0)*.0028;
      vec2 p=uv;
      p.y -= (wash+current)*shore;
      p.x += (sin(uv.y*23.0+time*.55+uv.x*4.0)*.004+sin(uv.x*14.0-time*.55)*.003)*shore;
      vec3 color=texture2D(u_photo,clamp(p,vec2(.001),vec2(.999))).rgb;
      float luminance=dot(color,vec3(.2126,.7152,.0722));
      float foam=smoothstep(.43,.88,luminance)*shore;
      float ripple=sin(p.x*48.0 + p.y*61.0 - time*1.1)*sin(p.x*21.0-p.y*39.0+time*.82);
      color+=foam*ripple*.027;
      gl_FragColor=vec4(color,1.0);
    }
  `;
  function shader(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source); gl.compileShader(s);
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error('Ocean shader could not compile');
    return s;
  }
  let program;
  try {
    program=gl.createProgram();
    gl.attachShader(program,shader(gl.VERTEX_SHADER,vertexSource));
    gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fragmentSource));
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('Ocean shader could not link');
  } catch(e) { useFallback(); return; }
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
  gl.useProgram(program);
  const position=gl.getAttribLocation(program,'a_position');
  gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  const size=gl.getUniformLocation(program,'u_size'), imageSize=gl.getUniformLocation(program,'u_image'), time=gl.getUniformLocation(program,'u_time');
  const photo=new Image();
  photo.onload=() => {
    try {
      const texture=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,photo);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.uniform1i(gl.getUniformLocation(program,'u_photo'),0);
      gl.uniform2f(imageSize,photo.naturalWidth,photo.naturalHeight);
      draw=(t) => {
        gl.uniform1f(time,t);
        gl.drawArrays(gl.TRIANGLES,0,6);
      };
      const resize=() => {
        // Cap resolution to keep the animation lightweight on common laptops and phones.
        const w=scene.clientWidth,h=scene.clientHeight;
        if(!w||!h)return;
        const ratio=Math.min(devicePixelRatio||1,1.25,1800/w,1200/h);
        canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
        gl.viewport(0,0,canvas.width,canvas.height);gl.uniform2f(size,canvas.width,canvas.height);
        draw(elapsed);
      };
      new ResizeObserver(resize).observe(scene);resize();
      scene.classList.add('ready'); resume();
    } catch(e) {useFallback();}
  };
  photo.onerror=useFallback;
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();draw=null;useFallback();});
  photo.src='black-sand.webp';
})();
