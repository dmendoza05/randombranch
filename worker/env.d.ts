// Secrets aren't listed in wrangler.jsonc, so `wrangler types` can't see them.
// Set with: npx wrangler secret put UNSPLASH_ACCESS_KEY (locally: .dev.vars)
interface Env {
  UNSPLASH_ACCESS_KEY: string;
}
