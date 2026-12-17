"use client";

import { useEffect, useRef, useState } from "react";

interface ClipImageProps {
    frame: string;
    /** Miniature basse définition de Sakugabooru, seulement si l'image nette n'existe pas. */
    poster: string;
    alt: string;
    priority?: boolean;
}

export function ClipImage({ frame, poster, alt, priority = false }: ClipImageProps) {
    const ref = useRef<HTMLImageElement>(null);
    const [failed, setFailed] = useState(false);
    const src = frame && !failed ? frame : poster;

    useEffect(() => {
        // L'erreur peut survenir avant que React ne prenne la main sur la page.
        const image = ref.current;
        if (image?.complete && image.naturalWidth === 0) setFailed(true);
    }, []);

    if (!src) return null;
    return (
        <img
            ref={ref}
            src={src}
            alt={alt}
            width={1280}
            height={720}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding={priority ? 'sync' : 'async'}
            onError={() => setFailed(true)}
            // Texte masqué : sinon il s'affiche sur la carte pendant le chargement.
            className="absolute inset-0 w-full h-full object-cover text-transparent"
        />
    );
}
