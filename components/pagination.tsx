import { HoverLink } from "@/components/hover-link";
import { PendingLabel } from "@/components/link-pending";
import { ArrowLeft, ArrowRight } from "lucide-react";

const BUTTON = 'group btn-smooth inline-flex items-center gap-1.5 h-10 px-5 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/30 hover:bg-white/[0.06]';

export function Pagination({ page, hasNext, href }: { page: number; hasNext: boolean; href: (page: number) => string }) {
    if (page === 1 && !hasNext) return null;
    return (
        <nav aria-label="Pagination" className="mt-16 flex items-center justify-center gap-2">
            {page > 1 && (
                <HoverLink href={href(page - 1)} rel="prev" className={BUTTON}>
                    <PendingLabel>
                        <ArrowLeft className="w-4 h-4 transition-transform duration-200 group-hover:-translate-x-0.5" aria-hidden="true" /> Previous
                    </PendingLabel>
                </HoverLink>
            )}
            <span className="px-3 text-sm font-medium text-muted-foreground">Page {page}</span>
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
