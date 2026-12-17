# RepoIntel

RepoIntel turns a public GitHub repository into an evidence-grounded project dossier. It combines repository metadata and a real Gitingest-generated code tree with analysis of the project’s purpose, technology stack, license, costs, and potential reuse. Reports can be saved to a searchable team library and explored in a shared branding workspace.

## Features

- Scan public GitHub repositories without requiring a GitHub token.
- View repository metadata, detected languages and stack, and the real file tree.
- Review evidence-based use cases, license obligations, dependency/service cost signals, and white-label readiness.
- Save reports to a searchable library and organize project notes in workstations.
- Optionally enrich the rules-based analysis using an OpenRouter model. Scanning and the core report do not require an agent key.

## Tech stack

| Area | Technology |
| --- | --- |
| Web application and API | Next.js 16 App Router, React 19, TypeScript 5 |
| Styling | Tailwind CSS 4, PostCSS |
| Database and ORM | PostgreSQL, `pg`, Drizzle ORM / Drizzle Kit |
| Repository tree scanning | Python 3 and Gitingest (the Python bridge is in `scripts/gitingest_scan.py`) |
| Optional AI enrichment | OpenRouter-compatible chat completions API |
| Deployment | Next.js standalone output, Docker; `docker-compose.yml` provides a local PostgreSQL + app setup |
| Code quality | ESLint 9 with the Next.js config |

## Code tree

```text
.
├── scripts/
│   └── gitingest_scan.py       # Python bridge for repository tree and evidence extraction
├── src/
│   ├── app/                    # Next.js pages and App Router API endpoints
│   │   ├── api/                # Scans, reports, settings, library, and workstation APIs
│   │   ├── branding/           # Branding workspace page
│   │   ├── library/            # Saved repository reports
│   │   ├── repos/[id]/         # Repository intelligence report
│   │   ├── settings/           # Agent and memory settings
│   │   └── workstation/        # Project workspaces
│   ├── components/
│   │   ├── report/             # Code tree, stack, license, cost, and report UI
│   │   ├── library/            # Library client UI
│   │   └── workstation/        # Chat, synthesis, and project workspace UI
│   ├── db/                     # PostgreSQL connection and Drizzle schema
│   └── lib/
│       ├── agent/              # Optional OpenRouter enrichment and memory
│       ├── analysis/           # Rules-based repository analysis
│       ├── scanner/            # Scan orchestration
│       └── workstation/        # Workspace chat, synthesis, and output logic
├── .env.example                # Environment variable template
├── docker-compose.yml          # Local app + PostgreSQL services
├── Dockerfile                  # Standalone production container
├── DEPLOY.md                   # Production deployment runbook
├── drizzle.config.json         # Drizzle Kit configuration
└── package.json                # Dependencies and npm scripts
```

## Getting started

### Prerequisites

- Node.js 22 or later and npm
- PostgreSQL
- Python 3 and pip, for the Gitingest repository-tree scanner

### Configure and run

1. Install the JavaScript dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and set `DATABASE_URL` to your PostgreSQL connection string. The GitHub token and OpenRouter settings are optional; see the comments in `.env.example`.

3. Make sure the application database has the schema defined in `src/db/schema.ts`. For database provisioning and deployment notes, see [`DEPLOY.md`](DEPLOY.md).

4. Start the development server:

   ```bash
   npm run dev
   ```

   Open <http://localhost:3000>.

The scanner can attempt to install its pinned Gitingest dependency at runtime, but the host must have Python and pip available. For production, the Dockerfile installs Gitingest in the image.

## Available scripts

```bash
npm run dev       # Start the Next.js development server
npm run build     # Create a production build
npm run start     # Start the production server
npm run lint      # Run ESLint
npm run typecheck # Run TypeScript without emitting files
```

For container deployment and additional operational caveats, read [`DEPLOY.md`](DEPLOY.md). Never commit `.env` files or real credentials.
