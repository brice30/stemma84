-- Guide de l'IA : date à laquelle il a été proposé à un compte, pour ne le faire qu'une fois.
ALTER TABLE users ADD COLUMN ai_guide_offered_at TEXT;
