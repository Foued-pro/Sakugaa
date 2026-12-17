"use client";

import { use, useEffect, useState } from "react";

/** Les miniatures sont petites : au-delà, la page s'affiche quand même. */
const MAX_WAIT_MS = 800;
const loads = new Map<string, Promise<unknown>>();
let browsing = false;

function load(src: string): Promise<unknown> {
    let promise = loads.get(src);
    if (!promise) {
        const image = new Image();
        image.src = src;
        // L'image est gardée en mémoire : elle s'affichera sans délai sur la carte.
        promise = Promise.race([
            image.decode().then(() => image, () => {}),
            new Promise(resolve => setTimeout(resolve, MAX_WAIT_MS)),
        ]);
        loads.set(src, promise);
    }
    return promise;
}

const groups = new Map<string, Promise<unknown>>();
function loadAll(sources: string[]): Promise<unknown> {
    const key = sources.join('|');
    let promise = groups.get(key);
    if (!promise) groups.set(key, promise = Promise.all(sources.map(load)));
    return promise;
}

/**
 * Quand on change de page, garde la page actuelle à l'écran jusqu'à ce que les
 * images de la suivante soient prêtes. Sans effet à l'ouverture du site.
 */
export function ImagesReady({ sources }: { sources: string[] }) {
    const [wait] = useState(() => browsing);
    if (wait) use(loadAll(sources));
    return null;
}

/** Placé dans le gabarit : signale que le visiteur navigue désormais dans le site. */
export function BrowsingStarted() {
    useEffect(() => { browsing = true; }, []);
    return null;
}
