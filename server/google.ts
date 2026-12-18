/** Connexion avec Google (OpenID Connect, code + PKCE). On ne demande ni l'e-mail, ni le nom, ni la photo. */
import { LOCAL_PATH } from '../lib/account-rules';
import { decodeBase64url, hmac, randomToken, sha256 } from './crypto';
import { siteOrigin, type ReadyEnv } from './env';
import { createSession, now, readCookie, secretCookie } from './session';

const LOGIN = '__Host-login';
const LOGIN_SECONDS = 600;
const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

const callbackUrl = (env: ReadyEnv) => `${siteOrigin(env)}/api/auth/callback`;

function redirect(location: string, cookies: string[]): Response {
    const headers = new Headers({ Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    for (const cookie of cookies) headers.append('Set-Cookie', cookie);
    return new Response(null, { status: 302, headers });
}

/** Page du site où revenir ; toute autre adresse est remplacée par le compte. */
export function safePath(value: string | null, origin: string): string {
    if (!value || value.length > 300 || !LOCAL_PATH.test(value)) return '/account';
    const url = new URL(value, origin);
    return url.origin === origin && !url.pathname.startsWith('//') && !url.pathname.startsWith('/api/') ? url.pathname + url.search : '/account';
}

export async function startLogin(url: URL, env: ReadyEnv): Promise<Response> {
    const [state, nonce, verifier] = [randomToken(), randomToken(), randomToken()];
    const next = encodeURIComponent(safePath(url.searchParams.get('next'), siteOrigin(env)));
    const query = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID,
        redirect_uri: callbackUrl(env),
        response_type: 'code',
        scope: 'openid',
        state,
        nonce,
        code_challenge: await sha256(verifier),
        code_challenge_method: 'S256',
        prompt: 'select_account',
    });
    return redirect(`${AUTHORIZE}?${query}`, [secretCookie(LOGIN, [state, nonce, verifier, next].join('.'), LOGIN_SECONDS)]);
}

/** Identifiant Google, ou null si la réponse ne correspond pas exactement à notre demande. */
async function googleId(code: string, verifier: string, nonce: string, env: ReadyEnv): Promise<string | null> {
    const response = await fetch(TOKEN, {
        method: 'POST',
        signal: AbortSignal.timeout(10_000),
        body: new URLSearchParams({
            code,
            client_id: env.GOOGLE_CLIENT_ID,
            client_secret: env.GOOGLE_CLIENT_SECRET,
            redirect_uri: callbackUrl(env),
            grant_type: 'authorization_code',
            code_verifier: verifier,
        }),
    });
    if (!response.ok) {
        console.error('Connexion Google refusée', response.status);
        return null;
    }
    const { id_token: token } = await response.json() as { id_token?: string };
    // Reçu directement de Google en HTTPS : la norme dispense alors de vérifier la signature.
    const claims = JSON.parse(decodeBase64url(token?.split('.')[1] ?? '')) as { iss?: string; aud?: string; exp?: number; nonce?: string; sub?: string };
    const valid = ISSUERS.includes(claims.iss ?? '') && claims.aud === env.GOOGLE_CLIENT_ID && (claims.exp ?? 0) > now() && claims.nonce === nonce;
    return valid && claims.sub ? claims.sub : null;
}

export async function finishLogin(request: Request, url: URL, env: ReadyEnv): Promise<Response> {
    const forget = secretCookie(LOGIN, '', 0);
    const fail = (reason: string) => redirect(`${siteOrigin(env)}/account?error=${reason}`, [forget]);

    const [state, nonce, verifier, ...next] = (readCookie(request, LOGIN) ?? '').split('.');
    const code = url.searchParams.get('code');
    // L'état prouve que c'est bien ce navigateur qui a lancé la connexion.
    if (!state || !nonce || !verifier || !code || url.searchParams.get('state') !== state) return fail('signin');

    const id = await googleId(code, verifier, nonce, env).catch(() => null);
    if (!id) return fail('signin');

    const key = await hmac(env.ACCOUNT_KEY, id);
    await env.DB.prepare('INSERT INTO users (id, google_key, created_at) VALUES (?, ?, ?) ON CONFLICT (google_key) DO NOTHING')
        .bind(randomToken().slice(0, 22), key, now()).run();
    const user = await env.DB.prepare('SELECT id, banned, name FROM users WHERE google_key = ?').bind(key)
        .first<{ id: string; banned: number; name: string | null }>();
    if (!user) return fail('signin');
    if (user.banned) return fail('blocked');

    const path = safePath(decodeURIComponent(next.join('.')), siteOrigin(env));
    // Nouveau compte : le pseudo d'abord.
    const target = user.name ? path : `/account?next=${encodeURIComponent(path)}`;
    return redirect(siteOrigin(env) + target, [forget, ...await createSession(request, env, user.id)]);
}
