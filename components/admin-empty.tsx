"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { button, Card, Fold, moment, Nothing, words } from "@/components/admin-ui";
import { api, errorCode } from "@/lib/account";
import { betterSearch, loadTagIndex, searchQuery, type TagIndex } from "@/lib/tag-index";
import type { Stats } from "@/server/analytics";

type Row = Stats['empty'][number];
type Fixed = Map<string, { name: string; href: string }>;
export interface EmptySearches { fixed: Fixed; open: Row[]; old: Row[]; known: Row[]; tidy: () => Promise<void> }
const SHORT = 8;

/**
 * Recherches sans résultat, triées : celles que le site comprend depuis (chacune est relue avec la recherche actuelle),
 * celles rangées à la main, et celles qui restent à regarder. Null tant que la recherche n'est pas chargée.
 */
export function useEmptySearches(stats: Stats | undefined): EmptySearches | null {
    const [index, setIndex] = useState<TagIndex | null>(null);
    const [tidiedHere, setTidiedHere] = useState(0);
    useEffect(() => { void loadTagIndex().then(setIndex); }, []);
    if (!stats || !index) return null;

    const tidied = Math.max(tidiedHere, stats.tidiedAt ?? 0);
    const fixed: Fixed = new Map();
    for (const row of stats.empty) {
        const found = betterSearch(index, row.query);
        // Plusieurs étiquettes ensemble peuvent encore ne rien donner : elles restent à regarder.
        if (found?.tags.length === 1) fixed.set(row.query, { name: found.tags[0]!, href: `/animations?${searchQuery('search', found)}` });
    }
    const left = stats.empty.filter(row => !fixed.has(row.query));
    const isOpen = (row: Row) => (row.last ?? Infinity) >= tidied;
    return {
        fixed, open: left.filter(isOpen), old: left.filter(row => !isOpen(row)), known: stats.empty.filter(row => fixed.has(row.query)),
        tidy: async () => {
            await api('admin/tidy', 'POST');
            setTidiedHere(Math.floor(Date.now() / 1000));
        },
    };
}

function Rows({ rows, fixed }: { rows: Row[]; fixed?: Fixed }) {
    return (
        <ul className="mt-3 divide-y divide-border text-sm">
            {rows.map(row => {
                const now = fixed?.get(row.query);
                return (
                    <li key={row.query} className="py-2.5 first:pt-0 last:pb-0">
                        <p className="text-foreground [overflow-wrap:anywhere]">
                            {words(row.query)}
                            {now && <span className="text-muted-foreground"> mène à <Link href={now.href} prefetch={false} className="text-emerald-300 hover:underline">{words(now.name)}</Link></span>}
                        </p>
                        <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{[row.count > 1 && `${row.count} fois`, row.last && moment.format(new Date(row.last * 1000))].filter(Boolean).join(' · ')}</p>
                    </li>
                );
            })}
        </ul>
    );
}

export function AdminEmpty({ searches }: { searches: EmptySearches | null }) {
    const [all, setAll] = useState(false);
    const [problem, setProblem] = useState('');
    if (!searches) return <Card title="Sans résultat, à regarder"><Nothing>Chargement…</Nothing></Card>;
    const { fixed, open, old, known } = searches;
    const tidy = () => {
        setProblem('');
        searches.tidy().catch(error => setProblem(errorCode(error)));
    };
    return (
        <Card title="Sans résultat, à regarder">
            {problem && <p role="alert" className="mt-2 text-sm text-rose-400">Impossible de ranger ({problem}).</p>}
            {open.length ? <Rows rows={open.slice(0, all ? undefined : SHORT)} /> : <Nothing>Rien à regarder.</Nothing>}
            {open.length > 0 && (
                <div className="mt-4 flex gap-2">
                    {open.length > SHORT && <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className={`${button} flex-1`}>{all ? 'Réduire' : `Voir les ${open.length}`}</button>}
                    <button type="button" onClick={tidy} className={`${button} flex-1`}>Tout ranger</button>
                </div>
            )}
            {known.length > 0 && <Fold title={`Comprises maintenant (${known.length})`}><Rows rows={known} fixed={fixed} /></Fold>}
            {old.length > 0 && <Fold title={`Rangées, pas revenues depuis (${old.length})`}><Rows rows={old} /></Fold>}
        </Card>
    );
}
