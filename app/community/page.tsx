import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MessageSquare, ThumbsUp, Flame, Users } from "lucide-react";

export const metadata: Metadata = {
    title: "Community",
    description: "Join the Sakugaa community — discuss clips, share discoveries, and rate your favorite animation moments.",
    robots: { index: false },
};

const planned = [
    { icon: MessageSquare, title: "Discussions", desc: "Share your thoughts on clips, debate the best fights, and discover hidden gems." },
    { icon: ThumbsUp, title: "Reviews & Ratings", desc: "Rate clips and leave reviews. Help the community find the best sakuga." },
    { icon: Flame, title: "Weekly Highlights", desc: "Community-voted best clips of the week, curated by the people who care most." },
    { icon: Users, title: "Animator Spotlights", desc: "Deep dives into animators' careers, written by the community." },
];

export default function CommunityPage() {
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className="pt-32 pb-20 px-5 md:px-10">
                <div className="max-w-4xl mx-auto">
                    <span className="text-muted-foreground font-semibold text-xs uppercase tracking-widest">Coming Soon</span>
                    <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-foreground mt-3 leading-[1.05]">
                        {"The Sakugaa "}
                        <span className="font-serif italic text-muted-foreground block mt-1">Community.</span>
                    </h1>

                    <p className="text-lg text-muted-foreground mt-7 max-w-2xl leading-relaxed">
                        A space for sakuga lovers to discuss animation, rate their favorite clips,
                        and connect with fellow enthusiasts.
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-14">
                        {planned.map((item) => (
                            <div key={item.title} className="bg-card rounded-2xl p-7 border border-border">
                                <item.icon className="w-5 h-5 text-foreground mb-4" />
                                <h3 className="text-lg font-bold text-foreground mb-2">{item.title}</h3>
                                <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
                            </div>
                        ))}
                    </div>

                    <div className="mt-14 flex flex-col sm:flex-row gap-4">
                        <Link
                            href="/animations"
                            prefetch={false}
                            className="group inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full border border-white/15 bg-[#23232C] text-foreground font-semibold hover:bg-[#2E2E3A] hover:border-white/30 transition-colors"
                        >
                            {"Explore Clips "}
                            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                        </Link>
                    </div>
                </div>
            </div>
        </main>
    );
}
