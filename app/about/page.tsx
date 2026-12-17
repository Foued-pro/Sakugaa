import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Columns2, Heart, Eye, Users } from "lucide-react";

export const metadata: Metadata = {
    title: "About",
    description: "Sakugaa is a modern interface for Sakugabooru, built to celebrate the art of Japanese animation.",
};

export default function AboutPage() {
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className="pt-32 pb-20 px-5 md:px-10">
                <div className="max-w-4xl mx-auto">
                    <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-foreground leading-[1.05]">
                        {"The art of animation "}
                        <span className="font-serif italic text-muted-foreground block mt-1">deserves better.</span>
                    </h1>

                    <p className="text-lg text-muted-foreground mt-7 max-w-2xl leading-relaxed">
                        Sakugabooru is the reference for discovering the best moments of anime animation,
                        作画 (sakuga). The database is excellent, the design much less so. Sakugaa is an
                        attempt to give it the interface it deserves.
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-14">
                        <div className="bg-card rounded-2xl p-7 border border-border">
                            <div className="w-11 h-11 rounded-full bg-surface-muted flex items-center justify-center mb-4">
                                <Eye className="w-5 h-5 text-foreground" />
                            </div>
                            <h3 className="text-lg font-bold text-foreground mb-2">Curated Clips</h3>
                            <p className="text-muted-foreground text-sm leading-relaxed">
                                Thousands of clips from Sakugabooru, displayed with the visual
                                quality they deserve.
                            </p>
                        </div>

                        <div className="bg-card rounded-2xl p-7 border border-border">
                            <div className="w-11 h-11 rounded-full bg-surface-muted flex items-center justify-center mb-4">
                                <Columns2 className="w-5 h-5 text-foreground" />
                            </div>
                            <h3 className="text-lg font-bold text-foreground mb-2">Drawings, Side by Side</h3>
                            <p className="text-muted-foreground text-sm leading-relaxed">
                                When a clip has its original drawings, Sakugaa finds the matching
                                frames and plays both together.{" "}
                                <Link href="/clips/324086?compare=1" prefetch={false} className="text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white">See an example</Link>
                            </p>
                        </div>

                        <div className="bg-card rounded-2xl p-7 border border-border">
                            <div className="w-11 h-11 rounded-full bg-surface-muted flex items-center justify-center mb-4">
                                <Heart className="w-5 h-5 text-foreground" />
                            </div>
                            <h3 className="text-lg font-bold text-foreground mb-2">Celebrate Artists</h3>
                            <p className="text-muted-foreground text-sm leading-relaxed">
                                Discover the animators behind iconic scenes, from Yutaka Nakamura to
                                Megumi Ishitani.
                            </p>
                        </div>

                        <div className="bg-card rounded-2xl p-7 border border-border">
                            <div className="w-11 h-11 rounded-full bg-surface-muted flex items-center justify-center mb-4">
                                <Users className="w-5 h-5 text-foreground" />
                            </div>
                            <h3 className="text-lg font-bold text-foreground mb-2">Open Platform</h3>
                            <p className="text-muted-foreground text-sm leading-relaxed">
                                Built on the Sakugabooru API. Community-driven data, modern interface,
                                free for everyone.
                            </p>
                        </div>
                    </div>

                    <div className="mt-14 pt-12 border-t border-border">
                        <h2 className="text-2xl font-bold text-foreground mb-3">Built by</h2>
                        <p className="text-muted-foreground leading-relaxed max-w-xl">
                            Sakugaa is a project by <span className="font-semibold text-foreground">Foued Attar</span>,
                            developer, anime enthusiast, and sakuga appreciator. Built with Next.js and
                            deployed on Cloudflare.
                        </p>
                        <div className="flex gap-3 mt-6">
                            <Link
                                href="/animations"
                                prefetch={false}
                                className="group btn-smooth flex items-center gap-2 px-6 py-3 rounded-full border border-white/15 bg-[#23232C] text-foreground text-sm font-semibold hover:bg-[#2E2E3A] hover:border-white/30"
                            >
                                Explore Clips <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                            </Link>
                            <a
                                href="https://github.com/foufouadi/sakugaa"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-smooth flex items-center gap-2 px-6 py-3 rounded-full border border-border bg-card text-sm font-medium text-foreground hover:border-white/35"
                            >
                                GitHub
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        </main>
    );
}
