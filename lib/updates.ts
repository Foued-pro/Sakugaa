/**
 * Nouveautés montrées aux visiteurs (page /updates), de la plus récente à la plus ancienne.
 * Seulement ce qu'ils peuvent voir ou utiliser. Pour en ajouter une : une ligne sous la bonne date.
 */
export interface Update {
    title: string;
    text: string;
    /** Page où l'essayer. */
    link?: { href: string; label: string };
}

export const UPDATES: { date: string; items: Update[] }[] = [
    {
        date: '2026-12-18',
        items: [
            {
                title: 'Spot the clips you can compare',
                text: 'Clips with a drawing version now have a Compare label on their card, so you can see them before opening.',
            },
            {
                title: 'Pick a season or a movie',
                text: 'Many anime now have buttons to see only one season or one movie. You can also type it in the search, like “attack on titan s2”, and the seasons show up in the suggestions as you type.',
                link: { href: '/anime/my-hero-academia-series', label: 'Try it with My Hero Academia' },
            },
            {
                title: 'Typos are fine',
                text: 'If you misspell a name, the search finds what you meant and tells you what it is showing. It also knows more short names, like JJK or MHA, and the name of an anime brings up the whole series, movies included.',
            },
            {
                title: 'Search understands more names',
                text: 'Attack on Titan, AoT or 进击的巨人 all lead to Shingeki no Kyojin. You can also type an animator and an anime together.',
                link: { href: '/animations?search=hiroyuki_yamashita+naruto', label: 'Try Hiroyuki Yamashita + Naruto' },
            },
            {
                title: 'A page for every anime',
                text: 'Each anime now has its own page with all its clips, sorted by best or newest. The Anime and Animators pages show who is popular this week or this month.',
                link: { href: '/anime', label: 'See popular anime' },
            },
            {
                title: 'Search filters',
                text: 'Suggestions show how many clips each tag has. Click a tag to exclude it, or use Drawings only to see key animation and layouts.',
                link: { href: '/animations?search=production_materials', label: 'See drawings only' },
            },
            {
                title: 'Faster thumbnails',
                text: 'Cards show a picture right away, then a sharper one takes its place.',
            },
        ],
    },
    {
        date: '2026-12-17',
        items: [
            {
                title: 'Compare drawings and final cut',
                text: 'When the key animation of a cut is available, both videos are lined up automatically and play together.',
                link: { href: '/clips/324086?compare=1', label: 'Open a comparison' },
            },
            {
                title: 'Frame by frame player',
                text: 'Step through a clip one frame at a time, slow it down, loop a part, or share a link to an exact frame.',
            },
            {
                title: 'Favorites, accounts and comments',
                text: 'Save clips with the heart, no account needed. With an account, your favorites follow you on every device and you can comment and reply.',
                link: { href: '/favorites', label: 'Open favorites' },
            },
            {
                title: 'New design',
                text: 'A darker look, bigger cards and a layout that works better on phones.',
            },
        ],
    },
];
