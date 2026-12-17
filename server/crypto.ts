const encoder = new TextEncoder();

function base64url(bytes: ArrayBuffer | Uint8Array): string {
    return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** 256 bits tirés au hasard : impossible à deviner. */
export const randomToken = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

export const sha256 = async (text: string) => base64url(await crypto.subtle.digest('SHA-256', encoder.encode(text)));

export async function hmac(key: string, text: string): Promise<string> {
    const imported = await crypto.subtle.importKey('raw', encoder.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return base64url(await crypto.subtle.sign('HMAC', imported, encoder.encode(text)));
}

export function decodeBase64url(text: string): string {
    const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0)));
}
