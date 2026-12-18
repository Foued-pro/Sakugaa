/** Le visiteur est-il compté dans les statistiques ? Oui, sauf s'il a choisi le contraire dans la page Privacy. */
const KEY = 'do-not-count';
/** Ancien bandeau de Google Analytics : un refus d'alors vaut toujours. */
const OLD_BANNER = 'analytics-consent';

// Si le navigateur interdit le stockage, le choix vaut pour la visite en cours.
let current: boolean | null = null;
const listeners = new Set<() => void>();

export function isCounted(): boolean {
    if (current !== null) return current;
    try {
        current = !localStorage.getItem(KEY) && !localStorage.getItem(OLD_BANNER)?.startsWith('denied');
    } catch {
        current = true;
    }
    return current;
}

export function setCounted(counted: boolean): void {
    current = counted;
    try {
        localStorage.removeItem(OLD_BANNER);
        if (counted) localStorage.removeItem(KEY);
        else localStorage.setItem(KEY, '1');
    } catch { /* stockage indisponible */ }
    for (const listener of listeners) listener();
}

export function onCountedChange(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

/** Efface les cookies laissés par Google Analytics, retiré du site : ils dureraient sinon jusqu'à deux ans. */
export function forgetGoogleAnalytics(): void {
    const root = location.hostname.split('.').slice(-2).join('.');
    for (const cookie of document.cookie.split('; ')) {
        const name = cookie.split('=')[0] ?? '';
        if (!name.startsWith('_ga')) continue;
        document.cookie = `${name}=; Max-Age=0; path=/`;
        document.cookie = `${name}=; Max-Age=0; path=/; domain=.${root}`;
    }
}
