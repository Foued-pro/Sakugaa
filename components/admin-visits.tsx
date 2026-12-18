"use client";

import { useState } from "react";
import type { Step, Visit, VisitStats } from "@/server/visits";

const card = "rounded-2xl border border-border bg-card p-5 md:p-6";
const moment = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const DEVICES: Record<string, string> = { mobile: 'mobile', tablet: 'tablette', desktop: 'ordinateur' };
const ACTIONS: Record<string, string> = { compare: 'Comparaison ouverte', favorite: 'Ajout aux favoris', share: 'Partage', download: 'Téléchargement', empty: 'Recherche sans résultat', error: 'Erreur affichée', slider: 'Image dessin / final glissée sur l\'accueil' };
const VERDICTS: Record<Visit['verdict'], { label: string; style: string }> = {
    interested: { label: 'Intéressée', style: 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10' },
    short: { label: 'Courte', style: 'text-foreground border-border bg-surface-muted' },
    left: { label: 'Repartie aussitôt', style: 'text-amber-300 border-amber-400/30 bg-amber-500/10' },
};

export const duration = (seconds: number | null) => seconds === null ? 'inconnue'
    : seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')}`;
const share = (part: number, total: number) => total ? `${Math.round((part / total) * 100)} %` : '0 %';

function Figure({ label, value, note }: { label: string; value: string; note: string }) {
    return (
        <div>
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{value}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>
        </div>
    );
}

const stepLabel = (step: Step) => step.kind === 'search' ? `A tapé « ${step.detail.replace(/_/g, ' ')} »`
    : step.kind !== 'view' ? ACTIONS[step.kind] ?? step.kind
    : step.path === '/animations' && step.detail ? `Recherche « ${step.detail.replace(/_/g, ' ')} »` : step.path === '/' ? 'Accueil' : step.title || step.path;

function VisitRow({ visit }: { visit: Visit }) {
    const verdict = VERDICTS[visit.verdict];
    return (
        <li className="border-t border-border">
            <details>
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1 py-3 text-sm">
                    <span className="w-28 shrink-0 tabular-nums text-muted-foreground">{moment.format(new Date(visit.start * 1000))}</span>
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${verdict.style}`}>{verdict.label}</span>
                    <span className="tabular-nums text-foreground">{duration(visit.seconds)}</span>
                    <span className="text-muted-foreground">{visit.pages} {visit.pages > 1 ? 'pages' : 'page'} · {visit.country || '?'} · {DEVICES[visit.device] ?? visit.device}{visit.source && visit.source !== 'direct' ? ` · ${visit.source}` : ''}</span>
                    {visit.leftAfter && <span className="text-rose-400">{visit.leftAfter === 'error' ? 'Partie après une erreur' : 'Partie après une recherche vide'}</span>}
                </summary>
                <ol className="mb-4 space-y-1.5 border-l border-border pl-4 text-sm">
                    {visit.steps.map((step, i) => (
                        <li key={i} className="flex justify-between gap-3">
                            <span className={`min-w-0 break-words ${step.kind === 'view' ? 'text-foreground' : step.kind === 'error' || step.kind === 'empty' ? 'text-rose-400' : 'text-emerald-300'}`}>{stepLabel(step)}</span>
                            {step.kind === 'view' && <span className="shrink-0 tabular-nums text-muted-foreground">{step.seconds ? duration(step.seconds) : '–'}</span>}
                        </li>
                    ))}
                </ol>
            </details>
        </li>
    );
}

/** Est-ce que le site plaît ? Durée, pages, actions et déroulé des visites. */
export function AdminVisits({ visits }: { visits: VisitStats }) {
    const [all, setAll] = useState(false);
    const v = visits;
    return (
        <section className={card}>
            <h2 className="text-lg font-bold text-foreground">Est-ce que le site plaît ?</h2>
            <p className="mt-1 text-xs text-muted-foreground">Visites humaines, sans toi. Intéressée : au moins 1 minute, 4 pages, ou une action (comparaison, favori, partage, téléchargement). Repartie aussitôt : une seule page et moins de 15 secondes.</p>
            {v.total === 0 ? <p className="mt-4 text-sm text-muted-foreground">Pas encore de visite notée : le suivi commence avec cette version.</p> : (
                <>
                    <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-5">
                        <Figure label="Visites intéressées" value={share(v.interested, v.total)} note={`${v.interested} sur ${v.total}`} />
                        <Figure label="Reparties aussitôt" value={share(v.left, v.total)} note={`${v.left} sur ${v.total}`} />
                        <Figure label="Durée d'une visite" value={duration(v.medianSeconds)} note="La moitié reste plus longtemps" />
                        <Figure label="Pages par visite" value={v.averagePages.toLocaleString('fr-FR')} note="En moyenne" />
                        <Figure label="Accueil seulement" value={share(v.home.onlyHome, v.home.arrivals)} note={`${v.home.onlyHome} sur ${v.home.arrivals} arrivées sur l'accueil`} />
                        <Figure label="Partis après une erreur" value={String(v.errors.left)} note={`Sur ${v.errors.visits} ${v.errors.visits > 1 ? 'visites' : 'visite'} avec une erreur`} />
                        <Figure label="Partis après une recherche vide" value={String(v.empty.left)} note={`Sur ${v.empty.visits} ${v.empty.visits > 1 ? 'visites' : 'visite'} avec une recherche vide`} />
                        <Figure label="Visites avec une action" value={String(v.acted)} note={v.actions.map(action => `${({ compare: 'comparaison', favorite: 'favori', share: 'partage', download: 'téléchargement' } as Record<string, string>)[action.kind]} ${action.visits}`).join(', ')} />
                    </div>

                    <div className="mt-6 overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="text-left text-xs text-muted-foreground">
                                <tr><th className="py-2 pr-3 font-medium">Page</th><th className="py-2 pr-3 text-right font-medium">Vues</th><th className="py-2 pr-3 text-right font-medium">Temps passé</th><th className="py-2 text-right font-medium">Visites finies ici</th></tr>
                            </thead>
                            <tbody>
                                {v.places.map(row => (
                                    <tr key={row.place} className="border-t border-border">
                                        <td className="py-2 pr-3 text-foreground">{row.place}</td>
                                        <td className="py-2 pr-3 text-right tabular-nums text-muted-foreground">{row.views}</td>
                                        <td className="py-2 pr-3 text-right tabular-nums text-muted-foreground">{duration(row.medianSeconds)}</td>
                                        <td className="py-2 text-right tabular-nums text-muted-foreground">{row.exits}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <h3 className="mt-7 mb-3 text-sm font-bold text-foreground">Dernières visites</h3>
                    <ul>{v.recent.slice(0, all ? undefined : 10).map((visit, i) => <VisitRow key={`${visit.start}-${i}`} visit={visit} />)}</ul>
                    {!all && v.recent.length > 10 && <button type="button" onClick={() => setAll(true)} className="btn-smooth mt-3 rounded-full border border-border px-4 py-1.5 text-sm text-muted-foreground hover:text-foreground">Voir les {v.recent.length} dernières</button>}
                </>
            )}
        </section>
    );
}
