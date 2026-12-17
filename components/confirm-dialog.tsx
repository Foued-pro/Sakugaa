"use client";

import { Trash2, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef } from "react";

interface ConfirmDialogProps {
    title: string;
    text: string;
    icon?: LucideIcon;
    /** Texte du bouton qui confirme. */
    action: string;
    onConfirm: () => void;
    onClose: () => void;
}

/** Confirmation d'une action importante. À afficher seulement quand elle est demandée. */
export function ConfirmDialog({ title, text, icon: Icon = Trash2, action, onConfirm, onClose }: ConfirmDialogProps) {
    const ref = useRef<HTMLDialogElement>(null);
    const id = useId();

    useEffect(() => {
        const dialog = ref.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);

    return (
        <dialog
            ref={ref}
            aria-labelledby={`${id}-title`}
            aria-describedby={`${id}-text`}
            onCancel={event => { event.preventDefault(); onClose(); }}
            onClick={event => { if (event.target === event.currentTarget) onClose(); }}
            className="m-auto w-[calc(100%-2.5rem)] max-w-sm rounded-3xl border border-white/15 bg-card p-0 text-foreground shadow-[0_24px_80px_rgba(0,0,0,0.7)] backdrop:bg-black/70 backdrop:backdrop-blur-sm"
        >
            <div className="rise p-7 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/15 text-rose-400">
                    <Icon size={22} aria-hidden="true" />
                </span>
                <h2 id={`${id}-title`} className="mt-5 text-xl font-bold tracking-tight">{title}</h2>
                <p id={`${id}-text`} className="mt-2 text-sm leading-relaxed text-muted-foreground">{text}</p>
                {/* « Cancel » en premier : c'est lui qui répond à la touche Entrée. */}
                <div className="mt-7 grid grid-cols-2 gap-3">
                    <button type="button" onClick={onClose} className="btn-smooth h-11 rounded-full border border-border bg-surface-muted text-sm font-semibold hover:border-white/35">Cancel</button>
                    <button type="button" onClick={() => { onClose(); onConfirm(); }} className="btn-smooth h-11 rounded-full bg-rose-500 text-sm font-semibold text-white hover:bg-rose-400">{action}</button>
                </div>
            </div>
        </dialog>
    );
}
