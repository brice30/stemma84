-- Clé de secours d'un compte, pour choisir un nouveau mot de passe sans
-- connaître l'ancien (« Mot de passe oublié ? »). Seule l'empreinte de la clé est
-- gardée ; elle ne sert qu'une fois. NULL : pas de clé.
ALTER TABLE users ADD COLUMN reset_key TEXT;
