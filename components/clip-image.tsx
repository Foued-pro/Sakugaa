"use client";

import { useEffect, useRef, useState } from "react";

interface ClipImageProps {
    frame: string;
    /** Miniature basse définition de Sakugabooru : visible en attendant l'image nette, ou seule s'il n'y en a pas. */
    poster: string;
    alt: string;
    priority?: boolean;
}

const fill = "absolute inset-0 w-full h-full object-cover";

export function ClipImage({ frame, poster, alt, priority = false }: ClipImageProps) {
    const ref = useRef<HTMLImageElement>(null);
    const [failed, setFailed] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const sharp = frame && !failed ? frame : '';

    useEffect(() => {
        // L'image peut finir avant que React ne prenne la main sur la page.
        const image = ref.current;
        if (!image?.complete) return;
        if (image.naturalWidth === 0) setFailed(true);
        else setLoaded(true);
    }, [sharp]);

    if (!sharp) {
        if (!poster) return null;
        // Texte masqué : sinon il s'affiche sur la carte pendant le chargement.
        return <img src={poster} alt={alt} width={1280} height={720} loading={priority ? 'eager' : 'lazy'} decoding="async" className={`${fill} text-transparent`} />;
    }
    return (
        <>
            {poster && (
                // Petite miniature, vite là. Elle reste dessous : l'image nette la recouvre sans laisser voir le fond.
                <img src={poster} alt="" aria-hidden="true" loading={priority ? 'eager' : 'lazy'} decoding="async" className={fill} />
            )}
            <img
                ref={ref}
                src={sharp}
                alt={alt}
                width={1280}
                height={720}
                loading={priority ? 'eager' : 'lazy'}
                fetchPriority={priority ? 'high' : 'auto'}
                decoding="async"
                onLoad={() => setLoaded(true)}
                onError={() => setFailed(true)}
                className={`${fill} text-transparent transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
            />
        </>
    );
}
