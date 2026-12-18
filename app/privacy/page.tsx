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
            <LegalSection title="When you visit the site">
                <p>
                    I&apos;m the only one working on Sakugaa, and the only way for me to know if people enjoy it is to look at
                    how they use it. So when you visit, the site remembers which pages you opened, how long you stayed on them
                    and what you searched for. It also remembers if you compared, saved, shared or downloaded a clip, and if
                    you ran into an error, because that&apos;s usually how I find out that something is broken.
                </p>
                <p>
                    Along with that, it keeps the country and city you&apos;re visiting from, your internet provider, the browser
                    and type of device you&apos;re using, and the site that brought you here if there was one. Your name and your
                    account are never attached to any of this. The site can tell that two pages were opened by the same person during the
                    day, but the next day it has no way to recognize you, and it doesn&apos;t save your IP address.
                </p>
                <p>
                    After 30 days the details of your visit are deleted, and after three months the general numbers are
                    deleted too. If you&apos;d rather not be counted at all, <Link href="/contact" className={legalLink}>send me a message</Link> and
                    we&apos;ll sort it out.
                </p>
            </LegalSection>

            <LegalSection title="Cookies">
                <p>
                    The banner you see on your first visit is about Google Analytics, a Google tool that also counts visits
                    and shows me where people come from. It only runs if you accept. If you decline, Google Analytics gets nothing
                    about your visit and you won&apos;t see any difference on the site.
                </p>
                <p>
                    If you accept, its cookies can stay in your browser for up to two years, unless you change your mind,
                    which you can do here whenever you want. Either way, the site will ask you again after six months.
                </p>
                <CookieSettingsButton className="btn-smooth h-10 px-5 rounded-full border border-border bg-surface-muted text-sm font-medium text-foreground hover:bg-white/10" />
            </LegalSection>

            <LegalSection title="If you create an account">
                <p>
                    You don&apos;t need an account to watch clips, and without one your list of favorites simply stays in your browser.
                    If you do want one, you have to be at least 15. You sign in with Google, which gives the site a number
                    so it can recognize you next time. That number is stored in a scrambled form, and the site never
                    receives your email address, your real name, your Google photo or your password.
                </p>
                <p>
                    Your account then holds the name and picture you chose, your favorites, your comments, the replies you
                    got and any comment you reported. Other visitors can see your name, your picture and your comments, but not the
                    rest. There is also a cookie that keeps you signed in for up to 30 days, and it isn&apos;t used for anything else.
                </p>
                <p>
                    You can delete a comment whenever you like, or delete your whole account from
                    the <Link href="/account" className={legalLink}>account page</Link>. It disappears from the site right away, although a
                    backup copy can exist for up to 30 more days.
                </p>
            </LegalSection>

            <LegalSection title="If you write to me">
                <p>
                    Messages from the contact page arrive in my mailbox with the name and email address you typed. I use
                    them to answer you and I don&apos;t keep them longer than I need to.
                </p>
            </LegalSection>

            <LegalSection title="Who else is involved">
                <p>
                    The site runs on Cloudflare, which also stores its data. The videos come directly from Sakugabooru, so your
                    browser connects to their servers when you play one. Google takes care of the sign-in and of my
                    mailbox, and of Google Analytics if you accepted it. As with any website, these companies can see your IP address
                    when your browser connects to them, and some of them may handle data outside Europe, for example in the United States.
                </p>
                <p>There are no ads on Sakugaa and I don&apos;t sell your data to anyone.</p>
            </LegalSection>

            <LegalSection title="Your rights">
                <p>
                    You can ask me what the site knows about you, have it corrected or deleted, or ask me to stop using it.
                    The <Link href="/contact" className={legalLink}>contact page</Link> is the easiest way to do that. If my answer doesn&apos;t
                    satisfy you, you can take it to the data protection authority of your country, which in France is
                    the <a href="https://www.cnil.fr/en" target="_blank" rel="noopener noreferrer" className={legalLink}>CNIL</a>.
                </p>
                <p>
                    Since the law asks me to spell it out, the person responsible for this data is me, Foued Attar. Google Analytics is
                    based on your consent, accounts on the service you asked for, and the rest on my legitimate interest in
                    running and improving the site.
                </p>
            </LegalSection>
        </LegalPage>
    );
}
