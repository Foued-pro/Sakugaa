import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AccountPanel } from '@/components/account-panel';

export const metadata: Metadata = {
    title: 'Account',
    description: 'Sign in to Sakugaa.',
    robots: { index: false, follow: true },
};

export default function AccountPage() {
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className="max-w-2xl mx-auto pt-32 pb-20 px-5">
                <h1 className="mb-10 text-4xl md:text-6xl font-bold tracking-tight leading-[1.02]">Account</h1>
                <Suspense><AccountPanel /></Suspense>
            </div>
        </main>
    );
}
