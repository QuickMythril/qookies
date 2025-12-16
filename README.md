# Qookies

Qookies is a Qortal Q-App focused on transparency and control over same-origin browser storage (starting with `localStorage` and `sessionStorage`).

**Goal:** show every storage key/value the app can access (including those created by other Q-Apps), and let users safely manage them (view/edit/delete/create, backup/restore, and optionally publish selected backups to QDN).

## Why
Many Q-Apps store settings and lists locally without users realizing it. Qookies makes that data visible and manageable.

## Status
MVP in progress. For design/research notes see:
- `docs/design.md`
- `docs/research-qdn.md`

## Testing (preview)
- Open Qortal Hub / QDN preview and select this folder.
- Qookies runs entirely client-side from `index.html`.
