// Mention search with spaces, and more than 15 names
//
// The forum's mention add-on lists at most 15 names for what's typed after "@", and closes the
// list at the first space, so with a common first name the others can't be reached. Here the
// list stays open past a space ("@first last"), and the forum searches for the whole of it.
//
// Spaces are only allowed while the text after "@" can still be a name (one line, not too
// long), so writing on after an "@" doesn't keep searching. Nothing is searched once a search
// found nobody and more is typed after it, or for the "@" of an email address.
//
// When the list comes back full, a line at its end loads the rest from the forum's member
// search, a page at a time, only when it's clicked (or with the down arrow on the last name).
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

    const FULL_LIST = 15; // the most the add-on's search gives
    const MEMBER_SEARCH = '/forum/memberlist.php';
    const MORE_CLASS = 'ih-mention-more';
    const MORE_TEXT = 'ווייז מער...';
    const LOADING_TEXT = 'לאדנט...';

    // What the list can show for one search: { query, items, next (the next page's address,
    // null when there's none), loaded (member search was asked), loading }
    let results = null;
    let wrapped = false;

    // The add-on's list asks this function for its names. Once more were loaded for what's typed
    // they are given from here, and the line is added after the list is drawn
    function wrapSearch(list) {
        if (wrapped || !list.collection || typeof list.collection[0].values !== 'function') return;
        wrapped = true;
        // The add-on filters and sorts the names it gets. Loaded ones were already matched by the
        // forum and stay in the order they came, so the new ones are added at the end
        const filter = list.search.filter;
        list.search.filter = function (query, items, options) {
            if (!results || items !== results.items) return filter.call(this, query, items, options);
            return items.map((item, index) => ({ string: item.value, score: 0, index, original: item }));
        };
        const search = list.collection[0].values;
        list.collection[0].values = (query, show) => {
            const draw = (items) => {
                show(items);
                addMoreLine(list);
            };
            if (isEmail(list.current.element)) return list.hideMenu();
            if (foundNobody(query)) {
                results = null;
                return draw([]);
            }
            if (results && results.query === query && results.loaded) return draw(results.items);
            search(query, (items) => {
                // answers can come back out of order: one for text typed past would replace
                // the list with older names
                if (list.current.mentionText !== query) return;
                const full = Array.isArray(items) && items.length >= FULL_LIST;
                results = full ? { query, items, next: null, loaded: false, loading: false } : null;
                draw(items);
            });
        };
    }

    function hasMore(list) {
        return Boolean(results && list.isActive && results.query === list.current.mentionText
            && (!results.loaded || results.next));
    }

    function addMoreLine(list) {
        const ul = list.menu && list.menu.querySelector('ul');
        if (!ul || !hasMore(list) || ul.querySelector('.' + MORE_CLASS)) return;
        const line = document.createElement('li');
        line.className = MORE_CLASS;
        line.textContent = results.loading ? LOADING_TEXT : MORE_TEXT;
        line.style.textAlign = 'center';
        line.style.borderTop = '1px solid #ccc';
        ul.appendChild(line);
    }

    // One page of member search for names containing the text, as the list's own kind of item
    async function memberPage(address) {
        const response = await fetch(address);
        if (!response.ok) throw new Error(response.status);
        const page = new DOMParser().parseFromString(await response.text(), 'text/html');
        const items = [];
        page.querySelectorAll('#memberlist tbody a[href*="mode=viewprofile"]').forEach((link) => {
            const id = new URL(link.getAttribute('href'), address).searchParams.get('u');
            // as HTML: the list draws the name as HTML, so it has to stay escaped
            const name = link.innerHTML;
            if (id && !link.firstElementChild) items.push({ key: name, value: name, user_id: Number(id), type: 'user' });
        });
        const next = page.querySelector('.pagination li.next a, .pagination a[rel="next"]');
        return { items, next: next ? new URL(next.getAttribute('href'), address).href : null };
    }

    async function loadMore(list) {
        const state = results;
        if (!hasMore(list) || state.loading) return;
        state.loading = true;
        const line = list.menu.querySelector('.' + MORE_CLASS);
        if (line) line.textContent = LOADING_TEXT;

        let address = state.next;
        if (!address) {
            const first = new URL(MEMBER_SEARCH, location.origin);
            first.searchParams.set('username', '*' + state.query.trim() + '*');
            address = first.href;
        }
        try {
            const page = await memberPage(address);
            const known = new Set(state.items.map((item) => String(item.user_id)));
            state.items = state.items.concat(page.items.filter((item) => !known.has(String(item.user_id))));
            state.next = page.next;
            state.loaded = true;
        } catch (e) {
            console.warn('iVelt Helper: member search failed', e);
        }
        state.loading = false;

        // draw the list again, unless the user went on typing or closed it
        if (results !== state || !list.isActive || list.current.mentionText !== state.query) return;
        const scrolled = list.menu.scrollTop;
        const selected = list.menuSelected;
        list.currentMentionTextSnapshot = null; // otherwise the same text isn't drawn again
        list.showMenuFor(list.current.element, false);
        // back to the same place in the list
        const names = list.menu.querySelectorAll('li[data-index]');
        if (selected && names[selected]) {
            names.forEach((name, index) => name.classList.toggle('highlight', index === selected));
            list.menuSelected = selected;
        }
        list.menu.scrollTop = scrolled;
    }

    // A click on the line, taken before the add-on's own handlers, which would close the list.
    // Preventing mousedown keeps the cursor in the message box
    function onMoreClick(e) {
        if (!(e.target instanceof Element) || !e.target.closest('.' + MORE_CLASS)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.type === 'click' && window.tribute) loadMore(window.tribute);
    }

    ['mousedown', 'click'].forEach((type) => window.addEventListener(type, onMoreClick, true));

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

        if (e.type !== 'keydown' || !list.isActive || typed === null) return;
        const last = list.current.filteredItems && list.current.filteredItems.length - 1;
        if (e.key === 'ArrowDown' && hasMore(list) && last >= 0 && list.menuSelected === last) {
            e.preventDefault();
            e.stopImmediatePropagation();
            loadMore(list);
            return;
        }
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
