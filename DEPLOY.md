# Deploy Yums (yaobertsonyums)

## Live

| | |
|--|--|
| **Repo** | https://github.com/anniey27/yaobertsonyums |
| **Site** | https://anniey27.github.io/yaobertsonyums/ |

GitHub Pages is powered by `.github/workflows/pages.yml` (`VITE_BASE=/yaobertsonyums/`). Push to `main` redeploys.

## Remotes on the Cloud Agent

- `origin` — Cursor Origin (`annie-yao/yums`) for the PR
- `github` — `anniey27/yaobertsonyums` for the public site

```bash
git push github HEAD:main
git push -u origin cursor/yums-dinner-planner-v1-038b
```
