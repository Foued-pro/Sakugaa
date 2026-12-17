/** Adresse du visiteur pour les limites (préfixe /64 en IPv6, sinon trop facile à contourner). */
export function rateLimitKey(request: Request): string {
    const ip = request.headers.get('cf-connecting-ip')?.trim() || 'unknown';
    if (!ip.includes(':')) return ip;
    const [head = '', tail] = ip.split('::');
    const left = head ? head.split(':') : [];
    const right = tail ? tail.split(':') : [];
    const missing = Math.max(0, 8 - left.length - right.length);
    const full = [...left, ...Array<string>(missing).fill('0'), ...right];
    return full.slice(0, 4).map(part => part.padStart(4, '0')).join(':');
}
