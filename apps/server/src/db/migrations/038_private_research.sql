-- Une recherche peut être privée, comme une note : cachée aux lecteurs et aux liens de partage.
-- Celles que l'on crée d'après un message de la famille le sont d'office : elles portent le nom
-- de l'expéditeur, à qui l'on a dit que seul le propriétaire le lirait.
ALTER TABLE research_tasks ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0;

-- La note ou la recherche tirée d'un message : tant qu'elle existe, il n'en faut pas une seconde.
ALTER TABLE contributions ADD COLUMN created_id TEXT;

-- Messages déjà gardés (0.48.0) : la note ou la recherche créée au même moment, avec le nom de l'expéditeur.
UPDATE contributions SET created_id = CASE result
  WHEN 'note' THEN (SELECT n.id FROM notes n WHERE instr(n.title, contributions.sender) > 0
    AND abs(julianday(n.created_at) - julianday(contributions.decided_at)) * 86400 < 5 LIMIT 1)
  WHEN 'research' THEN (SELECT r.id FROM research_tasks r WHERE instr(r.origin, contributions.sender) > 0
    AND abs(julianday(r.created_at) - julianday(contributions.decided_at)) * 86400 < 5 LIMIT 1)
  END WHERE status = 'accepted';
UPDATE research_tasks SET is_private = 1 WHERE id IN (SELECT created_id FROM contributions WHERE result = 'research' AND created_id IS NOT NULL);
