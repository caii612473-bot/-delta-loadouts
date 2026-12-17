(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const icon = name => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const C = window.HearingCore, Sound = window.HearingSound;
  const prefix = 'delta-loadouts.hearing.v1.';
  const popup = $('popup');
  if (!C || !Sound?.ready() || !window.HearingDial) {
    $('error').textContent = '音频资料加载不完整，请刷新页面或重新打开完整的离线版。';
    $('error').hidden = false;
    return;
  }
  const player = new Sound.Player();
  const dial = window.HearingDial(choose);
  const maxReports = 20;
  const settingsText = s => [C.modes[s.mode], C.usesDir(s) && s.sides + ' 方位',
    C.surfaces[s.surface] || '随机地面'].filter(Boolean).join(' · ');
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
  let settings = { ...(C.isSettings(saved) ? saved : C.defaults) };
  let reports = getReports(), sessionOnly = false;
  let phase = 'setup', trial = null, report = null, selected, heard, plays;
  let preview = sample(0, 1, C.surfaces[settings.surface] ? settings.surface : 'concrete');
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
    $('shuffle').hidden = phase !== 'setup' || settings.surface !== 'random';
    document.querySelector('.listen-head p').textContent = {
      setup: '戴好立体声耳机，先调低设备音量。点击方位和距离即可试听。',
      question: '以屏幕上方为正前方，按听到的脚步选择答案。',
      review: '绿色为正确位置，红色为选错的位置。可以分别试听对照。',
      report: '在逐题回顾中重听原声，对照自己的选择。'
    }[phase];
  }
  function syncAudio() {
    const live = !!active;
    document.body.classList.toggle('is-playing', live);
    $('helmet').classList.toggle('turned', !!active?.turn);
    $('orientation').hidden = !active?.turn;
    const label = live ? '停止播放' : phase === 'setup' ? '试听脚步' : reviewing() ? '重听原声' : '重听脚步';
    $('listen').innerHTML = icon(live ? 'stop' : 'play') + label;
    $('helmet').setAttribute('aria-label', label);
    $('playingText').textContent = active?.message || '';
    $('turnPlay').hidden = !C.usesDir(options());
    for (const button of $$('[data-playing]')) button.removeAttribute('data-playing');
    if (active?.button) active.button.dataset.playing = 'true';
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
    active = { button, message, turn };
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
  function previewDial() {
    $('phaseText').textContent = '自由试听';
    $('phaseDetail').textContent = C.describe(settings, preview);
    $('ground').textContent = C.surfaces[preview.surface];
    dial.update(settings, preview);
  }
  function configure() {
    const s = settings;
    if (!C.usesDir(s) || !C.choices(s.sides).includes(preview.dir)) preview.dir = 0;
    if (!C.usesDist(s)) preview.distance = 1;
    if (s.surface !== 'random') preview.surface = s.surface;
    $('surface').value = s.surface;
    $('sideOption').hidden = !C.usesDir(s);
    $('shuffle').hidden = s.surface !== 'random';
    for (const field of ['mode', 'sides', 'count']) {
      for (const btn of $$('#configuration [data-' + field + ']')) {
        btn.setAttribute('aria-pressed', String(s[field]) === btn.dataset[field]);
      }
    }
    $('rule').textContent = {
      both: '方向和距离都选对，才算答对一题。',
      dir: '距离固定为中距，只需判断脚步方向。',
      distance: '脚步固定在正前方，只需判断远近。'
    }[s.mode];
    const target = { both: '方位和距离', dir: '方位', distance: '距离' }[s.mode];
    document.querySelector('.listen-head p').textContent = '戴好立体声耳机，先调低设备音量。点击' + target + '即可试听。';
    previewDial(); syncAudio(); updateAction();
  }
  function updateSetting(key, value) {
    if (phase !== 'setup') return;
    stop();
    settings[key] = value;
    write('settings', settings);
    configure();
  }
  for (const field of ['mode', 'sides', 'count']) {
    for (const btn of $$('#configuration [data-' + field + ']')) {
      btn.onclick = () => updateSetting(field, field === 'mode' ? btn.dataset.mode : Number(btn.dataset[field]));
    }
  }
  $('surface').onchange = () => updateSetting('surface', $('surface').value);
  $('shuffle').onclick = () => {
    const names = Sound.names;
    preview.surface = names[(names.indexOf(preview.surface) + 1) % names.length];
    previewDial(); original();
  };
  function choose(key, value) {
    if (!['setup', 'question'].includes(phase)) return;
    const s = options();
    if (key === 'dir' && (!C.usesDir(s) || !C.choices(s.sides).includes(value))) return;
    if (key === 'distance' && (!C.usesDist(s) || ![0, 1, 2].includes(value))) return;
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
    const value = [C.usesDir(s) && (C.directions[selected.dir] || '选方向'),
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
    $('ground').textContent = C.surfaces[current().surface];
    $('phaseText').textContent = trial.retry ? '错题重练' : '测试中';
    $('phaseDetail').textContent = `${zeroPad(trial.index + 1)} / ${zeroPad(trial.queue.length)}`;
    $('rightAnswer').hidden = true; $('hearChoice').hidden = true;
    $('yourAnswer').className = ''; $('questionTitle').className = '';
    $('questionTitle').textContent = {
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
    $('questionHint').textContent = result.correct ? '可以重听脚步，记住这个位置的声音。' :
      skip ? '听一遍正确位置，再继续练习。' : '点下方的扬声器，对照你的选择和正确位置。';
    $('answerText').textContent = C.describe(s, row.answer);
    $('yourAnswer').className = result.correct ? 'hit' : 'miss';
    $('rightAnswer').hidden = false;
    $('truthText').textContent = C.describe(s, row.question);
    $('hearChoice').hidden = !row.answer || result.correct;
    dial.update(s, row.answer || C.blank(s), row.question);
    progress(); updateAction(); syncAudio();
    $('announce').textContent = feedback(s, row) + '，正确位置为' + C.describe(s, row.question);
  }
  $('hearChoice').onclick = () => {
    if (active?.button === $('hearChoice')) return stop();
    const row = trial.rows.at(-1);
    if (row.answer) play({ ...row.question, ...row.answer }, $('hearChoice'), '正在试听你的选择');
  };
  $('hearTruth').onclick = () => active?.button === $('hearTruth') ? stop() : play(current(), $('hearTruth'), '正在试听正确位置');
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
    phaseOf('report');
    trial = null; report = record;
    const s = report.settings, stats = C.summary(s, report.rows);
    $('scoreRing').style.setProperty('--score', stats.rate + '%');
    $('score').textContent = stats.rate + '%';
    $('reportTitle').textContent = record.retry ? '错题重练成绩' : '测试成绩';
    $('resultMeta').textContent = settingsText(s) + ' · ' + dateFormat.format(record.time);
    const stat = (label, value) => `<div><span>${label}</span><b>${value}<small> / ${stats.total}</small></b></div>`;
    const split = s.mode === 'both' ? stat('方向正确', stats.dir) + stat('远近正确', stats.distance) : '';
    $('metrics').innerHTML = stat('答对题数', stats.correct) + split + stat('跳过', stats.skipped);
    $('retry').disabled = stats.total === stats.correct;
    $('retry').textContent = stats.total === stats.correct ? '本轮全对' : `只练错题（${stats.total - stats.correct}）`;
    $('wrongOnly').checked = false;
    $('wrongOnly').disabled = stats.total === stats.correct;
    $('recommendation').textContent = coaching(record, stats);
    $('reportSound').appendChild($('monitor'));
    renderResponses(); syncAudio(); showArea('report');
  }
  function coaching({ settings: s, rows }, stats) {
    if (stats.total === stats.correct) return '本轮全部答对。可以切换地面材质，试试不同的脚步声。';
    if (stats.skipped === stats.total) return '先听下方的正确位置，熟悉声音后再试一轮。';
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
      return `<div class="response ${result.correct ? 'hit' : 'miss'}">
        <span class="response-id">${zeroPad(i + 1)}${icon(result.correct ? 'check' : 'close')}</span>
        <span class="response-ground">${C.surfaces[row.question.surface]}</span>
        <span class="response-answer"><small>你的选择</small><strong>${chosen}</strong></span>
        <span class="response-truth"><small>正确位置</small><strong>${desc}</strong></span>
        <div>${row.answer && !result.correct ? control('answer', '我的选择') : ''}${control('question', '原声')}</div></div>`;
    });
    $('responses').innerHTML = rows.join('');
  }
  $('responses').onclick = event => {
    const btn = event.target.closest('[data-row]');
    if (!btn) return;
    if (active?.button === btn) return stop();
    const row = report.rows[Number(btn.dataset.row)];
    const mine = btn.dataset.type === 'answer';
    play(mine ? { ...row.question, ...row.answer } : row.question, btn, mine ? '正在试听你的选择' : '正在重听原声');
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

  function openDialog(title, html) {
    stop();
    $('dialogTitle').textContent = title;
    $('dialogText').innerHTML = html;
    if (!popup.open) popup.showModal();
    popup.scrollTop = 0;
  }
  function closeDialog() { popup.close(); }
  $('dismiss').onclick = closeDialog;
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
      <li><strong>熟悉方向和远近</strong><p>在自由试听中点击方位或距离。头盔朝向屏幕上方，近、中、远是三档模拟距离。试听熟悉后，保持音量不变开始测试。</p></li>
      <li><strong>听完脚步再提交</strong><p>综合训练需同时选对方位和远近。听不清时可重听，或用「转头重听」模拟向右转 30°。转头只改变听到的声音，答题方位始终以屏幕上方为正前方。跳过按答错计。</p></li>
      <li><strong>对照和重练</strong><p>答题后，绿色标出正确位置，红色标出错误选择。可分别重听两者。最后点「查看成绩」保存本轮记录，还能只练错题。</p></li>
    </ol>
    <p class="note">键盘可用 Q W E、A D、Z X C 选择对应方位，1 / 2 / 3 选距离。空格播放或停止，回车提交或下一题，Esc 停止播放。聚焦在按钮上时保留按钮原有键盘操作。</p>
    <button class="quiet" id="showSources">声音来源与说明 ${icon('right')}</button></div>`);
  $('dialogText').addEventListener('click', e => { if (e.target.closest('#showSources')) credits(); });
  function credits() {
    const link = (href, name) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${name} ${icon('ext')}</a>`;
    openDialog('声音来源与说明', `<div class="guide credits">
      <p>为三角洲行动玩家设计的独立练习。网页使用通用脚步素材，音色、位置和距离与游戏实际效果会有差异。此页无需麦克风，也不会上传作答记录。</p>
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
