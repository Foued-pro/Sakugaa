"use client";

import { useEffect, useRef, useState } from "react";

interface ClipImageProps {
    frame: string;
    /** Miniature basse définition de Sakugabooru, si l'image nette manque. */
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
            decoding="async"
            onError={() => setFailed(true)}
            // La miniature légère occupe la place pendant que l'image nette arrive.
            style={frame && poster ? { backgroundImage: `url("${poster}")` } : undefined}
            // Texte masqué : sinon il s'affiche sur la carte pendant le chargement.
            className="absolute inset-0 w-full h-full object-cover bg-cover bg-center text-transparent"
        />
    );
}
