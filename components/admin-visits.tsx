"use client";

import type { VisitStats } from "@/server/visits";

const card = "rounded-2xl border border-border bg-card p-5 md:p-6";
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

/** Est-ce que le site plaît ? Durée, pages et actions, toujours en total. */
export function AdminVisits({ visits }: { visits: VisitStats }) {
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
                        {v.searches && <Figure label="Recherches qui mènent à un clip" value={share(v.searches.opened, v.searches.total)} note={`${v.searches.opened} sur ${v.searches.total}`} />}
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

                </>
            )}
        </section>
    );
}
