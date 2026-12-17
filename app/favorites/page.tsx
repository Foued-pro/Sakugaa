import type { Metadata } from 'next';
import Link from 'next/link';
import { CONTAINER } from '@/components/card-grid';
import { FavoritesList } from '@/components/favorites-list';

export const metadata: Metadata = {
    title: 'Favorites',
    description: 'The clips you saved on Sakugaa.',
    robots: { index: false, follow: true },
};

export default function FavoritesPage() {
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <div className="mb-12">
                    <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02]">Favorites</h1>
                    <p className="text-base md:text-lg text-muted-foreground mt-4">Saved in this browser. <Link href="/account" prefetch={false} className="text-foreground underline underline-offset-4">Sign in</Link> to find them on all your devices.</p>
                </div>
                <FavoritesList />
            </div>
        </main>
    );
}
