/**
 * Grille aérée : une grande carte et deux petites, puis une rangée de trois. La
 * grande carte change de côté d'un groupe à l'autre. Le motif tombe juste avec
 * un nombre de cartes multiple de 6.
 */
export const CARD_GRID = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6 lg:gap-8';

const LARGE = 'aspect-video sm:col-span-2 lg:row-span-2 lg:aspect-auto';

export function cardLayout(index: number): { large: boolean; className?: string } {
    const position = index % 12;
    // Second groupe : une petite carte passe devant, la grande se retrouve à droite.
    const large = position === 0 || position === 7;
    return large ? { large, className: LARGE } : { large };
}
