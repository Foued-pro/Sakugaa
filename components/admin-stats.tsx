"use client";

import { Activity, ChevronRight, Clapperboard, LayoutDashboard, RotateCw, Search, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { AdminEmpty, useEmptySearches } from "@/components/admin-empty";
import { AdminMatches } from "@/components/admin-matches";
import { AdminHealth, AdminTech, problemsOf } from "@/components/admin-tech";
import { button, Card, Chart, Facts, fmt, HUMAN, moment, Nothing, plural, Ranking, Rankings, Segments, share, Tile, Tiles, TwoColumns, words, type RankRow } from "@/components/admin-ui";
import { AdminVisits, VisitTiles } from "@/components/admin-visits";
import { GoogleButton } from "@/components/google-button";
import { api, errorCode, useAccount } from "@/lib/account";
import type { Share, Stats } from "@/server/analytics";
import type { MatchOverview } from "@/server/matches";
import type { PageCount } from "@/server/visits";

const DEVICES: Record<string, string> = { mobile: 'Mobile', tablet: 'Tablette', desktop: 'Ordinateur' };
const SOURCES: Record<string, string> = { direct: 'Direct ou inconnu', 'chatgpt.com': 'ChatGPT', 't.co': 'X (t.co)' };
const languages = new Intl.DisplayNames('fr', { type: 'language', fallback: 'code' });
const regions = new Intl.DisplayNames('fr', { type: 'region', fallback: 'code' });
/** « T1 » (Tor) et les valeurs vides ne sont pas des pays. */
const country = (code: string) => /^[A-Z]{2}$/.test(code) ? regions.of(code) ?? code : code;

type Days = 1 | 7 | 30;
const PERIODS: { id: Days; label: string }[] = [{ id: 1, label: '24 h' }, { id: 7, label: '7 jours' }, { id: 30, label: '30 jours' }];

type Tab = 'apercu' | 'visiteurs' | 'contenu' | 'recherche' | 'technique';
const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
    { id: 'apercu', label: 'Aperçu', icon: LayoutDashboard },
    { id: 'visiteurs', label: 'Visiteurs', icon: Users },
    { id: 'contenu', label: 'Contenu', icon: Clapperboard },
    { id: 'recherche', label: 'Recherche', icon: Search },
    { id: 'technique', label: 'Technique', icon: Activity },
];
/** De retour sur la page après ce temps, les chiffres sont relus. */
const STALE_MS = 5 * 60_000;

const pageRows = (rows: PageCount[] = []): RankRow[] => rows.map(row => ({ key: row.path + row.title, href: row.path, label: row.path === '/' ? 'Accueil' : row.title || row.path, value: row.visits }));
const shareRows = (rows: Share[] = []): RankRow[] => rows.map(row => ({ key: row.name, label: row.name, value: row.count }));
const queryRows = (rows: { query: string; count: number }[] = []): RankRow[] => rows.map(row => ({ key: row.query, label: words(row.query), value: row.count }));
const watched = (row: { path: string; title: string; views: number; people?: number }): RankRow =>
    ({ key: row.path + row.title, href: row.path, label: row.path === '/' ? 'Accueil' : row.title || row.path, value: row.people ?? row.views, ...(row.people && { note: plural(row.views, 'vue') }) });

export function AdminStats() {
    const account = useAccount();
    if (account === undefined) return <p className="text-muted-foreground">Chargement…</p>;
    return account?.admin ? <Dashboard /> : <p className="text-muted-foreground">Cette page n&apos;existe pas.</p>;
}

/** Les chiffres d'une période, gardés quand on en change ; relus au retour sur la page. */
function useStats() {
    const [request, setRequest] = useState<{ days: Days; id: number }>({ days: 1, id: 0 });
    const [answers, setAnswers] = useState<Partial<Record<Days, { stats: Stats; at: number }>>>({});
    const [done, setDone] = useState({ id: -1, problem: '' });
    useEffect(() => {
        let live = true;
        api<Stats>(`admin/stats?days=${request.days}`).then(stats => {
            if (!live) return;
            setAnswers(known => ({ ...known, [request.days]: { stats, at: Date.now() } }));
            setDone({ id: request.id, problem: '' });
        }, error => { if (live) setDone({ id: request.id, problem: errorCode(error) }); });
        return () => { live = false; };
    }, [request]);

    const answer = answers[request.days];
    const at = answer?.at;
    useEffect(() => {
        const back = () => { if (!document.hidden && at && Date.now() - at > STALE_MS) setRequest(({ days, id }) => ({ days, id: id + 1 })); };
        document.addEventListener('visibilitychange', back);
        return () => document.removeEventListener('visibilitychange', back);
    }, [at]);
    const loading = done.id !== request.id;
    return {
        days: request.days, stats: answer?.stats, at, loading, problem: loading ? '' : done.problem,
        show: (days: Days) => setRequest(({ id }) => ({ days, id: id + 1 })),
        refresh: () => setRequest(({ days, id }) => ({ days, id: id + 1 })),
    };
}

/** Comparaisons à vérifier et commentaires signalés. */
function useToCheck() {
    const [matches, setMatches] = useState<MatchOverview | null>(null);
    const [failed, setFailed] = useState('');
    const [reports, setReports] = useState(0);
    useEffect(() => {
        api<MatchOverview>('admin/matches').then(setMatches, error => setFailed(errorCode(error)));
        api<{ reports: unknown[] }>('admin/reports').then(data => setReports(data.reports.length), () => {});
    }, []);
    const checked = (pair: string) => setMatches(current => current && { ...current, list: current.list.filter(row => row.pair !== pair) });
    return { matches, failed, reports, checked };
}

function Dashboard() {
    // La rubrique est dans l'adresse : recharger la page y revient.
    const [tab, setTab] = useState<Tab>(() => TABS.find(({ id }) => `#${id}` === window.location.hash)?.id ?? 'apercu');
    const { days, stats, at, loading, problem, show, refresh } = useStats();
    const { matches, failed, reports, checked } = useToCheck();
    const searches = useEmptySearches(stats);

    const open = (next: Tab) => {
        setTab(next);
        window.history.replaceState(window.history.state, '', `#${next}`);
        window.scrollTo({ top: 0, behavior: 'instant' });
    };

    if (problem === 'recent') {
        return (
            <Card title="Reconnecte-toi pour voir les statistiques.">
                <div className="mt-4"><GoogleButton next="/admin" /></div>
            </Card>
        );
    }

    const toMatch = matches?.list.length ?? 0;
    const toRead = searches?.open.length ?? 0;
    const badges: Partial<Record<Tab, number>> = { contenu: toMatch, recherche: toRead, technique: stats ? problemsOf(stats).length : 0 };

    return (
        <>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <h1 className="text-[32px] leading-tight font-bold tracking-tight md:text-5xl">Statistiques</h1>
                {stats?.active !== undefined && (
                    <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${stats.active ? 'bg-emerald-400' : 'bg-white/25'}`} />
                        <span><strong className="tabular-nums text-foreground">{stats.active}</strong> sur le site depuis 30 min</span>
                    </p>
                )}
            </div>

            <div className="sticky top-[68px] z-30 -mx-5 mt-2 flex items-center justify-between gap-4 bg-background/95 px-5 py-2.5 backdrop-blur-md md:-mx-10 md:mt-4 md:px-10">
                <nav aria-label="Rubriques" className="hidden gap-1 lg:flex">
                    {TABS.map(({ id, label }) => (
                        <button key={id} type="button" onClick={() => open(id)} aria-current={id === tab ? 'page' : undefined}
                            className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors ${id === tab ? 'bg-white text-black' : 'text-muted-foreground hover:text-foreground'}`}>
                            {label}<Badge tab={id} count={badges[id]} />
                        </button>
                    ))}
                </nav>
                <div className="flex flex-1 items-center gap-2 lg:flex-none">
                    <div className="flex-1 lg:w-60"><Segments label="Période" choices={PERIODS} value={days} onChange={show} /></div>
                    <button type="button" onClick={refresh} disabled={loading} aria-label="Actualiser" title={at ? `Lu le ${moment.format(new Date(at))}` : 'Actualiser'}
                        className="btn-smooth flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface-muted text-foreground hover:border-white/30 md:h-9 md:w-9 touch-manipulation">
                        <RotateCw size={17} aria-hidden="true" className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />
                    </button>
                </div>
            </div>

            {problem && (
                <div role="alert" className="mt-2 flex items-center justify-between gap-3 rounded-2xl border border-rose-400/40 bg-rose-500/10 p-4 text-sm">
                    <span>Impossible de charger les statistiques ({problem}).</span>
                    <button type="button" onClick={refresh} className={button}>Réessayer</button>
                </div>
            )}
            {!stats && !problem && <Waiting />}
            {stats && (
                <div aria-busy={loading} className={`mt-2 space-y-3 transition-opacity md:space-y-4 ${loading ? 'opacity-60' : ''}`}>
                    {!stats.configured && (
                        <Card hint="Les statistiques de visite ne sont pas encore lisibles : il manque le jeton Cloudflare CF_ANALYTICS_TOKEN. Seuls les comptes, commentaires et favoris s'affichent." />
                    )}
                    {tab === 'apercu' && <Overview stats={stats} open={open} todo={[
                        { key: 'matches', text: plural(toMatch, 'comparaison à vérifier', 'comparaisons à vérifier'), count: toMatch, go: () => open('contenu') },
                        { key: 'empty', text: plural(toRead, 'recherche sans résultat', 'recherches sans résultat'), count: toRead, go: () => open('recherche') },
                        { key: 'reports', text: plural(reports, 'commentaire signalé', 'commentaires signalés'), count: reports, href: '/account' },
                    ]} />}
                    {tab === 'visiteurs' && <Visitors stats={stats} />}
                    {tab === 'contenu' && <Content stats={stats} matches={<AdminMatches overview={matches} failed={failed} onDone={checked} />} />}
                    {tab === 'recherche' && <Searches stats={stats} empty={<AdminEmpty searches={searches} />} />}
                    {tab === 'technique' && <AdminTech stats={stats} />}
                </div>
            )}

            {/* Sur téléphone, les rubriques sont sous le pouce. */}
            <nav aria-label="Rubriques" data-bottom-bar className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
                <div className="mx-auto flex max-w-lg px-1">
                    {TABS.map(({ id, label, icon: Icon }) => (
                        <button key={id} type="button" onClick={() => open(id)} aria-current={id === tab ? 'page' : undefined}
                            className={`flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium touch-manipulation ${id === tab ? 'text-foreground' : 'text-muted-foreground'}`}>
                            <span className="relative">
                                <Icon size={21} strokeWidth={id === tab ? 2.4 : 1.8} aria-hidden="true" />
                                <span className="absolute -top-1.5 left-3.5 flex"><Badge tab={id} count={badges[id]} /></span>
                            </span>
                            {label}
                        </button>
                    ))}
                </div>
            </nav>
        </>
    );
}

/** Ce qui attend dans une rubrique. Rouge seulement pour une vraie panne. */
function Badge({ tab, count }: { tab: Tab; count: number | undefined }) {
    if (!count) return null;
    return <span className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-none font-bold tabular-nums text-white ${tab === 'technique' ? 'bg-rose-600' : 'bg-[#4a4a58]'}`}>{count > 99 ? '99+' : count}</span>;
}

function Waiting() {
    const block = "animate-pulse rounded-2xl bg-card motion-reduce:animate-none";
    return (
        <div role="status" className="mt-2 space-y-3 md:space-y-4">
            <span className="sr-only">Chargement…</span>
            <div className={`${block} h-[74px]`} />
            <Tiles>{[0, 1, 2, 3].map(i => <div key={i} className={`${block} h-[108px]`} />)}</Tiles>
            <div className={`${block} h-64`} />
        </div>
    );
}

interface Todo { key: string; text: string; count: number; go?: () => void; href?: string }

function Overview({ stats, open, todo }: { stats: Stats; open: (tab: Tab) => void; todo: Todo[] }) {
    const t = stats.totals;
    const waiting = todo.filter(({ count }) => count > 0);
    const row = "flex min-h-12 w-full items-center justify-between gap-3 text-left text-sm font-medium text-foreground touch-manipulation";
    const arrow = <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted-foreground" />;
    return (
        <>
            <AdminHealth stats={stats} onOpen={() => open('technique')} />
            {waiting.length > 0 && (
                <Card title="À regarder">
                    <ul className="-mb-2 mt-1 divide-y divide-border">
                        {waiting.map(({ key, text, go, href }) => (
                            <li key={key}>{href ? <Link href={href} className={row}>{text}{arrow}</Link> : <button type="button" onClick={go} className={row}>{text}{arrow}</button>}</li>
                        ))}
                    </ul>
                </Card>
            )}
            <Tiles>
                <Tile label="Visiteurs" value={fmt(t.visitors)} note={stats.hourly ? 'Sans toi' : 'Par jour, additionnés'} onOpen={() => open('visiteurs')} />
                <Tile label="Pages vues" value={fmt(t.views)} note="Humains, sans toi" onOpen={() => open('contenu')} />
                <Tile label="Recherches" value={fmt(t.searches)} note={`${fmt(t.emptySearches)} sans résultat`} onOpen={() => open('recherche')} />
                <Tile label="Comparaisons" value={fmt(t.compares)} note="Ouvertes" onOpen={() => open('contenu')} />
            </Tiles>
            {stats.visits && stats.visits.total > 0 && (
                <>
                    <h2 className="pt-3 text-lg font-bold">Est-ce que le site plaît ?</h2>
                    <VisitTiles visits={stats.visits} onOpen={() => open('visiteurs')} />
                </>
            )}
            <TwoColumns>
                <VisitorChart stats={stats} />
                <Card title="Comptes et messages">
                    <Facts rows={[['Comptes créés', `${fmt(t.accounts)} (${fmt(t.totalAccounts)} en tout)`], ['Commentaires', fmt(t.comments)], ['Favoris', fmt(t.favorites)], ['Messages de contact', fmt(t.contacts)]]} />
                </Card>
                <Rising stats={stats} />
            </TwoColumns>
        </>
    );
}

const VisitorChart = ({ stats }: { stats: Stats }) =>
    <Chart title={`Visiteurs par ${stats.hourly ? 'heure' : 'jour'}`} data={stats.daily} series={[{ key: 'visitors', label: 'Visiteurs', color: HUMAN }]} />;

function Rising({ stats }: { stats: Stats }) {
    return (
        <Ranking title="Ce qui monte" hint="Personnes en plus par rapport à la période d'avant" empty={stats.rising ? 'Rien ne monte pour l\'instant.' : 'Pas encore de période d\'avant pour comparer.'}
            rows={(stats.rising ?? []).map(row => ({ key: row.name, label: words(row.name), value: row.people - row.before, note: `${plural(row.people, 'personne')}, ${fmt(row.before)} avant` }))} />
    );
}

function Visitors({ stats }: { stats: Stats }) {
    const visits = stats.visits?.total ? stats.visits : null;
    return (
        <>
            {visits && <VisitTiles visits={visits} />}
            <TwoColumns>
                <VisitorChart stats={stats} />
                <Ranking title="D'où ils viennent" hint="Arrivées sur le site" rows={stats.referrers.map(row => ({ key: row.host, label: SOURCES[row.host] ?? row.host, value: row.count }))} />
                {visits && <AdminVisits visits={visits} />}
                <Rankings title="Début et fin des visites" lists={[{ label: 'Première page', rows: pageRows(visits?.landings) }, { label: 'Dernière page', rows: pageRows(visits?.endings) }]} />
                <Rankings title="Où ils sont" hint="Pages vues" lists={[
                    { label: 'Pays', rows: stats.countries.map(row => ({ key: row.country, label: country(row.country), value: row.count })) },
                    { label: 'Villes', rows: stats.cities.map(row => ({ key: `${row.city}|${row.country}`, label: row.city, value: row.count, ...(row.country && { note: country(row.country) }) })) },
                    { label: 'Langues', rows: shareRows(stats.languages).map(row => ({ ...row, label: languages.of(row.key) ?? row.key })) },
                ]} />
                <Rankings title="Avec quoi" hint="Pages vues" lists={[
                    { label: 'Appareils', rows: stats.devices.map(row => ({ key: row.device, label: DEVICES[row.device] ?? row.device, value: row.count })) },
                    { label: 'Navigateurs', rows: shareRows(stats.browsers) },
                    { label: 'Systèmes', rows: shareRows(stats.systems) },
                ]} />
                <Card title="Derniers comptes créés">
                    {!stats.members.length && <Nothing>Aucun compte.</Nothing>}
                    <ul className="mt-3 divide-y divide-border text-sm empty:hidden">
                        {stats.members.map(row => (
                            <li key={`${row.name}${row.createdAt}`} className="flex justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                                <span className={`min-w-0 truncate ${row.name ? 'text-foreground' : 'text-muted-foreground'}`}>{row.name ?? 'Pseudo pas encore choisi'}</span>
                                <span className="shrink-0 tabular-nums text-muted-foreground">{moment.format(new Date(row.createdAt * 1000))}</span>
                            </li>
                        ))}
                    </ul>
                </Card>
            </TwoColumns>
        </>
    );
}

function Content({ stats, matches }: { stats: Stats; matches: ReactNode }) {
    const c = stats.comparisons;
    return (
        <TwoColumns>
            {matches}
            {c && (
                <Ranking title="Comparateur dessin et final" rows={[
                    { key: 'offered', label: 'Proposé sur une page de clip', value: c.offered },
                    { key: 'clip', label: 'Ouvert depuis cette page', value: c.clip },
                    { key: 'link', label: 'Ouvert depuis l\'accueil ou Updates', value: c.link },
                    { key: 'slider', label: 'Image glissée sur l\'accueil', value: c.slider },
                ]} />
            )}
            <Ranking title="Scènes les plus vues" hint="Nombre de personnes" rows={(stats.clips ?? []).map(watched)} />
            <Ranking title="Pages les plus vues" hint="Nombre de personnes" rows={stats.pages.map(watched)} />
        </TwoColumns>
    );
}

function Searches({ stats, empty }: { stats: Stats; empty: ReactNode }) {
    const t = stats.totals;
    const found = stats.visits?.searches;
    return (
        <>
            <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3">
                <Tile label="Sans résultat" value={fmt(t.emptySearches)} note={`Sur ${fmt(t.searches)} pages de résultats`} />
                {found && <Tile label="Mènent à un clip" value={share(found.opened, found.total)} note={`${fmt(found.opened)} sur ${plural(found.total, 'recherche')}`} />}
            </div>
            <TwoColumns>
                {empty}
                <Ranking title="Les plus faites" hint="Nombre de personnes" empty="Pas encore de recherche."
                    rows={stats.searches.map(row => ({ key: row.query, label: words(row.query), value: row.people ?? row.count, ...(row.people && { note: plural(row.count, 'page') }) }))} />
                <Ranking title="Ce qu'ils tapent, et où ça mène" empty="Pas encore de texte noté." rows={queryRows(stats.typed)} />
                <Ranking title="Suivies d'aucun clip" hint="Il y avait peut-être des résultats, mais personne n'en a ouvert." empty="Aucune." rows={queryRows(found?.ignored)} />
                <Rising stats={stats} />
            </TwoColumns>
        </>
    );
}
