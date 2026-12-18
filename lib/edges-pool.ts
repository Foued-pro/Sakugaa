import { describeAll, search, type Found } from '@/lib/edges';
import type { Framing, Gray } from '@/lib/framing';

/** Contours de ces images, et leur comparaison avec ceux de l'autre vidéo si « against » est donné. */
export interface Job { images: Gray[]; framing: Framing; ratio: number; against?: Float32Array[] }
export interface Answer { features: Float32Array[]; found?: Found | undefined }

const MAX_WORKERS = 6;

/**
 * Plusieurs calculs en même temps, un par cœur, en laissant un cœur à la page.
 * Si le navigateur refuse, tout se fait dans la page, plus lentement.
 */
export function createPool(signal: AbortSignal) {
    const size = Math.max(1, Math.min(MAX_WORKERS, (navigator.hardwareConcurrency || 2) - 1));
    const idle: Worker[] = [];
    const all: Worker[] = [];
    const queue: (() => void)[] = [];
    let broken = false;

    const close = () => {
        all.forEach(worker => worker.terminate());
        queue.splice(0).forEach(wake => wake());
    };
    signal.addEventListener('abort', close, { once: true });

    const borrow = async (): Promise<Worker | null> => {
        while (!broken && !signal.aborted) {
            const free = idle.pop();
            if (free) return free;
            if (all.length < size) {
                try {
                    // @ts-expect-error TypeScript prend ce fichier pour du CommonJS ; Next, lui, a besoin de cette écriture.
                    const worker = new Worker(new URL('./edges-worker.ts', import.meta.url), { type: 'module' });
                    all.push(worker);
                    return worker;
                } catch {
                    broken = true;
                    break;
                }
            }
            await new Promise<void>(resolve => queue.push(resolve));
        }
        return null;
    };
    const ask = (worker: Worker, job: Job) => new Promise<Answer | null>(resolve => {
        const stopped = () => resolve(null);
        signal.addEventListener('abort', stopped, { once: true });
        worker.onmessage = ({ data }: MessageEvent<Answer>) => { signal.removeEventListener('abort', stopped); resolve(data); };
        worker.onerror = () => { signal.removeEventListener('abort', stopped); broken = true; resolve(null); };
        worker.postMessage(job);
    });

    const run = async (job: Job): Promise<Answer> => {
        const worker = await borrow();
        const answer = worker && await ask(worker, job);
        if (worker && answer) idle.push(worker);
        if (broken) queue.splice(0).forEach(wake => wake()); else queue.shift()?.();
        signal.throwIfAborted();
        if (answer) return answer;
        await new Promise(resolve => setTimeout(resolve));
        const features = describeAll(job.images, job.framing, job.ratio);
        return { features, found: job.against && search(job.against, features) };
    };
    return { run, close: () => { signal.removeEventListener('abort', close); close(); } };
}
