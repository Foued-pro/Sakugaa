import type { Metadata } from "next";
import { ContactForm } from "@/components/contact-form";

export const metadata: Metadata = {
    title: "Contact",
    description: "Ask a question, report a problem or request the removal of a clip.",
    alternates: { canonical: "/contact" },
};

export default function ContactPage() {
    return (
        <main className="min-h-screen bg-background text-foreground pt-32 pb-24 px-5 md:px-10">
            <div className="max-w-xl mx-auto">
                <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-foreground">Contact</h1>
                <p className="mt-4 text-muted-foreground leading-relaxed">
                    Ask a question, report a problem or request the removal of a clip. For a removal, include the link to the clip.
                    If you have a GitHub account and prefer not to give your email, you can also open a <a href="https://github.com/foufouadi/sakugaa/issues" target="_blank" rel="noopener noreferrer" className="text-foreground underline underline-offset-4">public issue</a>.
                </p>
                <ContactForm />
            </div>
        </main>
    );
}
