"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Minus, Search, X } from "lucide-react";
import { TrackEmpty } from "@/components/page-views";
import { familyOf, partHref } from "@/lib/anime-parts";
import { nameKey } from "@/lib/name-key";
import { askedSeason, isSeasonTag } from "@/lib/season";
import { trackSearch } from "@/lib/track";
import { KIND_LABEL, label, loadTagIndex, searchQuery, suggestAll, toTag, understand, type Suggestion } from "@/lib/tag-index";

interface TagSearchProps {
    /** Étiquettes choisies ; « -cgi » exclut une étiquette. */
    tags: string[];
    /** Page où mène la recherche, et nom du paramètre qui porte les étiquettes. */
    basePath?: string;
    param?: string;
    /** Autres paramètres de l'adresse à garder (tri). */
    keep?: Record<string, string>;
    /** Sans titres d'anime : pour chercher dans une page d'anime. */
    withoutAnime?: boolean;
    /** Étiquette de la page elle-même, jamais proposée. */
    own?: string;
    /** Petit texte au-dessus de la barre. */
    hint?: React.ReactNode;
    placeholder?: string;
}

export function TagSearch({ tags, basePath = '/animations', param = 'search', keep = {}, withoutAnime = false, own, hint, placeholder = 'Search animator, series...' }: TagSearchProps) {
    const router = useRouter();
    const [pending, startTransition] = useTransition();
    const [value, setValue] = useState('');
    const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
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

    const notice = useSearchParams();
    const missed = (notice.get('missed') ?? '').slice(0, 80);
    const corrected = (notice.get('typed') ?? '').slice(0, 80);
    const otherAnime = (notice.get('other') ?? '').split(' ').filter(Boolean).slice(0, 3);

    const go = (next: string[], missed = '', otherAnime: string[] = [], corrected = '') => {
        const query = searchQuery(param, { tags: next, missed, otherAnime, typed: corrected }, keep);
        startTransition(() => router.push(query ? `${basePath}?${query}` : basePath));
    };

    const reset = () => {
        latest.current = '';
        setValue('');
        setSuggestions([]);
        setSelected(-1);
    };

    const add = async (text: string, picked = false) => {
        reset();
        if (!toTag(text).replace(/^-+/, '')) return;
        const index = await loadTagIndex();
        // « season 2 » tout court : celle de l'anime déjà affiché.
        const shown = own ?? tags.find(tag => index.byName.get(tag)?.[1] === 's');
        const onlySeason = shown && askedSeason(nameKey(text))?.rest === '';
        const root = shown && (familyOf(index.parts, shown)?.root ?? shown);
        const found = understand(index, onlySeason ? `${root!.replace(/_/g, ' ')} ${text}` : text, picked);
        const { tags: typed, missed, otherAnime } = found;
        // Le texte tapé, même quand une suggestion a été choisie.
        trackSearch(value.trim() || text, typed);
        // Sur la page d'un anime, taper son nom mène à la série : c'est le même.
        const isOwn = (tag: string) => tag === own || tag === `${own}_series`;
        const isAnime = (tag: string) => index.byName.get(tag)?.[1] === 's';
        const anime = typed.find(isAnime);
        // Une autre saison du même anime : on reste sur les pages d'anime.
        if (withoutAnime && anime && !isOwn(anime) && typed.every(tag => tag === anime || isSeasonTag(tag)) && familyOf(index.parts, anime)?.root === root) return startTransition(() => router.push(partHref(typed.join(' '), keep)));
        // La page est déjà celle d'un anime : un autre se cherche parmi tous les clips.
        if (withoutAnime && anime && !isOwn(anime)) return startTransition(() => router.push(`/animations?${searchQuery('search', found)}`));
        const added = typed.filter(tag => !(withoutAnime && isOwn(tag)) && tag !== own && !tags.includes(tag) && !tags.includes(`-${tag}`));
        if (!added.length && !missed) return;
        // Un clip n'appartient qu'à un seul anime : le nouveau remplace l'ancien.
        const kept = added.some(isAnime) ? tags.filter(tag => !isAnime(tag) && !isSeasonTag(tag)) : tags.filter(tag => !isSeasonTag(tag) || !added.some(isSeasonTag));
        go([...kept, ...added], missed, otherAnime, found.typed);
    };

    /** Une étiquette choisie passe de « avec » à « sans », et inversement. */
    const toggle = (tag: string) => go(tags.map(t => (t === tag ? (tag.startsWith('-') ? tag.slice(1) : `-${tag}`) : t)));

    const onChange = async (next: string) => {
        setValue(next);
        setSelected(-1);
        const query = toTag(next);
        latest.current = query;
        if (query.length < 2) return setSuggestions([]);
        const index = await loadTagIndex();
        if (latest.current !== query) return;
        const chosen = new Set(tags.map(t => t.replace(/^-/, '')));
        const shown = own ?? tags.find(tag => index.byName.get(tag)?.[1] === 's');
        setSuggestions(suggestAll(index, next, (name, kind) => !chosen.has(name) && name !== own && !(withoutAnime && kind === 's'), 8, shown));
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
            {hint && <p className="-mb-2 px-5 text-xs text-muted-foreground">{hint}</p>}
            <form
                role="search"
                className="relative"
                onSubmit={(e) => { e.preventDefault(); const choice = suggestions[selected]?.name; add(choice ?? value, choice !== undefined); }}
            >
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-muted-foreground pointer-events-none" aria-hidden="true" />
                <input
                    type="text"
                    role="combobox"
                    aria-label={placeholder.replace(/\.+$/, "")}
                    aria-expanded={suggestions.length > 0}
                    aria-controls="tag-suggestions"
                    aria-activedescendant={selected >= 0 ? `tag-suggestions-${selected}` : undefined}
                    aria-autocomplete="list"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder={placeholder}
                    className="w-full pl-12 pr-24 py-3.5 bg-card border border-border focus:border-white/35 focus:shadow-[0_0_0_4px_rgba(255,255,255,0.05),0_14px_34px_-10px_rgba(0,0,0,0.8)] rounded-full text-base text-foreground placeholder:text-muted-foreground focus:outline-none transition-[border-color,box-shadow] duration-300"
                    value={value}
                    onFocus={() => void loadTagIndex()}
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

                {suggestions.length > 0 && <SuggestionList id="tag-suggestions" suggestions={suggestions} selected={selected} onPick={name => add(name, true)} />}
            </form>

            {(missed || corrected || otherAnime.length > 0) && (
                <div role="status" className="text-sm text-muted-foreground space-y-1">
                    {corrected && tags.length > 0 && <p>Showing <span className="text-foreground">{tags.map(label).join(', ')}</span> for “{corrected}”.</p>}
                    {missed && <p>No tag matches <span className="text-foreground">“{missed}”</span>, so it was left out.</p>}
                    {otherAnime.length > 0 && (
                        <p>
                            A clip belongs to one anime only. Left out:{' '}
                            {otherAnime.map((tag, i) => (
                                <span key={tag}>
                                    {i > 0 && ', '}
                                    <Link href={`/animations?${new URLSearchParams({ search: tag })}`} prefetch={false} className="text-foreground underline underline-offset-4">{label(tag)}</Link>
                                </span>
                            ))}
                        </p>
                    )}
                    <TrackEmpty query={missed} />
                </div>
            )}

            {tags.length > 0 && (
                <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap gap-2.5">
                        {tags.map(tag => {
                            const excluded = tag.startsWith('-');
                            return (
                                <span key={tag} className={`inline-flex items-center rounded-full border text-sm font-medium ${excluded ? 'bg-rose-500/10 border-rose-400/40 text-rose-300' : 'bg-[#262630] border-white/20 text-foreground'}`}>
                                    <button
                                        type="button"
                                        onClick={() => toggle(tag)}
                                        disabled={isSeasonTag(tag)}
                                        aria-pressed={excluded}
                                        aria-label={excluded ? `Include ${label(tag)} again` : `Exclude ${label(tag)}`}
                                        title={excluded ? 'Click to include it again' : 'Click to exclude it'}
                                        className="inline-flex items-center gap-1.5 pl-3.5 pr-1.5 py-1.5 rounded-l-full hover:opacity-80"
                                    >
                                        {excluded && <Minus className="w-3.5 h-3.5" aria-hidden="true" />}
                                        <span className={excluded ? 'line-through decoration-rose-300/70' : ''}>{label(tag)}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => go(tags.filter(t => t !== tag))}
                                        aria-label={`Remove ${label(tag)}`}
                                        className="pl-1 pr-3 py-1.5 rounded-r-full opacity-70 hover:opacity-100"
                                    >
                                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                </span>
                            );
                        })}
                        {tags.length > 1 && (
                            <button type="button" onClick={() => go([])} className="px-3 py-1.5 text-sm text-rose-400 font-medium hover:text-rose-300">
                                Clear all
                            </button>
                        )}
                    </div>
                    {!tags.every(isSeasonTag) && <p className="text-xs text-muted-foreground">Click a tag to exclude it.</p>}
                </div>
            )}
        </div>
    );
}

/** Liste des suggestions, avec le genre et le nombre de clips de chacune. */
export function SuggestionList({ id, suggestions, selected, onPick }: { id: string; suggestions: Suggestion[]; selected: number; onPick: (name: string) => void }) {
    return (
        <ul id={id} role="listbox" className="rise absolute top-[calc(100%+8px)] left-0 right-0 bg-card/95 backdrop-blur-md border border-border rounded-2xl overflow-hidden z-50 p-1.5 shadow-2xl text-left">
            {suggestions.map(({ name, kind, count, via, title }, i) => (
                <li
                    key={name}
                    id={`${id}-${i}`}
                    role="option"
                    aria-selected={i === selected}
                    onMouseDown={(e) => { e.preventDefault(); onPick(name); }}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm text-foreground cursor-pointer hover:bg-surface-muted ${i === selected ? 'bg-surface-muted' : ''}`}
                >
                    <span className="min-w-0 flex-1 truncate">
                        {title ?? label(name)}
                        {via && !(title ?? label(name)).includes(label(via).toLowerCase()) && <span className="ml-1.5 text-xs text-muted-foreground">({label(via)})</span>}
                    </span>
                    <span className="shrink-0 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{KIND_LABEL[kind]}</span>
                    <span className="shrink-0 w-16 text-right text-xs tabular-nums text-muted-foreground">{count.toLocaleString('en-US')}</span>
                </li>
            ))}
        </ul>
    );
}
