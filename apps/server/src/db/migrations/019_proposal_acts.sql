-- L'acte d'où vient une proposition de l'IA, et ce qui reste douteux dans sa lecture.
-- `source_id` : la source (l'acte, l'article…) que l'IA a lue pour faire la
-- proposition ; l'écran Propositions montre son image et son lien, pour vérifier
-- avant d'accepter. Sans lui, l'acte est retrouvé d'après l'opération quand
-- c'est possible (source modifiée, source citée, sources de l'événement modifié).
-- `doubt` : ce que l'IA n'a pas pu lire avec certitude (un mot, un chiffre, un
-- nom) ; l'écran le signale en orange et montre l'acte d'emblée.
-- Voir docs/ia-mcp.md, « Accepter ou refuser les propositions ».
ALTER TABLE proposals ADD COLUMN source_id TEXT;
ALTER TABLE proposals ADD COLUMN doubt TEXT;
