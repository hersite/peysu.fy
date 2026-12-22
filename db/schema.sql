-- Catálogo compartido: un único documento JSON con control de revisión.
-- Las tablas sj12_* y sj15_* las crea el Worker al usarlas.
-- Se puede ejecutar más de una vez: no modifica datos existentes.
CREATE TABLE IF NOT EXISTS libraries (
  id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO libraries (id, revision, payload) VALUES ('main', 0, 'null');
