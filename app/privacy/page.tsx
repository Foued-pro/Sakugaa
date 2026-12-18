import type { Metadata } from "next";
import Link from "next/link";
import { CookieSettingsButton } from "@/components/analytics-consent";
import { LegalPage, LegalSection, legalLink } from "@/components/legal-page";

export const metadata: Metadata = {
    title: "Privacy Policy",
    description: "What Sakugaa keeps about your visit, why, and how to say no.",
    alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
    return (
        <LegalPage title="Privacy" updated="December 18, 2026">
            <LegalSection title="In short">
                <ul className="list-disc pl-5 space-y-2">
                    <li>You can watch everything without an account.</li>
                    <li>I look at how people use the site, to make it better. I don&apos;t try to find out who you are.</li>
                    <li>No ads, and your data is never sold.</li>
                </ul>
            </LegalSection>

            <LegalSection title="When you visit">
                <p>The site keeps a few things about each visit, to see what people like and what doesn&apos;t work:</p>
                <ul className="list-disc pl-5 space-y-2">
                    <li>the pages you open and how long you stay on them;</li>
                    <li>what you search for, and any error you run into;</li>
                    <li>when you compare, save, share or download a clip;</li>
                    <li>your country and city, your internet provider, your browser, whether you are on a phone or a computer, and the site you came from.</li>
                </ul>
                <p>
                    None of this is linked to your name or your account. The site can recognize the same device
                    for one day, then it starts from zero. It doesn&apos;t save your IP address.
                </p>
                <p>
                    The details of a visit are deleted after 30 days, and the totals after three months. If you don&apos;t want
                    this, <Link href="/contact" className={legalLink}>write to me</Link>.
                </p>
            </LegalSection>

            <LegalSection title="Cookies">
                <p>
                    If you accept cookies, Google also counts your visit for me, with a tool called Google Analytics.
                    If you decline, nothing is sent to it and the site works exactly the same.
                </p>
                <p>These cookies last up to two years. You can change your mind at any time, and I ask again after six months.</p>
                <CookieSettingsButton className="btn-smooth h-10 px-5 rounded-full border border-border bg-surface-muted text-sm font-medium text-foreground hover:bg-white/10" />
            </LegalSection>

            <LegalSection title="If you create an account">
                <p>
                    You need to be 15 or older. You sign in with Google, but the site never gets your email, your real name,
                    your Google photo or your password.
                </p>
                <p>
                    It keeps the name and picture you choose, your favorites, your comments, the replies you get and the
                    reports you send. Everyone can see your name, your picture and your comments. A cookie keeps you signed in for up
                    to 30 days.
                </p>
                <p>
                    You can delete a comment, or your whole account, from
                    the <Link href="/account" className={legalLink}>account page</Link>. Backups can take up to 30 more days to disappear.
                </p>
                <p>Without an account, your list of favorites stays in your browser.</p>
            </LegalSection>

            <LegalSection title="If you write to me">
                <p>I get your name, your email and your message. I only use them to answer you, and I don&apos;t keep them longer than needed.</p>
            </LegalSection>

            <LegalSection title="Other companies involved">
                <ul className="list-disc pl-5 space-y-2">
                    <li><strong>Cloudflare</strong> keeps the site online and stores its data.</li>
                    <li><strong>Sakugabooru</strong> sends the videos straight to your browser.</li>
                    <li><strong>Google</strong> handles sign-in, the mailbox where I get your messages, and Google Analytics if you accept it.</li>
                </ul>
                <p>
                    Like any site you open, they can see your IP address when your browser talks to them. Some of them may handle data outside
                    Europe, including in the United States.
                </p>
            </LegalSection>

            <LegalSection title="Your rights">
                <p>
                    You can ask to see, correct or delete what the site has about you, or ask me to stop using it.
                    Just <Link href="/contact" className={legalLink}>write to me</Link>. If you are not happy with the answer, you can complain to the
                    data protection authority of your country. In France, it is
                    the <a href="https://www.cnil.fr/en" target="_blank" rel="noopener noreferrer" className={legalLink}>CNIL</a>.
                </p>
                <p className="text-sm">
                    For the record: Foued Attar is responsible for this data. Google Analytics relies on your consent, accounts on the
                    service you asked for, and visit details and messages on our legitimate interest in running the site.
                </p>
            </LegalSection>
        </LegalPage>
    );
}
