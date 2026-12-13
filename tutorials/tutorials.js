(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const { episodes, groups } = JSON.parse($('course-data').textContent);
  const series = $('series').href;
  const bvid = new URL(series).pathname.split('/').filter(Boolean).pop();
  const queue = $('queue');
  const pad = n => String(n).padStart(2, '0');
  const fmt = seconds => Math.floor(seconds / 60) + ':' + pad(Math.floor(seconds % 60));
  const stem = ep => 'BingoToolBox_' + pad(ep.n);
  const cover = ep => './covers/' + stem(ep) + '.webp';
  const make = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  let current, group = -1;

  function positionQueue() {
    const active = queue.querySelector('.active');
    if (!active) return;
    const row = active.getBoundingClientRect();
    const box = queue.getBoundingClientRect();
    if (row.top < box.top) queue.scrollTop += row.top - box.top - 8;
    if (row.bottom > box.bottom) queue.scrollTop += row.bottom - box.bottom + 8;
  }

  // 访客点击播放后才加载站外播放器，切换分集时停止上一集。
  function play() {
    const params = new URLSearchParams({
      isOutside: 'true', bvid, cid: current.cid, p: current.n, autoplay: '1', danmaku: '0'
    });
    const frame = document.createElement('iframe');
    frame.title = 'B 站视频 · ' + current.title;
    frame.allow = 'autoplay; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    frame.src = 'https://player.bilibili.com/player.html?' + params;
    $('start').hidden = true;
    $('screen').append(frame);
    frame.focus({ preventScroll: true });
  }

  function show(ep) {
    if (!ep || current === ep) return;
    current = ep;
    $('screen').querySelector('iframe')?.remove();
    $('start').hidden = false;
    $('start').setAttribute('aria-label', '播放第 ' + ep.n + ' 集 ' + ep.title);
    $('poster').src = cover(ep);
    $('episode-no').textContent = pad(ep.n);
    $('episode-group').textContent = groups[ep.group];
    $('episode-title').textContent = ep.title;
    $('position').textContent = pad(ep.n) + ' / ' + episodes.length;
    document.title = pad(ep.n) + ' ' + ep.title + ' · Bingo ToolBox 视频教程';
    $('prev').disabled = ep.n === 1;
    $('next').disabled = ep.n === episodes.length;
    $('offline-note').hidden = ep.n !== 24;
    $('cover').href = cover(ep);
    $('srt').href = './subtitles/' + stem(ep) + '.srt';
    $('watch').href = series + '?p=' + ep.n;

    for (const button of queue.querySelectorAll('.qrow')) {
      const selected = Number(button.dataset.n) === ep.n;
      button.classList.toggle('active', selected);
      if (selected) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    $('chapters').replaceChildren(...ep.chapters.map(([time, title]) => {
      const link = make('a', 'jump');
      link.href = $('watch').href + '&t=' + Math.floor(time);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.append(make('span', 'stamp', fmt(time)), make('span', '', title));
      return link;
    }));
    requestAnimationFrame(positionQueue);
  }

  function select(n, scrollToPlayer = false) {
    const ep = episodes[n - 1];
    if (!ep) return;
    const hash = '#ep=' + pad(n);
    if (location.hash !== hash) history.pushState(null, '', hash);
    show(ep);
    if (scrollToPlayer) $('player-area').scrollIntoView({block: 'start'});
  }

  function readLocation() {
    if (location.hash === '#index') return;
    const match = /^#ep=(\d{1,2})$/.exec(location.hash);
    show((match && episodes[Number(match[1]) - 1]) || episodes[0]);
  }

  groups.forEach((label, index) => {
    queue.append(make('div', 'qgroup', label));
    for (const ep of episodes.filter(item => item.group === index)) {
      const button = make('button', 'qrow');
      button.dataset.n = ep.n;
      button.append(make('span', 'qi', pad(ep.n)), make('span', 'qt', ep.title), make('span', 'dur', fmt(ep.duration)));
      button.onclick = () => select(ep.n, true);
      queue.append(button);
    }
  });

  const count = make('span', 'results');
  count.setAttribute('aria-live', 'polite');
  const normalize = s => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  function renderGrid() {
    const words = $('search').value.trim().split(/\s+/).map(normalize).filter(Boolean);
    const items = episodes.filter(ep => {
      if (group >= 0 && group !== ep.group) return false;
      const haystack = normalize([pad(ep.n), ep.title, groups[ep.group], ...ep.tools,
        ep.terms, ...ep.chapters.map(c => c[1])].join(' '));
      return words.every(word => haystack.includes(word));
    });
    $('empty').hidden = items.length > 0;
    count.textContent = items.length + ' 集';
    const frag = document.createDocumentFragment();
    for (const ep of items) {
      const btn = make('button', 'course');
      btn.setAttribute('aria-label', '查看第 ' + ep.n + ' 集 ' + ep.title);
      const pic = make('div', 'thumb'), img = new Image();
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.src = cover(ep);
      pic.append(img, make('span', 'cno', 'EP ' + pad(ep.n)), make('span', 'ctime', fmt(ep.duration)));
      const body = make('div', 'cbody');
      body.append(make('b', '', ep.title), make('span', 'ctags',
        ep.n === 24 ? 'P4 连接器 · 仅离线模拟演练' : ep.tools.slice(0, 3).join(' · ')));
      btn.append(pic, body);
      btn.onclick = () => select(ep.n, true);
      frag.append(btn);
    }
    $('grid').replaceChildren(frag);
  }

  ['全部单元', ...groups].forEach((name, i) => {
    const btn = make('button', 'filter', name);
    btn.setAttribute('aria-pressed', String(i === 0));
    btn.onclick = () => {
      group = i - 1;
      for (const filter of $('filters').querySelectorAll('button')) {
        filter.setAttribute('aria-pressed', String(filter === btn));
      }
      renderGrid();
    };
    $('filters').append(btn);
  });
  $('filters').append(count);
  $('search').addEventListener('input', renderGrid);
  $('start').onclick = play;
  $('prev').onclick = () => select(current.n - 1);
  $('next').onclick = () => select(current.n + 1);
  window.addEventListener('hashchange', readLocation);
  window.addEventListener('resize', positionQueue);
  renderGrid();
  readLocation();
  if (!current) show(episodes[0]);
})();
