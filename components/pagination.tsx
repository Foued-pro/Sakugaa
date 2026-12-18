import { HoverLink } from "@/components/hover-link";
import { PendingLabel } from "@/components/link-pending";
import { ArrowLeft, ArrowRight } from "lucide-react";

const BUTTON = 'group btn-smooth inline-flex items-center gap-1.5 h-10 px-5 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/30 hover:bg-white/[0.06]';

const NUMBER = 'btn-smooth inline-flex items-center justify-center h-10 min-w-10 px-3 rounded-full text-sm font-medium tabular-nums border border-border bg-surface-muted text-foreground hover:border-white/30 hover:bg-white/[0.06]';

const CURRENT = 'inline-flex items-center justify-center h-10 min-w-10 px-3 rounded-full text-sm font-semibold tabular-nums border border-white bg-white text-black';

/** 1 … 4 5 [6] 7 8 … 55 */
function pageNumbers(page: number, last: number): (number | null)[] {
    const shown = new Set([1, last, page - 2, page - 1, page, page + 1, page + 2].filter(n => n >= 1 && n <= last));
    const sorted = [...shown].sort((a, b) => a - b);
    return sorted.flatMap((n, i) => (i > 0 && n - sorted[i - 1]! > 1 ? [null, n] : [n]));
}

/** `last` : nombre de pages quand on le connaît, pour afficher les numéros. */
export function Pagination({ page, hasNext, href, last }: { page: number; hasNext: boolean; href: (page: number) => string; last?: number | undefined }) {
    if (page === 1 && !hasNext) return null;
    return (
        <nav aria-label="Pagination" className="mt-16 flex flex-wrap items-center justify-center gap-2">
            {page > 1 && (
                <HoverLink href={href(page - 1)} rel="prev" className={BUTTON}>
                    <PendingLabel>
                        <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-0.5" aria-hidden="true" /> Previous
                    </PendingLabel>
                </HoverLink>
            )}
            {last && last > 1 ? (
                pageNumbers(page, last).map((n, i) => n === null
                    ? <span key={`gap-${i}`} className="px-1 text-muted-foreground" aria-hidden="true">…</span>
                    : n === page
                        ? <span key={n} aria-current="page" className={CURRENT}>{n}</span>
                        : <HoverLink key={n} href={href(n)} className={NUMBER} aria-label={`Page ${n}`}><PendingLabel>{n}</PendingLabel></HoverLink>)
            ) : (
                <span className="px-3 text-sm font-medium text-muted-foreground">Page {page}</span>
            )}
            {hasNext && (
                <HoverLink href={href(page + 1)} rel="next" className={BUTTON}>
                    <PendingLabel>
                        Next <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
                    </PendingLabel>
                </HoverLink>
            )}
        </nav>
    );
}
