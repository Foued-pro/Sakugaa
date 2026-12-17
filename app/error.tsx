"use client";

import Link from "next/link";
import { startTransition } from "react";
import { useRouter } from "next/navigation";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
    const router = useRouter();
    const retry = () => startTransition(() => { router.refresh(); reset(); });

    return (
        <main className="min-h-[80vh] bg-background text-foreground flex flex-col items-center justify-center text-center px-6 pt-24">
            <h1 className="text-4xl font-bold tracking-tight text-foreground">The clips could not be loaded</h1>
            <p className="text-muted-foreground mt-4 mb-8 max-w-md">Sakugabooru, which hosts the archive, is not responding right now. Try again in a moment.</p>
            <div className="flex gap-3">
                <button type="button" onClick={retry} className="btn-smooth px-7 py-3.5 rounded-full border border-white/15 bg-[#23232C] text-foreground text-sm font-semibold hover:bg-[#2E2E3A] hover:border-white/30">Try again</button>
                <Link href="/" className="btn-smooth px-7 py-3.5 rounded-full border border-border bg-card text-sm font-medium text-foreground hover:border-white/35">Home</Link>
            </div>
        </main>
    );
}
