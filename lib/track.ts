import { readChoice } from '@/lib/consent';

let arrived = false;

export type TrackedAction = 'compare' | 'empty' | 'favorite' | 'share' | 'download' | 'error' | 'search' | 'comparable' | 'slider';

/**
 * Signal envoyé au site par les vrais navigateurs (voir server/analytics.ts) :
 * sans cookie, sans rien qui identifie la personne.
 */
function send(body: Record<string, unknown>) {
    if (typeof navigator === 'undefined' || !navigator.sendBeacon) return;
    // « Decline » dans le bandeau : rien n'est envoyé.
    if (readChoice() === 'denied') return;
    try {
        navigator.sendBeacon('/api/hit', new Blob([JSON.stringify(body)], { type: 'application/json' }));
    } catch { /* statistiques seulement */ }
}

/** Page vue, ou action faite sur la page. */
export function track(event?: TrackedAction, detail?: string) {
    if (typeof navigator === 'undefined') return;
    // D'où vient le visiteur : seulement à son arrivée, sinon chaque page suivante le recompte.
    const arrival = !event && !arrived;
    if (!event) arrived = true;
    send({
        path: location.pathname + location.search,
        title: document.title,
        ...(arrival && { arrival, ref: document.referrer }),
        ...(event && { event, detail }),
    });
}

/** Ce que le visiteur a tapé, et où ça l'a mené : « aot → shingeki_no_kyojin_series ». */
export const trackSearch = (typed: string, tags: string[]) => track('search', `${typed.trim().slice(0, 80)} → ${tags.join(' ') || 'rien'}`);

/** Temps passé sur une page, seulement quand elle était à l'écran. */
export const trackTime = (path: string, seconds: number) => send({ path, event: 'time', seconds });
