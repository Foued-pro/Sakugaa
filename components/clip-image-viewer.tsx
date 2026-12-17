"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { X, ZoomIn, ZoomOut } from "lucide-react";

const emptySubscribe = () => () => {};

interface ClipImageViewerProps {
    src: string;
    fullSrc: string;
    alt: string;
    width: number;
    height: number;
}

const MIN_SCALE = 1;
const MAX_SCALE = 6;
const DOUBLE_SCALE = 2.5;
const CLOSE_DURATION_MS = 230;

const clampScale = (value: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));

export function ClipImageViewer({ src, fullSrc, alt, width, height }: ClipImageViewerProps) {
    const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
    const [mounted, setMounted] = useState(false);
    const [visible, setVisible] = useState(false);
    const [scale, setScale] = useState(1);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [dragging, setDragging] = useState(false);
    const [wheeling, setWheeling] = useState(false);

    const closeTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const wheelTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const dragRef = useRef<{
        active: boolean;
        moved: boolean;
        startX: number;
        startY: number;
        originX: number;
        originY: number;
    }>({ active: false, moved: false, startX: 0, startY: 0, originX: 0, originY: 0 });

    const resetZoom = () => {
        setScale(1);
        setOffset({ x: 0, y: 0 });
    };

    const openViewer = () => {
        clearTimeout(closeTimerRef.current);
        resetZoom();
        setMounted(true);
        requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true)));
    };

    const closeViewer = useCallback(() => {
        setVisible(false);
        setDragging(false);
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = setTimeout(() => setMounted(false), CLOSE_DURATION_MS);
    }, []);

    useEffect(() => {
        return () => {
            clearTimeout(closeTimerRef.current);
            clearTimeout(wheelTimerRef.current);
        };
    }, []);

    useEffect(() => {
        if (!mounted) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                closeViewer();
            } else if (e.key === "+" || e.key === "=") {
                setScale((s) => clampScale(s * 1.35));
            } else if (e.key === "-") {
                setScale((s) => {
                    const next = clampScale(s / 1.35);
                    if (next === 1) setOffset({ x: 0, y: 0 });
                    return next;
                });
            } else if (e.key === "0") {
                setScale(1);
                setOffset({ x: 0, y: 0 });
            }
        };

        window.addEventListener("keydown", onKey);
        return () => {
            document.body.style.overflow = prevOverflow;
            window.removeEventListener("keydown", onKey);
        };
    }, [mounted, closeViewer]);

    const stepZoom = (factor: number) => {
        setScale((s) => {
            const next = clampScale(s * factor);
            if (next === 1) setOffset({ x: 0, y: 0 });
            return next;
        });
    };

    const handleWheel = (e: React.WheelEvent) => {
        e.preventDefault();
        setWheeling(true);
        clearTimeout(wheelTimerRef.current);
        wheelTimerRef.current = setTimeout(() => setWheeling(false), 120);
        const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
        stepZoom(factor);
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0) return;
        dragRef.current = {
            active: true,
            moved: false,
            startX: e.clientX,
            startY: e.clientY,
            originX: offset.x,
            originY: offset.y,
        };
        if (scale > 1) {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
        }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        if (Math.hypot(dx, dy) > 5) dragRef.current.moved = true;
        if (scale > 1) {
            setOffset({
                x: dragRef.current.originX + dx,
                y: dragRef.current.originY + dy,
            });
        }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        const wasMoved = dragRef.current.moved;
        dragRef.current.active = false;
        setDragging(false);
        if (wasMoved) return;

        const target = e.target as HTMLElement;
        if (target.tagName !== "IMG") {
            closeViewer();
            return;
        }

        if (scale > 1) {
            resetZoom();
        } else {
            setScale(DOUBLE_SCALE);
            setOffset({
                x: (window.innerWidth / 2 - e.clientX) * 1.4,
                y: (window.innerHeight / 2 - e.clientY) * 1.4,
            });
        }
    };

    const controlBtn =
        "h-9 w-9 rounded-full bg-surface-muted/90 border border-white/15 text-foreground hover:bg-[#2A2A35] hover:border-white/30 flex items-center justify-center transition-colors";

    return (
        <>
            <button
                type="button"
                onClick={openViewer}
                aria-label={`Zoom image: ${alt}`}
                className="group relative block w-full cursor-zoom-in focus:outline-none"
            >
                <img
                    src={src}
                    alt={alt}
                    width={width}
                    height={height}
                    className="block w-full h-auto max-h-[78vh] object-contain mx-auto"
                />
                <span className="absolute bottom-3 right-3 px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-xs font-medium text-foreground inline-flex items-center gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity pointer-events-none">
                    <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
                    Click to zoom
                </span>
            </button>

            {isClient && mounted && createPortal(
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={alt}
                    className={`fixed inset-0 z-[80] bg-black/92 backdrop-blur-md flex flex-col select-none transition-opacity duration-[230ms] ${
                        visible ? "opacity-100" : "opacity-0"
                    }`}
                >
                    <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5">
                        <button type="button" onClick={() => stepZoom(1 / 1.35)} aria-label="Zoom out" className={controlBtn}>
                            <ZoomOut className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            onClick={resetZoom}
                            aria-label="Reset zoom"
                            className="h-9 px-3 rounded-full bg-surface-muted/90 border border-white/15 text-xs font-mono font-medium text-foreground hover:bg-[#2A2A35] hover:border-white/30 transition-colors"
                        >
                            {Math.round(scale * 100)}%
                        </button>
                        <button type="button" onClick={() => stepZoom(1.35)} aria-label="Zoom in" className={controlBtn}>
                            <ZoomIn className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            onClick={closeViewer}
                            aria-label="Close zoom view"
                            className="h-9 px-3.5 rounded-full bg-surface-muted/90 border border-white/15 text-xs font-medium text-foreground hover:bg-[#2A2A35] hover:border-white/30 inline-flex items-center gap-1.5 transition-colors ml-1"
                        >
                            <X className="w-4 h-4" aria-hidden="true" />
                            Close
                        </button>
                    </div>

                    <div
                        onWheel={handleWheel}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        className={`flex-1 w-full h-full overflow-hidden flex items-center justify-center touch-none transition-[transform,opacity] duration-250 ease-out ${
                            visible ? "scale-100 opacity-100" : "scale-95 opacity-0"
                        } ${scale > 1 ? (dragging ? "cursor-grabbing" : "cursor-grab") : "cursor-zoom-in"}`}
                    >
                        <img
                            src={fullSrc}
                            alt={alt}
                            draggable={false}
                            style={{
                                transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
                                transition: dragging || wheeling ? "none" : "transform 320ms cubic-bezier(0.22, 1, 0.36, 1)",
                            }}
                            className="max-w-[94vw] max-h-[90vh] object-contain"
                        />
                    </div>
                </div>,
                document.body
            )}
        </>
    );
}
