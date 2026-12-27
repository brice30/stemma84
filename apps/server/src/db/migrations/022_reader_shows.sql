-- Ce que voit un lecteur ou un lien de partage, au choix du propriétaire : les
-- personnes vivantes, les fiches privées, les actes et notes privés. Tout est
-- masqué au départ, comme avant : les accès déjà donnés ne montrent rien de plus.
ALTER TABLE users ADD COLUMN shows_living INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN shows_private_people INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN shows_private_acts INTEGER NOT NULL DEFAULT 0;
