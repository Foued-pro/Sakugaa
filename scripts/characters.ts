/**
 * Personnages connus et leur anime : « sasuke » mène à Naruto. Sakugabooru n'étiquette pas
 * les personnages, la liste vient donc de Wikidata (domaine public, CC0), complétée à la main
 * dans data/characters-extra.json pour les anime récents.
 * À lancer à la main de temps en temps : « npx tsx scripts/characters.ts ». Environ 2 minutes.
 */
import * as fs from 'fs';
import { familyOf, type AnimeParts } from '../lib/anime-parts';
import { nameKey } from '../lib/name-key';
import { buildIndex, keyword, SCENE, taken } from '../lib/tag-index';

const read = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8'));
const FILE = 'public/characters.json';
const EXTRA = read('data/characters-extra.json') as Record<string, string[]>;
const LANGUAGES = '"en","mul","ja","zh","zh-hans","zh-cn"';
/** Nombre de Wikipédia qui parlent du personnage : sa célébrité. */
const KNOWN = 3;
/** Un prénom seul demande plus : « Lee » ou « Edward » sont à tout le monde. */
const KNOWN_WORD = 5;
const AHEAD = 1.8;
/** Un anime qui a au moins ce nombre de clips garde les mots de son titre. */
const FAMOUS = 100;
/** Prénoms trop répandus, au Japon et ailleurs, pour désigner quelqu'un. */
const COMMON = new Set(`ai aki akane akari akira alexander alice andrew anna arthur asuna ban charlie chris chun daisuke dan david diana duke emma emi george goh hajime haruka haruna
    hikaru hilda hiroshi ichiro itsuki james jean jessie joe john jun kaito kaori kaoru karen kari kazuma ken kenji kira koichi kojima kyoko lee lena leon louise makoto marie mark
    maya megumi michael mimi misa miyuki mutsumi nana naoto natsuki natsumi nina nodoka ran ray rena rey roy ryo ryu ryuji sai sam sato satoshi saya sayo sei seiya serena sho shin
    shinji shiro shun simon sonoko subaru suzuki takagi takeshi takumi taro tom tony ukyo umi yamada yamamoto yoshida yui yuki yuri yusuke`.split(/\s+/));
/** Prénoms et surnoms qui sont aussi des mots anglais courants. */
const PLAIN = new Set(`and android astro baby bat billy brando brief cat chip chrome cold cologne cooler cosmo cream crimson crocodile darkness deer evans face fox foxy golden
    gray hades happy hedgehog higashi invader iron jupiter kane king luke lady llargo maria mario mars melody mercury mine monkey near nemo neptune nook optimus pan pegasus
    phoenix prime rabbit robot satan saturn serpent shampoo sideshow smoker son sunshine tien triton uranus venus von walker wheeler winner
    action archer armor aura beam beast big black blade blaze blue bomb brook cell cloud dante dark dawn day death diamond doctor dragon dream drew
    envy falcon female fire firefly general gold great greed happy ice index iris jack jade joker judge kid killer king knight launch leaf light lightning
    little long machine man mask master matt may metal miss mist moon mouse nurse paul perfect pilot power prince princess professor psycho queen rage
    ranger red rider ring robin rock roll rose ruby saint sailor scar scarlet shadow ship silver smoke sphinx stain star stark storm tea the tiger time
    toy trail unit violet water white wild wing wolf woman world wrath young`.split(/\s+/));

const plain = (word: string) => PLAIN.has(word) || SCENE.has(word);

async function ask(query: string): Promise<string[][]> {
    for (let attempt = 1; ; attempt++) {
        const res = await fetch('https://query.wikidata.org/sparql', {
            method: 'POST',
            headers: { Accept: 'text/tab-separated-values', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'anime-name-index/1.0' },
            body: new URLSearchParams({ query }),
        });
        if (res.ok) return (await res.text()).trim().split('\n').slice(1).map(line => line.split('\t'));
        if (attempt === 4) throw new Error(`Wikidata: HTTP ${res.status}`);
        await new Promise(resolve => setTimeout(resolve, 10_000));
    }
}

const id = (cell: string) => /Q\d+/.exec(cell)![0];

/** Noms de chaque fiche ; avec « aliases », ses autres noms aussi. */
async function namesOf(items: string[], aliases: boolean): Promise<Map<string, Map<string, string[]>>> {
    const names = new Map<string, Map<string, string[]>>();
    for (let i = 0; i < items.length; i += 400) {
        const values = items.slice(i, i + 400).map(item => `wd:${item}`).join(' ');
        const label = aliases ? '{ ?i rdfs:label ?x } UNION { ?i skos:altLabel ?x }' : '?i rdfs:label ?x .';
        for (const [item, cell] of await ask(`SELECT ?i ?x WHERE { VALUES ?i { ${values} } ${label} FILTER(LANG(?x) IN (${LANGUAGES})) }`)) {
            const match = /^"(.*)"@([\w-]+)\s*$/.exec(cell!);
            if (!match) continue;
            const langs = names.get(id(item!)) ?? new Map<string, string[]>();
            names.set(id(item!), langs.set(match[2]!, [...(langs.get(match[2]!) ?? []), match[1]!.replace(/\\"/g, '"')]));
        }
    }
    return names;
}

async function main() {
    const parts = read('public/anime-parts.json') as AnimeParts;
    const index = buildIndex({ ...read('public/search-index.json'), names: read('public/anime-names.json'), parts });
    const rootOf = (tag: string) => familyOf(parts, tag)?.root ?? tag;

    const people = new Map<string, { fame: number; works: Set<string> }>();
    for (const [person, work, fame] of await ask(`SELECT ?c ?w ?n WHERE { ?c wdt:P1441 ?w ; wikibase:sitelinks ?n . FILTER(?n >= ${KNOWN})
        { ?w wdt:P4086 [] } UNION { ?w wdt:P4087 [] } UNION { ?w wdt:P179|wdt:P8345 [] }
        { ?c wdt:P4085 [] } UNION { ?c wdt:P31/wdt:P279* wd:Q80447738 } }`)) {
        const known = people.get(id(person!)) ?? { fame: Number(/\d+/.exec(fame!)![0]), works: new Set() };
        people.set(id(person!), known);
        known.works.add(id(work!));
    }
    const titles = await namesOf([...new Set([...people.values()].flatMap(({ works }) => [...works]))], true);
    const labels = await namesOf([...people.keys()], false);

    /** Pour chaque nom, la célébrité de ceux qui le portent dans chaque anime. */
    const claims = new Map<string, Map<string, { fame: number; text: string }>>();
    const claim = (text: string, tag: string, fame: number) => {
        const key = nameKey(text);
        if (key.length < 2 || index.byKey.has(key)) return;
        const byTag = claims.get(key) ?? new Map<string, { fame: number; text: string }>();
        claims.set(key, byTag);
        if ((byTag.get(tag)?.fame ?? 0) < fame) byTag.set(tag, { fame, text });
    };
    for (const [person, { fame, works }] of people) {
        const votes = new Map<string, number>();
        for (const work of works) {
            const tags = new Set([...(titles.get(work)?.values() ?? [])].flat().map(title => index.byKey.get(nameKey(title))).filter(entry => entry?.[1] === 's').map(entry => rootOf(entry![0])));
            for (const tag of tags) votes.set(tag, (votes.get(tag) ?? 0) + 1);
        }
        const clips = (tag: string) => index.byName.get(tag)?.[2] ?? 0;
        const tag = [...votes].sort((a, b) => b[1] - a[1] || clips(b[0]) - clips(a[0]))[0]?.[0];
        const langs = labels.get(person);
        if (!tag || !langs) continue;
        const name = (langs.get('en') ?? langs.get('mul'))?.[0]?.replace(/\s*\(.*?\)|"/g, '');
        const words = name ? nameKey(name).split(' ') : [];
        if (name && (words.length > 1 || (!plain(words[0]!) && words[0]!.length > 2))) claim(name, tag, fame);
        if (words.length === 2) claim(`${words[1]} ${words[0]}`, tag, fame);
        for (const lang of ['ja', 'zh', 'zh-hans', 'zh-cn']) for (const text of langs.get(lang) ?? []) if (!/[a-z]/i.test(text)) claim(text.replace(/\s*\(.*?\)/g, ''), tag, fame);
        if (fame >= KNOWN_WORD && words.length > 1) for (const word of words) if (word.length > 2 && !plain(word) && !COMMON.has(word)) claim(word, tag, fame);
    }

    const result: Record<string, string[]> = {};
    const byHand = new Set(Object.values(EXTRA).flat().map(nameKey));
    for (const [tag, names] of Object.entries(EXTRA)) {
        const root = index.byKey.get(nameKey(tag)) && rootOf(index.byKey.get(nameKey(tag))![0]);
        if (!root) { console.warn(`⚠ ${tag}: unknown tag in characters-extra.json`); continue; }
        (result[root] ??= []).push(...names.filter(name => !taken(index.byKey, nameKey(name))));
    }
    for (const [key, byTag] of claims) {
        if (byHand.has(key)) continue;
        const [first, second] = [...byTag].sort((a, b) => b[1].fame - a[1].fame);
        if (second && first![1].fame < second[1].fame * AHEAD) continue;
        // « titan » reste Attack on Titan, « yamada » reste un animateur.
        const title = key.includes(' ') ? undefined : keyword(index, [key]);
        if (title && (title[2] >= FAMOUS || (title[1] === 'a' && first![1].fame < 10)) && rootOf(title[0]) !== first![0]) continue;
        (result[first![0]] ??= []).push(first![1].text);
    }
    const lines = Object.entries(result).sort(([a], [b]) => a.localeCompare(b)).map(([tag, names]) => `${JSON.stringify(tag)}:${JSON.stringify([...new Set(names)])}`);
    fs.writeFileSync(FILE, `{\n${lines.join(',\n')}\n}\n`);
    console.log(`✓ ${Object.values(result).flat().length} character names for ${lines.length} anime`);
}

main().catch(error => { console.error(error); process.exit(1); });
