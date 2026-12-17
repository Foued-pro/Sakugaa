"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { ApiError, errorCode, setAccount, type Account } from "@/lib/account";
import { AVATAR_MAX_BYTES, AVATAR_SIZE } from "@/lib/account-rules";

/** Photo choisie, sinon l'initiale. */
export function Avatar({ avatar, name, className = 'w-9 h-9 text-sm' }: { avatar: string | null; name: string | null; className?: string }) {
    return (
        <span aria-hidden="true" className={`shrink-0 flex items-center justify-center overflow-hidden rounded-full bg-[#2C2C38] font-bold uppercase text-foreground ${className}`}>
            {avatar ? <img src={`/api/avatar/${avatar}`} alt="" width={AVATAR_SIZE} height={AVATAR_SIZE} loading="lazy" className="w-full h-full object-cover" /> : name?.[0] ?? '?'}
        </span>
    );
}

/** Recadrée et redessinée ici : le fichier d'origine et ses informations (lieu, appareil) ne partent jamais. */
async function shrink(file: File): Promise<Blob> {
    const image = await createImageBitmap(file);
    const side = Math.min(image.width, image.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = AVATAR_SIZE;
    const context = canvas.getContext('2d');
    if (!context || !side) throw new ApiError('image');
    context.fillStyle = '#2C2C38';
    context.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    image.close();
    for (const quality of [0.88, 0.7, 0.5]) {
        const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (blob && blob.size <= AVATAR_MAX_BYTES) return blob;
    }
    throw new ApiError('image');
}

async function send(method: 'PUT' | 'DELETE', body?: Blob): Promise<string | null> {
    const response = await fetch('/api/me/avatar', { method, ...(body && { body, headers: { 'Content-Type': 'image/jpeg' } }) });
    const data = await response.json().catch(() => ({})) as { avatar?: string; error?: string };
    if (!response.ok) throw new ApiError(data.error ?? 'server');
    return data.avatar ?? null;
}

export function AvatarPicker({ account }: { account: Account }) {
    const input = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState('');

    const change = async (work: () => Promise<string | null>) => {
        setBusy(true);
        setProblem('');
        try {
            setAccount({ ...account, avatar: await work() });
        } catch (error) {
            setProblem(errorCode(error) === 'slow' ? 'Too many changes. Please wait a minute.' : 'This picture could not be used. Please try another one.');
        }
        setBusy(false);
    };

    const pick = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void change(async () => send('PUT', await shrink(file)));
    };

    return (
        <div>
            <div className="flex items-center gap-5">
                <Avatar avatar={account.avatar} name={account.name} className="w-20 h-20 text-2xl" />
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                    <button type="button" disabled={busy} onClick={() => input.current?.click()} className="btn-smooth px-5 py-2.5 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35 disabled:opacity-60">
                        {account.avatar ? 'Change picture' : 'Add a picture'}
                    </button>
                    {account.avatar && <button type="button" disabled={busy} onClick={() => void change(() => send('DELETE'))} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">Remove</button>}
                    <input ref={input} type="file" accept="image/*" hidden onChange={pick} />
                </div>
            </div>
            <p role="alert" className="mt-3 text-sm text-rose-400 empty:hidden">{problem}</p>
        </div>
    );
}
