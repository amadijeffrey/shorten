-- IDs are handed out in blocks: each nextval() reserves [v, v + 999] for one
-- app instance. INCREMENT BY must equal ID_BLOCK_SIZE (checked at startup).
-- START 916132832 = 62^5, the smallest ID whose Base62 form is 6 characters.
CREATE SEQUENCE IF NOT EXISTS url_id_seq START 916132832 INCREMENT BY 1000;

CREATE TABLE IF NOT EXISTS urls (
  code        VARCHAR(32) PRIMARY KEY,
  long_url    TEXT        NOT NULL,
  is_custom   BOOLEAN     NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
