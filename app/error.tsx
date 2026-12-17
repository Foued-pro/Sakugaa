"use client";

import Link from "next/link";
import { startTransition } from "react";
import { useRouter } from "next/navigation";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
    const router = useRouter();
    const retry = () => startTransition(() => { router.refresh(); reset(); });

    return (
        <main className="min-h-[80vh] bg-white flex flex-col items-center justify-center text-center px-6 pt-24">
            <h1 className="text-4xl font-bold tracking-tight text-[#1a1a1a]">The clips could not be loaded</h1>
            <p className="text-gray-500 mt-4 mb-8 max-w-md">Sakugabooru, which hosts the archive, is not responding right now. Try again in a moment.</p>
            <div className="flex gap-3">
                <button type="button" onClick={retry} className="px-7 py-3.5 rounded-full bg-[#1a1a1a] text-white text-sm font-medium hover:bg-black transition-colors">Try again</button>
                <Link href="/" className="px-7 py-3.5 rounded-full border border-gray-200 text-sm font-medium text-gray-700 hover:border-gray-400 transition-colors">Home</Link>
            </div>
        </main>
    );
}
