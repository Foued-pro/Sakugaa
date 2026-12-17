import type { Metadata } from "next";
import Link from "next/link";
import { CookieSettingsButton } from "@/components/analytics-consent";
import { LegalPage, LegalSection, legalLink } from "@/components/legal-page";

export const metadata: Metadata = {
    title: "Privacy Policy",
    description: "What data Sakugaa collects, why, and how to control it.",
    alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
    return (
        <LegalPage title="Privacy Policy" updated="December 17, 2026">
            <LegalSection title="Who is responsible">
                <p>
                    Sakugaa is published by Foued Attar, who is responsible for the data described on this page.
                    For any question or request, use the <Link href="/contact" className={legalLink}>contact form</Link>.
                </p>
            </LegalSection>

            <LegalSection title="Audience measurement">
                <p>
                    If you accept cookies, we use Google Analytics to understand how the site is used: pages viewed,
                    approximate location, device type and how you found us. The legal basis is your consent.
                    If you decline, Google Analytics is not loaded.
                </p>
                <p>
                    Google Analytics sets cookies whose names start with <code>_ga</code>. They last up to two years and
                    are removed if you withdraw your consent. Your choice is stored in your browser and we ask again
                    after six months.
                </p>
                <CookieSettingsButton />
            </LegalSection>

            <LegalSection title="Favorites">
                <p>
                    The clips you add to your favorites are stored only in your browser. We never receive this list.
                    Clearing your browser data deletes it.
                </p>
            </LegalSection>

            <LegalSection title="Contact form">
                <p>
                    When you write to us, we receive your name, email address and message by email. We use them only to
                    handle your request, based on our legitimate interest in answering you, and keep them only as long
                    as needed to do so. They are not stored in a database on this site.
                </p>
            </LegalSection>

            <LegalSection title="Services that receive data">
                <ul className="list-disc pl-5 space-y-2">
                    <li><strong>Cloudflare</strong> hosts the site, protects it and delivers contact messages. It processes technical data such as your IP address.</li>
                    <li><strong>Sakugabooru</strong> hosts the videos. Your browser loads them directly from its servers, which therefore receive your IP address.</li>
                    <li><strong>Google</strong> provides Google Analytics, only if you accept, and the mailbox that receives contact messages.</li>
                </ul>
                <p>
                    Some of these services may process data outside the European Union, including in the United States.
                    We do not sell your data.
                </p>
            </LegalSection>

            <LegalSection title="Your rights">
                <p>
                    You can ask to access, correct or delete your data, or to restrict or object to its use. You can
                    withdraw your consent to cookies at any time. You can also file a complaint with your data
                    protection authority, which in France is the{" "}
                    <a href="https://www.cnil.fr/en" target="_blank" rel="noopener noreferrer" className={legalLink}>CNIL</a>.
                </p>
            </LegalSection>
        </LegalPage>
    );
}
