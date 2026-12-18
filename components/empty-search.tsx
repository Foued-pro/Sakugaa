"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { betterSearch, loadTagIndex, searchQuery } from "@/lib/tag-index";
import { track, trackSearch } from "@/lib/track";

/**
 * Recherche sans résultat. Une adresse écrite à la main ou un vieux lien (« ?search=attack_on_titan »)
 * ne passe pas par la barre de recherche : on essaie de la comprendre, sinon on la signale aux statistiques.
 */
export function EmptySearch({ query }: { query: string }) {
    const router = useRouter();
    useEffect(() => {
        if (!query) return;
        let left = false;
        void loadTagIndex().then(index => {
            if (left) return;
            const found = betterSearch(index, query);
            if (found) {
                trackSearch(query, found.tags);
                router.replace(`/animations?${searchQuery('search', found)}`);
            }
            else track('empty', query);
        });
        return () => { left = true; };
    }, [query, router]);
    return null;
}
