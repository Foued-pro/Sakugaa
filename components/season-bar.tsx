import Link from 'next/link';
import { PendingLabel } from '@/components/link-pending';
import { currentPart, familyOf, seasonNumber, type AnimeParts } from '@/lib/anime-parts';
import data from '@/public/anime-parts.json';

const CHIP = 'btn-smooth shrink-0 whitespace-nowrap text-xs px-3.5 py-1.5 rounded-full font-medium border';

/** L'anime a-t-il des saisons à choisir ? */
export const hasSeasons = (tag: string) => !!familyOf(data as unknown as AnimeParts, tag)?.parts.some(seasonNumber);

/** Boutons pour passer d'une saison ou d'un film à l'autre, quand l'anime en a plusieurs. */
export function SeasonBar({ tag, tags, href }: {
    /** Anime affiché, et les étiquettes cherchées avec lui. */
    tag: string;
    tags: string[];
    /** Adresse d'une partie : « chainsaw_man_reze-hen » ou « my_hero_academia season:2 ». */
    href: (query: string) => string;
}) {
    const family = familyOf(data as unknown as AnimeParts, tag);
    if (!family) return null;
    const current = currentPart(family, tag, tags);
    const choices = [[family.root, 'All'] as const, ...family.parts.map(([query, label]) => [query, label] as const)];
    return (
        <nav aria-label="Seasons and movies" className="sm:flex items-start gap-4">
            <p className="w-16 shrink-0 mb-2 sm:mb-0 sm:pt-1 text-sm text-muted-foreground">{family.parts.some(seasonNumber) ? 'Season' : 'Title'}</p>
            {/* Sur mobile, une seule ligne qui défile. */}
            <div className="flex gap-2 overflow-x-auto sm:flex-wrap -mx-5 px-5 sm:mx-0 sm:px-0 [scrollbar-width:none]">
                {choices.map(([query, label]) => (
                    <Link
                        key={query}
                        href={href(query)}
                        prefetch={false}
                        scroll={false}
                        aria-current={query === current ? 'true' : undefined}
                        className={`${CHIP} ${query === current ? 'bg-white text-black border-white' : 'bg-card text-muted-foreground border-border hover:border-white/30 hover:text-foreground'}`}
                    >
                        <PendingLabel>{label}</PendingLabel>
                    </Link>
                ))}
            </div>
        </nav>
    );
}
