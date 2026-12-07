# Deploy Yums (yaobertsonyums)

## Live

| | |
|--|--|
| **Repo** | https://github.com/anniey27/yaobertsonyums |
| **Site** | https://anniey27.github.io/yaobertsonyums/ |

GitHub Pages is powered by `.github/workflows/pages.yml` (`VITE_BASE=/yaobertsonyums/`). Push to `main` redeploys.

Household sync uses MantleDB (`yaobertsonyums` namespace) with a hardcoded kitchen id (`yums-annie-drew-kitchen`). No household codes — everyone on the live site shares that notebook. Payload is AES-encrypted before upload.

## Remotes on the Cloud Agent

- `origin` — Cursor Origin (`annie-yao/yums`) for the PR
- `github` — `anniey27/yaobertsonyums` for the public site

```bash
git push github HEAD:main
git push -u origin cursor/yums-dinner-planner-v1-038b
```
