import { postLanguage, postDate, postTime, postStatus, comparePosts, relationGroups } from './article-relations.mjs';
import { mountRelationCanvas } from './relation-canvas.js';
import { buttonDestination, formatButton, parseButton } from './article-button.mjs';
import * as paths from './article-paths.mjs';
import { mountPickupEditor } from './pickup-editor.js';
import { validatePickups } from './pickup-data.mjs';
import * as postCovers from './post-covers.mjs';
const $ = (selector) => document.querySelector(selector);
$('link[rel="icon"]').href = `data:image/svg+xml,${encodeURIComponent($('.studio-mark').outerHTML)}`;
const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const icons = {
  screen: 'M4 4h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM8 21h8m-4-3v3M10 8l5 3-5 3Z',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8ZM14 2v6h6M8 12h8m-8 4h6',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  megaphone: 'M3 9h5l11-5v15L8 14H3zm5 0v5m-3 0 2 6h3l-2-6m14-4v3',
  folder: 'M3 7V5q0-2 2-2h5l3 4h6q2 0 2 2v9q0 2-2 2H5q-2 0-2-2V7Zm0 2h18',
  network: 'M9 2h6v6H9zM2 16h6v6H2zm14 0h6v6h-6zM12 8v4m-7 4v-4h14v4',
  languages: 'M2 5h12m-6-3v3m3 0Q10 13 2 17m2-9q2 4 7 7m0 6 5-13 5 13m-8-4h6',
  panel: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Zm4 0v18',
  refresh: 'M20 10a8 8 0 0 0-14-4L3 9m0-6v6h6m-5 5a8 8 0 0 0 14 4l3-3m0 6v-6h-6',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4.5 2.6Q12 12.4 12 14m0 3h.01',
  plus: 'M12 5v14M5 12h14',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  down: 'm6 9 6 6 6-6',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  filter: 'M3 6h4m4 0h10M3 17h10m4 0h4M7 6a2 2 0 1 1 4 0 2 2 0 1 1-4 0Zm6 11a2 2 0 1 1 4 0 2 2 0 1 1-4 0Z',
  close: 'm6 6 12 12M6 18 18 6',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  check: 'm5 12 4 4L19 6',
  shield: 'M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8.5 12l2 2 5-5',
  upload: 'M12 16V3M6 9l6-6 6 6M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  edit: 'm4 16 13-13q1-1 2 0l2 2q1 1 0 2L8 20l-5 1Zm11-11 4 4M13 21h8',
  sort: 'M12 4v16m-6-6 6 6 6-6',
};
const icon = (name) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
document.querySelectorAll('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)));

const sections = {
  posts: { name: '文章', create: '新增文章', steps: ['选择语言', '选择文章', '基本信息', '封面与正文', '确认保存'] },
  works: { name: '作品', create: '新增作品', steps: ['选择作品', '基本信息', '多语言内容', '确认保存'] },
  pickups: { name: '首页大屏', steps: ['轮播设置', '画面与文案', '确认保存'] },
  notice: { name: '全站通知', steps: ['显示设置', '通知文案', '确认保存'] },
  relations: { name: '文章关系', steps: ['选择文章组', '调整关系', '确认保存'] },
  paths: { name: '文章路径', steps: ['绑定分类', '日期与编号', '确认保存'] },
  languages: { name: '语言与翻译', create: '准备新语言', steps: ['选择语言', '编辑文案', '确认保存'] },
};
let state,
  section = ['#notice', '#paths', '#pickups'].includes(location.hash) ? location.hash.slice(1) : 'posts',
  selected = null,
  draft = null,
  isNew = false,
  dirty = false,
  busy = false,
  workLocale = 'zh-CN',
  assetTarget,
  postLocale = null,
  relationView = null,
  translationSource = null;
let stage = 0,
  page = 1,
  oldestFirst = false,
  returnToAll = false;
const pageSize = 8;
const studioStatus = (text = '', error = false) => {
  const status = $('#status');
  status.hidden = !text;
  status.textContent = text;
  status.classList.toggle('error', error);
  if (error) status.scrollIntoView({ block: 'nearest' });
};
const copy = (value) => structuredClone(value);
async function api(endpoint, data) {
  const response = await fetch(
    `/api/${endpoint}`,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Studio-Token': state.token },
          body: JSON.stringify(data),
        }
      : {},
  ).catch(() => {
    $('.connection').textContent = '连接中断';
    $('.connection').dataset.state = 'error';
    throw new Error('无法连接本地服务。请先保留输入，检查工作台是否正在运行。');
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
function markDirty() {
  dirty = true;
  studioStatus();
  const submit = $('.save-bar .primary');
  if (submit) submit.disabled = false;
  const note = $('[data-save-note]');
  if (note) note.textContent = '有未保存的修改';
}
async function mayLeave(discardRelations = false) {
  if (busy) return false;
  if (!dirty) return true;
  const dialog = $('#confirm-dialog');
  if (dialog.open) return false;
  $('#leave-title').textContent = discardRelations ? '放弃所有关系修改？' : '放弃未保存的修改？';
  $('#confirm-dialog p').textContent = discardRelations
    ? '将恢复到上次保存的绑定关系，不会删除文章。'
    : '离开后当前输入将丢失，已保存的文件不受影响。';
  $('#confirm-dialog [value=discard]').textContent = discardRelations ? '放弃关系修改' : '放弃修改并离开';
  dialog.returnValue = 'cancel';
  dialog.showModal();
  return new Promise((resolve) =>
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'discard'), { once: true }),
  );
}
window.addEventListener('beforeunload', (event) => {
  if (dirty || busy) event.preventDefault();
});
async function load() {
  const connection = $('.connection');
  connection.textContent = '正在连接';
  connection.removeAttribute('data-state');
  try {
    const next = await api('state');
    if (!next.canReview || !next.pathSettings) throw new Error('当前服务版本过旧，请在项目目录重启 npm run editor 后刷新。');
    state = next;
    $('#post-count').textContent = state.posts.length;
    $('#work-count').textContent = state.works.length;
    connection.textContent = '本地已连接';
    connection.dataset.state = 'ok';
  } catch (error) {
    connection.textContent = '连接失败';
    connection.dataset.state = 'error';
    throw error;
  }
}
function langName(code) {
  return state.locales.find((l) => l.code === code)?.label || code;
}
function resetSearch() {
  $('#search').value = '';
  $('#post-filter').value = '';
  page = 1;
  oldestFirst = false;
}
function resetEditor() {
  relationView?.destroy();
  relationView = null;
  selected = null;
  draft = null;
  isNew = false;
  dirty = false;
  stage = 0;
  $('#editor').replaceChildren();
  studioStatus();
}
function setSection() {
  resetEditor();
  postLocale = null;
  returnToAll = false;
  resetSearch();
  for (const button of document.querySelectorAll('[data-section]')) {
    if (button.dataset.section === section) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  $('#breadcrumb').textContent = sections[section].name;
  $('#create span').textContent = sections[section].create || '';
  $('#create').disabled = false;
  if (section === 'paths' || section === 'pickups') return select(section);
  if (section === 'notice') return select('zh-CN');
  renderList();
  focusPage();
}
function focusPage() {
  $('#page-title').focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function showSteps(reviewing = false) {
  const steps = [...sections[section].steps];
  if (isNew && section === 'posts') steps[1] = draft.translationSource ? '建立译文' : '新建文章';
  if (isNew && section === 'works') steps[0] = '新建作品';
  const current = reviewing ? steps.length - 1 : stage;
  $('#steps').innerHTML = steps
    .map(
      (label, i) =>
        `<li ${i === current ? 'aria-current="step"' : ''} class="${i < current ? 'done' : ''}"><span>${i < current ? icon('check') : i + 1}</span>${label}</li>`,
    )
    .join('');
}
// Match the public archive order independently of the studio's search and sort controls.
function archiveCovers(posts) {
  const ordered = posts
    .filter(p => p.meta.lang && !p.meta.draft)
    .sort((a, b) => Number(!!b.meta.pinned) - Number(!!a.meta.pinned) || comparePosts(a, b));
  const covers = postCovers.colorizeCovers(ordered.map(p => postCovers.resolvePostCover(p.meta)));
  return new Map(ordered.map((post, index) => [post, covers[index]]));
}
function thumbnail(post, cover) {
  const { image, illustration, tone, brand } = cover ?? postCovers.colorizeCovers([postCovers.resolvePostCover(post.meta)])[0];
  return `<span class="thumb post-cover ${image ? (brand ? 'is-brand' : '') : 'is-illustrated'}" data-cover-tone="${tone}">${image ? `<img src="/asset${escapeHtml(image)}" alt="">` : coverArt(illustration, true)}</span>`;
}
function renderList() {
  const posts = section === 'posts',
    editing = !!draft || (section === 'relations' && !!selected);
  const landing = posts && !postLocale;
  const config = sections[section];
  $('.workspace').hidden = !editing;
  $('.workspace').className = `workspace is-${section}`;
  $('#article-language-menu').hidden = !landing;
  $('#article-language-bar').hidden = !posts || !postLocale;
  $('#back-groups').hidden = section !== 'relations' || !editing;
  $('#create').hidden = editing || !config.create;
  $('.library').hidden = editing;
  if (!editing) stage = posts && postLocale ? 1 : 0;
  const editName = isNew ? (draft?.translationSource ? '新建译文' : config.create) : `编辑${config.name}`;
  $('#page-title').textContent = posts || section === 'works' ? (editing ? editName : config.name + '管理') : config.name;
  showSteps();
  if (section === 'notice' || section === 'paths' || section === 'pickups') return;
  if (landing) renderLanguageMenu();
  if (posts && postLocale)
    $('#article-language-name').textContent =
      `${langName(postLocale)} · ${state.posts.filter((p) => postLanguage(p) === postLocale).length} 篇文章`;
  const query = $('#search').value.trim().toLowerCase(),
    filter = $('#post-filter').value;
  const titles = { posts: postLocale ? '文章列表' : '全部文章', works: '全部作品', relations: '文章组', languages: '语言列表' };
  const columns = {
    posts: ['文章标题', '语言', '状态', '发布日期'],
    works: ['作品名称', '作品 ID', '状态', '推荐位置'],
    relations: ['文章组', '语言版本', '状态', '最新日期'],
    languages: ['语言', '代码', '状态', '文案进度'],
  };
  $('#list-heading').textContent = titles[section];
  $('#search').placeholder = posts ? '搜索标题或路径' : section === 'relations' ? '搜索标题、路径或组 ID' : '搜索名称或代码';
  $('#filter').hidden = !posts;
  $('#columns').innerHTML =
    columns[section]
      .map((label, i) =>
        posts && i === 3
          ? `<button id="sort-date" aria-label="按发布日期${oldestFirst ? '降序' : '升序'}排列" class="${oldestFirst ? 'reverse' : ''}">${label}${icon('sort')}</button>`
          : `<span>${label}</span>`,
      )
      .join('') + '<span>操作</span>';
  $('#sort-date')?.addEventListener('click', () => {
    oldestFirst = !oldestFirst;
    page = 1;
    renderList();
  });
  let rows;
  if (posts) {
    const list = state.posts.filter((p) => !postLocale || postLanguage(p) === postLocale).sort(comparePosts);
    const covers = archiveCovers(list);
    if (oldestFirst) list.reverse();
    rows = list.map((p) => {
      const status = postStatus(p),
        pin = status === '公开' && p.meta.pinned;
      return {
        id: p.slug,
        title: p.meta.title,
        sub: langName(postLanguage(p)),
        status,
        badge: pin ? '置顶 · 公开' : status,
        active: status === '公开',
        detail: postDate(p).split(/[ T]/)[0],
        image: thumbnail(p, covers.get(p)),
      };
    });
  } else if (section === 'works') {
    rows = state.works.map((w) => ({
      id: w.id,
      title: w.text['zh-CN']?.title || w.id,
      sub: w.id,
      badge: w.enabled ? '已启用' : '未公开',
      active: w.enabled,
      detail: [w.homeFeatured ? '首页' : '', w.pageFeatured ? '作品页' : ''].filter(Boolean).join('、') || '无',
      image: `<span class="thumb"><img src="/asset${escapeHtml(w.cover)}" alt=""></span>`,
    }));
  } else if (section === 'relations') {
    rows = relationGroups(state.posts).map((g) => ({
      id: g.id,
      title: g.posts.find((p) => postLanguage(p) === 'zh-CN')?.meta.title || g.posts[0].meta.title,
      sub: g.posts.map(postLanguage).join(' / '),
      extra: g.posts.map((p) => `${p.meta.title} ${p.slug}`).join(' '),
      badge: g.key ? '已绑定' : '未绑定',
      active: !!g.key,
      detail: postDate(g.posts[0]).slice(0, 10),
      image: thumbnail(g.posts[0]),
    }));
  } else {
    rows = state.locales.map((l) => ({
      id: l.code,
      title: l.label,
      sub: l.code,
      badge: l.status === 'live' ? '已接入' : '准备中',
      active: l.status === 'live',
      detail: `${state.dictionaries[l.code].filter((e) => e.value.trim()).length} / ${state.dictionaries['zh-CN'].length} 项`,
    }));
  }
  rows = rows.filter(
    (row) =>
      (!filter || row.status === filter || (filter === '置顶' && row.badge.includes('置顶'))) &&
      [row.title, row.id, row.sub, row.extra].join(' ').toLowerCase().includes(query),
  );
  const pages = Math.ceil(rows.length / pageSize);
  page = Math.max(1, Math.min(page, pages));
  $('#list-count').textContent = rows.length;
  $('#items').innerHTML =
    rows
      .slice((page - 1) * pageSize, page * pageSize)
      .map(
        (row) => `
    <button type="button" class="item list-grid" data-id="${escapeHtml(row.id)}">
      <span class="row-title">${row.image || ''}<b>${escapeHtml(row.title)}</b></span>
      <span>${escapeHtml(row.sub)}</span>
      <span class="badge ${row.active ? 'active' : ''}">${escapeHtml(row.badge)}</span>
      <span>${escapeHtml(row.detail)}</span>
      <span class="edit-action">${icon('edit')}编辑</span>
    </button>`,
      )
      .join('') ||
    `<div class="no-results">${icon('file')}${query || filter ? '没有匹配的内容，请尝试其他关键词或筛选条件。' : posts ? '该语言还没有文章，可以新增一篇草稿。' : '暂无内容'}</div>`;
  $('#pagination').hidden = pages <= 1;
  $('#pagination').innerHTML =
    `<span>共 ${rows.length} 条</span><button data-page="-1" aria-label="上一页" ${page === 1 ? 'disabled' : ''}>${icon('left')}</button>${page} / ${pages}<button data-page="1" aria-label="下一页" ${page === pages ? 'disabled' : ''}>${icon('right')}</button>`;
}
function select(id) {
  resetEditor();
  stage = section === 'posts' ? 2 : ['notice', 'paths', 'pickups'].includes(section) ? 0 : 1;
  if (section === 'relations') {
    const group = relationGroups(state.posts).find((g) => g.id === id || g.posts.some((p) => p.slug === id));
    selected = group?.posts.find((p) => p.slug === id)?.slug || group?.posts[0]?.slug;
    renderList();
    focusPage();
    if (selected)
      relationView = mountRelationCanvas($('#editor'), {
        posts: state.posts,
        locales: state.locales,
        focusSlug: selected,
        onDirty: (value) => {
          dirty = value;
        },
        onStatus: studioStatus,
        onDiscard: () => mayLeave(true),
        onSave: async (operations) => {
          const title = (slug) => state.posts.find((p) => p.slug === slug)?.meta.title || slug;
          const lines = operations.map((op) =>
            op.type === 'unbind' ? ['解除绑定', title(op.slug)] : ['绑定或合并', `${title(op.source)} → ${title(op.target)}`],
          );
          const result = await reviewWrite('article-relations', { operations }, '核对文章关系', lines);
          if (!result) return null;
          await refreshAfterSave(result);
          return state;
        },
        onEdit: async (slug) => {
          if (await mayLeave()) {
            section = 'posts';
            setSection();
            select(slug);
          }
        },
        onCreate: async (slug, language) => {
          if (await mayLeave()) openTranslation(slug, language);
        },
      });
    return;
  }
  selected = id;
  if (section === 'pickups') {
    draft = copy(state.pickups);
    renderList();
    if (!draft?.items.length) return studioStatus('未读取到大屏配置，请重启工作台并重新载入。', true);
    mountPickupEditor($('#editor'), {
      state,
      draft,
      escapeHtml,
      icon,
      markDirty,
      studioStatus,
      openAssets,
      validatePickups,
      uploadVideo: (file, field) => uploadAsset(file, 'video', field),
      onStage(next) {
        stage = next;
        studioStatus();
        showSteps();
        focusPage();
      },
      async onReview(pickups, lines) {
        const result = await reviewWrite('pickups', { pickups }, '核对首页大屏', lines);
        if (result) await refreshAfterSave(result, 'pickups');
      },
    });
    focusPage();
    return;
  }
  if (section === 'paths') {
    draft = copy(state.pathSettings);
    renderList();
    renderPaths();
    focusPage();
    return;
  }
  if (section === 'notice') {
    draft = { ...state.notice, content: {} };
    for (const { code } of state.locales.filter((l) => l.status === 'live')) {
      const entries = state.dictionaries[code].filter(
        (e) => e.path.length === 3 && e.path[0] === 'index' && e.path[1] === 'window',
      );
      draft.content[code] = { text: '', link: '', href: '', ...Object.fromEntries(entries.map((e) => [e.path[2], e.value])) };
    }
    renderList();
    renderNotice();
    focusPage();
    return;
  }
  if (section === 'posts') postLocale = postLanguage(state.posts.find((p) => p.slug === id));
  draft =
    section === 'posts'
      ? copy(state.posts.find((p) => p.slug === id))
      : section === 'works'
        ? copy(state.works.find((w) => w.id === id))
        : { locale: id, entries: copy(state.dictionaries[id] || []) };
  workLocale = 'zh-CN';
  renderList();
  renderEditor();
  focusPage();
}
function input(name, label, value = '', extra = '') {
  return `<label>${label}<input name="${name}" value="${escapeHtml(value)}" ${extra}></label>`;
}
function area(name, label, extra = '') {
  return `<label>${label}<textarea name="${name}" ${extra}></textarea></label>`;
}
function checkbox(name, label, checked) {
  return `<label><input name="${name}" type="checkbox" ${checked ? 'checked' : ''}>${label}</label>`;
}
function assetField(name, label, value) {
  return `<label>${label}<span class="asset-field"><input name="${name}" value="${escapeHtml(value)}" placeholder="/images/…"><button type="button" data-pick="${name}">选择图片</button></span></label>`;
}

function saveBar() {
  return `<div class="save-bar"><button type="button" data-back>${icon('left')}上一步</button><span data-save-note>${dirty ? '有未保存的修改' : '仅保存到本地项目'}</span><button class="primary" type="submit"></button></div>`;
}
function bodyEditor() {
  return `<div class="body-label"><div class="toolbar">
    <label for="markdown">Markdown 正文</label>
    <button type="button" data-insert="heading">二级标题</button>
    <button type="button" data-insert="bold">粗体</button>
    <button type="button" data-insert="link">链接</button>
    ${section === 'posts' ? '<button type="button" data-insert="button" aria-haspopup="dialog" title="插入按钮，或将光标放在按钮行内编辑">插入按钮</button>' : ''}
    <button type="button" data-insert="image">插入图片</button>
    <button type="button" class="preview-button" id="preview">预览正文</button>
  </div>
  <textarea name="body" id="markdown" class="markdown" spellcheck="false" ${section === 'posts' ? 'required' : ''}></textarea>
  <div id="preview-output"></div></div>`;
}
function coverArt(id, confetti = false) {
  return `<svg class="news-illustration" viewBox="0 0 320 180" aria-hidden="true" focusable="false">
    ${confetti ? '<use href="/asset/img/icon/news.svg#confetti"></use>' : ''}
    <use href="/asset/img/icon/news.svg#${id}"></use>
  </svg>`;
}
function coverEditor(meta) {
  const { image, illustration, tone } = postCovers.resolvePostCover(meta);
  const radio = (name, value, checked) => `<input type="radio" name="${name}" value="${value}" ${checked ? 'checked' : ''}>`;
  return `<fieldset class="cover-editor">
    <legend>文章封面</legend>
    <div class="cover-layout">
      <figure>
        <div id="cover-preview" aria-hidden="true"><div class="post-cover"></div></div>
        <figcaption aria-live="polite"></figcaption>
      </figure>
      <div class="cover-settings">
        <div class="cover-modes" role="group" aria-label="封面类型">
          <label>${radio('coverMode', 'illustration', !image)}<span>主题插画</span></label>
          <label>${radio('coverMode', 'image', !!image)}<span>自定义图片</span></label>
        </div>
        <div id="cover-art-options">
          <div class="cover-art-grid" role="group" aria-label="选择插画">
            ${Object.entries(postCovers.illustrations)
              .map(
                ([id, name]) => `
              <label>${radio('coverIllustration', id, id === illustration)}<span>${coverArt(id)}${name}</span></label>`,
              )
              .join('')}
          </div>
        </div>
        <div id="cover-image-options">
          ${assetField('cover', '站内图片路径', image)}
          <p class="field-note">可以从素材库选择或上传图片。建议使用 16∶9 横图，主体放在画面中央。</p>
        </div>
        <div class="cover-tones" role="group" aria-label="封面与卡片配色">
          <b>封面与卡片配色</b>
          <label class="tone-auto">${radio('coverTone', 'auto', tone === 'auto')}<span>自动</span></label>
          ${Object.entries(postCovers.tones)
            .map(
              ([id, name]) => `
            <label title="${name}" data-cover-tone="${id}">${radio('coverTone', id, id === tone)}<span>${name}</span></label>`,
            )
            .join('')}
        </div>
        <p class="field-note">自动配色按列表顺序轮换，预览以新闻归档为准。选择色块可固定颜色。</p>
      </div>
    </div>
  </fieldset>`;
}
function coverFields() {
  const selected = (name) => $(`[name="${name}"]:checked`).value;
  const coverTone = selected('coverTone');
  const fields = selected('coverMode') === 'image'
    ? { cover: $('[name=cover]').value.trim() }
    : { coverIllustration: selected('coverIllustration') };
  if (coverTone !== 'auto') fields.coverTone = coverTone;
  return fields;
}
function previewArchiveCover(fields) {
  if (fields.coverTone) return postCovers.resolvePostCover(fields);
  const { lang, date, slug, pinned } = $('#content-form').elements;
  // Preview the edited post as published without counting other drafts or its old copy.
  const candidate = {
    slug: slug.value.trim(),
    meta: { ...fields, lang: lang.value, date: date.value, pinned: pinned.checked },
  };
  const others = state.posts.filter(p => p.meta.lang === lang.value && (isNew || p.slug !== draft.slug));
  return archiveCovers([...others, candidate]).get(candidate);
}
function previewCover() {
  const fields = coverFields(),
    custom = 'cover' in fields;
  const { image, brand, illustration, tone } = previewArchiveCover(fields);
  const color = (fields.coverTone ? '' : '自动 · ') + postCovers.tones[tone];
  const path = $('[name=cover]'),
    preview = $('#cover-preview .post-cover'),
    caption = $('.cover-editor figcaption');
  $('#cover-art-options').hidden = custom;
  $('#cover-image-options').hidden = !custom;
  path.disabled = !custom;
  path.required = custom;
  $('#cover-preview').dataset.coverTone = tone;
  preview.classList.toggle('is-illustrated', !custom);
  preview.classList.toggle('is-brand', brand);
  path.setCustomValidity('');
  if (!custom) {
    preview.innerHTML = coverArt(illustration, true);
    caption.textContent = `${postCovers.illustrations[illustration]} · ${color}`;
    return;
  }
  preview.replaceChildren();
  if (!image || !state.assets.includes(image)) {
    const message = image ? '素材库中没有这张图片，请检查路径' : '请选择或上传封面图片';
    path.setCustomValidity(message);
    preview.textContent = message;
    caption.textContent = '';
    return;
  }
  const img = document.createElement('img');
  img.alt = '';
  img.addEventListener('error', () => {
    if (!preview.contains(img)) return;
    preview.textContent = '图片加载失败，请重新选择';
    path.setCustomValidity(preview.textContent);
  });
  img.src = '/asset' + image;
  preview.append(img);
  caption.textContent = `${image.split('/').pop()} · ${color}`;
}

function renderPaths() {
  $('#editor').innerHTML = `<form id="content-form" novalidate>
    <div data-stage="0">
      <div class="editor-header"><div><h2>分类目录</h2><small>按语言和文章的第一个分类匹配。修改规则只影响新文章和新译文。</small></div>
      <button type="button" id="add-rule">${icon('plus')}添加规则</button></div>
      <div class="path-row path-head" aria-hidden="true"><span>语言</span><span>分类</span><span>源目录</span><span>网站目录</span><span>操作</span></div>
      <div id="path-rules"></div>
      <p class="editor-note">目录可用小写英文、数字、连字符和斜杠。网站会自动补上 /en/、/ja/ 等语言前缀。</p>
    </div>
    <div data-stage="1">
      <div class="editor-header"><div><h2>日期与编号</h2><small>按发布日期生成八位日期目录。同一目录、同一天按首次保存顺序编号，草稿也占用序号。</small></div></div>
      <div class="form-grid">
        ${input('prefix', '文件名前缀', draft.prefix, 'required spellcheck="false"')}
        ${input('trialDate', '预览日期（仅用于试算）', new Date().toLocaleDateString('sv-SE'), 'type="date"')}
      </div>
      <div class="path-examples">
        <h3>下一篇文章的路径</h3><div id="path-examples" aria-live="polite"></div>
      </div>
      <p class="editor-note">共用源目录的分类或语言共用编号。预览不会占号，也不会移动已有文件。</p>
    </div>${saveBar()}</form>`;
  const list = $('#path-rules');
  function renderRows() {
    list.innerHTML =
      draft.rules
        .map((rule, index) => {
          const options = state.locales
            .map(
              ({ code, label }) =>
                `<option value="${escapeHtml(code)}" ${rule.locale === code ? 'selected' : ''}>${escapeHtml(label)}</option>`,
            )
            .join('');
          return `<div class="path-row" data-rule="${index}">
        <label><span>语言</span><select name="locale-${index}" data-field="locale">${options}</select></label>
        <label><span>分类</span><input name="category-${index}" data-field="category" value="${escapeHtml(rule.category)}" placeholder="填写分类" required></label>
        <label><span>源目录</span><input name="directory-${index}" data-field="directory" value="${escapeHtml(rule.directory)}" placeholder="如 gonggao" required spellcheck="false"></label>
        <code class="rule-url"></code>
        <button type="button" data-remove>移除</button>
      </div>`;
        })
        .join('') || '<p class="editor-note">还没有绑定目录，请添加规则。</p>';
    for (const row of list.querySelectorAll('[data-rule]')) updateRow(row);
  }
  function updateRow(row) {
    const rule = draft.rules[row.dataset.rule];
    const directory = paths.directoryName(rule.directory);
    row.classList.toggle('removed', !!rule.removed);
    for (const field of row.querySelectorAll('[data-field]')) field.disabled = !!rule.removed;
    row.querySelector('[data-remove]').textContent = rule.removed ? '撤销' : '移除';
    row.querySelector('.rule-url').textContent = rule.removed
      ? '待移除'
      : paths.validDirectory(directory)
        ? paths.publicPath(rule.locale, directory)
        : '请检查目录';
  }
  $('#add-rule').onclick = () => {
    draft.rules.push({ locale: draft.rules.at(-1)?.locale || 'zh-CN', category: '', directory: '' });
    renderRows();
    markDirty();
    list.lastElementChild.querySelector('[data-field=category]').focus();
  };
  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove]');
    if (!button) return;
    const row = button.closest('[data-rule]');
    const rule = draft.rules[row.dataset.rule];
    rule.removed = !rule.removed;
    updateRow(row);
    markDirty();
  });
  function editRule({ target }) {
    const key = target.dataset.field;
    if (key) {
      const row = target.closest('[data-rule]');
      draft.rules[row.dataset.rule][key] = target.value;
      updateRow(row);
      markDirty();
    } else if (target.name === 'prefix' || target.name === 'trialDate') {
      if (target.name === 'prefix') {
        draft.prefix = target.value;
        markDirty();
      }
      previewPaths();
    }
  }
  $('#content-form').addEventListener('input', editRule);
  $('#content-form').addEventListener('change', editRule);
  renderRows();
  setupForm();
}

function activeSettings() {
  return paths.normalizeSettings(
    {
      rules: draft.rules.filter((rule) => !rule.removed),
      prefix: stage === 0 ? state.pathSettings.prefix : draft.prefix,
    },
    state.locales,
  );
}

function previewPaths() {
  const preview = $('#path-examples');
  try {
    const settings = activeSettings();
    const date = $('[name=trialDate]').value;
    preview.innerHTML =
      settings.rules
        .map(({ locale, category }) => {
          const slug = paths.nextPath(settings, state.posts, locale, category, date);
          return `<div><span>${escapeHtml(langName(locale))} · ${escapeHtml(category)}</span><code>${escapeHtml(paths.publicPath(locale, slug))}</code></div>`;
        })
        .join('') || '所有绑定都已移除，新文章需要手动填写路径。';
  } catch (error) {
    preview.textContent = error.message;
  }
}

function pathSummary(settings) {
  const before = state.pathSettings;
  const lines = [];
  const match = (rules, rule) => rules.find((r) => r.locale === rule.locale && r.category === rule.category);
  const label = (rule) => langName(rule.locale) + ' · ' + rule.category;
  for (const old of before.rules) {
    if (!match(settings.rules, old)) lines.push([label(old), '移除 /' + old.directory + '/']);
  }
  for (const rule of settings.rules) {
    const old = match(before.rules, rule);
    if (old?.directory !== rule.directory)
      lines.push([label(rule), (old ? '/' + old.directory + '/ → ' : '新增 ') + '/' + rule.directory + '/']);
  }
  if (before.prefix !== settings.prefix) lines.push(['文件名前缀', before.prefix + ' → ' + settings.prefix]);
  lines.push(['生效范围', '仅限新建文章和译文，保留现有文件与路径。']);
  return lines;
}

function setupPostPath() {
  const form = $('#content-form');
  const { lang, category, date, slug, pathMode } = form.elements;
  const settings = state.pathSettings;
  const choices = $('#category-options');
  choices.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || category.value === button.value) return;
    category.value = button.value;
    category.dispatchEvent(new Event('input', { bubbles: true }));
  });
  let previous = lang.value,
    manual = '';
  function updatePath(event) {
    if (event && ![lang, category, date, slug, pathMode].includes(event.target)) return;
    if (isNew && previous !== lang.value) category.value = paths.categoryFor(settings, lang.value, category.value.trim());
    if (!event || previous !== lang.value) {
      choices.innerHTML = settings.rules
        .filter((rule) => rule.locale === lang.value)
        .map(({ category }) => `<button type="button" value="${escapeHtml(category)}">${escapeHtml(category)}</button>`)
        .join('');
    }
    for (const choice of choices.querySelectorAll('button'))
      choice.setAttribute('aria-pressed', String(choice.value === category.value.trim()));
    previous = lang.value;
    let hint = '已有文件的路径已锁定，修改日期或分类不会移动文件。';
    if (isNew && pathMode.value === 'auto') {
      slug.readOnly = true;
      try {
        slug.value = paths.nextPath(settings, state.posts, lang.value, category.value, date.value) || '';
        hint = slug.value
          ? '按语言、分类和发布日期分配。首次保存后路径固定。'
          : '该语言和分类未绑定目录。请在「文章路径」添加规则，或切换到手动填写。';
      } catch (error) {
        slug.value = '';
        hint = error.message;
      }
    } else if (isNew) {
      if (slug.readOnly) slug.value = manual;
      slug.readOnly = false;
      manual = slug.value;
      hint = '填写目录和文件名，无需语言前缀或 .md 后缀。保存后路径固定。';
    }
    $('#post-path-url').textContent = slug.value.trim() ? paths.publicPath(lang.value, slug.value.trim()) : '等待填写路径';
    $('#post-path-note').textContent = hint;
  }
  form.addEventListener('input', updatePath);
  form.addEventListener('change', updatePath);
  updatePath();
}

function renderEditor() {
  if (section === 'languages') return renderDictionary();
  const heading = isNew
    ? section === 'posts'
      ? '新文章'
      : '新作品'
    : section === 'posts'
      ? draft.meta.title
      : draft.text['zh-CN']?.title || draft.id;
  let fields;
  if (section === 'posts') {
    const m = draft.meta;
    fields = `<div data-stage="2"><div class="form-grid">
      <div class="full">${input('title', '文章标题', m.title, 'required placeholder="输入标题"')}</div>
      ${input('date', '发布日期', m.date, 'required placeholder="YYYY-MM-DD HH:mm:ss"')}
      <label>内容语言<select name="lang" ${draft.translationSource ? 'disabled' : ''}>${state.locales.map((l) => `<option value="${escapeHtml(l.code)}">${escapeHtml(l.label)}${l.status === 'live' ? '' : '（草稿）'}</option>`).join('')}</select></label>
      <div>${input('category', '分类', m.categories?.[0] || '', 'autocomplete="off"')}<div id="category-options" role="group" aria-label="已绑定分类"></div></div>
      <div>${input('tags', '标签（以逗号分隔）', (m.tag || m.tags || []).join(', '))}</div>
    </div>
    <div class="post-path">
      <div class="path-fields">
        ${isNew ? '<label>分配方式<select name="pathMode"><option value="auto">自动分配</option><option value="manual">手动填写</option></select></label>' : ''}
        ${input('slug', '文章路径', draft.slug, 'readonly placeholder="目录/日期/文件名" spellcheck="false" aria-describedby="post-path-note"')}
      </div>
      <div class="path-url">${icon('folder')}<code id="post-path-url" aria-live="polite"></code></div>
      <p class="field-note" id="post-path-note"></p>
    </div>
    <div class="checks">
      ${checkbox('draft', '草稿（不生成公开页面）', !!m.draft)}
      ${checkbox('listed', '显示在该语言文章列表', !!m.lang)}
      ${checkbox('pinned', '在新闻页置顶', m.pinned === true)}
    </div>
    <p class="editor-note" id="visibility"></p>
    <div class="relation-field full"><span>语言版本</span><p>${escapeHtml(m.translationKey || (draft.translationSource ? '保存时与原文绑定' : '尚未绑定'))}</p>${!isNew ? '<button type="button" id="open-relations">查看关系与绑定文章</button>' : '<small>保存后可管理文章关系。</small>'}</div></div>
    <div data-stage="3">${coverEditor(m)}${bodyEditor()}</div>`;
  } else {
    const w = draft,
      t = w.text[workLocale] || {};
    fields = `<div data-stage="1"><div class="form-grid">
      ${input('id', '作品 ID', w.id, `${isNew ? '' : 'readonly'} required placeholder="my-project"`)}
      ${input('href', '访问地址', w.href, 'required placeholder="/works/ 或 https://…"')}
      ${assetField('cover', '封面', w.cover)}${assetField('logo', 'Logo（可选）', w.logo || '')}</div>
      <div class="checks">${checkbox('enabled', '公开展示', w.enabled)}${checkbox('homeFeatured', '首页精选', w.homeFeatured)}${checkbox('pageFeatured', '作品页推荐', w.pageFeatured)}</div>
      <p class="editor-note">未公开的作品可以保留不完整的译文。公开前请填齐所有已接入语言的内容。</p></div>
      <div data-stage="2"><div class="locale-tabs" aria-label="作品语言">${state.locales.map((l) => `<button type="button" data-work-locale="${escapeHtml(l.code)}" aria-pressed="${workLocale === l.code}">${escapeHtml(l.label)}<small>${w.bodies[l.code]?.trim() ? '已有正文' : '待补充正文'}</small></button>`).join('')}</div>
      <div class="form-grid">${input('title', '作品名称', t.title)}${input('subtitle', '副标题（可选）', t.subtitle)}${input('category', '分类', t.category)}${input('cta', '访问按钮文字', t.cta)}<div class="full">${area('description', '作品简介', 'rows="3"')}</div></div>
      <p class="editor-note">切换语言会保留输入。公开时，除副标题外均需填写，正文从二级标题开始。</p>${bodyEditor()}</div>`;
  }
  $('#editor').innerHTML =
    `<form id="content-form" novalidate><div class="editor-header"><div><h2>${escapeHtml(heading)}</h2><small>${isNew ? '新建内容' : escapeHtml(selected)}</small></div>${section === 'posts' && !isNew ? '<button type="button" id="new-translation">新建译文</button>' : ''}</div>${fields}${saveBar()}</form>`;
  if (section === 'posts') {
    $('[name=lang]').value = postLanguage(draft);
    setupPostPath();
    $('#content-form').addEventListener('input', (event) => {
      if (event.target.closest('.cover-editor') || ['lang', 'date', 'pinned', 'category', 'slug', 'pathMode'].includes(event.target.name))
        previewCover();
    });
    previewCover();
    function visibility() {
      const pending = state.locales.find((l) => l.code === $('[name=lang]').value)?.status !== 'live';
      const box = $('[name=draft]');
      if (pending) box.checked = true;
      box.disabled = pending;
      $('#visibility').textContent = pending
        ? '该语言准备中，只能保存草稿。'
        : box.checked
          ? '草稿不会生成页面，列表和置顶设置暂不生效。'
          : !$('[name=listed]').checked
            ? '仅生成独立页面，不加入语言列表，置顶设置暂不生效。'
            : '下次构建将生成公开页面并加入文章列表。';
    }
    $('#content-form').addEventListener('change', visibility);
    visibility();
  }
  // Assign through the DOM so HTML parsing cannot strip a leading newline from Markdown.
  $('[name=body]').value = section === 'posts' ? draft.body : draft.bodies[workLocale] || '';
  if (section === 'works') $('[name=description]').value = draft.text[workLocale]?.description || '';
  $('#content-form').addEventListener('input', markDirty);
  $('#content-form').addEventListener('change', markDirty);
  $('#markdown').addEventListener('input', clearPreview);
  document.querySelectorAll('[data-work-locale]').forEach((button) =>
    button.addEventListener('click', () => {
      collect();
      workLocale = button.dataset.workLocale;
      renderEditor();
    }),
  );
  document
    .querySelectorAll('[data-pick]')
    .forEach((button) => button.addEventListener('click', () => openAssets(button.dataset.pick)));
  document.querySelectorAll('[data-insert]').forEach((button) =>
    button.addEventListener('click', () => {
      const type = button.dataset.insert;
      if (type === 'image') return openAssets('body');
      const body = $('[name=body]'),
        text = body.value.slice(body.selectionStart, body.selectionEnd);
      if (type === 'button') return openButtonEditor(body, text);
      insert(
        { heading: `\n## ${text || '标题'}\n`, bold: `**${text || '文字'}**`, link: `[${text || '链接文字'}](https://)` }[type],
      );
    }),
  );
  setupForm();
  $('#preview').addEventListener('click', preview);
  $('#new-translation')?.addEventListener('click', async () => {
    if (await mayLeave()) openTranslation(selected);
  });
  $('#open-relations')?.addEventListener('click', async () => {
    if (await mayLeave()) {
      const slug = selected;
      section = 'relations';
      setSection();
      select(slug);
    }
  });
}
function collect() {
  if (!draft || section === 'languages') return;
  const form = $('#content-form'),
    value = (name) => form.elements.namedItem(name)?.value || '',
    checked = (name) => form.elements.namedItem(name)?.checked || false;
  if (section === 'notice') {
    draft.enabled = checked('enabled');
    draft.style = value('style');
    draft.content[selected] = { text: value('text'), link: value('link').trim(), href: value('href').trim() };
    return;
  }
  if (section === 'posts') {
    if (isNew) {
      draft.slug = value('slug').trim();
      draft.pathMode = value('pathMode');
    }
    const m = draft.meta;
    m.title = value('title');
    m.date = value('date');
    if (value('category').trim() !== (m.categories?.[0] || ''))
      m.categories = [value('category').trim(), ...(m.categories?.slice(1) || [])].filter(Boolean);
    if (value('tags') !== (m.tag || m.tags || []).join(', '))
      m[Object.hasOwn(m, 'tags') && !Object.hasOwn(m, 'tag') ? 'tags' : 'tag'] = value('tags')
        .split(/[,，]/)
        .map((t) => t.trim())
        .filter(Boolean);
    const lang = value('lang');
    delete m.lang;
    delete m.language;
    m[checked('listed') ? 'lang' : 'language'] = lang;
    if (checked('draft') || Object.hasOwn(m, 'draft')) m.draft = checked('draft');
    if (value('body') !== draft.body.replaceAll('\r\n', '\n')) draft.body = value('body');
    const fields = coverFields();
    const previous = postCovers.resolvePostCover(m);
    if (
      isNew ||
      previous.image !== (fields.cover ?? '') ||
      (!fields.cover && previous.illustration !== fields.coverIllustration) ||
      previous.tone !== (fields.coverTone ?? 'auto')
    ) {
      delete m.cover;
      delete m.coverIllustration;
      delete m.coverTone;
      Object.assign(m, fields);
    }
    if (checked('pinned') || Object.hasOwn(m, 'pinned')) m.pinned = checked('pinned');
  } else {
    if (isNew) draft.id = value('id').trim();
    for (const key of ['href', 'cover', 'logo']) draft[key] = value(key).trim();
    for (const key of ['enabled', 'homeFeatured', 'pageFeatured']) draft[key] = checked(key);
    const text = { ...draft.text[workLocale] };
    for (const key of ['title', 'subtitle', 'category', 'description', 'cta']) {
      if (value(key) !== (text[key] ?? '')) text[key] = value(key);
    }
    if (Object.keys(text).length) draft.text[workLocale] = text;
    if (value('body') !== (draft.bodies[workLocale] || '').replaceAll('\r\n', '\n')) draft.bodies[workLocale] = value('body');
  }
}

function showStage() {
  showSteps();
  studioStatus();
  document.querySelectorAll('[data-stage]').forEach((part) => (part.hidden = Number(part.dataset.stage) !== stage));
  const steps = sections[section].steps,
    back = $('[data-back]'),
    submit = $('.save-bar .primary');
  if (section === 'paths' && stage === 1) previewPaths();
  const firstStepForm = section === 'notice' || section === 'paths';
  back.hidden = firstStepForm && stage === 0;
  back.innerHTML = icon('left') + ((section === 'posts' ? stage === 2 : stage === 1 && !firstStepForm) ? '返回列表' : '上一步');
  const last = stage === steps.length - 2;
  submit.innerHTML = (last ? '核对修改' : '下一步 · ' + steps[stage + 1]) + icon('arrow');
  submit.disabled = last && !dirty && !isNew;
}
async function backToList() {
  if (!(await mayLeave())) return;
  if (section === 'posts' && returnToAll) postLocale = null;
  resetEditor();
  renderList();
  focusPage();
}
function setupForm() {
  const form = $('#editor form');
  form.addEventListener('submit', advance);
  $('[data-back]').addEventListener('click', () => {
    if (busy) return;
    if (stage === (section === 'posts' ? 2 : 1) && section !== 'notice' && section !== 'paths') return backToList();
    stage--;
    showStage();
    focusPage();
  });
  showStage();
}
function validStage(form) {
  for (const field of form.querySelectorAll(`[data-stage="${stage}"] :is(input,textarea,select)`)) {
    if (field.disabled) continue;
    if (!field.reportValidity()) return false;
    if (field.required && !field.value.trim()) {
      studioStatus('请填写必填内容，不能只输入空格。', true);
      field.focus();
      return false;
    }
  }
  function invalid(name, message) {
    studioStatus(message, true);
    form.elements.namedItem(name).focus();
    return false;
  }
  if (section === 'paths') {
    try {
      activeSettings();
    } catch (error) {
      studioStatus(error.message, true);
      return false;
    }
  }
  if (section === 'posts' && stage === 2) {
    if (!Number.isFinite(postTime({ meta: { date: form.elements.date.value.trim() } })))
      return invalid('date', '请填写有效日期，例如 2026-09-12 或 2026-09-12 10:00:00。');
    if (isNew) {
      const slug = form.elements.slug.value.trim();
      if (!slug && form.elements.pathMode.value === 'auto') return invalid('category', $('#post-path-note').textContent);
      if (!slug.includes('/') || !paths.validDirectory(slug))
        return invalid('slug', '路径需使用小写目录和名称，例如 gonggao/20261225/post-1，请避开系统路由。');
      if (state.posts.some((p) => p.slug === slug)) return invalid('slug', '文章路径已存在，请换一个名称。');
    }
  }
  if (section === 'works' && stage === 1) {
    const id = form.elements.namedItem('id').value.trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) return invalid('id', '作品 ID 仅使用小写字母、数字和连字符。');
    if (isNew && state.works.some((w) => w.id === id)) return invalid('id', '作品 ID 已存在。');
    if (!/^(\/(?!\/)|https?:\/\/)\S+/i.test(form.elements.href.value.trim()) && form.elements.href.value.trim() !== '/')
      return invalid('href', '请使用站内路径或完整的 HTTP(S) 地址。');
    for (const name of ['cover', 'logo']) {
      const value = form.elements[name].value.trim();
      if (value && !state.assets.includes(value)) return invalid(name, '图片路径不存在，请从素材库选择图片。');
    }
  }
  return true;
}
function validTranslations() {
  if (section === 'works' && draft.enabled) {
    for (const locale of state.locales.filter((l) => l.status === 'live')) {
      const code = locale.code;
      const fields = { title: '名称', category: '分类', description: '简介', cta: '访问按钮文字', body: '正文' };
      const missing = Object.keys(fields).find(
        (name) => !(name === 'body' ? draft.bodies[code] : draft.text[code]?.[name])?.trim(),
      );
      if (missing) {
        workLocale = code;
        renderEditor();
        studioStatus(`请补充 ${locale.label} 的作品${fields[missing]}。`, true);
        $(`[name=${missing}]`).focus();
        return false;
      }
    }
  }
  if (section === 'notice') {
    for (const [code, entry] of Object.entries(draft.content)) {
      const target =
        draft.enabled && !entry.text.trim()
          ? 'text'
          : !!entry.href.trim() !== !!entry.link.trim()
            ? entry.href.trim()
              ? 'link'
              : 'href'
            : null;
      if (target) {
        selected = code;
        renderNotice();
        studioStatus(
          `${langName(code)}${target === 'text' ? ' 的通知正文不能为空。' : ' 的链接文字和地址需同时填写或同时留空。'}`,
          true,
        );
        $(`[name=${target}]`).focus();
        return false;
      }
    }
  }
  return true;
}
function summary() {
  if (section === 'posts') {
    const m = draft.meta,
      old = state.posts.find((p) => p.slug === selected);
    const visibility = (p) =>
      postStatus(p) === '公开'
        ? p.meta.pinned
          ? '公开 · 置顶'
          : '公开 · 加入列表'
        : p.meta.draft
          ? '草稿 · 不生成页面'
          : '独立页面 · 不加入列表';
    const cover = postCovers.resolvePostCover(m);
    const lines = [
      ['标题', m.title],
      ['语言', langName(postLanguage(draft))],
      [
        '显示状态',
        old && visibility(old) !== visibility(draft) ? visibility(old) + ' → ' + visibility(draft) : visibility(draft),
      ],
      ['发布日期', m.date],
      ['文章路径', paths.publicPath(postLanguage(draft), draft.slug)],
      ['分类与标签', [...(m.categories || []), ...(m.tag || m.tags || [])].join('、') || '无'],
      ['封面', (cover.image || postCovers.illustrations[cover.illustration]) + ' · ' + (cover.tone === 'auto' ? '自动配色' : postCovers.tones[cover.tone])],
      ['正文', `${draft.body.trim().length} 字符${old ? (old.body === draft.body ? ' · 未修改' : ' · 已修改') : ''}`],
    ];
    if (draft.translationSource) lines.push(['绑定原文', draft.translationSource]);
    return lines;
  }
  if (section === 'works')
    return [
      ['作品 ID', draft.id],
      ['访问地址', draft.href],
      [
        '展示',
        draft.enabled
          ? ['公开', draft.homeFeatured ? '首页精选' : '', draft.pageFeatured ? '作品页推荐' : ''].filter(Boolean).join(' · ')
          : '不公开',
      ],
      ['封面', draft.cover],
      ['Logo', draft.logo || '无'],
      ...state.locales.map((l) => [l.label, draft.text[l.code]?.title || '未填写']),
    ];
  if (section === 'notice')
    return [
      ['全站通知', draft.enabled ? '所有语言、所有页面显示' : '全部隐藏'],
      ['样式', { bar: '底部通栏', pill: '悬浮胶囊', note: '左上便签' }[draft.style]],
      ...Object.entries(draft.content).map(([code, c]) => [
        langName(code),
        [c.text || '空白', c.link, c.href].filter(Boolean).join(' · '),
      ]),
    ];
  const changes = changedEntries();
  return [
    ['语言', langName(draft.locale)],
    ['修改文案', changes.length + ' 项'],
    ...changes.map((e) => [e.path.join('.'), e.value || '（清空）']),
  ];
}
function changedEntries() {
  const previous = new Map(state.dictionaries[draft.locale].map((e) => [JSON.stringify(e.path), e.value]));
  return draft.entries.filter((e) => (previous.get(JSON.stringify(e.path)) ?? '') !== e.value);
}

// Review and write the same snapshot, including the revision that was used to edit it.
async function reviewWrite(endpoint, data, title, lines, options = {}) {
  if (busy) return null;
  const payload = copy({ ...data, revision: state.revision });
  const dialog = $('#review-dialog'),
    confirm = $('#review-confirm'),
    cancel = $('#review-cancel'),
    status = $('#review-status'),
    content = $('#review-content');
  const stepReview = !['locale', 'upload'].includes(endpoint);
  if (stepReview) showSteps(true);
  busy = true;
  $('#review-title').textContent = title;
  content.innerHTML = `<dl>${lines.map(([key, value]) => `<div><dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}</dl>`;
  if (options.image) {
    const image = document.createElement('img');
    image.src = options.image;
    image.alt = '上传预览';
    content.prepend(image);
  }
  status.className = '';
  status.textContent = '正在校验内容和文件版本…';
  confirm.textContent = options.action || '确认保存到本地';
  confirm.disabled = true;
  cancel.disabled = false;
  let dismiss;
  const closed = new Promise((resolve) => {
    dismiss = resolve;
  });
  dialog.oncancel = (event) => {
    event.preventDefault();
    if (!cancel.disabled) cancel.click();
  };
  dialog.onclose = () => {
    if (!dialog.open) dismiss();
  };
  cancel.onclick = () => {
    dialog.close('cancel');
    dismiss();
  };
  dialog.returnValue = 'cancel';
  dialog.showModal();
  try {
    const review = await Promise.race([api('review/' + endpoint, payload), closed.then(() => null)]);
    if (!review || !dialog.open) return null;
    if (endpoint === 'upload' ? !review.directory : !Array.isArray(review.files))
      throw new Error('未收到有效的校验结果，请重新载入工作台。');
    if (review.files) {
      if (!review.files.length) {
        status.textContent = '内容没有变化，无需写入。';
        await closed;
        return null;
      }
      content.insertAdjacentHTML(
        'beforeend',
        `<h3>将写入 ${review.files.length} 个文件</h3><ul>${review.files.map((item) => `<li>${item.create ? '新建' : '更新'} <code>${escapeHtml(item.file)}</code></li>`).join('')}</ul>`,
      );
    }
    status.textContent = review.directory
      ? `素材将保存至 ${review.directory}，取消后续编辑不会删除素材。`
      : '保存前自动备份旧文件，仅写入本地，不会发布网站。';
    confirm.disabled = false;
    const decision = await Promise.race([
      closed.then(() => false),
      new Promise((resolve) => {
        confirm.onclick = () => resolve(true);
      }),
    ]);
    if (!decision) return null;
    confirm.disabled = true;
    cancel.disabled = true;
    status.textContent = '正在写入本地文件…';
    const result = await api(endpoint, payload);
    dialog.close();
    return result;
  } catch (error) {
    if (!dialog.open) return null;
    confirm.disabled = true;
    cancel.disabled = false;
    status.textContent = error.message;
    status.className = 'error';
    cancel.focus();
    await closed;
    return null;
  } finally {
    busy = false;
    confirm.onclick = null;
    dialog.onclose = null;
    if (stepReview) showSteps();
  }
}
async function refreshAfterSave(result, key) {
  dirty = false;
  busy = true;
  $('.shell').inert = true;
  try {
    await load();
    if (key !== undefined) select(key);
    else {
      renderList();
      focusPage();
    }
    studioStatus(result.backup ? `已保存到本地。备份位置 ${result.backup}` : '内容没有变化，无需写入。');
  } catch (error) {
    studioStatus(`文件已保存，但载入最新内容失败。请重新载入。${error.message}`, true);
  } finally {
    busy = false;
    $('.shell').inert = false;
  }
}
async function advance(event) {
  event.preventDefault();
  if (busy || !validStage(event.currentTarget)) return;
  if (stage < sections[section].steps.length - 2) {
    stage++;
    showStage();
    focusPage();
    return;
  }
  if (!dirty && !isNew) return;
  if (section === 'paths') {
    const settings = activeSettings();
    const result = await reviewWrite('article-paths', { settings }, '核对文章路径', pathSummary(settings));
    if (result) await refreshAfterSave(result, selected);
    return;
  }
  collect();
  if (!validTranslations()) return;
  const key =
    section === 'posts' ? draft.slug : section === 'works' ? draft.id : section === 'notice' ? selected : draft.locale;
  const payload =
    section === 'posts'
      ? { ...draft, isNew }
      : section === 'works'
        ? { work: { ...draft, bodies: undefined }, bodies: draft.bodies, isNew }
        : section === 'languages'
          ? { locale: draft.locale, entries: changedEntries() }
          : draft;
  const endpoint = { posts: 'post', works: 'work', notice: 'notice', languages: 'dictionary' }[section];
  const result = await reviewWrite(endpoint, payload, `核对${sections[section].name}${isNew ? '信息' : '修改'}`, summary());
  if (result) await refreshAfterSave(result, key);
}
function renderNotice() {
  const styles = [
    ['bar', '底部通栏', '固定在窗口底部，铺满整行'],
    ['pill', '悬浮胶囊', '底部居中，宽度随短消息变化'],
    ['note', '左上便签', '显示在页面上方，随页面滚动离开'],
  ];
  const current = draft.content[selected];
  const icon = (file, id) =>
    `<svg class="ui-icon" aria-hidden="true" viewBox="0 0 ${file === 'library' ? '1024 1024' : '24 24'}"><use href="/asset/img/icon/${file}.svg#icon-${id}"></use></svg>`;
  $('#editor').innerHTML = `<form id="content-form" novalidate><div data-stage="0">
    <div class="checks">${checkbox('enabled', '在所有语言的全部页面显示通知', draft.enabled)}</div>
    <p class="editor-note">访客关闭后，切换页面或语言都会保持隐藏。强制刷新或更新通知文案后会再次显示。</p>
    <fieldset class="notice-styles"><legend>显示样式</legend>
      ${styles.map(([id, title, hint]) => `<label><input type="radio" name="style" value="${id}" ${draft.style === id ? 'checked' : ''}><b>${title}</b><small>${hint}</small></label>`).join('')}
    </fieldset>
    </div><div data-stage="1"><div class="locale-tabs" aria-label="通知语言">${Object.keys(draft.content)
      .map(
        (code) =>
          `<button type="button" data-notice-locale="${escapeHtml(code)}" aria-pressed="${selected === code}">${escapeHtml(langName(code))}</button>`,
      )
      .join('')}</div>
    <div class="form-grid">
      <div class="full">${area('text', '通知正文', 'rows="2"')}</div>
      ${input('link', '链接文字（可选）', current.link)}${input('href', '链接地址（可选）', current.href, 'placeholder="/privacy/ 或 https://…"')}
    </div>
    <p class="editor-note">各语言分别填写正文和链接，切换语言会保留输入。只显示文字时，请清空两个链接字段。保存会同步更新语言字典。</p>
    </div><div class="notice-preview" aria-label="通知预览">
      <span class="preview-label"></span>
      <div class="privacy-notice" aria-hidden="true">
        <span class="notice-stamp">${icon('library', 'youxiang')}<b>NOTICE</b></span>
        <p class="notice-message"><span></span><a><span></span>${icon('extensions', 'arrow-up-right')}</a></p>
        <span data-dismiss-notice>${icon('library', 'close')}</span>
      </div>
    </div>${saveBar()}</form>`;
  const form = $('#content-form');
  form.elements.text.value = current.text;
  const draw = () => {
    const copy = draft.content[selected];
    $('.preview-label').textContent = draft.enabled ? '样式预览' : '样式预览 · 全站已隐藏';
    $('.notice-preview .privacy-notice').dataset.noticeStyle = draft.style;
    $('.notice-message > span').textContent = copy.text;
    $('.notice-message a').hidden = !copy.link;
    $('.notice-message a span').textContent = copy.link;
  };
  const edit = () => {
    collect();
    markDirty();
    draw();
  };
  form.addEventListener('input', edit);
  form.addEventListener('change', edit);
  setupForm();
  form.querySelectorAll('[data-notice-locale]').forEach((button) =>
    button.addEventListener('click', () => {
      collect();
      selected = button.dataset.noticeLocale;
      renderNotice();
      if (dirty) markDirty();
    }),
  );
  draw();
}
function renderDictionary() {
  const base = state.dictionaries['zh-CN'] || [],
    byKey = new Map(draft.entries.map((e) => [JSON.stringify(e.path), e]));
  for (const entry of base)
    if (!byKey.has(JSON.stringify(entry.path))) {
      const added = { path: entry.path, value: '' };
      draft.entries.push(added);
      byKey.set(JSON.stringify(entry.path), added);
    }
  const translated = draft.entries.filter((e) => e.value.trim()).length;
  $('#editor').innerHTML =
    `<form id="dictionary-form" novalidate><div class="translation-heading"><h2>${escapeHtml(langName(draft.locale))}</h2><span class="translation-progress">${translated} / ${draft.entries.length} 项已填写</span></div><p class="editor-note">此处管理现有站点 YAML 文案。组件内尚未抽出的固定文字不会自动出现在这里。空白项代表待翻译；不会自动机器翻译。</p><label>查找文案键或内容<input id="translation-search" type="search" placeholder="例如 index.about"></label><div id="translation-rows"></div>${saveBar()}</form>`;
  const draw = () => {
    const q = $('#translation-search').value.toLowerCase();
    $('#translation-rows').innerHTML = draft.entries
      .map((entry, index) => ({
        entry,
        index,
        source: base.find((e) => JSON.stringify(e.path) === JSON.stringify(entry.path))?.value || '',
      }))
      .filter(({ entry, source }) => `${entry.path.join('.')} ${entry.value} ${source}`.toLowerCase().includes(q))
      .map(
        ({ entry, index, source }) =>
          `<label class="translation-row"><code>${escapeHtml(entry.path.join('.'))}</code>${draft.locale !== 'zh-CN' ? `<p>${escapeHtml(source)}</p>` : ''}<textarea data-entry="${index}" aria-label="${escapeHtml(entry.path.join('.'))}"></textarea></label>`,
      )
      .join('');
    $('#translation-rows')
      .querySelectorAll('textarea')
      .forEach((el) => {
        el.value = draft.entries[Number(el.dataset.entry)].value;
        el.addEventListener('input', () => {
          draft.entries[Number(el.dataset.entry)].value = el.value;
          markDirty();
          $('.translation-progress').textContent =
            `${draft.entries.filter((e) => e.value.trim()).length} / ${draft.entries.length} 项已填写`;
        });
      });
  };
  draw();
  $('#translation-search').addEventListener('input', draw);
  setupForm();
}
function insert(text) {
  const field = $('[name=body]');
  field.setRangeText(text, field.selectionStart, field.selectionEnd, 'end');
  field.focus();
  field.dispatchEvent(new Event('input', { bubbles: true }));
}
function openButtonEditor(body, selection) {
  const dialog = $('#button-dialog'),
    form = $('#button-form');
  const label = form.elements.buttonLabel,
    href = form.elements.buttonHref;
  const start = body.selectionStart,
    end = body.selectionEnd,
    source = body.value;
  const lineStart = source.slice(0, start).lastIndexOf('\n') + 1;
  const lineEnd = source.indexOf('\n', end);
  const line = source.slice(lineStart, lineEnd === -1 ? source.length : lineEnd);
  const editing = parseButton(line);
  const existing = editing || parseButton('::button' + selection.trim());
  const submit = form.querySelector('[type=submit]');
  $('#button-title').textContent = editing ? '编辑按钮' : '插入按钮';
  submit.textContent = editing ? '更新按钮' : '插入正文';
  label.value = existing?.label ?? selection.trim().replace(/\s+/g, ' ');
  href.value = existing?.href ?? '';
  function update() {
    const text = label.value.trim(),
      url = href.value.trim(),
      destination = buttonDestination(url);
    const hint = $('#button-hint');
    hint.textContent =
      destination === 'internal'
        ? '站内链接 · 在当前页打开'
        : destination === 'external'
          ? '站外链接 · 在新标签页打开'
          : '请输入以 / 开头的站内路径、#锚点或完整的 https://、http:// 地址。';
    hint.classList.toggle('error', Boolean(url && !destination));
    href.setAttribute('aria-invalid', String(Boolean(url && !destination)));
    submit.disabled = !text || !destination;
    $('.button-sample .article-button').textContent = text || '按钮预览';
    $('#button-source').textContent = formatButton(text || '按钮文字', url || '/privacy/');
  }
  form.oninput = update;
  form.onsubmit = (event) => {
    event.preventDefault();
    update();
    if (submit.disabled) return;
    const from = editing ? lineStart : start,
      to = editing ? lineStart + line.length : end;
    const before = source.slice(0, from),
      after = source.slice(to);
    const leading = before && !before.endsWith('\n') ? '\n\n' : '';
    const trailing = after.startsWith('\n') ? '' : after ? '\n\n' : '\n';
    dialog.close();
    body.setRangeText(leading + formatButton(label.value, href.value) + trailing, from, to, 'end');
    body.focus();
    body.dispatchEvent(new Event('input', { bubbles: true }));
    preview();
  };
  update();
  dialog.showModal();
  (label.value ? href : label).focus();
}
$('#button-cancel').addEventListener('click', () => $('#button-dialog').close());

let pickedAsset = null;
function openAssets(target) {
  assetTarget = target;
  $('#asset-search').value = '';
  drawAssets();
  $('#asset-dialog').showModal();
}
function drawAssets() {
  pickedAsset = null;
  $('#asset-selection').textContent = '';
  $('#asset-use').disabled = true;
  const q = $('#asset-search').value.toLowerCase();
  const results = state.assets.filter((asset) => asset.toLowerCase().includes(q));
  $('#asset-grid').innerHTML = results
    .slice(0, 120)
    .map(
      (asset) =>
        `<button type="button" aria-pressed="false" data-asset="${escapeHtml(asset)}"><img src="/asset${escapeHtml(asset)}" alt="" loading="lazy"><small>${escapeHtml(asset)}</small></button>`,
    )
    .join('');
  $('#asset-status').textContent = !results.length
    ? '没有找到图片。'
    : results.length > 120
      ? `共 ${results.length} 张，显示前 120 张，请搜索文件名。`
      : '选择一张图片，或上传 PNG、JPEG、WebP、GIF，最大 10 MB。';
}
$('#asset-grid').addEventListener('click', (event) => {
  const button = event.target.closest('[data-asset]');
  if (!button) return;
  $('#asset-grid [aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-pressed', 'true');
  pickedAsset = button.dataset.asset;
  $('#asset-selection').textContent = pickedAsset;
  $('#asset-use').disabled = false;
});
$('#asset-use').addEventListener('click', () => {
  if (pickedAsset) chooseAsset(pickedAsset);
});
function chooseAsset(asset) {
  $('#asset-dialog').close();
  if (assetTarget === 'body') insert(`\n![图片说明](${encodeURI(asset).replaceAll('(', '%28').replaceAll(')', '%29')})\n`);
  else {
    const field = $(`[name="${assetTarget}"]`);
    field.value = asset;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.focus();
  }
}
let previewRevision = 0;
function clearPreview() {
  previewRevision++;
  $('#preview-output').replaceChildren();
}
async function preview() {
  const output = $('#preview-output');
  const body = $('#markdown').value;
  const revision = ++previewRevision;
  const current = () => revision === previewRevision && output.isConnected && !output.closest('[hidden]');
  try {
    const { html } = await api('preview', { body, kind: section });
    if (!current()) return;
    // Reusing a previously hidden sandbox can leave its next document with a zero-sized body.
    const frame = document.createElement('iframe');
    frame.id = 'preview-frame';
    frame.className = 'preview';
    frame.title = '正文预览';
    frame.setAttribute('sandbox', '');
    // The sandbox has an opaque origin. Copy only the editor's own button rules.
    const buttonStyles = Array.from($('#button-styles').sheet?.cssRules ?? [], (rule) => rule.cssText).join('\n');
    frame.srcdoc = `<!doctype html><html><head>
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${location.origin} data: https:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
      <style>
        body{font:15px/1.9 system-ui;color:#243532;padding:22px;margin:0;overflow-wrap:anywhere}
        img{max-width:100%;height:auto}a{color:#15715b;pointer-events:none}pre{white-space:pre-wrap}h1,h2,h3{line-height:1.4}
        ${buttonStyles}
      </style></head><body>${html}</body></html>`;
    output.replaceChildren(frame);
    frame.scrollIntoView({ block: 'nearest' });
  } catch (error) {
    if (current()) studioStatus(error.message, true);
  }
}

function toggleNav() {
  const collapsed = document.body.classList.toggle('nav-hidden');
  $('#toggle-nav').setAttribute('aria-expanded', String(!collapsed));
}
$('#toggle-nav').addEventListener('click', toggleNav);
$('#help').addEventListener('click', () => $('#help-dialog').showModal());
document.querySelectorAll('[data-section]').forEach((button) =>
  button.addEventListener('click', async () => {
    if (!state || !(await mayLeave())) return;
    section = button.dataset.section;
    setSection();
  }),
);
$('#items').addEventListener('click', (event) => {
  const button = event.target.closest('[data-id]');
  if (!button || busy || $('.library').hidden) return;
  returnToAll = section === 'posts' && !postLocale;
  select(button.dataset.id);
});
$('#pagination').addEventListener('click', (event) => {
  const button = event.target.closest('[data-page]');
  if (!button) return;
  page += Number(button.dataset.page);
  renderList();
  $('.library').scrollIntoView({ block: 'start' });
});
$('#search').addEventListener('input', () => {
  page = 1;
  renderList();
});
$('#post-filter').addEventListener('change', () => {
  page = 1;
  renderList();
});
async function reload() {
  if (!(await mayLeave())) return;
  busy = true;
  $('.shell').inert = true;
  try {
    await load();
    setSection();
  } catch (error) {
    studioStatus(`无法连接工作台。${error.message}`, true);
  } finally {
    busy = false;
    $('.shell').inert = false;
  }
}
$('#reload').addEventListener('click', reload);
$('#back-groups').addEventListener('click', backToList);
function startNew() {
  resetEditor();
  returnToAll = false;
  isNew = true;
  workLocale = 'zh-CN';
  stage = section === 'posts' ? 2 : 1;
  draft =
    section === 'posts'
      ? {
          slug: '',
          meta: {
            title: '',
            date: new Date().toLocaleDateString('sv-SE'),
            lang: postLocale,
            categories: [paths.categoryFor(state.pathSettings, postLocale)].filter(Boolean),
            tag: [],
            draft: true,
          },
          body: '',
        }
      : {
          id: '',
          enabled: false,
          homeFeatured: false,
          pageFeatured: false,
          href: '',
          cover: '',
          logo: '',
          text: {},
          bodies: {},
        };
  renderList();
  renderEditor();
  focusPage();
}
$('#create').addEventListener('click', async () => {
  if (!(await mayLeave())) return;
  if (section === 'languages') return $('#locale-dialog').showModal();
  if (section === 'posts' && !postLocale) {
    translationSource = null;
    $('#translation-title').textContent = '新增文章';
    $('#translation-dialog p').textContent = '选择文章语言，新文章默认保存为草稿。';
    $('#translation-dialog button.primary').textContent = '开始填写';
    $('#translation-form select').innerHTML = state.locales
      .map((l) => `<option value="${escapeHtml(l.code)}">${escapeHtml(l.label)}</option>`)
      .join('');
    return $('#translation-dialog').showModal();
  }
  startNew();
});
$('#locale-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget,
    code = form.elements.code.value.trim(),
    label = form.elements.label.value.trim();
  const result = await reviewWrite(
    'locale',
    { code, label },
    '核对新语言',
    [
      ['语言代码', code],
      ['显示名称', label],
      ['状态', '翻译准备中 · 不生成公开路由'],
    ],
    { action: '确认创建草稿' },
  );
  if (!result) return;
  $('#locale-dialog').close();
  form.reset();
  await refreshAfterSave(result, code);
});
$('#locale-cancel').addEventListener('click', () => $('#locale-dialog').close());
$('#asset-close').addEventListener('click', () => $('#asset-dialog').close());
$('#asset-search').addEventListener('input', drawAssets);
$('#asset-upload').addEventListener('change', (event) => {
  const file = event.target.files[0];
  if (!file || busy) return;
  event.target.value = '';
  uploadAsset(file, assetTarget, event.target);
});
async function uploadAsset(file, target, field) {
  const video = target === 'video';
  const message = (text) => {
    if (video) studioStatus(text, true);
    else $('#asset-status').textContent = text;
  };
  if (file.size > 10_000_000) {
    message('素材不能超过 10 MB');
    return;
  }
  const image = video ? undefined : URL.createObjectURL(file);
  try {
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(',')[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    if (!field.isConnected || (!video && (!$('#asset-dialog').open || target !== assetTarget))) return;
    const result = await reviewWrite(
      'upload',
      { name: file.name, data, kind: video ? 'video' : 'image' },
      video ? '上传并使用视频' : '上传并使用图片',
      [
        ['文件名', file.name],
        ['大小', Math.ceil(file.size / 1024) + ' KB'],
        ['用途', { body: '插入正文', cover: '封面', logo: '作品 Logo', poster: '大屏封面', video: '大屏背景视频' }[target]],
      ],
      { image, action: '确认上传并使用' },
    );
    if (!result) return;
    if (video) {
      state.videos.unshift(result.path);
      const select = $('#pickup-form [name=video]');
      select.add(new Option(result.path, result.path, true, true));
      select.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      state.assets.unshift(result.path);
      chooseAsset(result.path);
    }
    studioStatus(`素材已保存到 public${result.path}，请继续保存当前内容以引用它。`);
  } catch (error) {
    message(error.message);
  } finally {
    if (image) URL.revokeObjectURL(image);
  }
}
function renderLanguageMenu() {
  const languages = [...state.locales];
  for (const code of new Set(state.posts.map(postLanguage)))
    if (!languages.some((l) => l.code === code)) languages.push({ code, label: code, status: 'draft' });
  $('#article-language-menu').innerHTML = languages
    .map((locale) => {
      const art = ['zh-CN', 'en', 'ja'].includes(locale.code) ? locale.code : 'other';
      return `<button type="button" class="language-door" data-article-language="${escapeHtml(locale.code)}">
      <svg class="landscape" viewBox="0 0 360 180" preserveAspectRatio="xMaxYMax meet" aria-hidden="true"><use href="/landscapes.svg#${art}"/><use href="/landscapes.svg#paper"/></svg>
      <strong>${escapeHtml(locale.label)}</strong><span>${escapeHtml(locale.code)}</span>
      <small>${state.posts.filter((p) => postLanguage(p) === locale.code).length} 篇文章${locale.status === 'live' ? '' : ' · 准备中'} ${icon('arrow')}</small>
    </button>`;
    })
    .join('');
}
$('#article-language-menu').addEventListener('click', (event) => {
  const button = event.target.closest('[data-article-language]');
  if (!button || busy || $('#article-language-menu').hidden) return;
  postLocale = button.dataset.articleLanguage;
  resetSearch();
  renderList();
  focusPage();
});
$('#back-to-languages').addEventListener('click', async () => {
  if (await mayLeave()) setSection();
});
function openTranslation(slug, language) {
  const source = state.posts.find((p) => p.slug === slug);
  const group = relationGroups(state.posts).find((g) => g.posts.some((p) => p.slug === slug));
  const used = new Set(group.posts.map(postLanguage));
  const available = state.locales.filter((l) => !used.has(l.code));
  if (!available.length) return studioStatus('所有已登记语言都有版本，可在语言面板准备新语言。');
  translationSource = source;
  $('#translation-title').textContent = '新建语言版本';
  $('#translation-dialog p').textContent = '选择目标语言，保存新文章时才会建立绑定。';
  $('#translation-dialog button.primary').textContent = '开始编辑译文';
  $('#translation-form select').innerHTML = available
    .map(
      (l) =>
        `<option value="${escapeHtml(l.code)}" ${l.code === language ? 'selected' : ''}>${escapeHtml(l.label)}${l.status === 'live' ? '' : '（草稿）'}</option>`,
    )
    .join('');
  $('#translation-dialog').showModal();
}
$('#translation-cancel').addEventListener('click', () => $('#translation-dialog').close());
$('#translation-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const lang = event.currentTarget.elements.targetLanguage.value,
    source = translationSource;
  $('#translation-dialog').close();
  section = 'posts';
  setSection();
  postLocale = lang;
  if (!source) return startNew();
  const category = paths.categoryFor(state.pathSettings, lang, source.meta.categories?.[0]);
  draft = {
    slug: '',
    meta: {
      ...copy(source.meta),
      title: '',
      lang,
      draft: true,
      categories: [category, ...(source.meta.categories?.slice(1) || [])].filter(Boolean),
    },
    body: '',
    translationSource: source.slug,
  };
  delete draft.meta.language;
  delete draft.meta.translationKey;
  delete draft.meta.pinned;
  stage = 2;
  isNew = true;
  dirty = true;
  renderList();
  renderEditor();
  markDirty();
});

reload();
export {};
