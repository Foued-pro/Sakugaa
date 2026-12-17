import Link from 'next/link';

export default function NotFound() {
    return (
        <main className="min-h-[80vh] bg-white flex flex-col items-center justify-center text-center px-6 pt-24">
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[#1a1a1a]">This page does not exist</h1>
            <p className="text-gray-500 mt-4 mb-8">The clip may have been removed, or the link is wrong.</p>
            <Link href="/animations" className="px-7 py-3.5 rounded-full bg-[#1a1a1a] text-white text-sm font-medium hover:bg-black transition-colors">
                Browse clips
            </Link>
        </main>
    );
}
