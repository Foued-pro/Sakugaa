"use client"

import { Menu, X, ArrowRight } from "lucide-react"
import { useState, useEffect } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { recordVisit } from "@/lib/nav-history"

const navLinks = [
    { name: "Clips", href: "/animations", desc: "Browse the full sakuga archive" },
    { name: "Artists", href: "/artists", desc: "Discover talented animators" },
    { name: "Community", href: "/community", desc: "Join the conversation" },
]

export function Navbar() {
    const pathname = usePathname()
    const [isOpen, setIsOpen] = useState(false)
    const [scrolled, setScrolled] = useState(false)

    useEffect(() => { recordVisit() }, [pathname])

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 20)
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
                className={`fixed top-0 left-0 right-0 z-[60] transition-[background-color,box-shadow] duration-300 ${
                    scrolled || isOpen ? 'bg-white/95 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)]' : 'bg-transparent'
                }`}
            >
                <div className="mx-auto flex max-w-[1500px] items-center justify-between px-6 md:px-12 py-4 md:py-5">
                    <Link href="/" onClick={close} className="group flex items-center gap-2">
                        <span className="w-3 h-3 bg-[#c4b5fd] rounded-sm transition-[rotate] duration-300 group-hover:rotate-180" />
                        <span className="text-2xl font-bold tracking-tight text-[#1a1a1a]">
                            Sakug<span className="font-serif italic text-[#c4b5fd]">aa</span>
                        </span>
                    </Link>

                    <div className="hidden items-center gap-1 md:flex bg-white/80 p-1.5 rounded-full border border-gray-100">
                        {navLinks.map((link) => {
                            const active = pathname.startsWith(link.href)
                            return (
                                <Link
                                    key={link.name}
                                    href={link.href}
                                    aria-current={active ? 'page' : undefined}
                                    className={`px-6 py-2.5 rounded-full text-base font-medium transition-colors hover:bg-gray-100 hover:text-black ${
                                        active ? 'text-black bg-gray-100' : 'text-gray-600'
                                    }`}
                                >
                                    {link.name}
                                </Link>
                            )
                        })}
                    </div>

                    <div className="hidden items-center gap-3 md:flex">
                        <Link href="/login" className="rounded-full px-6 py-3 text-base font-medium text-gray-600 hover:text-black hover:bg-gray-100 transition-colors">
                            Log in
                        </Link>
                        <Link href="/login" className="rounded-full bg-[#1a1a1a] px-7 py-3 text-base font-medium text-white hover:bg-black transition-colors">
                            Join Free
                        </Link>
                    </div>

                    <button
                        type="button"
                        className="md:hidden w-11 h-11 -mr-1 flex items-center justify-center rounded-full bg-gray-100 border border-gray-200 text-[#1a1a1a]"
                        onClick={() => setIsOpen(!isOpen)}
                        aria-expanded={isOpen}
                        aria-controls="mobile-menu"
                        aria-label={isOpen ? "Close menu" : "Open menu"}
                    >
                        {isOpen ? <X size={18} /> : <Menu size={18} />}
                    </button>
                </div>
            </nav>

            {isOpen && (
                <div id="mobile-menu" className="rise fixed top-0 left-0 right-0 z-50 md:hidden bg-white border-b border-gray-100 pt-24 pb-6 px-4">
                    <div className="flex flex-col gap-1 mb-4">
                        {navLinks.map((link) => (
                            <Link
                                key={link.name}
                                href={link.href}
                                onClick={close}
                                className="flex items-center justify-between px-4 py-4 rounded-2xl hover:bg-gray-50 transition-colors"
                            >
                                <span>
                                    <span className="block text-lg font-bold text-[#1a1a1a]">{link.name}</span>
                                    <span className="block text-sm text-gray-500 mt-0.5">{link.desc}</span>
                                </span>
                                <ArrowRight className="w-4 h-4 text-gray-400" aria-hidden="true" />
                            </Link>
                        ))}
                    </div>
                    <div className="flex flex-col gap-2 px-2 pt-4 border-t border-gray-100">
                        <Link href="/login" onClick={close} className="w-full py-4 rounded-full bg-[#1a1a1a] text-white text-center text-base font-bold">
                            Join Free
                        </Link>
                        <Link href="/login" onClick={close} className="w-full py-4 rounded-full border border-gray-200 text-[#1a1a1a] text-center text-base font-medium">
                            Log in
                        </Link>
                    </div>
                </div>
            )}
        </header>
    )
}
