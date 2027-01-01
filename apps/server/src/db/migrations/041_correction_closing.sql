-- Corrections closes (ou remises à faire) par l'IA, sans proposition à accepter :
-- ce qu'elle a vérifié, sous quel nom et quand. L'écran le dit à côté du statut.
ALTER TABLE corrections ADD COLUMN note TEXT;       -- ce qui a été vérifié, ou pourquoi c'est sans suite
ALTER TABLE corrections ADD COLUMN status_by TEXT;  -- nom du jeton de l'IA qui a donné le statut ; NULL : une personne
ALTER TABLE corrections ADD COLUMN status_at TEXT;  -- quand l'IA l'a donné
