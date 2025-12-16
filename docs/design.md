# Qookies – Design Notes

## Problem statement
Qortal Q-Apps and Qortal UI components can store user data locally (often in `localStorage`). Most users don’t know this data exists, where it lives, or how to manage it.

Qookies provides:
- Transparency: enumerate and display everything it can access.
- Control: edit/delete/create keys; backup/restore; selective export.
- Portability: optional publish/restore to/from QDN (public or encrypted).

## Runtime assumptions (important)
- QDN apps are typically rendered inside Qortal UI’s QDN browser iframe with `sandbox="allow-scripts allow-same-origin …"`. That means:
  - `localStorage` is available.
  - Storage is **per-origin** (scheme + host + port), not per app.
  - Multiple QDN resources/apps loaded from the same node origin can share and read the same `localStorage`.
- Qookies can only show/manage storage for the origin it is running on. It cannot access other origins’ storage.
- For early testing, use Hub/UI preview mode (folder preview is fine) rather than publishing to QDN.

## Scope (phased)
**Phase 1 (MVP)**
- Enumerate `localStorage` and `sessionStorage` keys/values.
- Search/filter keys and values.
- Values hidden by default; click-to-reveal (and click again to hide).
- Show/hide all values (show-all confirms).
- Show per-entry size (bytes) and allow sorting by key/size.
- View value safely (never render as HTML).
- Edit value (raw string + “format as JSON” helper).
- Create/delete keys, clear-all with hard confirmation.
- Backup/export selected (download `.json`).
- Restore/import backup (merge with preview).

**Phase 2**
- Add “safe mode” helpers: quick redaction patterns and optional auto-hide timer.
- Diff/merge tools for restore (preview changes).

**Phase 3**
- Publish selected backups to QDN (public or private).
- Restore from QDN (by name/identifier/search).

**Out of scope (initially)**
- IndexedDB/CacheStorage inspection (possible later).
- Automatic app-specific schema knowledge (we can add heuristics, but shouldn’t hardcode keys).

## UX principles / safety
- Default to **read-only view** until user explicitly enables editing.
- Always show current origin (`location.origin`) so users understand what scope they’re editing.
- “Dangerous” actions (delete/clear/overwrite restore/publish) require explicit confirmation and show the affected key count.
- Backups are encouraged before destructive operations (one-click “Export current selection”).
- Editing model:
  - Values are hidden by default; click to reveal/hide.
  - When “Editing unlocked” is enabled, clicking a key/value enters inline edit.
  - Any write (create/rename/update/delete/restore/clear) requires confirmation before applying.

## Backup format (proposed)
Store raw strings because that’s what `localStorage`/`sessionStorage` contain.

```json
{
  "schema": "qookies-backup/v1",
  "origin": "http://localhost:12391",
  "createdAt": 1730000000000,
  "localStorage": [
    { "key": "someKey", "value": "someString" }
  ],
  "sessionStorage": [
    { "key": "someSessionKey", "value": "someString" }
  ]
}
```

Restore modes:
- **Merge**: set/overwrite only keys included in backup.
- Clearing is a separate explicit action (per store) if the user wants it.

## QDN publish/restore (proposed)
### Service selection
- `JSON` is constrained (25 KiB). For backups, prefer `DOCUMENT` (public) or `DOCUMENT_PRIVATE` (encrypted).
- Private services require encrypted payloads and are validated as such (see `docs/research-qdn.md`).

### Publish strategy
- Publish the backup JSON as a single-file resource.
- Identifier scheme (tentative):
  - Private backup: `qookies_backup_v1_<originHash>`
  - Public shareable list: `qookies_public_v1_<label>`
- Include metadata `title/description/tags` to make public resources discoverable.

### Privacy options
- **Public**: use `DOCUMENT` and publish plaintext JSON.
- **Private (recommended for backups)**: use `DOCUMENT_PRIVATE` with Qortal encryption so only selected public keys can decrypt (e.g., self-only).

## Open questions
- For QDN restore, do we want:
  - only “by exact name + identifier”, or
  - a guided search UI (e.g., “show my Qookies backups”)?
- Should we support per-key “publish profile” presets (e.g., “bookmarks” = public, “settings” = private)?
