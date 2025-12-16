# QDN Services & Limits (Qookies notes)

This document records constraints that affect “backup to QDN” and “encrypted publish”.

## Service types
Qortal Core defines service types in `org.qortal.arbitrary.misc.Service` (`~/github/qortal/src/main/java/org/qortal/arbitrary/misc/Service.java`).

Key points:
- There are **public** services (e.g., `DOCUMENT`, `FILE`, `JSON`) and **private** services (e.g., `DOCUMENT_PRIVATE`, `FILE_PRIVATE`).
- Private services are intended for encrypted payloads and are validated as such.

## Size limits (service-level validation)
From `Service.java`:
- `JSON`: **25 KiB**
- `THUMBNAIL`: **500 KiB**
- `IMAGE` / `IMAGE_PRIVATE`: **10 MiB**
- `QCHAT_ATTACHMENT` / `_PRIVATE`: **1 MiB** (also enforces a file extension allowlist in Core)
- `ATTACHMENT` / `_PRIVATE`: **50 MiB**
- `APP`: **50 MiB**
- `GIF_REPOSITORY`: **25 MiB**
- `MAIL_PRIVATE`: **5 MiB**
- `MESSAGE` / `_PRIVATE`: **1 MiB**
- Many services (notably `DOCUMENT`, `DOCUMENT_PRIVATE`, `FILE`, `FILE_PRIVATE`, `LIST`, `PLAYLIST`) have **no explicit max** in `Service.java` (other constraints may still apply elsewhere).

## Global max file size
Core’s `ArbitraryDataFile` has a hard limit:
- `MAX_FILE_SIZE = 2 GiB` (`~/github/qortal/src/main/java/org/qortal/arbitrary/ArbitraryDataFile.java`)

## Private service encryption validation
Core validates single-file resources by inspecting the start of the file contents:
- Private services require the file to start with `qortalEncryptedData` or `qortalGroupEncryptedData`.
- Public services reject payloads starting with those prefixes.

Implication for Qookies:
- If we use Qortal’s built-in encryption helpers (via `qortalRequest` publish/encrypt), we should publish backups to a `_PRIVATE` service (e.g., `DOCUMENT_PRIVATE`), not `JSON`.
- For small, intentionally public data (e.g., shareable bookmarks), `JSON` can work if under 25 KiB; otherwise use `DOCUMENT`/`LIST`.

