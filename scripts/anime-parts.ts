/**
 * Saisons, films et suites de chaque anime, pour les boutons de saison et les suggestions.
 * Sakugabooru n'en donne pas la liste : on lit les clips de l'anime, leurs autres étiquettes
 * (« chainsaw_man_reze-hen ») et leur source (« #014 (S2 #01) »).
 * À lancer à la main quand une nouvelle saison sort : « npx tsx scripts/anime-parts.ts ». Environ 1 minute.
 * Les noms anglais écrits à la main sont dans data/anime-part-labels.json.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import type { AnimePart } from '../lib/anime-parts';
import { prettyTag } from '../lib/pretty-tag';
import { isFirstSeason, seasonNames, seasonTag } from '../lib/season';

interface Post { tags: string; source?: string }
/** Pour chaque anime : clips visibles, clips par saison écrite dans la source, et étiquettes trouvées avec lui. */
interface RawParts { clips: number; seasons: Record<string, number>; with: Record<string, number> }

const API = 'https://www.sakugabooru.com';
const FILE = 'public/anime-parts.json';
const LABELS = JSON.parse(fs.readFileSync('data/anime-part-labels.json', 'utf8')) as Record<string, string>;
/** Sans étiquette « _series », un anime moins présent a rarement plusieurs saisons. */
const MIN_CLIPS = 60;
const MAX_PAGES = 45;
/** Une partie plus petite n'a pas besoin de bouton. */
const MIN_PART = 10;
const MAX_PARTS = 14;
const MAX_SEASON = 12;
/** Part minimale des clips d'une étiquette qui doivent être de cet anime : écarte les jeux et les mélanges. */
const OWN_SHARE = 0.35;
const EXTRAS = /video_game|\((cm|mv|pv|commercial)\)|_(cm|mv|pv|ncop|op|ed)$|music_video|anniversary|jump_festa|commercial/;
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function get<T>(path: string): Promise<T> {
    for (let attempt = 1; ; attempt++) {
        const res = await fetch(`${API}/${path}`, { headers: { 'User-Agent': 'Sakugaa/1.0 (https://sakugaa.com)' } }).catch(() => null);
        if (res?.ok) return res.json() as Promise<T>;
        if (attempt === 5) throw new Error(`${path}: HTTP ${res?.status ?? 'failed'}`);
        await wait(3_000 * attempt);
    }
}

/** Clips déjà lus, pour refaire seulement le tri. */
const saved = process.argv[2];

async function read(anime: Map<string, number>): Promise<Record<string, RawParts>> {
    const roots = [...anime].filter(([tag, count]) => tag.endsWith('_series') || (count >= MIN_CLIPS && !anime.has(`${tag}_series`))).map(([tag]) => tag);
    console.log(`${roots.length} anime to read`);
    const result: Record<string, RawParts> = {};
    let next = 0;
    await Promise.all(Array.from({ length: 4 }, async () => {
        while (next < roots.length) {
            const root = roots[next++]!;
            const raw: RawParts = { clips: 0, seasons: {}, with: {} };
            for (let page = 1; page <= MAX_PAGES; page++) {
                const posts = await get<Post[]>(`post.json?limit=100&page=${page}&tags=${encodeURIComponent(root)}`);
                raw.clips += posts.length;
                for (const post of posts) {
                    const tags = post.tags.split(' ').filter(tag => tag !== root && anime.has(tag));
                    for (const tag of tags) raw.with[tag] = (raw.with[tag] ?? 0) + 1;
                    const source = post.source ?? '';
                    const season = isFirstSeason(source) ? '1' : /^#\d.*\(S(\d{1,2})\b/.exec(source)?.[1];
                    // La saison ne vaut que pour l'étiquette principale : « anime|2 ».
                    const main = root.replace(/_series$/, '');
                    if (season && (tags.includes(main) || main === root)) raw.seasons[season] = (raw.seasons[season] ?? 0) + 1;
                }
                if (posts.length < 100) break;
            }
            result[root] = raw;
            if (next % 100 === 0) console.log(next);
        }
    }));
    return result;
}

function labelOf(tag: string, base: string): string {
    if (LABELS[tag]) return LABELS[tag];
    const season = Array.from({ length: MAX_SEASON }, (_, i) => i + 1).find(n => seasonNames(base, n).includes(tag));
    if (season) return `Season ${season}`;
    if (seasonNames(base, 'final').includes(tag)) return 'Final Season';
    // « Movie 4: You're Next » suffit ; « Z » tout seul ne voudrait rien dire.
    const rest = tag.startsWith(base) ? tag.slice(base.length).replace(/^[:_.\s/-]+/, '') : '';
    const short = rest.length > 6 && !/^(\(|[^_]{1,2}_|super_series|\w+:?$)/.test(rest) ? rest : tag.replace(/_series$/, '');
    return prettyTag(short).replace(/\b(Ova|Tv|Gt|Ona|Ii|Iii)\b/g, word => word.toUpperCase());
}

/** Parties d'un anime : les saisons dans l'ordre, puis le reste du plus au moins de clips. */
function partsOf(root: string, raw: Record<string, RawParts>, anime: Map<string, number>): AnimePart[] {
    const { clips, seasons, with: found } = raw[root]!;
    const base = root.replace(/_series$/, '');
    const inside = (tag: string, count: number, parent: string) => tag !== parent && count >= MIN_PART && count >= anime.get(tag)! * OWN_SHARE && !EXTRAS.test(tag);
    const own = Object.entries(found).filter(([tag, count]) => inside(tag, count, root) && count < clips);
    // Une sous-série (« dragon_ball_super_series ») résume ses propres parties.
    const nested = new Set(own.filter(([tag]) => tag.endsWith('_series')).flatMap(([tag]) => Object.keys(raw[tag]?.with ?? {}).filter(child => child !== root)));
    const parts = own.filter(([tag]) => !nested.has(tag) && tag !== base).map(([tag, count]): AnimePart => [tag, labelOf(tag, base), count]);
    const has = (season: number) => parts.some(([, label]) => label.startsWith(`Season ${season}`));
    const marked = Object.entries(seasons).map(([season, count]) => [Number(season), count] as const).filter(([season, count]) => season > 1 && season <= MAX_SEASON && count >= MIN_PART);
    const main = found[base] ? base : root;
    for (const [season, count] of marked) if (!has(season)) parts.push([`${main} ${seasonTag(season)}`, `Season ${season}`, count]);
    if (marked.length) {
        const first = seasons[1] ?? 0;
        if (!has(1) && first >= MIN_PART) parts.push([`${main} ${seasonTag(1)}`, 'Season 1', first]);
    } else if (found[base] && !has(1)) {
        parts.push([base, has(2) ? 'Season 1' : LABELS[base] ?? prettyTag(base), found[base]]);
    }
    const order = (label: string) => Number(/^Season (\d+)/.exec(label)?.[1] ?? 99);
    parts.sort((a, b) => order(a[1]) - order(b[1]) || Number(b[0] === base) - Number(a[0] === base) || b[2] - a[2]);
    return parts.length > 1 ? parts.slice(0, MAX_PARTS) : [];
}

async function main() {
    const source = await get<{ name: string; count: number }[]>('tag.json?limit=0&order=count&type=3');
    const anime = new Map(source.filter(t => t.count > 0).map(t => [t.name, t.count]));
    const raw = saved ? JSON.parse(fs.readFileSync(saved, 'utf8')) as Record<string, RawParts> : await read(anime);
    const all = Object.keys(raw).sort((a, b) => a.localeCompare(b)).map(root => [root, partsOf(root, raw, anime)] as const).filter(([, parts]) => parts.length > 0);
    if (!saved) fs.writeFileSync(path.join(os.tmpdir(), 'anime-parts-raw.json'), JSON.stringify(raw));
    // Une partie d'un autre anime n'a pas sa propre liste, sauf une sous-série (« dragon_ball_super_series »).
    const inner = new Set(all.flatMap(([, parts]) => parts.map(([query]) => query)).filter(query => !query.endsWith('_series')));
    const families = all.filter(([root]) => !inner.has(root));
    fs.writeFileSync(FILE, `{\n${families.map(([root, parts]) => `${JSON.stringify(root)}:${JSON.stringify(parts)}`).join(',\n')}\n}\n`);
    console.log(`✓ ${families.length} anime with parts`);
}

main().catch(error => { console.error(error); process.exit(1); });
