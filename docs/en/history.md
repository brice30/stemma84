# Change history

*[Version française](../historique.md)*

Stemma84 has kept a trace of each save made in the tree since version 0.22.0. You can see what changed, who did it, when, and go back.

## Where to find it

- **Follow-up → Change history**: the whole tree, newest first. For the owner and the people who can edit; a reader does not see it.
- **At the bottom of a person's record**: only what concerns them (their record, names, events, notes, research, corrections, media).

## What a change shows

![Change history](../images/en/historique.webp)

Each line is a save: the date and time, the account that made it, where it came from and the records touched. It can come from:

- **data entry**: a change made on screen;
- **an AI proposal** that was accepted;
- **an undo**: a change reversed;
- **a synchronisation**: a change from a linked laptop.

Clicking the line shows the details, record by record and field by field: the value before and the one after. A record created, deleted or restored is marked as such.

The filters at the top of the screen choose a period and the account that made the change. **Show older ones** loads more.

## Undoing

**Undo this change** puts the previous values back: a record created is deleted, a deleted record comes back, a changed field takes its former value again. The undo is itself recorded in the history, and can therefore be undone in turn.

If one of the records has been changed since, or if something has been attached to a record this change had created (an event, a child…), Stemma84 says so and does nothing. **Force the undo** puts the former values back all the same, overwriting what was done afterwards on those fields: keep it for when you know what you are doing.

Some changes cannot be undone: those from a synchronisation, whose previous value the server does not know, and those made before version 0.22.0.

## For developers

- `revisions` table (migration [017_revisions.sql](../../apps/server/src/db/migrations/017_revisions.sql)): one row per call to `edit()`, with its origin (`kind`), the account, the time, and for an undo the change it reverses (`undoes`, `undone_by`).
- Each row of the `change_log` carries its revision (`revision_id`) and the previous values (`previous`).
- Routes: [routes/revisions.ts](../../apps/server/src/routes/revisions.ts) (`GET /api/revisions`, `GET /api/revisions/:id`, `POST /api/revisions/:id/undo`).
