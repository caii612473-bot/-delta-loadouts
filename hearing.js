(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const icon = name => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const C = window.HearingCore, Sound = window.HearingSound;
  const prefix = 'delta-loadouts.hearing.v1.';
  const popup = $('popup');
  if (!C?.usesActor || !Sound?.ready() || !Sound.rhythm || !window.HearingDial) {
    $('error').textContent = '音频资料加载不完整，请刷新页面或重新打开完整的离线版。';
    $('error').hidden = false;
    return;
  }
  const player = new Sound.Player();
  const dial = window.HearingDial(choose);
  const maxReports = 20;
  const settingsText = s => [C.modes[s.mode], C.usesDir(s) && s.sides + ' 方位',
    C.isDam(s) ? C.zones[s.zone]?.name || '大坝全区' : C.surfaces[s.surface] || '随机地面'].filter(Boolean).join(' · ');
  const dateFormat = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  const sample = (dir, distance, surface) => ({ dir, distance, surface, seed: 6 });
  function read(key) {
    try { return JSON.parse(localStorage.getItem(prefix + key)); }
    catch { return null; }
  }
  function write(key, value) {
    try {
      if (value == null) localStorage.removeItem(prefix + key);
      else localStorage.setItem(prefix + key, JSON.stringify(value));
      return true;
    } catch { return false; }
  }
  function getReports() {
    const source = read('history');
    return Array.isArray(source) ? source.filter(C.validReport).slice(0, maxReports) : [];
  }
  const saved = read('settings');
  // Old reports retain the original four steps and free surface selection.
  // On first visit to the new version, carry over preferences such as length.
  const settings = C.isSettings(saved) ? { ...C.defaults, ...saved } : { ...C.defaults };
  if (saved?.zone === undefined) settings.mode = C.defaults.mode;
  function applyShortcut() {
    if (!['#identity', '#dam'].includes(location.hash)) return false;
    settings.mode = location.hash === '#identity' ? 'identity' : 'all';
    settings.zone = 'dam';
    return true;
  }
  applyShortcut();
  let reports = getReports(), sessionOnly = false;
  let phase = 'setup', trial = null, report = null, selected, heard, plays;
  const preview = sample(0, 1, 'concrete');
  let example = 0;
  let active = null, ticket = 0, toastTimer;
  const current = () => phase === 'setup' ? preview : trial.queue[trial.index];
  const reviewing = () => phase === 'review';
  const inQuiz = () => phase === 'question' || reviewing();
  const options = () => trial && inQuiz() ? trial.settings : settings;
  const zeroPad = n => String(n).padStart(2, '0');
  function toast(message) {
    clearTimeout(toastTimer);
    $('toast').textContent = message;
    $('toast').hidden = false;
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3000);
  }
  function phaseOf(next) {
    phase = next;
    document.body.dataset.phase = phase;
    $('history').hidden = inQuiz();
    $('exit').hidden = !inQuiz();
    $('simulator').hidden = phase === 'report';
    $('report').hidden = phase !== 'report';
    $('configuration').hidden = phase !== 'setup';
    $('round').hidden = !inQuiz();
    $('pass').hidden = phase !== 'question';
    $('shuffle').hidden = phase !== 'setup';
    $('rhythmInfo').hidden = phase === 'question';
    $('changeGait').hidden = phase !== 'setup';
    $('otherRole').hidden = phase !== 'review';
    if (phase === 'question') {
      $('beats').replaceChildren(); $('rhythmCaption').textContent = ''; $('rhythmCaption').removeAttribute('title');
      $('otherRole').replaceChildren(); $('truthText').textContent = '';
    }
    const s = phase === 'report' ? report?.settings || settings : options();
    $('mapTitle').textContent = C.isDam(s) ? '零号大坝' : '通用练习';
    document.body.dataset.mode = s.mode;
    document.querySelector('.listen-head p').textContent = {
      setup: '戴好立体声耳机，先调低设备音量。点击方位和距离即可试听。',
      question: s.mode === 'identity' ? '方位和远近固定，听完后判断更像真人还是人机。' : '以屏幕上方为正前方，按听到的脚步选择答案。',
      review: C.usesActor(s) ? '点「对比」试听相同位置的另一类脚步，留意步频和轻重变化。' : '绿色为正确位置，红色为选错的位置。可以分别试听对照。',
      report: '在逐题回顾中重听题目，对照自己的选择。'
    }[phase];
  }
  function syncAudio() {
    const live = !!active;
    document.body.classList.toggle('is-playing', live);
    $('helmet').classList.toggle('turned', !!active?.turn);
    $('orientation').hidden = !active?.turn;
    const label = live ? '停止播放' : phase === 'setup' ? '试听脚步' : reviewing() ? '重听本题' : '重听脚步';
    $('listen').innerHTML = icon(live ? 'stop' : 'play') + label;
    $('helmet').setAttribute('aria-label', label);
    $('playingText').textContent = active?.message || '';
    $('turnPlay').hidden = !C.usesDir(options());
    for (const button of $$('[data-playing]')) button.removeAttribute('data-playing');
    if (active?.button) active.button.dataset.playing = 'true';
    if (reviewing() && C.usesActor(options())) {
      const q = current();
      const actor = active?.actor || q.actor;
      showRhythm({ ...q, actor });
      const prefix = actor === q.actor ? '本题' : '对比';
      $('questionHint').textContent = prefix + ' · ' + C.actors[actor] + '　' + Sound.rhythm(actor, q.seed).cue;
    }
    $('stopReport').hidden = !(live && phase === 'report');
  }
  function stop() {
    ticket++;
    active = null;
    player.stop();
    syncAudio();
    if (phase === 'question') updateAction();
  }
  async function play(spec, button, message, counts = false) {
    const turn = spec.turn || 0;
    stop();
    const myTicket = ticket;
    $('error').hidden = true;
    active = { button, message, turn, actor: spec.actor };
    syncAudio();
    const shouldCount = counts && phase === 'question';
    if (shouldCount) {
      plays++;
      $('replayCount').textContent = '已播放 ' + plays + ' 次';
      updateAction();
    }
    try {
      const finished = await player.play(spec);
      if (myTicket !== ticket) return;
      if (shouldCount && finished) heard = true;
      if (!finished && phase === 'question') toast('播放已中断，点「重听脚步」继续。');
    } catch (err) {
      if (myTicket !== ticket) return;
      if (shouldCount) plays--;
      const message = err.message && /[\u4e00-\u9fa5]/.test(err.message) ? err.message : '暂时无法播放。请检查浏览器声音权限，然后点重听。';
      $('error').hidden = false; $('error').textContent = message; toast(message);
    } finally {
      if (myTicket === ticket) {
        active = null;
        syncAudio();
        if (phase === 'question') {
          $('replayCount').textContent = '已播放 ' + plays + ' 次';
          updateAction();
        }
      }
    }
  }
  function original(turn = 0) {
    if (phase === 'report') return;
    const button = turn ? $('turnPlay') : $('listen');
    const label = turn ? '右转 30° 试听中' : phase === 'setup' ? '正在试听' : '正在播放脚步';
    play({ ...current(), turn }, button, label, true);
  }
  $('listen').onclick = $('helmet').onclick = () => active ? stop() : original();
  $('turnPlay').onclick = () => active?.turn ? stop() : original(30);
  function checkEar(channel) {
    const button = channel ? $('rightCheck') : $('leftCheck');
    if (active?.button === button) return stop();
    play({ ...sample(0, 1, 'concrete'), channel }, button, (channel ? '右' : '左') + '声道试听中');
  }
  $('leftCheck').onclick = () => checkEar(0);
  $('rightCheck').onclick = () => checkEar(1);
  $('volume').oninput = () => {
    const v = Number($('volume').value);
    player.setVolume(v);
    $('volumeValue').textContent = v + '%';
    $('volume').style.setProperty('--level', v + '%');
    $('volume').setAttribute('aria-valuetext', v + '%');
    if (v === 0) stop();
    else $('error').hidden = true;
    updateAction();
  };
  function showGround(q) {
    $('zoneName').hidden = !q.zone;
    $('zoneName').textContent = C.zones[q.zone]?.name || '';
    $('ground').textContent = C.surfaces[q.surface];
  }
  function showRhythm(q) {
    const { starts, weights, label, cue } = Sound.rhythm(q.actor, q.seed);
    $('rhythmCaption').textContent = C.actors[q.actor] + ' · ' + label;
    $('rhythmCaption').title = cue;
    $('beats').innerHTML = starts.map((v, i) =>
      `<i style="left:${(100 * v / starts.at(-1)).toFixed(1)}%;height:${Math.round(weights[i] * 13)}px"></i>`).join('');
  }
  function previewDial() {
    $('phaseText').textContent = '自由试听';
    $('phaseDetail').textContent = settings.mode === 'identity' ? '辨人机' :
      [C.usesDir(settings) && C.directions[preview.dir], C.usesDist(settings) && C.distances[preview.distance]].filter(Boolean).join(' · ');
    showGround(preview);
    if (C.usesActor(settings)) showRhythm(preview);
    dial.update(settings, preview);
  }
  for (const [key, zone] of Object.entries(C.zones)) {
    $('zoneList').append(new Option(zone.name + ' · ' + zone.place + ' / ' + C.surfaces[zone.surface], key));
  }
  function configure() {
    const s = settings;
    const dam = C.isDam(s), actor = C.usesActor(s);
    document.body.dataset.mode = s.mode;
    $('mapTitle').textContent = dam ? '零号大坝' : '通用练习';
    if (!C.usesDir(s) || !C.choices(s.sides).includes(preview.dir)) preview.dir = 0;
    if (!C.usesDist(s)) preview.distance = 1;
    if (actor) {
      preview.actor ??= 'player'; preview.seed = example;
    } else {
      delete preview.actor; preview.seed = 6;
    }
    if (dam) {
      preview.zone = s.zone === 'dam' ? preview.zone || 'admin' : s.zone;
      preview.surface = C.zones[preview.zone].surface;
    } else {
      delete preview.zone;
      if (s.surface !== 'random') preview.surface = s.surface;
    }
    $('zone').value = s.zone;
    $('surface').value = s.surface;
    $('surfaceOption').hidden = dam;
    $('positionMode').setAttribute('aria-pressed', !actor);
    $('positionModes').hidden = actor;
    $('sideOption').hidden = !C.usesDir(s);
    $('shuffle').hidden = dam ? s.zone !== 'dam' : s.surface !== 'random';
    $('shuffle').title = dam ? '换一个区域试听' : '换一种地面试听';
    $('shuffle').setAttribute('aria-label', $('shuffle').title);
    for (const field of ['mode', 'sides', 'count']) {
      for (const btn of $$('#configuration [data-' + field + ']')) {
        btn.setAttribute('aria-pressed', String(s[field]) === btn.dataset[field]);
      }
    }
    $('rule').textContent = {
      all: '判断真人或人机，再选方向和远近。三项全对才得分。',
      identity: '声源固定在正前方中距，只需判断真人或人机。',
      both: '方向和距离都选对，才算答对一题。',
      dir: '距离固定为中距，只需判断脚步方向。',
      distance: '脚步固定在正前方，只需判断远近。'
    }[s.mode];
    const target = { both: '方位和距离', dir: '方位', distance: '距离' }[s.mode];
    document.querySelector('.listen-head p').textContent = '戴好立体声耳机，调低音量。' +
      (actor ? '点真人和人机，对比模拟脚步。' : '点击' + target + '即可试听。');
    previewDial(); syncAudio(); updateAction();
  }
  function updateSetting(key, value) {
    if (phase !== 'setup') return;
    stop();
    settings[key] = value;
    if (['mode', 'zone'].includes(key) && ['#identity', '#dam'].includes(location.hash)) {
      try { window.history.replaceState(null, '', location.href.split('#')[0]); } catch { /* file URL */ }
    }
    write('settings', settings);
    configure();
  }
  for (const field of ['mode', 'sides', 'count']) {
    for (const btn of $$('#configuration [data-' + field + ']')) {
      btn.onclick = () => updateSetting(field, field === 'mode' ? btn.dataset.mode : Number(btn.dataset[field]));
    }
  }
  $('positionMode').onclick = () => { if (C.usesActor(settings)) updateSetting('mode', 'both'); };
  $('zone').onchange = () => updateSetting('zone', $('zone').value);
  $('surface').onchange = () => updateSetting('surface', $('surface').value);
  $('shuffle').onclick = () => {
    if (C.isDam(settings)) {
      const names = Object.keys(C.zones);
      preview.zone = names[(names.indexOf(preview.zone) + 1) % names.length];
      preview.surface = C.zones[preview.zone].surface;
    } else {
      const names = Sound.names;
      preview.surface = names[(names.indexOf(preview.surface) + 1) % names.length];
    }
    previewDial(); original();
  };
  $('changeGait').onclick = () => {
    example = (example + 1) % 60000;
    preview.seed = example; previewDial(); original();
  };
  function choose(key, value) {
    if (!['setup', 'question'].includes(phase)) return;
    const s = options();
    if (key === 'dir' && (!C.usesDir(s) || !C.choices(s.sides).includes(value))) return;
    if (key === 'distance' && (!C.usesDist(s) || ![0, 1, 2].includes(value))) return;
    if (key === 'actor' && (!C.usesActor(s) || !Object.hasOwn(C.actors, value))) return;
    if (phase === 'setup') {
      preview[key] = value;
      previewDial(); original();
    } else {
      selected[key] = value;
      dial.update(s, selected);
      updateSelection(); updateAction();
    }
  }
  function setAction(label, symbol, disabled = false) {
    $('primary').disabled = disabled;
    $('primary').innerHTML = icon(symbol) + '<span>' + label + '</span>';
  }
  function updateAction() {
    if (phase === 'setup') {
      setAction('开始测试', 'play', !player.volume);
      $('quickStart').disabled = !player.volume;
    } else if (phase === 'question') {
      setAction('确认作答', 'check', !heard || !C.validChoice(options(), selected));
      $('pass').disabled = !heard;
      if (!heard) {
        $('questionHint').textContent = active ? '听完脚步后提交，可以多次重听。' :
          '请点「重听脚步」完整听一次。';
      } else if (C.usesActor(options()) && !selected.actor) {
        $('questionHint').textContent = '听听停顿前后的步频和每一步的轻重，选择真人或人机。';
      } else if (options().mode === 'identity') {
        $('questionHint').textContent = '可重听确认。提交后可以对比另一种脚步。';
      } else {
        $('questionHint').textContent = C.usesDir(options()) ? '可模拟向右转头 30° 重听，答案仍按原朝向选择。' :
          '声源始终在正前方，本轮请保持相同音量。';
      }
    } else if (reviewing()) {
      const last = trial.rows.length === trial.queue.length;
      setAction(last ? '查看成绩' : '下一题', 'arrow');
    }
  }
  function updateSelection() {
    const s = options();
    const value = [C.usesActor(s) && (C.actors[selected.actor] || '选身份'),
      C.usesDir(s) && (C.directions[selected.dir] || '选方向'),
      C.usesDist(s) && (C.distances[selected.distance] || '选距离')].filter(Boolean).join(' · ');
    $('answerText').textContent = value;
    if (phase === 'question') $('announce').textContent = '当前选择 ' + value;
  }
  function progress() {
    const s = options();
    $('modeLabel').textContent = trial.retry ? '错题重练' : C.modes[s.mode];
    $('progressLabel').textContent = `第 ${trial.index + 1} / ${trial.queue.length} 题`;
    $('progress').innerHTML = trial.queue.map((_, i) => {
      const row = trial.rows[i];
      const color = row ? (C.mark(s, row).correct ? 'hit' : 'miss') : i === trial.index ? 'now' : '';
      return `<i class="${color}"></i>`;
    }).join('');
    const { correct } = C.summary(s, trial.rows);
    $('correctCount').textContent = '已答对 ' + correct + ' 题';
    $('replayCount').textContent = '已播放 ' + plays + ' 次';
  }
  function showArea(id) {
    const el = $(id);
    el.focus({ preventScroll: true });
    const box = el.getBoundingClientRect();
    if (matchMedia('(max-width: 850px)').matches || box.top < 0 || (id === 'simulator' && box.bottom > innerHeight)) {
      el.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }
  function loadQuestion() {
    stop();
    phaseOf('question');
    const s = options();
    selected = C.blank(s);
    heard = false; plays = 0;
    trial.index = trial.rows.length;
    showGround(current());
    $('phaseText').textContent = trial.retry ? '错题重练' : '测试中';
    $('phaseDetail').textContent = `${zeroPad(trial.index + 1)} / ${zeroPad(trial.queue.length)}`;
    $('rightAnswer').hidden = true; $('hearChoice').hidden = true;
    $('yourAnswer').className = ''; $('questionTitle').className = '';
    $('questionTitle').textContent = {
      all: '谁的脚步？从哪里传来？', identity: '更像真人还是人机？',
      both: '脚步从哪里传来？', dir: '脚步在哪个方向？', distance: '脚步离你有多远？'
    }[s.mode];
    updateSelection(); progress(); dial.update(s, selected); updateAction();
    showArea('simulator');
    original();
  }
  function start(config = settings, mistakes = null) {
    if (!player.volume) return toast('音量为零，请调到舒适的低音量。');
    const queue = mistakes || C.questions(config);
    if (!queue.length) return;
    stop();
    $('controlsPanel').appendChild($('monitor'));
    trial = { settings: { ...config }, queue, rows: [], index: 0, retry: !!mistakes };
    loadQuestion();
  }
  function feedback(s, row) {
    const result = C.mark(s, row), q = row.question;
    if (row.answer == null) return '本题已跳过';
    if (result.correct) return '回答正确';
    if (result.actor === false) return '把' + C.actors[q.actor] + '听成了' + C.actors[row.answer.actor];
    if (result.dir === false && result.distance === false) return '方向和距离都有偏差';
    if (result.dir === false) return result.distance ? '距离正确，方向有偏差' : '方向有偏差';
    const error = row.answer.distance > q.distance ? '听远了' : '听近了';
    return (result.dir ? '方向正确，' : '') + error;
  }
  function submit(skip = false) {
    if (phase !== 'question' || !heard || (!skip && !C.validChoice(options(), selected))) return;
    stop();
    const s = options();
    const row = { question: current(), answer: skip ? null : { ...selected } };
    trial.rows.push(row);
    phaseOf('review');
    const result = C.mark(s, row);
    $('phaseText').textContent = result.correct ? '回答正确' : skip ? '已跳过' : '对照答案';
    $('questionTitle').textContent = feedback(s, row);
    $('questionTitle').className = result.correct ? 'hit' : 'miss';
    if (C.usesActor(s)) {
      const q = row.question;
      $('otherRole').innerHTML = icon('swap') + '对比' + C.actors[C.opposite(q.actor)];
    } else {
      $('questionHint').textContent = result.correct ? '可以重听脚步，记住这个位置的声音。' :
        skip ? '听一遍正确位置，再继续练习。' : '点下方的扬声器，对照你的选择和正确位置。';
    }
    $('answerText').textContent = C.describe(s, row.answer);
    $('yourAnswer').className = result.correct ? 'hit' : 'miss';
    $('rightAnswer').hidden = false;
    $('truthText').textContent = C.describe(s, row.question);
    $('hearChoice').hidden = !row.answer || result.correct;
    dial.update(s, row.answer || C.blank(s), row.question);
    progress(); updateAction(); syncAudio();
    $('announce').textContent = feedback(s, row) + '，正确答案为' + C.describe(s, row.question);
  }
  function compareRole(question, button) {
    if (active?.button === button) return stop();
    const actor = C.opposite(question.actor);
    play({ ...question, actor }, button, '同位置对比' + C.actors[actor] + '脚步');
  }
  $('otherRole').onclick = () => compareRole(current(), $('otherRole'));
  $('hearChoice').onclick = () => {
    if (active?.button === $('hearChoice')) return stop();
    const row = trial.rows.at(-1);
    if (row.answer) play({ ...row.question, ...row.answer }, $('hearChoice'), '正在试听你的选择');
  };
  $('hearTruth').onclick = () => active?.button === $('hearTruth') ? stop() : play(current(), $('hearTruth'), '正在重听本题');
  $('pass').onclick = () => submit(true);
  function primaryAction() {
    if ($('primary').disabled) return;
    if (phase === 'setup') start();
    else if (phase === 'question') submit();
    else if (reviewing()) {
      if (trial.rows.length === trial.queue.length) finish();
      else loadQuestion();
    }
  }
  $('primary').onclick = $('quickStart').onclick = primaryAction;

  function finish() {
    stop();
    const record = { time: Date.now(), settings: { ...trial.settings }, retry: trial.retry, rows: trial.rows };
    if (!sessionOnly) reports = getReports();
    reports = [record, ...reports].slice(0, maxReports);
    sessionOnly = !write('history', reports);
    if (sessionOnly) toast('浏览器未能保存成绩，本次打开期间仍可回顾。');
    showReport(record);
  }
  function showReport(record) {
    stop();
    trial = null; report = record;
    phaseOf('report');
    const s = report.settings, stats = C.summary(s, report.rows);
    $('scoreRing').style.setProperty('--score', stats.rate + '%');
    $('score').textContent = stats.rate + '%';
    $('reportTitle').textContent = record.retry ? '错题重练成绩' : '测试成绩';
    $('resultMeta').textContent = settingsText(s) + ' · ' + dateFormat.format(record.time);
    const stat = (label, value) => `<div><span>${label}</span><b>${value}<small> / ${stats.total}</small></b></div>`;
    const split = (C.usesActor(s) ? stat('身份正确', stats.actor) : '') +
      (C.usesDir(s) && C.usesDist(s) ? stat('方向正确', stats.dir) + stat('远近正确', stats.distance) : '');
    $('metrics').innerHTML = stat('答对题数', stats.correct) + split + stat('跳过', stats.skipped);
    $('actorStats').hidden = !C.usesActor(s);
    if (C.usesActor(s)) {
      $('actorStats').innerHTML = Object.entries(C.actors).map(([actor, name]) => {
        const group = report.rows.filter(r => r.question.actor === actor);
        if (!group.length) return '';
        const right = group.filter(r => r.answer?.actor === actor).length;
        const other = C.actors[C.opposite(actor)];
        const wrong = group.filter(r => r.answer?.actor === C.opposite(actor)).length;
        return `<div><b>${name}辨对 ${right} / ${group.length}</b><span>听成${other} ${wrong} 次</span></div>`;
      }).join('');
    }
    $('retry').disabled = stats.total === stats.correct;
    $('retry').textContent = stats.total === stats.correct ? '本轮全对' : `只练错题（${stats.total - stats.correct}）`;
    $('wrongOnly').checked = false;
    $('wrongOnly').disabled = stats.total === stats.correct;
    $('recommendation').textContent = coaching(record, stats);
    $('reportSound').appendChild($('monitor'));
    renderResponses(); syncAudio(); showArea('report');
  }
  function coaching({ settings: s, rows }, stats) {
    if (stats.total === stats.correct) return '本轮全部答对。可以换个区域，试试不同的地面和回声。';
    if (stats.skipped === stats.total) return '先重听下方的题目，熟悉声音后再试一轮。';
    if (C.usesActor(s) && stats.actor + stats.skipped < stats.total) {
      const mistakes = rows.filter(r => r.answer && r.answer.actor !== r.question.actor);
      const locations = new Map();
      for (const { question } of mistakes) {
        const zone = C.zoneName(question);
        locations.set(zone, (locations.get(zone) || 0) + 1);
      }
      const [name, count] = [...locations.entries()].sort((a, b) => b[1] - a[1])[0];
      return `${name}有 ${count} 题认错了身份。对比同位置的另一类脚步，留意停顿前后的节奏和落脚轻重。`;
    }
    let frontBack = 0, tooNear = 0, tooFar = 0;
    for (const { question: q, answer: a } of rows) {
      if (!a) continue;
      if (q.dir !== a.dir && (q.dir + a.dir) % 8 === 4) frontBack++;
      if (a.distance < q.distance) tooNear++;
      if (a.distance > q.distance) tooFar++;
    }
    if (C.usesDir(s) && frontBack && frontBack >= Math.max(tooNear, tooFar)) {
      return `有 ${frontBack} 题混淆了前后。下次试试「转头重听」，留意声音偏向哪只耳朵。`;
    }
    if (tooNear || tooFar) {
      const bias = tooNear === tooFar ? '有几次距离判断出现偏差。' :
        `有 ${Math.max(tooNear, tooFar)} 题把脚步听${tooNear > tooFar ? '近' : '远'}了。`;
      return bias + '保持音量不变，对照同一组脚步的响度和清晰度。';
    }
    return '对照同一组脚步在两个方位的声音。也可以先练 4 方位，再试 8 方位。';
  }
  function renderResponses() {
    const s = report.settings;
    const rows = report.rows.map((row, i) => {
      const result = C.mark(s, row);
      if ($('wrongOnly').checked && result.correct) return '';
      const desc = C.describe(s, row.question), chosen = C.describe(s, row.answer);
      const control = (type, label) => `<button class="listen-btn small" data-row="${i}" data-type="${type}" aria-label="第 ${i + 1} 题，试听${label}">${icon('sound')}${label}</button>`;
      const comparison = C.usesActor(s) ? control('compare', '对比' + C.actors[C.opposite(row.question.actor)]) : '';
      const cue = C.usesActor(s) ? Sound.rhythm(row.question.actor, row.question.seed) : null;
      const showMine = row.answer && !result.correct && (result.dir === false || result.distance === false);
      return `<div class="response ${result.correct ? 'hit' : 'miss'} ${cue ? 'identity-review' : ''}">
        <span class="response-id">${zeroPad(i + 1)}${icon(result.correct ? 'check' : 'close')}</span>
        <span class="response-ground">${C.zoneName(row.question)}</span>
        <span class="response-answer"><small>你的选择</small><strong>${chosen}</strong></span>
        <span class="response-truth"><small>正确答案</small><strong>${desc}</strong></span>
        ${cue ? `<span class="response-cue">${cue.label} · ${cue.cue}</span>` : ''}
        <div>${showMine ? control('answer', '我的选择') : ''}${comparison}${control('question', '本题')}</div></div>`;
    });
    $('responses').innerHTML = rows.join('');
  }
  $('responses').onclick = event => {
    const btn = event.target.closest('[data-row]');
    if (!btn) return;
    if (active?.button === btn) return stop();
    const row = report.rows[Number(btn.dataset.row)];
    if (btn.dataset.type === 'compare') return compareRole(row.question, btn);
    const mine = btn.dataset.type === 'answer';
    play(mine ? { ...row.question, ...row.answer } : row.question, btn, mine ? '正在试听你的选择' : '正在重听本题');
  };
  $('stopReport').onclick = stop;
  $('wrongOnly').onchange = () => { stop(); renderResponses(); };
  $('again').onclick = () => start(report.settings);
  $('retry').onclick = () => start(report.settings, C.retry(report));
  function toSetup() {
    stop();
    trial = report = null;
    phaseOf('setup');
    $('controlsPanel').appendChild($('monitor'));
    configure();
    $('simulator').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  $('settings').onclick = toSetup;
  // A same-tab link can replace just the hash without reloading this page.
  // A running round keeps its own settings until the user chooses to leave it.
  window.addEventListener('hashchange', () => {
    if (!applyShortcut()) return;
    if (inQuiz()) {
      toast('返回设置后将切换到大坝' + C.modes[settings.mode] + '。');
      return;
    }
    if (popup.open) popup.close();
    toSetup();
  });

  function openDialog(title, html) {
    stop();
    $('dialogTitle').textContent = title;
    $('dialogText').innerHTML = html;
    if (!popup.open) popup.showModal();
    popup.scrollTop = 0;
  }
  function closeDialog() { popup.close(); }
  $('dismiss').onclick = closeDialog;
  if (window.HearingClips) {
    const clips = window.HearingClips({ popup, openDialog, closeDialog, player, icon, stop });
    $('recordings').onclick = clips.open;
  } else $('recordings').hidden = true;
  popup.addEventListener('click', e => {
    if (e.target !== popup) return;
    const box = popup.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) closeDialog();
  });
  $('exit').onclick = () => {
    openDialog('退出这轮测试？', `<p>本轮尚未完成，退出后不会保留这轮的作答。已保存的成绩不受影响。</p>
      <div class="dialog-actions"><button class="listen-btn" id="abandon">退出本轮</button><button class="listen-btn important" id="continue">继续测试</button></div>`);
    $('continue').onclick = closeDialog;
    $('abandon').onclick = () => { closeDialog(); toSetup(); };
  };
  function history() {
    if (!sessionOnly) reports = getReports();
    const rows = reports.map((r, i) => {
      const stats = C.summary(r.settings, r.rows);
      return `<button data-report="${i}" class="history-row"><span><b>${r.retry ? '错题重练 · ' : ''}${settingsText(r.settings)}</b>
        <small>${dateFormat.format(r.time)} · 答对 ${stats.correct} / ${stats.total} 题</small></span>
        <strong>${stats.rate}%</strong>${icon('right')}</button>`;
    });
    openDialog('成绩记录', reports.length ? `<p>${sessionOnly ? '浏览器存储不可用，本次打开期间可查看记录。' :
      '最近 20 轮成绩保存在当前浏览器，点击记录可回顾每一题。'}</p><div class="history-rows">${rows.join('')}</div>
      <button id="clearHistory" class="quiet">${icon('trash')}清空成绩记录</button>` :
      '<p class="blank-history">还没有完成的测试。答完一轮并查看成绩后，记录会出现在这里。</p>');
    for (const button of $$('#popup [data-report]')) button.onclick = () => {
      closeDialog(); showReport(reports[Number(button.dataset.report)]);
    };
    if ($('clearHistory')) $('clearHistory').onclick = () => {
      openDialog('清空成绩记录？', `<p>将移除本浏览器保存的所有听力测试成绩，无法撤销。</p>
        <div class="dialog-actions"><button class="listen-btn" id="backHistory">取消</button>
        <button id="confirmClear" class="listen-btn important">确认清空</button></div>`);
      $('backHistory').onclick = history;
      $('confirmClear').onclick = () => {
        const result = write('history', null);
        if (result || sessionOnly) reports = [];
        closeDialog();
        if (phase === 'report' && !reports.length) toSetup();
        toast(result ? '成绩记录已清空' : '浏览器存储不可用，无法清除已保存的成绩。');
      };
    };
  }
  $('history').onclick = history;
  $('help').onclick = () => openDialog('测试说明', `<div class="guide">
    <ol class="steps">
      <li><strong>戴好立体声耳机</strong><p>先调低设备音量，再分别试听左右声道。两边同时听到单边测试声时，请检查设备是否开启单声道混音。测试中如有不适，请停止播放。</p></li>
      <li><strong>在同一点位对照两种脚步</strong><p>选择零号大坝的一个区域，反复点击「真人脚步」和「人机脚步」。短线之间的间隔表示步频，高度表示落脚轻重。点「换一组」切换节奏。</p></li>
      <li><strong>听停顿前后有什么变化</strong><p>这里把变速、轻重变化和跳落编为真人示例，把重复步频和停下后等速起步编为人机示例。两类都有停顿。实战中两者可能很像，不能单凭脚步确认。可用「自备录音盲测」练自己标记过的片段。</p></li>
      <li><strong>选择练习内容</strong><p>「辨人机」固定在正前方中距。综合训练需同时选对身份、方向和远近。「练位置」可以单练方向或距离。近、中、远是三档模拟距离。转头重听模拟向右转 30°，仍按屏幕上方为正前方作答。</p></li>
      <li><strong>对照和重练</strong><p>答题后，绿色标出正确答案，红色标出错误选择。点「对比」只切换身份，位置和地面不变。跳过按答错计。最后点「查看成绩」保存本轮记录，还能只练错题。</p></li>
    </ol>
    <p class="note">键盘用 F / G 选真人或人机，Q W E、A D、Z X C 选方位，1 / 2 / 3 选距离。空格播放或停止，回车提交或下一题，Esc 停止播放。聚焦在按钮上时保留按钮原有键盘操作。</p>
    <button class="quiet" id="showSources">声音来源与说明 ${icon('right')}</button></div>`);
  $('dialogText').addEventListener('click', e => { if (e.target.closest('#showSources')) credits(); });
  function credits() {
    const link = (href, name) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${name} ${icon('ext')}</a>`;
    openDialog('声音来源与说明', `<div class="guide credits">
      <p>为三角洲行动玩家设计的独立练习。网页使用通用脚步素材，无需麦克风，不上传自备片段或作答记录。练习成绩不能用于听力诊断。</p>
      <h3>大坝与脚步身份</h3>
      <p>地名参照${link('https://www.playdeltaforce.com/act/mapswiki/', '官方地图')}。材质、回声和步态均为自主设计的练习情景，未采集游戏音轨或测量地图声场。身份题按题目预设评分，无法鉴定实战录音。步频和动作线索参考${link('https://sjzwiki.com/game/sound-mechanics', '玩家社区声音指南')}，实际效果随版本和操作变化。</p>
      <h3>脚步与衣料</h3>
      <p>混合自 Kenney 的 ${link('https://kenney.nl/assets/impact-sounds', 'Impact Sounds')} 和 ${link('https://kenney.nl/assets/rpg-audio', 'RPG Audio')}，采用 CC0 授权。</p>
      <h3>双耳空间处理</h3>
      <p>水平面双耳脉冲响应来自 Bill Gardner 和 Keith Martin 的 ${link('https://sound.media.mit.edu/resources/KEMAR.html', 'MIT KEMAR')} 测量数据，© 1994 MIT Media Laboratory。实际辨位效果因耳机、设备设置和个人差异而异。</p>
      <h3>音量和距离</h3>
      <p>通过响度、频谱和反射声模拟远近。音量百分比表示页面的播放增益，无法换算成耳边声压或游戏中的米数。${link('https://www.who.int/zh/news-room/questions-and-answers/item/deafness-and-hearing-loss-safe-listening', '安全听声建议')}</p>
    </div>`);
  }
  $('credits').onclick = credits;
  document.addEventListener('keydown', e => {
    if (popup.open || e.repeat || e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Escape') { stop(); return; }
    if (phase === 'report' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const dir = dial.keys.indexOf(e.key.toUpperCase());
    if (dir >= 0) { e.preventDefault(); choose('dir', dir); return; }
    if (/^[fg]$/i.test(e.key) && C.usesActor(options())) {
      e.preventDefault(); choose('actor', e.key.toLowerCase() === 'f' ? 'player' : 'bot'); return;
    }
    if (/^[123]$/.test(e.key)) { e.preventDefault(); choose('distance', Number(e.key) - 1); return; }
    if (e.target.closest('button,a')) return;
    if (e.code === 'Space') { e.preventDefault(); $('listen').click(); }
    if (e.key === 'Enter' && inQuiz()) { e.preventDefault(); primaryAction(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  window.addEventListener('pagehide', stop);
  $('volume').value = '35'; $('volume').oninput();
  phaseOf('setup'); configure();
})();
