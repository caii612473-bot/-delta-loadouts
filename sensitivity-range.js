(() => {
  'use strict';
  const C = window.SensitivityCore;
  const { sin, cos, tan, PI } = Math;
  const rotate = (x, y, z, a, b) => {
    const d = z * cos(a) + x * sin(a);
    return [x * cos(a) - z * sin(a), y * cos(b) - d * sin(b), d * cos(b) + y * sin(b)];
  };

  // Bake a fixed viewpoint into a cubemap. All scenery below is original geometry
  // in the same forward/right/down coordinate system as the targets.
  function scenery() {
    const scene = [];
    const poly = (color, ...v) => scene.push({ color, v });
    const line = (color, weight, ...v) => scene.push({ color, weight, v });
    let seed = 319;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const panel = (x, y, z, w, h, color) => poly(color, [x, y, z], [x+w, y, z], [x+w, y+h, z], [x, y+h, z]);
    const side = (x, y, z, d, h, color) => poly(color, [x, y, z], [x, y, z+d], [x, y+h, z+d], [x, y+h, z]);
    function block(x, y, z, w, h, d, front, wall, top) {
      if (x > 0) side(x, y, z, d, h, wall);
      if (x + w < 0) side(x+w, y, z, d, h, wall);
      if (y > 0) poly(top, [x,y,z], [x+w,y,z], [x+w,y,z+d], [x,y,z+d]);
      panel(x,y,z,w,h,front);
    }
    // Distant serrated ridges, with snow and shadow facets.
    for (let k = 0; k < 4; k++) {
      const colors = ['#c3c3ba', '#96a8af', '#708595', '#4a606f'];
      let prev = null;
      for (let i = 0; i <= 400; i++) {
        const a = (i / 400 - 0.5) * 2 * PI;
        const elevation = 0.354 - k * 0.087 + 0.074 * sin(7*a+k) + 0.052 * cos(14*a+2*k) +
          0.03 * sin(36*a+k) + 0.039 * rand() + (k === 0 ? 0.12 * cos(a*4+1) : 0);
        const p = [100*sin(a), -100*elevation, 100*cos(a)];
        const bottom = q => [q[0], 14, q[2]];
        if (prev) {
          poly(colors[k], prev, p, bottom(p), bottom(prev));
          const edge = (prev[1] < p[1]) ? '#fff2db2b' : '#19324922';
          poly(edge, prev, p, [p[0]+2, p[1]+4+rand()*11, p[2]-2]);
        }
        prev = p;
      }
    }
    for (let n = 0; n < 2; n++) {
      const x = [-22, 30][n], z = 60 - n*5, h = 19 - n*4;
      for (let j = -1; j <= 1; j+=2) {
        line('#364d5b',0.18,[x+j*2,1,z],[x+j*0.48,-h,z]);
        for (let k=0;k<7;k++) {
          const w=1.94-0.21*k;
          line('#415868',0.11,[x+j*w,-k*h/7,z],[x-j*(w-0.21),-(k+1)*h/7,z]);
        }
      }
      for (let k=0;k<3;k++) {
        const y=-h+k*2.8;
        line('#3d5362',0.23,[x-4,y,z],[x+4,y,z]);
        line('#394e5c',0.14,[x-4,y,z],[x,y+1.1,z],[x+4,y,z]);
        for(const sign of [-1,1]) {
          const cable=[];
          for(let i=0;i<=30;i++) {
            const u=i/30;
            cable.push([x+sign*(3.8+48*u),y+5*sin(PI*u),z-16*u]);
          }
          line('#445866a8',0.065,...cable);
        }
      }
    }

    // Spillway gates and raised service bridge.
    panel(-72,-3.6,46,144,13,'#526473');
    for (let i=-7;i<=7;i++) {
      const x=i*9;
      panel(x-3.5,-2.5,45,7,10,'#243543');
      panel(x-3.15,-2.1,45,6.3,10,'#374c5b');
      for (let j=0;j<13;j++) panel(x-3.15,-1.8+j*0.54,45,6.3,0.10,'#263845');
      block(x-4.9,-4.6,42,1.8,12,3,'#6a787e','#354854','#93a2aa');
      panel(x-4.9,-4.6,42,1.8,0.55,'#e1773f');
      panel(x-4.8,-3.85,42,0.21,5,'#99a2a2');
    }
    panel(-65,-4.3,43,130,0.55,'#8a999e');
    panel(-65,-3.77,43,130,0.27,'#2d3e4c');
    for(let i=-50;i<=50;i+=1.8) line('#293d4b',0.055,[i,-5.1,43],[i,-4.3,43]);
    for(let y of [-5.1,-4.7]) line('#354958',0.068,[-55,y,43],[55,y,43]);
    // Observation cabin, windows and radio aerials.
    block(-16,-9.4,38,5.5,9.6,5,'#636f76','#314555','#829499');
    panel(-15.3,-8.7,38,0.85,7.2,'#cb6231');
    for(let x of [-15.4,-12.6,-11.8]){
      const y=-13.8-rand()*3;
      line('#344958',0.10,[x,-10,39],[x,y,39]);
      line('#b85d35',0.15,[x,y,39],[x,y-0.65,39]);
    }
    block(-17,-12,37.6,8.2,2.9,6,'#909da0','#354650','#86969e');
    for(let i=0;i<7;i++) panel(-16.8+i*1.13,-11.62,37.6,0.96,1.42,i%3===0?'#4a677c':'#233a4c');
    panel(-17.5,-12.35,37.4,9.1,0.5,'#263946');
    panel(-17.5,-9.4,37.4,9.1,0.34,'#2b3e49');
    panel(-17.5,-9.85,37.4,9.1,0.33,'#d87640');
    // Deck, expansion joints and orange lane markings.
    poly('#34424e',[-160,2,160],[160,2,160],[160,2,-160],[-160,2,-160]);
    for(let z=-30;z<35;z+=2.5) line('#192935',0.021,[-34,2,z],[34,2,z]);
    for(let x=-32;x<=32;x+=2) line('#23313b',0.018,[x,2,-38],[x,2,38]);
    for(let z=-12;z<30;z+=2.5) line('#70808a44',0.018,[-34,2,z+0.023],[34,2,z+0.023]);
    for(let i=0;i<560;i++) {
      const x=rand()*30-15,z=rand()*21;
      line(rand()>0.6?'#0e1e2b33':'#c1cdd318',0.012+rand()*0.03,[x,2,z],[x+rand()*0.65,2,z]);
    }
    for(let s of [-1,1]) {
      for(let j=0;j<2;j++) line(j?'#b76f42':'#e88e49',j?0.025:0.09,[s*(2+j*0.14),2,-12],[s*(2+j*0.14),2,35]);
      for(let j=0;j<14;j++) line('#bdc6c69c',0.055,[s*1.88,2,j*1.5],[s*(j%3?1.73:1.60),2,j*1.5]);
    }
    for(let j=1;j<=10;j++) line('#9da6aa96',0.045,[0,2,2.7*j],[0,2,2.7*j+1]);
    // Steel baffles lining the lane, painted panels and work lights.
    for (const s of [-1,1]) {
      for(let j=3;j>=0;j--) {
        const x=9.8+j*2.1,z=5+j*6.6,y=-3.9-j*0.42;
        const left=s>0?x:-x-7;
        block(left,y,z,7,2-y,6.6,'#475560','#263541','#596873');
        for(let k=0;k<7;k++) {
          const t=z+0.8*k;
          side(s*x,y,t,0.07,2-y,'#152532');
          side(s*x,y+0.6,t,0.66,0.15,'#475864');
        }
        side(s*x,y,z,6.6,0.12,'#93a4aa');
        side(s*x,y+1.2,z,6.6,0.6,'#ba5a30');
        side(s*x,0.9,z,6.6,0.12,'#6a7b85');
        panel(left,y,z,7,0.13,'#adb5b3');
        panel(left,y+1.2,z,7,0.60,'#d87138');
        panel(s>0?x:x*-1-0.13,y,z,0.13,2-y,'#1e2b36');
        const u=s*(x-0.38);
        line('#1f3040',0.13,[u,y-1.8,z],[u,2,z]);
        line('#394c59',0.22,[u,y-1.9,z],[u-s*1.6,y-1.9,z]);
        line('#f6e1c2',0.095,[u-s*0.3,y-1.76,z],[u-s*1.48,y-1.76,z]);
      }
      // Low concrete walls and stripe decals.
      for(let j=4;j>=0;j--){
        const z=4.5+j*4, x=4.5+j*0.5, left=s>0?x:-x-1.6;
        block(left,0.83,z,1.6,1.17,3.97,'#4d5b66','#344450','#72818a');
        side(s*x,0.95,z,3.95,0.13,'#db7438');
        panel(left,0.95,z,1.6,0.13,'#d67d42');
        panel(left,1.12,z,1.6,0.65,'#293844');
        for (let l=0;l<5;l++) {
          const u=left+0.07+l*0.29;
          poly('#d27e3c',[u,1.68,z],[u+0.12,1.68,z],[u+0.27,1.24,z],[u+0.15,1.24,z]);
        }
      }
    }
    return scene;
  }
  function face(scene, a, b, size) {
    const el = document.createElement('canvas');
    el.height = el.width = size;
    const ctx = el.getContext('2d', { alpha: false });
    const f = size / 2;
    const sky = ctx.createLinearGradient(0,0,0,size);
    sky.addColorStop(0,'#486782');
    sky.addColorStop(0.23,'#8699a9');
    sky.addColorStop(0.4,'#beb5a5');
    sky.addColorStop(0.53,'#f1c797');
    sky.addColorStop(1,'#687c84');
    ctx.fillStyle = b ? b < 0 ? '#486782' : '#34424e' : sky;
    ctx.fillRect(0,0,size,size);
    ctx.translate(f,f);
    if (!a && !b) {
      const glow = ctx.createRadialGradient(-f*0.5,-f*0.56,0,-f*0.5,-f*0.56,f*0.44);
      glow.addColorStop(0,'#ffe5bdac');
      glow.addColorStop(0.4,'#fcbd8933');
      glow.addColorStop(1,'#f6c18b00');
      ctx.fillStyle=glow; ctx.fillRect(-f,-f,size,size);
    }
    for(const shape of scene) {
      const v = shape.v.map(p => rotate(...p,a,b));
      if (v.every(q => q[2] < 0.05) || v.every(q => q[0] > q[2]) || v.every(q => q[0] < -q[2]) ||
          v.every(q => q[1] > q[2]) || v.every(q => q[1] < -q[2])) continue;
      const path = [];
      // Clip each edge to the near plane before the perspective divide.
      let prev = shape.weight ? v[0] : v.at(-1);
      for(const q of v) {
        if ((q[2] < 0.05) !== (prev[2] < 0.05)) {
          const t = (0.05 - prev[2]) / (q[2] - prev[2]);
          path.push([prev[0]+t*(q[0]-prev[0]),prev[1]+t*(q[1]-prev[1]),0.05]);
        }
        if(q[2]>=0.05) path.push(q);
        prev=q;
      }
      if(path.length<2) continue;
      ctx.beginPath();
      for(const p of path) ctx.lineTo(f*p[0]/p[2], f*p[1]/p[2]);
      if(shape.weight) {
        ctx.strokeStyle=shape.color;
        const depth = Math.max(...path.map(p=>p[2]));
        ctx.lineWidth=Math.max(0.75, f*shape.weight / depth);
        ctx.stroke();
      } else {
        ctx.closePath(); ctx.fillStyle=shape.color; ctx.fill();
      }
    }
    // Faces meet edge to edge around the eye. Tiny overlap avoids raster seams.
    el.style.transform = `rotateY(${-a}rad) rotateX(${b}rad) translate3d(-512px,-512px,-511.7px)`;
    return el;
  }

  class SensitivityRange {
    constructor(board) {
      this.board = board;
      this.ctx = board.getContext('2d');
      const space = this.space = document.createElement('div');
      const cube = this.cube = document.createElement('div');
      space.className='environment';
      space.setAttribute('aria-hidden','true');
      space.append(cube);
      board.before(space);
      const scene=scenery();
      for (const [a,b] of [[0,0],[-PI/2,0],[PI/2,0],[PI,0],[0,-PI/2],[0,PI/2]]) {
        cube.append(face(scene, a, b, !a && !b ? 1792 : 768));
      }
    }
    resize(fov) {
      const w = this.board.clientWidth, h = this.board.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      this.frame = C.view(w, h, fov);
      this.board.width = Math.round(w*ratio);
      this.board.height = Math.round(h*ratio);
      this.ctx.setTransform(ratio,0,0,ratio,w*ratio/2,h*ratio/2);
      this.space.style.perspective = this.frame.focal + 'px';
      return this.frame;
    }
    preview(fov) {
      const frame = this.resize(fov);
      const { halfX, halfY, width, height, focal }=frame;
      const radius = Math.atan(Math.max(14, Math.min(width,height)*0.056)/focal);
      this.draw(0,0,{x:halfX*0.40,y:-halfY*0.24,radius},'preview');
    }
    draw(x,y,target,state='') {
      const ctx=this.ctx, { width, height, focal }=this.frame;
      this.cube.style.transform=`translateZ(${focal}px) rotateX(${-y}rad) rotateY(${x}rad)`;
      ctx.clearRect(-width/2-1,-height/2-1,width+2,height+2);
      if(target) {
        const [u,v,d]=rotate(sin(target.x),tan(target.y),cos(target.x),x,y);
        const radius=focal*tan(target.radius);
        const tx=focal*u/Math.max(d,0.005), ty=focal*v/Math.max(d,0.005);
        const scale=Math.max(1,Math.abs(tx)/(width*0.45),Math.abs(ty)/(height*0.38));
        ctx.save();
        ctx.translate(tx/scale,ty/scale);
        if(scale>1) {
          ctx.rotate(Math.atan2(ty,tx));
          ctx.beginPath(); ctx.moveTo(10,0); ctx.lineTo(-8,-10); ctx.lineTo(-5,0); ctx.lineTo(-8,10);
          ctx.closePath(); ctx.fillStyle='#ff7a35'; ctx.strokeStyle='#54270d'; ctx.lineWidth=2;
          ctx.stroke(); ctx.fill();
        } else {
          const active=state==='hit'||state==='tracking-hit', error=state==='miss';
          const color=active?'#55efc1':error?'#ff6e6e':'#ff702b';
          const disc=(r,fill,stroke,w)=>{
            ctx.beginPath(); ctx.arc(0,0,r,0,PI*2);
            if(fill){ctx.fillStyle=fill;ctx.fill();}
            if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=w;ctx.stroke();}
          };
          ctx.shadowColor=color+'aa';ctx.shadowBlur=12;
          disc(radius+1,'#162128','#281a13',2);
          ctx.shadowBlur=0;
          disc(radius,color,'#fff4dc',Math.max(1.4,radius*0.068));
          disc(radius*0.64,active?'#10755d':'#a8360d','#fff6e6',Math.max(1,radius*0.07));
          disc(radius*0.37,color);
          disc(radius*0.14,'#fffbed');
          if(state==='preview') {
            disc(radius*1.36,null,'#ffdec594',1);
            for(let i=0;i<4;i++){
              ctx.rotate(PI/2);ctx.fillStyle='#fff1db';ctx.fillRect(radius*1.25,-0.8,Math.max(5,radius*0.37),1.6);
            }
          }
        }
        ctx.restore();
      }
      const color=state==='hit'?'#77ffd1':state==='miss'?'#ff8c84':'#f7fbff';
      ctx.save();
      ctx.translate(0.5,0.5);
      for (let i=0;i<4;i++) {
        ctx.rotate(PI/2);
        ctx.fillStyle='#0d181ef5'; ctx.fillRect(3,-2,10,4);
        ctx.fillStyle=color; ctx.fillRect(4,-1,8,2);
      }
      ctx.fillStyle='#14232c';ctx.fillRect(-1.8,-1.8,3.6,3.6);
      ctx.fillStyle=color;ctx.fillRect(-1,-1,2,2);
      ctx.restore();
    }
  }
  window.SensitivityRange=SensitivityRange;
})();
