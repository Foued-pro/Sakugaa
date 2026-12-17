import Link from "next/link";
import { CookieSettingsButton } from "@/components/analytics-consent";
import { Github } from "lucide-react";

export function Footer() {
    return (
        <footer className="border-t border-border bg-background pt-16 pb-8">
            <div className="mx-auto max-w-7xl px-6">
                <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-4">

                    <div className="col-span-1 lg:col-span-2">
                        <h2 className="text-2xl font-bold tracking-tight text-foreground">Sakugaa</h2>
                        <p className="mt-4 max-w-sm text-muted-foreground leading-relaxed">
                            A platform dedicated to the art of Japanese animation.
                            Discover, share, and celebrate the best moments of sakuga.
                        </p>
                        <a
                            href="https://github.com/foufouadi/"
                            aria-label="GitHub"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group mt-6 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card transition-colors hover:border-[#c4b5fd] hover:bg-[#c4b5fd]/10"
                        >
                            <Github className="h-5 w-5 text-muted-foreground group-hover:text-[#8b5cf6]" />
                        </a>
                    </div>

                    <div>
                        <h3 className="font-semibold text-foreground">Navigation</h3>
                        <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
                            <li><Link href="/animations" className="hover:text-[#8b5cf6] transition-colors">Clips</Link></li>
                            <li><Link href="/#trending" className="hover:text-[#8b5cf6] transition-colors">Trending</Link></li>
                            <li><Link href="/artists" className="hover:text-[#8b5cf6] transition-colors">Artists</Link></li>
                        </ul>
                    </div>

                    <div>
                        <h3 className="font-semibold text-foreground">Information</h3>
                        <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
                            <li><Link href="/about" className="hover:text-[#8b5cf6] transition-colors">About</Link></li>
                            <li><Link href="/contact" className="hover:text-[#8b5cf6] transition-colors">Contact</Link></li>
                            <li><Link href="/privacy" className="hover:text-[#8b5cf6] transition-colors">Privacy Policy</Link></li>
                            <li><Link href="/legal" className="hover:text-[#8b5cf6] transition-colors">Legal Notice</Link></li>
                        </ul>
                    </div>
                </div>

                <div className="mt-16 border-t border-border pt-8 flex flex-col items-center justify-between gap-4 md:flex-row">
                    <p className="text-sm text-muted-foreground">
                        © {new Date().getFullYear()} Sakugaa. All rights reserved.
                    </p>
                    <CookieSettingsButton />
                    <p className="text-sm text-muted-foreground">
                        Designed & Developed by <span className="font-medium text-foreground">Foued Attar</span>
                    </p>
                </div>
            </div>
        </footer>
    );
}