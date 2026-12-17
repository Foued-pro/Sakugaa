-- Une réponse est rangée sous le premier commentaire de la discussion. S'il est
-- supprimé, les réponses des autres restent.
ALTER TABLE comments ADD COLUMN root_id INTEGER REFERENCES comments(id) ON DELETE SET NULL;
CREATE INDEX comments_root ON comments(root_id, id);

-- Réponses et mentions @pseudo reçues.
CREATE TABLE notifications (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    comment_id INTEGER NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
    seen INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, comment_id)
) WITHOUT ROWID;
CREATE INDEX notifications_comment ON notifications(comment_id);
