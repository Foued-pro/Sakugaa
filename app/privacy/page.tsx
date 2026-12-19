import type { Metadata } from "next";
import Link from "next/link";
import { CountingSwitch } from "@/components/counting-switch";
import { LegalPage, LegalSection, legalLink } from "@/components/legal-page";

export const metadata: Metadata = {
    title: "Privacy Policy",
    description: "What Sakugaa keeps about your visit, why, and how to say no.",
    alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
    return (
        <LegalPage title="Privacy" updated="December 19, 2026">
            <LegalSection title="When you visit the site">
                <p>
                    I make Sakugaa on my own, and I&apos;d like to know if it works well for the people who use it. So the site
                    counts which pages and clips are opened, what people search for, how long they stay and whether they compare,
                    save, share or download something. It also notes when an error shows up, because that&apos;s usually how I find
                    out that something is broken.
                </p>
                <p>
                    Along with that, it keeps the country and city a visit comes from, the internet provider, the browser and its
                    language, the type of device, and the site that sent you here if there was one. To avoid counting you twice,
                    the site uses a temporary code based on your connection and browser. It changes every day, so I can&apos;t tell if
                    you came back, and I never know who you are.
                </p>
                <p>
                    I only look at the totals, to see what people enjoy and what makes them leave. The details are deleted after
                    30 days and the general numbers after three months. The <a href="https://github.com/foufouadi/sakugaa" target="_blank" rel="noopener noreferrer" className={legalLink}>code is
                    public</a> if you want to see how it works.
                </p>
                <p>
                    If you&apos;d rather not be counted, you can turn it off here and nothing changes for you on the site. It will only keep
                    the technical record of each request, which I need to spot errors and robots.
                </p>
                <CountingSwitch />
            </LegalSection>

            <LegalSection title="When you compare two versions">
                <p>
                    Your browser works out on its own how a clip lines up with its drawings. The result is then saved, so the next
                    person doesn&apos;t have to wait for it. It only counts once somebody on another connection gets the same one, and to
                    check that, the site keeps a temporary code based on your connection. If you tell me whether a comparison is right,
                    or which frames are wrong, the same kind of code makes sure each connection counts once. These codes are deleted after 30 days at most, and I
                    can&apos;t tell who you are from them.
                </p>
            </LegalSection>

            <LegalSection title="Cookies">
                <p>
                    Sakugaa only uses cookies if you sign in, to remember that it&apos;s you for up to 30 days. That&apos;s why you
                    didn&apos;t see a cookie banner when you arrived.
                </p>
            </LegalSection>

            <LegalSection title="If you create an account">
                <p>
                    You don&apos;t need an account to watch clips, and without one your list of favorites simply stays in your browser.
                    If you do want one, you have to be at least 15. You sign in with Google, and the only thing
                    the site receives from them is an identifier, so it can recognize you next time.
                </p>
                <p>
                    Your account then holds the name and picture you chose, your favorites, your comments, the replies you
                    got and any comment you reported. Other visitors can see your name, your picture and your comments, but not the
                    rest.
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
                    them to answer you and I don&apos;t keep them longer than I need to. If you&apos;d rather not give your email, you can also
                    open an <a href="https://github.com/foufouadi/sakugaa/issues" target="_blank" rel="noopener noreferrer" className={legalLink}>issue on GitHub</a>, but
                    everyone can read those.
                </p>
            </LegalSection>

            <LegalSection title="Who else is involved">
                <p>
                    The site runs on Cloudflare, which also stores its data. The videos come directly from Sakugabooru, so your
                    browser connects to their servers when you play one. Google takes care of the sign-in and of my
                    mailbox. Some of these companies may handle data outside Europe, for example in the United States.
                </p>
                <p>There are no ads on Sakugaa, and nothing is sold.</p>
            </LegalSection>

            <LegalSection title="Your rights">
                <p>
                    You can ask me what the site knows about you, have it corrected or deleted, or ask me to stop using it.
                    The <Link href="/contact" className={legalLink}>contact page</Link> is the easiest way to do that. If my answer doesn&apos;t
                    satisfy you, you can take it to the data protection authority of your country, which in France is
                    the <a href="https://www.cnil.fr/en" target="_blank" rel="noopener noreferrer" className={legalLink}>CNIL</a>.
                </p>
                <p>
                    Since the law asks me to spell it out, the person responsible for this data is me, Foued Attar. Accounts are
                    based on the service you asked for, and the rest on my legitimate interest in
                    running and improving the site.
                </p>
            </LegalSection>
        </LegalPage>
    );
}
