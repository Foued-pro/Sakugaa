import type { Metadata } from "next";
import { ContactForm } from "@/components/contact-form";

export const metadata: Metadata = {
    title: "Contact",
    description: "Ask a question, report a problem or request the removal of a clip.",
    alternates: { canonical: "/contact" },
};

export default function ContactPage() {
    return (
        <main className="min-h-screen bg-white pt-32 pb-24 px-6 md:px-12">
            <div className="max-w-xl mx-auto">
                <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-[#1a1a1a]">Contact</h1>
                <p className="mt-4 text-gray-600 leading-relaxed">
                    Ask a question, report a problem or request the removal of a clip. For a removal, include the link to the clip.
                </p>
                <ContactForm />
            </div>
        </main>
    );
}
