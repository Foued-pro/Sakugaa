"use client";

import { useSyncExternalStore } from "react";
import { isCounted, onCountedChange, setCounted } from "@/lib/counting";

/** Refuser d'être compté dans les statistiques, ou revenir sur ce choix. */
export function CountingSwitch() {
    const counted = useSyncExternalStore(onCountedChange, isCounted, () => true);
    return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button
                type="button"
                onClick={() => setCounted(!counted)}
                className="btn-smooth h-10 px-5 rounded-full border border-border bg-surface-muted text-sm font-medium text-foreground hover:bg-white/10"
            >
                {counted ? "Don't count my visits" : 'Count my visits again'}
            </button>
            <span role="status" className="text-sm text-muted-foreground">{!counted && 'Done, this browser is no longer counted.'}</span>
        </div>
    );
}
