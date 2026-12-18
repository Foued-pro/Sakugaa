"use client";

import { Columns2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ClipCompare } from "@/components/clip-compare";
import { Thumbnail, thumbnailClass } from "@/components/clip-thumbnail";
import { LinkPending } from "@/components/link-pending";
import type { ClipVersion } from "@/app/type/sakugabooru";
import { track } from "@/lib/track";

const pill = "btn-smooth inline-flex items-center justify-center gap-2 h-10 shrink-0 rounded-full border border-border bg-surface-muted text-sm font-semibold text-foreground hover:border-white/35";

function Group({ title, versions, currentId, className = '' }: { title: string; versions: ClipVersion[]; currentId: number; className?: string }) {
    return (
        <div className={`min-w-0 ${className}`}>
            <h3 className="text-sm text-muted-foreground mb-3">
                {title}{versions.length > 1 && <span className="tabular-nums"> ({versions.length})</span>}
            </h3>
            <ul className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]">
                {versions.map(version => {
                    const current = version.id === currentId;
                    return (
                        <li key={version.id} className="shrink-0 w-44 sm:w-52">
                            <Link href={`/clips/${version.id}`} prefetch={false} aria-current={current ? 'page' : undefined} className={thumbnailClass(current)}>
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

const OPEN_COMPARE = 'sakugaa:compare';

/** À côté de Download ; la fenêtre elle-même appartient à ClipVersions. */
export function CompareButton() {
    return (
        <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_COMPARE))} className="btn-smooth flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold bg-foreground text-background hover:bg-white">
            <Columns2 size={18} aria-hidden="true" />
            Compare
        </button>
    );
}

/** La vidéo de la page ne prend plus la connexion pendant la comparaison ; renvoie de quoi la remettre. */
function stopLoading(video: HTMLVideoElement): (() => void) | null {
    const { src, currentTime, networkState } = video;
    if (networkState !== HTMLMediaElement.NETWORK_LOADING || !src) return null;
    video.removeAttribute('src');
    video.load();
    return () => {
        video.addEventListener('loadedmetadata', () => {
            video.pause();
            video.currentTime = currentTime;
        }, { once: true });
        video.src = src;
    };
}

/**
 * Les versions d'un même plan : l'animation terminée et les dessins qui ont servi
 * à la faire, avec une vue côte à côte pour les étudier ensemble.
 */
export function ClipVersions({ versions, currentId }: { versions: ClipVersion[]; currentId: number }) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    const [comparing, setComparing] = useState(false);
    /** Autre version demandée par le lien (« &with= »), depuis /admin. */
    const [wanted, setWanted] = useState(0);
    const resume = useRef<(() => void)[]>([]);

    useEffect(() => {
        const open = (from: 'clip' | 'link') => {
            document.querySelectorAll('video').forEach(video => {
                video.pause();
                const release = stopLoading(video);
                if (release) resume.current.push(release);
            });
            setWanted(Number(new URLSearchParams(window.location.search).get('with')));
            setComparing(true);
            dialogRef.current?.showModal();
            track('compare', from);
        };
        const onButton = () => open('clip');
        window.addEventListener(OPEN_COMPARE, onButton);
        track('comparable');
        // Lien direct vers la comparaison, depuis l'accueil.
        const request = new URLSearchParams(window.location.search).has('compare') ? requestAnimationFrame(() => open('link')) : 0;
        return () => {
            cancelAnimationFrame(request);
            window.removeEventListener(OPEN_COMPARE, onButton);
        };
    }, []);

    const current = versions.find(version => version.id === currentId);
    if (!current) return null;

    const finished = versions.filter(version => !version.stage);
    const drawings = versions.filter(version => version.stage);
    const mixed = finished.length > 0 && drawings.length > 0;
    const left = mixed ? finished : [current];
    const right = mixed ? drawings : versions.filter(version => version.id !== currentId);
    const pick = (side: ClipVersion[]) => side.find(version => version.id === currentId) ?? side.find(version => version.id === wanted) ?? side[0] ?? current;

    return (
        <section aria-labelledby="versions-title">
            <h2 id="versions-title" className="mb-4 text-lg font-bold text-foreground">
                {mixed ? 'From drawings to screen' : 'Other versions'}
            </h2>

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
                onClose={() => {
                    setComparing(false);
                    resume.current.splice(0).forEach(run => run());
                }}
                className="fixed inset-0 m-0 w-full h-full max-w-none max-h-none overflow-y-auto bg-black/75 backdrop-blur-md text-foreground p-4 sm:p-6 lg:p-8"
            >
                {comparing && (
                    <div className="max-w-[2100px] min-h-full mx-auto flex flex-col">
                        <div className="flex items-center justify-between gap-3 mb-6">
                            <p className="min-w-0 text-lg sm:text-xl font-bold truncate">{current.title}</p>
                            <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close" className={`${pill} w-10`}>
                                <X size={18} aria-hidden="true" />
                            </button>
                        </div>
                        <ClipCompare
                            left={{ title: mixed ? 'Finished animation' : 'This clip', versions: left, initial: pick(left) }}
                            right={{ title: mixed ? 'Drawings' : 'Other version', versions: right, initial: pick(right) }}
                        />
                    </div>
                )}
            </dialog>
        </section>
    );
}
