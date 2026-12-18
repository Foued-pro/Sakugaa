/** Règles communes au navigateur et au serveur ; seul le serveur fait foi. */
export const COMMENT_MAX = 1000;
export const MAX_FAVORITES = 1000;
/** Côté de la photo de profil, en pixels, et poids maximal. */
export const AVATAR_SIZE = 160;
export const AVATAR_MAX_BYTES = 40_000;
export const REPORT_REASONS = { spam: 'Spam', harassment: 'Harassment or hate', illegal: 'Illegal content', other: 'Something else' } as const;
export type ReportReason = keyof typeof REPORT_REASONS;

/** Adresse d'une page du site : ni « // », ni espace ou tabulation, que le navigateur ignore et qui mèneraient ailleurs. */
export const LOCAL_PATH = /^\/(?![/\\])[^\\\s]*$/;

/** Lettres sans accent, chiffres et « _ » : aucun sosie possible avec un autre alphabet. */
export const NAME_PATTERN = '[A-Za-z0-9_]{3,20}';
const VALID_NAME = new RegExp(`^${NAME_PATTERN}$`);
const RESERVED = /admin|moderat|sakugaa|official|support|staff|^system$|^deleted$/i;

export function parseName(value: unknown): string | null {
    return typeof value === 'string' && VALID_NAME.test(value) && !RESERVED.test(value) ? value : null;
}

/** « @pseudo » en début de texte ou après autre chose qu'une lettre, donc pas dans une adresse e-mail. */
export const MENTION = /((?:^|[^\w@.])@[A-Za-z0-9_]{3,20}\b)/;
const MAX_MENTIONS = 5;

export const mentions = (text: string) =>
    [...new Set(text.split(MENTION).filter((_, i) => i % 2).map(part => part.slice(part.indexOf('@') + 1).toLowerCase()))].slice(0, MAX_MENTIONS);

/** Caractères invisibles, de contrôle, ou qui inversent le sens de lecture. Le retour à la ligne est gardé. */
const HIDDEN = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F​‎‏‪-‮⁠-⁩﻿]/g;

export function parseComment(value: unknown): string | null {
    if (typeof value !== 'string' || value.length > COMMENT_MAX * 2) return null;
    const text = value.replace(/\r\n?/g, '\n').replace(HIDDEN, '').replace(/\n{3,}/g, '\n\n').trim();
    return text && text.length <= COMMENT_MAX ? text : null;
}
