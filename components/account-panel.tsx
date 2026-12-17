"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { AvatarPicker } from "@/components/avatar";
import { GoogleButton } from "@/components/google-button";
import { Moderation } from "@/components/moderation";
import { api, errorCode, setAccount, useAccount, type Account } from "@/lib/account";
import { NAME_PATTERN } from "@/lib/account-rules";
import { forgetFavorites } from "@/lib/favorites";

const card = "rounded-2xl border border-border bg-card p-6 md:p-7";
export const quietButton = "btn-smooth px-5 py-2.5 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35 hover:bg-white/[0.06] disabled:opacity-60";

const MESSAGES: Record<string, string> = {
    signin: 'Sign-in did not complete. Please try again.',
    blocked: 'This account has been blocked. You can write to us through the contact form.',
    slow: 'Too many attempts. Please wait a minute.',
    invalid: 'Use 3 to 20 letters, numbers or underscores. Some names are reserved.',
    taken: 'This name is already taken.',
};
const explain = (code: string) => MESSAGES[code] ?? 'Something went wrong. Please try again.';

/** Page du site où revenir après le choix du pseudo. */
const localPath = (path: string | null) => path && /^\/(?![/\\])/.test(path) ? path : null;

function NameForm({ account, next }: { account: Account; next: string | null }) {
    const router = useRouter();
    const [status, setStatus] = useState<{ text: string; failed?: boolean } | null>(null);

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        try {
            const { name } = await api<{ name: string }>('me/name', 'PUT', { name: new FormData(event.currentTarget).get('name') });
            setAccount({ ...account, name });
            if (next) router.push(next);
            else setStatus({ text: 'Saved.' });
        } catch (error) {
            setStatus({ text: explain(errorCode(error)), failed: true });
        }
    }

    return (
        <form onSubmit={submit} className={card}>
            <AvatarPicker account={account} />
            <label htmlFor="name" className="block mt-7 text-lg font-bold text-foreground">{account.name ? 'Your name' : 'Choose a name'}</label>
            <p className="mt-1 text-sm text-muted-foreground">Your name and picture are shown next to your comments. The picture is optional, and you do not have to use your real name.</p>
            <div className="flex flex-wrap gap-3 mt-4">
                <input id="name" name="name" key={account.name} defaultValue={account.name ?? ''} required pattern={NAME_PATTERN} maxLength={20} autoComplete="off" spellCheck={false} title="3 to 20 letters, numbers or underscores" className="flex-1 min-w-48 h-11 rounded-full border border-border bg-background px-5 text-base text-foreground focus:border-white/40 focus:outline-none" />
                <button type="submit" className="btn-smooth h-11 px-6 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white">Save</button>
            </div>
            <p role="status" className={`mt-3 text-sm ${status?.failed ? 'text-rose-400' : 'text-muted-foreground'}`}>{status?.text}</p>
        </form>
    );
}

function SessionCard({ account }: { account: Account }) {
    const [problem, setProblem] = useState('');
    const [confirming, setConfirming] = useState(false);

    const leave = async (path: string, method: string) => {
        setProblem('');
        try {
            await api(path, method);
            forgetFavorites();
            setAccount(null);
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    return (
        <section className={card}>
            <h2 className="text-lg font-bold text-foreground">Your account</h2>
            <p className="mt-1 text-sm text-muted-foreground break-all">Account ID: {account.id}</p>
            <div className="flex flex-wrap gap-3 mt-5">
                <button type="button" className={quietButton} onClick={() => void leave('auth/signout', 'POST')}>Sign out</button>
                <button type="button" className={quietButton} onClick={() => void leave('auth/signout/everywhere', 'POST')}>Sign out on all devices</button>
            </div>

            <div className="mt-7 pt-6 border-t border-border">
                {confirming ? (
                    <>
                        <p className="text-sm text-foreground">This deletes your account, picture, favorites and comments. It cannot be undone.</p>
                        <div className="flex flex-wrap gap-3 mt-4">
                            <button type="button" className="btn-smooth px-5 py-2.5 rounded-full text-sm font-semibold bg-rose-500 text-white hover:bg-rose-400" onClick={() => void leave('me', 'DELETE')}>Delete everything</button>
                            <button type="button" className={quietButton} onClick={() => setConfirming(false)}>Cancel</button>
                        </div>
                    </>
                ) : (
                    <button type="button" className="text-sm text-rose-400 underline underline-offset-4 hover:text-rose-300" onClick={() => setConfirming(true)}>Delete my account</button>
                )}
            </div>
            {problem === 'recent' ? (
                <div role="alert" className="mt-5">
                    <p className="mb-3 text-sm text-foreground">For your safety, please sign in again before deleting your account.</p>
                    <GoogleButton next="/account" />
                </div>
            ) : problem && <p role="alert" className="mt-5 text-sm text-rose-400">{explain(problem)}</p>}
        </section>
    );
}

export function AccountPanel() {
    const account = useAccount();
    const params = useSearchParams();
    const error = params.get('error');

    if (account === undefined) return null;
    if (!account) {
        return (
            <div className={card}>
                {error && <p role="alert" className="mb-5 text-sm text-rose-400">{explain(error)}</p>}
                <p className="text-foreground">Keep your favorites on all your devices and comment on clips.</p>
                <p className="mt-2 mb-6 text-sm text-muted-foreground">
                    You choose your own name and picture. Google only confirms that it is you: we never receive your email, real name or Google photo, and there is no password on this site.
                </p>
                <GoogleButton next={localPath(params.get('next')) ?? '/account'} />
                <p className="mt-6 text-xs text-muted-foreground">
                    You must be at least 15. By continuing, you accept the <Link href="/legal#comments" className="underline underline-offset-4 hover:text-foreground">comment rules</Link> and the <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">privacy policy</Link>.
                </p>
            </div>
        );
    }
    return (
        <div className="space-y-6">
            <NameForm account={account} next={localPath(params.get('next'))} />
            <SessionCard account={account} />
            {account.admin && <Moderation />}
        </div>
    );
}
