"use client";

import { useState } from "react";
import { button, Card, moment, Nothing } from "@/components/admin-ui";
import { api, errorCode } from "@/lib/account";
import type { MatchOverview, MatchToCheck } from "@/server/matches";

/** Comparaisons critiquées par des visiteurs, ou dont une vérification au hasard a trouvé autre chose. */
export function AdminMatches({ overview, failed, onDone }: { overview: MatchOverview | null; failed: string; onDone: (pair: string) => void }) {
    const [problem, setProblem] = useState('');
    const decide = async (row: MatchToCheck, action: 'keep' | 'redo' | 'none') => {
        setProblem('');
        try {
            await api(`admin/matches/${row.pair}/${action}`, 'POST', { clips: [row.leftId, row.rightId] });
            onDone(row.pair);
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    return (
        <Card title="Comparaisons à vérifier" hint={overview ? `Calages gardés : ${overview.accepted}, dont ${overview.verified} ${overview.verified > 1 ? 'vérifiés' : 'vérifié'} par toi. En attente d'un deuxième visiteur : ${overview.waiting}.` : undefined}>
            {(problem || failed) && <p role="alert" className="mt-2 text-sm text-rose-400">Ça n&apos;a pas marché ({problem || failed}).</p>}
            {overview && !overview.list.length && <Nothing>Rien à vérifier.</Nothing>}
            <ul className="mt-3 divide-y divide-border text-sm empty:hidden">
                {overview?.list.map(row => {
                    const href = `/clips/${row.leftId}?compare=1&with=${row.rightId}`;
                    return (
                        <li key={row.pair} className="py-4 first:pt-0 last:pb-0">
                            <p className="font-semibold text-foreground">Clip {row.leftId} avec {row.rightId}</p>
                            <p className="mt-0.5 text-muted-foreground">
                                {[`${row.bad} non, ${row.good} oui`, row.doubted && 'un visiteur a trouvé un autre calage', row.verified && 'déjà vérifié', moment.format(new Date(row.last * 1000))].filter(Boolean).join(' · ')}
                            </p>
                            {row.wrong.length > 0 && (
                                <>
                                    <p className="mt-3 text-[13px] text-muted-foreground">Images signalées</p>
                                    <div className="mt-1.5 flex flex-wrap gap-2">
                                        {/* Nouvel onglet : la liste reste ouverte pendant la vérification. */}
                                        {row.wrong.map(({ frame, drawing, time, votes }) => (
                                            <a key={frame} href={`${href}&at=${time}`} target="_blank" title={`Dessin ${drawing}`} className={`${button} tabular-nums`}>
                                                {frame}{votes > 1 && <span className="ml-1.5 text-muted-foreground">{votes} fois</span>}
                                            </a>
                                        ))}
                                    </div>
                                </>
                            )}
                            <div className="mt-4 grid gap-2 sm:flex sm:flex-wrap">
                                <a href={href} target="_blank" className="btn-smooth inline-flex min-h-11 items-center justify-center rounded-full bg-white px-4 text-sm font-semibold text-black md:min-h-9">Ouvrir la comparaison</a>
                                <button type="button" onClick={() => void decide(row, 'keep')} className={button}>Le calage est bon</button>
                                <button type="button" onClick={() => void decide(row, 'redo')} className={button}>Refaire la recherche</button>
                                <button type="button" onClick={() => void decide(row, 'none')} className={button}>Aucun calage possible</button>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </Card>
    );
}
