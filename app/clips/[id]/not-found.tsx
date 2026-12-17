import Link from 'next/link';

export default function ClipNotFound() {
    return (
        <main className="min-h-[80vh] bg-background text-foreground flex flex-col items-center justify-center text-center px-6 pt-24">
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-foreground">This clip does not exist</h1>
            <p className="text-muted-foreground mt-4 mb-8">The clip may have been removed, or the link is wrong.</p>
            <Link href="/animations" prefetch={false} className="btn-smooth px-7 py-3.5 rounded-full border border-white/15 bg-[#23232C] text-foreground text-sm font-semibold hover:bg-[#2E2E3A] hover:border-white/30">
                Browse clips
            </Link>
        </main>
    );
}
