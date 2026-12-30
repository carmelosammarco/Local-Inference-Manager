import { defineConfig } from 'astro/config'
import starlight from '@astrojs/starlight'
import { base, sections, github } from './map.mjs'
export default defineConfig({
  site: 'https://carmelosammarco.github.io',
  base,
  integrations: [
    starlight({
      title: 'LIM Docs',
      favicon: '/icon.svg',
      social: [{ icon: 'github', label: 'GitHub', href: github }],
      customCss: ['./src/styles/docs.css'],
      components: {
        SiteTitle: './src/components/Title.astro',
        ThemeProvider: './src/components/ThemeProvider.astro',
      },
      sidebar: [
        { label: 'Overview', slug: 'docs' },
        ...Object.entries(sections).map(([label, pages]) => ({
          label,
          items: Object.entries(pages).map(([id, label]) => ({ label, slug: 'docs/' + id })),
        })),
      ],
      tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
    }),
  ],
})
