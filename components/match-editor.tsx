"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type { ClipPlayerHandle } from "@/components/clip-player";
import { api, errorCode } from "@/lib/account";
import { drawingsIn, holdDrawing, piecesOf } from "@/lib/drawings";
import type { FrameReader } from "@/lib/frame-reader";
import { recordOf, type Rates } from "@/lib/match-record";
import type { Piece } from "@/lib/pieces";

interface MatchEditorProps {
    pair: string;
    clips: [number, number];
    left: RefObject<ClipPlayerHandle | null>;
    right: RefObject<ClipPlayerHandle | null>;
    films: [FrameReader, FrameReader];
    pieces: Piece[] | null;
    fps?: Rates | undefined;
    /** Quelque chose n'est pas encore enregistré. */
    changed: boolean;
    canUndo: boolean;
    /** Arrête la lecture, et garde ou non le dessin immobile pendant qu'on avance dans l'animation. */
    onHold: (held: boolean) => void;
    onChange: (pieces: Piece[]) => void;
    onUndo: () => void;
    onSaved: () => void;
    /** Refait la recherche, comme si rien n'était enregistré. */
    onSearch: () => void;
}

const small = "btn-smooth rounded-full border border-white/15 bg-surface-muted px-3 py-1.5 text-xs font-semibold text-foreground hover:border-white/35 disabled:opacity-40 touch-manipulation";
const strong = "btn-smooth rounded-full bg-foreground px-3 py-1.5 text-xs font-semibold text-background hover:bg-white touch-manipulation";
const startsOf = (film: FrameReader) => [...Array.from({ length: film.count }, (_, order) => film.start(order)), film.duration];

/** Admin seulement : corrige le calage image par image. Rien n'est gardé avant « Enregistrer ». */
export function MatchEditor({ pair, clips, left, right, films: [filmA, filmB], pieces, fps, changed, canUndo, onHold, onChange, onUndo, onSaved, onSearch }: MatchEditorProps) {
    const placeRef = useRef<HTMLSpanElement>(null);
    /** Dessin en train d'être tenu, et image où il commence ; -1 pour « pas de dessin ». */
    const [held, setHeld] = useState<{ image: number; drawing: number } | null>(null);
    const [message, setMessage] = useState('');

    const here = () => {
        const [a, b] = [left.current, right.current];
        return a && b && { image: filmA.at(a.time()), drawing: filmB.at(b.time()), offset: b.time() - a.time() };
    };

    useEffect(() => {
        let request = 0;
        const update = () => {
            request = requestAnimationFrame(update);
            const [a, b, place] = [left.current, right.current, placeRef.current];
            if (!a || !b || !place) return;
            const text = `Image ${filmA.at(a.time()) + 1}, dessin ${filmB.at(b.time()) + 1}`;
            if (place.textContent !== text) place.textContent = text;
        };
        request = requestAnimationFrame(update);
        return () => cancelAnimationFrame(request);
    }, [left, right, filmA, filmB]);

    const change = (edit: (drawings: number[], startsA: number[], startsB: number[]) => number[]) => {
        const [startsA, startsB] = [startsOf(filmA), startsOf(filmB)];
        const drawings = pieces ? drawingsIn(pieces, startsA, startsB) : startsA.slice(1).map(() => -1);
        const next = piecesOf(edit(drawings, startsA, startsB), startsA, startsB);
        setMessage(next.length ? '' : 'Il faut garder au moins un dessin.');
        if (next.length) onChange(next);
    };

    const begin = (none: boolean) => {
        onHold(true);
        const now = here();
        setMessage('');
        if (now) setHeld({ image: now.image, drawing: none ? -1 : now.drawing });
    };
    const finish = (keep: boolean) => {
        const now = here();
        if (keep && held && now) change(drawings => holdDrawing(drawings, Math.min(held.image, now.image), Math.max(held.image, now.image), held.drawing));
        onHold(false);
        setHeld(null);
    };
    const shiftAll = () => {
        onHold(false);
        const now = here();
        if (!now) return;
        change((_, startsA, startsB) => drawingsIn([{ from: 0, to: startsA.at(-1)!, offset: now.offset }], startsA, startsB));
    };
    const save = async () => {
        if (!pieces) return;
        try {
            await api(`admin/matches/${pair}/save`, 'POST', { clips, result: recordOf(pieces, fps) });
            onSaved();
            setMessage('Enregistré pour tout le monde.');
        } catch (error) {
            setMessage(`Pas enregistré (${errorCode(error)}).`);
        }
    };

    return (
        <details className="self-center mt-6 w-full max-w-xl rounded-2xl border border-white/15 bg-black/85 px-4 py-2 text-sm text-muted-foreground" onToggle={event => { if (!event.currentTarget.open && held) finish(false); }}>
            <summary className="cursor-pointer text-center text-xs font-semibold text-foreground">Corriger le calage (admin){changed && ' · pas encore enregistré'}</summary>
            <div className="flex flex-col items-center gap-3 pt-3 pb-2 text-center">
                <span ref={placeRef} className="tabular-nums text-foreground" />
                {held ? (
                    <>
                        <p className="text-xs">{held.drawing < 0 ? `Pas de dessin à partir de l'image ${held.image + 1}.` : `Le dessin ${held.drawing + 1} commence à l'image ${held.image + 1}.`} Avance jusqu&apos;à la dernière image concernée, puis valide.</p>
                        <div className="flex flex-wrap justify-center gap-2">
                            <button type="button" onClick={() => finish(true)} className={strong}>Jusqu&apos;à cette image</button>
                            <button type="button" onClick={() => finish(false)} className={small}>Annuler</button>
                        </div>
                    </>
                ) : (
                    <>
                        <p className="text-xs">Mets-toi sur une image, change le dessin de droite s&apos;il n&apos;est pas bon, puis dis combien de temps il reste.</p>
                        <div className="flex flex-wrap justify-center gap-2">
                            <button type="button" onClick={() => begin(false)} className={small}>Ce dessin commence ici</button>
                            <button type="button" onClick={() => begin(true)} className={small}>Pas de dessin à partir d&apos;ici</button>
                            <button type="button" onClick={shiftAll} className={small}>Même décalage pour toute la vidéo</button>
                        </div>
                        <div className="flex flex-wrap justify-center gap-2">
                            <button type="button" onClick={onUndo} disabled={!canUndo} className={small}>Annuler la dernière correction</button>
                            <button type="button" onClick={onSearch} className={small}>Refaire la recherche automatique</button>
                            {changed && pieces && <button type="button" onClick={() => void save()} className={strong}>Enregistrer pour tout le monde</button>}
                        </div>
                    </>
                )}
                {message && <p role="status" className="text-xs text-foreground">{message}</p>}
            </div>
        </details>
    );
}
