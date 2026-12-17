"use client";

import { Columns2, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { ClipImage } from "@/components/clip-image";
import { ClipPlayer } from "@/components/clip-player";
import { LinkPending } from "@/components/link-pending";
import type { ClipVersion } from "@/app/type/sakugabooru";

const pill = "btn-smooth inline-flex items-center justify-center gap-2 h-10 shrink-0 rounded-full border border-border bg-surface-muted text-sm font-semibold text-foreground hover:border-white/35";

/** Légende courte : l'étape pour un dessin, l'animateur pour une animation terminée. */
const caption = (version: ClipVersion) => version.stage ?? (version.animators || 'Finished animation');

function Thumbnail({ version, current }: { version: ClipVersion; current: boolean }) {
    return (
        <>
            <span className={`absolute inset-0 ${version.explicit && !current ? 'blur-xl scale-110' : ''}`}>
                <ClipImage frame={version.frame} poster={version.poster} alt="" />
            </span>
            <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
            <span className="absolute inset-x-3 bottom-2.5 text-left text-xs font-semibold text-white truncate">{caption(version)}</span>
        </>
    );
}

const thumbnail = (current: boolean) =>
    `relative block aspect-video shrink-0 overflow-hidden rounded-xl border bg-card transition-colors duration-200 ${current ? 'border-white' : 'border-border hover:border-white/40'}`;

function Group({ title, versions, currentId, className = '' }: { title: string; versions: ClipVersion[]; currentId: number; className?: string }) {
    return (
        <div className={`min-w-0 ${className}`}>
            <h3 className="text-sm text-muted-foreground mb-3">
                {title}{versions.length > 1 && <span className="tabular-nums"> ({versions.length})</span>}
            </h3>
            <ul className="flex gap-3 overflow-x-auto pb-2">
                {versions.map(version => {
                    const current = version.id === currentId;
                    return (
                        <li key={version.id} className="shrink-0 w-44 sm:w-52">
                            <Link href={`/clips/${version.id}`} prefetch={false} aria-current={current ? 'page' : undefined} className={thumbnail(current)}>
                                <Thumbnail version={version} current={current} />
                                {current && <span className="absolute top-2 left-2 rounded-full bg-foreground text-background px-2 py-0.5 text-[11px] font-bold">Watching</span>}
                                <LinkPending />
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

function Side({ title, versions, initial }: { title: string; versions: ClipVersion[]; initial: ClipVersion }) {
    const [selected, setSelected] = useState(initial);
    return (
        <section className="min-w-0">
            <h3 className="flex items-baseline gap-2 mb-3 font-bold text-foreground">
                <span className="shrink-0">{title}</span>
                <span className="min-w-0 text-sm font-normal text-muted-foreground truncate">{caption(selected) !== title && caption(selected)}</span>
            </h3>
            <div className="rounded-2xl overflow-hidden bg-black border border-border">
                {selected.isVideo ? (
                    <ClipPlayer key={selected.id} clipId={selected.id} src={selected.videoSrc} poster={selected.frame || selected.poster} width={16} height={9} title={`${selected.title}, ${caption(selected)}`} />
                ) : (
                    <a href={selected.imageSrc} target="_blank" rel="noopener noreferrer" title="Open the full image">
                        <img src={selected.imageSrc} alt={`${selected.title}, ${caption(selected)}`} className="block w-full aspect-video object-contain" />
                    </a>
                )}
            </div>
            {versions.length > 1 && (
                <ul className="flex gap-2 overflow-x-auto mt-3 pb-2">
                    {versions.map(version => (
                        <li key={version.id} className="shrink-0 w-32">
                            <button type="button" aria-pressed={version.id === selected.id} onClick={() => setSelected(version)} className={`w-full ${thumbnail(version.id === selected.id)}`}>
                                <Thumbnail version={version} current={version.id === selected.id} />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

/**
 * Les versions d'un même plan : l'animation terminée et les dessins qui ont servi
 * à la faire, avec une vue côte à côte pour les étudier ensemble.
 */
export function ClipVersions({ versions, currentId }: { versions: ClipVersion[]; currentId: number }) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [comparing, setComparing] = useState(false);

    const current = versions.find(version => version.id === currentId);
    if (!current) return null;

    const finished = versions.filter(version => !version.stage);
    const drawings = versions.filter(version => version.stage);
    const mixed = finished.length > 0 && drawings.length > 0;
    const left = mixed ? finished : [current];
    const right = mixed ? drawings : versions.filter(version => version.id !== currentId);
    const pick = (side: ClipVersion[]) => side.find(version => version.id === currentId) ?? side[0] ?? current;

    const open = () => {
        document.querySelectorAll('video').forEach(video => video.pause());
        setComparing(true);
        dialogRef.current?.showModal();
    };
    const restart = () => {
        dialogRef.current?.querySelectorAll('video').forEach(video => {
            video.currentTime = 0;
            video.play().catch(() => undefined);
        });
    };

    return (
        <section aria-labelledby="versions-title">
            <div className="flex items-center justify-between gap-4 mb-4">
                <h2 id="versions-title" className="text-lg font-bold text-foreground">
                    {mixed ? 'From drawings to screen' : 'Other versions'}
                </h2>
                <button type="button" onClick={open} className={`${pill} px-4`}>
                    <Columns2 size={16} aria-hidden="true" />
                    Compare
                </button>
            </div>

            {mixed ? (
                <div className="flex flex-col sm:flex-row gap-5 sm:gap-6">
                    <Group title="Finished animation" versions={finished} currentId={currentId} className="sm:shrink-0 sm:max-w-[50%]" />
                    <div aria-hidden="true" className="hidden sm:block w-px shrink-0 bg-border" />
                    <Group title="Drawings" versions={drawings} currentId={currentId} className="sm:flex-1" />
                </div>
            ) : (
                <Group title={drawings.length ? 'Drawings' : 'Finished animation'} versions={versions} currentId={currentId} />
            )}

            <dialog
                ref={dialogRef}
                aria-label="Compare versions"
                onClose={() => setComparing(false)}
                className="fixed inset-0 m-0 w-full h-full max-w-none max-h-none overflow-y-auto bg-background text-foreground p-4 sm:p-6 lg:p-8"
            >
                {comparing && (
                    <div className="max-w-[2100px] min-h-full mx-auto flex flex-col">
                        <div className="flex items-center justify-between gap-3 mb-6">
                            <p className="min-w-0 text-lg sm:text-xl font-bold truncate">{current.title}</p>
                            <div className="flex items-center gap-2 shrink-0">
                                <button type="button" onClick={restart} className={`${pill} px-4`}>Restart</button>
                                <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close" className={`${pill} w-10`}>
                                    <X size={18} aria-hidden="true" />
                                </button>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 my-auto">
                            <Side title={mixed ? 'Finished animation' : 'This clip'} versions={left} initial={pick(left)} />
                            <Side title={mixed ? 'Drawings' : 'Other version'} versions={right} initial={pick(right)} />
                        </div>
                    </div>
                )}
            </dialog>
        </section>
    );
}
