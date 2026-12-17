"use client";

import { useSyncExternalStore } from "react";

export interface Account {
    id: string;
    /** Null tant que le pseudo n'est pas choisi. */
    name: string | null;
    /** Adresse de la photo choisie. */
    avatar: string | null;
    admin: boolean;
    /** Réponses et mentions pas encore lues. */
    unread: number;
}

export class ApiError extends Error {}

export async function api<T = unknown>(path: string, method = 'GET', body?: unknown): Promise<T> {
    const response = await fetch(`/api/${path}`, {
        method,
        ...(body !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    const data = await response.json().catch(() => ({})) as T & { error?: string };
    if (!response.ok) throw new ApiError(data.error ?? 'server');
    return data;
}

export const errorCode = (error: unknown) => error instanceof ApiError ? error.message : 'network';

/** Lien complet, pas une navigation interne : il part chez Google puis revient sur « next ». */
export const signInUrl = (next: string) => `/api/auth/google?next=${encodeURIComponent(next)}`;

let account: Account | null | undefined;
let loading: Promise<Account | null> | null = null;
const listeners = new Set<() => void>();

export function setAccount(next: Account | null) {
    account = next;
    loading = Promise.resolve(next);
    for (const listener of listeners) listener();
}

/** Compte connecté. Sans le cookie témoin, aucun appel au serveur. */
export function loadAccount(): Promise<Account | null> {
    return loading ??= (document.cookie.split('; ').includes('signed_in=1')
        ? api<{ user: Account | null }>('me').then(({ user }) => user).catch(() => null)
        : Promise.resolve(null)
    ).then(user => {
        setAccount(user);
        return user;
    });
}

export async function markNotificationsSeen() {
    await api('notifications/seen', 'POST').catch(() => undefined);
    if (account) setAccount({ ...account, unread: 0 });
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    void loadAccount();
    return () => { listeners.delete(listener); };
}

/** undefined pendant le chargement, null sans compte. */
export const useAccount = () => useSyncExternalStore<Account | null | undefined>(subscribe, () => account, () => undefined);
