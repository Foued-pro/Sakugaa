import type { Metadata } from 'next';
import { CONTAINER } from '@/components/card-grid';
import { AdminStats } from '@/components/admin-stats';

export const metadata: Metadata = {
    title: 'Statistiques',
    robots: { index: false, follow: false },
};

/** Réservée au compte qui modère : le serveur vérifie à chaque appel des statistiques. */
export default function AdminPage() {
    return (
        <main className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-32 pb-20`}>
                <h1 className="text-4xl md:text-6xl font-bold tracking-tight leading-[1.02] mb-10">Statistiques</h1>
                <AdminStats />
            </div>
        </main>
    );
}
