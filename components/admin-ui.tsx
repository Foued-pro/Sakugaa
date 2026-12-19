"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Children, useState, type PointerEvent, type ReactNode } from "react";
import type { Stats } from "@/server/analytics";

/* Couleurs validées sur la surface des cartes (outil de palette : contraste et daltonisme). */
export const HUMAN = '#338ced';
export const ROBOT = '#e76624';

const number = new Intl.NumberFormat('fr-FR');
const shortDay = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
/** À l'heure de l'ordinateur ou du téléphone, pas en temps universel. */
const hourOnly = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric' });
export const moment = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const slotLabel = (slot: string) => slot.includes('T') ? hourOnly.format(new Date(`${slot}:00:00Z`)) : shortDay.format(new Date(slot));
export const fmt = (value: number) => number.format(Math.round(value));
export const plural = (count: number, one: string, many = `${one}s`) => `${fmt(count)} ${count > 1 ? many : one}`;
export const share = (part: number, total: number) => total ? `${Math.round((part / total) * 100)} %` : '0 %';
export const words = (text: string) => text.replace(/_/g, ' ');
export const duration = (seconds: number | null) => seconds === null ? 'inconnue'
    : seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')}`;

/** Assez haut pour le doigt sur téléphone, plus discret à la souris. */
export const button = "btn-smooth inline-flex min-h-11 items-center justify-center rounded-full border border-border px-4 text-sm font-medium text-foreground hover:border-white/30 md:min-h-9 touch-manipulation";
const surface = "min-w-0 rounded-2xl border border-border bg-card";

export function Card({ title, hint, children }: { title?: string; hint?: string | undefined; children?: ReactNode }) {
    return (
        <section className={`${surface} p-4 md:p-6`}>
            {title && <h3 className="text-base font-bold text-foreground">{title}</h3>}
            {hint && <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{hint}</p>}
            {children}
        </section>
    );
}

/** Sur ordinateur, deux piles indépendantes : une carte longue ne laisse pas de trou à côté. Sur téléphone, l'ordre reste celui du code. */
export function TwoColumns({ children }: { children: ReactNode }) {
    const cards = Children.toArray(children);
    return (
        <div className="flex flex-col gap-3 md:gap-4 lg:flex-row">
            {[0, 1].map(side => (
                <div key={side} className="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-4">
                    {cards.map((card, i) => i % 2 === side && <div key={i} className="space-y-3 empty:hidden md:space-y-4" style={{ order: i }}>{card}</div>)}
                </div>
            ))}
        </div>
    );
}
export const Tiles = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">{children}</div>;
export const Nothing = ({ children }: { children: ReactNode }) => <p className="mt-3 text-sm text-muted-foreground">{children}</p>;

/** Un chiffre. Avec « onOpen », il mène à la rubrique qui le détaille. */
export function Tile({ label, value, note, bad, onOpen }: { label: string; value: string; note?: string | undefined; bad?: boolean; onOpen?: (() => void) | undefined }) {
    const content = (
        <>
            <span className="flex items-center justify-between gap-1 text-[13px] font-medium text-muted-foreground">
                {label}{onOpen && <ChevronRight size={16} aria-hidden="true" className="-mr-1 shrink-0 opacity-60" />}
            </span>
            <span className={`mt-1.5 block text-[26px] leading-8 font-bold tabular-nums ${bad ? 'text-rose-400' : 'text-foreground'}`}>{value}</span>
            {note && <span className="mt-1 block text-[13px] leading-snug text-muted-foreground">{note}</span>}
        </>
    );
    const look = `${surface} flex flex-col justify-start p-4 text-left`;
    return onOpen ? <button type="button" onClick={onOpen} className={`${look} btn-smooth hover:border-white/30 touch-manipulation`}>{content}</button> : <div className={look}>{content}</div>;
}

/** Lignes « nom … valeur ». */
export function Facts({ rows }: { rows: (readonly [label: string, value: string])[] }) {
    return (
        <dl className="mt-3 divide-y divide-border text-sm">
            {rows.map(([label, value]) => <div key={label} className="flex justify-between gap-3 py-2.5 last:pb-0"><dt className="text-muted-foreground">{label}</dt><dd className="shrink-0 font-semibold tabular-nums">{value}</dd></div>)}
        </dl>
    );
}

export interface RankRow { key: string; label: string; value: number; note?: string; href?: string }
const SHORT_LIST = 6;

/** Classement, coupé aux premiers : le reste s'ouvre à la demande. */
function Rank({ rows, empty }: { rows: RankRow[]; empty: string }) {
    const [all, setAll] = useState(false);
    const max = Math.max(1, ...rows.map(row => row.value));
    if (!rows.length) return <Nothing>{empty}</Nothing>;
    const look = "relative flex min-h-11 items-center gap-3 rounded-lg px-3 py-1.5 text-sm md:min-h-9";
    return (
        <>
            <ol className="mt-3 space-y-1">
                {rows.slice(0, all ? undefined : SHORT_LIST).map(row => {
                    const content = (
                        <>
                            <span aria-hidden="true" className="absolute inset-y-0 left-0 rounded-lg bg-white/[0.06]" style={{ width: `${(row.value / max) * 100}%` }} />
                            <span className="relative min-w-0 flex-1">
                                <span className="line-clamp-2 text-foreground [overflow-wrap:anywhere]">{row.label}</span>
                                {row.note && <span className="block text-xs text-muted-foreground">{row.note}</span>}
                            </span>
                            <span className="relative shrink-0 font-semibold tabular-nums text-foreground">{fmt(row.value)}</span>
                        </>
                    );
                    return <li key={row.key}>{row.href ? <Link href={row.href} prefetch={false} className={`${look} hover:bg-white/[0.04]`}>{content}</Link> : <div className={look}>{content}</div>}</li>;
                })}
            </ol>
            {rows.length > SHORT_LIST && <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className={`${button} mt-3 w-full`}>{all ? 'Réduire' : `Voir les ${fmt(rows.length)}`}</button>}
        </>
    );
}

export function Ranking({ title, hint, rows, empty = 'Pas encore de données.' }: { title: string; hint?: string; rows: RankRow[]; empty?: string }) {
    return <Card title={title} hint={hint}><Rank rows={rows} empty={empty} /></Card>;
}

/** Choix entre quelques vues, comme dans les réglages d'iOS. */
export function Segments<T extends string | number>({ label, choices, value, onChange }: { label: string; choices: readonly { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
    return (
        <div role="group" aria-label={label} className="flex rounded-full border border-border bg-surface-muted p-0.5">
            {choices.map(choice => (
                <button key={choice.id} type="button" aria-pressed={choice.id === value} onClick={() => onChange(choice.id)}
                    className={`min-h-10 min-w-0 flex-1 truncate rounded-full px-2 text-sm font-medium transition-colors md:min-h-8 touch-manipulation ${choice.id === value ? 'bg-[#3A3A46] text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                    {choice.label}
                </button>
            ))}
        </div>
    );
}

/** Plusieurs classements proches dans une seule carte. */
export function Rankings({ title, hint, lists }: { title: string; hint?: string; lists: { label: string; rows: RankRow[] }[] }) {
    const [shown, setShown] = useState(0);
    return (
        <Card title={title} hint={hint}>
            <div className="mt-3"><Segments label={title} choices={lists.map(({ label }, id) => ({ id, label }))} value={shown} onChange={setShown} /></div>
            <Rank key={shown} rows={lists[shown]?.rows ?? []} empty="Pas encore de données." />
        </Card>
    );
}

export function Fold({ title, children }: { title: string; children: ReactNode }) {
    return (
        <details className="group mt-4 border-t border-border">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 pt-2 text-sm text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                {title}<ChevronRight size={16} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-90" />
            </summary>
            {children}
        </details>
    );
}

interface Series { key: Exclude<keyof Stats['daily'][number], 'day'>; label: string; color: string }

function niceStep(max: number): number {
    const raw = max / 3;
    const power = 10 ** Math.floor(Math.log10(raw));
    return Math.max(1, [1, 2, 5, 10].map(f => f * power).find(f => f >= raw) ?? power * 10);
}
const compact = (value: number) => value >= 10_000 ? `${Math.round(value / 1000)}k` : fmt(value);

/** Colonnes par heure ou par jour. On glisse le doigt ou la souris dessus : le détail s'affiche au-dessus, jamais sous le doigt. */
export function Chart({ data, series, title }: { data: Stats['daily']; series: Series[]; title: string }) {
    const [at, setAt] = useState<number | null>(null);
    const totals = data.map(row => series.reduce((sum, { key }) => sum + row[key], 0));
    if (!totals.some(Boolean)) return null;
    const max = Math.max(...totals);
    const step = niceStep(max);
    const ceiling = Math.ceil(max / step) * step;
    const ticks = Array.from({ length: Math.round(ceiling / step) + 1 }, (_, i) => i * step);
    const every = Math.ceil(data.length / 5);
    const row = at === null ? undefined : data[at];
    const point = (event: PointerEvent<HTMLDivElement>) => {
        const box = event.currentTarget.getBoundingClientRect();
        setAt(Math.min(data.length - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * data.length))));
    };
    return (
        <Card title={title}>
            <div className="mt-1 flex min-h-5 flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
                {row && <span className="text-foreground">{slotLabel(row.day)}</span>}
                {(row || series.length > 1) && series.map(({ key, label, color }) => (
                    <span key={key} className="inline-flex items-center gap-1.5">
                        {series.length > 1 && <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />}
                        {label}{row && <strong className="tabular-nums text-foreground">{fmt(row[key])}</strong>}
                    </span>
                ))}
                {!row && series.length === 1 && <span>Touche ou survole une colonne</span>}
            </div>
            <div className="mt-4 flex gap-2 text-[11px] tabular-nums text-muted-foreground" role="img" aria-label={`${title}, au plus ${fmt(max)}`}>
                <div className="relative h-40 w-8 shrink-0">
                    {ticks.map(tick => <span key={tick} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(tick / ceiling) * 100}%` }}>{compact(tick)}</span>)}
                </div>
                <div className="min-w-0 flex-1">
                    <div className="relative h-40 touch-pan-y select-none" onPointerDown={point} onPointerMove={point} onPointerLeave={event => { if (event.pointerType === 'mouse') setAt(null); }}>
                        {ticks.map(tick => <span key={tick} aria-hidden="true" className="absolute inset-x-0 h-px bg-[#2a2a33]" style={{ bottom: `${(tick / ceiling) * 100}%` }} />)}
                        <div className="relative flex h-full">
                            {data.map((item, i) => (
                                <div key={item.day} className={`flex h-full min-w-0 flex-1 flex-col-reverse items-center gap-0.5 ${i === at ? 'bg-white/[0.07]' : ''}`}>
                                    {series.map(({ key, color }) => item[key] > 0 && <span key={key} className="w-3/5 max-w-6 min-h-0.5 last:rounded-t" style={{ height: `${(item[key] / ceiling) * 100}%`, background: color }} />)}
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="mt-2 flex h-4">
                        {data.map((item, i) => <span key={item.day} className="flex min-w-0 flex-1 justify-center whitespace-nowrap">{i % every === Math.floor(every / 2) && slotLabel(item.day)}</span>)}
                    </div>
                </div>
            </div>
        </Card>
    );
}
