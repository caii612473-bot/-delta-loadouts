(() => {
  'use strict';
  const C = window.SensitivityCore;
  const A = window.SensitivityAxes;
  const get = id => document.getElementById(id);
  const unlock = () => { if (document.pointerLockElement) document.exitPointerLock(); };

  // Handle both the original event-only API and the newer Promise version.
  function request(element, raw) {
    return new Promise((resolve, reject) => {
      let promise, timer;
      const cleanup = () => {
        clearTimeout(timer);
        document.removeEventListener('pointerlockchange', check);
        document.removeEventListener('pointerlockerror', error);
      };
      const fail = e => { cleanup(); reject(e); };
      const check = () => {
        if (document.pointerLockElement !== element) return;
        cleanup();
        resolve(raw && promise?.then ? 'raw' : 'standard');
      };
      const error = () => {
        if (!promise?.then && !document.pointerLockElement) fail(new Error('Pointer lock unavailable'));
      };
      document.addEventListener('pointerlockchange', check);
      document.addEventListener('pointerlockerror', error);
      timer = setTimeout(() => fail(new Error('Pointer lock timed out')), 5000);
      try {
        promise = raw ? element.requestPointerLock({ unadjustedMovement: true }) : element.requestPointerLock();
        if (promise?.then) promise.then(check, fail);
      } catch (e) { fail(e); }
    });
  }
  async function capture(element, previous) {
    if (!element.requestPointerLock) throw Error('Pointer lock unavailable');
    if (previous === 'standard') return request(element, false);
    try { return await request(element, true); }
    catch (e) {
      if (previous === 'raw' || !['NotSupportedError', 'TypeError'].includes(e.name)) throw e;
      return request(element, false);
    }
  }

  class SensitivityRun {
    constructor(range, callbacks) {
      this.range = range;
      this.board = range.board;
      this.callbacks = callbacks;
      this.phase = 'idle';
      this.tick = this.tick.bind(this);
      this.bind();
    }
    get active() { return this.phase !== 'idle' && this.phase !== 'paused'; }
    start(config, gain, number, warm = false) {
      this.config = config;
      this.gain = gain;
      this.number = number;
      this.warm = warm;
      this.total = warm ? 3 : config.shots;
      this.shots = [];
      this.tracking = null;
      this.sequence = null;
      this.begin();
    }
    async begin() {
      const c = this.config;
      const drag = c.input === 'drag';
      this.phase = 'acquiring';
      this.pointer = null;
      this.x = this.y = 0;
      this.target = null;
      document.body.classList.add('in-run');
      get('preview').hidden = true;
      get('playing').hidden = false;
      get('pause').hidden = !drag;
      get('countdown').hidden = true;
      const gain=c.axes ? '水平 ×'+this.gain.x.toFixed(3)+'　垂直 ×'+this.gain.y.toFixed(3) : '×'+this.gain.toFixed(3);
      get('stageTitle').textContent = (this.warm ? '试练' : '第 ' + this.number + ' 轮') + '  /  ' +
        C.optics.find(o => o[0] === c.scope)[1] + (!c.blind ? '  /  ' + gain : c.axes?' · 分轴':'');
      get('playKeys').textContent = drag ? '拖动瞄准 · 松手确认' : '左键确认 · Esc 暂停';
      get('cue').textContent = drag ? '准备开始' : '正在锁定鼠标…';
      get('stage').focus({ preventScroll: true });
      this.progress();
      this.resize();
      this.range.draw(0,0,null);
      if (!drag) {
        try {
          const mode = await capture(this.board, c.capture);
          if (!this.active) { unlock(); return; }
          if ((c.capture && c.capture !== mode) || (c.unitsPerCm && c.meterMode !== mode)) {
            this.pause('鼠标输入模式发生了变化。请返回设置，重新测量鼠标或恢复 DPI 估算。', true);
            return;
          }
          c.capture = mode;
        } catch {
          if (this.active) this.pause('浏览器没有锁定鼠标。请允许指针锁定并重试，也可以返回设置使用拖动体验。', true);
          return;
        }
      }
      if (this.active) this.prepare();
    }
    resize() {
      this.frame = this.range.resize(this.config.fov);
      const c=this.config;
      this.speed = C.angularGain(c.axes?A.asConfig(c,'x'):c, c.axes?this.gain.x:this.gain, this.frame.width);
      this.verticalSpeed = c.axes ? C.angularGain(A.asConfig(c,'y'),this.gain.y,this.frame.width) : this.speed;
      this.dirty = true;
    }
    prepare() {
      this.resize();
      const pending = this.total - this.shots.length;
      if (pending && !this.sequence) {
        const createTargets=this.config.axes?A.targets:C.targets;
        this.sequence = createTargets(this.warm ? 4 : this.total, this.frame, this.config.pattern);
        // On resize, only replace unplayed directions so a resumed round still
        // contains equal numbers of left, right, up and down targets.
        if(this.config.axes) this.shots.forEach((shot,i)=>{
          const k=this.sequence.findIndex((t,j)=>j>=i && t.axis===shot.axis && Math.sign(t.x||t.y)===shot.side);
          if(k>=0) [this.sequence[i],this.sequence[k]]=[this.sequence[k],this.sequence[i]];
        });
      }
      this.phase = 'ready';
      this.startAt = performance.now();
      this.lastPaint = this.startAt;
      get('countdown').hidden = false;
      get('cue').textContent = !pending ? '跟随圆靶 5 秒，无需点击' :
        this.config.input === 'drag' ? '按住并拖动，松开判定' : '让白色准星对准圆靶，单击左键';
      this.range.draw(0,0,null);
      this.animation = requestAnimationFrame(this.tick);
    }
    progress() {
      const n = this.shots.length;
      get('shotNo').textContent = Math.min(n+1, this.total) + ' / ' + this.total;
      get('liveScore').textContent = '命中 ' + this.shots.filter(s => s.hit).length + ' / ' + n;
      const progress = document.createDocumentFragment();
      for (let i=0;i<this.total;i++) {
        const tick = document.createElement('i');
        tick.className = this.shots[i] ? (this.shots[i].hit ? 'good' : 'bad') : n === i ? 'current' : '';
        progress.append(tick);
      }
      get('segments').replaceChildren(progress);
    }
    next() {
      this.startAt = performance.now();
      this.x = this.y = 0;
      this.pointer = null;
      this.path = [];
      this.dirty = true;
      this.progress();
      get('countdown').hidden = true;
      get('cue').textContent = '';
      if (this.shots.length < this.total) {
        this.target = this.sequence[this.shots.length];
        this.phase = 'aim';
      } else if (this.config.tracking && !this.warm) {
        this.phase = 'follow';
        this.lastFrame = this.startAt;
        this.onTarget = this.tracked = 0;
        this.target = C.follow(0,this.frame);
        get('shotNo').textContent = '跟枪';
        get('cue').textContent = '保持准星跟随圆靶';
        get('playKeys').textContent = this.config.input === 'drag' ? '按住拖动跟随' : '无需点击 · Esc 暂停';
      } else this.complete();
    }
    tick() {
      if (!this.active) return;
      const now=performance.now(), t=now-this.startAt;
      if (now-this.lastPaint>350 && this.phase!=='feedback') {
        this.pause('画面出现停顿，本靶未计分。关闭占用较高的程序后继续，或换用拖动体验。');
        return;
      }
      this.lastPaint=now;
      if (this.phase==='ready') {
        if (t < 1500) get('countdown').textContent = String(3-Math.floor(t/500));
        else this.next();
      } else if (this.phase==='aim' && t >= 5000) this.shoot(true);
      else if (this.phase==='feedback' && t >= 245) {
        if (this.shots.length === this.total && this.config.tracking && !this.warm) { this.prepare(); return; }
        this.next();
      } else if (this.phase==='follow') {
        const dt = C.clamp(now-this.lastFrame,0,100);
        this.lastFrame = now;
        this.target = C.follow(t/1000,this.frame);
        this.tracked += dt;
        const hit = Math.hypot(this.x-this.target.x,this.y-this.target.y) <= this.target.radius;
        if (hit) this.onTarget += dt;
        get('shotNo').textContent = '跟枪  ' + Math.max(0,5-t/1000).toFixed(1) + ' s';
        this.range.draw(this.x,this.y,this.target,hit ? 'tracking-hit' : '');
        if (t >= 5000) { this.tracking = this.onTarget/Math.max(1,this.tracked); this.complete(); }
      }
      if (!this.active) return;
      if (this.phase==='aim' && this.dirty) {
        this.range.draw(this.x,this.y,this.target);
        this.dirty=false;
      }
      this.animation = requestAnimationFrame(this.tick);
    }
    move(dx,dy) {
      if ((this.phase !== 'aim' && this.phase !== 'follow') || (!dx && !dy)) return;
      const { halfX, halfY }=this.frame;
      this.x=C.clamp(this.x+dx*this.speed,-halfX*1.32,halfX*1.32);
      this.y=C.clamp(this.y+dy*this.verticalSpeed,-halfY*1.25,halfY*1.25);
      if (this.phase==='aim') this.path.push({x:this.x,y:this.y,t:performance.now()-this.startAt});
      this.dirty=true;
    }
    shoot(expired = false) {
      if (this.phase!=='aim') return;
      if (performance.now()-this.lastPaint>350) { this.pause('画面出现停顿，本靶未计分。'); return; }
      const t=performance.now()-this.startAt;
      const shot=C.evaluate(this.target,this.path,t,expired || t>=5000);
      if (this.config.axes) shot.axis=this.target.axis;
      this.shots.push(shot);
      this.phase='feedback';
      this.startAt=performance.now();
      this.progress();
      get('shotNo').textContent=this.shots.length+' / '+this.total;
      get('cue').textContent=shot.expired?'超时':shot.hit?'命中':'未命中';
      this.range.draw(this.x,this.y,this.target,shot.hit?'hit':'miss');
      this.path=[];
    }
    complete() {
      this.close();
      this.callbacks.finish(this.shots, this.tracking, this.warm);
    }
    close() {
      this.phase='idle';
      cancelAnimationFrame(this.animation);
      this.pointer=null;
      this.target=null;
      this.path=[];
      unlock();
      document.body.classList.remove('in-run');
      get('playing').hidden=true;
      get('preview').hidden=false;
      if(get('pauseDialog').open) get('pauseDialog').close();
    }
    pause(message, failed=false) {
      if (!this.active) return;
      this.phase='paused';
      cancelAnimationFrame(this.animation);
      unlock();
      this.pointer=null;
      this.path=[];
      get('pauseScope').textContent=(this.warm?'试练':'第 '+this.number+' 轮')+' / 已完成 '+this.shots.length+' 靶';
      get('pauseTitle').textContent=failed?'暂时无法使用鼠标':'已暂停';
      get('pauseReason').textContent=message || '已完成的靶位会保留。继续时，未完成的这一靶从中央重新开始。';
      get('resume').textContent=failed?'重试鼠标锁定':'继续本轮';
      get('retry').hidden=failed;
      get('leave').textContent=this.number===1?'返回测试设置':'返回上轮结果';
      get('pauseDialog').showModal();
    }
    bind() {
      const board=this.board;
      document.addEventListener('mousemove', e => {
        if (document.pointerLockElement===board) this.move(e.movementX,e.movementY);
      });
      board.addEventListener('mousedown', e => {
        if (document.pointerLockElement===board && e.button===0) this.shoot();
      });
      const update = e => {
        if (!this.pointer || e.pointerId!==this.pointer.id) return;
        this.move(e.clientX-this.pointer.x,e.clientY-this.pointer.y);
        this.pointer.x=e.clientX;this.pointer.y=e.clientY;
      };
      board.addEventListener('pointerdown', e => {
        if (!this.active || this.config.input!=='drag' || this.pointer || e.button!==0 ||
          !['aim','follow'].includes(this.phase)) return;
        e.preventDefault();
        this.pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
        board.setPointerCapture(e.pointerId);
      });
      board.addEventListener('pointermove', update);
      board.addEventListener('pointerup', e => {
        if (!this.pointer || e.pointerId!==this.pointer.id) return;
        update(e);
        this.pointer=null;
        this.shoot();
      });
      board.addEventListener('pointercancel', () => { if (this.pointer) this.pause(); });
      document.addEventListener('pointerlockchange', () => {
        if (this.active && this.phase!=='acquiring' && this.config.input==='mouse' && document.pointerLockElement!==board) this.pause();
      });
      document.addEventListener('keydown', e => {
        if (!this.active) return;
        if (e.key==='Escape' || e.code==='KeyP') { e.preventDefault(); this.pause(); }
        if (e.key==='Tab' || e.key===' ') e.preventDefault();
      });
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
      window.addEventListener('blur', () => this.pause());
      window.addEventListener('resize', () => {
        if (!this.active || this.phase==='acquiring') return;
        const w=board.clientWidth, h=board.clientHeight;
        if (w!==this.frame.width || h!==this.frame.height) this.pause('窗口尺寸已改变。建议使用相同窗口大小重测本轮。');
      });
      get('pauseDialog').oncancel = event => event.preventDefault();
      get('pause').onclick = () => this.pause();
      get('resume').onclick = () => {
        get('pauseDialog').close();
        if(this.sequence && (this.frame.width!==board.clientWidth || this.frame.height!==board.clientHeight)) this.sequence=null;
        if (this.shots.length===this.total && (!this.config.tracking || this.warm)) this.complete();
        else this.begin();
      };
      get('retry').onclick = () => { get('pauseDialog').close(); this.start(this.config,this.gain,this.number,this.warm); };
      get('leave').onclick = () => { this.close(); this.callbacks.leave(); };
    }
  }
  window.SensitivityRun = SensitivityRun;
  window.SensitivityPointer = { capture, unlock };
})();
