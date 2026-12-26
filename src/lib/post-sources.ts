// Raw imports make edits from Content Studio invalidate Astro's route data in dev.
export const postSources = import.meta.glob<string>('../content/posts/**/*.md', {
  query: '?raw', import: 'default', eager: true,
});
