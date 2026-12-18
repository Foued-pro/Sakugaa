import { parseAndValidateFlightRouterState } from 'next/dist/server/app-render/parse-and-validate-flight-router-state';

/** Position du visiteur dans le site, envoyée par Next pendant la navigation. */
export const ROUTER_STATE = 'next-router-state-tree';

/**
 * Ce qui cloche dans cet en-tête, ou vide s'il est lisible. Début et fin du texte suffisent à voir
 * s'il est coupé ou mal écrit. Les navigateurs actuels envoient tous « sec-fetch-mode », peu de robots le font.
 */
export function damagedState(headers: Headers): string {
    const state = headers.get(ROUTER_STATE);
    if (state === null) return '';
    try {
        parseAndValidateFlightRouterState(state);
        return '';
    } catch {
        const text = state.length > 120 ? `${state.slice(0, 80)} … ${state.slice(-35)}` : state;
        return `damaged router state (${headers.has('sec-fetch-mode') ? 'browser' : 'not a browser'}, ${state.length} chars): ${text || 'empty'}`;
    }
}
