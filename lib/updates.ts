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
        date: '2026-12-19',
        items: [
            {
                title: 'Drawings follow the animation more closely',
                text: 'When you compare a clip with its drawings, each drawing now changes much closer to the moment the animation does, and stays on screen as long as it should. It still gets some frames wrong. If you see one, answer No under the videos and mark the frame, so I know where to look.',
                link: { href: '/clips/308743?compare=1', label: 'Open a comparison' },
            },
        ],
    },
    {
        date: '2026-12-18',
        items: [
            {
                title: 'Comparing is about 5 times faster',
                text: 'Once both videos are loaded, lining up the drawings with the final cut now takes a second or two on most clips, where it could take more than ten before. Clips you can compare also have a Compare label on their card, so you can spot them before opening.',
                link: { href: '/clips/324086?compare=1', label: 'Try a comparison' },
            },
            {
                title: 'A smarter search',
                text: 'Type the name you know, in English, Japanese or short, like AoT or DanMachi. One important word is often enough, and typos are fine. Character names work too: Sasuke brings up Naruto. You get all the clips of the anime though, not only the ones with that character, because clips are not labeled by character.',
                link: { href: '/animations?search=seishun_buta_yarou_wa_bunny_girl_senpai_no_yume_wo_minai_series', label: 'See Bunny Girl Senpai' },
            },
            {
                title: 'Pick a season or a movie',
                text: 'Many anime now have buttons to see only one season or one movie. You can also type it in the search, like “attack on titan s2”, and the seasons show up in the suggestions as you type.',
                link: { href: '/anime/my-hero-academia-series', label: 'Try it with My Hero Academia' },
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
