# Frontend Deployment Runbook

**Classification:** Implementation verified for the GitHub Actions workflow; cPanel directory ownership, cache layers and DNS/CDN behavior remain pending confirmation.

## Release path

`.github/workflows/deploy-cpanel.yml` runs on every push to `main` and supports manual dispatch. It uses Node 22, `npm ci`, `npm run build`, verifies `dist/index.html` and `dist/.htaccess`, then uploads `dist/` over FTPS with `SamKirkland/FTP-Deploy-Action@v4.3.5`. The configured relative destination is `/scm.emeraldcfze.com/` for an FTP account rooted at `public_html`.

The workflow injects `VITE_BUILD_ID` from the commit SHA. The API base URL is compiled from frontend configuration, so backend compatibility must be checked before release. The absolute cPanel path and CDN/browser cache invalidation behavior are **Pending confirmation**.

## Release checklist

1. Confirm backend API compatibility, authentication URL and required environment variables.
2. Run `npm ci` and `npm run build` in CI; do not upgrade the lockfile for a release.
3. Verify the output and record the commit/build ID.
4. Deploy only the approved `main` commit or use manual workflow dispatch.
5. Purge/refresh approved CDN or browser caches if applicable; do not delete cPanel sync-state files without owner approval.
6. Check login, a read-only dashboard, one deep link, API error handling and logout.

## Rollback

Redeploy the last known-good frontend commit through the same workflow. Ensure its API contract remains compatible with the current backend. A frontend rollback cannot undo backend migrations or external writes. Preserve the deployment run and smoke-check evidence.

## Proposed path filter — approval required

Do not apply yet:

```yaml
on:
  push:
    branches: [main]
    paths:
      - 'src/**'
      - 'public/**'
      - 'scripts/**'
      - 'index.html'
      - 'package.json'
      - 'package-lock.json'
      - 'vite.config.*'
      - 'tailwind.config.*'
      - 'postcss.config.*'
      - 'tsconfig*.json'
      - '.github/workflows/deploy-cpanel.yml'
  workflow_dispatch:
```

Keep Playwright and other validation workflows independent. Confirm any deployment-relevant static assets outside these paths before enabling the filter.
