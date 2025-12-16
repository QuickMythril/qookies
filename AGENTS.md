# Qookies – Agent Instructions

This repo is for **Qookies**, a Qortal Q-App that inspects and manages same-origin browser storage (starting with `localStorage`), with optional backup/restore and QDN publish/restore.

## How to work in this repo
- Keep changes small and focused; don’t introduce heavy frameworks unless the project already has them.
- Treat this app as a “power tool”: prioritize safety UX and clear warnings over convenience.
- Update design docs as decisions are made:
  - `docs/design.md` for product/UX/architecture
  - `docs/research-qdn.md` for QDN constraints/limits that affect implementation

## Security and UX requirements (non-negotiable)
- Never render storage values as HTML. Display as text only (escape by default).
- Destructive actions must require explicit confirmation and show scope (key count).
- Values are hidden by default; click-to-reveal and click again to hide (optionally add “show all” behind an “unsafe” toggle).
- Make it obvious which origin is being modified (`location.origin`).

## QDN publish guidance
- If publishing encrypted backups using Qortal’s built-in encryption, use a `_PRIVATE` service (e.g., `DOCUMENT_PRIVATE`) and ensure payload is encrypted (Core validates this).
- Avoid `JSON` for backups unless data is very small (25 KiB limit).

## Documentation-first workflow
- When you learn something (limits, behaviors, integration quirks), record it in `docs/` so future agents can pick up without repeating research.
