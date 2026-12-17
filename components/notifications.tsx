"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import { CommentBody } from "@/components/comments";
import { api, markNotificationsSeen } from "@/lib/account";

interface Notification { id: number; clipId: number; body: string; createdAt: number; name: string; avatar: string | null; seen: boolean }

/** Réponses et mentions reçues. Les afficher les marque comme lues. */
export function Notifications() {
    const [items, setItems] = useState<Notification[] | null>(null);

    useEffect(() => {
        api<{ notifications: Notification[] }>('notifications').then(({ notifications }) => {
            setItems(notifications);
            if (notifications.some(item => !item.seen)) void markNotificationsSeen();
        }, () => undefined);
    }, []);

    if (!items) return null;
    return (
        <section className="rounded-2xl border border-border bg-card p-6 md:p-7">
            <h2 className="text-lg font-bold text-foreground">Replies and mentions</h2>
            {items.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Nothing yet. You will see it here when someone replies to you or writes @ followed by your name.</p>}
            <ul className="-mx-3 mt-3">
                {items.map(item => (
                    <li key={item.id}>
                        <Link href={`/clips/${item.clipId}#comment-${item.id}`} prefetch={false} className="flex items-start gap-3 rounded-xl p-3 transition-colors hover:bg-white/[0.05]">
                            <Avatar avatar={item.avatar} name={item.name} />
                            <span className="min-w-0 flex-1">
                                <strong className="block text-sm text-foreground">{item.name}</strong>
                                <span className="line-clamp-2 text-sm text-muted-foreground break-words"><CommentBody text={item.body} /></span>
                            </span>
                            {!item.seen && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-rose-500"><span className="sr-only">New</span></span>}
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
