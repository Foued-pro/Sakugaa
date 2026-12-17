/** Nombre de pages vues depuis l'arrivée sur le site (sans rechargement). */
let visits = 0;
export const recordVisit = () => { visits++; };
export const canGoBack = () => visits > 1;
