import type { Metadata } from 'next';
import { parsePopular, PopularList, popularMetadata } from '@/components/popular-list';

export const dynamic = 'force-dynamic';

interface PageProps {
    searchParams: Promise<{ period?: string | string[]; page?: string | string[] }>;
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const { period, page } = await parsePopular('artist', searchParams);
    return popularMetadata('artist', period, page);
}

export default async function ArtistsPage({ searchParams }: PageProps) {
    const { period, page } = await parsePopular('artist', searchParams);
    return <PopularList kind="artist" period={period} page={page} />;
}
