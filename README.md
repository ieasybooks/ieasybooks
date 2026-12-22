# ieasybooks

The landing page for [EasyBooks](https://ieasybooks.com), a non-profit initiative making Islamic knowledge easier to reach.

## Running locally

Plain HTML, CSS and JavaScript, with no build step or dependencies. Serve the repository root:

```sh
python3 -m http.server
```

Then open http://localhost:8000/ar/ (Arabic) or http://localhost:8000/en/ (English).

To check the site as Cloudflare serves it, with its redirects and headers, install the tools with [mise](https://mise.jdx.dev) and run the same checks as CI:

```sh
mise install && bun install
bun run build    # copies the site's files into dist/
bun run check    # serves dist/ with `wrangler dev` and checks it
```

## Files

- `ar/index.html`, `en/index.html`: the Arabic and English pages.
- `assets/js/projects.js`: the projects, with their descriptions, dates and links.
- `assets/js/book.js`: builds the book and turns its pages.
- `assets/js/motifs.js`: each project's animated illustration.
- `assets/css/site.css`: the styles.

## Adding a project

1. Add an entry to `projects` in `assets/js/projects.js`. The newest project goes first. Each field is described at the top of the file.
2. Add the project to the `<noscript>` list in `ar/index.html` and `en/index.html`.

## Deployment

Cloudflare Workers serves the site from static assets, as the `ieasybooks-web` Worker (`wrangler.jsonc`). `scripts/build.mjs` copies only the site's files into `dist/`, with `_headers` and `_redirects`, and `release.json` naming the commit.

`ci.yml` checks every pull request. On `main`, in a push or a manual run by AliOsm, it then deploys with `IEASYBOOKS_WEB_DEPLOY_TOKEN` from the [vault](https://github.com/ieasybooks/vault), a token that can update only this Worker, and checks that ieasybooks.com serves the new build. [ieasybooks/infrastructure](https://github.com/ieasybooks/infrastructure) manages the domain, the token and who can fetch it.

## License

Source code: MIT. Project logos belong to their respective projects.
