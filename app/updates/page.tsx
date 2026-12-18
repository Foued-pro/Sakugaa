import type { Metadata } from "next";
import Link from "next/link";
import { UPDATES } from "@/lib/updates";

export const metadata: Metadata = {
    title: "Updates",
    description: "What's new on Sakugaa: the latest features and improvements.",
    alternates: { canonical: "/updates" },
};

const link = "text-foreground underline decoration-white/30 underline-offset-4 hover:decoration-white";
const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });

export default function UpdatesPage() {
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className="pt-32 pb-20 px-5 md:px-10">
                <div className="max-w-3xl mx-auto">
                    <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.05]">Updates</h1>
                    <p className="mt-5 text-lg text-muted-foreground">What&apos;s new on the site.</p>

                    <div className="mt-12 space-y-12">
                        {UPDATES.map(({ date, items }) => (
                            <section key={date} className="border-t border-border pt-6 md:grid md:grid-cols-[170px_1fr] md:gap-8">
                                <h2 className="text-sm font-medium leading-7 text-muted-foreground"><time dateTime={date}>{day.format(new Date(date))}</time></h2>
                                <ul className="mt-4 md:mt-0 space-y-8">
                                    {items.map(item => (
                                        <li key={item.title}>
                                            <h3 className="text-lg font-bold">{item.title}</h3>
                                            <p className="mt-1.5 text-muted-foreground leading-relaxed">{item.text}</p>
                                            {item.link && <Link href={item.link.href} prefetch={false} className={`${link} mt-2 inline-block text-sm`}>{item.link.label}</Link>}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        ))}
                    </div>

                    <p className="mt-14 pt-6 border-t border-border text-sm text-muted-foreground">
                        Got an idea for the next one? <Link href="/contact" className={link}>Tell me</Link>.
                    </p>
                </div>
            </div>
        </main>
    );
}
