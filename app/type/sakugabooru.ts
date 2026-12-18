/** Réponse brute de l'API Sakugabooru (champs utilisés par le site). */
export interface SakugabooruPost {
    id: number;
    tags: string;
    created_at: number;
    author: string;
    source?: string;
    score: number;
    file_size: number;
    file_ext: string;
    file_url?: string;
    preview_url?: string;
    sample_url?: string;
    jpeg_url?: string;
    rating: 's' | 'q' | 'e';
    width: number;
    height: number;
    parent_id?: number | null;
    has_children?: boolean;
}

export type TagType = 'general' | 'artist' | 'copyright' | 'terminology' | 'meta' | string;

/** Version allégée envoyée au navigateur pour les cartes. */
export interface ClipCardData {
    id: number;
    title: string;
    animators: string;
    score: number;
    isVideo: boolean;
    videoSrc: string;
    /** Première image nette de la vidéo, servie par /api/frame. */
    frame: string;
    poster: string;
    explicit: boolean;
    /** Une autre version existe : sa page propose la comparaison. Absent des anciens favoris. */
    comparable?: boolean;
}

export interface ClipDetail extends ClipCardData {
    tags: { name: string; type: TagType }[];
    presumed: boolean;
    uploader: string;
    source: string;
    createdAt: number;
    width: number;
    height: number;
    ext: string;
    fileSize: number;
    fileUrl: string;
    imageSrc: string;
    rating: SakugabooruPost['rating'];
    /** Autres versions du même plan : animation terminée, dessins, storyboard… */
    versions: ClipVersion[];
}

export interface ClipVersion extends ClipCardData {
    /** Étape de fabrication, ou null pour l'animation terminée. */
    stage: string | null;
    imageSrc: string;
    /** Vidéo ou GIF animé, à lire dans la comparaison ; vide pour une image fixe. */
    movingSrc: string;
}

export interface ArtistTag {
    name: string;
    count: number;
    type?: number | string;
}
