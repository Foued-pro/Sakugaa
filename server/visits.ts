/**
 * Les visites, pour savoir si le site plaît et pourquoi on le quitte : durée, pages, recherches, actions.
 * Seuls des totaux sortent d'ici : le parcours d'une personne n'est jamais montré, pas même dans /admin.
 * C'est ce qui permet de compter sans demander l'accord (règles de la CNIL). Rien ne relie une visite à un compte : ni pseudo, ni adresse IP, seulement l'empreinte du jour
 * (voir analytics.ts), qui change à minuit. Effacé après 30 jours.
 */
import type { Database } from './env';

export const KEEP_DAYS = 30;
/** Sans signal pendant ce temps, la page suivante commence une autre visite. */
const PAUSE = 30 * 60;
const MAX_STEPS = 50_000;
const TOP = 15;

export interface Step {
    /** « view », « time » (temps passé, en secondes) ou une action : compare, empty, favorite… */
    kind: string;
    path: string;
    /** Recherche tapée, ou précision d'une action. */
    detail: string;
    title: string;
    seconds: number;
}
export interface StepRow extends Step { visitor: string; at: number; country: string; device: string; source: string }

/** Créées au premier besoin, comme la table des alertes : rien à lancer à la mise en ligne. */
let ready: Promise<unknown> | null = null;
export function prepareTables(db: Database): Promise<unknown> {
    ready ??= db.batch([
        db.prepare(`CREATE TABLE IF NOT EXISTS steps (id INTEGER PRIMARY KEY, visitor TEXT NOT NULL, at INTEGER NOT NULL, kind TEXT NOT NULL,
            path TEXT NOT NULL, detail TEXT NOT NULL, title TEXT NOT NULL, seconds INTEGER NOT NULL, country TEXT NOT NULL, device TEXT NOT NULL, source TEXT NOT NULL)`),
        db.prepare('CREATE INDEX IF NOT EXISTS steps_at ON steps(at)'),
        db.prepare('CREATE TABLE IF NOT EXISTS snapshots (at INTEGER PRIMARY KEY, quarter TEXT NOT NULL, day TEXT)'),
        db.prepare('CREATE TABLE IF NOT EXISTS marks (name TEXT PRIMARY KEY, at INTEGER NOT NULL)'),
    ]).catch(error => { ready = null; throw error; });
    return ready;
}

export async function recordStep(db: Database, row: Omit<StepRow, 'at'>): Promise<void> {
    await prepareTables(db);
    await db.prepare('INSERT INTO steps (visitor, at, kind, path, detail, title, seconds, country, device, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(row.visitor, Math.floor(Date.now() / 1000), row.kind, row.path, row.detail, row.title, row.seconds, row.country, row.device, row.source).run();
}

interface Visit {
    /** Temps passé avec le site à l'écran ; null si le navigateur ne l'a pas envoyé. */
    seconds: number | null;
    pages: number;
    /** A vu une erreur ou une recherche vide, et n'a rien ouvert ensuite. */
    leftAfter: 'error' | 'empty' | null;
    verdict: 'interested' | 'short' | 'left';
    steps: Step[];
}

export interface VisitStats {
    total: number;
    interested: number;
    left: number;
    medianSeconds: number | null;
    averagePages: number;
    /** Arrivées sur l'accueil, et celles qui n'ont rien ouvert d'autre. */
    home: { arrivals: number; onlyHome: number };
    errors: { visits: number; left: number };
    empty: { visits: number; left: number };
    /** Visites avec au moins une action, puis le détail. */
    acted: number;
    actions: { kind: string; visits: number }[];
    /** Temps médian par genre de page, et nombre de visites qui s'y terminent. */
    places: { place: string; views: number; medianSeconds: number | null; exits: number }[];
    /** Première et dernière page des visites. */
    landings: PageCount[];
    endings: PageCount[];
    /** Recherches faites, celles suivies de l'ouverture d'un clip, et les textes qui n'y mènent jamais. */
    searches: { total: number; opened: number; ignored: { query: string; count: number }[] };
}
export interface PageCount { path: string; title: string; visits: number }

const ACTIONS = ['compare', 'favorite', 'share', 'download'];

function placeOf(step: Pick<Step, 'path' | 'detail'>): string {
    const { path } = step;
    if (path === '/') return 'Accueil';
    if (path === '/animations') return step.detail ? 'Recherche' : 'Tous les clips';
    if (path.startsWith('/clips/')) return 'Un clip';
    if (path.startsWith('/anime/')) return 'Page d\'un anime';
    if (path.startsWith('/artists/')) return 'Page d\'un animateur';
    return ({ '/anime': 'Liste des anime', '/artists': 'Liste des animateurs', '/trending': 'Trending', '/favorites': 'Favoris', '/account': 'Compte', '/about': 'À propos', '/updates': 'Updates' } as Record<string, string>)[path] ?? 'Autres pages';
}

function median(values: number[]): number | null {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return Math.round(sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2);
}

/** Découpe les étapes en visites. Les lignes arrivent rangées par visiteur puis par date. */
function buildVisits(rows: StepRow[]): Visit[] {
    const groups: StepRow[][] = [];
    for (const row of rows) {
        const group = groups.at(-1);
        const previous = group?.at(-1);
        // Le temps passé arrive à la fin de la page : il appartient toujours à la visite en cours.
        const gap = previous ? row.at - previous.at - (row.kind === 'time' ? row.seconds : 0) : 0;
        if (group && previous?.visitor === row.visitor && gap <= PAUSE) group.push(row);
        else groups.push([row]);
    }
    const visits: Visit[] = [];
    for (const group of groups) {
        const views = group.filter(row => row.kind === 'view');
        if (!views.length) continue;
        const times = group.filter(row => row.kind === 'time');
        const seconds = times.length ? times.reduce((sum, row) => sum + row.seconds, 0) : null;
        const acted = group.some(row => ACTIONS.includes(row.kind));
        const lastView = group.findLastIndex(row => row.kind === 'view');
        const ending = group.slice(lastView);
        const leftAfter = ending.some(row => row.kind === 'error') ? 'error' : ending.some(row => row.kind === 'empty') ? 'empty' : null;
        const verdict = acted || views.length >= 4 || (seconds ?? 0) >= 60 ? 'interested' : views.length === 1 && seconds !== null && seconds < 15 ? 'left' : 'short';
        // Plusieurs mesures de la même page (onglet quitté puis repris) n'en font qu'une.
        const steps: Step[] = [];
        for (const { kind, path, detail, title, seconds: spent } of group) {
            const same = kind === 'time' && steps.findLast(step => step.kind === 'view' && step.path === path);
            if (same) same.seconds += spent;
            else if (kind !== 'time') steps.push({ kind, path, detail, title, seconds: 0 });
        }
        visits.push({ seconds, pages: views.length, leftAfter, verdict, steps });
    }
    return visits;
}

function countPages(steps: (Step | undefined)[]): PageCount[] {
    const pages = new Map<string, PageCount>();
    for (const step of steps) {
        if (!step) continue;
        // Toutes les recherches ont la même adresse : le titre de l'une ne vaut pas pour les autres.
        const title = step.path === '/animations' ? placeOf(step) : step.title;
        const key = step.path === '/animations' ? title : step.path;
        const page = pages.get(key) ?? { path: step.path, title, visits: 0 };
        page.visits += 1;
        pages.set(key, page);
    }
    return [...pages.values()].sort((a, b) => b.visits - a.visits).slice(0, TOP);
}

/** Une recherche a marché si un clip est ouvert avant la recherche suivante. Parcourir ses pages n'en fait qu'une. */
function countSearches(visits: Visit[]): VisitStats['searches'] {
    const queries = new Map<string, { count: number; opened: number }>();
    for (const visit of visits) {
        let query = '';
        let opened = false;
        for (const step of visit.steps) {
            if (step.kind !== 'view') continue;
            if (step.detail && step.detail !== query) {
                query = step.detail;
                opened = false;
                const entry = queries.get(query) ?? { count: 0, opened: 0 };
                entry.count += 1;
                queries.set(query, entry);
            } else if (query && !opened && step.path.startsWith('/clips/')) {
                opened = true;
                queries.get(query)!.opened += 1;
            }
        }
    }
    const all = [...queries];
    return {
        total: all.reduce((sum, [, entry]) => sum + entry.count, 0),
        opened: all.reduce((sum, [, entry]) => sum + entry.opened, 0),
        ignored: all.filter(([, entry]) => !entry.opened).map(([query, { count }]) => ({ query, count })).sort((a, b) => b.count - a.count).slice(0, 60),
    };
}

function summarize(visits: Visit[]): VisitStats {
    const having = (kind: string) => visits.filter(visit => visit.steps.some(step => step.kind === kind));
    const home = visits.filter(visit => visit.steps.find(step => step.kind === 'view')?.path === '/');
    const places = new Map<string, { views: number; times: number[]; exits: number }>();
    for (const visit of visits) {
        const views = visit.steps.filter(step => step.kind === 'view');
        for (const [index, step] of views.entries()) {
            const name = placeOf(step);
            const place = places.get(name) ?? { views: 0, times: [], exits: 0 };
            place.views += 1;
            if (step.seconds) place.times.push(step.seconds);
            if (index === views.length - 1) place.exits += 1;
            places.set(name, place);
        }
    }
    return {
        total: visits.length,
        interested: visits.filter(visit => visit.verdict === 'interested').length,
        left: visits.filter(visit => visit.verdict === 'left').length,
        medianSeconds: median(visits.flatMap(visit => visit.seconds ?? [])),
        averagePages: visits.length ? Math.round(visits.reduce((sum, visit) => sum + visit.pages, 0) / visits.length * 10) / 10 : 0,
        home: { arrivals: home.length, onlyHome: home.filter(visit => visit.pages === 1).length },
        errors: { visits: having('error').length, left: visits.filter(visit => visit.leftAfter === 'error').length },
        empty: { visits: having('empty').length, left: visits.filter(visit => visit.leftAfter === 'empty').length },
        acted: visits.filter(visit => visit.steps.some(step => ACTIONS.includes(step.kind))).length,
        actions: ACTIONS.map(kind => ({ kind, visits: having(kind).length })),
        places: [...places].map(([place, { views, times, exits }]) => ({ place, views, medianSeconds: median(times), exits })).sort((a, b) => b.views - a.views),
        landings: countPages(visits.map(visit => visit.steps.find(step => step.kind === 'view'))),
        endings: countPages(visits.map(visit => visit.steps.findLast(step => step.kind === 'view'))),
        searches: countSearches(visits),
    };
}

/** Personnes sur le site dans la dernière demi-heure. */
export async function countActive(db: Database): Promise<number> {
    await prepareTables(db);
    const row = await db.prepare('SELECT count(DISTINCT visitor) AS n FROM steps WHERE at >= ?').bind(Math.floor(Date.now() / 1000) - PAUSE).first<{ n: number }>();
    return row?.n ?? 0;
}

export async function collectVisits(db: Database, since: number): Promise<VisitStats> {
    await prepareTables(db);
    const { results } = await db.prepare('SELECT visitor, at, kind, path, detail, title, seconds, country, device, source FROM steps WHERE at >= ? ORDER BY visitor, at, id LIMIT ?')
        .bind(since, MAX_STEPS).all<StepRow>();
    return summarize(buildVisits(results));
}
