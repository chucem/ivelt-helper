// Mention search with spaces
//
// The forum's mention add-on lists at most 15 names for what's typed after "@", and closes the
// list at the first space, so with a common first name the others can't be reached. Here the
// list stays open past a space ("@first last"), and the forum searches for the whole of it.
//
// Spaces are only allowed while the text after "@" can still be a name (one line, not too
// long), so writing on after an "@" doesn't keep searching. Nothing is searched once a search
// found nobody and more is typed after it, or for the "@" of an email address.
//
// A short name can be crowded out of the 15 by longer names that contain it; then the exact
// name is looked up once, after a space ("@ייבי "), and put first (withExact).
//
// Runs in the page (a MAIN world content script) to reach the add-on's list (window.tribute).

(function () {
    'use strict';

    const MAX_QUERY = 40; // longer than a user name can be

    const SHORTEST_EMPTY = 3; // one letter always finds nobody, the forum doesn't search for it

    // Searches that found nobody. The forum looks for the typed text anywhere in the
    // name, so nothing that starts with one of these can find anybody either
    const empty = new Set();
    let listening = false;

    // The add-on searches with the forum's jQuery, which tells the page about every answer
    function listenForAnswers() {
        if (listening || !window.jQuery || !window.U_AJAX_MENTION_URL) return;
        listening = true;
        const path = new URL(window.U_AJAX_MENTION_URL, location.href).pathname;
        window.jQuery(document).ajaxSuccess((e, xhr, request, data) => {
            const url = new URL(request.url, location.href);
            const query = url.searchParams.get('q');
            if (url.pathname === path && query && query.trim().length >= SHORTEST_EMPTY
                && data && !Object.keys(data).length) empty.add(query);
        });
    }

    function foundNobody(typed) {
        return Array.from(empty).some((query) => typed.startsWith(query));
    }

    function canBeName(typed) {
        return typed.length <= MAX_QUERY && !/[\r\n]/.test(typed) && !foundNobody(typed);
    }

    // The "@" comes right after English letters or digits, as in name@example.com
    function isEmail(textarea) {
        const before = textarea.value.slice(0, textarea.selectionStart);
        return /[A-Za-z0-9._+-]@[^@]*$/.test(before);
    }

    // The exact name, when the list is full without it. The forum lists 15 names that have the
    // typed text anywhere in them, so a short name like "ייבי" can be left out by longer ones
    // that contain it (לייביש, אייביג...), and there's nothing more to type. Then the member
    // list is asked once for exactly that name, only after a space ("@ייבי "), which says the
    // name is whole, and once typing stops for a moment
    const FULL_LIST = 15; // the most the add-on's search gives
    const EXACT_WAIT = 700;
    const exact = new Map(); // name -> its item, or null when there's nobody by that name
    let exactTimer = 0;

    function sameName(a, b) {
        return a.trim().toLowerCase() === b.trim().toLowerCase();
    }

    // the list draws a name as HTML, so the name stays escaped as the page has it
    function nameOf(item) {
        const div = document.createElement('div');
        div.innerHTML = item.value;
        return div.textContent;
    }

    async function findExact(name) {
        if (exact.has(name)) return exact.get(name);
        let item = null;
        try {
            const address = new URL('memberlist.php', location.href);
            address.searchParams.set('username', name);
            const response = await fetch(address);
            if (response.ok) {
                const page = new DOMParser().parseFromString(await response.text(), 'text/html');
                const link = Array.from(page.querySelectorAll('#memberlist tbody a[href*="mode=viewprofile"]'))
                    .find((a) => !a.firstElementChild && sameName(a.textContent, name));
                const id = link && new URL(link.getAttribute('href'), address).searchParams.get('u');
                if (id) item = { key: link.innerHTML, value: link.innerHTML, user_id: id, type: 'user' };
            }
        } catch (e) {
            console.warn('iVelt Helper: member search failed', e);
        }
        exact.set(name, item);
        return item;
    }

    // Puts the exact name first when it's missing from a full list. Goes by the text as it is
    // now: the answer can be for the same name without the space typed after it
    function withExact(list, items, show) {
        clearTimeout(exactTimer);
        const text = list.current.mentionText;
        const name = text.trim();
        if (name.length < 2 || !Array.isArray(items) || items.length < FULL_LIST
            || items.some((item) => sameName(nameOf(item), name))) return items;
        if (exact.has(name)) return exact.get(name) ? [exact.get(name), ...items] : items;
        if (!/\s$/.test(text)) return items;
        exactTimer = setTimeout(async () => {
            const item = await findExact(name);
            if (item && list.isActive && list.current.mentionText === text) show([item, ...items]);
        }, EXACT_WAIT);
        return items;
    }

    // The last answer, for the text without a space at its end: the forum ignores that space,
    // so typing one doesn't need a new search
    let lastAnswer = null;
    let wrapped = false;

    // The add-on's list asks this function for its names
    function wrapSearch(list) {
        if (wrapped || !list.collection || typeof list.collection[0].values !== 'function') return;
        wrapped = true;
        // The add-on matches the names against the typed text again, a space at the end
        // included, so after "@ייבי " no name without a space was left
        const filter = list.search.filter;
        list.search.filter = function (query, items, options) {
            return filter.call(this, query.replace(/\s+$/, ''), items, options);
        };
        const search = list.collection[0].values;
        list.collection[0].values = (query, show) => {
            clearTimeout(exactTimer);
            if (isEmail(list.current.element)) return list.hideMenu();
            if (foundNobody(query)) return show([]);
            const key = query.trimEnd();
            const answer = (items) => {
                lastAnswer = { key, items };
                // answers can come back out of order: one for text typed past would replace
                // the list with older names
                if (list.current.mentionText.trimEnd() === key) show(withExact(list, items, show));
            };
            if (lastAnswer && lastAnswer.key === key) return answer(lastAnswer.items);
            search(query, answer);
        };
    }

    // The add-on doesn't search again when a space is typed, so the list (and the exact name) is
    // asked for again here, after the add-on has taken the key
    function afterSpace(list) {
        setTimeout(() => {
            if (list.isActive && /\s$/.test(list.current.mentionText || '')
                && list.current.mentionText !== list.currentMentionTextSnapshot) {
                list.showMenuFor(list.current.element, false);
            }
        });
    }

    function isMessageBox(element) {
        return element instanceof HTMLTextAreaElement && element.name === 'message';
    }

    // What's typed between the last "@" and the caret, or null without one
    function typedAfterAt(textarea) {
        const before = textarea.value.slice(0, textarea.selectionStart);
        const at = before.lastIndexOf('@');
        return at < 0 ? null : before.slice(at + 1);
    }

    // The add-on makes its list once the page is ready, which can be after this script runs, so
    // it's looked up on each key. Capture phase on window: before the list handles the same key.
    function onTyping(e) {
        const list = window.tribute;
        if (!list || !isMessageBox(e.target) || iveltSetting('mentionSearchSpaces') === false) return;

        listenForAnswers();
        wrapSearch(list);
        const typed = typedAfterAt(e.target);
        list.allowSpaces = typed !== null && canBeName(typed);
        if (e.type === 'keyup' && list.allowSpaces && /\s$/.test(typed)) afterSpace(list);

        if (e.type !== 'keydown' || !list.isActive || typed === null) return;
        if (!/\s/.test(typed)) return;
        // Enter would pick the first name even right after a space, and with nothing listed the
        // list still takes Enter and the up and down arrows: then they do what they usually do
        const found = list.current.filteredItems;
        const nothing = !found || !found.length;
        // a name reached with the arrows was chosen on purpose
        if ((e.key === 'Enter' && (nothing || (/\s$/.test(typed) && !list.menuSelected)))
            || (nothing && (e.key === 'ArrowUp' || e.key === 'ArrowDown'))) {
            list.hideMenu();
            list.allowSpaces = false;
        }
    }

    document.addEventListener('focusin', (e) => {
        if (window.tribute && isMessageBox(e.target) && iveltSetting('mentionSearchSpaces') !== false) wrapSearch(window.tribute);
    }, true);
    ['keydown', 'keyup', 'input'].forEach((type) => window.addEventListener(type, onTyping, true));

    // No "No Match Found" box following the sentence around. It's only put out of sight, as the
    // list also says this for a moment while the search for the latest letter is on its way
    document.addEventListener('tribute-no-match', (e) => {
        if (!isMessageBox(e.target) || !/\s/.test(typedAfterAt(e.target) || '')) return;
        const menu = e.detail;
        if (window.tribute && window.tribute.allowSpaces && menu) setTimeout(() => {
            if (!menu.querySelector('li[data-index]')) menu.style.display = 'none';
        });
    }, true);
})();
