# Sakugaa

Watch anime animation clips frame by frame, next to their original drawings.

**[sakugaa.com](https://sakugaa.com)**

| Sakugabooru | Sakugaa |
|-------------|---------|
| ![Sakugabooru](./docs/sakugabooru.png) | ![Sakugaa](./docs/sakugaa.webp) |

## What it is

[Sakugabooru](https://www.sakugabooru.com) is the community archive of *sakuga* (作画), the standout cuts of anime, with each clip credited to its animators. Sakugaa shows the same clips in a player made to study them. All clips, tags and credits come from Sakugabooru's public API. Sakugaa is not affiliated with Sakugabooru.

## Features

The player lets you go through a cut frame by frame, slow it down, loop it, and share a link to an exact frame. When the key animation of a cut is on Sakugabooru too, both videos play side by side, in sync, so you can see the drawings turn into the final shot.

Each anime and each animator has its own page with all their clips, and the Anime and Animators pages show what was popular this week or this month. The search tells you whether a suggestion is an anime, an animator or a tag, with its number of clips. You can exclude a tag, or keep only the drawings.

You can save clips to your favorites. With a Google account, they follow you on every device, and you can comment on clips.

## Stack

Next.js 16, React 19, TypeScript and Tailwind CSS, running on Cloudflare Workers through [OpenNext](https://opennext.js.org/cloudflare), with D1 for accounts, favorites and comments.

## Credits

The clips belong to their studios and rights holders, and their credits to the Sakugabooru community.

Made by Foued. Ideas or bugs: open an issue, use the [contact page](https://sakugaa.com/contact), or find me on [TikTok](https://www.tiktok.com/@sakugaa).
