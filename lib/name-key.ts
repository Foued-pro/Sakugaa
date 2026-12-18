/**
 * Forme de comparaison d'un nom : « JoJo's Bizarre Adventure », « jojos_bizarre_adventure »
 * et « Hunter × Hunter » ou « hunter_x_hunter » donnent la même chose, accents compris.
 */
export function nameKey(text: string): string {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFKC').toLowerCase()
        .replace(/['’`´]/g, '')
        .replace(/×/g, ' x ')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
}
