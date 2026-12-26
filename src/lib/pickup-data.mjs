// The original event shares its copy with the site's translation editor.
export const eventFields = {
  title: ['index', 'title'],
  category: ['index', 'tag', 'product'],
  description: ['index', 'text'],
  cta: ['ui', 'View the event'],
  mediaLabel: ['ui', 'Watch the 2023 year-end video'],
};

export function localizedHref(href, lang) {
  if (!href?.startsWith('/')) return href || '';
  return (lang === 'zh-CN' ? '' : '/' + lang) + href;
}

export function pickupText(item, lang, dictionary) {
  const copy = item.text?.[lang] || {};
  const result = {
    title: copy.title || '',
    category: copy.category || '',
    status: copy.status || '',
    description: copy.description || '',
    cta: copy.cta || '',
    mediaLabel: copy.mediaLabel || '',
    href: copy.href ?? localizedHref(item.href, lang),
    titleHref: copy.titleHref || '',
  };
  if (item.source === 'original-event') {
    for (const [key, path] of Object.entries(eventFields)) {
      result[key] = path.reduce((node, name) => node?.[name], dictionary) || '';
    }
  }
  return result;
}

export function playerId(value) {
  try {
    const url = new URL(value);
    const bv = url.searchParams.get('bvid');
    if (
      url.origin === 'https://player.bilibili.com' &&
      url.pathname === '/player.html' &&
      !url.username &&
      !url.password &&
      /^BV[a-zA-Z0-9]{10}$/.test(bv)
    )
      return bv;
  } catch {}
  return '';
}

export function validPickupLink(value) {
  if (!value || /[\s\\\u0000-\u001f]/.test(value)) return false;
  if (value.startsWith('/')) return !value.startsWith('//') && !value.split('/').includes('..');
  try {
    return /^https?:\/\//i.test(value) && Boolean(new URL(value).hostname);
  } catch {
    return false;
  }
}

export function validatePickups(settings, locales) {
  const { items, interval, autoplay } = settings || {};
  if (!Number.isInteger(interval) || interval < 1 || interval > 3600 || typeof autoplay !== 'boolean')
    throw new Error('请填写 1 至 3600 之间的整数秒数。');
  if (!Array.isArray(items) || !items.some((item) => item?.enabled === true)) throw new Error('首页至少需要一张启用的画面。');
  const ids = new Set();
  for (const [index, item] of items.entries()) {
    const invalid = (message, locale) => {
      throw Object.assign(new Error('第 ' + (index + 1) + ' 张 · ' + (locale ? locale.label + ' · ' : '') + message), {
        index,
        locale: locale?.code,
      });
    };
    if (typeof item?.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.id) || ids.has(item.id))
      invalid('画面编号无效或重复。');
    ids.add(item.id);
    if (
      typeof item.enabled !== 'boolean' ||
      !['poster', 'video', 'player', 'date'].every((key) => typeof item[key] === 'string')
    )
      invalid('画面设置格式错误。');
    if (item.enabled && !item.poster) invalid('请选择封面图。');
    if (
      item.date &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(item.date) ||
        !Number.isFinite(Date.parse(item.date)) ||
        new Date(item.date).toISOString().slice(0, 10) !== item.date)
    )
      invalid('日期无效。');
    if (item.player && (!item.video || !playerId(item.player)))
      invalid('播放卡片需要背景视频和含有效 BV 号的哔哩哔哩播放器地址。');
    for (const locale of locales) {
      const copy = item.text?.[locale.code];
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
      for (const [key, label] of Object.entries(labels)) {
        if (typeof copy?.[key] !== 'string') invalid(label + '格式错误。', locale);
        if (
          item.enabled &&
          !copy[key].trim() &&
          key !== 'titleHref' &&
          key !== 'mediaLabel' &&
          !(key === 'status' && item.date)
        )
          invalid('请填写' + label + '。', locale);
      }
      for (const key of ['href', 'titleHref']) {
        if (copy[key] && !validPickupLink(copy[key]))
          invalid(labels[key] + '请使用 / 开头的站内地址或完整的 HTTP(S) 网址。', locale);
      }
    }
  }
}
