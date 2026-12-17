import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Pas de stockage R2 à créer : les pages fixes (about, login...) sont servies
// depuis les fichiers du site, les autres sont rendues à la demande et les
// réponses de Sakugabooru sont gardées par lib/edge-cache.ts.
export default defineCloudflareConfig({
    incrementalCache: staticAssetsIncrementalCache,
});
