// Mentions link to the profile
//
// A mention in a post (@name, from the forum's mention add-on) is only blue text. Here it
// becomes a link to that user's profile.
//
// The page has only the mention's text, which isn't always the user's name: it can be edited,
// the user can be renamed, or it can carry invisible characters. The post's source has the
// user's number ([smention u=<id>]name[/smention]), and of the pages that show the source, the
// one for quoting a post in a private message keeps that tag (the regular quote drops it). So
// when the mouse reaches a mention, that page is read (nothing is sent) and the link goes by the
// number. Until then, and when it can't be read (signed out, no private messages), the link goes
// by name (memberlist.php?mode=viewprofile&un=<name>).
//
// Going by the number is a setting (on by default; it loads a page in the background, once per
// post and only when the mouse reaches a mention in it). It also links a mention whose name was
// deleted from the tag (only the "@" shows), which has nothing to go by name with.
//
// A mention inside a quote is plain text ("@name"): the forum's quote drops the mention tag.
// With the setting on, when the mouse comes over a quote with an "@" in it, the quoted post's
// source is read the same way, and each "@name" there that matches one of that post's mentions
// becomes a mention linked by the number (with the profile card), as in the post itself.
//
// Runs as a content script (isolated world).

(function () {
    'use strict';
    if (!document.getElementById('page-body')) return; // not the forum, e.g. Cloudflare's check page

    const PROFILE_BY_NAME = '/forum/memberlist.php?mode=viewprofile&un=';
    const PROFILE_BY_ID = '/forum/memberlist.php?mode=viewprofile&u=';
    const PM_QUOTE = '/forum/ucp.php?i=pm&mode=compose&action=quotepost&p=';
    const MENTION_TAG = /\[(s?mention)\b([^\]]*)\]([\s\S]*?)\[\/\1\]/gi;
    const SETTING_KEY = 'mentionLinksById';
    const INVISIBLE = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
    // a PM's own page also has posts with these ids, but there they are message numbers
    const ON_PM_PAGE = location.pathname.endsWith('/ucp.php');

    const sources = new Map(); // post number -> promise of (name -> user numbers, in order)

    // A mention in a private message is plain BBCode, since the mention tag isn't allowed there
    // (js/pmMentions.js): a profile link around "@name" in bold and in the mention's blue. It's
    // shown here as a real mention, so it looks the same and takes the theme's mention color.
    const PM_MENTION_COLOR = /^color:\s*#115098;?$/i;

    function init() {
        document.querySelectorAll('.content a.postlink[href*="mode=viewprofile"]').forEach(restoreMention);
        const mentions = [...document.querySelectorAll('em.mention')];
        const links = mentions.map(linkMention).filter(Boolean);
        const nameless = mentions.filter((mention) => !cleanName(mention.textContent) && !mention.closest('a'));

        if (ON_PM_PAGE || !chrome.storage || !chrome.storage.local) return;
        chrome.storage.local.get([SETTING_KEY], (items) => {
            if (items[SETTING_KEY] !== true) return;
            links.forEach(watchLink);
            nameless.forEach((mention) => watchLink(wrapInLink(mention, '')));
            document.querySelectorAll('.content blockquote').forEach(watchQuote);
        });
    }

    function restoreMention(link) {
        const span = link.firstElementChild;
        if (link.childNodes.length !== 1 || !span || span.tagName !== 'SPAN'
            || !PM_MENTION_COLOR.test(span.getAttribute('style') || '')) return;
        const bold = span.firstElementChild;
        if (span.childNodes.length !== 1 || !bold || bold.tagName !== 'STRONG') return;
        const text = bold.textContent;
        if (!/^@\S/.test(text)) return;

        const mention = document.createElement('em');
        mention.className = 'mention';
        mention.textContent = text;
        mention.dataset.ihFromPm = ''; // not a mention tag in the post's source
        link.className = 'ih-mention-link';
        link.replaceChildren(mention);
    }

    function linkMention(mention) {
        if (mention.closest('a')) return;

        const name = mention.textContent.trim().replace(/^@/, '');
        if (!cleanName(name)) return; // nothing to find by name

        return wrapInLink(mention, name);
    }

    function wrapInLink(mention, name) {
        const link = document.createElement('a');
        link.className = 'ih-mention-link';
        link.href = PROFILE_BY_NAME + encodeURIComponent(name);
        mention.replaceWith(link);
        link.appendChild(mention);
        return link;
    }

    function watchLink(link) {
        const post = link.closest('.content') && link.closest('.post');
        const id = post && /^pr?(\d+)$/.exec(post.id);
        if (!id) return;

        // which of the post's mentions with this text it is, to find the same one in the source
        const name = cleanName(link.textContent);
        const same = [...link.closest('.content').querySelectorAll('em.mention:not([data-ih-from-pm]):not([data-ih-from-quote])')]
            .filter((mention) => cleanName(mention.textContent) === name);
        linkById(link, id[1], name, same.indexOf(link.firstElementChild), same.length);
    }

    function linkById(link, postId, name, index, count) {
        let resolved = false;
        const resolve = () => getMentions(postId).then((mentions) => {
            resolved = true;
            const userId = pickUser(mentions.get(name) || [], index, count);
            if (userId) link.href = PROFILE_BY_ID + userId;
            // with no number and no name there's nowhere to go, so it's plain text again
            else if (!name && link.parentNode) link.replaceWith(...link.childNodes);
        });

        link.addEventListener('mouseenter', resolve);
        link.addEventListener('focus', resolve);
        link.addEventListener('touchstart', resolve, { passive: true });
        link.addEventListener('contextmenu', resolve);

        // A click that comes before the number does waits for it
        link.addEventListener('click', (event) => {
            if (resolved || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            resolve().then(() => {
                if (link.isConnected) location.assign(link.href);
            });
        });
    }

    // A quote's own text (not its header, not a quote inside it)
    function quoteTextNodes(quote) {
        const nodes = [];
        const walker = document.createTreeWalker(quote, NodeFilter.SHOW_TEXT, {
            acceptNode: (node) => (node.parentElement.closest('blockquote') === quote
                && !node.parentElement.closest('cite, a, em.mention, script, style')
                ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
        });
        while (walker.nextNode()) nodes.push(walker.currentNode);
        return nodes;
    }

    function watchQuote(quote) {
        const cite = [...quote.querySelectorAll('cite')].find((c) => c.closest('blockquote') === quote);
        const source = cite && cite.querySelector('a[href*="p="]');
        const postId = source && /[?&]p=(\d+)/.exec(source.getAttribute('href'));
        if (!postId || !quoteTextNodes(quote).some((node) => node.nodeValue.includes('@'))) return;

        let done = false;
        const link = () => {
            if (done) return;
            done = true;
            getMentions(postId[1]).then((mentions) => linkQuoteMentions(quote, mentions));
        };
        quote.addEventListener('mouseenter', link);
        quote.addEventListener('touchstart', link, { passive: true });
    }

    function linkQuoteMentions(quote, mentions) {
        // longest first, so "@a b" isn't taken as "@a"
        const names = [...mentions.raw.keys()].filter(Boolean).sort((a, b) => b.length - a.length);
        if (!names.length) return;
        const pattern = new RegExp('@(' + names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'g');

        const found = []; // [text node, start, raw name]
        quoteTextNodes(quote).forEach((node) => {
            for (const match of node.nodeValue.matchAll(pattern)) found.push([node, match.index, match[1]]);
        });

        const seen = new Map(); // raw name -> how many so far
        const counts = new Map();
        found.forEach(([, , raw]) => counts.set(raw, (counts.get(raw) || 0) + 1));
        // from the end, so earlier offsets in the same text node stay right
        const picks = found.map(([node, start, raw]) => {
            const index = seen.get(raw) || 0;
            seen.set(raw, index + 1);
            return [node, start, raw, pickUser(mentions.raw.get(raw), index, counts.get(raw))];
        });
        picks.reverse().forEach(([node, start, raw, userId]) => {
            if (!userId) return;
            const after = node.splitText(start);
            after.splitText(raw.length + 1);
            const mention = document.createElement('em');
            mention.className = 'mention';
            mention.textContent = after.nodeValue;
            mention.dataset.ihFromQuote = '';
            const link = document.createElement('a');
            link.className = 'ih-mention-link';
            link.href = PROFILE_BY_ID + userId;
            link.appendChild(mention);
            after.replaceWith(link);
        });
    }

    // By order when the source has as many of them as the page. It may not (a deep quote is left
    // out of the source), then only if they're all the same user, so a link is never a guess
    function pickUser(userIds, index, count) {
        if (userIds.length === count) return userIds[index];
        return userIds.every((userId) => userId === userIds[0]) ? userIds[0] : null;
    }

    function getMentions(postId) {
        if (!sources.has(postId)) {
            sources.set(postId, fetch(PM_QUOTE + postId, { credentials: 'same-origin' })
                .then((response) => (response.ok ? response.text() : ''))
                .then(readMentions)
                .catch(() => readMentions('')));
        }
        return sources.get(postId);
    }

    function readMentions(html) {
        const message = new DOMParser().parseFromString(html, 'text/html').querySelector('#message');
        const ids = new Map();
        ids.raw = new Map(); // the name as written in the tag, as a quote of the post shows it
        if (!message) return ids;

        for (const [, , attrs, inner] of message.value.matchAll(MENTION_TAG)) {
            const id = /\bu\s*=\s*["']?(\d+)/i.exec(attrs);
            const name = cleanName(inner);
            if (!ids.has(name)) ids.set(name, []);
            ids.get(name).push(id ? id[1] : null); // one without a number still keeps its place
            const raw = inner.trim();
            if (!ids.raw.has(raw)) ids.raw.set(raw, []);
            ids.raw.get(raw).push(id ? id[1] : null);
        }
        return ids;
    }

    function cleanName(text) {
        return text.replace(INVISIBLE, '').replace(/\s+/g, ' ').trim().replace(/^@/, '');
    }

    init();
})();
