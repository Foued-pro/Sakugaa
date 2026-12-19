"use client";

import { useEffect, useState } from "react";
import { api, errorCode } from "@/lib/account";
import type { MatchOverview, MatchToCheck } from "@/server/matches";

const moment = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const button = "btn-smooth rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:text-foreground";

/** Comparaisons critiquées par des visiteurs, ou dont une vérification au hasard a trouvé autre chose. */
export function AdminMatches() {
    const [overview, setOverview] = useState<MatchOverview | null>(null);
    const [problem, setProblem] = useState('');
    useEffect(() => { api<MatchOverview>('admin/matches').then(setOverview, error => setProblem(errorCode(error))); }, []);

    const decide = async (row: MatchToCheck, action: 'keep' | 'redo' | 'none') => {
        setProblem('');
        try {
            await api(`admin/matches/${row.pair}/${action}`, 'POST', { clips: [row.leftId, row.rightId] });
            setOverview(current => current && { ...current, list: current.list.filter(({ pair }) => pair !== row.pair) });
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    return (
        <section className="rounded-2xl border border-border bg-card p-5 md:p-6">
            <h3 className="text-sm font-bold text-foreground">Comparaisons à vérifier</h3>
            {overview && <p className="mt-1 text-sm text-muted-foreground">Calages gardés : {overview.accepted}, dont {overview.verified} vérifiés par toi. En attente d&apos;un deuxième visiteur : {overview.waiting}.</p>}
            {problem && <p role="alert" className="mt-2 text-sm text-rose-400">Ça n&apos;a pas marché ({problem}).</p>}
            {overview && !overview.list.length && <p className="mt-3 text-sm text-muted-foreground">Rien à vérifier.</p>}
            <ul className="mt-3 space-y-4 text-sm">
                {overview?.list.map(row => (
                    <li key={row.pair} className="border-t border-border pt-3">
                        {/* Nouvel onglet : la liste reste ouverte pendant la vérification. */}
                        <a href={`/clips/${row.leftId}?compare=1&with=${row.rightId}`} target="_blank" className="text-emerald-300 hover:underline">Clip {row.leftId} avec {row.rightId}</a>
                        <p className="text-muted-foreground">
                            {[`${row.bad} non, ${row.good} oui`, row.doubted && 'un visiteur a trouvé un autre calage', row.verified && 'déjà vérifié', moment.format(new Date(row.last * 1000))].filter(Boolean).join(' · ')}
                        </p>
                        {row.wrong.length > 0 && (
                            <p className="mt-1 text-muted-foreground">
                                Images signalées :{' '}
                                {row.wrong.map(({ frame, drawing, time, votes }, index) => (
                                    <span key={frame}>
                                        {index > 0 && ', '}
                                        <a href={`/clips/${row.leftId}?compare=1&with=${row.rightId}&at=${time}`} target="_blank" title={`Dessin ${drawing}`} className="text-foreground hover:underline">{frame}</a>
                                        {votes > 1 && ` (${votes} fois)`}
                                    </span>
                                ))}
                            </p>
                        )}
                        <div className="mt-2 flex flex-wrap gap-2">
                            <button type="button" onClick={() => void decide(row, 'keep')} className={button}>Le calage est bon</button>
                            <button type="button" onClick={() => void decide(row, 'redo')} className={button}>Refaire la recherche</button>
                            <button type="button" onClick={() => void decide(row, 'none')} className={button}>Aucun calage possible</button>
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    );
}
