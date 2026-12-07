# Deploy Yums (yaobertsonyums)

## Preferred GitHub target

- **Repo:** `https://github.com/anniey27/yaobertsonyums` (or `anniey27/yums`)
- **Live Pages URL (after enable):** `https://anniey27.github.io/yaobertsonyums/`

### One-time from a machine logged in as anniey27

```bash
gh auth login   # as anniey27
gh repo create anniey27/yaobertsonyums --public --source=. --remote=github --push
# In the repo Settings → Pages → Source: GitHub Actions
git checkout -B main
git push -u github main
```

Or rename/use `yums` and set `VITE_BASE=/yums/` in `.github/workflows/pages.yml`.

### From this Cloud Agent VM

`gh` is **not** logged into GitHub.com (no `GH_TOKEN`, no SSH key, browser has no anniey27 session). Origin remotes still work. After you paste a classic PAT with `repo` + `workflow` into the agent secrets / run `gh auth login` on the VM, the agent can create the repo and push.

## Free hosts with slug ≈ yaobertsonyums

| Host | Likely URL |
|------|------------|
| GitHub Pages | `https://anniey27.github.io/yaobertsonyums/` |
| Vercel | `https://yaobertsonyums.vercel.app` |
| Netlify | `https://yaobertsonyums.netlify.app` |
| Cursor / Grok Build publish | confirm with slug `yaobertsonyums` (pick **public**) |
