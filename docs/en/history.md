# Change history

*[Version française](../historique.md)*

Stemma84 has kept a trace of each save made in the tree since version 0.22.0. You can see what changed, who did it, when, and go back.

## Where to find it

- **Follow-up → Change history**: the whole tree, newest first. For the owner and the people who can edit; a reader does not see it.
- **At the bottom of a person's record**: only what concerns them (their record, names, events, notes, research, corrections, media, conclusions, censuses, and the notarial deeds they appear in).

## What a change shows

![Change history](../images/en/historique.webp)

Each line is a save: the date and time, the account that made it, where it came from and the records touched. Its origin can be:

- **Edit**: a change made on screen;
- **AI proposal**: a proposal that was accepted;
- **AI**: corrections closed or reopened by the AI, with no approval to wait for (since version 0.59.0); the author is the name of its token;
- **Undo**: a change reversed;
- **Sync**: a change from a linked laptop.

Clicking the line shows the details, record by record and field by field: the value before and the one after. A record created, deleted or restored is marked as such.

The filters at the top of the screen choose a period and, if there are several accounts, the one that made the change. **Show older ones** loads more.

## Undoing

**Undo this change** puts the previous values back: a record created is deleted, a deleted record comes back, a changed field takes its former value again. The undo is itself recorded in the history, and can therefore be undone in turn.

- An **AI** line is undone as a whole: all the corrections of the batch get back their previous status, note and check. For a single one, use **Undo** next to that correction, in the Corrections screen.
- Undoing a census household proposed by the AI puts it back among the proposals to check.
- A deleted census household comes back with all its lines. If its source has been deleted since, first undo the deletion of the source.
- Undoing a merge also gives back the main person and the starting person of accesses limited to a branch.

If one of the records has been changed since, or if something has been attached to a record this change had created (an event, a child…), Stemma84 says so and does nothing. **Force the undo** puts the former values back all the same, overwriting what was done afterwards on those fields: keep it for when you know what you are doing.

Some changes cannot be undone: those from a synchronisation before version 0.39.1, whose previous values were not kept, and those made before version 0.22.0. A file erased from the disk does not come back either.

A GEDCOM import or a restoration does not appear in the history. An import that replaces the tree empties the history: to go back, restore the backup made just before.

## For developers

- `revisions` table (migration [017_revisions.sql](../../apps/server/src/db/migrations/017_revisions.sql)): one row per call to `edit()`, with its origin (`kind`: `edit`, `proposal`, `undo` or `sync`), the account, the time, and for an undo the change it reverses (`undoes`, `undone_by`). An action of the AI is an `edit` whose summary (`summary`) is `close_corrections` or `reopen_corrections`. `moves` (migration 031) keeps what a merge changes outside the tree.
- Each row of the `change_log` carries its revision (`revision_id`) and the previous values (`previous`).
- Routes: [routes/revisions.ts](../../apps/server/src/routes/revisions.ts) (`GET /api/revisions`, `GET /api/revisions/users`, `GET /api/revisions/:id`, `POST /api/revisions/:id/undo`); for a single correction, `POST /api/corrections/:id/undo`.
