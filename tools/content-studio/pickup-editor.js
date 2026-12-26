const labels = {
  title: '标题',
  category: '分类',
  status: '状态',
  description: '简介',
  cta: '按钮文字',
  href: '按钮链接',
  titleHref: '标题链接',
  mediaLabel: '播放按钮说明',
};
const mediaLabels = { poster: '封面图', video: '背景视频', player: '播放器地址', date: '日期' };
const number = (i) => String(i + 1).padStart(2, '0');

export function mountPickupEditor(
  root,
  { state, draft, escapeHtml: esc, icon, markDirty, studioStatus, openAssets, uploadVideo, validatePickups, onStage, onReview },
) {
  const langs = state.locales.filter((l) => l.status === 'live');
  const original = state.pickups;
  let active = draft.items.find((row) => row.enabled) || draft.items[0];
  let locale = langs[0].code,
    editing = false,
    changed = false;
  const removed = new Set();
  const $ = (selector) => root.querySelector(selector);
  const current = () => draft.items.filter((row) => !removed.has(row.id));
  const showing = () => current().filter((row) => row.enabled);
  const name = (row) => row.text[locale]?.title || row.text[langs[0].code]?.title || '未命名画面';
  const src = (poster) => (state.assets.includes(poster) ? '/asset' + esc(poster) : '');
  const button = (action, content, attrs = '') => `<button type="button" data-action="${action}" ${attrs}>${content}</button>`;
  function dirty() {
    changed = true;
    markDirty();
  }
  function tabs() {
    return `<div class="locale-tabs" aria-label="大屏语言">${langs.map((l) => button('language', esc(l.label), `data-locale="${esc(l.code)}" aria-pressed="${l.code === locale}"`)).join('')}</div>`;
  }
  function list() {
    const first = showing()[0];
    return `<div class="hero-list">${draft.items
      .map((item, index) => {
        const pending = removed.has(item.id);
        const title = esc(name(item));
        const image = src(item.poster);
        const badge = pending ? '待移除' : !item.enabled ? '已停用' : first === item ? '首屏' : '展示中';
        return `<div class="hero-row" data-pos="${index}" data-current="${active === item}" data-off="${pending || !item.enabled}">
        <button type="button" data-action="select" class="hero-select" aria-pressed="${active === item}">
          <span class="hero-index">${number(index)}</span>
          <span class="hero-thumb">${image ? `<img src="${image}" alt="">` : icon('grid')}</span>
          <span class="hero-name"><strong>${title}</strong><small><b>${badge}</b>${item.video ? '视频' : '图片'}</small></span>
        </button>
        <div class="hero-controls">${
          pending
            ? button('restore', '撤销')
            : `
          ${button('up', icon('left'), `aria-label="上移第 ${index + 1} 张" class="hero-up" ${index === 0 ? 'disabled' : ''}`)}
          ${button('down', icon('right'), `aria-label="下移第 ${index + 1} 张" class="hero-down" ${index === draft.items.length - 1 ? 'disabled' : ''}`)}
          ${button('edit', icon('edit') + '编辑', 'class="hero-edit"')}`
        }
        </div>
      </div>`;
      })
      .join('')}</div>`;
  }
  function overview() {
    return `<div class="editor-header"><div><h2>轮播画面</h2><small>按列表顺序展示，首张启用的画面将作为首页首屏。</small></div>
      ${button('add', icon('plus') + '新增画面', 'id="add-pickup"')}</div>
      <div class="hero-layout">
        <section class="hero-main">
          ${list()}
          <div class="hero-timing">
            <label><input type="checkbox" name="autoplay" ${draft.autoplay ? 'checked' : ''}>自动轮播</label>
            <label>切换间隔<input type="number" name="interval" min="1" max="3600" step="1" value="${esc(draft.interval)}">秒</label>
          </div>
          <p class="field-note">仅启用一张画面时静态展示。访客开启减少动态效果时，轮播默认暂停。</p>
        </section>
        ${preview()}
      </div>`;
  }
  function preview() {
    const image = src(active.poster);
    const video = state.videos.includes(active.video);
    return `<aside class="hero-preview" aria-label="首页大屏预览">
      <div class="hero-caption"><h3>画面预览</h3><span>${removed.has(active.id) ? '待移除' : !active.enabled ? '已停用' : number(showing().indexOf(active)) + ' / ' + String(showing().length).padStart(2, '0')}</span></div>
      ${editing ? '' : tabs()}
      <div class="hero-card">
        <div class="hero-visual">${image ? `<img src="${image}" alt="封面图">` : '<span>选择封面图后在此预览</span>'}${video ? `<video controls muted loop playsinline preload="none" poster="${image}" src="/media${esc(active.video)}"></video>` : ''}
          <b aria-hidden="true">PICK UP</b>
        </div>
        <div class="hero-copy"><div><span data-copy="category"></span><time data-copy="status"></time></div>
        <h3 data-copy="title"></h3><p data-copy="description"></p>
        <span class="hero-cta"><span data-copy="cta"></span>${icon('arrow')}</span></div>
      </div>
      <div class="hero-link">${icon('arrow')}<span data-copy="href"></span></div>
      <p class="field-note">预览使用当前输入。完整简介会展示在首页的介绍弹窗中。</p>
    </aside>`;
  }
  function refreshCopy() {
    const text = active.text[locale];
    for (const node of root.querySelectorAll('[data-copy]')) {
      const key = node.dataset.copy;
      node.textContent = (key === 'status' && active.date ? active.date.replaceAll('-', '.') : text[key]) || labels[key];
    }
  }
  function edit() {
    const block = active.text[locale];
    const input = (name, value, placeholder = '', type = 'text') =>
      `<input type="${type}" name="${name}" value="${esc(value)}" placeholder="${esc(placeholder)}">`;
    const field = (key, hint = '') => `<label>${labels[key]}${input(key, block[key], hint)}</label>`;
    return `<div class="editor-header"><div><h2>编辑画面 · ${number(draft.items.indexOf(active))}</h2><small>封面、视频和日期由所有语言共用，切换语言会保留输入。</small></div>
      <label class="hero-enable"><input type="checkbox" name="enabled" ${active.enabled ? 'checked' : ''}>在首页展示</label></div>
      <div class="hero-layout">
       <section class="hero-main">
        <div class="form-grid">
          <label class="full">封面图<span class="asset-field">${input('poster', active.poster, '建议使用 16∶9 横图')}${button('poster', '选择图片')}</span></label>
          <div class="full"><label>背景视频（可选）<span class="asset-field"><select name="video"><option value="">仅展示图片</option>
            ${state.videos.map((file) => `<option ${file === active.video ? 'selected' : ''} value="${esc(file)}">${esc(file)}</option>`).join('')}</select>
            ${button('upload', '上传视频')}</span></label>
            <input hidden id="pickup-video-file" type="file" accept="video/webm,video/mp4">
            <p class="field-note">WebM 或 MP4，上传上限 10 MB。大文件可放入 public 目录后重新载入。</p>
          </div>
          <label class="full" id="pickup-player" ${active.video ? '' : 'hidden'}>播放卡片（可选）${input('player', active.player, '粘贴 BV 号或 bilibili 播放器地址')}<small class="field-note">留空时只播放静音背景视频，隐藏影片卡片。</small></label>
          <label class="full">活动日期（可选）${input('date', active.date, '', 'date')}<small class="field-note">未设置日期时，按语言显示状态文字。</small></label>
        </div>
        <div class="hero-language"><h3>文案与链接</h3>${tabs()}</div>
        ${active.source === 'original-event' ? '<p class="editor-note">这张画面的文案与「语言与翻译」中的原活动文案同步。</p>' : ''}
        <div class="form-grid">
          <div class="full">${field('title')}</div>
          ${field('category', '如 作品')}
          <div id="pickup-status" ${active.date ? 'hidden' : ''}>${field('status', '如 筹备中')}</div>
          <label class="full">简介<textarea name="description" rows="5"></textarea></label>
          ${field('cta', '如 查看详情')}
          ${field('href', '/works/ 或 https://…')}
          <div class="full">${field('titleHref', '留空使用按钮链接')}</div>
          <div class="full" id="pickup-label" ${active.video ? '' : 'hidden'}>${field('mediaLabel', '留空使用标题')}</div>
        </div>
        <p class="editor-note">请填写当前语言的实际地址，英文、日文站内链接需包含 /en/、/ja/ 前缀。</p>
        ${button('remove', '移除这张画面', 'class="hero-remove"')}
       </section>
       ${preview()}
      </div>`;
  }

  function render() {
    root.innerHTML = `<form id="pickup-form" novalidate>
      ${editing ? edit() : overview()}
      <div class="save-bar">
        ${editing ? button('done', icon('left') + '返回轮播列表') : ''}
        <span data-save-note>${changed ? '有未保存的修改' : '仅保存到本地项目'}</span>
        <button class="primary" type="submit" ${!changed ? 'disabled' : ''}>核对修改 ${icon('arrow')}</button>
      </div></form>`;
    if (editing) $('[name="description"]').value = active.text[locale].description;
    refreshCopy();
    const form = $('#pickup-form');
    form.oninput = onField;
    form.onchange = onField;
    form.onclick = onClick;
    form.onsubmit = review;
  }
  function navigate(editView) {
    editing = editView;
    render();
    onStage(editing ? 1 : 0);
  }
  function refreshPreview() {
    $('.hero-preview').outerHTML = preview();
    refreshCopy();
  }
  function onField({ target }) {
    const key = target.name;
    if (target.id === 'pickup-video-file') {
      if (target.files[0]) uploadVideo(target.files[0], target);
      target.value = '';
      return;
    }
    if (!key) return;
    const isText = Object.hasOwn(labels, key);
    const row = isText ? active.text[locale] : editing ? active : draft;
    const value = target.type === 'checkbox' ? target.checked : key === 'interval' ? Number(target.value) : target.value;
    if (row[key] === value) return;
    row[key] = value;
    dirty();
    if (!editing) return;
    if (key === 'date') $('#pickup-status').hidden = !!value;
    if (key === 'video') {
      $('#pickup-player').hidden = !value;
      $('#pickup-label').hidden = !value;
    }
    if (['video', 'poster', 'enabled'].includes(key)) refreshPreview();
    else refreshCopy();
  }
  function onClick(event) {
    const control = event.target.closest('[data-action]');
    if (!control) return;
    const pos = control.closest('[data-pos]')?.dataset.pos;
    const i = Number(pos);
    if (pos !== undefined) active = draft.items[i];
    const action = control.dataset.action;
    if (action === 'edit' || action === 'done') return navigate(action === 'edit');
    if (action === 'poster') return openAssets('poster');
    if (action === 'upload') return $('#pickup-video-file').click();
    if (action === 'select') {
      render();
      return;
    }
    if (action === 'language') {
      locale = control.dataset.locale;
      render();
      $('.locale-tabs button[aria-pressed=true]').focus({ preventScroll: true });
      return;
    }
    if (action === 'add') {
      const blank = () => Object.fromEntries(Object.keys(labels).map((key) => [key, '']));
      active = {
        id: 'pickup-' + root.ownerDocument.defaultView.crypto.randomUUID(),
        enabled: true,
        poster: '',
        video: '',
        player: '',
        date: '',
        text: Object.fromEntries(langs.map((l) => [l.code, blank()])),
      };
      draft.items.push(active);
      dirty();
      return navigate(true);
    }
    if (action === 'remove') {
      removed.add(active.id);
      active = showing()[0] || current()[0] || active;
      dirty();
      return navigate(false);
    }
    if (action === 'restore') removed.delete(active.id);
    if (action === 'up' || action === 'down') {
      const to = i + (action === 'up' ? -1 : 1);
      draft.items.splice(i, 1);
      draft.items.splice(to, 0, active);
    }
    dirty();
    render();
  }
  function summary(data) {
    const lines = [
      ['轮播方式', data.autoplay ? '每 ' + data.interval + ' 秒切换' : '手动切换'],
      ['展示顺序', showing().map(name).join(' → ')],
    ];
    for (const old of original.items) if (removed.has(old.id)) lines.push(['移除画面', name(old)]);
    for (const item of data.items) {
      const old = original.items.find((row) => row.id === item.id);
      if (!old || item.enabled !== old.enabled)
        lines.push([old ? '展示状态' : '新增画面', name(item) + (item.enabled ? ' · 启用' : ' · 停用')]);
      for (const [key, label] of Object.entries(mediaLabels)) {
        if (item[key] !== (old?.[key] || '')) lines.push([label, name(item) + ' · ' + (item[key] || '清除')]);
      }
      for (const lang of langs) {
        const copy = item.text[lang.code],
          previous = old?.text[lang.code];
        const changes = Object.keys(labels).filter((key) => copy[key] !== (previous?.[key] || ''));
        if (changes.length)
          lines.push([
            lang.label,
            name(item) + ' · ' + changes.map((key) => labels[key] + '「' + (copy[key] || '清除') + '」').join('、'),
          ]);
      }
    }
    return lines;
  }
  async function review(event) {
    event.preventDefault();
    if (!changed) return;
    const data = {
      ...draft,
      items: current().map((item) => ({
        ...item,
        player: !item.video
          ? ''
          : /^BV[a-zA-Z0-9]{10}$/.test(item.player.trim())
            ? 'https://player.bilibili.com/player.html?bvid=' + item.player.trim() + '&autoplay=0'
            : item.player.trim(),
      })),
    };
    try {
      validatePickups(data, langs);
      for (const [index, item] of data.items.entries()) {
        if (item.poster && !state.assets.includes(item.poster))
          throw Object.assign(new Error('第 ' + (index + 1) + ' 张的封面图不存在，请从素材库选择。'), { index });
      }
    } catch (error) {
      if (error.index !== undefined) {
        active = current()[error.index];
        if (error.locale) locale = error.locale;
        navigate(true);
      } else navigate(false);
      studioStatus(error.message, true);
      return;
    }
    await onReview(data, summary(data));
  }
  render();
}
