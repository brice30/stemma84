-- Accès limité à une branche de l'arbre : une personne de départ, et ce qu'on
-- prend autour d'elle (privacy/branch.ts). NULL : tout l'arbre.
ALTER TABLE users ADD COLUMN branch_person_id TEXT;
ALTER TABLE users ADD COLUMN branch_kind TEXT CHECK (branch_kind IN ('ancestors', 'descendants', 'family'));
-- Éditeur autorisé par le propriétaire à brancher son IA (le propriétaire l'est toujours).
ALTER TABLE users ADD COLUMN ai_allowed INTEGER NOT NULL DEFAULT 0;
-- Le compte dont l'IA a fait la proposition : un compte limité ne voit que les siennes.
ALTER TABLE proposals ADD COLUMN user_id TEXT;
UPDATE proposals SET user_id = (SELECT user_id FROM api_tokens WHERE api_tokens.id = proposals.token_id);
