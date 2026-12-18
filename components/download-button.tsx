"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { track } from "@/lib/track";
import { createPortal } from "react-dom";
import { Clock, Download, X } from "lucide-react";

const emptySubscribe = () => () => {};

const STORAGE_KEY = "sakugaa-dl-log";
const LIMIT_PER_MIN = 10;
const WINDOW_MS = 60_000;
const COOLDOWN_SECONDS = 15;
const STREAM_THRESHOLD_BYTES = 40 * 1024 * 1024;

interface DownloadButtonProps {
    fileUrl: string;
    clipId: number;
    fileSize: number;
    ext: string;
}

function readRecentDownloads(): number[] {
    try {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw) as unknown;
        if (!Array.isArray(parsed)) return [];
        const now = Date.now();
        return parsed.filter((t): t is number => typeof t === "number" && now - t < WINDOW_MS);
    } catch {
        return [];
    }
}

function recordDownload() {
    try {
        const recent = readRecentDownloads();
        recent.push(Date.now());
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(recent));
    } catch {
        // sessionStorage indisponible
    }
}

export function DownloadButton({ fileUrl, clipId, fileSize, ext }: DownloadButtonProps) {
    const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
    const [downloading, setDownloading] = useState(false);
    const [cooldown, setCooldown] = useState(0);
    const [dismissed, setDismissed] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    useEffect(() => {
        if (cooldown <= 0) return;
        const interval = setInterval(() => {
            setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
        }, 1000);
        return () => clearInterval(interval);
    }, [cooldown]);

    const triggerCooldown = (seconds = COOLDOWN_SECONDS) => {
        setDismissed(false);
        setErrorMsg(null);
        setCooldown(seconds);
    };

    const handleDownload = async () => {
        if (downloading) return;
        if (cooldown > 0) {
            setDismissed(false);
            return;
        }

        setErrorMsg(null);
        const recent = readRecentDownloads();
        if (recent.length >= LIMIT_PER_MIN) {
            triggerCooldown(COOLDOWN_SECONDS);
            return;
        }

        track('download');
        const href = `/api/download?${new URLSearchParams({ url: fileUrl, id: String(clipId) })}`;

        if (fileSize > STREAM_THRESHOLD_BYTES) {
            recordDownload();
            const anchor = document.createElement("a");
            anchor.href = href;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            return;
        }

        setDownloading(true);
        try {
            const res = await fetch(href);
            if (res.status === 429) {
                const retryHeader = Number(res.headers.get("Retry-After") ?? COOLDOWN_SECONDS);
                triggerCooldown(Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader : COOLDOWN_SECONDS);
                return;
            }
            if (!res.ok) {
                setDismissed(false);
                setErrorMsg("Download temporarily unavailable. Please try again shortly.");
                return;
            }

            recordDownload();
            const blob = await res.blob();
            const objectUrl = URL.createObjectURL(blob);
            const anchor = document.createElement("a");
            anchor.href = objectUrl;
            anchor.download = `sakuga-${clipId}.${ext.toLowerCase()}`;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
        } catch {
            setDismissed(false);
            setErrorMsg("Download temporarily unavailable. Please try again shortly.");
        } finally {
            setDownloading(false);
        }
    };

    const showPopup = (cooldown > 0 && !dismissed) || errorMsg !== null;

    return (
        <>
            <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="group btn-smooth flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium border border-border bg-surface-muted text-foreground hover:border-white/35 hover:bg-white/[0.06] disabled:opacity-60"
            >
                {downloading ? (
                    <span className="w-[18px] h-[18px] border-2 border-current/40 border-t-current rounded-full animate-spin" aria-hidden="true" />
                ) : (
                    <Download size={18} className="transition-transform duration-200 group-hover:translate-y-0.5" aria-hidden="true" />
                )}
                {downloading ? "Downloading…" : "Download"}
            </button>

            {isClient && showPopup && createPortal(
                <div
                    role="status"
                    aria-live="polite"
                    className="rise fixed bottom-6 right-6 z-50 w-[calc(100vw-2rem)] max-w-sm overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
                >
                    <div className="flex items-start gap-3 p-4">
                        <div className="w-9 h-9 rounded-full bg-surface-muted text-foreground flex items-center justify-center shrink-0">
                            <Clock className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-foreground">
                                {cooldown > 0 ? "Too many downloads" : "Download failed"}
                            </p>
                            <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">
                                {cooldown > 0
                                    ? `Too many downloads per minute. Please wait ${cooldown}s.`
                                    : errorMsg}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                setDismissed(true);
                                setErrorMsg(null);
                            }}
                            aria-label="Close notification"
                            className="p-1 text-muted-foreground hover:text-foreground transition-colors shrink-0"
                        >
                            <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                    </div>
                    {cooldown > 0 && (
                        <div className="h-1 w-full bg-surface-muted">
                            <div
                                className="h-full bg-white/50 transition-[width] duration-1000 ease-linear"
                                style={{ width: `${(cooldown / COOLDOWN_SECONDS) * 100}%` }}
                            />
                        </div>
                    )}
                </div>,
                document.body
            )}
        </>
    );
}
