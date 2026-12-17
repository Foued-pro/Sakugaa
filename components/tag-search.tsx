"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Search, X } from "lucide-react";

// La liste (400 Ko) n'est téléchargée que si le visiteur utilise la recherche.
let tagsPromise: Promise<string[]> | null = null;
function loadTags() {
    tagsPromise ??= fetch('/tags.json')
        .then(res => res.ok ? res.json() as Promise<string[]> : Promise.reject(new Error(String(res.status))))
        .catch(() => { tagsPromise = null; return []; });
    return tagsPromise;
}

export function TagSearch({ tags }: { tags: string[] }) {
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    const [value, setValue] = useState('');
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [selected, setSelected] = useState(-1);
    const tagsKey = tags.join(' ');
    const [prevTagsKey, setPrevTagsKey] = useState(tagsKey);
    const latest = useRef('');

    if (tagsKey !== prevTagsKey) {
        setPrevTagsKey(tagsKey);
        setValue('');
        setSuggestions([]);
        setSelected(-1);
    }

    useEffect(() => {
        latest.current = '';
    }, [tagsKey]);

    const go = (next: string[]) => {
        const query = next.length ? `?${new URLSearchParams({ search: next.join(' ') })}` : '';
        startTransition(() => router.push(`/animations${query}`));
    };

    const reset = () => {
        latest.current = '';
        setValue('');
        setSuggestions([]);
        setSelected(-1);
    };

    const add = (tag: string) => {
        const clean = tag.trim().toLowerCase().replace(/\s+/g, '_');
        reset();
        if (clean && !tags.includes(clean)) go([...tags, clean]);
    };

    const onChange = async (next: string) => {
        setValue(next);
        setSelected(-1);
        const query = next.trim().toLowerCase().replace(/\s+/g, '_');
        latest.current = query;
        if (query.length < 2) return setSuggestions([]);
        const all = await loadTags();
        if (latest.current !== query) return;

        // La liste est triée par popularité : on peut s'arrêter aux premiers résultats.
        const starts: string[] = [];
        const contains: string[] = [];
        for (const tag of all) {
            if (tags.includes(tag)) continue;
            if (tag.startsWith(query)) starts.push(tag);
            else if (contains.length < 8 && tag.includes(query)) contains.push(tag);
            if (starts.length === 8) break;
        }
        setSuggestions([...starts, ...contains].slice(0, 8));
    };

    const onKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') setSuggestions([]);
        if (suggestions.length === 0) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const step = e.key === 'ArrowDown' ? 1 : -1;
            setSelected((selected + step + suggestions.length) % suggestions.length);
        }
    };

    return (
        <div className="w-full lg:w-[500px] flex flex-col gap-5">
            <form
                role="search"
                className="relative"
                onSubmit={(e) => { e.preventDefault(); add(suggestions[selected] ?? value); }}
            >
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-muted-foreground pointer-events-none" aria-hidden="true" />
                <input
                    type="text"
                    role="combobox"
                    aria-label="Search by animator, series or technique"
                    aria-expanded={suggestions.length > 0}
                    aria-controls="tag-suggestions"
                    aria-activedescendant={selected >= 0 ? `tag-suggestion-${selected}` : undefined}
                    aria-autocomplete="list"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Search animator, series..."
                    className="w-full pl-12 pr-24 py-3.5 bg-card border border-border focus:border-white/35 focus:shadow-[0_0_0_4px_rgba(255,255,255,0.05),0_14px_34px_-10px_rgba(0,0,0,0.8)] rounded-full text-base text-foreground placeholder:text-muted-foreground focus:outline-none transition-[border-color,box-shadow] duration-300"
                    value={value}
                    onFocus={loadTags}
                    onChange={(e) => onChange(e.target.value)}
                    onKeyDown={onKeyDown}
                    onBlur={() => setSuggestions([])}
                />
                {value && (
                    <button type="button" onClick={reset} aria-label="Clear search" className="absolute inset-y-0 right-14 flex items-center px-2 text-muted-foreground hover:text-foreground">
                        <X className="w-4 h-4" />
                    </button>
                )}
                <button type="submit" aria-label="Search" className="group/btn absolute top-1/2 -translate-y-1/2 right-1.5 w-10 h-10 bg-[#262630] border border-white/15 text-foreground rounded-full hover:bg-[#323240] hover:border-white/30 hover:scale-105 active:scale-95 transition-[transform,background-color,border-color] duration-200 flex items-center justify-center">
                    {pending
                        ? <span className="w-4 h-4 border-2 border-current/40 border-t-current rounded-full animate-spin" />
                        : <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover/btn:translate-x-0.5" />}
                </button>

                {suggestions.length > 0 && (
                    <ul id="tag-suggestions" role="listbox" className="dropdown-enter absolute top-[calc(100%+8px)] left-0 right-0 bg-card/95 backdrop-blur-md border border-border rounded-2xl overflow-hidden z-50 p-1.5 shadow-2xl">
                        {suggestions.map((tag, i) => (
                            <li
                                key={tag}
                                id={`tag-suggestion-${i}`}
                                role="option"
                                aria-selected={i === selected}
                                onMouseDown={(e) => { e.preventDefault(); add(tag); }}
                                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm text-foreground cursor-pointer hover:bg-surface-muted ${i === selected ? 'bg-surface-muted font-medium' : ''}`}
                            >
                                <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                                {tag.replace(/_/g, ' ')}
                            </li>
                        ))}
                    </ul>
                )}
            </form>

            {tags.length > 0 && (
                <div className="flex flex-wrap gap-2.5">
                    {tags.map(tag => (
                        <button
                            key={tag}
                            type="button"
                            onClick={() => go(tags.filter(t => t !== tag))}
                            aria-label={`Remove ${tag.replace(/_/g, ' ')}`}
                            className="btn-smooth inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#262630] border border-white/20 text-foreground text-sm font-medium rounded-full hover:bg-[#323240] hover:border-white/35"
                        >
                            {tag.replace(/_/g, ' ')}
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                    ))}
                    {tags.length > 1 && (
                        <button type="button" onClick={() => go([])} className="px-3 py-1.5 text-sm text-rose-400 font-medium hover:text-rose-300">
                            Clear all
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
