"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { GoogleButton } from "@/components/google-button";
import { api, errorCode } from "@/lib/account";

interface Reported { id: number; body: string; clipId: number; userId: string; name: string; avatar: string | null; reasons: string; count: number }

const button = "btn-smooth px-4 py-2 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35";

/** Commentaires signalés. Le serveur vérifie à chaque appel que c'est bien l'administrateur. */
export function Moderation() {
    const [reports, setReports] = useState<Reported[] | null>(null);
    const [problem, setProblem] = useState('');
    const [blocking, setBlocking] = useState<Reported | null>(null);

    useEffect(() => {
        api<{ reports: Reported[] }>('admin/reports').then(data => setReports(data.reports), error => setProblem(errorCode(error)));
    }, []);

    const act = async (path: string, done: (report: Reported) => boolean) => {
        try {
            await api(`admin/${path}`, 'POST');
            setReports(list => list?.filter(report => !done(report)) ?? null);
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
                            <button type="button" className={button} onClick={() => void act(`comments/${report.id}/keep`, item => item.id === report.id)}>Keep</button>
                            <button type="button" className={button} onClick={() => void act(`comments/${report.id}/remove`, item => item.id === report.id)}>Remove</button>
                            {report.avatar && <button type="button" className={button} onClick={() => void removePicture(report.userId)}>Remove picture</button>}
                            <button type="button" className={`${button} text-rose-400`} onClick={() => setBlocking(report)}>Block user</button>
                        </div>
                    </li>
                ))}
            </ul>
            {blocking && (
                <ConfirmDialog title={`Block ${blocking.name}?`} text="They will be signed out and all their comments will be hidden." action="Block" onConfirm={() => void act(`users/${blocking.userId}/ban`, item => item.userId === blocking.userId)} onClose={() => setBlocking(null)} />
            )}
        </section>
    );
}
