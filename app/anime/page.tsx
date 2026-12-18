import type { Metadata } from 'next';
import { parsePopular, PopularList, popularMetadata } from '@/components/popular-list';

export const dynamic = 'force-dynamic';

interface PageProps {
    searchParams: Promise<{ period?: string | string[]; page?: string | string[] }>;
}

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
    const { period, page } = await parsePopular('anime', searchParams);
    return popularMetadata('anime', period, page);
}

export default async function AnimePage({ searchParams }: PageProps) {
    const { period, page } = await parsePopular('anime', searchParams);
    return <PopularList kind="anime" period={period} page={page} />;
}
