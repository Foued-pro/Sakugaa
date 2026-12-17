"use client";

/** Favoris gardés dans le navigateur : ni compte, ni envoi au serveur. */
import { useSyncExternalStore } from "react";
import type { ClipCardData } from "@/app/type/sakugabooru";

const STORAGE_KEY = 'sakugaa-favorites';
const EMPTY: ClipCardData[] = [];

let cache: ClipCardData[] | null = null;
const listeners = new Set<() => void>();

function read(): ClipCardData[] {
    if (cache) return cache;
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
        cache = Array.isArray(saved) ? saved.filter((clip): clip is ClipCardData => Number.isInteger(clip?.id)) : EMPTY;
    } catch {
        cache = EMPTY;
    }
    return cache;
}

function notify() {
    for (const listener of listeners) listener();
}

/** Favoris modifiés dans un autre onglet. */
function onStorage(event: StorageEvent) {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    cache = null;
    notify();
}

function subscribe(listener: () => void) {
    if (!listeners.size) window.addEventListener('storage', onStorage);
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
        if (!listeners.size) window.removeEventListener('storage', onStorage);
    };
}

export function toggleFavorite({ id, title, animators, score, isVideo, videoSrc, frame, poster, explicit }: ClipCardData) {
    // Relu avant d'écrire : un autre onglet a pu changer la liste entre-temps.
    cache = null;
    const clips = read();
    const next = clips.some(clip => clip.id === id)
        ? clips.filter(clip => clip.id !== id)
        : [{ id, title, animators, score, isVideo, videoSrc, frame, poster, explicit }, ...clips];
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        cache = next;
    } catch {
        // Stockage plein ou interdit : le cœur reste tel quel plutôt que de mentir.
    }
    notify();
}

/** Derniers ajoutés en premier ; null tant que la page vient du serveur. */
export const useFavorites = () => useSyncExternalStore<ClipCardData[] | null>(subscribe, read, () => null);

export const useIsFavorite = (id: number) =>
    useSyncExternalStore(subscribe, () => read().some(clip => clip.id === id), () => false);
