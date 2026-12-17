import type { ReactNode } from "react";

export const legalLink = "text-[#7c3aed] underline hover:text-[#1a1a1a] transition-colors";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
    return (
        <main className="min-h-screen bg-white pt-32 pb-24 px-6 md:px-12">
            <div className="max-w-3xl mx-auto">
                <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[#1a1a1a]">{title}</h1>
                <p className="mt-4 text-sm text-gray-500">Last updated: {updated}</p>
                <div className="mt-12 space-y-10">{children}</div>
            </div>
        </main>
    );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section>
            <h2 className="text-xl font-bold text-[#1a1a1a]">{title}</h2>
            <div className="mt-3 space-y-3 text-gray-600 leading-relaxed">{children}</div>
        </section>
    );
}
