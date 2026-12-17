/**
 * Meilleur clip des animateurs les plus présents, pour les vignettes de /artists.
 * À relancer de temps en temps (npm run artists), puis à commiter : le faire à
 * chaque déploiement enverrait des centaines de requêtes à Sakugabooru.
 */
import * as fs from 'fs';

const FILE = 'data/artist-clips.json';
const ARTISTS = 240;
const PAUSE_MS = 250;
const MAX_BYTES = 60_000_000;
const HEADERS = { 'User-Agent': 'Sakugaa/1.0 (https://sakugaa.com)' };

interface Post { md5: string; file_ext: string; file_size: number; preview_url: string }

async function api<T>(path: string): Promise<T> {
    const res = await fetch(`https://www.sakugabooru.com/${path}`, { headers: HEADERS });
    if (!res.ok) throw new Error(`HTTP ${res.status} : ${path}`);
    return res.json() as Promise<T>;
}

async function main() {
    const artists = await api<{ name: string }[]>(`tag.json?type=1&order=count&limit=${ARTISTS}`);
    const clips: Record<string, string> = {};
    const used = new Set<string>();
    for (const { name } of artists) {
        if (name === 'artist_unknown') continue;
        const tags = encodeURIComponent(`${name} order:score rating:s -production_materials`);
        const posts = await api<Post[]>(`post.json?limit=10&tags=${tags}`);
        const videos = posts.filter(p => p.file_ext === 'mp4' && p.file_size <= MAX_BYTES);
        // Un même clip a souvent plusieurs animateurs : on évite les doublons.
        const best = videos.find(p => !used.has(p.md5)) ?? videos[0];
        if (best) {
            used.add(best.md5);
            clips[name] = best.md5;
        }
        await new Promise(resolve => setTimeout(resolve, PAUSE_MS));
    }
    fs.writeFileSync(FILE, JSON.stringify(clips, null, 1) + '\n');
    console.log(`✓ ${Object.keys(clips).length} animateurs écrits dans ${FILE}`);
}

main().catch(error => { console.error(error); process.exit(1); });
