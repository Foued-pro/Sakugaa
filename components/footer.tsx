import Link from "next/link";
import { CONTAINER } from "@/components/card-grid";

export function Footer() {
    return (
        <footer className="mt-12 border-t border-white/[0.06] bg-background py-7">
            <div className={`${CONTAINER} flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground`}>
                <div className="flex items-center gap-2.5">
                    <span className="font-bold text-sm tracking-[-0.03em] text-foreground">sakugaa</span>
                    <span>·</span>
                    <span>© {new Date().getFullYear()} Foued Attar</span>
                </div>
                <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
                    <Link href="/about" className="hover:text-foreground transition-colors">About</Link>
                    <Link href="/updates" className="hover:text-foreground transition-colors">Updates</Link>
                    <Link href="/contact" className="hover:text-foreground transition-colors">Contact</Link>
                    <Link href="/privacy" className="hover:text-foreground transition-colors">Privacy</Link>
                    <Link href="/legal" className="hover:text-foreground transition-colors">Legal</Link>
                    <a href="https://ko-fi.com/foufouadi" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">Support</a>
                    <a href="https://www.tiktok.com/@sakugaa" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">TikTok</a>
                    <a href="https://github.com/foufouadi/sakugaa" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">GitHub</a>
                </nav>
            </div>
        </footer>
    );
}
