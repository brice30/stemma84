-- « Y » n'est pas une cause : des logiciels (MyHeritage, Family Tree) écrivent
-- CAUS Y pour dire que l'événement a eu lieu, et l'import en faisait une ligne
-- « Cause : Y » dans les détails. On la retire.
UPDATE events SET details = nullif(trim(replace(char(10) || details || char(10),
    char(10) || 'Cause : Y' || char(10), char(10)), char(10)), '')
WHERE instr(char(10) || details || char(10), char(10) || 'Cause : Y' || char(10)) > 0;
