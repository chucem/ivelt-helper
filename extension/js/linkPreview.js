// A preview of a link in a post
//
// Resting the mouse on a link in a post shows a small box with where it goes: for a post on the
// forum its topic's title, who wrote it and its first words, for a topic its title, and for
// another site its name and logo, with the address when the link's words are something else.
//
// The topic's page is never loaded, as that would mark it read and count a view. A post is read
// from the page for quoting it in a private message, and a topic's title from its reply page
// (nothing is sent from either). Other sites aren't loaded at all: the logo comes from Google's
// public logo service, and when it can't be reached (e.g. a filter) the box shows without it.
//
// A setting, off by default. Profile links are left to the profile cards (js/profileCards.js).
//
// Runs as a content script (isolated world).

(function () {
    'use strict';
    if (!document.getElementById('page-body')) return; // not the forum, e.g. Cloudflare's check page

    const SETTING_KEY = 'linkPreviews';
    const SHOW_DELAY_MS = 600;
    const PM_QUOTE = '/forum/ucp.php?i=pm&mode=compose&action=quotepost&p=';
    const REPLY = '/forum/posting.php?mode=reply&t=';
    const LINK = '#page-body .content a[href], #page-body .signature a[href]'; // a post's text or its writer's signature
    const FORUM_HOSTS = /(^|\.)(ivelt\.com|xn--4dbhss5b\.com)$/;
    const EXCERPT_LENGTH = 160;
    const LOGO = 'https://www.google.com/s2/favicons?sz=32&domain=';
    const HIDE_DELAY_MS = 300; // time to move the mouse from the link onto the box
    const REST_DISTANCE_PX = 6; // a smaller move counts as resting (a hand is never quite still)
    const MONTHS = ['יאנואר', 'פעברואר', 'מארטש', 'אפריל', 'מאי', 'יוני', 'יולי', 'אויגוסט', 'סעפטעמבער', 'אקטאבער', 'נאוועמבער', 'דעצעמבער'];

    const previews = new Map(); // fetched address -> promise of the preview, or null
    let box = null;
    let hoveredLink = null;
    let showTimeout;
    let hideTimeout;
    let restAt = null; // where the mouse was when the wait to show the box last started
    let showAfterRest = null; // shows the hovered link's box

    function init() {
        if (!chrome.storage || !chrome.storage.local) return;

        chrome.storage.local.get([SETTING_KEY], (items) => {
            if (items[SETTING_KEY] === true) listen();
        });
    }

    function listen() {
        document.addEventListener('mouseover', (event) => {
            // back on the link or onto the box: it stays
            if (box && (box.contains(event.target) || (hoveredLink && hoveredLink.contains(event.target)))) {
                clearTimeout(hideTimeout);
                return;
            }
            const link = event.target.closest(LINK);
            if (!link || link === hoveredLink) return;
            const target = targetOf(link);
            if (!target) return;

            hide();
            hoveredLink = link;
            // the forum's "opens in a new tab" title would show its own tooltip over the box, so
            // the box shows it instead (place())
            if (link.title) {
                link.dataset.ihTitle = link.title;
                link.removeAttribute('title');
            }
            restAt = { x: event.clientX, y: event.clientY };
            showAfterRest = () => show(link, target);
            showTimeout = setTimeout(showAfterRest, SHOW_DELAY_MS);
        });

        // the mouse only passing over the link: the wait starts again each time it moves on, so the
        // box shows once it rests on the link (as on a long link it's moved along), not on the way
        // through
        document.addEventListener('mousemove', (event) => {
            if (!hoveredLink || box || !restAt || !hoveredLink.contains(event.target)) return;
            if (Math.hypot(event.clientX - restAt.x, event.clientY - restAt.y) < REST_DISTANCE_PX) return;
            restAt = { x: event.clientX, y: event.clientY };
            clearTimeout(showTimeout);
            showTimeout = setTimeout(showAfterRest, SHOW_DELAY_MS);
        }, { passive: true });

        // off the link or the box, but not from one to the other: closes after a moment, so the
        // mouse can cross the gap between them
        document.addEventListener('mouseout', (event) => {
            if (!hoveredLink) return;
            const to = event.relatedTarget;
            if (to && (hoveredLink.contains(to) || (box && box.contains(to)))) return;
            clearTimeout(hideTimeout);
            hideTimeout = setTimeout(hide, box ? HIDE_DELAY_MS : 0);
        });
        // a click anywhere but in the box (where its words can be selected)
        document.addEventListener('click', (event) => {
            if (!box || !box.contains(event.target)) hide();
        }, true);
        window.addEventListener('scroll', hide, { passive: true });
    }

    function hide() {
        clearTimeout(showTimeout);
        clearTimeout(hideTimeout);
        if (hoveredLink && hoveredLink.dataset.ihTitle) {
            hoveredLink.title = hoveredLink.dataset.ihTitle;
            delete hoveredLink.dataset.ihTitle;
        }
        hoveredLink = null;
        restAt = null;
        showAfterRest = null;
        if (box) box.remove();
        box = null;
    }

    // What a link's preview is made of, or nothing for a link that gets none
    function targetOf(link) {
        // only a picture (with words beside it, the words count), a quote's "go to the post" arrow,
        // or a mention
        if (link.querySelector('img') && !link.textContent.trim()) return null;
        if (link.querySelector('em.mention') || link.closest('cite')) return null;

        let url;
        try {
            url = new URL(link.href);
        } catch {
            return null;
        }
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

        const address = readableAddress(url);
        if (FORUM_HOSTS.test(url.hostname)) {
            if (url.searchParams.get('mode') === 'viewprofile') return null;
            if (url.pathname.endsWith('/download/file.php')) return null; // an attachment

            if (url.pathname.endsWith('/viewtopic.php')) {
                const post = url.searchParams.get('p') || (/^#p(\d+)$/.exec(url.hash) || [])[1];
                if (/^\d+$/.test(post || '')) return { address, source: PM_QUOTE + post, read: (page) => readPost(page, post) };

                const topic = url.searchParams.get('t');
                if (/^\d+$/.test(topic || '')) return { address, source: REPLY + topic, read: readTopic };
            }
            return null; // another page of the forum: its address says nothing more than the link
        }

        // the site's name and logo, and the address when the link's words don't already show it
        const words = link.textContent.trim();
        return {
            site: url.hostname.replace(/^www\./, ''),
            logo: LOGO + encodeURIComponent(url.hostname),
            address: /^(https?:\/\/|www\.)/i.test(words) ? '' : address
        };
    }

    function readableAddress(url) {
        const sessionless = new URL(url);
        sessionless.searchParams.delete('sid');
        try {
            return decodeURI(sessionless.href);
        } catch {
            return sessionless.href;
        }
    }

    async function show(link, target) {
        if (target.source) place(link, { title: 'לאודט…' });

        const preview = target.source ? await getPreview(target) : null;
        if (link !== hoveredLink) return;
        place(link, preview || target);
    }

    function getPreview(target) {
        if (!previews.has(target.source)) {
            previews.set(target.source, fetch(target.source, { credentials: 'same-origin' })
                .then((response) => (response.ok ? response.text() : ''))
                .then((html) => target.read(new DOMParser().parseFromString(html, 'text/html')))
                .catch(() => null));
        }
        return previews.get(target.source);
    }

    function titleOf(page) {
        const subject = page.querySelector('#subject, input[name="subject"]');
        return subject ? subject.value.replace(/^\s*Re:\s*/i, '').trim() : '';
    }

    // the forum's name, the last part of the breadcrumbs
    function forumOf(page) {
        const crumbs = page.querySelectorAll('#nav-breadcrumbs .crumb');
        return crumbs.length > 1 ? crumbs[crumbs.length - 1].textContent.trim() : '';
    }

    // The reply page's topic review has the newest posts first: the last reply's writer and day
    function readTopic(page) {
        const title = titleOf(page);
        if (!title) return null;

        const last = page.querySelector('#topicreview .post .author');
        const writer = last && last.querySelector('.username, .username-coloured');
        const day = last && (last.textContent.split('»')[1] || '').replace(/\s+\d{1,2}:\d{2}(:\d{2})?\s*(am|pm)?\s*$/i, '').trim()
            .replace(/^\S+\s+(?=\S+\s+\d)/, ''); // without the weekday, like a post's day
        return {
            kind: ['אשכול פריוויאו', forumOf(page)].filter(Boolean).join(' · '),
            title,
            author: writer ? 'לעצטע תגובה: ' + [writer.textContent.trim(), day].filter(Boolean).join(' · ') : ''
        };
    }

    function readPost(page, post) {
        const message = page.querySelector('#message');
        if (!message) return null;

        // the quote of the post itself, around the quotes it has in it
        const quote = new RegExp(`\\[quote=(?:"([^"]*)"|([^\\s\\]]+))[^\\]]*\\bpost_id=${post}\\b[^\\]]*\\]`).exec(message.value);
        if (!quote) return null;

        const body = message.value.slice(quote.index + quote[0].length);
        const time = /\btime=(\d+)/.exec(quote[0]);
        return {
            kind: 'תגובה פריוויאו',
            title: titleOf(page),
            author: [quote[1] || quote[2], time && dayOf(time[1])].filter(Boolean).join(' · '),
            text: excerpt(body.slice(0, body.lastIndexOf('[/quote]')))
        };
    }

    // a day the way the forum writes it, e.g. דעצעמבער 14, 2026
    function dayOf(seconds) {
        const date = new Date(seconds * 1000);
        return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
    }

    // The post's own first words, as plain text
    function excerpt(bbcode) {
        const innerQuote = /\[quote\b[^\]]*\](?:(?!\[quote\b)[\s\S])*?\[\/quote\]/i;
        let text = bbcode;
        while (innerQuote.test(text)) text = text.replace(innerQuote, ' ');

        text = text
            .replace(/\[(spoil\w*|hide)\b[^\]]*\][\s\S]*?\[\/\1[^\]]*\]/gi, ' (ספוילער) ') // stays hidden
            .replace(/\[(img|attachment)\b[^\]]*\][\s\S]*?\[\/\1[^\]]*\]/gi, ' (בילד/פייל) ')
            .replace(/\[(s?mention)\b[^\]]*\]([\s\S]*?)\[\/\1\]/gi, (all, tag, name) => '@' + name.replace(/^@/, ''))
            .replace(/\[\/?[a-z*][^\]]*\]/gi, '')
            .replace(/\s+/g, ' ')
            .trim();

        const letters = [...text];
        return letters.length > EXCERPT_LENGTH ? letters.slice(0, EXCERPT_LENGTH).join('') + '…' : text;
    }

    function place(link, preview) {
        if (box) box.remove();

        box = document.createElement('div');
        box.className = 'ih-link-preview';
        preview = Object.assign({ note: link.dataset.ihTitle }, preview);
        ['site', 'kind', 'title', 'author', 'text', 'address', 'note'].forEach((part) => {
            if (!preview[part]) return;
            const line = document.createElement('div');
            line.className = 'ih-link-preview-' + part;
            line.textContent = preview[part];
            if (part === 'site' && preview.logo) {
                const logo = document.createElement('img');
                logo.alt = '';
                logo.addEventListener('error', () => logo.remove()); // e.g. blocked by a filter
                logo.src = preview.logo;
                line.prepend(logo);
            }
            box.append(line);
        });
        document.body.append(box);

        // under the link, or above it when there's no room, and never off the side of the page
        const at = link.getClientRects()[0] || link.getBoundingClientRect();
        const below = at.bottom + box.offsetHeight + 8 <= window.innerHeight || at.top < box.offsetHeight + 8;
        const top = below ? at.bottom + 6 : at.top - box.offsetHeight - 6;
        const left = Math.min(at.right - box.offsetWidth, document.documentElement.clientWidth - box.offsetWidth - 8);
        box.style.top = `${top + window.scrollY}px`;
        box.style.left = `${Math.max(8, left) + window.scrollX}px`;
    }

    init();
})();
