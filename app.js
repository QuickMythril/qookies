(() => {
  const state = {
    filter: '',
    editUnlocked: false,
    sortField: 'default', // 'default' | 'key' | 'size'
    sortDir: 'asc', // 'asc' | 'desc'
    entries: [],
    selected: new Set(),
    revealed: new Set(),
    editing: null, // { store: 'local'|'session', key: string, field: 'key'|'value', draft: string }
    addOpen: false,
    importOpen: false,
    importData: null,
  };

  const el = {
    origin: document.getElementById('origin'),
    counts: document.getElementById('counts'),
    status: document.getElementById('status'),
    search: document.getElementById('search'),
    showAllValues: document.getElementById('showAllValues'),
    hideAllValues: document.getElementById('hideAllValues'),
    refresh: document.getElementById('refresh'),
    editUnlocked: document.getElementById('editUnlocked'),
    addKey: document.getElementById('addKey'),
    exportSelected: document.getElementById('exportSelected'),
    exportAll: document.getElementById('exportAll'),
    importFile: document.getElementById('importFile'),
    deleteSelected: document.getElementById('deleteSelected'),
    clearLocal: document.getElementById('clearLocal'),
    clearSession: document.getElementById('clearSession'),
    selectAllVisible: document.getElementById('selectAllVisible'),
    sortKey: document.getElementById('sortKey'),
    sortSize: document.getElementById('sortSize'),

    addPanel: document.getElementById('addPanel'),
    addStore: document.getElementById('addStore'),
    addKeyInput: document.getElementById('addKeyInput'),
    addValueInput: document.getElementById('addValueInput'),
    addSave: document.getElementById('addSave'),
    addCancel: document.getElementById('addCancel'),

    importPanel: document.getElementById('importPanel'),
    importClose: document.getElementById('importClose'),
    importApply: document.getElementById('importApply'),
    importApplyLocal: document.getElementById('importApplyLocal'),
    importApplySession: document.getElementById('importApplySession'),
    importFileName: document.getElementById('importFileName'),
    importSchema: document.getElementById('importSchema'),
    importOrigin: document.getElementById('importOrigin'),
    importCreatedAt: document.getElementById('importCreatedAt'),
    importCounts: document.getElementById('importCounts'),

    tbody: document.getElementById('entriesTbody'),
  };

  function storeLabel(store) {
    return store === 'local' ? 'localStorage' : 'sessionStorage';
  }

  function entryId(store, key) {
    return `${store}\u0000${key}`;
  }

  function bytesOf(str) {
    const s = String(str);
    try {
      if (typeof TextEncoder !== 'undefined') {
        return new TextEncoder().encode(s).length;
      }
    } catch {
      // fall back
    }
    return s.length;
  }

  function formatBytes(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n < 0) return '—';
    const units = ['B', 'KiB', 'MiB', 'GiB'];
    let value = n;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
      value /= 1024;
      unit += 1;
    }
    const digits = unit === 0 ? 0 : value < 10 ? 1 : 0;
    return `${value.toFixed(digits)} ${units[unit]}`;
  }

  function nowIsoForFilename() {
    return new Date().toISOString().replace(/[:.]/g, '-');
  }

  function setStatus(message, kind = '') {
    el.status.className = `status${kind ? ` ${kind}` : ''}`;
    el.status.textContent = message;
  }

  function getStorage(store) {
    return store === 'local' ? window.localStorage : window.sessionStorage;
  }

  function safeGetOrigin() {
    try {
      return window.location && typeof window.location.origin === 'string'
        ? window.location.origin
        : '—';
    } catch {
      return '—';
    }
  }

  function readStore(store) {
    const storage = getStorage(store);
    const items = [];
    try {
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key == null) continue;
        let value = null;
        try {
          value = storage.getItem(key);
        } catch (err) {
          value = null;
        }
        const valueString = value == null ? '' : String(value);
        const keyBytes = bytesOf(key);
        const valueBytes = bytesOf(valueString);
        items.push({
          store,
          key,
          value: valueString,
          keyBytes,
          valueBytes,
          totalBytes: keyBytes + valueBytes,
        });
      }
    } catch (err) {
      throw new Error(`${storeLabel(store)} is not accessible: ${err && err.message ? err.message : String(err)}`);
    }
    return items;
  }

  function refreshEntries({ quiet = false } = {}) {
    let entries = [];
    try {
      entries = [...readStore('local'), ...readStore('session')];
      entries.sort((a, b) => {
        if (a.store !== b.store) return a.store < b.store ? -1 : 1;
        return a.key.localeCompare(b.key);
      });
    } catch (err) {
      entries = [];
      setStatus(err.message || String(err), 'error');
    }

    state.entries = entries;

    const validIds = new Set(entries.map((e) => entryId(e.store, e.key)));
    state.selected = new Set([...state.selected].filter((id) => validIds.has(id)));
    state.revealed = new Set([...state.revealed].filter((id) => validIds.has(id)));
    if (state.editing && !validIds.has(entryId(state.editing.store, state.editing.key))) {
      state.editing = null;
    }

    if (!quiet) {
      setStatus(`Loaded ${entries.length} keys.`, 'ok');
    }
    render();
  }

  function compareEntries(a, b) {
    const dir = state.sortDir === 'desc' ? -1 : 1;

    if (state.sortField === 'key') {
      const cmpKey = a.key.localeCompare(b.key);
      if (cmpKey) return cmpKey * dir;
      if (a.store !== b.store) return a.store < b.store ? -1 : 1;
      return 0;
    }

    if (state.sortField === 'size') {
      const cmpSize = a.totalBytes - b.totalBytes;
      if (cmpSize) return cmpSize * dir;
      const cmpKey = a.key.localeCompare(b.key);
      if (cmpKey) return cmpKey;
      if (a.store !== b.store) return a.store < b.store ? -1 : 1;
      return 0;
    }

    return 0;
  }

  function visibleEntries() {
    const q = state.filter.trim().toLowerCase();
    const filtered = q
      ? state.entries.filter((e) => e.key.toLowerCase().includes(q) || e.value.toLowerCase().includes(q))
      : state.entries;

    if (state.sortField === 'default') return filtered;
    return [...filtered].sort(compareEntries);
  }

  function updateCounts(visible) {
    const localCount = state.entries.filter((e) => e.store === 'local').length;
    const sessionCount = state.entries.filter((e) => e.store === 'session').length;
    const selectedCount = state.selected.size;
    const parts = [
      `local ${localCount}`,
      `session ${sessionCount}`,
      `visible ${visible.length}`,
      `selected ${selectedCount}`,
    ];
    el.counts.textContent = parts.join(' · ');
  }

  async function copyText(labelText, text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        setStatus(`Copied ${labelText} to clipboard.`, 'ok');
        return true;
      }
    } catch {
      // fall through to legacy path
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'true');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) {
        setStatus(`Copied ${labelText} to clipboard.`, 'ok');
        return true;
      }
      setStatus('Copy failed.', 'error');
      return false;
    } catch (err) {
      setStatus(`Copy failed: ${err && err.message ? err.message : String(err)}`, 'error');
      return false;
    }
  }

  async function copyWithButtonFeedback(labelText, text, button) {
    const ok = await copyText(labelText, text);
    if (!ok || !button) return;
    const original = button.textContent;
    button.textContent = 'Copied';
    button.disabled = true;
    window.setTimeout(() => {
      button.textContent = original;
      button.disabled = false;
    }, 900);
  }

  function toggleReveal(store, key) {
    const id = entryId(store, key);
    if (state.revealed.has(id)) state.revealed.delete(id);
    else state.revealed.add(id);
    render();
  }

  function showAllVisibleValues() {
    const visible = visibleEntries();
    if (visible.length === 0) {
      setStatus('No visible values to show.', 'error');
      return;
    }
    const msg =
      `Show all values for ${visible.length} visible entries?\n\n` +
      `This may render a lot of data and could take a moment.`;
    if (!confirmWrite(msg)) return;
    for (const entry of visible) {
      state.revealed.add(entryId(entry.store, entry.key));
    }
    setStatus(`Showing ${visible.length} values.`, 'ok');
    render();
  }

  function hideAllValues() {
    const count = state.revealed.size;
    state.revealed.clear();
    setStatus(count ? 'All values hidden.' : 'Values already hidden.', 'ok');
    render();
  }

  function startEdit(store, key, field, initial) {
    state.editing = { store, key, field, draft: initial };
    render();
  }

  function cancelEdit() {
    state.editing = null;
    render();
  }

  function confirmWrite(message) {
    return window.confirm(message);
  }

  function safeStorageGet(storage, key) {
    try {
      const v = storage.getItem(key);
      return v == null ? '' : String(v);
    } catch {
      return '';
    }
  }

  function applyRename(store, oldKey, newKey) {
    if (newKey === oldKey) {
      setStatus('No changes to apply.', 'ok');
      cancelEdit();
      return;
    }
    if (!newKey) {
      setStatus('Key cannot be empty.', 'error');
      return;
    }

    const storage = getStorage(store);
    const existingTarget = storage.getItem(newKey);
    const oldValue = storage.getItem(oldKey);
    if (oldValue == null) {
      setStatus('Original key no longer exists.', 'error');
      cancelEdit();
      refreshEntries({ quiet: true });
      return;
    }

    const msg =
      `Rename key?\n\n` +
      `Store: ${storeLabel(store)}\n` +
      `Old key: ${oldKey}\n` +
      `New key: ${newKey}\n\n` +
      (existingTarget != null ? `Note: "${newKey}" already exists and will be overwritten.\n\n` : '') +
      `This will create/overwrite "${newKey}" and delete "${oldKey}".`;

    if (!confirmWrite(msg)) return;

    try {
      storage.setItem(newKey, oldValue);
      storage.removeItem(oldKey);
      const oldId = entryId(store, oldKey);
      const newId = entryId(store, newKey);
      if (state.selected.has(oldId)) {
        state.selected.delete(oldId);
        state.selected.add(newId);
      }
      if (state.revealed.has(oldId)) {
        state.revealed.delete(oldId);
        state.revealed.add(newId);
      }
      setStatus(`Renamed key in ${storeLabel(store)}.`, 'ok');
    } catch (err) {
      setStatus(`Rename failed: ${err && err.message ? err.message : String(err)}`, 'error');
    } finally {
      cancelEdit();
      refreshEntries({ quiet: true });
    }
  }

  function applyValue(store, key, newValue) {
    const storage = getStorage(store);
    const oldValue = safeStorageGet(storage, key);
    const msg =
      `Apply value change?\n\n` +
      `Store: ${storeLabel(store)}\n` +
      `Key: ${key}\n` +
      `Old length: ${oldValue.length}\n` +
      `New length: ${String(newValue).length}\n\n` +
      `This will overwrite the current value for "${key}".`;

    if (!confirmWrite(msg)) return;

    try {
      storage.setItem(key, String(newValue));
      setStatus(`Updated value in ${storeLabel(store)}.`, 'ok');
    } catch (err) {
      setStatus(`Update failed: ${err && err.message ? err.message : String(err)}`, 'error');
    } finally {
      cancelEdit();
      refreshEntries({ quiet: true });
    }
  }

  function deleteKey(store, key) {
    const storage = getStorage(store);
    const exists = storage.getItem(key) != null;
    const msg =
      `Delete key?\n\n` +
      `Store: ${storeLabel(store)}\n` +
      `Key: ${key}\n\n` +
      (exists ? `This will permanently remove "${key}".` : `Note: "${key}" is already missing.`);

    if (!confirmWrite(msg)) return;

    try {
      storage.removeItem(key);
      state.selected.delete(entryId(store, key));
      state.revealed.delete(entryId(store, key));
      setStatus(`Deleted key from ${storeLabel(store)}.`, 'ok');
    } catch (err) {
      setStatus(`Delete failed: ${err && err.message ? err.message : String(err)}`, 'error');
    } finally {
      refreshEntries({ quiet: true });
    }
  }

  function deleteSelected() {
    const ids = [...state.selected];
    if (ids.length === 0) {
      setStatus('No selected keys.', 'error');
      return;
    }

    const msg =
      `Delete selected keys?\n\n` +
      `Count: ${ids.length}\n\n` +
      `This will permanently remove the selected keys.`;

    if (!confirmWrite(msg)) return;

    let deleted = 0;
    let failed = 0;
    for (const id of ids) {
      const [store, key] = id.split('\u0000');
      try {
        getStorage(store).removeItem(key);
        deleted += 1;
      } catch {
        failed += 1;
      }
    }
    state.selected.clear();
    state.revealed.clear();
    setStatus(`Deleted ${deleted} keys.${failed ? ` Failed: ${failed}.` : ''}`, failed ? 'error' : 'ok');
    refreshEntries({ quiet: true });
  }

  function clearStore(store) {
    const storage = getStorage(store);
    const count = storage.length;
    const msg =
      `Clear ${storeLabel(store)}?\n\n` +
      `This will delete ${count} keys.\n\n` +
      `This cannot be undone.`;

    if (!confirmWrite(msg)) return;

    try {
      storage.clear();
      state.selected = new Set([...state.selected].filter((id) => !id.startsWith(`${store}\u0000`)));
      state.revealed = new Set([...state.revealed].filter((id) => !id.startsWith(`${store}\u0000`)));
      setStatus(`Cleared ${storeLabel(store)} (${count} keys).`, 'ok');
    } catch (err) {
      setStatus(`Clear failed: ${err && err.message ? err.message : String(err)}`, 'error');
    } finally {
      refreshEntries({ quiet: true });
    }
  }

  function openAddPanel() {
    state.addOpen = true;
    el.addPanel.hidden = false;
    el.addKeyInput.value = '';
    el.addValueInput.value = '';
    el.addStore.value = 'local';
    el.addKeyInput.focus();
  }

  function closeAddPanel() {
    state.addOpen = false;
    el.addPanel.hidden = true;
  }

  function addKey() {
    const store = el.addStore.value === 'session' ? 'session' : 'local';
    const key = el.addKeyInput.value;
    const value = el.addValueInput.value;

    if (!key) {
      setStatus('Key cannot be empty.', 'error');
      return;
    }

    const storage = getStorage(store);
    const exists = storage.getItem(key) != null;

    const msg =
      `Create key?\n\n` +
      `Store: ${storeLabel(store)}\n` +
      `Key: ${key}\n` +
      `Value length: ${String(value).length}\n\n` +
      (exists ? `Note: "${key}" already exists and will be overwritten.` : '');

    if (!confirmWrite(msg)) return;

    try {
      storage.setItem(key, String(value));
      setStatus(`Saved key to ${storeLabel(store)}.`, 'ok');
      closeAddPanel();
    } catch (err) {
      setStatus(`Create failed: ${err && err.message ? err.message : String(err)}`, 'error');
    } finally {
      refreshEntries({ quiet: true });
    }
  }

  function buildBackupObject(entries) {
    const localStorageEntries = [];
    const sessionStorageEntries = [];
    for (const e of entries) {
      const target = e.store === 'local' ? localStorageEntries : sessionStorageEntries;
      target.push({ key: e.key, value: e.value });
    }

    return {
      schema: 'qookies-backup/v1',
      origin: safeGetOrigin(),
      createdAt: Date.now(),
      localStorage: localStorageEntries,
      sessionStorage: sessionStorageEntries,
    };
  }

  function downloadJson(filename, obj) {
    const json = JSON.stringify(obj, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setStatus(`Downloaded ${filename}.`, 'ok');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function exportAll() {
    const backup = buildBackupObject(state.entries);
    const filename = `qookies-backup-${nowIsoForFilename()}.json`;
    downloadJson(filename, backup);
  }

  function exportSelected() {
    const ids = [...state.selected];
    if (ids.length === 0) {
      setStatus('No selected keys to export.', 'error');
      return;
    }
    const selectedEntries = [];
    const byId = new Map(state.entries.map((e) => [entryId(e.store, e.key), e]));
    for (const id of ids) {
      const e = byId.get(id);
      if (e) selectedEntries.push(e);
    }
    const backup = buildBackupObject(selectedEntries);
    const filename = `qookies-backup-selected-${nowIsoForFilename()}.json`;
    downloadJson(filename, backup);
  }

  function openImportPanel(parsed, fileName) {
    state.importOpen = true;
    state.importData = parsed;
    el.importPanel.hidden = false;
    el.importFileName.textContent = fileName || '—';
    el.importSchema.textContent = parsed.schema || '—';
    el.importOrigin.textContent = parsed.origin || '—';
    el.importCreatedAt.textContent = parsed.createdAt ? new Date(parsed.createdAt).toLocaleString() : '—';

    const localCount = Array.isArray(parsed.localStorage) ? parsed.localStorage.length : 0;
    const sessionCount = Array.isArray(parsed.sessionStorage) ? parsed.sessionStorage.length : 0;
    el.importCounts.textContent = `local ${localCount} · session ${sessionCount}`;

    el.importApplyLocal.checked = localCount > 0;
    el.importApplySession.checked = sessionCount > 0;
  }

  function closeImportPanel() {
    state.importOpen = false;
    state.importData = null;
    el.importPanel.hidden = true;
    el.importFile.value = '';
  }

  function normalizeBackup(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('Backup file is not a JSON object.');
    const schema = typeof raw.schema === 'string' ? raw.schema : '';
    if (!schema) throw new Error('Missing "schema".');

    // Accept v1 with localStorage/sessionStorage arrays.
    if (schema === 'qookies-backup/v1') {
      return {
        schema,
        origin: typeof raw.origin === 'string' ? raw.origin : '',
        createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : null,
        localStorage: Array.isArray(raw.localStorage) ? raw.localStorage : [],
        sessionStorage: Array.isArray(raw.sessionStorage) ? raw.sessionStorage : [],
      };
    }

    throw new Error(`Unsupported schema: ${schema}`);
  }

  function handleImportFile(file) {
    const reader = new FileReader();
    reader.onerror = () => setStatus('Failed to read file.', 'error');
    reader.onload = () => {
      try {
        const raw = JSON.parse(String(reader.result || ''));
        const parsed = normalizeBackup(raw);
        openImportPanel(parsed, file.name);
        setStatus('Backup loaded. Review and apply to restore.', 'ok');
      } catch (err) {
        setStatus(`Import failed: ${err && err.message ? err.message : String(err)}`, 'error');
      }
    };
    reader.readAsText(file);
  }

  function applyImport() {
    if (!state.importData) return;
    const applyLocal = !!el.importApplyLocal.checked;
    const applySession = !!el.importApplySession.checked;

    const localEntries = applyLocal && Array.isArray(state.importData.localStorage) ? state.importData.localStorage : [];
    const sessionEntries =
      applySession && Array.isArray(state.importData.sessionStorage) ? state.importData.sessionStorage : [];

    const total = localEntries.length + sessionEntries.length;
    if (total === 0) {
      setStatus('No entries selected to apply.', 'error');
      return;
    }

    const originHere = safeGetOrigin();
    const originThere = state.importData.origin || '';
    const originNote =
      originThere && originHere && originThere !== originHere
        ? `\n\nWarning: backup origin differs.\nBackup: ${originThere}\nHere: ${originHere}`
        : '';

    const msg =
      `Apply backup (merge)?\n\n` +
      `This will set/overwrite the keys in the backup.\n` +
      `localStorage entries: ${localEntries.length}\n` +
      `sessionStorage entries: ${sessionEntries.length}` +
      originNote;

    if (!confirmWrite(msg)) return;

    let applied = 0;
    let failed = 0;

    const applyList = (store, list) => {
      const storage = getStorage(store);
      for (const item of list) {
        if (!item || typeof item !== 'object') continue;
        const key = typeof item.key === 'string' ? item.key : '';
        if (!key) continue;
        const value = item.value == null ? '' : String(item.value);
        try {
          storage.setItem(key, value);
          applied += 1;
        } catch {
          failed += 1;
        }
      }
    };

    applyList('local', localEntries);
    applyList('session', sessionEntries);

    setStatus(`Applied ${applied} entries.${failed ? ` Failed: ${failed}.` : ''}`, failed ? 'error' : 'ok');
    closeImportPanel();
    refreshEntries({ quiet: true });
  }

  function updateSortButtons() {
    const arrow = state.sortDir === 'desc' ? '▼' : '▲';
    el.sortKey.textContent = state.sortField === 'key' ? `Key ${arrow}` : 'Key';
    el.sortSize.textContent = state.sortField === 'size' ? `Size ${arrow}` : 'Size';
  }

  function setSort(field) {
    if (state.sortField === field) {
      state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      render();
      return;
    }
    state.sortField = field;
    state.sortDir = 'asc';
    render();
  }

  function render() {
    updateSortButtons();
    el.origin.textContent = safeGetOrigin();

    const visible = visibleEntries();
    updateCounts(visible);

    const visibleIds = visible.map((e) => entryId(e.store, e.key));
    const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => state.selected.has(id));
    el.selectAllVisible.checked = allVisibleSelected;
    el.selectAllVisible.indeterminate = !allVisibleSelected && visibleIds.some((id) => state.selected.has(id));

    el.tbody.innerHTML = '';

    if (visible.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 6;
      td.style.color = 'var(--muted)';
      td.textContent = state.filter ? 'No entries match the filter.' : 'No keys found.';
      tr.appendChild(td);
      el.tbody.appendChild(tr);
      return;
    }

    for (const entry of visible) {
      const id = entryId(entry.store, entry.key);
      const isRevealed = state.revealed.has(id);
      const isSelected = state.selected.has(id);
      const isEditingKey =
        state.editing &&
        state.editing.store === entry.store &&
        state.editing.key === entry.key &&
        state.editing.field === 'key';
      const isEditingValue =
        state.editing &&
        state.editing.store === entry.store &&
        state.editing.key === entry.key &&
        state.editing.field === 'value';

      const tr = document.createElement('tr');

      // Select
      const tdSel = document.createElement('td');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = isSelected;
      cb.title = 'Select';
      cb.addEventListener('change', () => {
        if (cb.checked) state.selected.add(id);
        else state.selected.delete(id);
        render();
      });
      tdSel.appendChild(cb);
      tr.appendChild(tdSel);

      // Store badge
      const tdStore = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = 'badge';
      const strong = document.createElement('strong');
      strong.textContent = entry.store === 'local' ? 'Local' : 'Session';
      const small = document.createElement('span');
      small.textContent = entry.store === 'local' ? 'localStorage' : 'sessionStorage';
      badge.appendChild(strong);
      badge.appendChild(small);
      tdStore.appendChild(badge);
      tr.appendChild(tdStore);

      // Key
      const tdKey = document.createElement('td');
      if (isEditingKey) {
        const wrap = document.createElement('div');
        wrap.style.display = 'flex';
        wrap.style.gap = '8px';
        wrap.style.flexWrap = 'wrap';
        const input = document.createElement('input');
        input.type = 'text';
        input.value = state.editing.draft;
        input.style.width = '100%';
        input.style.maxWidth = '520px';
        input.addEventListener('input', () => {
          state.editing.draft = input.value;
        });
        const btnSave = document.createElement('button');
        btnSave.type = 'button';
        btnSave.className = 'small primary';
        btnSave.textContent = 'Apply';
        btnSave.addEventListener('click', () => applyRename(entry.store, entry.key, state.editing.draft));
        const btnCancel = document.createElement('button');
        btnCancel.type = 'button';
        btnCancel.className = 'small';
        btnCancel.textContent = 'Cancel';
        btnCancel.addEventListener('click', cancelEdit);
        wrap.appendChild(input);
        wrap.appendChild(btnSave);
        wrap.appendChild(btnCancel);
        tdKey.appendChild(wrap);
      } else {
        const keyDiv = document.createElement('div');
        keyDiv.className = 'key';
        keyDiv.textContent = entry.key;
        keyDiv.title = state.editUnlocked ? 'Click to rename' : 'Click to copy key';
        keyDiv.style.cursor = 'pointer';
        keyDiv.addEventListener('click', () => {
          if (state.editUnlocked) startEdit(entry.store, entry.key, 'key', entry.key);
          else copyText('key', entry.key);
        });
        tdKey.appendChild(keyDiv);
      }
      tr.appendChild(tdKey);

      // Size
      const tdSize = document.createElement('td');
      const sizeDiv = document.createElement('div');
      sizeDiv.className = 'size';
      sizeDiv.textContent = formatBytes(entry.totalBytes);
      sizeDiv.title = `key ${formatBytes(entry.keyBytes)} · value ${formatBytes(entry.valueBytes)} · total ${formatBytes(
        entry.totalBytes
      )}`;
      tdSize.appendChild(sizeDiv);
      tr.appendChild(tdSize);

      // Value
      const tdValue = document.createElement('td');
      if (isEditingValue) {
        const wrap = document.createElement('div');
        wrap.style.display = 'flex';
        wrap.style.gap = '8px';
        wrap.style.flexDirection = 'column';
        const ta = document.createElement('textarea');
        ta.value = state.editing.draft;
        ta.rows = 6;
        ta.addEventListener('input', () => {
          state.editing.draft = ta.value;
        });
        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.gap = '8px';
        actions.style.justifyContent = 'flex-end';
        const btnSave = document.createElement('button');
        btnSave.type = 'button';
        btnSave.className = 'small primary';
        btnSave.textContent = 'Apply';
        btnSave.addEventListener('click', () => applyValue(entry.store, entry.key, state.editing.draft));
        const btnCancel = document.createElement('button');
        btnCancel.type = 'button';
        btnCancel.className = 'small';
        btnCancel.textContent = 'Cancel';
        btnCancel.addEventListener('click', cancelEdit);
        actions.appendChild(btnSave);
        actions.appendChild(btnCancel);
        wrap.appendChild(ta);
        wrap.appendChild(actions);
        tdValue.appendChild(wrap);
      } else {
        const val = document.createElement('div');
        val.className = `value${isRevealed ? '' : ' hidden'}`;
        if (isRevealed) {
          val.textContent = entry.value;
          val.title = state.editUnlocked ? 'Click to edit value' : 'Click to hide';
        } else {
          val.textContent = `•••• (${entry.value.length} chars)`;
          val.title = state.editUnlocked ? 'Click to edit value' : 'Click to reveal';
        }
        val.style.cursor = 'pointer';
        val.addEventListener('click', () => {
          if (state.editUnlocked) startEdit(entry.store, entry.key, 'value', entry.value);
          else toggleReveal(entry.store, entry.key);
        });
        tdValue.appendChild(val);
      }
      tr.appendChild(tdValue);

      // Actions
      const tdActions = document.createElement('td');
      const actions = document.createElement('div');
      actions.className = 'row-actions';

      const btnToggle = document.createElement('button');
      btnToggle.type = 'button';
      btnToggle.className = 'small';
      btnToggle.textContent = isRevealed ? 'Hide' : 'Show';
      btnToggle.addEventListener('click', () => toggleReveal(entry.store, entry.key));

      const btnCopyKey = document.createElement('button');
      btnCopyKey.type = 'button';
      btnCopyKey.className = 'small';
      btnCopyKey.textContent = 'Copy key';
      btnCopyKey.addEventListener('click', () => copyWithButtonFeedback('key', entry.key, btnCopyKey));

      const btnCopyValue = document.createElement('button');
      btnCopyValue.type = 'button';
      btnCopyValue.className = 'small';
      btnCopyValue.textContent = 'Copy value';
      btnCopyValue.addEventListener('click', () => copyWithButtonFeedback('value', entry.value, btnCopyValue));

      const btnDelete = document.createElement('button');
      btnDelete.type = 'button';
      btnDelete.className = 'small danger';
      btnDelete.textContent = 'Delete';
      btnDelete.addEventListener('click', () => deleteKey(entry.store, entry.key));

      actions.appendChild(btnToggle);
      actions.appendChild(btnCopyKey);
      actions.appendChild(btnCopyValue);
      actions.appendChild(btnDelete);
      tdActions.appendChild(actions);
      tr.appendChild(tdActions);

      el.tbody.appendChild(tr);
    }
  }

  // Wire up global controls
  el.search.addEventListener('input', () => {
    state.filter = el.search.value;
    render();
  });
  el.showAllValues.addEventListener('click', showAllVisibleValues);
  el.hideAllValues.addEventListener('click', hideAllValues);
  el.refresh.addEventListener('click', () => refreshEntries());
  el.editUnlocked.addEventListener('change', () => {
    state.editUnlocked = !!el.editUnlocked.checked;
    cancelEdit();
    setStatus(state.editUnlocked ? 'Editing unlocked.' : 'Editing locked.', 'ok');
    render();
  });
  el.addKey.addEventListener('click', () => openAddPanel());
  el.addCancel.addEventListener('click', closeAddPanel);
  el.addSave.addEventListener('click', addKey);
  el.exportAll.addEventListener('click', exportAll);
  el.exportSelected.addEventListener('click', exportSelected);
  el.deleteSelected.addEventListener('click', deleteSelected);
  el.clearLocal.addEventListener('click', () => clearStore('local'));
  el.clearSession.addEventListener('click', () => clearStore('session'));
  el.sortKey.addEventListener('click', () => setSort('key'));
  el.sortSize.addEventListener('click', () => setSort('size'));

  el.selectAllVisible.addEventListener('change', () => {
    const visible = visibleEntries();
    const shouldSelect = !!el.selectAllVisible.checked;
    for (const e of visible) {
      const id = entryId(e.store, e.key);
      if (shouldSelect) state.selected.add(id);
      else state.selected.delete(id);
    }
    render();
  });

  el.importFile.addEventListener('change', () => {
    const file = el.importFile.files && el.importFile.files[0];
    if (!file) return;
    handleImportFile(file);
  });
  el.importClose.addEventListener('click', closeImportPanel);
  el.importApply.addEventListener('click', applyImport);

  // Initial render
  setStatus('Ready.', 'ok');
  refreshEntries({ quiet: true });
})();
