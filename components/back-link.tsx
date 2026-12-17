"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { canGoBack } from "@/lib/nav-history";

/** Revient à la page précédente du site, ou à `href` si on arrive de Google. */
export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
    const router = useRouter();
    return (
        <Link
            href={href}
            onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || !canGoBack()) return;
                e.preventDefault();
                router.back();
            }}
            className="group inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" aria-hidden="true" />
            {children}
        </Link>
    );
}
