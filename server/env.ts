export interface Statement {
    bind(...values: unknown[]): Statement;
    first<T>(): Promise<T | null>;
    all<T>(): Promise<{ results: T[] }>;
    run(): Promise<{ meta: { changes: number } }>;
}
export interface Database {
    prepare(sql: string): Statement;
    batch(statements: Statement[]): Promise<unknown>;
}
interface Limiter { limit(options: { key: string }): Promise<{ success: boolean }> }

export interface AccountEnv {
    DB?: Database;
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
    /** Clé de l'empreinte des identifiants Google. La perdre, c'est perdre tous les comptes. */
    ACCOUNT_KEY?: string;
    /** Identifiant du compte qui modère (colonne « id » de la table users). */
    ADMIN_ID?: string;
    /** Adresse du site, à changer seulement en local. */
    SITE_ORIGIN?: string;
    LOGIN_LIMIT?: Limiter;
    ACCOUNT_LIMIT?: Limiter;
    COMMENT_LIMIT?: Limiter;
    EMAIL?: { send(message: { to: string; from: { email: string; name: string }; subject: string; text: string }): Promise<unknown> };
    CONTACT_EMAIL?: string;
}

/** Les mêmes réglages, une fois leur présence vérifiée. */
export type ReadyEnv = AccountEnv & Required<Pick<AccountEnv, 'DB' | 'GOOGLE_CLIENT_ID' | 'GOOGLE_CLIENT_SECRET' | 'ACCOUNT_KEY'>>;

export function isReady(env: AccountEnv): env is ReadyEnv {
    return Boolean(env.DB && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && (env.ACCOUNT_KEY?.length ?? 0) >= 32);
}

export const siteOrigin = (env: AccountEnv) => env.SITE_ORIGIN ?? 'https://sakugaa.com';

export async function allowed(limiter: Limiter | undefined, key: string): Promise<boolean> {
    return !limiter || (await limiter.limit({ key })).success;
}
