/* Optional blind listening with user-labelled, in-memory clips. File names
 * are never interpolated into HTML, questions, URLs or persistent history. */
globalThis.HearingClips = function HearingClips(controls) {
  'use strict';
  const { popup, openDialog, closeDialog, player, icon, stop } = controls;
  const $ = id => document.getElementById(id);
  const names = globalThis.HearingCore.actors, roles = Object.keys(names);
  const library = { player: [], bot: [] };
  let screen = '', version = 0, attempt = 0, loading = false;
  let queue = [], results = [], heard = false, playing = null;
  const all = () => [...library.player, ...library.bot];
  const actorIcon = key => icon(key === 'player' ? 'person' : 'bot');
  function shuffle(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  function halt() {
    attempt++;
    if (playing) delete playing.dataset.playing;
    playing = null;
    stop();
  }
  function page(view, title, html) {
    version++;
    halt();
    screen = view;
    openDialog(title, '<div class="clip-page">' + html + '<p id="clipMessage" role="status"></p></div>');
    $('dialogTitle').setAttribute('tabindex', '-1');
    $('dialogTitle').focus({ preventScroll: true });
  }
  function message(text) {
    if ($('clipMessage')) $('clipMessage').textContent = text;
  }
  function cleanUp() {
    if (!screen) return;
    version++;
    halt();
    screen = ''; loading = false;
    queue = []; results = [];
    $('dialogTitle').removeAttribute('tabindex');
    $('dialogText').replaceChildren();
  }
  popup.addEventListener('close', () => { if (!popup.open) cleanUp(); });
  popup.addEventListener('keydown', e => {
    if (e.repeat || e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return;
    if (screen === 'guess' && /^[fg]$/i.test(e.key)) {
      e.preventDefault();
      popup.querySelector(e.key.toLowerCase() === 'f' ? '[data-guess=player]' : '[data-guess=bot]').click();
    } else if (e.target.tagName !== 'BUTTON' && ['guess', 'reveal'].includes(screen)) {
      if (e.code === 'Space') { e.preventDefault(); $('listenClip').click(); }
      if (screen === 'reveal' && e.key === 'Enter') { e.preventDefault(); $('nextClip').click(); }
    }
  });
  function sameClip(a, b) {
    if (a.length !== b.length || a.numberOfChannels !== b.numberOfChannels) return false;
    for (let i = 0; i < a.numberOfChannels; i++) {
      const x = a.getChannelData(i), y = b.getChannelData(i);
      for (let j = 0; j < x.length; j++) if (x[j] !== y[j]) return false;
    }
    return true;
  }
  function prepare(buffer) {
    if (buffer.duration < .25 || buffer.duration > 20) throw Error('请选择 0.25 至 20 秒的片段');
    if (buffer.numberOfChannels > 2) throw Error('请使用单声道或立体声');
    if (all().reduce((n, x) => n + x.buffer.duration, buffer.duration) > 96) throw Error('所有片段合计最多 96 秒');
    let peak = 0, power = 0;
    const tracks = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
    for (const track of tracks) for (const x of track) {
      peak = Math.max(peak, Math.abs(x));
      power += x * x;
    }
    if (!Number.isFinite(power) || peak < .00001) throw Error('片段没有可播放的声音');
    // A common gain keeps stereo cues intact. Never amplify source audio.
    const gain = Math.min(1, .62 / peak, .055 / Math.sqrt(power / (buffer.length * tracks.length)));
    const fade = Math.round(.005 * buffer.sampleRate);
    for (const track of tracks) for (let i = 0; i < track.length; i++) {
      track[i] *= gain * Math.min(1, i / fade, (track.length - i - 1) / fade);
    }
    if (all().some(x => sameClip(x.buffer, buffer))) throw Error('已添加相同的声音，请避免重复标记');
    return buffer;
  }
  async function add(actor, files) {
    if (loading || !files.length) return;
    const token = version;
    halt();
    loading = true;
    renderList();
    const failures = [];
    let added = 0;
    try {
      const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
      if (!Offline) throw Error('浏览器不支持本地音频解码。');
      const decoder = new Offline(2, 1, 44100);
      for (const file of files) {
        if (version !== token) return;
        if (library[actor].length >= 12) { failures.push('每类最多 12 段'); break; }
        message('正在读取 ' + file.name);
        try {
          if (!file.size || file.size > 12 * 1024 * 1024) throw Error('请选择不超过 12 MB 的非空文件');
          let buffer;
          try { buffer = await decoder.decodeAudioData(await file.arrayBuffer()); }
          catch { throw Error('无法读取音轨，可改用 WAV 或 MP3'); }
          if (version !== token || !popup.open) return;
          library[actor].push({ buffer: prepare(buffer), name: file.name, actor });
          added++;
        } catch (err) { failures.push(file.name + '，' + err.message); }
      }
    } catch (err) { failures.push(err.message); }
    if (version !== token) return;
    loading = false;
    renderList();
    message('已添加 ' + added + ' 段。' + failures.slice(0, 2).join('。') + (failures.length > 2 ? '，另有 ' + (failures.length - 2) + ' 项未添加。' : ''));
  }
  function renderList() {
    for (const actor of roles) {
      const clips = library[actor], list = $('list-' + actor);
      $('total-' + actor).textContent = clips.length + ' 段';
      $('add-' + actor).disabled = loading || clips.length >= 12;
      list.replaceChildren();
      clips.forEach((clip, index) => {
        const row = document.createElement('div');
        row.className = 'file-row';
        row.innerHTML = `<button class="file-play" aria-label="试听${names[actor]}第 ${index + 1} 段">${icon('play')}<span></span></button>
          <small>${clip.buffer.duration.toFixed(1)} 秒</small><button class="icon-btn" aria-label="移除${names[actor]}第 ${index + 1} 段">${icon('close')}</button>`;
        row.querySelector('span').textContent = clip.name;
        const [play, remove] = row.querySelectorAll('button');
        play.disabled = remove.disabled = loading;
        play.onclick = () => listen(clip, play);
        remove.onclick = () => {
          halt(); clips.splice(index, 1); renderList();
          message('已从本次练习移除片段。');
        };
        list.appendChild(row);
      });
    }
    const n = Math.min(library.player.length, library.bot.length);
    $('startClips').disabled = !n || loading;
    $('startClips').textContent = n ? '开始盲测（' + n * 2 + ' 题）' : '开始盲测';
    $('clearClips').disabled = loading || !all().length;
  }
  function open() {
    queue = []; results = [];
    page('files', '自备录音盲测', `<p>选取你在大坝对局中已确认身份的片段。每类至少一段，按你的标记评分，两组各随机抽取相同数量。</p>
      <p class="file-note">支持浏览器能解码的 WAV、MP3 等音频。单段 0.25 至 20 秒、最多 12 MB。每类限 12 段，合计最多 96 秒。</p>
      ${roles.map(actor => `<section class="clip-group"><div><h3>${actorIcon(actor)}${names[actor]}脚步 <small id="total-${actor}"></small></h3>
        <input id="files-${actor}" type="file" multiple accept="audio/*,.wav,.mp3,.m4a,.ogg,.webm,.mp4" hidden aria-label="选择${names[actor]}片段">
        <button class="listen-btn small" id="add-${actor}" aria-label="添加${names[actor]}脚步录音">＋ 添加</button></div>
        <div class="file-list" id="list-${actor}"></div></section>`).join('')}
      <p class="file-note">片段只在当前页面使用，不会上传或写入成绩记录。刷新页面即清空。请先调低音量。</p>
      <div class="dialog-actions"><button class="listen-btn" id="clearClips">清空片段</button>
        <button class="listen-btn important" id="startClips">开始盲测</button></div>`);
    for (const actor of roles) {
      const input = $('files-' + actor);
      $('add-' + actor).onclick = () => { halt(); input.click(); };
      input.onchange = () => {
        const files = [...input.files];
        input.value = '';
        add(actor, files);
      };
    }
    $('clearClips').onclick = () => {
      halt();
      for (const actor of roles) library[actor].length = 0;
      renderList(); message('已清空当前页面的片段，原文件不受影响。');
    };
    $('startClips').onclick = () => start();
    renderList();
  }
  async function listen(clip, button, question = false) {
    const same = playing === button;
    halt();
    if (same) {
      if (question) button.innerHTML = icon('play') + '重听片段';
      message('已停止播放。'); return;
    }
    const token = attempt;
    playing = button; button.dataset.playing = 'true';
    if (question) button.innerHTML = icon('stop') + '停止播放';
    message('正在播放，再点一次可停止。');
    try {
      const done = await player.playBuffer(() => clip.buffer);
      if (token !== attempt) return;
      if (done && question && !heard) {
        heard = true;
        for (const b of popup.querySelectorAll('[data-guess]')) b.disabled = false;
      }
      message(done ? (question && screen === 'guess' ? '请选择真人或人机。' : '') : '播放已中断，可以重听。');
    } catch (err) {
      if (token === attempt) message(err.message || '播放失败，请检查声音权限。');
    } finally {
      if (token === attempt) {
        delete button.dataset.playing; playing = null;
        if (question) button.innerHTML = icon('play') + '重听片段';
      }
    }
  }
  function start(retry) {
    if (!player.volume) return message('请关闭窗口，在耳机检查中把音量调到舒适的低音量。');
    const n = Math.min(library.player.length, library.bot.length);
    const source = retry || roles.flatMap(actor => shuffle(library[actor]).slice(0, n));
    if (!source.length) return;
    queue = shuffle(source);
    results = [];
    next();
  }
  function next() {
    heard = false;
    const clip = queue[results.length];
    page('guess', '自备录音盲测', `<div class="clip-quiz">
      <p>第 ${results.length + 1} / ${queue.length} 题</p><h3>更像真人还是人机？</h3>
      <button id="listenClip" class="listen-btn">${icon('play')}重听片段</button>
      <div class="dialog-actions">${roles.map(actor => `<button class="listen-btn" data-guess="${actor}" disabled>${actorIcon(actor)}${names[actor]}脚步</button>`).join('')}</div>
      <button id="backClips" class="quiet">返回片段列表</button></div>`);
    $('backClips').onclick = open;
    $('listenClip').onclick = () => listen(clip, $('listenClip'), true);
    for (const button of popup.querySelectorAll('[data-guess]')) button.onclick = () => {
      if (!heard || screen !== 'guess') return;
      const guess = button.dataset.guess;
      results.push({ clip, guess });
      const right = guess === clip.actor;
      page('reveal', right ? '回答正确' : '再听一遍', `<div class="clip-quiz">
        <h3 class="${right ? 'hit' : 'miss'}">你的选择 · ${names[guess]}</h3>
        <p>录音标记 · ${names[clip.actor]}脚步</p><p id="fileName"></p>
        <div class="dialog-actions"><button class="listen-btn" id="listenClip">${icon('play')}重听片段</button>
        <button id="nextClip" class="listen-btn important">${queue.length === results.length ? '查看成绩' : '下一题'}</button></div></div>`);
      $('fileName').textContent = clip.name;
      $('listenClip').onclick = () => listen(clip, $('listenClip'), true);
      $('nextClip').onclick = () => results.length === queue.length ? finish() : next();
    };
    $('listenClip').click();
  }
  function finish() {
    const errors = results.filter(r => r.guess !== r.clip.actor).map(r => r.clip);
    page('done', '录音盲测成绩', `<div class="clip-quiz"><h3 class="hit">答对 ${results.length - errors.length} / ${results.length} 题</h3>
      ${roles.map(actor => {
        const total = results.filter(r => r.clip.actor === actor).length;
        return total ? `<p>${names[actor]}辨对 ${total - errors.filter(x => x.actor === actor).length} / ${total}</p>` : '';
      }).join('')}
      <div class="dialog-actions"><button id="retryClips" class="listen-btn">只练错题</button>
        <button id="againClips" class="listen-btn important">再来一轮</button></div>
        <button id="backClips" class="quiet">返回片段列表</button>
        <button id="closeClips" class="quiet">结束练习</button></div>`);
    $('retryClips').disabled = !errors.length;
    $('retryClips').onclick = () => start(errors);
    $('againClips').onclick = () => start();
    $('backClips').onclick = open;
    $('closeClips').onclick = closeDialog;
  }
  return { open };
};
