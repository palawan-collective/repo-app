# RepoIntel — Production Deployment Runbook

Target: **repo.merqato.digital** (Cloudflare DNS + TLS, served by an app container)

> **Status:** codebase is production-hardened end-to-end in rules mode
> (verified: URL submission → GitHub metadata → Gitingest real tree →
> evidence analysis → saved library, plus ARTEX/Decepticon re-scans).
> NOT yet: an actual Cloudflare deployment — Cloudflare credentials were not
> provided in the dev sandbox, so the container image and the DNS cutover have
> **not been built or verified**. Do not claim otherwise.

---

## 1. Bottom line — what is and isn't ready for Cloudflare

### ❌ NOT viable: Cloudflare Pages / OpenNext Workers (pure)

These deploy a Next.js app to Workers (V8 isolates, ~3–10 MB compressed bundle,
request-scoped execution). This backend cannot run there:

- **Scanner runs in-process.** `src/lib/scanner/run-scan.ts` fires an async job
  inside the same Node process (`void executeScan(id).catch(...)`). Workers are
  per-request isolates; a 15–45 s scan with no host can't complete.
- **Gitingest needs to spawn `python3 scripts/gitingest_scan.py`**, which
  shallow-clones public repos with git, reads /tmp, and streams JSON from a
  child process. No `child_process`, no filesystem, no long-lived process in a
  Worker isolate.
- **PostgreSQL over TCP** (`pg` driver + `DATABASE_URL`). Workers need
  Hyperdrive or another TCP-capable proxy; that's bolt-on infrastructure and
  still wrong for a 15–45 s scan lifecycle.
- **Full dynamic server.** Dynamic Next.js routes, server components hitting the
  database — 5 minutes of CPU per scan, unbounded disk cache.

Do NOT try to push the backend into OpenNext Workers. Full stop.

### ✅ Ready for Cloudflare Containers (recommended) / managed Node host behind Cloudflare

- **Cloudflare Containers** runs a Docker image at the edge, paired with a
  Durable Object, and gives you Cloudflare DNS/CDN/TLS with full control over
  the process. This backend fits: real containers = real processes, real git,
  real python subprocess, real Postgres connectivity.
- **Or: Cloudflare DNS/CDN + a free managed Node host** (Render, Fly.io,
  Railway, a VPS). Keep the app on the platform that fits it; only serve the
  front door through Cloudflare (repo.merqato.digital). Keep it simple.

**Recommendation for repo.merqato.digital:** Cloudflare Containers (the
backend runs *inside the* Cloudflare network) with a small cloud-hosted
PostgreSQL, OR Cloudflare-fronted managed Node host if Containers costs/limits
don't fit. Both keep the scanner, the DB and the env vars exactly as built.

---

## 2. Production-readiness inventory (done in code, verified)

| Item | Status | Notes |
|---|---|---|
| Next.js build (`npm run build`) | ✅ green | standalone output enabled (`next.config.ts`) |
| Production start (`next start` / `node .next/standalone/server.js`) | ✅ verified | health endpoint `/api/health` returns `{"ok":true}` |
| Scanner (GitHub → Gitingest → analysis) | ✅ verified | ARTEX & Decepticon re-scanned end-to-end in production build |
| DB migrations | ✅ schema pushed (drizzle-kit) | `scans`, `library_entries`, `branding_settings`, `app_settings` |
| `Dockerfile` (multi-stage) | ⚠️ written, unverified | Docker unavailable in sandbox — validate `docker build .` before prod |
| `.dockerignore`, `.gitignore`, `.env.example` | ✅ added this turn | `.env` is now and always must stay untracked |
| `docker-compose.yml` (app + postgres) | ⚠️ written, untested | local dry-run, not deployed |
| No secrets committed | ✅ | see §5 |

---

## 3. Steps the agent (or you) must perform to actually deploy

1. **Code hygiene**
   - Initialize version control and commit (`git init && git add -A && git commit`).
   - Fill `.env.example` → `.env` with real values locally (never commit).
   - `git status` before every push — `.env` must never appear in the output.

2. **Database** — provision PostgreSQL. Options:
   - Cloud managed (Neon / Supabase / RDS / AWS RDS / Heroku Postgres / …), or
   - Cloudflare-adjacent container (`postgres:16` in your own stack, guarded).
   Whichever you pick, point `DATABASE_URL` at it.

3. **Build the image**
   ```bash
   docker build -t repointel:prod .
   docker run -p 8080:8080 \
     -e DATABASE_URL="postgresql://user:pw@host:5432/app_db" \
     -e OPENROUTER_API_KEY="" \
     repointel:prod
   curl -fsS http://127.0.0.1:8080/api/health
   ```
   *If Docker is unavailable (sandbox), ask the deploy system to build
   from the repo; do not publish the image to any registry without
   validating it locally first.*

4. **Deploy the container**
   - Cloudflare Containers: `wrangler.jsonc` →
     ```toml
     [containers]
     name = "repointel"
     class_name = "RepoIntel"
     image = "./Dockerfile"
     instance_type = "standard-2"
     max_instances = 5
     ```
     then `npx wrangler containers deploy`. (Confirm the current
     wrangler syntax against the Cloudflare docs at deploy time; the
     fields above are the shape, not a verified copy-paste.)
   - Or a managed Node host (Render/Fly.io/Railway): point at the repo + Dockerfile.

5. **Domain `repo.merqato.digital`** (Cloudflare)
   - Add the domain in Cloudflare, mark the app origin for the `repo` subdomain
     (ANAME/CNAME to the container host, or a Durable Object route).
   - SSL/TLS: **Full (strict)** mode, named-certificate for `repo.merqato.digital`.
   - Disable Cloudflare's cache for `/repos/*` and `/api/*` (HTML + JSON
     must always reconcile against the DB); cache only `_next/static/*`.
   - Confirm the health check passes over HTTPS before flipping traffic.

6. **Smoke test the live URL** (this is the acceptance test)
   - Load the landing page; paste a public repo URL; wait for `ready`; scroll
     to use cases; confirm the Code Tree, Languages & Stack, License, Costs,
     White-label, and Our Workspace tabs render; click **Save to library**;
     open `/library`; open the saved report from the card.

---

## 4. Honest "not ready" list (do not promise otherwise)

- **No CI yet** — nothing builds/tests on every push. Add a GitHub Actions
  workflow that runs `npm ci`, `tsc`, `next build` and (if available)
  `docker build` before any prod push.
- **No auth / no multi-tenant access control** — `/api/settings/*` and the
  library are open to anyone who can hit the endpoint. If the team is to be
  limited to a fixed list of users, add a simple shared-password or
  signed-token gate before inviting the team.
- **Single-instance background scan** — today a scan runs inside the same
  app process. That's fine for one instance and modest traffic; if you ever
  scale to 2+ instances behind a LB, a scan started on instance A won't be
  visible to instance B and the report will look stuck. Fix: dedicated
  background worker (or Cloudflare Durable Object-style persistent task
  semantics) — intentional scope cut, not an oversight.
- **Not rate-limited or WAF-hardened** — Cloudflare's managed WAF/rate-limit
  rules are the cheap fix; enable them on the domain.
- **The Dockerfile is not yet built or tested** — Docker is unavailable in
  this sandbox. Validate the image before calling the deploy done.

---

## 5. Secrets & access

- `.env` is gitignored and must never contain real production secrets.
  Managed-cloud secrets should live in the host's secret store (Cloudflare
  `wrangler secret put` / Render secret / fly secrets), not in the repo.
- `GITHUB_TOKEN` and `OPENROUTER_API_KEY` are **server-only**; never
  `NEXT_PUBLIC_*`.
- `DATABASE_URL` points at a production DB; it is never in any client bundle.

---

## 6. TL;DR for the agent

> RepoIntel is production-hardened in rules mode (no AI-key, no GitHub-token
> required). **Do not attempt OpenNext/Workers deployment.** Ship the app as a
> Docker container on Cloudflare Containers or a managed Node host behind
> Cloudflare DNS. Migrate DB to managed Postgres. Point repo.merqato.digital
> through Cloudflare Full/Strict. Add a CI build/test gate, a shared-password
> or signed-token auth gate, and Cloudflare rate-limit rules. Verify with a
> live scan-and-save smoke test. That is the whole checklist.
