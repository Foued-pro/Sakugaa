import * as fs from 'fs';

interface SourceTag { name: string; count: number; type: number }

const TAGS = 'public/tags.json';
const ARTISTS = 'public/artists.json';
const ANIME = 'public/anime.json';
const ARTIST_TYPE = 1;
const ANIME_TYPE = 3;

async function main() {
    const res = await fetch('https://www.sakugabooru.com/tag.json?limit=0&order=count');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json() as SourceTag[];
    if (!Array.isArray(data) || data.length === 0) throw new Error('empty response');
    const artists = data.filter(t => t.type === ARTIST_TYPE && t.count > 0 && t.name !== 'artist_unknown');
    // Une étiquette sans clip ne mène à rien : elle n'est pas proposée.
    fs.writeFileSync(TAGS, JSON.stringify(data.filter(t => t.count > 0).map(t => t.name)));
    fs.writeFileSync(ARTISTS, JSON.stringify(artists.map(t => [t.name, t.count])));
    const anime = data.filter(t => t.type === ANIME_TYPE && t.count > 0);
    fs.writeFileSync(ANIME, JSON.stringify(anime.map(t => [t.name, t.count])));
    console.log(`✓ ${data.length} tags, ${artists.length} artists and ${anime.length} anime written`);
}

// Si Sakugabooru est en panne, on garde les listes déjà présentes au lieu de
// faire échouer tout le déploiement.
main().catch((error) => {
    console.warn(`⚠ Tags not refreshed (${error.message}), keeping existing files`);
    if (!fs.existsSync(TAGS) || !fs.existsSync(ARTISTS) || !fs.existsSync(ANIME)) process.exit(1);
});
