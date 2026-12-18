const KOFI = "https://ko-fi.com/foufouadi";

/** Tasse dessinée ici : le bouton officiel de Ko-fi chargerait du code extérieur chez les visiteurs. */
function Cup({ className }: { className: string }) {
    return (
        <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
            <g stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="opacity-40 transition duration-500 group-hover:-translate-y-1 group-hover:opacity-90 motion-reduce:transform-none">
                <path d="M16 11c-2-2 2-4 0-6" />
                <path d="M25 11c-2-2 2-4 0-6" />
            </g>
            <path d="M35 21h2.5a5.5 5.5 0 0 1 0 11H34" stroke="currentColor" strokeWidth="3.5" />
            <path d="M6 18.5A2.5 2.5 0 0 1 8.5 16h24a2.5 2.5 0 0 1 2.5 2.5V32a9 9 0 0 1-9 9H15a9 9 0 0 1-9-9Z" fill="currentColor" />
            <path d="M20.5 35.5c-4.5-3-7.5-5.6-7.5-9a4 4 0 0 1 7.5-2 4 4 0 0 1 7.5 2c0 3.4-3 6-7.5 9Z" fill="#ff5a16" className="origin-[20.5px_28px] transition-transform duration-300 group-hover:scale-[1.15] motion-reduce:transform-none" />
        </svg>
    );
}

/** Carte cliquable en entier, à la fin de la page About. */
export function KofiCard() {
    return (
        <a
            href={KOFI}
            target="_blank"
            rel="noopener noreferrer"
            className="group mt-12 flex max-w-2xl flex-col gap-5 rounded-2xl border border-border bg-card p-5 transition-colors hover:border-white/25 sm:flex-row sm:items-center sm:p-6"
        >
            <span className="flex min-w-0 flex-1 items-center gap-4 sm:gap-5">
                <Cup className="h-14 w-14 shrink-0 text-white" />
                <span className="min-w-0">
                    <span className="block text-lg font-bold text-foreground">Buy me a coffee</span>
                    <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">I&apos;m a student and I pay for the server myself. If you like the site, €5 covers about a month.</span>
                </span>
            </span>
            <span className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-white px-6 text-sm font-semibold text-black transition-colors group-hover:bg-white/90">Open Ko-fi</span>
        </a>
    );
}

/** Petit lien du bas de page. */
export function KofiLink() {
    return (
        <a href={KOFI} target="_blank" rel="noopener noreferrer" className="group inline-flex items-center gap-1.5 text-foreground transition-colors hover:text-white">
            <Cup className="-mt-1 h-5 w-5" />
            Buy me a coffee
        </a>
    );
}
