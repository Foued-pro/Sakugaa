/**
 * Statistiques du site dans le terminal, pour chercher un problème sans ouvrir /admin.
 * Lecture seule, avec la connexion Cloudflare de wrangler.
 *
 *   npm run stats                          état actuel : dernier quart d'heure, 24 heures
 *   npm run stats -- --at 2026-12-18T15:15 le même résumé, à cette heure-là (heure de l'ordinateur)
 *   npm run stats -- --local               base locale
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { betterSearch, buildIndex } from '../lib/tag-index';
import type { Stats } from '../server/analytics';

const args = process.argv.slice(2);
const at = args.includes('--at') ? Math.floor(new Date(args[args.indexOf('--at') + 1] ?? '').getTime() / 1000) : Math.floor(Date.now() / 1000);
if (!Number.isFinite(at)) throw new Error('Date illisible après --at, par exemple 2026-12-18T15:15');

function query<T>(sql: string): T[] {
    const out = execFileSync(process.execPath, [join('node_modules', 'wrangler', 'bin', 'wrangler.js'), 'd1', 'execute', 'sakugaa', args.includes('--local') ? '--local' : '--remote', '--json', '--command', sql],
        { encoding: 'utf8', maxBuffer: 64_000_000, stdio: ['ignore', 'pipe', 'pipe'] });
    return (JSON.parse(out.slice(out.indexOf('['))) as { results: T[] }[])[0]?.results ?? [];
}

const when = (seconds: number) => new Date(seconds * 1000).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
const title = (text: string) => console.log(`\n# ${text}`);
const list = (rows: { name?: unknown; n?: unknown }[] = []) => rows.map(row => `${row.name} (${row.n})`).join(', ') || 'rien';
interface Snapshot { at: number; quarter: string; day: string | null }
interface Quarter { version: string; deployedAt: string; requests: Record<string, unknown>[]; incidents: Record<string, unknown>[]; callers: Record<string, { name: unknown; n: unknown }[]>; cloudflareLastHour: unknown; problems: string[] }

const [last] = query<Snapshot>(`SELECT at, quarter, day FROM snapshots WHERE at <= ${at + 900} ORDER BY at DESC LIMIT 1`);
if (!last) console.log('Aucun résumé à cette date.');
else {
    const quarter = JSON.parse(last.quarter) as Quarter;
    title(`15 minutes avant ${when(last.at)} · version ${quarter.version.slice(0, 8)} mise en ligne ${quarter.deployedAt}`);
    console.log('Requêtes par robot et code :', quarter.requests.map(row => `${row.bot || 'humains'} ${row.status} (${row.n})`).join(', ') || 'aucune');
    for (const [name, rows] of Object.entries(quarter.callers)) console.log(`${name} : ${list(rows)}`);
    console.log('Cloudflare, dernière heure :', JSON.stringify(quarter.cloudflareLastHour));
    if (quarter.problems.length) console.log('Données illisibles :', quarter.problems.join(' ; '));
    title('Incidents de ce quart d\'heure');
    for (const row of quarter.incidents) console.log(`${row.n} × ${row.status} ${row.path} ${row.note} | ${row.bot || 'humain'} | ${row.browser}`);

    title('Requêtes par quart d\'heure, 6 heures avant');
    for (const row of query<Snapshot>(`SELECT at, quarter, NULL AS day FROM snapshots WHERE at <= ${last.at} AND at > ${last.at - 21_600} ORDER BY at`)) {
        const { requests, version } = JSON.parse(row.quarter) as Quarter;
        const count = (keep: (item: Record<string, unknown>) => boolean) => requests.filter(keep).reduce((sum, item) => sum + Number(item.n), 0);
        console.log(when(row.at), 'humains', count(item => !item.bot), 'robots', count(item => Boolean(item.bot)), 'erreurs', count(item => Number(item.status) >= 500), version.slice(0, 8));
    }
}

const [hour] = query<Snapshot>(`SELECT at, '' AS quarter, day FROM snapshots WHERE at <= ${at + 900} AND day IS NOT NULL ORDER BY at DESC LIMIT 1`);
if (hour?.day) {
    const stats = JSON.parse(hour.day) as Stats;
    title(`24 heures avant ${when(hour.at)}`);
    console.log(JSON.stringify(stats.totals));
    if (stats.visits) console.log('Visites :', JSON.stringify(stats.visits));
    console.log('Cloudflare :', JSON.stringify(stats.outcomes));
    console.log('Scènes :', (stats.clips ?? []).map(row => `${row.path} ${row.title} (${row.people} pers., ${row.views} vues)`).join(' ; ') || 'rien');
    console.log('Tendances :', stats.rising?.map(row => `${row.name} (${row.people}, avant ${row.before})`).join(', ') || 'rien');
    console.log('Comparateur :', JSON.stringify(stats.comparisons));
    console.log('Recherches :', stats.searches.map(row => `${row.query} (${row.people ?? '?'} pers., ${row.count} pages)`).join(', '));
    console.log('Textes tapés :', (stats.typed ?? []).map(row => `${row.query} (${row.count})`).join(', ') || 'aucun');
    const read = (file: string) => JSON.parse(readFileSync(join('public', file), 'utf8'));
    const index = buildIndex({ ...read('search-index.json'), names: read('anime-names.json'), parts: read('anime-parts.json'), characters: read('characters.json') });
    const state = (row: Stats['empty'][number]) => betterSearch(index, row.query)?.tags.length === 1 ? 'fixed' : (row.last ?? Infinity) >= (stats.tidiedAt ?? 0) ? 'open' : 'old';
    for (const [name, label] of [['open', 'Sans résultat, à regarder'], ['fixed', 'Sans résultat, comprises maintenant'], ['old', 'Sans résultat, rangées']] as const) {
        console.log(`${label} :`, stats.empty.filter(row => state(row) === name).map(row => `${row.query} (${row.count}${row.last ? `, ${when(row.last)}` : ''})`).join(' ; ') || 'aucune');
    }
    console.log('Provenances :', stats.referrers.map(row => `${row.host} (${row.count})`).join(', '));
    console.log('Navigateurs, systèmes, langues :', [stats.browsers, stats.systems, stats.languages].map(rows => (rows ?? []).map(row => `${row.name} (${row.count})`).join(', ') || 'rien').join(' | '));
    title('Erreurs (« recent » : en cours)');
    for (const row of stats.errors) console.log(`${row.recent ? 'EN COURS' : 'ancienne'} ${row.status} ${row.path} ${row.note} | humains ${row.humans}, robots ${row.bots}, dernière ${row.last}`);
    title('Autres incidents');
    for (const row of stats.notes) console.log(`${row.recent ? 'EN COURS' : 'ancien'} ${row.humans + row.bots} × ${row.note} ${row.path} dernière ${row.last}`);
}
