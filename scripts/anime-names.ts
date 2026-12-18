/**
 * Autres noms des anime (« Attack on Titan », « AoT », « 進撃の巨人 » pour shingeki_no_kyojin),
 * pris sur Wikidata (domaine public, CC0), et anime dont Sakugabooru cache tous les clips.
 * À lancer à la main de temps en temps : « npx tsx scripts/anime-names.ts ». Environ 20 minutes.
 * Le résultat est dans data/, relu par scripts/fetch-tags.ts à chaque mise en ligne.
 */
import * as fs from 'fs';
import { nameKey } from '../lib/name-key';

type Label = [item: string, lang: string, text: string];
type Counts = Record<string, [announced: number, visible: number]>;

/** Identifiants MyAnimeList : anime, puis manga (leurs fiches ont souvent plus d'abréviations). */
const PROPERTIES = ['P4086', 'P4087'];
const LANGUAGES = [['en', 'mul'], ['ja', 'ja-latn'], ['zh', 'zh-hans', 'zh-cn'], ['zh-hant', 'zh-tw', 'zh-hk', 'ko'], ['fr', 'de'], ['es', 'it'], ['pt', 'pt-br', 'id', 'vi'], ['ru', 'ar']];
/** En dessous, vérifier chaque anime prendrait trop de temps pour rien. */
const MIN_CLIPS = 10;
const MAX_LENGTH = 60;
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Abréviations de fans absentes de Wikidata. */
const EXTRA: Record<string, string[]> = JSON.parse(fs.readFileSync('data/anime-names-extra.json', 'utf8'));

async function fetchLabels(): Promise<Label[]> {
    const labels: Label[] = [];
    for (const property of PROPERTIES) {
        for (const langs of LANGUAGES) {
            const query = `SELECT ?i ?x WHERE { ?i wdt:${property} ?id . { ?i rdfs:label ?x } UNION { ?i skos:altLabel ?x } FILTER(LANG(?x) IN (${langs.map(l => `"${l}"`).join(',')})) }`;
            for (let attempt = 1; ; attempt++) {
                const res = await fetch('https://query.wikidata.org/sparql', {
                    method: 'POST',
                    headers: { Accept: 'text/tab-separated-values', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'anime-name-index/1.0' },
                    body: new URLSearchParams({ query }),
                });
                if (res.ok) {
                    for (const line of (await res.text()).trim().split('\n').slice(1)) {
                        const [item, text] = line.split('\t');
                        const match = text?.match(/^"(.*)"@([\w-]+)\s*$/);
                        if (item && match) labels.push([item.match(/Q\d+/)![0], match[2]!, match[1]!.replace(/\\"/g, '"')]);
                    }
                    break;
                }
                if (attempt === 4) throw new Error(`Wikidata: HTTP ${res.status}`);
                await wait(15_000);
            }
            console.log(`✓ Wikidata ${property} ${langs.join(' ')}`);
            await wait(1_500);
        }
    }
    return labels;
}

async function fetchCounts(anime: [string, number][]): Promise<Counts> {
    const list = anime.filter(([, count]) => count >= MIN_CLIPS);
    const counts: Counts = {};
    let next = 0;
    await Promise.all(Array.from({ length: 4 }, async () => {
        while (next < list.length) {
            const [tag, announced] = list[next++]!;
            const res = await fetch(`https://www.sakugabooru.com/post.xml?limit=1&tags=${encodeURIComponent(tag)}`).catch(() => null);
            const visible = res?.ok ? /count="(\d+)"/.exec(await res.text())?.[1] : undefined;
            if (visible !== undefined) counts[tag] = [announced, Number(visible)];
            else await wait(3_000);
        }
    }));
    return counts;
}

/** Le même titre japonais s'écrit de plusieurs façons : « yarou », « yarō » ou « yaro », « wo » ou « o ». */
const looseKey = (text: string) => nameKey(text.replace(/\([^)]*\)/g, ' '))
    .replace(/ou|oo/g, 'o').replace(/uu/g, 'u').replace(/\bwo\b/g, 'o').replace(/\bha\b/g, 'wa').replace(/\bhe\b/g, 'e').replace(/ /g, '');

/** Rattache chaque fiche à l'étiquette qui porte l'un de ses noms, puis lui donne tous les autres. */
function attach(labels: Label[], anime: [string, number][], before: Record<string, string[]>): Record<string, string[]> {
    const own = new Map<string, string>();
    // Du plus au moins de clips : « jujutsu_kaisen_series » (tout) passe avant « jujutsu_kaisen » (une saison).
    for (const [tag] of anime) {
        for (const key of [nameKey(tag), nameKey(tag.replace(/_series$/, ''))]) if (!own.has(key)) own.set(key, tag);
    }
    const loose = new Map<string, string>();
    for (const [tag] of anime) {
        for (const name of [tag, tag.replace(/_series$/, '')]) {
            const key = looseKey(name);
            if (key.length >= 6 && !loose.has(key)) loose.set(key, tag);
        }
    }
    const exact = new Set(anime.map(([tag]) => nameKey(tag)));
    const clips = new Map(anime);

    const items = new Map<string, string[]>();
    for (const [item, , text] of labels) {
        if (!items.has(item)) items.set(item, []);
        items.get(item)!.push(text);
    }
    const best = new Map<string, { tag: string; text: string }>();
    const offer = (text: string, tag: string, force = false) => {
        const key = nameKey(text);
        if (key.length < 2 || text.length > MAX_LENGTH || /^\d+$/.test(key) || /^(anexo|list[ae]?|episodi|cycle)\b/.test(key) || text.includes('(') || exact.has(key)) return;
        const known = best.get(key);
        if (force || !known || clips.get(tag)! > clips.get(known.tag)!) best.set(key, { tag, text });
    };
    for (const texts of items.values()) {
        const found = (tagOf: (text: string) => string | undefined) => [...new Set(texts.map(tagOf).filter((tag): tag is string => Boolean(tag)))];
        const same = found(text => own.get(nameKey(text)));
        const tags = same.length ? same : found(text => loose.get(looseKey(text)));
        const tag = tags.sort((a, b) => clips.get(b)! - clips.get(a)!)[0];
        if (tag) for (const text of texts) offer(text, tag);
    }
    for (const [tag, texts] of Object.entries(EXTRA)) {
        if (!clips.has(tag)) console.warn(`⚠ ${tag}: unknown tag in anime-names-extra.json`);
        else for (const text of texts) offer(text, tag, true);
    }
    // Wikidata oublie parfois des réponses : un nom déjà connu reste, sauf s'il a changé d'anime.
    for (const [tag, texts] of Object.entries(before)) {
        if (clips.has(tag)) for (const text of texts) if (!best.has(nameKey(text))) offer(text, tag);
    }
    const names: Record<string, string[]> = {};
    for (const [, { tag, text }] of best) (names[tag] ??= []).push(text);
    return Object.fromEntries(Object.entries(names).sort(([a], [b]) => a.localeCompare(b)).map(([tag, list]) => [tag, list.sort()]));
}

/** Fichiers déjà téléchargés, pour refaire seulement le rattachement. */
const [labelsFile, countsFile] = process.argv.slice(2);
const read = <T>(file: string) => JSON.parse(fs.readFileSync(file, 'utf8')) as T;

async function main() {
    const source = await (await fetch('https://www.sakugabooru.com/tag.json?limit=0&order=count&type=3')).json() as { name: string; count: number }[];
    const all = source.filter(t => t.count > 0).map(t => [t.name, t.count] as [string, number]);
    const counts = countsFile ? read<Counts>(countsFile) : await fetchCounts(all);
    const hidden = all.map(([tag]) => tag).filter(tag => counts[tag]?.[1] === 0).sort();
    const anime = all.filter(([tag]) => !hidden.includes(tag));
    const labels = labelsFile ? read<Label[]>(labelsFile) : await fetchLabels();
    if (process.env.SAVE_LABELS) fs.writeFileSync(process.env.SAVE_LABELS, JSON.stringify(labels));
    const names = attach(labels, anime, read('data/anime-names.json'));
    fs.writeFileSync('data/hidden-anime.json', `${JSON.stringify(hidden, null, 1)}\n`);
    fs.writeFileSync('data/anime-names.json', `{\n${Object.entries(names).map(([tag, list]) => `${JSON.stringify(tag)}:${JSON.stringify(list)}`).join(',\n')}\n}\n`);
    console.log(`✓ ${Object.values(names).flat().length} names for ${Object.keys(names).length} anime, ${hidden.length} hidden`);
}

main().catch(error => { console.error(error); process.exit(1); });
