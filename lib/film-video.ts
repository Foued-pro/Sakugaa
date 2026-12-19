import type { FrameReader } from '@/lib/frame-reader';

/** Images prêtes avant de reprendre après une attente. */
const READY = 6;
/** En pause : images préparées de chaque côté de celle affichée. */
const AFTER = 8;
const BEFORE = 3;

/**
 * Notre lecteur : il a sa propre horloge et montre les images que l'on a sorties nous-mêmes du fichier.
 * Il se pilote comme un élément <video>, pour que les commandes marchent avec l'un ou l'autre.
 */
export class FilmVideo extends EventTarget {
    paused = true;
    seeking = false;
    readonly played = { length: 1 };
    readonly error = null;
    readonly duration: number;

    #film: FrameReader;
    #guided = false;
    #time = 0;
    #since = 0;
    #rate = 1;
    /** Images en retard : l'horloge attend, au lieu d'en sauter. */
    #held = false;
    #asked = -1;
    #drawn = -1;
    #told = -1;
    #request = 0;
    #callbacks = new Map<number, VideoFrameRequestCallback>();
    #lastId = 0;

    constructor(film: FrameReader) {
        super();
        this.#film = film;
        this.duration = film.duration;
    }

    get currentTime() {
        if (this.paused || this.seeking || this.#held) return this.#time;
        return (this.#time + (performance.now() - this.#since) / 1000 * this.#rate) % this.duration;
    }

    set currentTime(time: number) {
        this.#time = Math.min(Math.max(0, time), this.duration - 1e-4);
        this.#since = performance.now();
        this.#asked = -1;
        this.seeking = true;
        this.dispatchEvent(new Event('seeking'));
    }

    get playbackRate() { return this.#rate; }
    set playbackRate(rate: number) {
        if (rate === this.#rate) return;
        this.#mark();
        this.#rate = rate;
    }

    get readyState() {
        const order = this.#film.at(this.currentTime);
        return order === this.#drawn || this.#film.get(order) ? 4 : 1;
    }

    async play() {
        if (!this.paused) return;
        this.#since = performance.now();
        this.paused = false;
        this.dispatchEvent(new Event('play'));
    }

    pause() {
        if (this.paused) return;
        this.#mark();
        this.paused = true;
        this.#held = false;
        this.#asked = -1;
        this.dispatchEvent(new Event('pause'));
    }

    requestVideoFrameCallback(callback: VideoFrameRequestCallback) {
        this.#callbacks.set(++this.#lastId, callback);
        return this.#lastId;
    }

    cancelVideoFrameCallback(id: number) { this.#callbacks.delete(id); }

    /** Images choisies de l'extérieur, par paires : il ne tient plus que l'horloge. Ensuite, l'image en cours est redemandée. */
    guide(guided: boolean) {
        this.#guided = guided;
        this.#asked = this.#drawn = -1;
    }

    /** Commence à montrer les images ; renvoie de quoi arrêter. */
    attach(draw: (image: ImageBitmap) => void): () => void {
        const update = () => {
            this.#request = requestAnimationFrame(update);
            this.#update(draw);
        };
        this.#request = requestAnimationFrame(update);
        return () => cancelAnimationFrame(this.#request);
    }

    #mark() {
        this.#time = this.currentTime;
        this.#since = performance.now();
    }

    #arrived() {
        if (!this.seeking) return;
        this.#since = performance.now();
        this.seeking = false;
        this.dispatchEvent(new Event('seeked'));
    }

    /** Prévient les commandes qu'une autre image est à l'écran. */
    #tell(order: number) {
        if (order === this.#told) return;
        this.#told = order;
        const callbacks = [...this.#callbacks.values()];
        this.#callbacks.clear();
        for (const callback of callbacks) callback(performance.now(), { mediaTime: this.#film.start(order) } as VideoFrameCallbackMetadata);
    }

    #update(draw: (image: ImageBitmap) => void) {
        const film = this.#film;
        const order = film.at(this.currentTime);
        if (this.#guided) {
            this.#arrived();
            return this.#tell(order);
        }

        if (this.paused || this.seeking) {
            if (order !== this.#asked) {
                this.#asked = order;
                const around = [...Array.from({ length: AFTER + 1 }, (_, i) => order + i), ...Array.from({ length: BEFORE }, (_, i) => order - i - 1)];
                film.want(around.filter(wanted => wanted >= 0 && wanted < film.count));
            }
        } else {
            // La fin enchaîne sur le début.
            const next = Array.from({ length: Math.min(film.ahead, film.count) }, (_, i) => (order + i) % film.count);
            film.want(next);
            const missing = next.findIndex(wanted => !film.get(wanted));
            const held = this.#held ? missing >= 0 && missing < READY : missing === 0;
            if (held !== this.#held) {
                this.#mark();
                this.#held = held;
            }
        }

        const image = film.get(order);
        if (!image) return;
        if (order !== this.#drawn) {
            this.#drawn = order;
            this.#told = -1;
            draw(image);
        }
        this.#arrived();
        this.#tell(order);
        if (this.paused) this.dispatchEvent(new Event('canplay'));
    }
}
