import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection, legalLink } from "@/components/legal-page";

export const metadata: Metadata = {
    title: "Legal Notice",
    description: "Publisher, hosting and copyright information for Sakugaa.",
    alternates: { canonical: "/legal" },
};

export default function LegalNoticePage() {
    return (
        <LegalPage title="Legal Notice" updated="December 17, 2026">
            <LegalSection title="Publisher">
                <p>
                    Sakugaa is an independent project published by Foued Attar, who is also its publication director.
                    You can reach us through the <Link href="/contact" className={legalLink}>contact form</Link>.
                </p>
            </LegalSection>

            <LegalSection title="Hosting">
                <p>
                    Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, United States —{" "}
                    <a href="https://www.cloudflare.com" target="_blank" rel="noopener noreferrer" className={legalLink}>cloudflare.com</a>
                </p>
            </LegalSection>

            <LegalSection title="Content and copyright">
                <p>
                    Clips, images and tags come from the public API of{" "}
                    <a href="https://www.sakugabooru.com" target="_blank" rel="noopener noreferrer" className={legalLink}>Sakugabooru</a>,
                    which hosts the videos. Sakugaa is not affiliated with Sakugabooru. Anime excerpts remain the
                    property of their respective owners and are shown to highlight the work of animators.
                </p>
            </LegalSection>

            <LegalSection title="Removal requests">
                <p>
                    If you own the rights to a clip and want it removed from Sakugaa, send us its link and proof of
                    ownership through the <Link href="/contact" className={legalLink}>contact form</Link>. To remove the original file, you also need
                    to contact Sakugabooru.
                </p>
            </LegalSection>
        </LegalPage>
    );
}
