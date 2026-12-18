"use client";

import Link from "next/link";
import Script from "next/script";
import { useSyncExternalStore } from "react";

const GA_ID = 'G-J55R47HKP4';
const STORAGE_KEY = 'analytics-consent';
const CHANGE_EVENT = 'analytics-consent-change';
/** Le choix est redemandé au bout de six mois. */
const MAX_AGE = 182 * 86_400_000;

type Consent = 'granted' | 'denied' | 'unset' | 'loading';

// Si le navigateur interdit le stockage, le choix vaut pour la visite en cours.
let sessionChoice: Consent | null = null;

function readConsent(): Consent {
    if (sessionChoice) return sessionChoice;
    try {
        const [choice, date] = (localStorage.getItem(STORAGE_KEY) ?? '').split(':');
        const fresh = Date.now() - Number(date) < MAX_AGE;
        return fresh && (choice === 'granted' || choice === 'denied') ? choice : 'unset';
    } catch {
        return 'unset';
    }
}

function clearAnalyticsCookies() {
    const root = location.hostname.split('.').slice(-2).join('.');
    for (const cookie of document.cookie.split('; ')) {
        const name = cookie.split('=')[0] ?? '';
        if (!name.startsWith('_ga')) continue;
        document.cookie = `${name}=; Max-Age=0; path=/`;
        document.cookie = `${name}=; Max-Age=0; path=/; domain=.${root}`;
    }
}

function saveConsent(choice: 'granted' | 'denied') {
    sessionChoice = choice;
    // Les anciens visiteurs peuvent avoir des cookies posés avant ce bandeau.
    if (choice === 'denied') clearAnalyticsCookies();
    try {
        localStorage.setItem(STORAGE_KEY, `${choice}:${Date.now()}`);
    } catch { /* stockage indisponible */ }
    window.dispatchEvent(new Event(CHANGE_EVENT));
}

function resetConsent() {
    const wasGranted = readConsent() === 'granted';
    sessionChoice = null;
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch { /* stockage indisponible */ }

    if (!wasGranted) {
        window.dispatchEvent(new Event(CHANGE_EVENT));
        return;
    }
    // Accord retiré : on efface les cookies de mesure, puis on recharge la page
    // pour que le script déjà lancé s'arrête vraiment.
    Object.assign(window, { [`ga-disable-${GA_ID}`]: true });
    clearAnalyticsCookies();
    location.reload();
}

function subscribe(onChange: () => void) {
    window.addEventListener(CHANGE_EVENT, onChange);
    return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

/** Google Analytics n'est chargé qu'après un accord explicite. */
export function AnalyticsConsent() {
    const consent = useSyncExternalStore<Consent>(subscribe, readConsent, () => 'loading');

    if (consent === 'granted') {
        return (
            <>
                <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="lazyOnload" />
                <Script id="google-analytics" strategy="lazyOnload">
                    {`window.dataLayer = window.dataLayer || [];
function gtag(){window.dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${GA_ID}');`}
                </Script>
            </>
        );
    }

    if (consent !== 'unset') return null;

    return (
        <section aria-label="Cookie consent" className="fixed bottom-4 inset-x-4 z-40 mx-auto max-w-2xl rounded-2xl border border-border bg-card p-5 shadow-2xl sm:flex sm:items-center sm:gap-6">
            <div>
                <h2 className="font-semibold text-foreground">We value your privacy</h2>
                <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
                    We use cookies to analyze our traffic and improve your experience.
                    You can accept or decline them at any time.{" "}
                    <Link href="/privacy" className="underline text-foreground/90 hover:text-foreground">Privacy policy</Link>
                </p>
            </div>
            <div className="mt-4 flex gap-3 sm:mt-0 sm:shrink-0">
                <button
                    type="button"
                    onClick={() => saveConsent('denied')}
                    className="btn-smooth h-10 flex-1 sm:flex-none px-5 rounded-full border border-border bg-surface-muted text-sm font-medium text-foreground hover:bg-white/10"
                >
                    Decline
                </button>
                <button
                    type="button"
                    onClick={() => saveConsent('granted')}
                    className="btn-smooth h-10 flex-1 sm:flex-none px-5 rounded-full border border-white/20 bg-[#2A2A35] text-foreground text-sm font-semibold hover:bg-[#343442] hover:border-white/35"
                >
                    Accept
                </button>
            </div>
        </section>
    );
}

export function CookieSettingsButton({ className = 'text-xs text-muted-foreground hover:text-foreground transition-colors' }: { className?: string }) {
    return (
        <button type="button" onClick={resetConsent} className={className}>
            Cookie settings
        </button>
    );
}
