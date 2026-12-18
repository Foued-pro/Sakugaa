/**
 * Raison d'une page en erreur. Next la garde pour lui et répond un simple 500 : instrumentation.ts
 * la range ici, et worker.ts la reprend pour les statistiques. La clé est le contexte de la requête,
 * le même objet des deux côtés.
 */
const shared = globalThis as { sakugaaErrors?: WeakMap<object, string> };
const errors = () => shared.sakugaaErrors ??= new WeakMap();

export const keepError = (context: object, reason: string) => { errors().set(context, reason); };
export const errorNote = (context: object) => errors().get(context) ?? '';
