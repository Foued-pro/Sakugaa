-- Comptes : ni mot de passe, ni e-mail, ni nom réel.
CREATE TABLE users (
    id TEXT PRIMARY KEY,
    -- Empreinte de l'identifiant Google : sans la clé secrète, elle ne mène à personne.
    google_key TEXT NOT NULL UNIQUE,
    name TEXT COLLATE NOCASE UNIQUE,
    created_at INTEGER NOT NULL,
    banned INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE sessions (
    -- Empreinte du jeton : celui du cookie n'est jamais enregistré.
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);

CREATE TABLE avatars (
    -- Sert d'adresse publique : elle ne révèle pas l'identifiant du compte.
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    image BLOB NOT NULL
);

CREATE TABLE favorites (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    clip_id INTEGER NOT NULL,
    clip TEXT NOT NULL,
    added_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, clip_id)
) WITHOUT ROWID;

CREATE TABLE comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    clip_id INTEGER NOT NULL,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
);
CREATE INDEX comments_clip ON comments(clip_id, id);
CREATE INDEX comments_user ON comments(user_id, created_at);

CREATE TABLE reports (
    comment_id INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (comment_id, user_id)
) WITHOUT ROWID;
CREATE INDEX reports_user ON reports(user_id);
