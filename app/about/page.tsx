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
                    <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-[1.05]">About</h1>

                    <div className="mt-8 space-y-5 text-lg text-muted-foreground leading-relaxed">
                        <p>
                            I made Sakugaa to watch sakuga more easily. The clips and their tags all come
                            from <a href="https://www.sakugabooru.com" target="_blank" rel="noopener noreferrer" className={link}>Sakugabooru</a>,
                            where people upload and credit them. I&apos;m not affiliated with them, I just show the same clips differently.
                        </p>
                        <p>
                            You can go through a cut frame by frame or slow it down. When the key animation of a cut is on
                            Sakugabooru too, the site lines both videos up so you can watch them
                            together, <Link href="/clips/324086?compare=1" prefetch={false} className={link}>like this</Link>.
                        </p>
                        <p>
                            It&apos;s just me working on it, so if something breaks or you have an idea, tell me through
                            the <Link href="/contact" className={link}>contact page</Link> or
                            on <a href="https://www.tiktok.com/@sakugaa" target="_blank" rel="noopener noreferrer" className={link}>TikTok</a>.
                            The code is on <a href="https://github.com/foufouadi/sakugaa" target="_blank" rel="noopener noreferrer" className={link}>GitHub</a>.
                        </p>
                        <p className="text-base">Foued</p>
                    </div>

                    <p className="mt-14 text-sm text-muted-foreground">
                        The clips belong to their studios and rights holders. <Link href="/legal" className={link}>Legal notice</Link>
                    </p>
                </div>
            </div>
        </main>
    );
}
