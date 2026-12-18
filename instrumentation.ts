import { getCloudflareContext } from '@opennextjs/cloudflare';
import { keepError } from '@/lib/error-note';

/** Appelée par Next à chaque erreur du serveur. */
export function onRequestError(error: unknown) {
    try {
        keepError(getCloudflareContext().ctx, error instanceof Error ? error.message : 'unknown error');
    } catch {
        // Hors de Cloudflare : rien à noter.
    }
}
