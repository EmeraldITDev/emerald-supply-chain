# Frontend Release Verification Checklist

## Before merge

- [ ] Scope is application/configuration/dependency work, not documentation-only work.
- [ ] Backend API and authentication contracts are compatible.
- [ ] `npm ci` and `npm run build` pass in GitHub Actions.
- [ ] Focused page, navigation and integration regressions pass where affected.
- [ ] No production secrets or generated dependency changes are included.

## After deployment

- [ ] Workflow run completed for the intended commit.
- [ ] `dist/index.html` and `.htaccess` are present.
- [ ] Login and logout work.
- [ ] Dashboard and one representative list/detail route load.
- [ ] Direct deep links, refreshes and in-app Back navigation work.
- [ ] API errors, loading states and permission-denied states render safely.
- [ ] Browser/CDN cache behavior is verified where applicable.
- [ ] Rollback commit is identified and compatible with the deployed backend.

Do not use a production QuickBooks write, Finance AP payment request or database mutation as a frontend smoke test.
