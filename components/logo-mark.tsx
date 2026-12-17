/** Symbole du site : trois pages identiques qui forment un S. Les fichiers sources sont dans `logo/`. */
export function LogoMark({ className }: { className?: string }) {
    return (
        <svg viewBox="11 5 42 54" fill="currentColor" aria-hidden="true" className={className}>
            <path d="M11 21A16 16 0 0 1 27 5H53A16 16 0 0 1 37 21ZM11 24H37A16 16 0 0 1 53 40H27A16 16 0 0 1 11 24ZM11 59A16 16 0 0 1 27 43H53A16 16 0 0 1 37 59Z" />
        </svg>
    )
}
