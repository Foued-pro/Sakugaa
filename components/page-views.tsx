"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { track } from "@/lib/track";

/** Compte une page vue à chaque changement d'adresse. */
export function PageViews() {
    const pathname = usePathname();
    const search = useSearchParams().toString();
    useEffect(() => {
        // Le titre est mis à jour juste après la navigation.
        const timer = setTimeout(() => track(), 300);
        return () => clearTimeout(timer);
    }, [pathname, search]);
    return null;
}

/** Recherche sans résultat : signale ce que les visiteurs cherchent sans le trouver. */
export function TrackEmpty({ query }: { query: string }) {
    useEffect(() => { if (query) track('empty', query); }, [query]);
    return null;
}
