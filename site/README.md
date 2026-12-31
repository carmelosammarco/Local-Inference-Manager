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
- Keep the site, lockfile, source guides, .github/ci helpers and Pages workflow in the same repository. Exclude generated files listed in the local `.gitignore`. The plugin and Worker builds do not need the site dependencies.
- For another repository name, adjust the owner, repository path and base URL in `map.mjs` and `astro.config.mjs`.

## GitHub Pages

In the repository, choose **Settings → Pages → Build and deployment → Source → GitHub Actions**. The Documentation site workflow builds on relevant pushes to main, release publication and manual dispatch. The workflow publishes only the static output. It does not create releases. Configure Pages before the first deployment or rerun the workflow after enabling it.

The default preview derives filenames from the package manifests. Use `LIM_RELEASE=latest npm run build` to check a public release. The deployment reads the latest published release and checks for all six asset names and SHA256SUMS. Missing packages fail the build so the deployed links are not replaced with guessed filenames. Keep version-specific prose aligned with published software.

The engine chooser also filters by SSD prompt cache and expert memory. Both filters describe supported options rather than measurements from the visitor’s machine. Preview builds keep download links on the published release when using LIM_RELEASE=latest and label newer documentation. The build validates internal links, fragments, static files and the search index. Review the external links and actual download contents separately. The site uses locally hosted fonts and icons. See the generated notices linked in the footer.

## Publication safeguards

On a stable release event, the target tag comes from the event. The resolver waits for GitHub's latest release, release list and exact tag to agree. The event also requires both package versions to match main. Manual runs and documentation pushes use the latest stable release. A preview of newer documentation keeps its downloads on published files.

The resolver checks asset URLs, upload status, versioned names and the checksum manifest against GitHub digests. It retries up to six times at 15-second intervals. The build receives the verified metadata and checks the target again before uploading the site. Keep the generated release-target.json outside version control.

After deployment, the verify job reads the public homepage and installation guide. It makes up to 27 attempts at 30-second intervals to allow cached pages to expire. A failed verification marks the workflow red. It cannot roll back an already deployed site. Inspect the missing URL in the log and confirm the release is marked latest before retrying. See the [release checklist](../docs/BUILD.md).
