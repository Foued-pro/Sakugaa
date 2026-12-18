import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
    title: "About",
    description: "Sakugaa is a site for watching anime animation clips from Sakugabooru, frame by frame and next to their original drawings.",
};

/** Le même instant d'un clip, en dessin et terminé (choisi à la main, comme sur l'accueil). */
const FRAMES = [
    { label: "Key animation", src: "/api/frame/9ce48cce59fefd9b7efe8773dd4f49c5.mp4?t=6.820" },
    { label: "Final cut", src: "/api/frame/098088427ce37bec43f20fe14b5bc01a.mp4?t=0.063" },
];

const link = "text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white";

export default function AboutPage() {
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className="pt-32 pb-20 px-5 md:px-10">
                <div className="max-w-3xl mx-auto">
                    <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.05]">About</h1>

                    <Link href="/clips/324086?compare=1" prefetch={false} className="group mt-10 grid grid-cols-2 gap-2 sm:gap-3" aria-label="Shingeki No Kyojin 3, the same frame as a drawing and in the final cut. Open the comparison">
                        {FRAMES.map(frame => (
                            <figure key={frame.label} className="relative aspect-video overflow-hidden rounded-2xl border border-border bg-card">
                                <img src={frame.src} alt="" width={1280} height={720} className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                                <figcaption className="absolute left-2.5 bottom-2.5 sm:left-3 sm:bottom-3 px-2.5 py-1 rounded-full bg-black/70 text-xs font-semibold text-white">{frame.label}</figcaption>
                            </figure>
                        ))}
                    </Link>
                    <p className="mt-3 text-sm text-muted-foreground">Same frame, from the drawing to the screen. Shingeki No Kyojin 3, by Obrian Bennie and Yasuyuki Ebara.</p>

                    <div className="mt-12 max-w-2xl space-y-5 text-lg text-muted-foreground leading-relaxed">
                        <p>
                            I made Sakugaa to watch sakuga more easily. The clips and their tags all come
                            from <a href="https://www.sakugabooru.com" target="_blank" rel="noopener noreferrer" className={link}>Sakugabooru</a>,
                            where people upload and credit them. I&apos;m not affiliated with them, I just show the same clips differently.
                        </p>
                        <p>
                            You can go through a cut frame by frame or slow it down. When the key animation of a cut is on
                            Sakugabooru too, the site lines both videos up so you can watch them
                            together, like the frames above. You can also save clips to your favorites, and with an account
                            they follow you on every device and you can leave comments.
                        </p>
                        <p>
                            It&apos;s just me working on it, so if something breaks or you have an idea, tell me through
                            the <Link href="/contact" className={link}>contact page</Link> or
                            on <a href="https://www.tiktok.com/@sakugaa" target="_blank" rel="noopener noreferrer" className={link}>TikTok</a>.
                            The code is on <a href="https://github.com/foufouadi/sakugaa" target="_blank" rel="noopener noreferrer" className={link}>GitHub</a>.
                        </p>
                        <p>
                            I&apos;m a student and I pay for the server myself. If you like the site and want to help, you
                            can <a href="https://ko-fi.com/foufouadi" target="_blank" rel="noopener noreferrer" className={link}>buy me a coffee on Ko-fi</a>.
                        </p>
                        <p className="text-base font-semibold text-foreground">Foued</p>
                    </div>

                    <p className="mt-14 pt-6 border-t border-border max-w-2xl text-sm text-muted-foreground">
                        The clips belong to their studios and rights holders. <Link href="/legal" className={link}>Legal notice</Link>
                    </p>
                </div>
            </div>
        </main>
    );
}
