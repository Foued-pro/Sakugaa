"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, errorCode } from "@/lib/account";
import { betterSearch, loadTagIndex, searchQuery, type TagIndex } from "@/lib/tag-index";
import type { Stats } from "@/server/analytics";

type Row = Stats['empty'][number];
const SHORT = 12;
const moment = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const words = (text: string) => text.replace(/_/g, ' ');

function Rows({ rows, fixed }: { rows: Row[]; fixed?: Map<string, { name: string; href: string }> }) {
    return (
        <ul className="mt-3 space-y-2 text-sm">
            {rows.map(row => {
                const now = fixed?.get(row.query);
                return (
                    <li key={row.query} className="flex justify-between gap-3">
                        <span className="min-w-0 break-words text-foreground">
                            {words(row.query)}
                            {now && <span className="text-muted-foreground"> mène à <Link href={now.href} className="text-emerald-300 hover:underline">{words(now.name)}</Link></span>}
                        </span>
                        <span className="shrink-0 tabular-nums text-muted-foreground">{row.count > 1 && `${row.count} fois · `}{row.last ? moment.format(new Date(row.last * 1000)) : ''}</span>
                    </li>
                );
            })}
        </ul>
    );
}

function Folded({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <details className="mt-4 border-t border-border pt-3">
            <summary className="cursor-pointer text-sm text-muted-foreground">{title}</summary>
            {children}
        </details>
    );
}

/**
 * Recherches sans résultat, triées : celles que le site comprend depuis (chacune est relue avec la recherche actuelle),
 * celles rangées à la main, et celles qui restent à regarder.
 */
export function AdminEmpty({ rows, tidiedAt }: { rows: Row[]; tidiedAt: number }) {
    const [index, setIndex] = useState<TagIndex | null>(null);
    const [tidied, setTidied] = useState(tidiedAt);
    const [all, setAll] = useState(false);
    const [problem, setProblem] = useState('');
    useEffect(() => { void loadTagIndex().then(setIndex); }, []);

    const fixed = new Map<string, { name: string; href: string }>();
    if (index) for (const row of rows) {
        const found = betterSearch(index, row.query);
        // Plusieurs étiquettes ensemble peuvent encore ne rien donner : elles restent à regarder.
        if (found?.tags.length === 1) fixed.set(row.query, { name: found.tags[0]!, href: `/animations?${searchQuery('search', found)}` });
    }
    const left = rows.filter(row => !fixed.has(row.query));
    const open = left.filter(row => (row.last ?? Infinity) >= tidied);
    const old = left.filter(row => (row.last ?? Infinity) < tidied);

    const tidy = async () => {
        setProblem('');
        try {
            await api('admin/tidy', 'POST');
            setTidied(Math.floor(Date.now() / 1000));
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    return (
        <section className="rounded-2xl border border-border bg-card p-5 md:p-6">
            <div className="flex items-start justify-between gap-3">
                <h3 className="text-sm font-bold text-foreground">Recherches sans résultat, à regarder</h3>
                {open.length > 0 && <button type="button" onClick={() => void tidy()} className="btn-smooth shrink-0 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:text-foreground">Tout ranger</button>}
            </div>
            {problem && <p role="alert" className="mt-2 text-sm text-rose-400">Impossible de ranger ({problem}).</p>}
            {open.length ? <Rows rows={open.slice(0, all ? undefined : SHORT)} /> : <p className="mt-3 text-sm text-muted-foreground">Rien à regarder.</p>}
            {!all && open.length > SHORT && <button type="button" onClick={() => setAll(true)} className="btn-smooth mt-3 rounded-full border border-border px-4 py-1.5 text-sm text-muted-foreground hover:text-foreground">Voir les {open.length}</button>}
            {fixed.size > 0 && <Folded title={`Comprises maintenant (${fixed.size})`}><Rows rows={rows.filter(row => fixed.has(row.query))} fixed={fixed} /></Folded>}
            {old.length > 0 && <Folded title={`Rangées, pas revenues depuis (${old.length})`}><Rows rows={old} /></Folded>}
        </section>
    );
}
