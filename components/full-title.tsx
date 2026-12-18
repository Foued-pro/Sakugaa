import { fullTitle } from '@/lib/pretty-tag';

/** Titre complet, en petit sous le nom court d'un anime. */
export function FullTitle({ tag }: { tag: string }) {
    const title = fullTitle(tag);
    return title && <p className="mt-3 max-w-2xl text-sm text-muted-foreground">{title}</p>;
}
