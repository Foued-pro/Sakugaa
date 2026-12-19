/**
 * Suggestions des barres de recherche, côté navigateur. L'index (public/search-index.json,
 * écrit par scripts/fetch-tags.ts) donne pour chaque étiquette son genre et son nombre de
 * clips, triées du plus au moins de clips, plus les synonymes de Sakugabooru et les autres
 * noms des anime (« Attack on Titan », « AoT » pour shingeki_no_kyojin).
 */
import { familyOf, seasonNumber, type AnimeParts } from '@/lib/anime-parts';
import SHORT from '@/data/short-titles.json';
import { nameKey } from '@/lib/name-key';
import { shortTitle } from '@/lib/pretty-tag';
import { askedSeason, isSeasonTag, seasonNames, seasonTag, type Season } from '@/lib/season';
import { buildTypoIndex, closest, type TypoIndex } from '@/lib/typos';

export type TagKind = 'a' | 's' | 't';

export const KIND_LABEL: Record<TagKind, string> = { a: 'Animator', s: 'Anime', t: 'Tag' };

export interface Suggestion {
    name: string;
    kind: TagKind;
    count: number;
    /** Synonyme tapé, quand la suggestion vient de lui (« car » pour « vehicle »). */
    via?: string;
    /** Nom affiché, pour une saison ou un film. */
    title?: string;
}

type Entry = [name: string, kind: TagKind, count: number];

interface IndexFile {
    tags: Entry[];
    aliases: Record<string, string>;
    names: Record<string, string[]>;
    parts?: AnimeParts;
    characters?: Record<string, string[]>;
}

interface Character { text: string; entry: Entry }

export interface TagIndex {
    tags: { entry: Entry; key: string }[];
    byName: Map<string, Entry>;
    /** Étiquette de chaque nom écrit sous sa forme de comparaison (voir nameKey). */
    byKey: Map<string, Entry>;
    /** Synonymes et autres noms, tels qu'affichés. */
    others: { key: string; text: string; entry: Entry }[];
    /** Personnages connus (« sasuke ») et leur anime. */
    characters: Map<string, Character>;
    /** Saisons et films de chaque anime. */
    parts: AnimeParts;
    /** Pour retrouver un nom mal écrit ; préparé à la première faute. */
    typos?: TypoIndex<Entry>;
    characterTypos?: TypoIndex<Character>;
}

const typosOf = (index: TagIndex) => index.typos ??= buildTypoIndex([...index.byKey].map(([key, entry]) => ({ key, count: entry[2], value: entry })));

/** Personnage au nom mal écrit : « megumi rushiguro ». Aucun si deux anime différents conviennent autant. */
function closestCharacter(index: TagIndex, key: string): Character | undefined {
    if (SCENE.has(key)) return undefined;
    index.characterTypos ??= buildTypoIndex([...index.characters].map(([name, person]) => ({ key: name, count: person.entry[2], value: person })));
    for (const most of [1, 2]) {
        const [first, ...others] = closest(index.characterTypos, key, 5, undefined, most);
        if (first) return others.every(({ entry }) => entry === first.entry) ? first : undefined;
    }
    return undefined;
}

/** « dragon_ball » n'est que le premier anime : on mène à « dragon_ball_series », sauf si elle est moins complète. */
function wholeSeries(byName: Map<string, Entry>, entry: Entry): Entry {
    const series = entry[1] === 's' ? byName.get(`${entry[0]}_series`) : undefined;
    return series && series[1] === 's' && series[2] >= entry[2] ? series : entry;
}

/** Mots courants que Sakugabooru nomme autrement. */
const WORDS: Record<string, string> = {
    run: 'running', runs: 'running', sprint: 'running', walk: 'walk_cycle',
    sad: 'crying', sadness: 'crying', cry: 'crying', tears: 'crying',
    fight: 'fighting', fights: 'fighting', battle: 'fighting', dance: 'dancing', fly: 'flying', fall: 'falling',
    robot: 'mecha', robots: 'mecha', transformation: 'henshin', smear: 'smears', 'impact frame': 'impact_frames',
    'key animation': 'genga', storyboards: 'storyboard', layouts: 'layout', thunder: 'lightning', electricity: 'lightning',
};

/** Un nom déjà pris par une vraie étiquette, sauf si elle est presque vide : l'animateur « saitama » n'a que 2 clips. */
export const taken = (byKey: TagIndex['byKey'], key: string) => {
    const entry = byKey.get(key);
    return !!entry && entry[2] >= (entry[1] === 't' ? 20 : 5);
};

export function buildIndex({ tags, aliases, names, parts = {}, characters = {} }: IndexFile): TagIndex {
    const byName = new Map(tags.map(entry => [entry[0], entry]));
    const keyed = tags.map(entry => ({ entry, key: nameKey(entry[0]) }));
    const byKey = new Map<string, Entry>();
    for (const { entry, key } of keyed) if (!byKey.has(key)) byKey.set(key, wholeSeries(byName, entry));
    const others: TagIndex['others'] = [];
    const addOther = (text: string, entry: Entry | undefined) => {
        const key = nameKey(text);
        if (!entry || !key) return;
        others.push({ key, text, entry });
        if (!byKey.has(key)) byKey.set(key, wholeSeries(byName, entry));
    };
    // Les noms d'abord : « demon slayer » mène à toute la série, pas à une seule saison.
    for (const [tag, list] of Object.entries(names)) for (const text of list) addOther(text, byName.get(tag));
    // Les noms courts affichés se cherchent aussi, s'ils ne désignent pas déjà autre chose.
    for (const [tag, text] of Object.entries(SHORT)) if (!byKey.has(nameKey(text))) addOther(text, byName.get(`${tag}_series`) ?? byName.get(tag));
    for (const [alias, target] of Object.entries(aliases)) addOther(alias, byName.get(target));
    for (const [word, target] of Object.entries(WORDS)) addOther(word, byName.get(target));
    // « fate_series » répond aussi à « fate », « nakamura yutaka » à « yutaka nakamura ».
    for (const { entry, key } of keyed) {
        const words = key.split(' ');
        const variant = entry[1] === 's' && key.endsWith(' series') ? key.slice(0, -7)
            : entry[1] === 'a' && words.length === 2 ? `${words[1]} ${words[0]}` : '';
        if (variant && !byKey.has(variant)) byKey.set(variant, entry);
    }
    const people: TagIndex['characters'] = new Map();
    for (const [tag, list] of Object.entries(characters)) {
        const entry = byName.get(tag);
        if (entry) for (const text of list) if (!taken(byKey, nameKey(text))) people.set(nameKey(text), { text, entry: wholeSeries(byName, entry) });
    }
    return { tags: keyed, byName, byKey, others, characters: people, parts };
}

let namesPromise: Promise<Record<string, string[]>> | null = null;
/** Autres noms des anime. Sans eux, la recherche marche quand même avec les étiquettes. */
export function loadAnimeNames(): Promise<Record<string, string[]>> {
    namesPromise ??= fetch('/anime-names.json')
        .then(res => res.ok ? res.json() as Promise<Record<string, string[]>> : Promise.reject(new Error(String(res.status))))
        .catch(() => { namesPromise = null; return {}; });
    return namesPromise;
}

let partsPromise: Promise<AnimeParts> | null = null;
export function loadAnimeParts(): Promise<AnimeParts> {
    partsPromise ??= fetch('/anime-parts.json')
        .then(res => res.ok ? res.json() as Promise<AnimeParts> : Promise.reject(new Error(String(res.status))))
        .catch(() => { partsPromise = null; return {}; });
    return partsPromise;
}

const loadCharacters = (): Promise<Record<string, string[]>> => fetch('/characters.json')
    .then(res => res.ok ? res.json() as Promise<Record<string, string[]>> : {})
    .catch(() => ({}));

// L'index et les noms (400 Ko compressés) ne sont téléchargés que si le visiteur utilise une recherche.
let indexPromise: Promise<TagIndex> | null = null;
export function loadTagIndex(): Promise<TagIndex> {
    indexPromise ??= Promise.all([
        fetch('/search-index.json').then(res => res.ok ? res.json() as Promise<Omit<IndexFile, 'names'>> : Promise.reject(new Error(String(res.status)))),
        loadAnimeNames(),
        loadAnimeParts(),
        loadCharacters(),
    ])
        .then(([index, names, parts, characters]) => buildIndex({ ...index, names, parts, characters }))
        .catch(() => { indexPromise = null; return buildIndex({ tags: [], aliases: {}, names: {} }); });
    return indexPromise;
}

/** « Chainsaw Man » → « chainsaw_man », la forme des étiquettes. */
export function toTag(text: string): string {
    return text.trim().toLowerCase().replace(/\s+/g, '_');
}

/** Étiquettes qui commencent par la saisie, puis synonymes et autres noms, puis celles qui la contiennent. */
export function suggest(index: TagIndex, text: string, allowed: (name: string, kind: TagKind) => boolean, limit = 8): Suggestion[] {
    const query = nameKey(text);
    if (query.length < 2) return [];
    const ok = ([name, kind]: Entry) => allowed(name, kind);

    const via = new Map<Entry, string>();
    for (const { key, text: other, entry } of index.others) {
        if ((key.startsWith(query) || (query.length > 2 && key.includes(` ${query}`))) && ok(entry) && (key === query || other.length < (via.get(entry)?.length ?? Infinity))) via.set(entry, other);
    }
    // Un personnage propose son anime : « sasu » → Naruto (Sasuke).
    const people = new Map<Entry, string>();
    if (query.length > 2) for (const [key, { text: name, entry }] of index.characters) {
        if (ok(entry) && !via.has(entry) && key.startsWith(query) && (key === query || name.length < (people.get(entry)?.length ?? Infinity))) people.set(entry, name);
    }
    // L'index est trié par nombre de clips : on peut s'arrêter aux premiers résultats.
    const starts: Entry[] = [];
    const contains: Entry[] = [];
    for (const { entry, key } of index.tags) {
        if (!ok(entry)) continue;
        if (key.startsWith(query)) starts.push(entry);
        else if (contains.length < limit && key.includes(query)) contains.push(entry);
        if (starts.length === limit) break;
    }
    const exact = index.characters.get(query)?.entry ?? index.byKey.get(query) ?? keyword(index, query.split(' '));
    // Rien ne correspond : une saison (« jjk season 2 »), ou une faute de frappe.
    if (!starts.length && !contains.length && !via.size && !people.size) {
        const [only, ...others] = askedSeason(query) ? understand(index, text).tags : [];
        const season = only && !others.length ? index.byName.get(only) : undefined;
        if (season && ok(season)) return [{ name: season[0], kind: season[1], count: season[2] }];
        const close = closest(typosOf(index), query, limit, ok);
        const person = close.length ? undefined : closestCharacter(index, query);
        if (person && ok(person.entry)) return [{ name: person.entry[0], kind: person.entry[1], count: person.entry[2], via: person.text }];
        return close.map(([name, kind, count]) => ({ name, kind, count }));
    }
    const byCount = [...via.keys(), ...people.keys()].sort((a, b) => b[2] - a[2]);
    return [...new Set([...(exact && ok(exact) ? [exact] : []), ...starts, ...byCount, ...contains])].slice(0, limit).map(entry => {
        const other = via.get(entry) ?? people.get(entry);
        return { name: entry[0], kind: entry[1], count: entry[2], ...(other && !nameKey(entry[0]).startsWith(query) ? { via: other } : {}) };
    });
}

/** Saisons proposées sous un anime dont le nom vient d'être tapé. */
const SHOWN_PARTS = 4;

/**
 * Saisons et films à proposer : « snk » propose ses premières saisons, « snk s2 » la saison 2,
 * « chainsaw man movie » le film. « s2 » tout court parle de l'anime déjà affiché (« shown »).
 */
export function suggestParts(index: TagIndex, text: string, shown?: string): { parts: Suggestion[]; asked: boolean } {
    const words = nameKey(text).replace(/\b(?:season|saison|s) ?(\d{1,2})\b/g, 'season $1').replace(/\bsaison\b/g, 'season').split(' ').filter(Boolean);
    for (let size = words.length; size >= 0; size--) {
        // « mushoku tensei season 2 » est aussi un nom connu : la saison reste à part.
        if (words[size - 2] === 'season' && /^\d+$/.test(words[size - 1]!)) continue;
        const wanted = words.slice(size);
        const anime = size ? index.byKey.get(words.slice(0, size).join(' ')) : undefined;
        const tag = anime?.[1] === 's' ? anime[0] : size ? undefined : shown;
        const family = tag && familyOf(index.parts, tag);
        if (!family) continue;
        const base = label(family.root.replace(/_series$/, ''));
        const parts = family.parts
            .filter(([, name]) => {
                const key = nameKey(name).split(' ');
                return wanted.every(word => key.some(other => /^\d+$/.test(word) ? other === word : other.startsWith(word)));
            })
            .map(([query, name, count]): Suggestion => ({ name: query, kind: 's', count, title: name.toLowerCase().includes(base) || name.toLowerCase().startsWith(base.slice(0, 4)) ? name.toLowerCase() : `${base} · ${name.toLowerCase()}` }));
        if (parts.length) return { parts: wanted.length ? parts : parts.slice(0, SHOWN_PARTS), asked: wanted.length > 0 };
    }
    return { parts: [], asked: false };
}

/** Suggestions, avec les saisons : en tête quand elles sont demandées, sinon juste après l'anime. */
export function suggestAll(index: TagIndex, text: string, allowed: (name: string, kind: TagKind) => boolean, limit = 8, shown?: string): Suggestion[] {
    const others = suggest(index, text, allowed, limit);
    const { parts, asked } = suggestParts(index, text, shown);
    const names = new Set(parts.map(part => part.name));
    const rest = others.filter(({ name }) => !names.has(name));
    const list = asked || !rest.length ? [...parts, ...(asked && parts.length ? [] : rest)] : [rest[0]!, ...parts, ...rest.slice(1)];
    return list.slice(0, limit);
}

/** « -my_hero_academia » → « my hero academia » */
export const label = (tag: string) => shortTitle(tag.replace(/^-/, ''))?.toLowerCase() ?? tag.replace(/^-/, '').replace(/^season:/, 'season ').replace(/_/g, ' ');

export interface Understood {
    /** Étiquettes reconnues, un seul anime au plus. */
    tags: string[];
    /** Mots qui ne correspondent à rien. */
    missed: string;
    /** Anime laissés de côté : un clip n'appartient qu'à un seul. */
    otherAnime: string[];
    /** Ce qui a été tapé, quand une faute a été corrigée. */
    typed?: string;
}

/** Paramètres de l'adresse des résultats. « missed » et « other » expliquent au visiteur ce qui a été laissé de côté. */
export function searchQuery(param: string, { tags, missed, otherAnime, typed }: Understood, keep: Record<string, string> = {}): string {
    const params = new URLSearchParams(keep);
    if (tags.length) params.set(param, tags.join(' '));
    if (missed) params.set('missed', missed.slice(0, 80));
    if (otherAnime.length) params.set('other', otherAnime.slice(0, 3).join(' '));
    if (typed) params.set('typed', typed.slice(0, 80));
    return params.toString();
}

/** Plus long nom d'étiquette, en mots : au-delà, inutile de chercher. */
const MAX_WORDS = 12;
/** Au milieu d'une phrase, un mot seul doit désigner une étiquette courante : « time » n'est pas un animateur. */
const COMMON = 20;

const usable = (entry: Entry, word: string, size: number) => size > 1 || entry[1] === 't' || (entry[2] >= COMMON && word.length > 2);

/** Lit les mots de gauche à droite, le plus long nom d'abord. Avec « typos », un nom mal écrit compte aussi. */
function split(index: TagIndex, words: string[], typos: boolean) {
    const found: Entry[] = [];
    const missed: string[] = [];
    const people: { entry: Entry; text: string }[] = [];
    for (let i = 0; i < words.length;) {
        let size = Math.min(MAX_WORDS, words.length - i);
        let match: Entry | undefined;
        // « dragon ball saiyan » : le début est déjà un nom, la suite n'en est pas une faute (sauf une lettre, « dragon ball supr »).
        const named = typos && words.slice(i).some((_, n) => n > 0 && n < size - 1 && index.byKey.has(words.slice(i, i + n + 1).join(' ')));
        for (; size > 0 && !match; size--) {
            const part = words.slice(i, i + size).join(' ');
            const entry = index.characters.get(part)?.entry ?? index.byKey.get(part) ?? (typos ? closest(typosOf(index), part, 1, undefined, named ? 1 : 2)[0] : undefined);
            if (entry && usable(entry, words[i]!, size)) { match = entry; break; }
        }
        const name = words.slice(i, i + size).join(' ');
        if (match && index.characters.get(name)?.entry === match) people.push({ entry: match, text: name });
        else if (match) found.push(match);
        else missed.push(words[i]!);
        i += match ? size : 1;
    }
    // Un personnage ne compte que si aucun autre anime n'est nommé : « fairy tail lucy » reste Fairy Tail.
    const named = found.find(entry => entry[1] === 's');
    for (const { entry, text } of people) {
        if (!named || named === entry) found.push(entry);
        else if (!named[0].startsWith(entry[0].replace(/_series$/, '')) && !entry[0].startsWith(named[0].replace(/_series$/, ''))) missed.push(text);
    }
    return { found, missed };
}

/** Sans espaces entre les mots : « 進撃 » se cherche n'importe où dans « 進撃の巨人 ». */
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;
/** Le nom le plus connu doit avoir au moins autant de clips (moins s'il est seul), et autant de fois plus que le suivant. */
const KNOWN = 20;
const KNOWN_ALONE = 10;
const FAMOUS = 100;
/** Au-delà, un mot du titre n'en est plus l'essentiel : « The Woman Called Fujiko Mine » n'est pas « woman ». */
const TITLE_WORDS = 4;
const SMALL = new Set('a an and at de for from in la le no of on san the to wa with wo x'.split(' '));
/** Mots qui décrivent une scène : qui tape « bird » ou « smile » ne cherche pas un titre. */
export const SCENE = new Set(`angry anime animation aura back best bike bird birds blood boat body boxing boy boys camera car cat cats city clip clips
    cloud clouds combat cute dark death dog dogs door drawing dress drinking eating effect ending energy epic eye eyes face faces fast feet finger fish
    flower flowers forest game ghost girl girls good gun guns hand hands happy head heart horse house hug hugging jumping kick kicks kiss kissing laugh
    laughing leaf leaves legs light looking love magic man martial men monkey moon morning mouth movement movie music new night ocean old opening piano
    plane power punches rain red river rock scene school sea shadow ship shot sitting sky sleep sleeping slow smile smiling snow space standing star stars
    street sun sunset super sword swords talking time train transform tree trees turning walk war water wave waves white wings woman women world writing`.split(/\s+/));
const AHEAD = 2.5;

/**
 * Anime ou animateur désigné par un mot de son nom : « titan » → Attack on Titan, « matsumoto » → Norio Matsumoto.
 * Seulement s'il domine nettement : « sword » ou « love » sont dans trop de titres pour en choisir un.
 */
export function keyword(index: TagIndex, words: string[], ok: (kind: TagKind) => boolean = () => true): Entry | undefined {
    if (!words.every(word => word.length >= (NO_SPACES.test(word) ? 2 : 3)) || words.every(word => SCENE.has(word) || SMALL.has(word))) return undefined;
    const tests = words.map(word => NO_SPACES.test(word) ? (key: string) => key.includes(word) : (key: string) => ` ${key} `.includes(` ${word} `));
    // Plusieurs mots qui se suivent suffisent, même dans un long titre : « bunny girl senpai ».
    const phrase = words.length > 1 ? words.join(' ') : '\n';
    const best = new Map<Entry, number>();
    for (const { key, entry } of [...index.tags, ...index.others]) {
        if (entry[1] === 't' || !ok(entry[1]) || !tests.every(test => test(key)) || (!key.includes(phrase) && !key.startsWith(`${words[0]} `) && key.split(' ').filter(word => !SMALL.has(word)).length > TITLE_WORDS)) continue;
        const root = entry[1] === 's' ? index.byName.get(familyOf(index.parts, entry[0])?.root ?? '') ?? wholeSeries(index.byName, entry) : entry;
        // Le compte du nom trouvé, pas de toute sa série : un film de Naruto ne fait pas de « rock » un mot de Naruto.
        best.set(root, Math.max(best.get(root) ?? 0, entry[2]));
    }
    const [first, ...others] = [...best].sort((a, b) => b[1] - a[1]);
    if (!first) return undefined;
    const base = first[0][0].replace(/_series$/, '');
    // « dragon_ball_super » n'est pas un concurrent de « dragon_ball ».
    const rival = others.find(([entry]) => !entry[0].startsWith(base));
    return first[1] >= (rival ? Math.max(KNOWN, rival[1] * AHEAD) : words.length > 1 ? 2 : KNOWN_ALONE) ? first[0] : undefined;
}

/** Les mots restants désignent ensemble un nom, ou chacun le sien : « nakamura titan ». Tous, sinon aucun. */
function keywords(index: TagIndex, words: string[], found: Entry[]): Entry[] {
    const free = (taken: Entry[]) => (kind: TagKind) => !taken.some(entry => entry[1] === kind);
    const together = keyword(index, words, free(found));
    // « black clover julius » parle d'un personnage, pas d'un animateur peu connu.
    if (together?.[1] === 'a' && together[2] < FAMOUS && found.length) return [];
    if (together || words.length !== 2) return together ? [together] : [];
    const first = keyword(index, [words[0]!], free(found));
    const second = first && keyword(index, [words[1]!], free([...found, first]));
    return second ? [first, second] : [];
}

/** Nom exact presque inconnu (« clover », 8 clips) alors que le mot désigne un anime bien plus connu (Black Clover). */
const OBSCURE = 20;
function betterKnown(index: TagIndex, entry: Entry, text: string): Entry | undefined {
    if (entry[2] >= KNOWN) return undefined;
    const known = keyword(index, nameKey(text).split(' '));
    return known && known[2] >= entry[2] * OBSCURE ? known : undefined;
}

/** Étiquettes d'une saison : la sienne si elle existe, sinon l'anime et « season:2 », cherchée dans la source des clips. */
function seasonTags(index: TagIndex, anime: string, season: Season): string[] | null {
    const part = familyOf(index.parts, anime)?.parts.find(p => seasonNumber(p) === season);
    if (part) return part[0].split(' ');
    const base = anime.replace(/_series$/, '');
    const tagOf = (n: Season) => seasonNames(base, n).find(name => index.byName.get(name)?.[1] === 's');
    const own = tagOf(season);
    if (own) return [own];
    if (season === 'final') return null;
    const main = index.byName.has(base) ? base : anime;
    // Les saisons suivantes ont leur étiquette : le nom seul est donc la première.
    if (season === 1 && main === base && tagOf(2)) return [base];
    return [main, seasonTag(season)];
}

/**
 * Découpe ce que le visiteur a tapé en étiquettes connues :
 * « yutaka nakamura attack on titan » → yutaka_nakamura, shingeki_no_kyojin_series.
 * Une suggestion choisie (« picked ») reste telle quelle ; un nom tapé mène à la série entière.
 */
export function understand(index: TagIndex, text: string, picked = false): Understood {
    // Une saison choisie dans la liste : « my_hero_academia season:2 ».
    if (picked && isSeasonTag(text.split(' ')[1] ?? '')) return { tags: text.split(' '), missed: '', otherAnime: [] };
    const typed = toTag(text).replace(/^-+/, '');
    const character = picked ? undefined : index.characters.get(nameKey(text))?.entry;
    if (character) return { tags: [character[0]], missed: '', otherAnime: [], typed: text.trim() };
    const named = index.byName.get(typed);
    const whole = named ? (picked ? named : wholeSeries(index.byName, named)) : index.byKey.get(nameKey(text));
    if (whole) {
        const known = picked ? undefined : betterKnown(index, whole, text);
        return { tags: [(known ?? whole)[0]], missed: '', otherAnime: [], ...(known && { typed: text.trim() }) };
    }

    const asked = picked ? null : askedSeason(nameKey(text));
    if (asked?.rest) {
        const rest = understand(index, asked.rest);
        const anime = rest.tags.find(tag => index.byName.get(tag)?.[1] === 's');
        const found = anime && seasonTags(index, anime, asked.season);
        if (found) return { ...rest, tags: rest.tags.flatMap(tag => tag === anime ? found : [tag]), ...(rest.typed && { typed: text.trim() }) };
    }

    const all = nameKey(text).split(' ').filter(Boolean);
    // « gojo vs sukuna » : le mot de liaison ne compte pas.
    const words = all.length > 2 ? all.filter(word => word !== 'vs' && word !== 'versus') : all;
    const exact = split(index, words, false);
    // Un mot du titre passe avant une faute de frappe, sans ajouter un deuxième anime ou animateur.
    const fromWords = exact.missed.length ? keywords(index, exact.missed, exact.found) : [];
    if (fromWords.length) {
        exact.found.push(...fromWords);
        exact.missed = [];
    }
    // Les fautes seulement s'il reste un mot inconnu : un nom bien écrit n'est jamais « corrigé ».
    const close = exact.missed.length ? split(index, words, true) : exact;
    const corrected = fromWords.length > 0 || close.missed.length < exact.missed.length;
    const { found, missed } = close.missed.length < exact.missed.length ? close : exact;
    // Il reste un mot inconnu : c'est peut-être un personnage mal écrit.
    const person = missed.length && !picked ? closestCharacter(index, words.join(' ')) : undefined;
    if (person) return { tags: [person.entry[0]], missed: '', otherAnime: [], typed: text.trim() };
    // Rien de reconnu : on cherche le texte tel quel, la page dira qu'il n'y a rien.
    if (!found.length) return { tags: typed ? [typed] : [], missed: '', otherAnime: [] };
    const names = (kind: (k: TagKind) => boolean) => [...new Set(found.filter(entry => kind(entry[1])).map(entry => entry[0]))];
    const allAnime = names(kind => kind === 's');
    const base = (tag: string) => tag.replace(/_series$/, '');
    // « naruto shippuden sasuke » : le plus précis suffit.
    const [anime, ...otherAnime] = allAnime.filter(tag => !allAnime.some(other => other !== tag && base(other) !== base(tag) && other.startsWith(`${base(tag)}_`)));
    const tags = [...new Set(found.map(entry => entry[0]))].filter(tag => tag === anime || !allAnime.includes(tag));
    return { tags, missed: missed.join(' '), otherAnime, ...(corrected && { typed: text.trim() }) };
}

/** Une recherche restée vide, relue avec ce que le site sait maintenant ; null si elle ne mène toujours à rien de connu. */
export function betterSearch(index: TagIndex, query: string): Understood | null {
    const found = understand(index, query.replace(/_/g, ' '));
    const better = !/(^| )-/.test(query) && found.tags.join(' ') !== query && found.tags.every(tag => index.byName.has(tag) || isSeasonTag(tag));
    return better ? found : null;
}
