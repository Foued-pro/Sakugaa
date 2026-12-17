"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { Avatar } from "@/components/avatar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { GoogleButton } from "@/components/google-button";
import { api, errorCode, useAccount } from "@/lib/account";
import { COMMENT_MAX, REPORT_REASONS, type ReportReason } from "@/lib/account-rules";

interface Comment { id: number; body: string; createdAt: number; name: string; avatar: string | null; mine: boolean }

const small = "text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

const explain = (code: string) =>
    code === 'slow' ? 'You are posting too fast. Please wait a little.'
        : code === 'signin' ? 'You are signed out. Please reload the page and sign in again.'
            : 'This did not work. Please try again.';

function Report({ id, signedIn }: { id: number; signedIn: boolean }) {
    const [step, setStep] = useState<'idle' | 'choose' | 'sent' | 'failed'>('idle');
    // Signaler reste possible sans compte, par le formulaire de contact.
    if (!signedIn) return <Link href="/contact" prefetch={false} className={small}>Report</Link>;
    if (step === 'sent') return <span role="status" className="text-xs text-muted-foreground">Reported. Thank you.</span>;
    if (step === 'failed') return <span role="alert" className="text-xs text-rose-400">This did not work.</span>;
    if (step === 'idle') return <button type="button" className={small} onClick={() => setStep('choose')}>Report</button>;
    const send = (reason: ReportReason) => api(`comments/${id}/report`, 'POST', { reason }).then(() => setStep('sent'), () => setStep('failed'));
    return (
        <span className="flex flex-wrap gap-x-4 gap-y-2">
            {(Object.keys(REPORT_REASONS) as ReportReason[]).map(reason => (
                <button key={reason} type="button" className={small} onClick={() => void send(reason)}>{REPORT_REASONS[reason]}</button>
            ))}
            <button type="button" className={small} onClick={() => setStep('idle')}>Cancel</button>
        </span>
    );
}

export function Comments({ clipId }: { clipId: number }) {
    const account = useAccount();
    const ref = useRef<HTMLElement>(null);
    const [comments, setComments] = useState<Comment[] | null>(null);
    const [more, setMore] = useState(false);
    const [problem, setProblem] = useState('');
    const [sending, setSending] = useState(false);
    const [removing, setRemoving] = useState<number | null>(null);

    // Chargés seulement quand on approche : la plupart des visites n'en ont pas besoin.
    useEffect(() => {
        const section = ref.current;
        if (!section) return;
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry?.isIntersecting) return;
            observer.disconnect();
            api<{ comments: Comment[]; more: boolean }>(`comments?clip=${clipId}`)
                .then(data => { setComments(data.comments); setMore(data.more); }, () => setProblem('load'));
        }, { rootMargin: '400px' });
        observer.observe(section);
        return () => observer.disconnect();
    }, [clipId]);

    const loadMore = async () => {
        const last = comments?.at(-1);
        if (!last) return;
        try {
            const data = await api<{ comments: Comment[]; more: boolean }>(`comments?clip=${clipId}&before=${last.id}`);
            setComments(list => [...list ?? [], ...data.comments]);
            setMore(data.more);
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        setSending(true);
        setProblem('');
        try {
            const { comment } = await api<{ comment: Comment }>('comments', 'POST', { clip: clipId, body: new FormData(form).get('body') });
            setComments(list => [comment, ...list ?? []]);
            form.reset();
        } catch (error) {
            setProblem(errorCode(error));
        }
        setSending(false);
    }

    const remove = async (id: number) => {
        try {
            await api(`comments/${id}`, 'DELETE');
            setComments(list => list?.filter(comment => comment.id !== id) ?? null);
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    return (
        <section ref={ref} aria-labelledby="comments-title">
            <h2 id="comments-title" className="text-lg font-bold text-foreground">Comments</h2>

            {account === null && <div className="mt-4"><GoogleButton next={`/clips/${clipId}`} /></div>}
            {account && !account.name && (
                <p className="mt-4 text-sm text-muted-foreground">
                    <Link href={`/account?next=/clips/${clipId}`} className="text-foreground underline underline-offset-4">Choose a name</Link> to start commenting.
                </p>
            )}
            {account?.name && (
                <form onSubmit={submit} className="mt-4">
                    <textarea name="body" required rows={3} maxLength={COMMENT_MAX} aria-label="Your comment" placeholder="What do you like in this cut?" className="w-full rounded-2xl border border-border bg-card px-4 py-3 text-base text-foreground placeholder:text-muted-foreground focus:border-white/40 focus:outline-none" />
                    <div className="flex items-center justify-between gap-4 mt-2">
                        <Link href="/legal#comments" prefetch={false} className={small}>Comment rules</Link>
                        <button type="submit" disabled={sending} className="btn-smooth px-6 py-2.5 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white disabled:opacity-60">Post</button>
                    </div>
                </form>
            )}
            <p role="alert" className="mt-3 text-sm text-rose-400 empty:hidden">
                {problem && (problem === 'load' ? 'Comments could not be loaded.' : explain(problem))}
            </p>

            {comments?.length === 0 && <p className="mt-6 text-sm text-muted-foreground">No comments yet.</p>}
            <ul className="mt-6 space-y-6">
                {comments?.map(comment => (
                    <li key={comment.id} className="flex gap-3">
                        <Avatar avatar={comment.avatar} name={comment.name} />
                        <div className="min-w-0 flex-1">
                            <p className="flex items-baseline gap-3">
                                <strong className="text-sm text-foreground">{comment.name}</strong>
                                <time dateTime={new Date(comment.createdAt * 1000).toISOString()} className="text-xs text-muted-foreground">{date.format(comment.createdAt * 1000)}</time>
                            </p>
                            <p className="mt-1 mb-2 text-foreground/90 leading-relaxed whitespace-pre-wrap break-words">{comment.body}</p>
                            {comment.mine
                                ? <button type="button" className={small} onClick={() => setRemoving(comment.id)}>Delete</button>
                                : <Report id={comment.id} signedIn={Boolean(account)} />}
                        </div>
                    </li>
                ))}
            </ul>
            {removing !== null && (
                <ConfirmDialog title="Delete this comment?" text="It will disappear for everyone. This cannot be undone." action="Delete" onConfirm={() => void remove(removing)} onClose={() => setRemoving(null)} />
            )}
            {more && <button type="button" onClick={() => void loadMore()} className="btn-smooth mt-6 px-5 py-2.5 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35">Show more</button>}
        </section>
    );
}
