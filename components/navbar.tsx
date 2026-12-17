"use client"

import { Menu, X, ArrowRight } from "lucide-react"
import { useState, useEffect } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { recordVisit } from "@/lib/nav-history"

const navLinks = [
    { name: "Home", href: "/", desc: "Featured cuts & search" },
    { name: "Clips", href: "/animations", desc: "Browse the full sakuga archive" },
    { name: "Animators", href: "/artists", desc: "Discover key animators" },
    { name: "About", href: "/about", desc: "About Sakugaa" },
]

export function Navbar() {
    const pathname = usePathname()
    const [isOpen, setIsOpen] = useState(false)
    const [scrolled, setScrolled] = useState(false)

    useEffect(() => { recordVisit() }, [pathname])

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 16)
        onScroll()
        window.addEventListener('scroll', onScroll, { passive: true })
        return () => window.removeEventListener('scroll', onScroll)
    }, [])

    useEffect(() => {
        if (!isOpen) return
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setIsOpen(false) }
        document.body.style.overflow = 'hidden'
        window.addEventListener('keydown', onKey)
        return () => {
            document.body.style.overflow = ''
            window.removeEventListener('keydown', onKey)
        }
    }, [isOpen])

    const close = () => setIsOpen(false)

    return (
        <header>
            <nav
                aria-label="Main"
                className={`fixed top-0 left-0 right-0 z-[60] transition-[background-color,border-color] duration-200 ${
                    scrolled || isOpen
                        ? 'bg-background/88 backdrop-blur-md border-b border-white/[0.06]'
                        : 'bg-transparent border-b border-transparent'
                }`}
            >
                <div className="mx-auto max-w-[1480px] px-5 md:px-10 pt-4 pb-3 grid grid-cols-2 md:grid-cols-3 items-center">
                    <Link href="/" onClick={close} className="group justify-self-start flex items-center gap-2 transition-transform duration-200 active:scale-95">
                        <span className="text-xl font-bold tracking-[-0.04em] text-foreground">
                            sakugaa
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.1] text-[10px] font-medium tracking-widest text-foreground/70 group-hover:text-foreground group-hover:border-white/25 transition-colors">
                            作画
                        </span>
                    </Link>

                    <div className="hidden md:flex justify-self-center items-center gap-1 p-1 rounded-full bg-surface-muted/95 border border-white/[0.08]">
                        {navLinks.map((link) => {
                            const active = link.href === '/' ? pathname === '/' : pathname.startsWith(link.href)
                            return (
                                <Link
                                    key={link.name}
                                    href={link.href}
                                    prefetch={link.href === '/animations' || link.href === '/artists' ? false : null}
                                    aria-current={active ? 'page' : undefined}
                                    className={`px-4 py-1.5 rounded-full text-sm font-medium border active:scale-95 transition-[transform,background-color,border-color,color] duration-200 ${
                                        active
                                            ? 'bg-[#2A2A35] text-foreground border-white/20 font-semibold shadow-xs'
                                            : 'border-transparent text-foreground/75 hover:text-foreground hover:bg-white/[0.06]'
                                    }`}
                                >
                                    {link.name}
                                </Link>
                            )
                        })}
                    </div>

                    <div className="justify-self-end flex items-center">
                        <button
                            type="button"
                            className="md:hidden w-10 h-10 flex items-center justify-center rounded-full bg-surface-muted border border-border text-foreground"
                            onClick={() => setIsOpen(!isOpen)}
                            aria-expanded={isOpen}
                            aria-controls="mobile-menu"
                            aria-label={isOpen ? "Close menu" : "Open menu"}
                        >
                            {isOpen ? <X size={18} /> : <Menu size={18} />}
                        </button>
                    </div>
                </div>
            </nav>

            {isOpen && (
                <>
                    <div
                        aria-hidden="true"
                        onClick={close}
                        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs md:hidden"
                    />
                    <div id="mobile-menu" className="rise fixed top-0 left-0 right-0 z-50 md:hidden bg-card border-b border-border rounded-b-3xl shadow-2xl pt-20 pb-6 px-4">
                        <div className="flex flex-col gap-1">
                            {navLinks.map((link) => (
                                <Link
                                    key={link.name}
                                    href={link.href}
                                    prefetch={link.href === '/animations' || link.href === '/artists' ? false : null}
                                    onClick={close}
                                    className="flex items-center justify-between px-4 py-3.5 rounded-2xl hover:bg-surface-muted transition-colors"
                                >
                                    <span>
                                        <span className="block text-base font-bold text-foreground">{link.name}</span>
                                        <span className="block text-xs text-muted-foreground mt-0.5">{link.desc}</span>
                                    </span>
                                    <ArrowRight className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
                                </Link>
                            ))}
                        </div>
                    </div>
                </>
            )}
        </header>
    )
}
