# Deployment troubleshooting

Historical deployment notes kept out of the main README.

## Vercel "Root Directory" errors

If you previously deployed an older version of this project, its Vercel **Root Directory** may still
point at a subfolder (for example a stale `frontend` path). The app now lives at the repository
**root**, so the Root Directory must be blank.

**Fix it in the Vercel dashboard:**

1. Project → **Settings** → **Build and Deployment**.
2. Clear **Root Directory** so it is **completely blank** (→ repo root).
3. Confirm **Framework Preset** is **Next.js**.
4. **Save**, then **Deployments → ⋯ → Redeploy** (or push a new commit).

Leaving Root Directory on a subfolder produces one of:

```text
The specified Root Directory "frontend" does not exist. Please update your Project Settings.
```

```text
No Next.js version detected. Make sure your package.json has "next" in either
"dependencies" or "devDependencies". Also check your Root Directory setting matches
the directory of your package.json file.
```

The repo ships a [`vercel.json`](../vercel.json) that pins the framework to Next.js, so once Root
Directory is blank the deploy is deterministic.

| Setting | Value |
| :--- | :--- |
| Root Directory | *(blank — repository root)* |
| Framework Preset | Next.js |
| Build Command | default (`next build`) |
| Install Command | default (`npm install`) |
| Output Directory | default (`.next`) |

## Background monitoring on Vercel

Vercel serverless functions are **not** permanent background workers. If you deploy only the
frontend:

- The dashboard renders stored data and accepts configuration.
- **No new checks run** until an independent worker is deployed (see the main README → Worker
  setup). The UI clearly reports "last checked" timestamps so staleness is never hidden.
