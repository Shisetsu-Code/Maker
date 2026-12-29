-- Índice de diseños enviados desde el editor. El diseño completo (imágenes incluidas) vive en R2: disenos/<id>.json
CREATE TABLE IF NOT EXISTS disenos (
  id TEXT PRIMARY KEY,
  referencia TEXT NOT NULL UNIQUE,
  creado TEXT NOT NULL,
  actualizado TEXT,
  estado TEXT NOT NULL DEFAULT 'nuevo' CHECK (estado IN ('nuevo', 'revisando', 'aprobado', 'descartado')),
  plantilla TEXT NOT NULL,
  vista TEXT,
  dispositivo TEXT,
  marca TEXT,
  contacto_nombre TEXT NOT NULL,
  contacto_email TEXT NOT NULL,
  contacto_telefono TEXT,
  comentario TEXT,
  notas TEXT,
  bytes INTEGER NOT NULL,
  pais TEXT
);
CREATE INDEX IF NOT EXISTS disenos_creado ON disenos (creado DESC, id DESC);
CREATE INDEX IF NOT EXISTS disenos_estado ON disenos (estado, creado DESC);
