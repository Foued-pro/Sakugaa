"use client";

import { useState } from "react";
import type { WrongFrame } from "@/lib/match-record";
import { rateMatch } from "@/lib/match-store";

interface MatchOpinionProps {
    pair: string;
    clips: [number, number];
    question: string;
    /** Arrête la lecture et donne l'image affichée ; absent pour un dessin fixe. */
    wrongFrame?: (() => WrongFrame | null) | undefined;
}

const small = "btn-smooth rounded-full border border-white/15 bg-surface-muted px-3 py-1 text-xs font-semibold text-foreground hover:border-white/35 touch-manipulation";
const FAILED = 'That didn\'t go through. Please try again later.';
/** Réponses données depuis l'ouverture du site : la question n'est pas reposée. */
const answered = new Set<string>();

/** La recherche peut se tromper : le visiteur dit si le résultat est bon et, sinon, à quelles images. */
export function MatchOpinion({ pair, clips, question, wrongFrame }: MatchOpinionProps) {
    const [before] = useState(() => answered.has(pair));
    const [step, setStep] = useState<'ask' | 'frames' | 'end'>('ask');
    const [message, setMessage] = useState('');

    const rate = async (good: boolean) => {
        const sent = await rateMatch(pair, clips, good);
        if (sent) answered.add(pair);
        const more = sent && !good && wrongFrame;
        setMessage(!sent ? FAILED : good ? 'Thanks!' : more ? 'Stop on a frame where the drawing is wrong, then mark it.' : 'Thanks, I\'ll take a look.');
        setStep(more ? 'frames' : 'end');
    };
    const mark = async () => {
        const wrong = wrongFrame?.();
        if (!wrong) return;
        const sent = await rateMatch(pair, clips, false, wrong);
        setMessage(sent ? `Frame ${wrong.frame} marked. Mark another one if you see it.` : FAILED);
    };

    if (before) return null;
    return (
        <div role="status" className="flex flex-wrap items-center justify-center gap-2 px-3 py-1 rounded-2xl bg-black/70 text-sm text-center text-muted-foreground">
            {step === 'ask' ? question : message}
            {step === 'ask' && (
                <>
                    <button type="button" onClick={() => void rate(true)} className={small}>Yes</button>
                    <button type="button" onClick={() => void rate(false)} className={small}>No</button>
                </>
            )}
            {step === 'frames' && (
                <>
                    <button type="button" onClick={() => void mark()} className={small}>Mark this frame</button>
                    <button type="button" onClick={() => { setMessage('Thanks, I\'ll take a look.'); setStep('end'); }} className={small}>Done</button>
                </>
            )}
        </div>
    );
}
