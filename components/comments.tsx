"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { Avatar } from "@/components/avatar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { GoogleButton } from "@/components/google-button";
import { api, errorCode, useAccount } from "@/lib/account";
import { COMMENT_MAX, MENTION, REPORT_REASONS, type ReportReason } from "@/lib/account-rules";

interface Comment { id: number; body: string; createdAt: number; name: string; avatar: string | null; mine: boolean }
interface Thread extends Comment { replies: Comment[] }

const small = "text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });
const ANCHOR = /^#comment-(\d+)$/;

const explain = (code: string) =>
    code === 'slow' ? 'You are posting too fast. Please wait a little.'
        : code === 'signin' ? 'You are signed out. Please reload the page and sign in again.'
            : code === 'missing' ? 'This comment no longer exists.'
                : 'This did not work. Please try again.';

/** Texte simple, avec les @pseudo mis en valeur. */
export function CommentBody({ text }: { text: string }) {
    return text.split(MENTION).map((part, i) => i % 2 ? <span key={i} className="font-semibold text-sky-300">{part}</span> : part);
}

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

interface CommentFormProps {
    clipId: number;
    /** Commentaire auquel on répond. */
    replyTo?: Comment;
    onPosted: (comment: Comment) => void;
    onCancel?: () => void;
}

function CommentForm({ clipId, replyTo, onPosted, onCancel }: CommentFormProps) {
    const [sending, setSending] = useState(false);
    const [problem, setProblem] = useState('');
    const field = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        const input = field.current;
        if (!replyTo || !input) return;
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
    }, [replyTo]);

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        setSending(true);
        setProblem('');
        try {
            const { comment } = await api<{ comment: Comment }>('comments', 'POST', {
                clip: clipId,
                body: new FormData(form).get('body'),
                ...(replyTo && { replyTo: replyTo.id }),
            });
            form.reset();
            setSending(false);
            onPosted(comment);
        } catch (error) {
            setProblem(errorCode(error));
            setSending(false);
        }
    }

    return (
        <form onSubmit={submit} className="mt-4">
            <textarea ref={field} name="body" required rows={replyTo ? 2 : 3} maxLength={COMMENT_MAX} defaultValue={replyTo && !replyTo.mine ? `@${replyTo.name} ` : ''} aria-label={replyTo ? `Reply to ${replyTo.name}` : 'Your comment'} placeholder={replyTo ? 'Your reply' : 'What do you like in this cut?'} className="w-full rounded-2xl border border-border bg-card px-4 py-3 text-base text-foreground placeholder:text-muted-foreground focus:border-white/40 focus:outline-none" />
            <div className="flex items-center justify-between gap-4 mt-2">
                {replyTo
                    ? <button type="button" onClick={onCancel} className={small}>Cancel</button>
                    : <Link href="/legal#comments" prefetch={false} className={small}>Comment rules</Link>}
                <button type="submit" disabled={sending} className="btn-smooth px-6 py-2.5 rounded-full bg-foreground text-background text-sm font-semibold hover:bg-white disabled:opacity-60">{replyTo ? 'Reply' : 'Post'}</button>
            </div>
            {problem && <p role="alert" className="mt-2 text-sm text-rose-400">{explain(problem)}</p>}
        </form>
    );
}

interface CommentItemProps {
    comment: Comment;
    highlighted: boolean;
    signedIn: boolean;
    onReply?: (() => void) | undefined;
    onDelete: () => void;
}

function CommentItem({ comment, highlighted, signedIn, onReply, onDelete }: CommentItemProps) {
    return (
        <div id={`comment-${comment.id}`} className={`flex gap-3 ${highlighted ? '-m-3 p-3 rounded-2xl bg-white/[0.06]' : ''}`}>
            <Avatar avatar={comment.avatar} name={comment.name} />
            <div className="min-w-0 flex-1">
                <p className="flex items-baseline gap-3">
                    <strong className="text-sm text-foreground">{comment.name}</strong>
                    <time dateTime={new Date(comment.createdAt * 1000).toISOString()} className="text-xs text-muted-foreground">{date.format(comment.createdAt * 1000)}</time>
                </p>
                <p className="mt-1 mb-2 text-foreground/90 leading-relaxed whitespace-pre-wrap break-words"><CommentBody text={comment.body} /></p>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                    {onReply && <button type="button" className={small} onClick={onReply}>Reply</button>}
                    {comment.mine
                        ? <button type="button" className={small} onClick={onDelete}>Delete</button>
                        : <Report id={comment.id} signedIn={signedIn} />}
                </div>
            </div>
        </div>
    );
}

export function Comments({ clipId }: { clipId: number }) {
    const account = useAccount();
    const ref = useRef<HTMLElement>(null);
    const [threads, setThreads] = useState<Thread[] | null>(null);
    const [more, setMore] = useState(false);
    const [problem, setProblem] = useState('');
    const [removing, setRemoving] = useState<number | null>(null);
    const [replying, setReplying] = useState<{ thread: number; to: Comment } | null>(null);
    /** Commentaire visé par le lien d'une notification. */
    const [target, setTarget] = useState<number | null>(null);

    // Chargés seulement quand on approche : la plupart des visites n'en ont pas besoin.
    useEffect(() => {
        const section = ref.current;
        if (!section) return;
        const wanted = ANCHOR.exec(window.location.hash)?.[1];
        const observer = new IntersectionObserver(([entry]) => {
            if (!entry?.isIntersecting) return;
            observer.disconnect();
            api<{ comments: Thread[]; more: boolean }>(`comments?clip=${clipId}`).then(data => {
                setThreads(data.comments);
                setMore(data.more);
                if (wanted) setTarget(Number(wanted));
            }, () => setProblem('load'));
        }, { rootMargin: '400px' });
        observer.observe(section);
        if (wanted) section.scrollIntoView();
        return () => observer.disconnect();
    }, [clipId]);

    useEffect(() => {
        if (target) document.getElementById(`comment-${target}`)?.scrollIntoView({ block: 'center' });
    }, [target]);

    const loadMore = async () => {
        const last = threads?.at(-1);
        if (!last) return;
        try {
            const data = await api<{ comments: Thread[]; more: boolean }>(`comments?clip=${clipId}&before=${last.id}`);
            setThreads(list => [...list ?? [], ...data.comments]);
            setMore(data.more);
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    const remove = async (id: number) => {
        setProblem('');
        try {
            await api(`comments/${id}`, 'DELETE');
            // Les réponses des autres restent, comme sur le serveur.
            setThreads(list => list?.flatMap(thread => thread.id === id
                ? thread.replies.map(reply => ({ ...reply, replies: [] }))
                : [{ ...thread, replies: thread.replies.filter(reply => reply.id !== id) }]) ?? null);
            setReplying(null);
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    const item = (comment: Comment, thread: number) => (
        <CommentItem
            comment={comment}
            highlighted={comment.id === target}
            signedIn={Boolean(account)}
            onReply={account?.name ? () => setReplying({ thread, to: comment }) : undefined}
            onDelete={() => setRemoving(comment.id)}
        />
    );

    return (
        <section ref={ref} aria-labelledby="comments-title" className="scroll-mt-28">
            <h2 id="comments-title" className="text-lg font-bold text-foreground">Comments</h2>

            {account === null && <div className="mt-4"><GoogleButton next={`/clips/${clipId}`} /></div>}
            {account && !account.name && (
                <p className="mt-4 text-sm text-muted-foreground">
                    <Link href={`/account?next=/clips/${clipId}`} className="text-foreground underline underline-offset-4">Choose a name</Link> to start commenting.
                </p>
            )}
            {account?.name && <CommentForm clipId={clipId} onPosted={comment => setThreads(list => [{ ...comment, replies: [] }, ...list ?? []])} />}
            <p role="alert" className="mt-3 text-sm text-rose-400 empty:hidden">
                {problem && (problem === 'load' ? 'Comments could not be loaded.' : explain(problem))}
            </p>

            {threads?.length === 0 && <p className="mt-6 text-sm text-muted-foreground">No comments yet.</p>}
            <ul className="mt-6 space-y-7">
                {threads?.map(thread => (
                    <li key={thread.id}>
                        {item(thread, thread.id)}
                        {(thread.replies.length > 0 || replying?.thread === thread.id) && (
                            <div className="mt-5 ml-4 pl-5 sm:ml-[1.1rem] sm:pl-7 border-l border-border">
                                <ul className="space-y-5">
                                    {thread.replies.map(reply => <li key={reply.id}>{item(reply, thread.id)}</li>)}
                                </ul>
                                {replying?.thread === thread.id && (
                                    <CommentForm
                                        key={replying.to.id}
                                        clipId={clipId}
                                        replyTo={replying.to}
                                        onCancel={() => setReplying(null)}
                                        onPosted={comment => {
                                            setReplying(null);
                                            setThreads(list => list?.map(other => other.id === thread.id ? { ...other, replies: [...other.replies, comment] } : other) ?? null);
                                        }}
                                    />
                                )}
                            </div>
                        )}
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
