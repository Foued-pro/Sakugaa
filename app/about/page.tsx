import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
    title: "About",
    description: "Sakugaa is a site for watching anime animation clips from Sakugabooru, frame by frame and next to their original drawings.",
};

const link = "text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white";

export default function AboutPage() {
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className="pt-32 pb-20 px-5 md:px-10">
                <div className="max-w-2xl mx-auto">
                    <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-[1.05]">About Sakugaa</h1>

                    <div className="mt-8 space-y-5 text-lg text-muted-foreground leading-relaxed">
                        <p>
                            Sakugaa is a site for watching sakuga, the standout animation cuts in anime. The clips and
                            their tags come from <a href="https://www.sakugabooru.com" target="_blank" rel="noopener noreferrer" className={link}>Sakugabooru</a>,
                            where the community uploads and credits them. Sakugaa is not affiliated with Sakugabooru:
                            it shows the same clips in a different way.
                        </p>
                    </div>

                    <h2 className="mt-14 text-2xl font-bold">What you can do here</h2>
                    <ul className="mt-5 space-y-4 text-muted-foreground leading-relaxed list-disc pl-5 marker:text-white/30">
                        <li>
                            <strong className="text-foreground">Go frame by frame</strong>, slow a cut down to 0.1×, or loop
                            a short part of it.
                        </li>
                        <li>
                            <strong className="text-foreground">Watch a cut next to its drawings.</strong> When a clip has
                            its key animation on Sakugabooru, Sakugaa lines up both videos on the same frame and plays them
                            together. <Link href="/clips/324086?compare=1" prefetch={false} className={link}>See an example</Link>
                        </li>
                        <li>
                            <strong className="text-foreground">Find clips</strong> by animator, series or technique, and save
                            the ones you like. With an account, your favorites follow you on every device and you can comment.
                        </li>
                    </ul>

                    <h2 className="mt-14 text-2xl font-bold">Who makes it</h2>
                    <p className="mt-5 text-muted-foreground leading-relaxed">
                        Sakugaa is a solo project by Foued Attar. Something broken, or an idea? Write through
                        the <Link href="/contact" className={link}>contact page</Link> or
                        on <a href="https://www.tiktok.com/@sakugaa" target="_blank" rel="noopener noreferrer" className={link}>TikTok</a>.
                        The code is open on <a href="https://github.com/foufouadi/sakugaa" target="_blank" rel="noopener noreferrer" className={link}>GitHub</a>.
                    </p>
                    <p className="mt-5 text-sm text-muted-foreground leading-relaxed">
                        The clips belong to their studios and rights holders. See the <Link href="/legal" className={link}>legal notice</Link> for details.
                    </p>
                </div>
            </div>
        </main>
    );
}
