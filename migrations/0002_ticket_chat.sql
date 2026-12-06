-- ============================================================================
-- MIGRATION 0002: 2-WAY LIVE CHAT THREADS FOR SUPPORT & WARRANTY TICKETS
-- ============================================================================

CREATE TABLE IF NOT EXISTS ticket_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id  INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  sender     TEXT NOT NULL, -- 'customer' | 'admin' | 'system'
  body       TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_ticket_msgs_tid ON ticket_messages(ticket_id, id ASC);

-- Backfill legacy tickets into ticket_messages if any exist
INSERT INTO ticket_messages (ticket_id, sender, body, created_at)
SELECT t.id, 'customer', t.message, t.created_at
FROM tickets t
WHERE NOT EXISTS (SELECT 1 FROM ticket_messages m WHERE m.ticket_id = t.id);

INSERT INTO ticket_messages (ticket_id, sender, body, created_at)
SELECT t.id, 'admin', t.admin_reply, COALESCE(t.replied_at, t.created_at)
FROM tickets t
WHERE t.admin_reply IS NOT NULL
  AND TRIM(t.admin_reply) != ''
  AND NOT EXISTS (
    SELECT 1 FROM ticket_messages m WHERE m.ticket_id = t.id AND m.sender = 'admin'
  );
