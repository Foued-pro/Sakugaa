import * as fs from 'fs';

const FILE = 'public/tags.json';

async function main() {
    const res = await fetch('https://www.sakugabooru.com/tag.json?limit=0&order=count');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json() as { name: string }[];
    if (!Array.isArray(data) || data.length === 0) throw new Error('empty response');
    fs.writeFileSync(FILE, JSON.stringify(data.map(t => t.name)));
    console.log(`✓ ${data.length} tags written to ${FILE}`);
}

// Si Sakugabooru est en panne, on garde la liste déjà présente au lieu de
// faire échouer tout le déploiement.
main().catch((error) => {
    console.warn(`⚠ Tags not refreshed (${error.message}), keeping existing ${FILE}`);
    if (!fs.existsSync(FILE)) process.exit(1);
});
