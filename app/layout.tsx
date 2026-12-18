import { BrowsingStarted } from "@/components/images-ready";
import type { Metadata } from "next";
import { DM_Sans, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { AnalyticsConsent } from "@/components/analytics-consent";
import { PageViews } from "@/components/page-views";
import { Suspense } from "react";

const dmSans = DM_Sans({
    subsets: ["latin"],
    variable: "--font-dm-sans",
    weight: ["400", "500", "700"],
    display: "swap",
});

const instrumentSerif = Instrument_Serif({
    subsets: ["latin"],
    variable: "--font-instrument",
    weight: "400",
    style: ["normal", "italic"],
    display: "swap",
});

export const metadata: Metadata = {
    title: {
        default: "Sakugaa",
        template: "%s | Sakugaa",
    },
    description: "Watch the best sakuga cuts from Sakugabooru frame by frame, slow them down, and see them next to their key animation.",
    keywords: ["sakuga", "anime", "animation", "sakugabooru", "animators", "clips", "japanese animation"],
    metadataBase: new URL("https://sakugaa.com"),
    openGraph: {
        title: "Sakugaa: anime sakuga clips, frame by frame",
        description: "Watch the best sakuga cuts from Sakugabooru frame by frame, slow them down, and see them next to their key animation.",
        url: "https://sakugaa.com",
        siteName: "Sakugaa",
        type: "website",
        locale: "en_US",
    },
    twitter: {
        card: "summary_large_image",
        title: "Sakugaa",
        description: "Watch the best sakuga cuts from Sakugabooru frame by frame, slow them down, and see them next to their key animation.",
    },
    robots: {
        index: true,
        follow: true,
    },
    icons: {
        icon: '/favicon.svg?v=2',
    },
};

export default function RootLayout({
                                       children,
                                   }: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        <html lang="en" className="scroll-smooth" data-scroll-behavior="smooth">
        <head>
            <link rel="preconnect" href="https://www.sakugabooru.com" />
        </head>
        <body className={`${dmSans.variable} ${instrumentSerif.variable} font-sans antialiased bg-background text-foreground`}>
        <BrowsingStarted />
        <Navbar />
        {children}
        <Footer />
        <AnalyticsConsent />
        <Suspense fallback={null}><PageViews /></Suspense>
        </body>
        </html>
    );
}