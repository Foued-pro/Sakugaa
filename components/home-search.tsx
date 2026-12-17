"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Search, X } from "lucide-react";

const QUICK_TAGS = [
    { label: "One Piece", tag: "one_piece" },
    { label: "Jujutsu Kaisen", tag: "jujutsu_kaisen" },
    { label: "Chainsaw Man", tag: "chainsaw_man" },
    { label: "Yutaka Nakamura", tag: "yutaka_nakamura" },
    { label: "Impact Frames", tag: "impact_frames" },
] as const;

let tagsPromise: Promise<string[]> | null = null;
function loadTags() {
    tagsPromise ??= fetch("/tags.json")
        .then((res) => (res.ok ? (res.json() as Promise<string[]>) : Promise.reject(new Error(String(res.status)))))
        .catch(() => {
            tagsPromise = null;
            return [];
        });
    return tagsPromise;
}

export function HomeSearch({ size = "normal", centered = false }: { size?: "normal" | "large"; centered?: boolean }) {
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    const [value, setValue] = useState("");
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [selected, setSelected] = useState(-1);
    const latest = useRef("");

    const submitTag = (raw: string) => {
        const clean = raw.trim().toLowerCase().replace(/\s+/g, "_");
        latest.current = "";
        setValue("");
        setSuggestions([]);
        setSelected(-1);
        const query = clean ? `?${new URLSearchParams({ search: clean })}` : "";
        startTransition(() => router.push(`/animations${query}`));
    };

    const onChange = async (next: string) => {
        setValue(next);
        setSelected(-1);
        const query = next.trim().toLowerCase().replace(/\s+/g, "_");
        latest.current = query;
        if (query.length < 2) {
            setSuggestions([]);
            return;
        }
        const all = await loadTags();
        if (latest.current !== query) return;

        const starts: string[] = [];
        const contains: string[] = [];
        for (const tag of all) {
            if (tag.startsWith(query)) starts.push(tag);
            else if (contains.length < 7 && tag.includes(query)) contains.push(tag);
            if (starts.length === 7) break;
        }
        setSuggestions([...starts, ...contains].slice(0, 7));
    };

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Escape") setSuggestions([]);
        if (suggestions.length === 0) return;
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const step = e.key === "ArrowDown" ? 1 : -1;
            setSelected((selected + step + suggestions.length) % suggestions.length);
        }
    };

    const large = size === "large";

    return (
        <div className={`w-full ${centered ? "max-w-2xl mx-auto" : "max-w-xl"}`}>
            <form
                role="search"
                className="relative"
                onSubmit={(e) => {
                    e.preventDefault();
                    submitTag(suggestions[selected] ?? value);
                }}
            >
                <Search
                    className={`absolute top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none ${large ? "left-5 w-5 h-5" : "left-4 w-4 h-4"}`}
                    aria-hidden="true"
                />
                <input
                    type="text"
                    role="combobox"
                    aria-label="Search anime, animator, or technique"
                    aria-expanded={suggestions.length > 0}
                    aria-controls="home-tag-suggestions"
                    aria-activedescendant={selected >= 0 ? `home-tag-${selected}` : undefined}
                    aria-autocomplete="list"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Search anime, animator, or technique..."
                    className={`w-full rounded-full bg-card border border-border text-foreground placeholder:text-muted-foreground focus:border-white/35 focus:shadow-[0_0_0_4px_rgba(255,255,255,0.05),0_14px_34px_-10px_rgba(0,0,0,0.8)] focus:outline-none transition-[border-color,box-shadow] duration-300 shadow-xs ${
                        large ? "pl-13 pr-24 py-4 text-base" : "pl-11 pr-20 py-3.5 text-sm sm:text-base"
                    }`}
                    value={value}
                    onFocus={loadTags}
                    onChange={(e) => onChange(e.target.value)}
                    onKeyDown={onKeyDown}
                    onBlur={() => setSuggestions([])}
                />
                {value && (
                    <button
                        type="button"
                        onClick={() => {
                            latest.current = "";
                            setValue("");
                            setSuggestions([]);
                            setSelected(-1);
                        }}
                        aria-label="Clear search"
                        className={`absolute inset-y-0 flex items-center px-2 text-muted-foreground hover:text-foreground ${large ? "right-14" : "right-12"}`}
                    >
                        <X className="w-4 h-4" />
                    </button>
                )}
                <button
                    type="submit"
                    aria-label="Search"
                    className={`group/btn absolute top-1/2 -translate-y-1/2 right-1.5 rounded-full bg-[#262630] border border-white/15 text-foreground hover:bg-[#323240] hover:border-white/30 hover:scale-105 active:scale-95 transition-[transform,background-color,border-color] duration-200 flex items-center justify-center ${
                        large ? "w-11 h-11" : "w-9 h-9"
                    }`}
                >
                    {pending ? (
                        <span className="w-4 h-4 border-2 border-current/40 border-t-current rounded-full animate-spin" />
                    ) : (
                        <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover/btn:translate-x-0.5" />
                    )}
                </button>

                {suggestions.length > 0 && (
                    <ul
                        id="home-tag-suggestions"
                        role="listbox"
                        className="dropdown-enter absolute top-[calc(100%+8px)] left-0 right-0 bg-card/95 backdrop-blur-md border border-border rounded-2xl overflow-hidden z-50 p-1.5 shadow-2xl text-left"
                    >
                        {suggestions.map((tag, i) => (
                            <li
                                key={tag}
                                id={`home-tag-${i}`}
                                role="option"
                                aria-selected={i === selected}
                                onMouseDown={(e) => {
                                    e.preventDefault();
                                    submitTag(tag);
                                }}
                                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm text-foreground cursor-pointer hover:bg-surface-muted ${
                                    i === selected ? "bg-surface-muted font-medium" : ""
                                }`}
                            >
                                <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                                {tag.replace(/_/g, " ")}
                            </li>
                        ))}
                    </ul>
                )}
            </form>

            <div className={`mt-5 flex flex-wrap items-center gap-2.5 ${centered ? "justify-center" : ""}`}>
                <span className="text-xs font-medium text-muted-foreground">Try:</span>
                {QUICK_TAGS.map(({ label, tag }) => (
                    <Link
                        key={tag}
                        href={`/animations?${new URLSearchParams({ search: tag })}`}
                        prefetch={false}
                        className="btn-smooth px-3 py-1 rounded-full text-xs font-medium bg-surface-muted border border-border text-foreground/85 hover:border-white/30 hover:text-foreground"
                    >
                        {label}
                    </Link>
                ))}
            </div>
        </div>
    );
}
