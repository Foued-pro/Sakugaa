"use client";

import { Ban } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { GoogleButton } from "@/components/google-button";
import { api, errorCode } from "@/lib/account";

interface Reported { id: number; body: string; clipId: number; userId: string; name: string; avatar: string | null; reasons: string; count: number }

interface Blocked { id: string; name: string | null }

const button = "btn-smooth px-4 py-2 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35";

/** Commentaires signalés. Le serveur vérifie à chaque appel que c'est bien l'administrateur. */
export function Moderation() {
    const [reports, setReports] = useState<Reported[] | null>(null);
    const [blocked, setBlocked] = useState<Blocked[]>([]);
    const [problem, setProblem] = useState('');
    const [blocking, setBlocking] = useState<Reported | null>(null);

    useEffect(() => {
        api<{ reports: Reported[]; blocked: Blocked[] }>('admin/reports').then(data => { setReports(data.reports); setBlocked(data.blocked); }, error => setProblem(errorCode(error)));
    }, []);

    const block = async ({ userId, name }: Reported) => {
        try {
            await api(`admin/users/${userId}/ban`, 'POST');
            setReports(list => list?.filter(report => report.userId !== userId) ?? null);
            setBlocked(list => [...list, { id: userId, name }]);
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    const unblock = async (userId: string) => {
        try {
            await api(`admin/users/${userId}/unban`, 'POST');
            setBlocked(list => list.filter(user => user.id !== userId));
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    const act = async (id: number, action: 'keep' | 'remove') => {
        try {
            await api(`admin/comments/${id}/${action}`, 'POST');
            setReports(list => list?.filter(report => report.id !== id) ?? null);
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    const removePicture = async (userId: string) => {
        try {
            await api(`admin/users/${userId}/avatar`, 'POST');
            setReports(list => list?.map(report => report.userId === userId ? { ...report, avatar: null } : report) ?? null);
        } catch (error) {
            setProblem(errorCode(error));
        }
    };

    return (
        <section className="rounded-2xl border border-border bg-card p-6 md:p-7">
            <h2 className="text-lg font-bold text-foreground">Reported comments</h2>
            {problem === 'recent' ? (
                <div className="mt-4">
                    <p className="mb-3 text-sm text-muted-foreground">Please sign in again to moderate.</p>
                    <GoogleButton next="/account" />
                </div>
            ) : problem && <p role="alert" className="mt-3 text-sm text-rose-400">This did not work. Please reload the page.</p>}
            {reports?.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Nothing to review.</p>}
            <ul className="mt-4 space-y-4">
                {reports?.map(report => (
                    <li key={report.id} className="rounded-xl border border-border p-4">
                        <Avatar avatar={report.avatar} name={report.name} className="w-16 h-16 mb-3 text-xl" />
                        <p className="text-sm text-muted-foreground">
                            <strong className="text-foreground">{report.name}</strong> on <Link href={`/clips/${report.clipId}`} prefetch={false} className="underline underline-offset-4">clip {report.clipId}</Link>. Reported {report.count} time{report.count > 1 && 's'}: {report.reasons}
                        </p>
                        <p className="mt-2 text-foreground whitespace-pre-wrap break-words">{report.body}</p>
                        <div className="flex flex-wrap gap-2 mt-4">
                            <button type="button" className={button} onClick={() => void act(report.id, 'keep')}>Keep</button>
                            <button type="button" className={button} onClick={() => void act(report.id, 'remove')}>Remove</button>
                            {report.avatar && <button type="button" className={button} onClick={() => void removePicture(report.userId)}>Remove picture</button>}
                            <button type="button" className={`${button} text-rose-400`} onClick={() => setBlocking(report)}>Block user</button>
                        </div>
                    </li>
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
            {blocking && (
                <ConfirmDialog title={`Block ${blocking.name}?`} icon={Ban} text="They will no longer be able to sign in, and all their comments will be hidden. Their account is not deleted, and you can unblock them later." action="Block" onConfirm={() => void block(blocking)} onClose={() => setBlocking(null)} />
            )}
        </section>
    );
}
