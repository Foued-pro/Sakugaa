"use client";

import { useState } from "react";
import { api, errorCode } from "@/lib/account";
import type { MatchRecord } from "@/lib/match-record";
import { rateMatch } from "@/lib/match-store";

interface MatchOpinionProps {
    pair: string;
    clips: [number, number];
    question: string;
    /** Un calage est affiché : on peut demander s'il est bon. */
    asked: boolean;
    /** Admin seulement : image choisie à la main pour un dessin fixe, à garder pour tout le monde. */
    handMade?: (() => MatchRecord | null) | undefined;
}

const small = "btn-smooth rounded-full border border-white/15 bg-surface-muted px-3 py-1 text-xs font-semibold text-foreground hover:border-white/35 touch-manipulation";
const THANKS = {
    good: 'Thanks!',
    bad: 'Thanks, I\'ll take a look. You can still line it up by hand.',
    failed: 'That didn\'t go through. Please try again later.',
};
/** Réponses données depuis l'ouverture du site : la question n'est pas reposée. */
const answered = new Set<string>();

/** La recherche peut se tromper : le visiteur dit si le résultat est bon. */
export function MatchOpinion({ pair, clips, question, asked, handMade }: MatchOpinionProps) {
    const [before] = useState(() => answered.has(pair));
    const [answer, setAnswer] = useState<keyof typeof THANKS | null>(null);
    const [saved, setSaved] = useState('');

    const rate = async (good: boolean) => {
        const sent = await rateMatch(pair, clips, good);
        if (sent) answered.add(pair);
        setAnswer(!sent ? 'failed' : good ? 'good' : 'bad');
    };
    const save = async () => {
        const result = handMade?.();
        if (!result) return;
        try {
            await api(`admin/matches/${pair}/save`, 'POST', { clips, result });
            setSaved('Enregistré pour tout le monde. Recharge la page pour le voir.');
        } catch (error) {
            setSaved(`Pas enregistré (${errorCode(error)}).`);
        }
    };

    return (
        <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
            {asked && !before && (
                <div role="status" className="flex items-center gap-2 px-3 py-1 rounded-full bg-black/70">
                    {answer ? THANKS[answer] : (
                        <>
                            {question}
                            <button type="button" onClick={() => void rate(true)} className={small}>Yes</button>
                            <button type="button" onClick={() => void rate(false)} className={small}>No</button>
                        </>
                    )}
                </div>
            )}
            {handMade && (
                <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-1 rounded-2xl bg-black/70">
                    {saved || (
                        <button type="button" onClick={() => void save()} className={small}>Enregistrer cette image</button>
                    )}
                </div>
            )}
        </div>
    );
}
