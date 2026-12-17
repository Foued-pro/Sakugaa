"use client";

import { useEffect, useRef, useState } from "react";

interface ClipPlayerProps {
    src: string;
    poster: string;
    width: number;
    height: number;
    title: string;
}

export function ClipPlayer({ src, poster, width, height, title }: ClipPlayerProps) {
    const ref = useRef<HTMLVideoElement>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        // L'erreur peut survenir avant que React ne prenne la main sur la page.
        if (ref.current?.error) setFailed(true);
    }, []);

    if (failed) {
        return (
            <div className="aspect-video w-full flex flex-col items-center justify-center gap-4 text-center text-white p-6">
                <p>This video could not be played here.</p>
                <a href={src} target="_blank" rel="noopener noreferrer" className="underline">Open the file on Sakugabooru</a>
            </div>
        );
    }

    return (
        <video
            ref={ref}
            src={src}
            poster={poster}
            controls
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            aria-label={title}
            onError={() => setFailed(true)}
            style={{ aspectRatio: width && height ? `${width} / ${height}` : '16 / 9' }}
            className="block w-full max-h-[78vh] object-contain"
        />
    );
}
