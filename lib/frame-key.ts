/** À changer quand les réglages d'extraction changent, pour refaire les images. */
const VERSION = 3;
const TIME = /^\d{1,5}(\.\d{1,3})?$/;

/** Adresse d'une image dans le cache, commune au Worker (worker.ts) et aux pages. */
export const frameKey = (file: string, time?: string) =>
    `https://sakugaa.com/api/frame/${file.toLowerCase()}?v=${VERSION}${time ? `&t=${time}` : ''}`;

/** Instant demandé par « ?t= », toujours écrit de la même façon. */
export function frameTime(url: URL): string | undefined {
    const asked = url.searchParams.get('t');
    return asked && TIME.test(asked) ? Number(asked).toFixed(3) : undefined;
}
