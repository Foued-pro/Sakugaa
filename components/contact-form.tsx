"use client";

import Link from "next/link";
import { useState, type SubmitEvent } from "react";
import { CONTACT_LIMITS } from "@/lib/contact";

type Status = 'idle' | 'sending' | 'sent' | 'limited' | 'error';

const field = "mt-2 w-full rounded-xl border border-gray-400 bg-white px-4 py-3 text-base text-[#1a1a1a] focus:border-[#7c3aed]";

export function ContactForm() {
    const [status, setStatus] = useState<Status>('idle');

    async function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(event.currentTarget));
        setStatus('sending');
        try {
            const res = await fetch('/api/contact', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            setStatus(res.ok ? 'sent' : res.status === 429 ? 'limited' : 'error');
        } catch {
            setStatus('error');
        }
    }

    if (status === 'sent') {
        return (
            <p role="status" className="mt-10 rounded-2xl border border-gray-200 bg-gray-50 p-6 text-[#1a1a1a]">
                Your message has been sent. Thank you!
            </p>
        );
    }

    return (
        <form onSubmit={submit} className="mt-10 space-y-6">
            <label className="block text-sm font-medium text-[#1a1a1a]">
                Name
                <input name="name" required maxLength={CONTACT_LIMITS.name} autoComplete="name" className={field} />
            </label>
            <label className="block text-sm font-medium text-[#1a1a1a]">
                Email
                <input name="email" type="email" required maxLength={CONTACT_LIMITS.email} autoComplete="email" className={field} />
            </label>
            <label className="block text-sm font-medium text-[#1a1a1a]">
                Message
                <textarea name="message" required rows={6} maxLength={CONTACT_LIMITS.message} className={field} />
            </label>
            {/* Piège à robots : invisible pour les visiteurs, doit rester vide. */}
            <div hidden>
                <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
            </div>
            <p className="text-sm text-gray-600">
                We only use this information to answer you. See our{" "}
                <Link href="/privacy" className="underline hover:text-[#1a1a1a]">privacy policy</Link>.
            </p>
            <button type="submit" disabled={status === 'sending'} className="h-12 px-8 rounded-full bg-[#1a1a1a] text-white font-medium hover:bg-black transition-colors disabled:opacity-60">
                {status === 'sending' ? 'Sending…' : 'Send message'}
            </button>
            <p role="alert" className="text-sm text-red-700">
                {status === 'limited' && 'Too many messages in a short time. Please try again in a minute.'}
                {status === 'error' && 'Your message could not be sent. Please try again later.'}
            </p>
        </form>
    );
}
