"use client";

import { Ban } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { GoogleButton } from "@/components/google-button";
import { api, errorCode } from "@/lib/account";

interface Message { id: number; body: string; clipId: number; createdAt: number; userId: string; name: string; avatar: string | null; own: boolean }
interface Reported extends Message { reasons: string; count: number }
interface Blocked { id: string; name: string | null }

const card = "rounded-2xl border border-border bg-card p-6 md:p-7";
const button = "btn-smooth px-4 py-2 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35";
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });

function MessageCard({ message, note, children }: { message: Message; note?: string; children: ReactNode }) {
    return (
        <li className="rounded-xl border border-border p-4">
            <div className="flex items-center gap-3">
                <Avatar avatar={message.avatar} name={message.name} className="w-12 h-12 text-lg" />
                <p className="min-w-0 text-sm text-muted-foreground">
                    <strong className="text-foreground">{message.name}</strong> on <Link href={`/clips/${message.clipId}#comment-${message.id}`} prefetch={false} className="underline underline-offset-4 hover:text-foreground">clip {message.clipId}</Link>
                    <span className="block text-xs">{date.format(message.createdAt * 1000)}</span>
                </p>
            </div>
            {note && <p className="mt-3 text-sm text-rose-400">{note}</p>}
            <p className="mt-3 text-foreground whitespace-pre-wrap break-words">{message.body}</p>
            <div className="flex flex-wrap gap-2 mt-4">{children}</div>
        </li>
    );
}

/** Commentaires signalés, puis tous les autres. Le serveur vérifie à chaque appel que c'est bien l'administrateur. */
export function Moderation() {
    const [reports, setReports] = useState<Reported[] | null>(null);
    const [messages, setMessages] = useState<Message[] | null>(null);
    const [more, setMore] = useState(false);
    const [blocked, setBlocked] = useState<Blocked[]>([]);
    const [problem, setProblem] = useState('');
    const [asking, setAsking] = useState<{ action: 'remove' | 'block'; message: Message } | null>(null);

    useEffect(() => {
        Promise.all([
            api<{ reports: Reported[]; blocked: Blocked[] }>('admin/reports'),
            api<{ messages: Message[]; more: boolean }>('admin/comments'),
        ]).then(([reported, all]) => {
            setReports(reported.reports);
            setBlocked(reported.blocked);
            setMessages(all.messages);
            setMore(all.more);
        }, error => setProblem(errorCode(error)));
    }, []);

    const run = async (work: () => Promise<void>) => {
        setProblem('');
        try {
            await work();
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    const loadPage = async (before?: number) => {
        const data = await api<{ messages: Message[]; more: boolean }>(`admin/comments${before ? `?before=${before}` : ''}`);
        setMessages(list => before ? [...list ?? [], ...data.messages] : data.messages);
        setMore(data.more);
    };

    const keepOnly = (wanted: (message: Message) => boolean) => {
        setReports(list => list?.filter(wanted) ?? null);
        setMessages(list => list?.filter(wanted) ?? null);
    };

    const keep = (id: number) => run(async () => {
        await api(`admin/comments/${id}/keep`, 'POST');
        setReports(list => list?.filter(report => report.id !== id) ?? null);
    });

    const remove = (id: number) => run(async () => {
        await api(`admin/comments/${id}/remove`, 'POST');
        keepOnly(message => message.id !== id);
    });

    const block = ({ userId, name }: Message) => run(async () => {
        await api(`admin/users/${userId}/ban`, 'POST');
        keepOnly(message => message.userId !== userId);
        setBlocked(list => [...list, { id: userId, name }]);
    });

    const unblock = (userId: string) => run(async () => {
        await api(`admin/users/${userId}/unban`, 'POST');
        setBlocked(list => list.filter(user => user.id !== userId));
        await loadPage();
    });

    const removePicture = (userId: string) => run(async () => {
        await api(`admin/users/${userId}/avatar`, 'POST');
        const clear = <T extends Message>(list: T[] | null) => list?.map(message => message.userId === userId ? { ...message, avatar: null } : message) ?? null;
        setReports(clear);
        setMessages(clear);
    });

    const actions = (message: Message) => (
        <>
            <button type="button" className={button} onClick={() => setAsking({ action: 'remove', message })}>Remove</button>
            {message.avatar && <button type="button" className={button} onClick={() => void removePicture(message.userId)}>Remove picture</button>}
            {!message.own && <button type="button" className={`${button} text-rose-400`} onClick={() => setAsking({ action: 'block', message })}>Block user</button>}
        </>
    );

    if (problem === 'recent') {
        return (
            <section className={card}>
                <h2 className="text-lg font-bold text-foreground">Moderation</h2>
                <p className="mt-4 mb-3 text-sm text-muted-foreground">Please sign in again to moderate.</p>
                <GoogleButton next="/account" />
            </section>
        );
    }

    return (
        <>
            <section className={card}>
                <h2 className="text-lg font-bold text-foreground">Reported comments</h2>
                {problem && <p role="alert" className="mt-3 text-sm text-rose-400">This did not work. Please reload the page.</p>}
                {reports?.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Nothing to review.</p>}
                <ul className="mt-4 space-y-4 empty:hidden">
                    {reports?.map(report => (
                        <MessageCard key={report.id} message={report} note={`Reported ${report.count} time${report.count > 1 ? 's' : ''}: ${report.reasons}`}>
                            <button type="button" className={button} onClick={() => void keep(report.id)}>Keep</button>
                            {actions(report)}
                        </MessageCard>
                    ))}
                </ul>
                {blocked.length > 0 && (
                    <div className="mt-6 pt-6 border-t border-border">
                        <h3 className="text-sm font-bold text-foreground">Blocked users</h3>
                        <ul className="mt-3 space-y-2">
                            {blocked.map(user => (
                                <li key={user.id} className="flex items-center justify-between gap-4 text-sm text-foreground">
                                    {user.name ?? 'No name'}
                                    <button type="button" className={button} onClick={() => void unblock(user.id)}>Unblock</button>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </section>

            <section className={card}>
                <h2 className="text-lg font-bold text-foreground">All comments</h2>
                <p className="mt-1 text-sm text-muted-foreground">Every comment and reply on the site, newest first.</p>
                {messages?.length === 0 && <p className="mt-4 text-sm text-muted-foreground">No comments yet.</p>}
                <ul className="mt-4 space-y-4 empty:hidden">
                    {messages?.map(message => <MessageCard key={message.id} message={message}>{actions(message)}</MessageCard>)}
                </ul>
                {more && <button type="button" className={`${button} mt-5`} onClick={() => void run(() => loadPage(messages?.at(-1)?.id))}>Show more</button>}
            </section>

            {asking?.action === 'remove' && (
                <ConfirmDialog title="Remove this comment?" text={`This deletes the comment by ${asking.message.name} for everyone. This cannot be undone.`} action="Remove" onConfirm={() => void remove(asking.message.id)} onClose={() => setAsking(null)} />
            )}
            {asking?.action === 'block' && (
                <ConfirmDialog title={`Block ${asking.message.name}?`} icon={Ban} text="They will no longer be able to sign in, and all their comments will be hidden. Their account is not deleted, and you can unblock them later." action="Block" onConfirm={() => void block(asking.message)} onClose={() => setAsking(null)} />
            )}
        </>
    );
}
