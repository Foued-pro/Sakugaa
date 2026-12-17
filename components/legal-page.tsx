import type { ReactNode } from "react";

export const legalLink = "text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white transition-colors";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
    return (
        <main className="min-h-screen bg-background text-foreground pt-32 pb-24 px-5 md:px-10">
            <div className="max-w-3xl mx-auto">
                <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-foreground">{title}</h1>
                <p className="mt-4 text-sm text-muted-foreground">Last updated: {updated}</p>
                <div className="mt-12 space-y-10">{children}</div>
            </div>
        </main>
    );
}

export function LegalSection({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
    return (
        <section id={id} className="scroll-mt-28">
            <h2 className="text-xl font-bold text-foreground">{title}</h2>
            <div className="mt-3 space-y-3 text-muted-foreground leading-relaxed">{children}</div>
        </section>
    );
}
