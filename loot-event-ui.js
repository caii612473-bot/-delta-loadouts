(() => {
  'use strict';
  const events = window.LootEvents;
  const { gridRef, maps } = window.LootCore;
  const mapByKey = key => maps.find(map => map.key === key);
  const $ = id => document.getElementById(id);

  function reports(viewer, context) {
    const dialog = $('reportDialog'), form = $('reportForm'), preview = $('reportPreview');
    const map = $('reportMap'), mode = $('reportMode'), location = $('reportLocation');
    let original;
    for (const m of maps) map.add(new Option(m.name, m.key));
    function setSpot(point) {
      if (location.value === $('spotText').textContent.split(' · ')[0]) location.value = '';
      $('spotField').hidden = !point;
      $('spotText').textContent = point ? `网格 ${gridRef(point)} · X ${point.x} / Y ${point.y}` : '';
    }
    function resetPlace() {
      mode.replaceChildren(new Option('未确认', ''));
      for (const name of mapByKey(map.value).modes) mode.add(new Option(name, name));
      setSpot(null);
      location.value = '';
    }
    function edit() {
      form.hidden = false;
      preview.hidden = true;
      dialog.scrollTop = 0;
      $('reportFeedback').textContent = '';
      $('reportItem').focus({ preventScroll: true });
    }
    function open(row) {
      form.reset();
      map.value = context().map.key;
      resetPlace();
      mode.value = $('mode').value;
      original = row?.event ? row.id : '';
      if (original) {
        $('reportItem').value = row.item.name;
        $('reportEvent').value = row.event.name;
        $('reportMethod').value = row.item.method;
        location.value = row.area;
        if (row.x != null) setSpot(row);
      }
      for (const input of form.querySelectorAll('[required]')) input.setCustomValidity('');
      dialog.showModal();
      edit();
    }
    map.onchange = resetPlace;
    $('openReport').onclick = () => open();
    $('removeSpot').onclick = () => setSpot(null);
    $('pickPoint').onclick = () => {
      dialog.close();
      viewer.pickPoint(mapByKey(map.value), mode.value, point => {
        if (point) {
          setSpot(point);
          if (!location.value.trim()) location.value = '网格 ' + gridRef(point);
          location.setCustomValidity('');
        }
        dialog.showModal();
        location.focus();
      });
    };
    for (const input of form.querySelectorAll('[required]')) {
      input.oninput = () => input.setCustomValidity('');
    }
    form.onsubmit = e => {
      e.preventDefault();
      for (const input of form.querySelectorAll('[required]')) {
        if (input.value.trim()) continue;
        input.setCustomValidity('请补充这项信息');
        input.reportValidity();
        return;
      }
      const value = id => $(id).value.trim();
      const result = events.report({
        item: value('reportItem'), event: value('reportEvent'), mode: mode.value,
        map: mapByKey(map.value).name, location: location.value.trim(), spot: $('spotText').textContent,
        method: value('reportMethod'), details: value('reportDetails'), evidence: value('reportEvidence'), original
      });
      $('reportText').value = result.title + '\n\n' + result.body;
      $('sendReport').href = result.url;
      form.hidden = true;
      preview.hidden = false;
      dialog.scrollTop = 0;
      $('reportText').focus({ preventScroll: true });
    };
    $('editReport').onclick = edit;
    $('copyReport').onclick = async () => {
      try {
        await navigator.clipboard.writeText($('reportText').value);
        $('reportFeedback').textContent = '已复制，可粘贴到 GitHub。';
      } catch {
        $('reportText').select();
        $('reportFeedback').textContent = '已选中投稿文字，请手动复制。';
      }
    };
    return open;
  }

  window.createLootEventUI = ({ viewer, context, focus, change, expire, escape, linkOut, linkPrice, icon, save }) => {
    const openReport = reports(viewer, context);
    const archive = $('archiveDialog');
    const urgent = event => events.urgent(event, Date.now()) ? ' urgent' : '';
    const clock = event => `<span data-clock="${event.id}">${events.countdown(event, Date.now())}</span>`;
    const sources = event => linkOut(event.source, '官方公告') + (event.guide ? linkOut(event.guide, '玩家攻略') : '');
    const pinCount = rows => rows.filter(r => r.x != null).length;
    const counts = rows => {
      const pins = pinCount(rows);
      return [pins && pins + ' 个参考点', rows.length > pins && (rows.length - pins) + ' 条文字线索'].filter(Boolean).join(' · ');
    };
    function archiveEntry(event, phase) {
      const active = phase === 'active', past = phase === 'past';
      const list = events.rows.filter(r => r.event === event);
      const mapNames = event.maps.map(k => mapByKey(k).name).join('、');
      const items = event.items.map(item => {
        const rows = list.filter(r => r.item === item), n = pinCount(rows);
        const places = !item.spots ? '' : `<details class="event-places"><summary>查看各图地点 · ${escape(item.evidence)}</summary>
          ${event.maps.map(key => {
            const group = rows.filter(r => r.key === key);
            if (!group.length) return '';
            const labels = group.map(row => escape(row.area) + (row.x == null ? '' : ' ' + gridRef(row)));
            return `<p><b>${escape(mapByKey(key).name)}</b>　${labels.join('、')}</p>`;
          }).join('')}</details>`;
        return `<li><strong>${escape(item.name)}</strong> · ${escape(item.method)} · ${n ? n + ' 个参考点' : '文字线索'}
          <p>${escape(item.rule)}${escape(item.use)}</p>${places}</li>`;
      }).join('');
      return `<article class="event-entry ${phase}${urgent(event)}" data-campaign="${event.id}">
        <div><strong>${escape(event.name)}</strong>${past ? '<span>已结束</span>' : clock(event)}</div>
        <p>${events.range(event)}</p><p>${escape(mapNames)}。${escape(event.scope)}</p>
        <ul>${items}</ul><p>${escape(event.note)}</p>
        <div class="event-links">${sources(event)}<span>核对于 ${event.checked}</span>
        ${active ? `<button class="loot-btn event-primary" data-focus="${event.id}">查看地图${icon('right')}</button>` : ''}</div>
      </article>`;
    }
    function fillArchive() {
      const periods = events.calendar(Date.now());
      const labels = { active: '进行中', upcoming: '即将开启', past: '往期活动' };
      $('archiveBody').innerHTML = Object.entries(periods).map(([key, entries]) => {
        if (!entries.length) return '';
        return `<h3>${labels[key]} · ${entries.length}</h3>` + entries.map(e => archiveEntry(e, key)).join('');
      }).join('') || '<p class="event-caption">还没有收录活动。</p>';
    }
    function openArchive() {
      fillArchive();
      archive.showModal();
      archive.scrollTop = 0;
    }
    $('openArchive').onclick = openArchive;
    $('archiveBody').onclick = e => {
      const id = e.target.closest('[data-focus]')?.dataset.focus;
      if (!id) return;
      const { active } = events.calendar(Date.now());
      const event = active.find(a => a.id === id);
      if (!event) { fillArchive(); return; }
      archive.close();
      focus(active.length > 1 ? event.name : '', event.maps);
    };
    function header(only = false) {
      const now = Date.now(), { active, upcoming } = events.calendar(now);
      const event = active[0] || upcoming[0];
      const bar = $('eventBar');
      bar.classList.toggle('urgent', !!event && events.urgent(event, now));
      $('eventName').textContent = event ? event.name + (active.length > 1 ? ' 等 ' + active.length + ' 期' : '') : '暂无进行中的活动';
      $('eventClock').innerHTML = event ? clock(event) : '';
      $('eventClock').hidden = !event;
      $('eventClock').title = event ? events.range(event) + '（北京时间）' : '';
      $('eventAction').textContent = only ? '返回物资' : active.length ? '只看活动' : '查看档案';
      $('eventFocus').title = only ? '返回常驻物资点' : active.length ? '单独查看进行中的活动物资' : '查看活动档案';
      $('eventFocus').onclick = only ? () => focus(null) : active.length ? () => focus('', active.flatMap(a => a.maps)) : openArchive;
    }
    function filters(visible, selected, rows) {
      const el = $('eventFilters'), items = new Map();
      for (const row of rows) items.set(row.filter, row.item.short);
      el.hidden = !visible || !items.size;
      if (el.hidden) { el.replaceChildren(); return; }
      const options = [['', '全部活动'], ...items];
      el.innerHTML = options.map(([key, label]) => `<button data-event-filter="${key}" aria-pressed="${key === selected}">${escape(label)}</button>`).join('');
    }
    $('eventFilters').onclick = e => {
      const button = e.target.closest('[data-event-filter]');
      if (!button) return;
      const key = button.dataset.eventFilter;
      change(key);
      $('eventFilters').querySelector(`[data-event-filter="${key}"]`)?.focus({ preventScroll: true });
    };
    function listRow(row, selected) {
      const ref = row.x == null ? '文字' : gridRef(row);
      return `<article class="result-row point-row event-row${urgent(row.event)}" data-row="${row.id}">
        <button data-jump="${row.id}" aria-pressed="${row === selected}">
          <span class="event-id" aria-hidden="true">${escape(row.item.mark)}</span>
          <span class="point-info"><span><strong>${escape(row.kind)}</strong><em>${escape(row.item.method)}</em></span>
            <span>${escape(row.area)} · ${escape(row.item.evidence)}</span></span><span class="ref">${ref}</span>
        </button>${save(row)}</article>`;
    }
    function card(row) {
      const { item, event } = row;
      const ref = row.x == null ? '文字线索' : '参考网格 ' + gridRef(row);
      const evidence = item.evidence === '玩家标注' ? '玩家标注，待实测' : item.evidence;
      const price = linkPrice(row.price) || '<span>本站暂无报价</span>';
      return `<div class="pin-info">
        <div><strong>${escape(row.kind)}</strong><span>${escape(item.method)}</span>${clock(event)}</div>
        <p>${escape(row.area)} · ${ref} · ${escape(events.modeLabel(row))}</p>
        <p>${escape(item.rule)}${escape(item.use)}</p>
        <p class="event-source" title="${escape(event.name)}">${escape(evidence)} · 北京时间 ${events.stamp(event.end)} 结束</p>
        <div class="event-links">${sources(event)}${price}<button id="correctEvent">补充 / 纠错</button></div>
      </div>`;
    }
    // Rebuild results only when a start, end or warning boundary is crossed.
    const signature = now => events.campaigns.map(e => events.phase(e, now) + events.urgent(e, now)).join('|');
    let last = signature(Date.now());
    function tick() {
      if (viewer.pick || document.hidden) return;
      const now = Date.now(), key = signature(now);
      if (last !== key) {
        last = key;
        expire(now);
        if (archive.open) fillArchive();
      }
      for (const node of document.querySelectorAll('[data-clock]')) {
        const event = events.campaigns.find(e => e.id === node.dataset.clock);
        const label = events.countdown(event, now);
        if (node.textContent !== label) node.textContent = label;
      }
    }
    window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('pageshow', tick);
    window.addEventListener('focus', tick);
    $('pickDialog').addEventListener('close', () => queueMicrotask(tick));
    return { header, card, listRow, filters, counts, openArchive, openReport };
  };
})();
