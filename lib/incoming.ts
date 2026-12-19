import { indexRegion } from '@/lib/mp4-window';

/** Plus de morceaux à la fois n'accélère plus rien (mesuré), moins laisse la connexion au repos. */
const AT_ONCE = 4;
const PART = 4 * 1024 * 1024;
/** Assez pour connaître la place de l'index. */
const HEAD = 4096;
const TRIES = 3;
const RETRY_MS = 600;

type Bytes = Uint8Array<ArrayBuffer>;

/** Un fichier en cours de téléchargement, lisible avant la fin. */
export interface Incoming {
    file: Bytes;
    /** Attend que cette partie du fichier soit arrivée. */
    ready: (start: number, end: number) => Promise<void>;
    /** Attend l'index de la vidéo, souvent rangé à la fin du fichier. */
    index: () => Promise<void>;
    complete: Promise<void>;
}

/**
 * Télécharge une vidéo en plusieurs morceaux à la fois, en commençant par son index.
 * Passe par notre serveur : le navigateur interdit de lire les images d'un autre site.
 */
export async function receive(src: string, maxBytes: number, signal: AbortSignal, onBytes: (received: number, size: number) => void, atOnce = AT_ONCE): Promise<Incoming> {
    const failed = new AbortController();
    const stop = AbortSignal.any([signal, failed.signal]);

    let file: Bytes | undefined;
    const counts: number[] = [];
    /** Ceux qui attendent le début d'un morceau, sans avoir besoin de sa fin. */
    let waiting: { part: number; bytes: number; resolve: () => void }[] = [];
    const open = async (part: number) => {
        // Une adresse par morceau : le navigateur fait attendre les demandes d'une même adresse.
        const start = part * PART;
        const response = await fetch(`/api/download?${new URLSearchParams({ url: src, part: `${start}-${start + PART - 1}` })}`, { signal: stop });
        const size = Number(response.headers.get('x-file-size'));
        if (!response.ok || !response.body || !size || size > maxBytes) {
            await response.body?.cancel();
            throw new Error('Vidéo indisponible');
        }
        file ??= new Uint8Array(size);
        return { file, reader: response.body.getReader(), at: start, end: Math.min(start + PART, size) };
    };
    type Reading = Awaited<ReturnType<typeof open>>;
    /** Lit la suite d'un morceau ; false quand il est complet. */
    const advance = async (reading: Reading, part: number) => {
        const { done, value } = await reading.reader.read();
        if (done) {
            if (reading.at !== reading.end) throw new Error('Morceau incomplet');
            return false;
        }
        reading.file.set(value, reading.at);
        reading.at += value.byteLength;
        counts[part] = reading.at - part * PART;
        if (waiting.length) {
            const arrived = waiting.filter(wait => wait.part === part && wait.bytes <= counts[part]!);
            waiting = waiting.filter(wait => !arrived.includes(wait));
            for (const { resolve } of arrived) resolve();
        }
        onBytes(counts.reduce((sum, count) => sum + (count || 0), 0), reading.file.byteLength);
        return true;
    };
    const retry = async <T>(action: () => Promise<T>): Promise<T> => {
        for (let tried = 1; ; tried++) {
            try {
                return await action();
            } catch (error) {
                if (stop.aborted || tried === TRIES) throw error;
                await new Promise(resolve => setTimeout(resolve, RETRY_MS * tried));
            }
        }
    };
    const fetchPart = (part: number, opened?: Reading) => retry(async () => {
        const reading = opened ?? await open(part);
        opened = undefined;
        while (await advance(reading, part));
    });

    // Les premiers octets donnent la taille et la place de l'index : les autres morceaux partent aussitôt.
    const first = await retry(async () => {
        const reading = await open(0);
        while (reading.at < HEAD && await advance(reading, 0));
        return reading;
    });
    const size = first.file.byteLength;
    const region = indexRegion(first.file.slice(0, first.at), size);
    const total = Math.ceil(size / PART);
    const rest = Array.from({ length: total - 1 }, (_, i) => i + 1);
    const inIndex = (part: number) => region !== null && (part + 1) * PART > region.start && part * PART < region.end;
    // L'index d'abord, puis la vidéo dans l'ordre.
    const order = [...rest.filter(inIndex), ...rest.filter(part => !inIndex(part))];

    const arrivals = Array.from({ length: total }, () => {
        let resolve = () => {};
        let reject = (_: unknown) => {};
        const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
        // Un morceau que personne n'attend ne doit pas signaler d'erreur dans la page.
        promise.catch(() => undefined);
        return { promise, resolve, reject };
    });
    const run = async (opened?: Reading) => {
        if (opened) {
            await fetchPart(0, opened);
            arrivals[0]!.resolve();
        }
        for (let part = order.shift(); part !== undefined; part = order.shift()) {
            await fetchPart(part);
            arrivals[part]!.resolve();
        }
    };
    const complete = Promise.all(Array.from({ length: atOnce }, (_, i) => run(i ? undefined : first))).then(() => undefined, (error: unknown) => {
        failed.abort();
        for (const { reject } of arrivals) reject(error);
        throw error;
    });
    complete.catch(() => undefined);

    const ready = async (start: number, end: number) => {
        for (let part = Math.floor(start / PART); part * PART < Math.min(end, size); part++) {
            const bytes = Math.min(end, size, (part + 1) * PART) - part * PART;
            if ((counts[part] ?? 0) >= bytes) continue;
            await Promise.race([arrivals[part]!.promise, new Promise<void>(resolve => { waiting.push({ part, bytes, resolve }); })]);
        }
    };
    return { file: first.file, ready, index: () => region ? ready(region.start, region.end) : complete, complete };
}
