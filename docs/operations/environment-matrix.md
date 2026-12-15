# SCM Frontend Environment Matrix

| Environment | Hosting | Backend dependency | Deployment/evidence | Status |
|---|---|---|---|---|
| Production | cPanel, `scm.emeraldcfze.com` | Backend URL in `src/config/api.ts` | `.github/workflows/deploy-cpanel.yml` builds and uploads `dist/` | Implementation verified |
| Automated E2E | Playwright runner | Configured `baseURL` and test credentials | `playwright.config.ts`, `tests/` | Implementation verified; CI enforcement requires workflow coverage |
| Local development | Developer workstation | Running SCM backend | `README.md`, `npm run dev` | Implementation verified |

Credentials are not documented here. Production deployment uses repository secrets and FTPS; values remain outside the repository.
