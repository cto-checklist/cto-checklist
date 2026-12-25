import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const MANIFESTS = [
  "package.json", "requirements.txt", "pyproject.toml", "Pipfile", "go.mod", "Gemfile",
  "composer.json", "pom.xml", "build.gradle", "build.gradle.kts", "Cargo.toml", "mix.exs",
  "docker-compose.yml", "docker-compose.yaml", "compose.yml", "compose.yaml", ".env.example",
];

const SIGNALS: Record<string, RegExp> = {
  "web-frontend": /\b(react|next|vue|nuxt|svelte|sveltekit|astro|angular|remix|solid-js|htmx|twig|blade|erb|jinja2?)\b/i,
  "http-api": /\b(express|fastify|hono|koa|nestjs|@nestjs\/core|next|django|flask|fastapi|rails|sinatra|laravel|symfony|gin-gonic|echo|fiber|spring-boot|actix-web|axum|phoenix)\b/i,
  database: /\b(pg|postgres(ql)?|mysql2?|mariadb|sqlite3?|better-sqlite3|mongodb|mongoose|prisma|drizzle-orm|typeorm|sequelize|knex|sqlalchemy|psycopg2?|activerecord|doctrine|eloquent|gorm|diesel|ecto|DATABASE_URL)\b/i,
  "cache-store": /\b(redis|ioredis|memcached|REDIS_URL|valkey)\b/i,
  "background-jobs": /\b(bullmq|bull|bee-queue|agenda|node-cron|celery|rq|sidekiq|resque|delayed_job|laravel\/horizon|temporal|inngest|trigger\.dev|amqplib|kafkajs|rabbitmq|sqs)\b/i,
  payments: /\b(stripe|braintree|paddle|adyen|paypal|lemonsqueezy|chargebee|recurly|STRIPE_[A-Z_]+)\b/i,
  "email-sending": /\b(nodemailer|resend|sendgrid|@sendgrid\/mail|postmark|mailgun|ses|mailchimp|actionmailer|swiftmailer|symfony\/mailer|SMTP_[A-Z_]+)\b/i,
  "llm-features": /\b(@anthropic-ai\/sdk|anthropic|openai|@google\/generative-ai|langchain|llamaindex|@ai-sdk\/[a-z-]+|cohere|mistralai|ANTHROPIC_API_KEY|OPENAI_API_KEY)\b/i,
  "user-accounts": /\b(next-auth|@auth\/core|better-auth|passport|lucia|clerk|@clerk\/[a-z-]+|auth0|supabase|firebase-auth|devise|django-allauth|laravel\/sanctum|jsonwebtoken|bcrypt(js)?|argon2)\b/i,
  "multi-language": /\b(i18next|react-intl|next-intl|vue-i18n|formatjs|lingui|gettext|rails-i18n|symfony\/translation)\b/i,
  "third-party-apis": /\b(axios|got|node-fetch|requests|httpx|faraday|guzzlehttp|stripe|twilio|sendgrid|openai|anthropic)\b/i,
};

export interface Detection {
  traits: string[];
  evidence: Record<string, string>;
}

/** Guesses project traits from dependency manifests. A starting point for a human to confirm. */
export function detectTraits(dir: string): Detection {
  const evidence: Record<string, string> = {};
  const texts: [string, string][] = [];
  // The root, plus one level of monorepo packages.
  const roots = [""];
  for (const group of ["packages", "apps", "services"]) {
    const g = join(dir, group);
    if (!existsSync(g)) continue;
    try {
      for (const name of readdirSync(g).slice(0, 40)) roots.push(join(group, name));
    } catch { /* not a folder */ }
  }
  for (const root of roots) {
    for (const name of MANIFESTS) {
      const p = join(dir, root, name);
      try {
        if (existsSync(p)) texts.push([join(root, name), readFileSync(p, "utf8").slice(0, 400_000)]);
      } catch { /* unreadable, skip */ }
    }
  }
  for (const [trait, re] of Object.entries(SIGNALS)) {
    for (const [name, text] of texts) {
      const m = re.exec(text);
      if (m) {
        evidence[trait] = `${m[0]} in ${name}`;
        break;
      }
    }
  }
  const has = (f: string) => existsSync(join(dir, f));
  if (has("Dockerfile") || texts.some(([n]) => /compose/.test(n))) {
    evidence.containers = has("Dockerfile") ? "Dockerfile" : "compose file";
  }
  if (has("CLAUDE.md") || has("AGENTS.md") || has(".cursorrules") || has(".cursor") || has(".claude")) {
    evidence["coding-agents"] = ["CLAUDE.md", "AGENTS.md", ".cursorrules", ".cursor", ".claude"].find(has)!;
  }
  if (!evidence["multi-language"]) {
    for (const d of ["locales", "i18n", "translations", "lang", "src/locales", "public/locales"]) {
      const p = join(dir, d);
      if (existsSync(p)) {
        try {
          if (readdirSync(p).length > 1) evidence["multi-language"] = `${d}/ folder`;
        } catch { /* not a folder */ }
        break;
      }
    }
  }
  if (evidence["user-accounts"] || evidence.payments) evidence["personal-data"] ??= "has accounts or payments";
  return { traits: Object.keys(evidence).sort(), evidence };
}
