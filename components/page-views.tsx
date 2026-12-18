"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { forgetGoogleAnalytics } from "@/lib/counting";
import { track, trackTime } from "@/lib/track";

/** Compte une page vue à chaque changement d'adresse. */
export function PageViews() {
    const pathname = usePathname();
    const search = useSearchParams().toString();
    useEffect(forgetGoogleAnalytics, []);
    useEffect(() => {
        // Le titre est mis à jour juste après la navigation.
        const timer = setTimeout(() => track(), 300);
        return () => clearTimeout(timer);
    }, [pathname, search]);

    // Temps passé : compté seulement quand la page est à l'écran, envoyé quand on la quitte.
    useEffect(() => {
        const path = pathname + (search && `?${search}`);
        let since = document.visibilityState === 'visible' ? performance.now() : null;
        const stop = () => {
            if (since === null) return;
            trackTime(path, Math.round((performance.now() - since) / 1000));
            since = null;
        };
        const onChange = () => {
            if (document.visibilityState === 'hidden') stop();
            else since ??= performance.now();
        };
        document.addEventListener('visibilitychange', onChange);
        window.addEventListener('pagehide', stop);
        window.addEventListener('pageshow', onChange);
        return () => {
            stop();
            document.removeEventListener('visibilitychange', onChange);
            window.removeEventListener('pagehide', stop);
            window.removeEventListener('pageshow', onChange);
        };
    }, [pathname, search]);
    return null;
}

/** Recherche sans résultat : signale ce que les visiteurs cherchent sans le trouver. */
export function TrackEmpty({ query }: { query: string }) {
    useEffect(() => { if (query) track('empty', query); }, [query]);
    return null;
}
