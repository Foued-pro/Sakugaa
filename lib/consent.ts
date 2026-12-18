/** Choix du visiteur dans le bandeau : il vaut pour Google Analytics et pour les statistiques du site. */
const STORAGE_KEY = 'analytics-consent';
/** Le choix est redemandé au bout de six mois. */
const MAX_AGE = 182 * 86_400_000;

export type Choice = 'granted' | 'denied';

// Si le navigateur interdit le stockage, le choix vaut pour la visite en cours.
let sessionChoice: Choice | null = null;

export function readChoice(): Choice | null {
    if (sessionChoice) return sessionChoice;
    try {
        const [choice, date] = (localStorage.getItem(STORAGE_KEY) ?? '').split(':');
        const fresh = Date.now() - Number(date) < MAX_AGE;
        return fresh && (choice === 'granted' || choice === 'denied') ? choice : null;
    } catch {
        return null;
    }
}

/** Sans choix, l'ancien est oublié et le bandeau revient. */
export function writeChoice(choice: Choice | null): void {
    sessionChoice = choice;
    try {
        if (choice) localStorage.setItem(STORAGE_KEY, `${choice}:${Date.now()}`);
        else localStorage.removeItem(STORAGE_KEY);
    } catch { /* stockage indisponible */ }
}
