/**
 * Plafond d'extractions d'images par jour. Cloudflare ne les facture pas tant que l'outil est en bêta ;
 * ensuite, ce sera 0,50 $ les 1 000. Réglage : FRAME_DAILY_LIMIT dans wrangler.jsonc.
 */
import type { Database } from '@/server/env';

export const DAILY_LIMIT = 'daily limit reached';
const DEFAULT_LIMIT = 10_000;

export interface BudgetEnv { DB?: Database; FRAME_DAILY_LIMIT?: string }

/** Jour dont le plafond est atteint : inutile de relire la base, ni la vidéo, jusqu'à demain. */
let spentDay = '';
const today = () => new Date().toISOString().slice(0, 10);
export const isSpent = () => spentDay === today();

/** Compte une extraction et lève une erreur au-delà du plafond. Sans compteur lisible, on n'extrait pas. */
export async function spendFrame(env: BudgetEnv): Promise<void> {
    if (!env.DB) return;
    const db = env.DB;
    if (isSpent()) throw new Error(DAILY_LIMIT);
    const day = today();
    const count = () => db.prepare('INSERT INTO frame_budget (day, used) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET used = used + 1 RETURNING used')
        .bind(day).first<{ used: number }>();
    const row = await count().catch(async () => {
        // Créée au premier besoin.
        await db.prepare('CREATE TABLE IF NOT EXISTS frame_budget (day TEXT PRIMARY KEY, used INTEGER NOT NULL)').run();
        return count();
    });
    const limit = Number(env.FRAME_DAILY_LIMIT ?? DEFAULT_LIMIT);
    if (row && row.used > limit) spentDay = day;
    if (!row || row.used > limit) throw new Error(DAILY_LIMIT);
}
