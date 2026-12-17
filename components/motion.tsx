"use client";

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

/** Titre cinétique : chaque mot sort d'un masque horizontal avec un léger décalage. */
export function KineticText({
    text,
    className = "",
    baseDelay = 40,
}: {
    text: string;
    className?: string;
    baseDelay?: number;
}) {
    const words = text.split(" ");
    return (
        <span className={className}>
            {words.map((word, i) => (
                <span key={`${word}-${i}`} className="inline-block overflow-hidden align-bottom py-[0.06em]">
                    <span
                        className="word-reveal"
                        style={{ animationDelay: `${baseDelay + i * 42}ms` }}
                    >
                        {word}
                        {i < words.length - 1 ? "\u00A0" : ""}
                    </span>
                </span>
            ))}
        </span>
    );
}

/** Révélation fluide au défilement (exécutée une seule fois à l'entrée dans l'écran). */
export function ScrollReveal({
    children,
    className = "",
    delay = 0,
}: {
    children: ReactNode;
    className?: string;
    delay?: number;
}) {
    const ref = useRef<HTMLDivElement>(null);
    const [shown, setShown] = useState(false);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) {
                    setShown(true);
                    observer.disconnect();
                }
            },
            { threshold: 0.08, rootMargin: "0px 0px -32px 0px" }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    return (
        <div
            ref={ref}
            style={delay ? { transitionDelay: `${delay}ms` } : undefined}
            className={`reveal-target transition-[opacity,transform,filter] duration-[650ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
                shown ? "opacity-100 translate-y-0 blur-0" : "opacity-0 translate-y-7 blur-[5px]"
            } ${className}`}
        >
            {children}
        </div>
    );
}

type TiltLinkProps = ComponentProps<typeof Link> & {
    tilt?: boolean;
};

/** Carte lien avec inclinaison 3D fluide et halo spéculaire qui suit le curseur (60/120fps sans re-render). */
export function TiltLink({ children, className = "", tilt = true, onPointerMove, onPointerLeave, ...props }: TiltLinkProps) {
    const ref = useRef<HTMLAnchorElement>(null);
    const rafRef = useRef(0);

    useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

    const handleMove = (e: React.PointerEvent<HTMLAnchorElement>) => {
        onPointerMove?.(e);
        if (!tilt || e.pointerType !== "mouse") return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        const el = ref.current;
        if (!el) return;
        const clientX = e.clientX;
        const clientY = e.clientY;

        cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
            const rect = el.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            const px = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
            const py = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
            const rx = ((0.5 - py) * 7.2).toFixed(2);
            const ry = ((px - 0.5) * 7.2).toFixed(2);

            el.dataset.tilting = "true";
            el.style.setProperty("--rx", `${rx}deg`);
            el.style.setProperty("--ry", `${ry}deg`);
            el.style.setProperty("--ty", "-3px");
        });
    };

    const handleLeave = (e: React.PointerEvent<HTMLAnchorElement>) => {
        onPointerLeave?.(e);
        cancelAnimationFrame(rafRef.current);
        const el = ref.current;
        if (!el) return;
        delete el.dataset.tilting;
        el.style.setProperty("--rx", "0deg");
        el.style.setProperty("--ry", "0deg");
        el.style.setProperty("--ty", "0px");
    };

    return (
        <Link
            {...props}
            ref={ref}
            onPointerMove={handleMove}
            onPointerLeave={handleLeave}
            className={`tilt-card ${className}`}
        >
            {children}
        </Link>
    );
}

/** Bouton rond à double flèche cinétique : l'icône sort à droite pendant que la suivante entre de la gauche. */
export function KineticArrow({ className = "" }: { className?: string }) {
    return (
        <span
            className={`relative overflow-hidden w-8 h-8 rounded-full bg-black/70 backdrop-blur-md border border-white/15 flex items-center justify-center shrink-0 opacity-0 translate-y-1.5 scale-90 group-hover:opacity-100 group-hover:translate-y-0 group-hover:scale-100 group-focus-visible:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:scale-100 transition-[opacity,transform,border-color] duration-250 group-hover:border-white/30 ${className}`}
        >
            <ArrowRight
                className="w-4 h-4 text-foreground transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-5 group-hover:opacity-0"
                aria-hidden="true"
            />
            <ArrowRight
                className="w-4 h-4 text-foreground absolute -translate-x-5 opacity-0 transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0 group-hover:opacity-100"
                aria-hidden="true"
            />
        </span>
    );
}
