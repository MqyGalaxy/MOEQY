import { postTime } from './article-relations.mjs';

// The site adds /en/ and /ja/ at rendering time. All Markdown files share one root.
const categories = [
  { directory: 'gonggao', zh: '公告', en: 'News', ja: 'お知らせ' },
  { directory: 'chanpin', zh: '产品', en: 'Products', ja: '作品' },
];
const segment = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const reserved = new Set([
  'zh-cn',
  'en',
  'ja',
  'works',
  'about',
  'faq',
  'archives',
  'pages',
  'tags',
  'categories',
  'page',
  'privacy',
  'help',
  'feedback',
  'conceptsgame',
  '404',
]);

export function defaultSettings(locales) {
  const rules = [];
  for (const { code } of locales) {
    if (!['zh-CN', 'en', 'ja'].includes(code)) continue;
    for (const item of categories) {
      const chinese = code === 'zh-CN';
      rules.push({
        locale: code,
        category: chinese ? item.zh : item[code],
        directory: chinese ? item.directory : item.en.toLowerCase(),
      });
    }
  }
  return { rules, prefix: 'post' };
}

export function categoryFor(settings, locale, current = '') {
  const choices = settings.rules.filter((rule) => rule.locale === locale);
  if (choices.some((rule) => rule.category === current)) return current;
  const group = categories.find((item) => [item.zh, item.en, item.ja].includes(current));
  const translated = group?.[locale === 'zh-CN' ? 'zh' : locale];
  return translated || current || choices[0]?.category || '';
}

export function directoryName(value) {
  return String(value ?? '')
    .trim()
    .replace(/^\/|\/$/g, '');
}

export function validDirectory(value) {
  const parts = value.split('/');
  return (
    !reserved.has(parts[0]) && parts.every((part) => segment.test(part) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(part))
  );
}

export function normalizeSettings(input, locales) {
  if (!Array.isArray(input?.rules)) throw new Error('请检查文章路径规则。');
  const prefix = typeof input.prefix === 'string' ? input.prefix.trim() : '';
  if (!segment.test(prefix)) throw new Error('文件名前缀只能使用小写字母、数字和连字符。');
  const seen = new Set();
  const rules = input.rules.map((rule) => {
    const language = locales.find((l) => l.code === rule?.locale);
    if (!language) throw new Error('请选择已登记的语言。');
    const category = typeof rule.category === 'string' ? rule.category.trim() : '';
    if (!category || /[\r\n]/.test(category)) throw new Error(language.label + ' 的分类名称不能为空或包含换行。');
    const key = JSON.stringify([language.code, category]);
    if (seen.has(key)) throw new Error(language.label + ' 的「' + category + '」重复绑定了目录。');
    seen.add(key);
    const directory = typeof rule.directory === 'string' ? directoryName(rule.directory) : '';
    if (!validDirectory(directory))
      throw new Error(language.label + '「' + category + '」目录无效，请使用小写英文、数字和连字符，避开系统路径。');
    return { locale: language.code, category, directory };
  });
  return { rules, prefix };
}

export function nextPath(settings, posts, locale, category, date) {
  const rule = settings.rules.find((r) => r.locale === locale && r.category === category.trim());
  if (!rule) return null;
  const value = date.trim();
  if (!Number.isFinite(postTime({ meta: { date: value } }))) throw new Error('请填写有效的发布日期。');
  const day = value.slice(0, 10).replace(/[-/]/g, '');
  const folder = rule.directory + '/' + day;
  // Count drafts and previous prefixes in the same source folder. Never fill gaps.
  let max = 0;
  for (const { slug } of posts) {
    const slash = slug.lastIndexOf('/');
    if (slug.slice(0, slash) !== folder) continue;
    const match = /^.+-(\d+)$/.exec(slug.slice(slash + 1));
    if (match) max = Math.max(max, Number(match[1]));
  }
  if (!Number.isSafeInteger(max + 1)) throw new Error('该目录的文章序号过大，请检查已有文件名。');
  return folder + '/' + settings.prefix + '-' + (max + 1);
}

export function publicPath(locale, slug) {
  return (locale === 'zh-CN' ? '/' : '/' + locale + '/') + slug + '/';
}
