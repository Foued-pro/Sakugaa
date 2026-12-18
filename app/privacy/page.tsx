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
        <LegalPage title="Privacy Policy" updated="December 18, 2026">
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
                    Its cookies last up to two years and are removed if you withdraw your consent. Your choice is stored
                    in your browser and we ask again after six months.
                </p>
                <CookieSettingsButton className="btn-smooth h-10 px-5 rounded-full border border-border bg-surface-muted text-sm font-medium text-foreground hover:bg-white/10" />
                <p>
                    Separately, and without any cookie, the site counts its own visits: the page viewed, the search typed,
                    the country and city, the type of device and browser, the network provider, the website you came from, and
                    whether the request comes from a robot. To tell visits apart, it uses a code computed from your IP address
                    and browser that changes every day. Your IP address itself is not stored.
                </p>
                <p>
                    To know if people enjoy the site, we also note the steps of each visit: the pages opened and how long they
                    stay on screen, searches, errors, and whether you compare, save, share or download a clip. We do not link
                    this to your account or your name.
                </p>
                <p>
                    The steps of a visit are deleted after 30 days, and the counts after three months. They are stored with
                    Cloudflare, only used to run and improve the site, and rely on our legitimate interest. You can object
                    through the <Link href="/contact" className={legalLink}>contact page</Link>.
                </p>
            </LegalSection>

            <LegalSection title="Favorites">
                <p>
                    Without an account, your favorites are stored only in your browser and we never receive them. If you
                    sign in, they are copied to your account so you can find them on your other devices.
                </p>
            </LegalSection>

            <LegalSection title="Accounts and comments">
                <p>
                    An account is optional and reserved for people aged 15 or over. You sign in with Google, which only
                    sends us an account number. We never receive your email, real name, Google photo or password.
                    We keep a coded version of this number, the name and optional picture you choose, your favorites,
                    your comments, the replies you receive and the reports you send. Your name, picture and comments are public. Pictures are
                    resized in your browser, and details such as the place where a photo was taken are not sent. We use this data to provide the service
                    you asked for.
                </p>
                <p>
                    A cookie keeps you signed in for up to 30 days. It is required for accounts to work and is not used
                    for tracking.
                </p>
                <p>
                    We keep this data until you delete it. You can delete a comment at any time, or your whole account
                    from the <Link href="/account" className={legalLink}>account page</Link>. Technical backups may keep
                    deleted data for up to 30 days.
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
                    <li><strong>Cloudflare</strong> hosts the site and its database, protects it and delivers contact messages. It processes technical data such as your IP address.</li>
                    <li><strong>Sakugabooru</strong> hosts the videos. Your browser loads them directly from its servers, which therefore receive your IP address.</li>
                    <li><strong>Google</strong> provides Google Analytics, only if you accept, sign-in, only if you use it, and the mailbox that receives contact messages.</li>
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
