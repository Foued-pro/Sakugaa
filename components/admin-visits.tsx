"use client";

import { Card, duration, Facts, Nothing, plural, share, Tile, Tiles } from "@/components/admin-ui";
import type { VisitStats } from "@/server/visits";

const ACTIONS: Record<string, string> = { compare: 'une comparaison', favorite: 'un favori', share: 'un partage', download: 'un téléchargement' };

/** Les quatre chiffres qui disent si le site plaît. */
export function VisitTiles({ visits: v, onOpen }: { visits: VisitStats; onOpen?: () => void }) {
    return (
        <Tiles>
            <Tile onOpen={onOpen} label="Intéressées" value={share(v.interested, v.total)} note={`${v.interested} sur ${plural(v.total, 'visite')}`} />
            <Tile onOpen={onOpen} label="Reparties vite" value={share(v.left, v.total)} note={`${v.left} sur ${plural(v.total, 'visite')}`} />
            <Tile onOpen={onOpen} label="Durée" value={duration(v.medianSeconds)} note="La moitié reste plus" />
            <Tile onOpen={onOpen} label="Pages par visite" value={v.averagePages.toLocaleString('fr-FR')} note="En moyenne" />
        </Tiles>
    );
}

/** Ce qui se passe pendant les visites, toujours en total. */
export function AdminVisits({ visits: v }: { visits: VisitStats }) {
    return (
        <>
            <Card title="Détail des visites" hint="Intéressée : au moins 1 minute, 4 pages ou une action. Repartie vite : une seule page et moins de 15 secondes.">
                <Facts rows={[
                    ['Accueil vu, rien d\'autre', `${v.home.onlyHome} sur ${v.home.arrivals}`],
                    ['Parties après une erreur', `${v.errors.left} sur ${v.errors.visits}`],
                    ['Parties après une recherche vide', `${v.empty.left} sur ${v.empty.visits}`],
                    ['Avec une action', `${v.acted} sur ${v.total}`],
                    ...v.actions.map(action => [`Dont ${ACTIONS[action.kind] ?? action.kind}`, String(action.visits)] as const),
                ]} />
            </Card>
            <Card title="Temps passé par page" hint="La moitié des gens y reste plus longtemps.">
                {!v.places.length && <Nothing>Pas encore de données.</Nothing>}
                <ul className="mt-3 divide-y divide-border text-sm">
                    {v.places.map(row => (
                        <li key={row.place} className="flex items-center justify-between gap-3 py-2.5 last:pb-0">
                            <span className="min-w-0">
                                <span className="block text-foreground">{row.place}</span>
                                <span className="block text-xs text-muted-foreground">{plural(row.views, 'vue')}, {plural(row.exits, 'visite finie ici', 'visites finies ici')}</span>
                            </span>
                            <span className="shrink-0 font-semibold tabular-nums">{duration(row.medianSeconds)}</span>
                        </li>
                    ))}
                </ul>
            </Card>
        </>
    );
}
