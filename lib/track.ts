/**
 * Signal envoyé au site par les vrais navigateurs (voir server/analytics.ts) :
 * sans cookie, sans rien qui identifie la personne.
 */
export function track(event?: 'compare' | 'empty', detail?: string) {
    if (typeof navigator === 'undefined' || !navigator.sendBeacon) return;
    const body = {
        path: location.pathname + location.search,
        title: document.title,
        ref: event ? '' : document.referrer,
        ...(event && { event, detail }),
    };
    try {
        navigator.sendBeacon('/api/hit', new Blob([JSON.stringify(body)], { type: 'application/json' }));
    } catch { /* statistiques seulement */ }
}
