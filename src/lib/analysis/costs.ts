import type { CostAssessment, CostCategory, CostFinding, EvidenceFile, EvidenceRef } from "../types";
import { githubBlobUrl } from "../github";

// Hidden-cost / external-service detector. Every finding is tied to a real file
// or dependency in the scanned repository. Pricing/terms themselves are always
// marked as unverifiable from the repository alone.

interface ServiceRule {
  id: string;
  name: string;
  category: CostCategory;
  severity: CostFinding["severity"];
  title: string;
  detail: string;
  packages?: string[];
  packagePrefixes?: string[];
  envNames?: RegExp;
  content?: RegExp;
  readmeSignal?: RegExp;
  links?: { label: string; url: string }[];
}

const RULES: ServiceRule[] = [
  {
    id: "openai",
    name: "OpenAI",
    category: "paid-api-required",
    severity: "critical",
    title: "OpenAI API — paid model usage",
    detail:
      "The project integrates with OpenAI's API. Core agent features may require an OPENAI_API_KEY and incur per-token charges. Check whether the app supports alternative providers or local models before assuming cost.",
    packages: ["openai", "@langchain/openai", "llama-index"],
    envNames: /^(OPENAI_API_KEY|OPENAI_KEY|OPENAI_ORG_ID|OPENAI_BASE_URL)$/,
    content: /api\.openai\.com|OPENAI_API_KEY/,
    links: [{ label: "OpenAI pricing", url: "https://openai.com/pricing" }],
  },
  {
    id: "anthropic",
    name: "Anthropic Claude",
    category: "paid-api-required",
    severity: "critical",
    title: "Anthropic API — paid model usage",
    detail: "Anthropic's Claude API requires an API key and bills per input/output token. Verify whether it is required for core functionality or selectable as one provider.",
    packages: ["@anthropic-ai/sdk", "@anthropic-ai/bedrock-sdk"],
    envNames: /^ANTHROPIC_(API_KEY|AUTH_TOKEN|BASE_URL)$/,
    content: /api\.anthropic\.com|ANTHROPIC_API_KEY/,
    links: [{ label: "Anthropic pricing", url: "https://www.anthropic.com/pricing" }],
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    category: "usage-based-service",
    severity: "warning",
    title: "OpenRouter — aggregated model billing",
    detail: "OpenRouter routes to many model providers with one key. Some models are free (:free suffix); most are usage-billed. A key may be required unless the app ships its own provider integration.",
    packages: ["@openrouter/ai-sdk-provider"],
    envNames: /^(OPENROUTER_API_KEY|OPENROUTER_KEY)$/,
    content: /openrouter\.ai\/api|OPENROUTER_API_KEY/,
    links: [{ label: "OpenRouter models & pricing", url: "https://openrouter.ai/models" }],
  },
  {
    id: "google-genai",
    name: "Google Gemini / Vertex AI",
    category: "paid-api-required",
    severity: "warning",
    title: "Google Generative AI / Vertex — usage-based",
    detail: "Gemini API keys and Vertex AI projects are detected. A free tier exists for AI Studio; production Vertex AI usage is billed by Google Cloud. Check which integration the project uses.",
    packages: ["@google/generative-ai", "@google-cloud/aiplatform", "@langchain/google-genai"],
    envNames: /^(GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_GENERATIVE_AI_API_KEY|GCP_PROJECT|GOOGLE_CLOUD_PROJECT)$/,
    content: /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/,
    links: [{ label: "Gemini API pricing", url: "https://ai.google.dev/pricing" }],
  },
  {
    id: "replicate",
    name: "Replicate",
    category: "paid-api-required",
    severity: "critical",
    title: "Replicate — paid model inference",
    detail: "Replicate runs hosted ML models and bills per second of GPU inference. Media-generation features using Replicate cannot run without a funded account or a replacement backend.",
    packages: ["replicate"],
    envNames: /^REPLICATE_API_TOKEN$/,
    content: /api\.replicate\.com/,
    links: [{ label: "Replicate pricing", url: "https://replicate.com/pricing" }],
  },
  {
    id: "fal",
    name: "fal.ai",
    category: "paid-api-required",
    severity: "critical",
    title: "fal.ai — paid media inference",
    detail: "fal.ai provides fast hosted image/video/audio model inference with per-use billing. A FAL_KEY is typically required for the related features.",
    packagePrefixes: ["@fal-ai/"],
    envNames: /^FAL_KEY/,
    content: /fal\.run|fal\.ai/,
    links: [{ label: "fal.ai pricing", url: "https://fal.ai/pricing" }],
  },
  {
    id: "huggingface",
    name: "Hugging Face",
    category: "optional-paid-integration",
    severity: "info",
    title: "Hugging Face tokens / Inference endpoints",
    detail: "Hugging Face tokens may be used for model downloads or hosted Inference/Endpoints. Public model downloads are free; hosted inference and gated models may require an account or payment.",
    packages: ["@huggingface/inference", "@huggingface/transformers"],
    envNames: /^(HF_TOKEN|HUGGINGFACE_TOKEN|HUGGING_FACE_HUB_TOKEN)$/,
    content: /huggingface\.co/,
    links: [{ label: "Hugging Face pricing", url: "https://huggingface.co/pricing" }],
  },
  {
    id: "stripe",
    name: "Stripe",
    category: "paid-api-required",
    severity: "warning",
    title: "Stripe payments — processing fees",
    detail: "Stripe is integrated for payments/billing. Using it commercially requires a Stripe account and incurs per-transaction fees; the software itself does not bundle a payment processor.",
    packages: ["stripe", "@stripe/stripe-js", "@stripe/react-stripe-js"],
    envNames: /^(STRIPE_SECRET_KEY|STRIPE_PUBLISHABLE_KEY|NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY|STRIPE_WEBHOOK_SECRET)$/,
    content: /api\.stripe\.com/,
    links: [{ label: "Stripe pricing", url: "https://stripe.com/pricing" }],
  },
  {
    id: "paddle",
    name: "Paddle / Lemon Squeezy",
    category: "paid-api-required",
    severity: "warning",
    title: "Merchant of Record (Paddle/Lemon Squeezy)",
    detail: "A Merchant-of-Record payment provider is integrated; it handles global tax/VAT in exchange for transaction fees and requires vendor approval.",
    packages: ["@paddle/paddle-js", "paddle-sdk", "@lemonsqueezy/lemonsqueezy.js"],
    envNames: /^(PADDLE_|LEMON_SQUEEZY_)/,
    links: [{ label: "Paddle pricing", url: "https://www.paddle.com/pricing" }],
  },
  {
    id: "twilio",
    name: "Twilio",
    category: "paid-api-required",
    severity: "critical",
    title: "Twilio SMS/voice — usage billing",
    detail: "Twilio credentials are used for SMS/WhatsApp/voice. Sending messages or making calls costs per use and requires a Twilio account with a purchased number.",
    packages: ["twilio"],
    envNames: /^TWILIO_(ACCOUNT_SID|AUTH_TOKEN|PHONE_NUMBER|WHATSAPP)/,
    content: /api\.twilio\.com/,
    links: [{ label: "Twilio pricing", url: "https://www.twilio.com/pricing" }],
  },
  {
    id: "whatsapp-business",
    name: "WhatsApp Business API",
    category: "usage-based-service",
    severity: "warning",
    title: "WhatsApp Business / Meta messaging",
    detail: "WhatsApp Business API access (directly via Meta or a BSP such as Twilio/360dialog) typically requires a business account, template approval and per-conversation pricing.",
    envNames: /^(WHATSAPP_|META_|FACEBOOK_)/,
    content: /graph\.facebook\.com|whatsapp\.com\/business/,
    links: [{ label: "WhatsApp Business pricing", url: "https://business.whatsapp.com/products/platform-pricing" }],
  },
  {
    id: "sendgrid",
    name: "SendGrid",
    category: "optional-paid-integration",
    severity: "warning",
    title: "SendGrid email API",
    detail: "SendGrid delivers transactional/marketing email. A free tier exists; production volume requires a paid plan and domain authentication.",
    packages: ["@sendgrid/mail"],
    envNames: /^SENDGRID_API_KEY$/,
    links: [{ label: "SendGrid pricing", url: "https://sendgrid.com/en-us/pricing" }],
  },
  {
    id: "resend",
    name: "Resend",
    category: "optional-paid-integration",
    severity: "info",
    title: "Resend email API",
    detail: "Resend is a hosted developer email service with a small free tier; production domains and volume require a paid plan.",
    packages: ["resend"],
    envNames: /^RESEND_API_KEY$/,
    links: [{ label: "Resend pricing", url: "https://resend.com/pricing" }],
  },
  {
    id: "mailgun",
    name: "Mailgun",
    category: "optional-paid-integration",
    severity: "info",
    title: "Mailgun email service",
    detail: "Mailgun provides email sending/validation with usage-based pricing after a trial/free allowance.",
    packages: ["mailgun.js", "mailgun"],
    envNames: /^MAILGUN_/,
    links: [{ label: "Mailgun pricing", url: "https://www.mailgun.com/pricing/" }],
  },
  {
    id: "aws",
    name: "Amazon Web Services",
    category: "usage-based-service",
    severity: "warning",
    title: "AWS services / credentials",
    detail: "AWS SDKs or credential variables are present. S3, SES, SQS, Lambda, Bedrock and other services are usage-billed; IAM setup and security configuration are required. LocalStack can emulate some services for development.",
    packagePrefixes: ["@aws-sdk/", "aws-sdk"],
    envNames: /^(AWS_ACCESS_KEY_ID|AWS_SECRET_ACCESS_KEY|AWS_REGION|AWS_S3|S3_BUCKET|AWS_BUCKET)/,
    content: /amazonaws\.com/,
    links: [{ label: "AWS pricing", url: "https://aws.amazon.com/pricing/" }],
  },
  {
    id: "gcp",
    name: "Google Cloud",
    category: "usage-based-service",
    severity: "warning",
    title: "Google Cloud Platform services",
    detail: "Google Cloud client libraries or project variables are detected (Storage, Pub/Sub, Vision, Maps, etc.). These require a billing-enabled GCP project beyond free-tier limits.",
    packagePrefixes: ["@google-cloud/"],
    envNames: /^(GCP_|GOOGLE_CLOUD_|GCLOUD_)/,
    content: /googleapis\.com\/(storage|pubsub|maps|vision)/,
    links: [{ label: "Google Cloud pricing", url: "https://cloud.google.com/pricing" }],
  },
  {
    id: "azure",
    name: "Microsoft Azure",
    category: "usage-based-service",
    severity: "warning",
    title: "Azure services / credentials",
    detail: "Azure SDKs or connection strings are present; Azure resources (Storage, OpenAI, Communication Services) are billed to an Azure subscription.",
    packagePrefixes: ["@azure/"],
    envNames: /^(AZURE_|AZURE_STORAGE|APPLICATIONINSIGHTS_)/,
    links: [{ label: "Azure pricing", url: "https://azure.microsoft.com/pricing/" }],
  },
  {
    id: "cloudflare",
    name: "Cloudflare",
    category: "optional-paid-integration",
    severity: "info",
    title: "Cloudflare / R2 / Workers",
    detail: "Cloudflare configuration or API tokens are detected. CDN/DNS and Workers have generous free tiers; R2 storage, paid plans and higher Workers usage incur charges.",
    packages: ["cloudflare", "wrangler"],
    envNames: /^(CLOUDFLARE_API_TOKEN|CLOUDFLARE_ACCOUNT_ID|CF_)/,
    content: /cloudflare\.com|r2\.cloudflarestorage\.com/,
    links: [{ label: "Cloudflare pricing", url: "https://www.cloudflare.com/plans/" }],
  },
  {
    id: "vercel-hosting",
    name: "Vercel",
    category: "hosted-enterprise",
    severity: "info",
    title: "Configured for Vercel deployment",
    detail: "A vercel.json or Vercel integration exists. Deployment on Vercel's Hobby plan is free for non-commercial use; commercial teams require Pro/Enterprise, and bandwidth/function usage is metered. Self-hosting on Node/Docker may be possible depending on framework features.",
    packages: ["@vercel/analytics", "@vercel/postgres", "@vercel/kv", "vercel"],
    content: /vercel\.app|vercel\.com/,
    links: [{ label: "Vercel pricing", url: "https://vercel.com/pricing" }],
  },
  {
    id: "paas-deploy",
    name: "Managed PaaS (Railway/Render/Fly/Heroku)",
    category: "hosted-enterprise",
    severity: "info",
    title: "Managed deployment platform config",
    detail: "Deployment manifests for a managed PaaS were found (Railway/Render/Fly/Heroku). These simplify hosting but charge for compute, databases and bandwidth; the same app can often run on a plain VPS or Docker host.",
    content: /railway\.app|render\.com|fly\.dev|herokuapp\.com/,
  },
  {
    id: "supabase",
    name: "Supabase",
    category: "optional-paid-integration",
    severity: "warning",
    title: "Supabase — hosted backend or self-hosted Postgres",
    detail: "Supabase client/configuration is detected. Supabase is open core and self-hostable (Postgres + Auth + Storage + Realtime), but Supabase Cloud projects pause on free tier and paid plans are needed for production. You can also point it at a self-hosted Postgres-compatible backend.",
    packages: ["@supabase/supabase-js", "@supabase/ssr"],
    envNames: /^(SUPABASE_URL|NEXT_PUBLIC_SUPABASE_URL|SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY)/,
    content: /supabase\.co/,
    links: [
      { label: "Supabase pricing", url: "https://supabase.com/pricing" },
      { label: "Self-hosting", url: "https://supabase.com/docs/guides/self-hosting" },
    ],
  },
  {
    id: "firebase",
    name: "Firebase / Google",
    category: "usage-based-service",
    severity: "warning",
    title: "Firebase backend — usage billing + vendor lock-in",
    detail: "Firebase SDK/configuration is present (Auth, Firestore, Storage, Functions, FCM). Spark free tier exists; production usage follows Blaze pay-as-you-go. Firebase services are proprietary managed Google infrastructure, which can complicate white-label/self-host stories.",
    packages: ["firebase", "firebase-admin", "firebase-functions"],
    envNames: /^(FIREBASE_|NEXT_PUBLIC_FIREBASE_)/,
    content: /firebaseio\.com|googleapis\.com\/firebase/,
    links: [{ label: "Firebase pricing", url: "https://firebase.google.com/pricing" }],
  },
  {
    id: "clerk",
    name: "Clerk",
    category: "optional-paid-integration",
    severity: "warning",
    title: "Clerk authentication — MAU-based pricing",
    detail: "Clerk provides hosted auth/user management with a free monthly-active-user allowance; beyond it, and for advanced features (SSO, organizations), paid plans apply. Auth could be replaced with self-hosted Auth.js/Lucia/Keycloak if needed.",
    packages: ["@clerk/nextjs", "@clerk/react", "@clerk/clerk-sdk-node", "@clerk/backend"],
    envNames: /^(CLERK_SECRET_KEY|NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY|CLERK_PUBLISHABLE_KEY)/,
    links: [{ label: "Clerk pricing", url: "https://clerk.com/pricing" }],
  },
  {
    id: "auth0",
    name: "Auth0 / Okta",
    category: "optional-paid-integration",
    severity: "warning",
    title: "Auth0 identity platform",
    detail: "Auth0 integration detected. A free tier exists; production B2B features (SAML/SSO, MFA, organizations) and larger MAU volumes require paid plans.",
    packages: ["@auth0/auth0-react", "@auth0/nextjs-auth0", "auth0"],
    envNames: /^(AUTH0_|AUTH0_CLIENT|AUTH0_DOMAIN)/,
    links: [{ label: "Auth0 pricing", url: "https://auth0.com/pricing" }],
  },
  {
    id: "upstash",
    name: "Upstash",
    category: "usage-based-service",
    severity: "warning",
    title: "Upstash serverless data services",
    detail: "Upstash Redis/QStash/Vector credentials or SDKs are present. These are managed pay-per-command services; the Redis dependency itself can be replaced by self-hosted Redis/Valkey.",
    packages: ["@upstash/redis", "@upstash/qstash", "@upstash/vector", "@upstash/ratelimit"],
    envNames: /^(UPSTASH_|QSTASH_)/,
    links: [{ label: "Upstash pricing", url: "https://upstash.com/pricing" }],
  },
  {
    id: "pusher",
    name: "Pusher",
    category: "optional-paid-integration",
    severity: "info",
    title: "Pusher realtime channels",
    detail: "Pusher hosted WebSocket channels are integrated; free tier limited to 200k messages/day and 100 connections; production scale needs a paid plan. Self-hostable alternatives include Socket.IO + Redis or Ably.",
    packages: ["pusher", "pusher-js"],
    envNames: /^(PUSHER_|NEXT_PUBLIC_PUSHER)/,
    links: [{ label: "Pusher pricing", url: "https://pusher.com/channels/pricing/" }],
  },
  {
    id: "algolia",
    name: "Algolia",
    category: "usage-based-service",
    severity: "warning",
    title: "Algolia hosted search",
    detail: "Algolia search SDK/keys detected. It is a managed usage-based search API (records + requests). Open-source self-hostable alternatives: Meilisearch, Typesense or OpenSearch.",
    packages: ["algoliasearch", "react-instantsearch", "@algolia/client-search"],
    envNames: /^(ALGOLIA_|NEXT_PUBLIC_ALGOLIA)/,
    links: [{ label: "Algolia pricing", url: "https://www.algolia.com/pricing/" }],
  },
  {
    id: "pinecone",
    name: "Pinecone",
    category: "usage-based-service",
    severity: "warning",
    title: "Pinecone vector database",
    detail: "Pinecone is a fully managed vector database with usage/storage pricing. It can be swapped for self-hosted Qdrant, Weaviate, Milvus or pgvector.",
    packages: ["@pinecone-database/pinecone"],
    envNames: /^PINECONE_/,
    links: [{ label: "Pinecone pricing", url: "https://www.pinecone.io/pricing/" }],
  },
  {
    id: "cloudinary",
    name: "Cloudinary",
    category: "optional-paid-integration",
    severity: "info",
    title: "Cloudinary media management",
    detail: "Cloudinary image/video transformation and hosting is integrated. Free tier has storage/bandwidth credits; high media volume needs paid plans. Alternatives: local storage + Sharp, S3/R2 + imgproxy.",
    packages: ["cloudinary", "@cloudinary/react", "next-cloudinary"],
    envNames: /^(CLOUDINARY_|NEXT_PUBLIC_CLOUDINARY)/,
    links: [{ label: "Cloudinary pricing", url: "https://cloudinary.com/pricing" }],
  },
  {
    id: "mapbox",
    name: "Mapbox",
    category: "usage-based-service",
    severity: "warning",
    title: "Mapbox maps — per-map-load billing",
    detail: "Mapbox tokens/SDK detected. Mapbox bills by map loads/requests beyond a free allowance and requires a public token configuration. OpenStreetMap + Leaflet/MapLibre can remove this cost.",
    packages: ["mapbox-gl", "react-map-gl", "@mapbox/mapbox-sdk"],
    envNames: /^(MAPBOX_|NEXT_PUBLIC_MAPBOX)/,
    content: /api\.mapbox\.com/,
    links: [{ label: "Mapbox pricing", url: "https://www.mapbox.com/pricing" }],
  },
  {
    id: "google-maps",
    name: "Google Maps Platform",
    category: "usage-based-service",
    severity: "warning",
    title: "Google Maps APIs",
    detail: "Google Maps/Places/Geocoding APIs are integrated; a billing-enabled GCP project and API key are required, with per-request SKU pricing and a monthly credit.",
    packages: ["@googlemaps/js-api-loader", "@googlemaps/google-maps-services-js"],
    envNames: /^(GOOGLE_MAPS|NEXT_PUBLIC_GOOGLE_MAPS|GMAPS)/,
    content: /maps\.googleapis\.com/,
    links: [{ label: "Google Maps pricing", url: "https://mapsplatform.google.com/pricing/" }],
  },
  {
    id: "sentry",
    name: "Sentry",
    category: "optional-paid-integration",
    severity: "info",
    title: "Sentry error monitoring",
    detail: "Sentry SDK/DSN detected. Developer free tier exists; production event volume requires paid plans. Self-hosted Sentry or alternatives (GlitchTip, Highlight) are possible.",
    packages: ["@sentry/nextjs", "@sentry/react", "@sentry/node"],
    envNames: /^(SENTRY_DSN|NEXT_PUBLIC_SENTRY_DSN|SENTRY_AUTH_TOKEN)/,
    links: [{ label: "Sentry pricing", url: "https://sentry.io/pricing/" }],
  },
  {
    id: "posthog",
    name: "Product analytics (PostHog/Amplitude/Mixpanel/Segment/GA)",
    category: "optional-paid-integration",
    severity: "info",
    title: "Analytics / tracking vendor",
    detail: "Product or marketing analytics SDKs are present. Most offer free monthly allowances then usage pricing; PostHog can self-host, while Amplitude/Mixpanel/Segment/Google Analytics are hosted vendors with data-sharing implications.",
    packages: ["posthog-js", "posthog-node", "@amplitude/analytics-browser", "mixpanel-browser", "@segment/analytics-next", "react-ga4"],
    envNames: /^(POSTHOG_|AMPLITUDE_|MIXPANEL_|SEGMENT_)/,
    links: [{ label: "PostHog pricing", url: "https://posthog.com/pricing" }],
  },
  {
    id: "discord-slack-telegram",
    name: "Chat platform bots (Slack/Discord/Telegram)",
    category: "credential-needed",
    severity: "info",
    title: "Messaging bot tokens required",
    detail: "Bot tokens or webhook secrets for Slack/Discord/Telegram are referenced. These platforms are free for most bot usage but require account/app creation, token management and platform policy compliance.",
    envNames: /^(SLACK_|DISCORD_|TELEGRAM_BOT_TOKEN)/,
    content: /hooks\.slack\.com|discord\.com\/api\/webhooks|api\.telegram\.org/,
  },
  {
    id: "docker-infra",
    name: "Self-hosted infrastructure (Docker images)",
    category: "self-hosted-infrastructure",
    severity: "info",
    title: "Containerized infrastructure services",
    detail: "Docker Compose / Dockerfile references stateful services (databases, caches, queues or search engines). These are typically open-source and free to self-host, but you pay the server/compute/storage and ops effort; managed cloud equivalents are optional.",
    content: /image:\s*["']?(postgres|pgvector|mysql|mariadb|mongo|redis|valkey|rabbitmq|kafka|elasticsearch|opensearch|meilisearch|typesense|qdrant|weaviate|chromadb|minio|memcached|nats|natsio)[\w./:-]*/,
  },
  {
    id: "playwright",
    name: "Browser automation (Playwright/Puppeteer)",
    category: "self-hosted-infrastructure",
    severity: "info",
    title: "Browser automation compute",
    detail: "Headless browser tooling is used. The libraries are free and open source, but running browsers needs meaningful memory/CPU and may require proxy services for scraping at scale (third-party proxy cost).",
    packages: ["playwright", "@playwright/test", "puppeteer", "puppeteer-core"],
  },
];

const GENERIC_SECRET_RE = /(API[_-]?KEY|ACCESS[_-]?TOKEN|AUTH[_-]?TOKEN|SECRET[_-]?KEY|CLIENT[_-]?SECRET|PASSWORD|PASSWD|PRIVATE[_-]?KEY|WEBHOOK[_-]?SECRET|DATABASE_URL|REDIS_URL|MONGODB_URI|CONNECTION_STRING|DSN)$/i;

interface EnvRef {
  name: string;
  path: string;
  excerpt: string;
}

function buildContext(files: EvidenceFile[]) {
  const fileByPath = new Map(files.map((f) => [f.path.toLowerCase(), f]));
  const pkgFile = files.find((f) => f.kind === "manifest-node");
  let pkg: Record<string, any> | null = null;
  if (pkgFile) {
    try {
      pkg = JSON.parse(pkgFile.content);
    } catch {
      pkg = null;
    }
  }
  const depNames = new Set<string>();
  if (pkg) {
    for (const section of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
      const deps = pkg[section];
      if (deps && typeof deps === "object") Object.keys(deps).forEach((d) => depNames.add(d));
    }
  }
  // Also treat dependency tokens from other ecosystems as searchable text.
  const envRefs: EnvRef[] = [];
  for (const file of files) {
    const isEnv = file.kind === "env-example" || /\.env(\.|$)/i.test(file.path);
    const lines = file.content.split(/\r?\n/);
    lines.forEach((line, i) => {
      const decl = line.match(/^\s*(?:export\s+)?([A-Z][A-Z0-9_]{2,})\s*=/);
      if (decl && (isEnv || /env/i.test(file.path))) {
        envRefs.push({ name: decl[1], path: file.path, excerpt: line.trim().slice(0, 220) });
      }
      const usage = line.match(/(?:process\.env|import\.meta\.env|Deno\.env)\.([A-Z0-9_]{3,})/);
      if (usage && !envRefs.some((e) => e.name === usage[1] && e.path === file.path)) {
        envRefs.push({ name: usage[1], path: file.path, excerpt: line.trim().slice(0, 220) });
      }
    });
  }
  return { files, fileByPath, pkg, depNames, envRefs };
}

function evidenceFor(
  rule: ServiceRule,
  ctx: ReturnType<typeof buildContext>,
  owner: string,
  repo: string,
  branch: string | null,
): EvidenceRef[] {
  const refs: EvidenceRef[] = [];
  const push = (path: string, excerpt: string) => {
    if (refs.length >= 3) return;
    if (refs.some((r) => r.path === path && r.excerpt === excerpt)) return;
    refs.push({ path, excerpt: excerpt.slice(0, 260), url: githubBlobUrl(owner, repo, branch, path) });
  };

  // Package evidence
  if (rule.packages || rule.packagePrefixes) {
    for (const dep of ctx.depNames) {
      if (rule.packages?.includes(dep) || rule.packagePrefixes?.some((p) => dep.startsWith(p))) {
        const pkgPath = ctx.pkg ? "package.json" : "dependency manifest";
        const pkgFile = ctx.files.find((f) => f.path === "package.json");
        const line = pkgFile?.content.split(/\r?\n/).find((l) => l.includes(`"${dep}"`));
        push(pkgPath, line?.trim() ?? `Dependency: ${dep}`);
      }
    }
    // Non-npm manifests: raw text scan for package tokens
    for (const file of ctx.files) {
      if (file.kind.startsWith("manifest-") && file.kind !== "manifest-node") {
        for (const pkg of rule.packages ?? []) {
          const re = new RegExp(`(^|[\\s"'=>-])${pkg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([=<>\\s"']|$)`, "m");
          const m = file.content.match(re);
          if (m) {
            const line = file.content.split(/\r?\n/).find((l) => l.includes(pkg));
            push(file.path, line?.trim() ?? `Dependency token: ${pkg}`);
          }
        }
      }
    }
  }

  // Env evidence
  if (rule.envNames) {
    for (const ref of ctx.envRefs) {
      if (rule.envNames.test(ref.name)) push(ref.path, ref.excerpt || ref.name);
    }
  }

  // Content regex evidence
  if (rule.content) {
    for (const file of ctx.files) {
      if (refs.length >= 3) break;
      const m = file.content.match(rule.content);
      if (m && m.index !== undefined) {
        const lineStart = file.content.lastIndexOf("\n", m.index) + 1;
        const lineEnd = file.content.indexOf("\n", m.index);
        const excerpt = file.content.slice(lineStart, lineEnd === -1 ? undefined : lineEnd).trim();
        push(file.path, excerpt);
      }
    }
  }

  // README signal
  if (rule.readmeSignal) {
    const readme = ctx.files.find((f) => f.kind === "readme");
    if (readme) {
      const m = readme.content.match(rule.readmeSignal);
      if (m && m.index !== undefined) {
        const lineStart = readme.content.lastIndexOf("\n", m.index) + 1;
        const lineEnd = readme.content.indexOf("\n", m.index);
        push(readme.path, readme.content.slice(lineStart, lineEnd === -1 ? undefined : lineEnd).trim());
      }
    }
  }

  return refs;
}

const README_COST_SIGNALS: Array<{ re: RegExp; category: CostCategory; title: string; detail: string; severity: CostFinding["severity"] }> = [
  {
    re: /[^.\n]*(?:cloud version|hosted (?:version|service|platform)|managed cloud|enterprise (?:edition|plan|features?|offerings?)|contact (?:our )?sales|commercial license|paid plan|subscription required|pricing page)[^.\n]*/gi,
    category: "hosted-enterprise",
    severity: "warning",
    title: "README mentions hosted / enterprise / commercial offerings",
    detail: "The documentation references a hosted, enterprise or commercial edition. Core code may be open source while advanced features, SLAs, hosting or support are commercial. Verify what the open-source repository actually includes versus the vendor offering.",
  },
  {
    re: /[^.\n]*(?:api key|access token|secret key|credentials?)[^.\n]*(?:required|needed|must|create|obtain|sign up)[^.\n]*/gi,
    category: "credential-needed",
    severity: "info",
    title: "Setup requires external credentials",
    detail: "The README tells users to obtain API credentials. Identify the provider and whether its service has free limits or production costs.",
  },
  {
    re: /[^.\n]*(?:free tier|free plan|free for|open[- ]source|self[- ]host(?:ed|ing)?|docker compose)[^.\n]*/gi,
    category: "self-hosted-infrastructure",
    severity: "info",
    title: "Self-hosting / free-tier mention",
    detail: "The README references self-hosting, Docker or a free tier, which suggests a self-hosted path may avoid vendor hosting fees (infrastructure costs still apply).",
  },
];

export function analyzeCosts(input: {
  files: EvidenceFile[];
  owner: string;
  repo: string;
  defaultBranch: string | null;
  homepage?: string | null;
}): CostAssessment {
  const { files, owner, repo, defaultBranch, homepage } = input;
  const ctx = buildContext(files);
  const findings: CostFinding[] = [];
  const seen = new Set<string>();

  // If the project runs an official product site, the OSS repository is often
  // the open core of a hosted/commercial service — flag it as inferred.
  if (homepage && /^https?:\/\//.test(homepage)) {
    let host = homepage;
    try {
      host = new URL(homepage).hostname.replace(/^www\./, "");
    } catch {
      /* keep raw */
    }
    if (host && host !== "github.com") {
      findings.push({
        id: "official-hosted-service",
        category: "hosted-enterprise",
        severity: "info",
        title: `Official hosted service / product site: ${host}`,
        detail: `The repository advertises an official website at ${homepage}. Open-source repositories commonly power a hosted or cloud edition with separate pricing, accounts or terms. Verify which features are available in this self-hosted code versus the vendor's hosted offering, and whether commercial use of the hosted brand/service carries cost.`,
        evidence: [{ path: "GitHub repository homepage", excerpt: homepage, url: `https://github.com/${owner}/${repo}` }],
        sourceLinks: [{ label: `Visit ${host}`, url: homepage }],
        confidence: "inferred",
      });
    }
  }

  for (const rule of RULES) {
    const refs = evidenceFor(rule, ctx, owner, repo, defaultBranch);
    const hasSignal =
      refs.length > 0 ||
      (rule.packages?.some((p) => ctx.depNames.has(p)) ?? false) ||
      (rule.packagePrefixes?.some((p) => [...ctx.depNames].some((d) => d.startsWith(p))) ?? false);
    if (!hasSignal) continue;
    if (seen.has(rule.id)) continue;
    seen.add(rule.id);
    findings.push({
      id: rule.id,
      category: rule.category,
      severity: rule.severity,
      title: rule.title,
      detail: rule.detail,
      evidence: refs,
      sourceLinks: rule.links ?? [],
      confidence: refs.some((r) => r.path) ? "verified-in-repo" : "inferred",
    });
  }

  // Generic secret-ish environment variables not explained by a specific rule.
  const explainedEnv = new Set<string>();
  findings.forEach((f) => {
    const rule = RULES.find((r) => r.id === f.id);
    if (rule?.envNames) ctx.envRefs.forEach((e) => rule.envNames && rule.envNames.test(e.name) && explainedEnv.add(e.name));
  });
  const genericEnv = ctx.envRefs.filter((e) => GENERIC_SECRET_RE.test(e.name) && !explainedEnv.has(e.name));

  // Connection URLs usually reveal real infrastructure — keep a few explicit.
  const connectionRefs = genericEnv.filter((e) => /(DATABASE_URL|REDIS_URL|MONGO[A-Z_]*URI|POSTGRES_[A-Z]*|DB_[A-Z_]*(URL|NAME|HOST)|RABBITMQ|AMQP_|KAFKA_)/.test(e.name));
  const seenConn = new Set<string>();
  for (const ref of connectionRefs) {
    if (seenConn.has(ref.name) || seenConn.size >= 5) continue;
    seenConn.add(ref.name);
    findings.push({
      id: `env-${ref.name.toLowerCase()}`,
      category: "self-hosted-infrastructure",
      severity: "info",
      title: `${ref.name} — data-service connection`,
      detail: "A database/cache/message connection variable is referenced. This commonly points to self-hostable infrastructure (PostgreSQL, Redis, MongoDB, RabbitMQ/Kafka); managed cloud equivalents would add hosting cost.",
      evidence: [{ path: ref.path, excerpt: ref.excerpt, url: githubBlobUrl(owner, repo, defaultBranch, ref.path) }],
      sourceLinks: [],
      confidence: "verified-in-repo",
    });
  }

  // The long tail of provider API keys is aggregated into one readable finding.
  const keyRefs = genericEnv.filter((e) => !connectionRefs.includes(e));
  const keyNames = [...new Set(keyRefs.map((r) => r.name))].slice(0, 60);
  if (keyNames.length >= 4) {
    const sampleRefs = keyRefs.slice(0, 2).map((r) => ({ path: r.path, excerpt: r.excerpt, url: githubBlobUrl(owner, repo, defaultBranch, r.path) }));
    findings.push({
      id: "additional-provider-credentials",
      category: "credential-needed",
      severity: "info",
      title: `${keyNames.length} optional provider / service credentials — bring-your-own keys`,
      detail:
        `The configuration references many third-party API keys or tokens (e.g. ${keyNames.slice(0, 14).join(", ")}${keyNames.length > 14 ? ", …" : ""}). These are usually OPTIONAL provider integrations: enable only the one service you actually use. Agent/model keys bill per token unless a local/free option (e.g. Ollama or a :free model) is configured; other keys may be optional integrations. Inspect the referenced environment example for which are required versus optional.`,
      evidence: sampleRefs,
      sourceLinks: [],
      confidence: "verified-in-repo",
    });
  } else {
    for (const ref of keyRefs.slice(0, 6)) {
      findings.push({
        id: `env-${ref.name.toLowerCase()}`,
        category: "credential-needed",
        severity: "warning",
        title: `${ref.name} — configuration / secret required`,
        detail: "A secret/key-style environment variable is referenced. Identify the provider in the example configuration and check whether its free tier or pricing fits.",
        evidence: [{ path: ref.path, excerpt: ref.excerpt, url: githubBlobUrl(owner, repo, defaultBranch, ref.path) }],
        sourceLinks: [],
        confidence: "verified-in-repo",
      });
    }
  }

  // README commercial signals (deduplicated by sentence).
  const readme = files.find((f) => f.kind === "readme");
  if (readme) {
    const usedSentences = new Set<string>();
    for (const signal of README_COST_SIGNALS) {
      const matches = readme.content.match(signal.re) ?? [];
      const picked = matches
        .map((s) => s.replace(/\s+/g, " ").trim())
        .filter((s) => s.length > 24 && s.length < 320)
        .filter((s) => {
          const key = s.slice(0, 80).toLowerCase();
          if (usedSentences.has(key)) return false;
          usedSentences.add(key);
          return true;
        })
        .slice(0, 3);
      if (picked.length === 0) continue;
      findings.push({
        id: `readme-signal-${signal.category}`,
        category: signal.category,
        severity: signal.severity,
        title: signal.title,
        detail: signal.detail,
        evidence: picked.map((sentence) => {
          const idx = readme.content.indexOf(sentence.slice(0, 40));
          return {
            path: readme.path,
            excerpt: sentence,
            url: githubBlobUrl(owner, repo, defaultBranch, readme.path),
          };
        }),
        sourceLinks: [],
        confidence: "verified-in-repo",
      });
    }
  }

  // Sort: critical, warning, info; then stable title.
  const rank = { critical: 0, warning: 1, info: 2 } as const;
  findings.sort((a, b) => rank[a.severity] - rank[b.severity] || a.title.localeCompare(b.title));

  const requiredPaidServices = findings
    .filter((f) => f.category === "paid-api-required")
    .map((f) => f.title.split(" — ")[0]);
  const optionalServices = findings
    .filter((f) => f.category === "optional-paid-integration" || f.category === "usage-based-service")
    .map((f) => f.title.split(" — ")[0]);
  const selfHostable = findings.filter((f) => f.category === "self-hosted-infrastructure").map((f) => f.title);

  const criticalCount = findings.filter((f) => f.severity === "critical").length;
  const summary =
    findings.length === 0
      ? "No obvious paid external services or credential requirements were detected in the inspected manifests, configuration and documentation. This does not guarantee zero operating cost: hosting, infrastructure, domain, support and transitive dependencies still apply."
      : `RepoIntel found ${findings.length} cost/vendor signal${findings.length === 1 ? "" : "s"} (${criticalCount} likely required paid integration${criticalCount === 1 ? "" : "s"}). Distinguish what the open-source core needs to run from optional hosted add-ons, and verify live pricing before committing.`;

  return {
    findings,
    requiredPaidServices: [...new Set(requiredPaidServices)],
    optionalServices: [...new Set(optionalServices)],
    selfHostable: [...new Set(selfHostable)],
    unverifiable: [
      "Current pricing, free-tier limits, quotas and contract terms of every third-party service (check each provider's official pricing page).",
      "Licenses of transitive dependencies — only direct manifests and top-level files were inspected; run a full SBOM/license scan (e.g. license-checker, pip-licenses) before redistribution.",
      "Whether the vendor's hosted/cloud or enterprise edition contains features absent from this repository.",
      "Trademark ownership, domain ownership and any patent grants beyond the repository license text.",
      "Future license changes by the vendor (e.g. projects that moved from open source to source-available licenses).",
    ],
    summary,
  };
}
