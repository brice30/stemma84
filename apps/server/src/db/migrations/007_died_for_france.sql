-- Étiquette « Mort pour la France » (mention portée en marge de l'acte de décès).
ALTER TABLE persons ADD COLUMN died_for_france INTEGER NOT NULL DEFAULT 0;
