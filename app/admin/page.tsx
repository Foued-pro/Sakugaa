import type { Metadata, Viewport } from 'next';
import { CONTAINER } from '@/components/card-grid';
import { AdminStats } from '@/components/admin-stats';

export const metadata: Metadata = {
    title: 'Statistiques',
    robots: { index: false, follow: false },
};

/** Donne la place du trait en bas de l'iPhone, que la barre des rubriques évite. */
export const viewport: Viewport = { viewportFit: 'cover' };

/** Réservée au compte qui modère : le serveur vérifie à chaque appel des statistiques. */
export default function AdminPage() {
    return (
        <main lang="fr" className="min-h-screen bg-background text-foreground">
            <div className={`${CONTAINER} pt-24 pb-10 md:pt-32 md:pb-20`}>
                <AdminStats />
            </div>
        </main>
    );
}
