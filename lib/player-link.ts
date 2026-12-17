/** Moment précis d'un clip, transmis par l'adresse de la page. Les temps sont en secondes. */
export interface PlayerStart {
    time?: number;
    loop?: { from: number; to: number };
    /** Cadence, seulement si elle diffère de celle de l'anime. */
    fps?: number;
}

/** Lecteur principal de la page : le bouton de partage lui demande l'image affichée. */
export const pagePlayer: { read: (() => PlayerStart) | null } = { read: null };

type Query = Record<string, string | string[] | undefined>;

const TIME = /^\d{1,5}(\.\d{1,3})?$/;

function number(value: string | string[] | undefined): number | undefined {
    return typeof value === 'string' && TIME.test(value) ? Number(value) : undefined;
}

export function readPlayerStart(query: Query): PlayerStart {
    const time = number(query.t);
    const fps = number(query.fps);
    const [from, to] = typeof query.loop === 'string' ? query.loop.split('-').map(number) : [];
    return {
        ...(time !== undefined && { time }),
        ...(from !== undefined && to !== undefined && from < to && { loop: { from, to } }),
        ...(fps !== undefined && fps >= 10 && fps <= 120 && { fps }),
    };
}

export function playerLink(clipId: number, { time, loop, fps }: PlayerStart): string {
    const query = [
        time !== undefined && `t=${time.toFixed(3)}`,
        loop && `loop=${loop.from.toFixed(3)}-${loop.to.toFixed(3)}`,
        fps && `fps=${fps.toFixed(3)}`,
    ].filter(Boolean);
    return `/clips/${clipId}${query.length ? `?${query.join('&')}` : ''}`;
}
