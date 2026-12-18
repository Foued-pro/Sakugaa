"use client";

/** Favoris gardés dans le navigateur, et recopiés sur le compte quand il y en a un. */
import { useSyncExternalStore } from "react";
import { api, loadAccount } from "@/lib/account";
import { MAX_FAVORITES } from "@/lib/account-rules";
import type { ClipCardData } from "@/app/type/sakugabooru";
import { track } from '@/lib/track';

const STORAGE_KEY = 'sakugaa-favorites';
/** Compte auquel cette liste appartient déjà ; absent, elle reste à envoyer. */
const OWNER_KEY = 'sakugaa-favorites-owner';
const EMPTY: ClipCardData[] = [];

let cache: ClipCardData[] | null = null;
let syncing: Promise<void> | null = null;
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

function save(clips: ClipCardData[]) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(clips));
        cache = clips;
    } catch {
        // Stockage plein ou interdit : le cœur reste tel quel plutôt que de mentir.
    }
    notify();
}

async function sync() {
    const account = await loadAccount();
    if (!account) return;
    const waiting = localStorage.getItem(OWNER_KEY) ? EMPTY : read().slice(0, MAX_FAVORITES);
    const { clips } = await (waiting.length
        ? api<{ clips: ClipCardData[] }>('favorites', 'PUT', { clips: waiting })
        : api<{ clips: ClipCardData[] }>('favorites'));
    save(clips);
    localStorage.setItem(OWNER_KEY, account.id);
}
const synced = () => syncing ??= sync().catch(() => { syncing = null; });

/** Favoris modifiés dans un autre onglet. */
function onStorage(event: StorageEvent) {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    cache = null;
    notify();
}

function subscribe(listener: () => void) {
    if (!listeners.size) window.addEventListener('storage', onStorage);
    listeners.add(listener);
    void synced();
    return () => {
        listeners.delete(listener);
        if (!listeners.size) window.removeEventListener('storage', onStorage);
    };
}

const without = (id: number) => read().filter(clip => clip.id !== id);

export async function toggleFavorite({ id, title, animators, score, isVideo, videoSrc, frame, poster, explicit, comparable = false }: ClipCardData) {
    // Relu avant d'écrire : un autre onglet a pu changer la liste entre-temps.
    cache = null;
    const clip = { id, title, animators, score, isVideo, videoSrc, frame, poster, explicit, comparable };
    const removing = read().some(saved => saved.id === id);
    const apply = (remove: boolean) => save(remove ? without(id) : [clip, ...without(id)]);
    apply(removing);
    if (!removing) track('favorite');

    if (!await loadAccount()) {
        localStorage.removeItem(OWNER_KEY);
        return;
    }
    await synced();
    try {
        if (removing) await api(`favorites/${id}`, 'DELETE');
        else await api('favorites', 'PUT', { clips: [clip] });
        apply(removing);
    } catch {
        // Le compte n'a pas suivi : on revient à ce qu'il contient vraiment.
        apply(!removing);
    }
}

/** À la déconnexion : rien ne reste sur un ordinateur partagé. */
export function forgetFavorites() {
    localStorage.removeItem(OWNER_KEY);
    syncing = null;
    save(EMPTY);
}

/** Derniers ajoutés en premier ; null tant que la page vient du serveur. */
export const useFavorites = () => useSyncExternalStore<ClipCardData[] | null>(subscribe, read, () => null);

export const useIsFavorite = (id: number) =>
    useSyncExternalStore(subscribe, () => read().some(clip => clip.id === id), () => false);
