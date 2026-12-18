"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AdminEmpty } from "@/components/admin-empty";
import { AdminMatches } from "@/components/admin-matches";
import { AdminVisits } from "@/components/admin-visits";
import { GoogleButton } from "@/components/google-button";
import { api, errorCode, useAccount } from "@/lib/account";
import type { Stats, Share } from "@/server/analytics";
import type { PageCount } from "@/server/visits";

/* Couleurs validées sur la surface des cartes (outil de palette : contraste et daltonisme). */
const HUMAN = '#338ced';
const ROBOT = '#e76624';
const GRID = '#2a2a33';
const INK = '#8E8E99';

const card = "rounded-2xl border border-border bg-card p-5 md:p-6";
const number = new Intl.NumberFormat('fr-FR');
const shortDay = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** À l'heure de l'ordinateur ou du téléphone, pas en temps universel. */
const hourOnly = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric' });
const moment = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const slotLabel = (slot: string) => slot.includes('T') ? hourOnly.format(new Date(`${slot}:00:00Z`)) : shortDay.format(new Date(slot));
const fmt = (value: number) => number.format(Math.round(value));

/** Nom lisible des résultats Cloudflare. */
const OUTCOMES: Record<string, { label: string; normal: boolean }> = {
    success: { label: 'Réussies', normal: true },
    clientDisconnected: { label: 'Abandonnées par le visiteur (normal)', normal: true },
    responseStreamDisconnected: { label: 'Réponse interrompue par le visiteur (normal)', normal: true },
    exceededResources: { label: 'Coupées : calcul ou mémoire dépassé', normal: false },
    exceededCpu: { label: 'Coupées : calcul dépassé', normal: false },
    scriptThrewException: { label: 'Plantage du code', normal: false },
    internal: { label: 'Erreur interne Cloudflare', normal: false },
    loadShed: { label: 'Refusées : Cloudflare surchargé', normal: false },
};

/** Ce que veut dire une raison technique, du plus précis au plus général. */
const REASONS: [RegExp, string][] = [
    [/too many requests/i, 'Trop d\'images à fabriquer en même temps : Cloudflare en a refusé. Refait à la visite suivante.'],
    [/daily limit/i, 'Plafond d\'images du jour atteint (réglage FRAME_DAILY_LIMIT).'],
    [/blank image/i, 'La vidéo commence par un écran noir ou uni : aucune image utile.'],
    [/no usable frame/i, 'Aucune image obtenue, raison précise pas encore notée à ce moment-là.'],
    [/video unreadable/i, 'Sakugabooru n\'a pas donné la vidéo.'],
    [/video too heavy/i, 'Vidéo trop lourde à lire pour en tirer une image.'],
    [/invalid input media/i, 'Cloudflare n\'a pas réussi à lire le début de cette vidéo.'],
    [/damaged router state \(browser/i, 'Navigation abîmée, envoyée par un navigateur : à regarder de près. La page a été envoyée quand même.'],
    [/damaged router state/i, 'Navigation abîmée, envoyée par un programme et pas un navigateur. La page a été envoyée quand même.'],
    [/router state header/i, 'Navigation envoyée avec une information abîmée : peut-être un robot qui imite un navigateur.'],
    [/extraction refused/i, 'Cloudflare n\'a pas réussi à lire cette vidéo.'],
    [/moment not found/i, 'Instant demandé introuvable dans la vidéo.'],
    [/aborted|timed? ?out/i, 'Sakugabooru a mis trop de temps à répondre (plus de 8 secondes).'],
    [/Sakugabooru .*HTTP 429/i, 'Sakugabooru nous limite : trop de demandes.'],
    [/Sakugabooru .*HTTP/i, 'Sakugabooru a répondu par une erreur, même après plusieurs essais.'],
    [/JSON/i, 'Réponse de Sakugabooru illisible ou coupée.'],
];
const explain = (note: string) => REASONS.find(([pattern]) => pattern.test(note))?.[1] ?? (note || 'Raison inconnue.');
/** Mise en ligne qui a commencé à noter la raison des erreurs. */
const REASONS_SINCE = '2026-12-18T08:45:00Z';

/** Vidéo d'origine d'une miniature en échec. */
const videoOf = (path: string) => {
    const file = path.match(/^\/api\/frame\/([a-f0-9]{32}\.mp4)$/i)?.[1];
    return file && `https://www.sakugabooru.com/data/${file}`;
};

const DEVICES: Record<string, string> = { mobile: 'Mobile', tablet: 'Tablette', desktop: 'Ordinateur' };
const SOURCES: Record<string, string> = { direct: 'Direct ou inconnu', 'chatgpt.com': 'ChatGPT', 't.co': 'X (t.co)' };

interface Series { key: 'visitors' | 'views' | 'humans' | 'bots' | 'humanErrors' | 'botErrors' | 'cut' | 'accounts' | 'comments' | 'favorites'; label: string; color: string }

/** Colonnes par jour, empilées quand il y a deux séries, avec une bulle au survol. */
function Columns({ data, series, title }: { data: Stats['daily']; series: Series[]; title: string }) {
    const [hover, setHover] = useState<number | null>(null);
    const width = 400, height = 160, left = 40, bottom = 24, top = 8;
    const totals = data.map(row => series.reduce((sum, s) => sum + row[s.key], 0));
    const max = Math.max(1, ...totals);
    const step = niceStep(max);
    const ceiling = Math.ceil(max / step) * step;
    const ticks = Array.from({ length: Math.round(ceiling / step) + 1 }, (_, i) => i * step);
    const band = (width - left) / data.length;
    const bar = Math.min(24, band * 0.6);
    const y = (value: number) => top + (height - top - bottom) * (1 - value / ceiling);
    const every = Math.ceil(data.length / 7);
    if (!totals.some(Boolean)) return null;

    return (
        <figure className={card}>
            <figcaption className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-sm font-bold text-foreground">{title}</span>
                {series.length > 1 && (
                    <span className="flex gap-4 text-xs text-muted-foreground">
                        {series.map(s => (
                            <span key={s.key} className="inline-flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-sm" style={{ background: s.color }} aria-hidden="true" />{s.label}
                            </span>
                        ))}
                    </span>
                )}
            </figcaption>
            <div className="relative mt-4">
                <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto" role="img" aria-label={title} onMouseLeave={() => setHover(null)}>
                    {ticks.map(tick => (
                        <g key={tick}>
                            <line x1={left} x2={width} y1={y(tick)} y2={y(tick)} stroke={GRID} strokeWidth={1} />
                            <text x={left - 8} y={y(tick)} dy="0.32em" textAnchor="end" fontSize={11} fill={INK}>{compact(tick)}</text>
                        </g>
                    ))}
                    {data.map((row, i) => {
                        const x = left + band * i + (band - bar) / 2;
                        let base = 0;
                        return (
                            <g key={row.day}>
                                {series.map((s, index) => {
                                    const value = row[s.key];
                                    if (!value) return null;
                                    const from = y(base), to = y(base + value);
                                    base += value;
                                    const last = index === series.length - 1 || series.slice(index + 1).every(next => !row[next.key]);
                                    // 2 px d'écart entre deux parties empilées.
                                    const gap = index > 0 ? 2 : 0;
                                    return <path key={s.key} d={columnPath(x, to, bar, Math.max(0, from - to - gap), last)} fill={s.color} />;
                                })}
                                {i % every === 0 && <text x={left + band * i + band / 2} y={height - 6} textAnchor="middle" fontSize={11} fill={INK}>{slotLabel(row.day)}</text>}
                                <rect x={left + band * i} y={0} width={band} height={height - bottom} fill="transparent" onMouseEnter={() => setHover(i)} />
                            </g>
                        );
                    })}
                    {hover !== null && <rect x={left + band * hover} y={top} width={band} height={height - top - bottom} fill="white" opacity={0.04} pointerEvents="none" />}
                </svg>
                {hover !== null && data[hover] && (
                    <div className="pointer-events-none absolute top-0 z-10 rounded-xl border border-border bg-[#1c1c22] px-3 py-2 text-xs shadow-xl"
                        style={{ left: `${Math.min(80, ((left + band * hover + band / 2) / width) * 100)}%`, transform: 'translateX(-50%)' }}>
                        <p className="font-semibold text-foreground">{slotLabel(data[hover].day)}</p>
                        {series.map(s => (
                            <p key={s.key} className="mt-1 flex items-center gap-1.5 text-muted-foreground">
                                <span className="w-2 h-2 rounded-sm" style={{ background: s.color }} aria-hidden="true" />
                                {s.label} : <span className="text-foreground tabular-nums">{fmt(data[hover]?.[s.key] ?? 0)}</span>
                            </p>
                        ))}
                    </div>
                )}
            </div>
        </figure>
    );
}

/** Colonne à bout arrondi (4 px), carrée sur la ligne de base. */
function columnPath(x: number, top: number, width: number, height: number, rounded: boolean): string {
    const r = rounded ? Math.min(4, height, width / 2) : 0;
    return `M${x},${top + height} V${top + r} Q${x},${top} ${x + r},${top} H${x + width - r} Q${x + width},${top} ${x + width},${top + r} V${top + height} Z`;
}

function niceStep(max: number): number {
    const raw = max / 4;
    const power = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 5, 10].map(f => f * power).find(f => f >= raw) ?? power * 10;
}

const compact = (value: number) => value >= 10_000 ? `${Math.round(value / 1000)}k` : number.format(value);

function Tile({ label, value, note, tone }: { label: string; value: number; note?: string; tone?: 'bad' | undefined }) {
    return (
        <div className={card}>
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            <p className={`mt-2 text-3xl font-bold tabular-nums ${tone === 'bad' ? 'text-rose-400' : 'text-foreground'}`}>{fmt(value)}</p>
            {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
        </div>
    );
}

const SHORT_LIST = 15;
const people = (count: number) => `${fmt(count)} ${count > 1 ? 'personnes' : 'personne'}`;

const pageRows = (rows: PageCount[] = []) => rows.map(row => ({ key: row.path + row.title, label: <Link href={row.path} className="hover:underline">{row.path === '/' ? 'Accueil' : row.title || row.path}</Link>, value: row.visits }));
const shareRows = (rows: Share[] = []) => rows.map(row => ({ key: row.name, label: row.name, value: row.count }));
const languages = new Intl.DisplayNames('fr', { type: 'language', fallback: 'code' });

function Ranking({ title, rows, empty }: { title: string; rows: { label: React.ReactNode; value: number; key: string; text?: string }[]; empty: string }) {
    const [all, setAll] = useState(false);
    const max = Math.max(1, ...rows.map(row => row.value));
    return (
        <section className={card}>
            <h3 className="text-sm font-bold text-foreground">{title}</h3>
            {rows.length === 0 && <p className="mt-3 text-sm text-muted-foreground">{empty}</p>}
            <ol className="mt-3 space-y-2 empty:hidden">
                {rows.slice(0, all ? undefined : SHORT_LIST).map(row => (
                    <li key={row.key} className="relative overflow-hidden rounded-lg px-3 py-1.5 text-sm">
                        <span className="absolute inset-y-0 left-0 bg-white/[0.05]" style={{ width: `${(row.value / max) * 100}%` }} aria-hidden="true" />
                        <span className="relative flex justify-between gap-3">
                            <span className="min-w-0 truncate text-foreground">{row.label}</span>
                            <span className="shrink-0 tabular-nums text-muted-foreground">{row.text ?? fmt(row.value)}</span>
                        </span>
                    </li>
                ))}
            </ol>
            {!all && rows.length > SHORT_LIST && <button type="button" onClick={() => setAll(true)} className="btn-smooth mt-3 rounded-full border border-border px-4 py-1.5 text-sm text-muted-foreground hover:text-foreground">Voir les {rows.length}</button>}
        </section>
    );
}

type ErrorRow = Stats['errors'][number];
type NoteRow = Stats['notes'][number];
/** En dessous, quelques requêtes coupées ne sont pas un problème. */
const MIN_CUTS = 5;

/** Ce qui ne va pas maintenant, ou « Tout va bien ». */
function Health({ stats }: { stats: Stats }) {
    const errors = stats.errors.filter(row => row.recent > 0);
    const cuts = (stats.outcomes ?? []).filter(row => OUTCOMES[row.status]?.normal === false && row.recent >= MIN_CUTS);
    const problems = [
        ...errors.map(row => ({ key: `${row.status}${row.path}${row.note}`, text: `${fmt(row.recent)} ${row.recent > 1 ? 'erreurs' : 'erreur'} ${row.status} sur ${row.path}`, reason: explain(row.note) })),
        ...cuts.map(row => ({ key: row.status, text: `${OUTCOMES[row.status]?.label ?? row.status} : ${fmt(row.recent)}`, reason: 'Vu par Cloudflare, visiteurs et robots confondus.' })),
    ];
    const unknown = !stats.configured || stats.outcomes === null || stats.problems.length > 0;
    return (
        <section className={`rounded-2xl border p-5 md:p-6 ${problems.length ? 'border-rose-400/40 bg-rose-500/10' : unknown ? 'border-border bg-card' : 'border-emerald-400/30 bg-emerald-500/10'}`}>
            <h2 className="text-lg font-bold text-foreground">
                {problems.length ? `${problems.length} ${problems.length > 1 ? 'problèmes' : 'problème'} en cours` : unknown ? 'État inconnu : des données manquent' : 'Tout va bien'}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
                Depuis la dernière mise en ligne{stats.deployedAt && ` (${moment.format(new Date(stats.deployedAt))})`}, et sur 6 heures au plus. Ce qui n&apos;est pas revenu depuis est rangé dans « Anciennes ».
            </p>
            <ul className="mt-3 space-y-2 text-sm empty:hidden">
                {problems.slice(0, 8).map(item => <li key={item.key}><span className="font-medium text-foreground break-words">{item.text}</span><span className="block text-muted-foreground break-words">{item.reason}</span></li>)}
            </ul>
        </section>
    );
}

function ErrorTable({ rows }: { rows: ErrorRow[] }) {
    return (
        <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                    <tr><th className="py-2 pr-3 font-medium">Code</th><th className="py-2 pr-3 font-medium">Page</th><th className="py-2 pr-3 font-medium">Raison</th><th className="py-2 pr-3 font-medium">Dernière fois</th><th className="py-2 pr-3 font-medium text-right">Humains</th><th className="py-2 font-medium text-right">Robots</th></tr>
                </thead>
                <tbody>
                    {rows.map(row => (
                        <tr key={`${row.status}${row.path}${row.note}`} className="border-t border-border">
                            <td className="py-2 pr-3 tabular-nums">{row.status}</td>
                            <td className="py-2 pr-3 break-all">{row.path}</td>
                            <td className="py-2 pr-3 text-muted-foreground break-words">
                                {row.note ? <>{explain(row.note)}{explain(row.note) !== row.note && <code className="block text-xs opacity-70">{row.note}</code>}</>
                                    : row.last < REASONS_SINCE ? 'Pas notée : erreur d\'avant la correction' : 'Raison inconnue.'}
                            </td>
                            <td className="py-2 pr-3 whitespace-nowrap tabular-nums text-muted-foreground">{moment.format(new Date(row.last))}</td>
                            <td className={`py-2 pr-3 text-right tabular-nums ${row.recent ? 'text-rose-400' : 'text-muted-foreground'}`}>{fmt(row.humans)}</td>
                            <td className="py-2 text-right tabular-nums text-muted-foreground">{fmt(row.bots)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function NoteList({ rows }: { rows: NoteRow[] }) {
    return (
        <ul className="mt-3 space-y-4 text-sm">
            {rows.map(row => (
                <li key={row.note}>
                    <p className="flex justify-between gap-3">
                        <span className="text-foreground">{explain(row.note)}</span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">{fmt(row.humans + row.bots)}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground break-words">
                        {fmt(row.humans)} humains · dernière fois {moment.format(new Date(row.last))} · <code>{row.note}</code>
                        {videoOf(row.path) && <> · <a href={videoOf(row.path)} target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground">voir la vidéo</a></>}
                        {row.path && !row.path.startsWith('/api/') && <> · {row.path}</>}
                    </p>
                </li>
            ))}
        </ul>
    );
}

/** Ce qui n'est pas revenu depuis la dernière mise en ligne : gardé, mais replié. */
function Old({ count, children }: { count: number; children: React.ReactNode }) {
    if (!count) return null;
    return (
        <details className="mt-4 border-t border-border pt-3 opacity-70">
            <summary className="cursor-pointer text-sm text-muted-foreground">Anciennes, plus revues ({count})</summary>
            {children}
        </details>
    );
}

export function AdminStats() {
    const account = useAccount();
    const [days, setDays] = useState<1 | 7 | 30>(1);
    const [stats, setStats] = useState<Stats | null>(null);
    const [problem, setProblem] = useState<string | null>(null);

    useEffect(() => {
        if (!account?.admin) return;
        let live = true;
        api<Stats>(`admin/stats?days=${days}`)
            .then(data => { if (live) { setStats(data); setProblem(null); } })
            .catch(error => { if (live) setProblem(errorCode(error)); });
        return () => { live = false; };
    }, [account?.admin, days]);

    if (account === undefined) return <p className="text-muted-foreground">Chargement…</p>;
    if (!account?.admin) return <p className="text-muted-foreground">Cette page n&apos;existe pas.</p>;
    if (problem === 'recent') {
        return (
            <div className={card}>
                <p className="mb-3 text-sm text-muted-foreground">Reconnecte-toi pour voir les statistiques.</p>
                <GoogleButton next="/admin" />
            </div>
        );
    }

    const t = stats?.totals;
    const unit = stats?.hourly ? 'heure' : 'jour';
    const botShare = t && t.humanRequests + t.botRequests ? Math.round((t.botRequests / (t.humanRequests + t.botRequests)) * 100) : 0;

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
                {([1, 7, 30] as const).map(value => (
                    <button key={value} type="button" onClick={() => { setStats(null); setDays(value); }} aria-pressed={days === value}
                        className={`btn-smooth px-4 py-1.5 rounded-full text-sm font-medium border ${days === value ? 'bg-white text-black border-white' : 'bg-card text-muted-foreground border-border hover:border-white/30 hover:text-foreground'}`}>
                        {value === 1 ? '24 heures' : `${value} jours`}
                    </button>
                ))}
                {stats?.active !== undefined && <span className="ml-2 text-sm text-muted-foreground"><strong className="text-foreground tabular-nums">{stats.active}</strong> {stats.active > 1 ? 'personnes' : 'personne'} sur le site depuis 30 minutes</span>}
                {!stats && !problem && <span className="ml-2 text-sm text-muted-foreground">Chargement…</span>}
            </div>

            {problem && <p role="alert" className="text-sm text-rose-400">Impossible de charger les statistiques ({problem}).</p>}
            {stats && !stats.configured && (
                <p className={`${card} text-sm text-muted-foreground`}>
                    Les statistiques de visite ne sont pas encore lisibles : il manque le jeton Cloudflare <code>CF_ANALYTICS_TOKEN</code>. Seuls les comptes, commentaires et favoris s&apos;affichent.
                </p>
            )}
            {stats && stats.problems.length > 0 && (
                <details className={`${card} text-sm text-muted-foreground`}>
                    <summary className="cursor-pointer text-rose-400">Certaines données n&apos;ont pas pu être lues ({stats.problems.length})</summary>
                    <ul className="mt-3 space-y-1 break-words">{stats.problems.map(item => <li key={item}>{item}</li>)}</ul>
                </details>
            )}

            {stats && t && (
                <>
                    <Health stats={stats} />
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <Tile label="Visiteurs (humains)" value={t.visitors} note={stats.hourly ? 'Uniques, sans toi' : 'Uniques par jour, additionnés, sans toi'} />
                        <Tile label="Pages vues (humains)" value={t.views} />
                        <Tile label="Requêtes de robots" value={t.botRequests} note={`${botShare} % de toutes les requêtes`} />
                        <Tile label="Erreurs chez les humains" value={t.humanErrors} note={`Dont ${fmt(stats.errors.reduce((sum, row) => sum + row.recent, 0))} en cours. Et ${fmt(t.botErrors)} chez les robots`} tone={stats.errors.some(row => row.recent > 0) ? 'bad' : undefined} />
                        <Tile label="Recherches" value={t.searches} note={`${fmt(t.emptySearches)} sans résultat`} />
                        <Tile label="Comparaisons ouvertes" value={t.compares} />
                        <Tile label="Comptes créés" value={t.accounts} note={`${fmt(t.totalAccounts)} au total`} />
                        <Tile label="Messages de contact" value={t.contacts} note={`${fmt(t.comments)} commentaires, ${fmt(t.favorites)} favoris`} />
                    </div>

                    {stats.visits && <AdminVisits visits={stats.visits} />}

                    <div className="grid lg:grid-cols-2 gap-4">
                        <section className={card}>
                            <h3 className="text-sm font-bold text-foreground">Vu par Cloudflare</h3>
                            <p className="mt-1 text-xs text-muted-foreground">Y compris ce que le site ne voit pas lui-même : requêtes coupées, plantages.</p>
                            {stats.outcomes === null && <p className="mt-3 text-sm text-muted-foreground">Indisponible.</p>}
                            <ul className="mt-3 space-y-2 text-sm">
                                {stats.outcomes?.map(row => {
                                    const known = OUTCOMES[row.status];
                                    return (
                                        <li key={row.status} className="flex justify-between gap-3">
                                            <span className={known?.normal === false ? row.recent >= MIN_CUTS ? 'text-rose-400' : 'text-muted-foreground' : 'text-foreground'}>{known?.label ?? row.status}{known?.normal === false && row.recent < MIN_CUTS && ' · ancien'}</span>
                                            <span className="tabular-nums text-muted-foreground">{fmt(row.requests)}</span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </section>
                        <section className={card}>
                            <h3 className="text-sm font-bold text-foreground">Miniatures et autres incidents</h3>
                            <p className="mt-1 text-xs text-muted-foreground">Sans gravité : la page marche, et une miniature ratée garde l&apos;image de Sakugabooru.</p>
                            {!stats.notes.some(row => row.recent) && <p className="mt-3 text-sm text-muted-foreground">Rien en ce moment.</p>}
                            {stats.notes.some(row => row.recent) && <NoteList rows={stats.notes.filter(row => row.recent)} />}
                            <Old count={stats.notes.filter(row => !row.recent).length}><NoteList rows={stats.notes.filter(row => !row.recent)} /></Old>
                        </section>
                    </div>

                    <section className={card}>
                        <h3 className="text-sm font-bold text-foreground">Erreurs serveur, par page</h3>
                        {!stats.errors.some(row => row.recent) && <p className="mt-3 text-sm text-muted-foreground">Aucune erreur en cours chez les visiteurs.</p>}
                        {stats.errors.some(row => row.recent) && <ErrorTable rows={stats.errors.filter(row => row.recent)} />}
                        <Old count={stats.errors.filter(row => !row.recent).length}><ErrorTable rows={stats.errors.filter(row => !row.recent)} /></Old>
                    </section>

                    <div className="grid lg:grid-cols-2 gap-4 empty:hidden">
                        <Columns title={`Visiteurs humains par ${unit}`} data={stats.daily} series={[{ key: 'visitors', label: 'Visiteurs', color: HUMAN }]} />
                        <Columns title={`Requêtes par ${unit} : humains et robots`} data={stats.daily} series={[{ key: 'humans', label: 'Humains', color: HUMAN }, { key: 'bots', label: 'Robots', color: ROBOT }]} />
                        <Columns title={`Erreurs serveur par ${unit}`} data={stats.daily} series={[{ key: 'humanErrors', label: 'Humains', color: HUMAN }, { key: 'botErrors', label: 'Robots', color: ROBOT }]} />
                        <Columns title={`Requêtes coupées par Cloudflare, par ${unit}`} data={stats.daily} series={[{ key: 'cut', label: 'Coupées', color: HUMAN }]} />
                    </div>

                    <div className="grid lg:grid-cols-2 gap-4">
                        <Ranking title="Scènes les plus vues" empty="Pas encore de données."
                            rows={(stats.clips ?? []).map(row => ({ key: row.path, label: <Link href={row.path} className="hover:underline">{row.title || row.path}</Link>, value: row.people, text: `${people(row.people)}, ${fmt(row.views)} ${row.views > 1 ? 'vues' : 'vue'}` }))} />
                        <Ranking title="Tendances : ce qui attire plus de monde que la période d'avant" empty={stats.rising ? 'Rien ne monte pour l\'instant.' : 'Pas encore de période d\'avant pour comparer.'}
                            rows={(stats.rising ?? []).map(row => ({ key: row.name, label: row.name.replace(/_/g, ' '), value: row.people - row.before, text: `${people(row.people)}, ${fmt(row.before)} avant` }))} />
                        <Ranking title="Comparateur dessin / final" empty=""
                            rows={stats.comparisons ? [
                                { key: 'slider', label: 'Image glissée sur l\'accueil', value: stats.comparisons.slider },
                                { key: 'link', label: 'Ouvert depuis l\'accueil ou Updates', value: stats.comparisons.link },
                                { key: 'clip', label: 'Ouvert depuis la page d\'un clip', value: stats.comparisons.clip },
                                { key: 'offered', label: 'Pages de clip vues où il est proposé', value: stats.comparisons.offered },
                            ] : []} />
                        <Ranking title="Pages les plus vues" empty="Pas encore de données."
                            rows={stats.pages.map(row => ({ key: row.path + row.title, label: <Link href={row.path} className="hover:underline">{row.title || row.path}</Link>, value: row.people ?? row.views, ...(row.people && { text: `${people(row.people)}, ${fmt(row.views)} ${row.views > 1 ? 'vues' : 'vue'}` }) }))} />
                        <Ranking title="Toutes les recherches" empty="Pas encore de recherche."
                            rows={stats.searches.map(row => ({ key: row.query, label: row.query.replace(/_/g, ' '), value: row.people ?? row.count, ...(row.people && { text: `${people(row.people)}, ${fmt(row.count)} pages` }) }))} />
                        <Ranking title="Ce que les gens tapent, et où ça mène" empty="Pas encore de texte noté."
                            rows={(stats.typed ?? []).map(row => ({ key: row.query, label: row.query.replace(/_/g, ' '), value: row.count }))} />
                        <AdminMatches />
                        <AdminEmpty rows={stats.empty} tidiedAt={stats.tidiedAt ?? 0} />
                        <Ranking title="Recherches qui ne mènent à aucun clip" empty="Aucune."
                            rows={(stats.visits?.searches.ignored ?? []).map(row => ({ key: row.query, label: row.query.replace(/_/g, ' '), value: row.count }))} />
                        <Ranking title="Première page des visites" empty="Pas encore de données." rows={pageRows(stats.visits?.landings)} />
                        <Ranking title="Dernière page des visites" empty="Pas encore de données." rows={pageRows(stats.visits?.endings)} />
                        <Ranking title="D'où viennent les visiteurs (arrivées)" empty="Pas encore de données."
                            rows={stats.referrers.map(row => ({ key: row.host, label: SOURCES[row.host] ?? row.host, value: row.count }))} />
                        <Ranking title="Pays (pages vues)" empty="Pas encore de données."
                            rows={stats.countries.map(row => ({ key: row.country, label: row.country, value: row.count }))} />
                        <Ranking title="Villes (pages vues)" empty="Pas encore de données."
                            rows={stats.cities.map(row => ({ key: `${row.city}|${row.country}`, label: row.country ? `${row.city} (${row.country})` : row.city, value: row.count }))} />
                        <Ranking title="Appareils (pages vues)" empty="Pas encore de données."
                            rows={stats.devices.map(row => ({ key: row.device, label: DEVICES[row.device] ?? row.device, value: row.count }))} />
                        <Ranking title="Navigateurs (pages vues)" empty="Pas encore de données." rows={shareRows(stats.browsers)} />
                        <Ranking title="Systèmes (pages vues)" empty="Pas encore de données." rows={shareRows(stats.systems)} />
                        <Ranking title="Langues des navigateurs (pages vues)" empty="Pas encore de données."
                            rows={shareRows(stats.languages).map(row => ({ ...row, label: languages.of(row.key) ?? row.key }))} />
                        <section className={card}>
                            <h3 className="text-sm font-bold text-foreground">Derniers comptes créés</h3>
                            {stats.members.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Aucun compte.</p>}
                            <ul className="mt-3 space-y-2 text-sm empty:hidden">
                                {stats.members.map(row => (
                                    <li key={`${row.name}${row.createdAt}`} className="flex justify-between gap-3">
                                        <span className={`min-w-0 truncate ${row.name ? 'text-foreground' : 'text-muted-foreground'}`}>{row.name ?? 'Pseudo pas encore choisi'}</span>
                                        <span className="shrink-0 tabular-nums text-muted-foreground">{moment.format(new Date(row.createdAt * 1000))}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                        <Ranking title="Robots les plus actifs" empty="Aucun robot."
                            rows={stats.bots.map(row => ({ key: row.name, label: row.name, value: row.count }))} />
                    </div>

                </>
            )}
        </div>
    );
}
