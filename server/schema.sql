-- Accounts for NEXO. One row per player: a nickname, a hash of the written-down player code,
-- and the save file. No email, no real name, no tracking.
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL,
  code_hash TEXT NOT NULL UNIQUE,
  save TEXT NOT NULL DEFAULT '{}',
  rev INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_accounts_code ON accounts (code_hash);

-- One row per signed-in device. Signing in on a second device adds a token instead of
-- replacing the first, so a tablet and a phone both keep saving to the same account.
CREATE TABLE IF NOT EXISTS tokens (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tokens_account ON tokens (account_id, created_at);
