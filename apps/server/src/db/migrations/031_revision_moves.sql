-- Ce qu'une fusion change hors de l'arbre (individu principal, personne de départ
-- des accès limités à une branche), pour que son annulation le remette aussi.
-- [{ "kind": "root" | "branch", "user": id du compte, "from": personne, "to": personne }]
ALTER TABLE revisions ADD COLUMN moves TEXT;
