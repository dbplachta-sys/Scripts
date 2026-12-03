// ==UserScript==
// @name         AnkiWeb Bulk Move Decks
// @namespace    https://github.com/dbplachta-sys
// @version      1.0.0
// @description  Bulk-moves matching AnkiWeb decks under a specified parent deck.
// @author       David Plachta
// @match        https://ankiweb.net/decks*
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    // =========================================================================
    // USER CONFIGURATION — UPDATE THESE VARIABLES BEFORE RUNNING
    // =========================================================================

    // 1. The exact name of the parent deck you want to move decks under.
    //    (Make sure this deck already exists on AnkiWeb, or Anki will create it.)
    const PARENT_DECK = 'TARGET_PARENT_DECK';

    // 2. Regular expression to match which decks should be moved.
    //    Examples:
    //      /^Day\s/i        -> Matches any deck starting with "Day " (case-insensitive)
    //      /^Chapter\s\d+/i -> Matches "Chapter 1...", "Chapter 2...", etc.
    //      /./              -> Matches ALL decks (use with SKIP_DECKS below)
    const DECK_MATCH_REGEX = /^Day\s/i;

    // 3. Exact names of decks to ignore (e.g., decks already moved under PARENT_DECK,
    //    or unrelated decks you want to keep at the top level).
    //    Note: PARENT_DECK itself is automatically skipped.
    const SKIP_DECKS = [
        'Default',
        // 'Example Deck Already Moved',
    ];

    // 4. Delay (in milliseconds) between each deck rename to let AnkiWeb's UI
    //    update and avoid rate-limiting. Increase to 1200+ on slower connections.
    const DELAY_MS = 800;

    // 5. Set to `true` to preview which decks WILL be moved in the browser
    //    Console (F12) without actually renaming anything. Set to `false` to run.
    const DRY_RUN = false;

    // =========================================================================
    // SCRIPT LOGIC — NO EDITS NEEDED BELOW THIS LINE
    // =========================================================================

    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

    function setNativeValue(el, value) {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(el, value);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
    }

    async function waitFor(fn, timeout = 3000) {
        const start = Date.now();
        while (Date.now() - start < timeout) {
            const res = fn();
            if (res) return res;
            await sleep(100);
        }
        return null;
    }

    async function moveDecks(btn) {
        btn.disabled = true;
        const processed = new Set([PARENT_DECK, ...SKIP_DECKS]);
        let moved = 0;

        while (true) {
            const rows = Array.from(document.querySelectorAll('main.container > div.row.light-bottom-border'));

            const targetRow = rows.find((row) => {
                const nameBtn = row.querySelector('div.col-7 button.btn.btn-link');
                if (!nameBtn) return false;
                const name = nameBtn.textContent.trim();
                return DECK_MATCH_REGEX.test(name) && !processed.has(name);
            });

            if (!targetRow) break;

            const oldName = targetRow.querySelector('div.col-7 button.btn.btn-link').textContent.trim();
            processed.add(oldName);
            const newName = `${PARENT_DECK}::${oldName}`;

            if (DRY_RUN) {
                console.log(`[DRY RUN] Would move: "${oldName}" -> "${newName}"`);
                moved++;
                continue;
            }

            btn.textContent = `Moving (${moved + 1}): ${oldName.slice(0, 18)}...`;

            // 1. Open Actions dropdown
            const actionsCol = targetRow.querySelector('div.col-4');
            const actionsBtn = actionsCol && (actionsCol.querySelector('button, a') || actionsCol);
            if (!actionsBtn) {
                console.error('Could not find Actions button for:', oldName);
                break;
            }
            actionsBtn.click();

            // 2. Click Rename
            const renameItem = await waitFor(() => {
                const candidates = Array.from(
                    document.querySelectorAll('.dropdown-menu.show a, .dropdown-menu.show button, .dropdown-item, [role="menuitem"]')
                );
                return candidates.find((el) => el.offsetParent !== null && /rename/i.test(el.textContent));
            });

            if (!renameItem) {
                console.error('Could not find Rename option for:', oldName);
                break;
            }

            // 3. Handle native window.prompt() or Bootstrap/Svelte modal
            let promptUsed = false;
            const origPrompt = window.prompt;
            window.prompt = () => {
                promptUsed = true;
                return newName;
            };

            renameItem.click();
            await sleep(200);
            window.prompt = origPrompt;

            if (!promptUsed) {
                const modalInput = await waitFor(() =>
                    document.querySelector('.modal.show input[type="text"], dialog[open] input, .modal.show input:not([type="hidden"])')
                );
                if (!modalInput) {
                    console.error('Could not find Rename input for:', oldName);
                    break;
                }

                setNativeValue(modalInput, newName);
                await sleep(150);

                const saveBtn = Array.from(document.querySelectorAll('.modal.show button, dialog[open] button'))
                    .find((b) => /save|rename|ok/i.test(b.textContent));
                if (!saveBtn) {
                    console.error('Could not find Save button for:', oldName);
                    break;
                }
                saveBtn.click();
            }

            moved++;
            await sleep(DELAY_MS);
        }

        btn.textContent = DRY_RUN
            ? `Dry Run: ${moved} decks matched (see Console)`
            : `Done! Moved ${moved} decks`;
        btn.disabled = false;
    }

    function addButton() {
        if (document.getElementById('anki-bulk-move-btn')) return;
        const btn = document.createElement('button');
        btn.id = 'anki-bulk-move-btn';
        btn.textContent = `${DRY_RUN ? '[DRY RUN] ' : ''}Move Decks → ${PARENT_DECK}`;
        Object.assign(btn.style, {
            position: 'fixed',
            bottom: '20px',
            right: '20px',
            zIndex: 9999,
            padding: '10px 16px',
            background: DRY_RUN ? '#6c757d' : '#0d6efd',
            color: '#fff',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
            fontWeight: 'bold',
            boxShadow: '0 2px 8px rgba(0,0,0,0.4)'
        });
        btn.addEventListener('click', () => moveDecks(btn));
        document.body.appendChild(btn);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', addButton);
    } else {
        addButton();
    }
})();