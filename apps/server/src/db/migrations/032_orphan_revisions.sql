-- Un import qui remplace l'arbre vidait le journal sans vider l'historique : ces
-- modifications restaient affichées, sans détail et sans pouvoir être annulées.
DELETE FROM revisions WHERE NOT EXISTS (SELECT 1 FROM change_log c WHERE c.revision_id = revisions.id);
