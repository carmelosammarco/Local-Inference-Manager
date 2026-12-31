# LIM website

[Project home](../README.md) · [Guides](../docs/INSTALLATION.md) · [Pages workflow](../.github/workflows/pages.yml)

The homepage demonstrates the controls with simulated data. It does not contact local inference services. The guides use the repository's Markdown, screenshots and diagrams. Search runs locally in the browser through Pagefind.

## Preview a production build

Use Node.js 24 LTS and npm. In this directory run the following commands.

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1
```

Open the URL printed by Astro and include the `/Local-Inference-Manager/` path. Press Control+C to stop the server. Use the production preview to test search. For live homepage edits use `npm run dev`. Run the preparation step again after changing the original guides.

## Source and generated files

- Edit the landing page in `src/pages/index.astro`, engine descriptions in `src/engines.js` and styles in `src/styles/`.
- Edit guides in the parent repository. Register new pages in `map.mjs`. The build script copies only the listed documents and public assets. Keep these assets free of private data.
- Upload this directory with its lockfile and the workflow. Exclude generated files listed in the local `.gitignore`. The plugin and Worker builds do not need the site dependencies.
- For another repository name, adjust the owner, repository path and base URL in `map.mjs` and `astro.config.mjs`.

## GitHub Pages

In the repository, choose **Settings → Pages → Build and deployment → Source → GitHub Actions**. The Documentation site workflow builds on relevant pushes to main, release publication and manual dispatch. The workflow publishes only the static output. It does not create releases. Configure Pages before the first deployment or rerun the workflow after enabling it.

The default preview derives filenames from the package manifests. Use `LIM_RELEASE=latest npm run build` to check a public release. The deployment reads the latest published release and checks for all six asset names and SHA256SUMS. Missing packages fail the build so the deployed links are not replaced with guessed filenames. Keep version-specific prose aligned with published software.

The engine chooser also filters by SSD prompt cache and expert memory. Both filters describe supported options rather than measurements from the visitor’s machine. Preview builds keep download links on the published release when using LIM_RELEASE=latest and label newer documentation. The build validates internal links, fragments, static files and the search index. Review the external links and actual download contents separately. The site uses locally hosted fonts and icons. See the generated notices linked in the footer.
