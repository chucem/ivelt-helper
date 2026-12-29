// set once the settings are on the page, see the end of this file
let TOPIC_MAPPING_EXPIRE, COPY_ATTACHMENTS, CACHE_EXPIRY_MS;
const CACHE_KEY = "topicMappingCache";
const CACHE_TIME_KEY = "topicMappingLastFetchTime";
const CACHE_STARTED_KEY = "topicMappingDownloadStartedAt";

// The click functions of the buttons below, by the number in their data-ih-action
const buttonActions = [];
document.addEventListener('click', e => {
    const a = e.target instanceof Element && e.target.closest('a[data-ih-action]');
    const action = a && buttonActions[a.dataset.ihAction];
    if (action) {
        action.call(a, e);
        // and closes the ⋯ menu it was clicked in, so it doesn't stay open over the post. After
        // the click is done: closed during it, the forum's own handling of the click opens it again
        const menu = a.closest('.dropdown-container.dropdown-visible');
        if (menu) {
            setTimeout(() => {
                if (menu.classList.contains('dropdown-visible')) {
                    menu.querySelector(':scope > .dropdown-toggle')?.click();
                }
            });
        }
    }
}, true); // capture, before the forum's own menu handlers

function createButton(reference, customClass, title, text, onclick, itext="") {
    let li = document.createElement('li');
    let a = document.createElement('a');
    let span = document.createElement('span');
    let i = document.createElement('i');
    //let img = document.createElement('img');
    //img.setAttribute('src', `https://www.ivelt.com/kfmdm/resources/drawable/${icon}`)
    if (reference){
        a.setAttribute('href', reference);
    }
    // A function, so nothing from a post (an image address, a file name) is ever turned into code.
    // A string only for the forum's own onclick code, see addQuoteLastButton
    if (typeof onclick === 'function'){
        // Run from one listener on the page by the button's number: when the buttons don't fit,
        // phpBB copies them into the post's ⋯ menu, and a copy keeps its attributes but not a
        // listener added to the button itself
        const action = String(buttonActions.length);
        buttonActions.push(onclick);
        a.dataset.ihAction = action;
    } else if (onclick){
        a.setAttribute('onClick', onclick)
    }
    a.setAttribute('class', 'button button-icon-only custom-btn ');
    // a.setAttribute('style', "width:18px;color:black;text-align:center;user-select:none;");
    a.setAttribute('title',title );
    a.style.background = '#ebeadd';
    i.setAttribute('class', `icon ${customClass} fa-fw`);
    i.setAttribute('aria-hidden', 'true');
    i.style.width = "auto";
    i.style.minWidth = "18px"
    i.innerText = itext;
    span.innerText = text;
    a.appendChild(i);
    a.appendChild(span);
    li.appendChild(a);

    return {li, a, span, i}
}

function getPMHref(id) {
    let pm_button = document.querySelector(`#profile${id.replace("post_content", "")} .pm-icon`)
    if (pm_button){
        return pm_button.parentElement;
    }
    return null;
}

// The post's attached pictures: their alt is the file name. The ones placed in the text sit in
// .inline-attachment and the quoted text has them between [attachment] tags; the ones attached at
// the bottom sit in the .attachbox after .content, and the quoted text doesn't have them at all.
// Not [img] pictures, whose alt is just the word "בילד".
function extractImageUrlsAndNames(postElement) {
    const images = postElement.querySelectorAll(".inline-attachment img.postimage, .attachbox img.postimage");
    const imageUrls = [];

    images.forEach(function(image) {
        // a thumbnail (&t=1) links to the full picture
        const link = image.closest('a[href*="download/file.php"]');
        const url = /[?&]t=1\b/.test(image.src) && link ? link.href : image.src;
        imageUrls.push({url, name:image.alt, inline: !!image.closest('.inline-attachment')});
    });

    return imageUrls;
}

function replaceAttachmentsWithImgBBCode(text, imageData) {
    if (COPY_ATTACHMENTS !== true) {
        return text;
    }

    // In the text's order, each [attachment=N]name[/attachment] becomes the next picture with that
    // name, in the post's order. By name alone two pasted pictures, both "clipboard-image.jpg", would
    // both come out as the first one. A file that isn't a picture keeps just its name.
    const unused = imageData.filter(image => image.inline);
    text = text.replace(/\[attachment=\d+\]([\s\S]*?)\[\/attachment\]/g, (tag, inner) => {
        const name = inner.replace(/<!--.*?-->/g, '').trim();
        const i = unused.findIndex(image => image.name === name);
        return i === -1 ? name : `[img]${unused.splice(i, 1)[0].url}[/img]`;
    });

    // The pictures attached at the bottom go at the end of the quote, the way the post shows them
    const bottom = imageData.filter(image => !image.inline).map(image => `[img]${image.url}[/img]`).join('\n');
    if (!bottom) {
        return text;
    }
    const end = text.lastIndexOf('[/quote]');
    return end === -1
        ? `${text.trimEnd()}\n${bottom}`
        : `${text.slice(0, end).trimEnd()}\n${bottom}\n${text.slice(end)}`;
}

// parseDocument at the end of addBtn has phpBB set up the bar's ⋯ menu again, with our buttons in it,
// but its first setup, from the page load, keeps running on every resize. When the bar got too narrow
// after the load, that one hid the forum's own buttons first, for the menu addBtn took out, and with
// those hidden the rest fit: they were gone, with no ⋯. So each button gets a new list item, and the
// first setup is left with the old ones. The links themselves are moved, with their listeners
function renewButtonItems(btn) {
    btn.querySelectorAll(':scope > li:not(.responsive-menu)').forEach(li => {
        const fresh = li.cloneNode(false);
        fresh.classList.remove('hidden');
        fresh.append(...li.childNodes);
        li.replaceWith(fresh);
    });
}

async function addBtn() {
    let onlyLastQuote = window.location.href.includes("last=true");
    if (onlyLastQuote) {
        let messageArea = document.querySelector("#message");
        let text = messageArea.innerHTML;
        if (hasNestedQuotes(text)) {
            text = removeNestedQuotes(text);
            messageArea.innerHTML = text;
        }
    }

    let btns = document.querySelectorAll('.post-buttons');
    let isPosting = (window.location.href.includes("posting.php"));
    let isPM = (window.location.href.includes("ucp.php"));
    var needUpdating = false;
    let topicMapping;

    // with updates off the list is still loaded: from the saved copy, or fetched once when there's none
    topicMapping = await fetchTopicMapping();


    btns.forEach(btn => {
        // Check if custom buttons have been added already, if yes ignore.
        if (btn.getElementsByClassName('custom-btn').length > 0) {
            return;
        }
        needUpdating = true
        renewButtonItems(btn);

        addUnderlineForQuoteBtn(btn);
        if (!isPosting && !isPM) addDeletePostButton(btn);

        let contentElement = btn.parentElement.getElementsByClassName("content").item(0)

        // the whole post, since the pictures attached at the bottom are outside .content
        const imageData = extractImageUrlsAndNames(btn.parentElement);

        let id = btn.parentElement.getAttribute("id") || ""

        let strippedId = id.replace("post_content", "")
        strippedId = strippedId.replace("pr", "")
        if (!isPosting) {
            addCopyQuoteButton(btn, id.replace("post_content", ""), imageData)
        }
        addSimpleButton(btn, null, 'fa-at', 'דערמאן תגובה', 'דערמאן תגובה', () => ping_user(strippedId))
        addPMQuoteButton(btn, id)
        if (contentElement.innerHTML.includes("blockquote")) {
            addQuoteLastButton(btn, isPosting);
        }

        if (!isPosting && !isPM) {
            addQuoteInOtherTopicButton(btn, strippedId, topicMapping, imageData);
        }

        // let responsiveMenu = btn.getElementsByClassName('responsive-menu').item(0);
        try {
            btn.removeChild(btn.getElementsByClassName('responsive-menu').item(0))
        } catch (e) {

        }
    });
    if (needUpdating) {
        let navBar = document.querySelector('#nav-footer');
        navBar?.querySelectorAll('li.hidden:not(.responsive-menu)').forEach(si => {
            si.setAttribute('class', si.getAttribute('class').replace('hidden', ''))
        })
        // not every page's bottom bar has a ⋯ menu; removing one that isn't there threw
        // (viewtopic.php?t=82635&view=unread)
        navBar?.querySelector('.responsive-menu')?.remove();
        parseDocument($('body'));
    }
    // The forum sometimes fills the signed-in user's profile menu after the post buttons.
    // Wait for that link so ownership is checked by user number, even with the name hidden.
    if (!isPosting && !isPM) addDeleteButtonsWhenProfileReady();
}

function addDeleteButtonsWhenProfileReady() {
    if (iveltSetting('deletePostButton') !== true) return;
    const header = document.getElementById('username_logged_in');
    if (!header || header.querySelector('a[href*="mode=viewprofile"]')) return;
    const observer = new MutationObserver(() => {
        if (!header.querySelector('a[href*="mode=viewprofile"]')) return;
        observer.disconnect();
        document.querySelectorAll('.post-buttons').forEach(buttons => {
            if (buttons.querySelector('.ih-delete-post')) return;
            addDeletePostButton(buttons);
            if (!buttons.querySelector('.ih-delete-post')) return;
            // phpBB sets up this post's ⋯ menu again, now with the delete button. As in addBtn, the
            // earlier menu goes first, or the post has two
            renewButtonItems(buttons);
            buttons.querySelector(':scope > .responsive-menu')?.remove();
            parseDocument($(buttons.closest('.post')));
        });
    });
    observer.observe(header, { childList: true, subtree: true });
}

function addDeletePostButton(buttons) {
    if (iveltSetting('deletePostButton') !== true) return;
    if (buttons.querySelector('.ih-delete-post')) return;
    const post = buttons.closest('.post');
    const ownProfile = document.querySelector('#username_logged_in a[href*="mode=viewprofile"]');
    const author = post?.querySelector('.postprofile .username, .postprofile .username-coloured');
    if (!ownProfile || !author) return;
    const userID = link => new URL(link.href, location.href).searchParams.get('u');
    if (!userID(ownProfile) || userID(ownProfile) !== userID(author)) return;

    const edit = Array.from(buttons.querySelectorAll('a[href]')).find(link => {
        const url = new URL(link.href, location.href);
        return url.origin === location.origin && url.pathname === '/forum/posting.php' &&
            url.searchParams.get('mode') === 'edit' && post.id === 'p' + url.searchParams.get('p');
    });
    if (!edit) return;
    const address = new URL(edit.href, location.href);
    address.hash = 'ivelt-helper-delete';
    const button = createButton(address.href, 'fa-trash', 'מעק אויס די תגובה: עס בלייבט נאר א פינטל. דערנאך דרוק "שיק"', 'אויסמעקן תגובה', null);
    button.a.classList.add('ih-delete-post');
    edit.closest('li').after(button.li);
}

// Open the normal editor and let the user press Send to save.
// Consume the fragment once, so a refresh cannot overwrite further typing.
function preparePostDeletion() {
    if (iveltSetting('deletePostButton') !== true) return;
    const address = new URL(location.href);
    if (address.pathname !== '/forum/posting.php' || address.searchParams.get('mode') !== 'edit' ||
        !/^\d+$/.test(address.searchParams.get('p') || '') || address.hash !== '#ivelt-helper-delete') return;
    const form = document.querySelector('#postform');
    const message = form?.querySelector('textarea[name="message"]');
    if (!message || !form.querySelector('[name="post"]')) return;
    const action = new URL(form.getAttribute('action') || address.href, address.href);
    if (action.origin !== address.origin || action.pathname !== address.pathname ||
        action.searchParams.get('mode') !== 'edit' || action.searchParams.get('p') !== address.searchParams.get('p')) return;

    address.hash = '';
    history.replaceState(history.state, '', address.href);
    message.dataset.ihDeletePost = ''; // for js/drafts.js: this "." isn't a draft
    message.value = '.';
    message.dispatchEvent(new Event('input', { bubbles: true }));
    message.focus();
    message.setSelectionRange(1, 1);
    // Only the text is replaced: the post's attachments stay up unless the user deletes them too
    if (form.querySelector('input[name^="attachment_data["][name$="[attach_id]"]')) {
        iveltNotify('די עטעטשמענטס בלייבן נאך. מעק זיי אויך אויס, און דרוק "שיק".', 20000);
    } else {
        iveltNotify('עס איז געבליבן נאר א פינטל. דרוק "שיק", און די תגובה איז אויסגעמעקט.', 10000);
    }
}

function addSimpleButton(btn, href, customClass, title, text, onclick, itext=""){
    let button = createButton(href, customClass, title, text, onclick, itext);
    insertPostButton(btn, button.li);
}

// Our buttons go right after the forum's quote button, each new one first, so the last one added
// stands next to it. A locked topic has no quote button: then they go where it would be, before the
// first of ours already there, or else before the like button (or the phone menu), in the same order
function insertPostButton(btn, li) {
    let quoteLi = getQuoteElm(btn)?.parentElement;
    if (quoteLi) {
        quoteLi.parentNode.insertBefore(li, quoteLi.nextSibling);
        return;
    }
    const before = btn.querySelector(':scope > li:has(> .custom-btn), :scope > li.postlove-li, :scope > li.responsive-menu');
    btn.insertBefore(li, before);
}

// The page with the post's text (its BBCode in #message): the quote page, or in a locked topic,
// where the forum's quote page says the topic is locked, the private message quote page, which
// still has it. The PM link from the post's profile when there's one, else built from the post's number
function getQuoteSourceHref(btn, postID) {
    const link = getQuoteElm(btn) || getPMHref(postID);
    return link ? link.getAttribute("href") : `./ucp.php?i=pm&mode=compose&action=quotepost&p=${postID}`;
}

function getQuoteElm(btn){

    const quoteButton = btn.querySelector('i.icon.fa-quote-left.fa-fw');

    if (quoteButton){
        const quoteUrl = quoteButton.parentElement;
        if (quoteUrl){
                return quoteUrl;
        }
    }

    return null;

}

function addUnderlineForQuoteBtn(btn) {
    // posts the user can't quote (a locked topic) have no quote button
    let sourceURL = getQuoteElm(btn);
    if (sourceURL) {
        sourceURL.style.background = '#ebeadd';
    }
}

function addCopyQuoteButton(btn, postID, imageData){
    // the post's text comes from its PM quote (or quote) page, see getQuoteSourceHref
    const pmLink = getPMHref(postID);
    const href = pmLink ? pmLink.getAttribute("href") : getQuoteSourceHref(btn, postID);
    addSimpleButton(btn, null, 'fa-copy', 'ציטיר אין אנדערע אשכול', 'ציטיר אין אנדערע אשכול',
        () => copyQuote(href, postID, imageData))
}

// A private message to the writer with the post quoted: the link from the profile's contact menu
// (פארבינד זיך), which a phone doesn't show. Only on a phone, see css/appcss.css
function addPMQuoteButton(btn, postID) {
    let pmLink = getPMHref(postID);
    if (!pmLink) {
        return;
    }

    let button = createButton(pmLink.getAttribute('href'), 'fa-envelope', 'שיק א פריוואטע מעסעדזש מיט א ציטאט פון דער תגובה', 'פריוואטע מעסעדזש מיט א ציטאט');
    button.li.classList.add('ih-pm-quote');
    insertPostButton(btn, button.li);
}

function addQuoteLastButton(btn, isPosting) {

    let quoteElm = getQuoteElm(btn)
    if (!quoteElm){
        return;
    }

    // on the reply page this reuses the forum's own addquote(...) onclick as lastaddquote(...)
    addSimpleButton(btn, `${quoteElm.getAttribute('href')}&last=true`, 'fa-quote-left last', 'ציטיר בלויז די לעצטע תגובה', 'ציטיר לעצטע',
        isPosting? `last${quoteElm.getAttribute('onclick')}`: null, '1');
}


function getPostLink(postID){
    // the address the user is on (ivelt.com or www.ivelt.com), where they're signed in
    return `${location.origin}/forum/viewtopic.php?p=${postID}#p${postID}`;
}

function getPostDetails(post_id, prefix = 'p'){
    const usernameElm = document.querySelector(`#${prefix}${post_id} .username`) ||
        document.querySelector(`#${prefix}${post_id} .username-coloured`);

    const username = usernameElm ? usernameElm.innerText : "";
    const usernameLink = usernameElm ? usernameElm.href : "";
    const userId = usernameLink ? usernameLink.split("u=")[1] : "";


    let postTimestampElm = document.querySelector(`#${prefix}${post_id} time`);
    let postTime;

    if (!postTimestampElm){
        // the reply page's topic review has no <time>, the forum's addquote(... {time:N,user_id:N}) onclick has it
        const tsLink = document.querySelector(`#${prefix}${post_id} [href='#postingbox']`);
        const tsMatch = tsLink && (tsLink.getAttribute('onclick') || '').match('(?<=time:)(.*)(?=,user)');
        postTime = tsMatch ? tsMatch[0] : undefined;
    } else {
        postTime = Date.parse(postTimestampElm.dateTime) / 1000
    }

    return {
        "username": username,
        "id": userId,
        "time": postTime
    };
}

function ping_user(post_id){

    if (window.location.href.includes("posting.php")){
        let PostDetails = getPostDetails(post_id,"pr")
        let text = `[quote="${PostDetails.username}" user_id=${PostDetails.id} time=${PostDetails.time} post_id=${post_id}]\n[/quote]`
        insert_text(text)
    } else {
        let PostDetails = getPostDetails(post_id)
        let text = `[quote="${PostDetails.username}" user_id=${PostDetails.id} time=${PostDetails.time} post_id=${post_id}]\n[/quote]`

        // a locked topic has no reply box to put it in
        if (iveltSetting("alwaysCopyTopic") === true || !document.querySelector("#message-box textarea")){
            navigator.clipboard.writeText(text)
            iveltNotify("קאפירט צום קליפבאורד")
        } else {
            addText(text)
        }

    }
}

function addText(text){
    var textarea = document.querySelector("#message-box textarea");

    if (!isNaN(textarea.selectionStart)) {
    	var sel_start = textarea.selectionStart;
    	var sel_end = textarea.selectionEnd;
    	mozWrapApp(textarea, text, '');
    	textarea.selectionStart = sel_start + text.length;
    	textarea.selectionEnd = sel_end + text.length;
    } else if (textarea.createTextRange && textarea.caretPos) {
    	if (baseHeight !== textarea.caretPos.boundingHeight) {
    		textarea.focus();
    		storeCaret(textarea);
    	}
    	var caret_pos = textarea.caretPos;
    	caret_pos.text = caret_pos.text.charAt(caret_pos.text.length - 1) === ' ' ? caret_pos.text + text + ' ' : caret_pos.text + text;
    } else {
    	textarea.value = textarea.value + text;
    }
    textarea.focus();
}
function mozWrapApp(txtarea, open, close) {
	var selLength = (typeof(txtarea.textLength) === 'undefined') ? txtarea.value.length : txtarea.textLength;
	var selStart = txtarea.selectionStart;
	var selEnd = txtarea.selectionEnd;
	var scrollTop = txtarea.scrollTop;

	var s1 = (txtarea.value).substring(0,selStart);
	var s2 = (txtarea.value).substring(selStart, selEnd);
	var s3 = (txtarea.value).substring(selEnd, selLength);

	txtarea.value = s1 + open + s2 + close + s3;
	txtarea.selectionStart = selStart + open.length;
	txtarea.selectionEnd = selEnd + open.length;
	txtarea.focus();
	txtarea.scrollTop = scrollTop;

}

function hasNestedQuotes(text) {
    let firstQ = text.indexOf("[quote");
    if (firstQ === -1) {
        return false;
    }
    let secondQ = text.indexOf("[quote", firstQ + 1);
    return secondQ !== -1;

}

// The innermost quote, again until only the outer one is left. With the line break after it, but
// only when there is one: the post can go on right after it on the same line ("[/quote][list=1]",
// viewtopic.php?p=7079969), and a fixed extra character cut the first one of it
function removeNestedQuotes(text) {
    const start = text.lastIndexOf('[quote');
    const close = text.indexOf('[/quote]', start);
    if (start === -1 || close === -1) {
        return text;
    }
    let end = close + '[/quote]'.length;
    const lineBreak = text.slice(end).match(/^\r?\n/);
    if (lineBreak) {
        end += lineBreak[0].length;
    }
    let modifiedText = text.slice(0, start) + text.slice(end);

    if (hasNestedQuotes(modifiedText)) {
        return removeNestedQuotes(modifiedText);
    }

    // The empty lines between the quote tag and the words: the writer left them to set the words
    // apart from the quote above them, which is gone now (viewtopic.php?p=7086933)
    return modifiedText.replace(/^(\s*\[quote[^\]]*\][ \t]*\r?\n)(?:[ \t]*\r?\n)+/, '$1');
}


function lastaddquote(post_id, username) {
    let messageName= 'message_' + post_id;
    let theSelection = '';
    let divArea = document.getElementById(messageName);

    if (divArea.innerHTML) {
        theSelection = divArea.innerHTML.replace(/<br>/ig, '\n');
        theSelection = theSelection.replace(/<br\/>/ig, '\n');
        theSelection = theSelection.replace(/&lt\;/ig, '<');
        theSelection = theSelection.replace(/&gt\;/ig, '>');
        theSelection = theSelection.replace(/&amp\;/ig, '&');
        theSelection = theSelection.replace(/&nbsp\;/ig, ' ');
    }  else if (divArea.textContent) {
        theSelection = divArea.textContent;
    } else if (divArea.firstChild.nodeValue) {
        theSelection = divArea.firstChild.nodeValue;
    }

    if (theSelection) {
        let text = '[quote="' + username + '"]' + theSelection + '[/quote]'
        insert_text(removeNestedQuotes(text));
    }

}

function copyQuote(url, post_id, imageData){
    fetchMsgText(url).then( res => {
        res = withTopicLink(replaceAttachmentsWithImgBBCode(res, imageData), post_id);
            return navigator.clipboard.writeText(res).then(
                () => iveltNotify("קאפירט צום קליפבאורד"),
                () => iveltNotify("קען נישט קאפירן צום קליפבאורד, פרוביר נאכאמאל", 5000)
            )
        }
    ).catch(e => iveltNotify(fetchFailedMessage(e), 5000))
}

// The link to the quoted post, as chosen in the settings (quoteSourceLink): a "קעפל: <topic>" line
// above the quote, the way the forum's own private-message quote page writes it (where most quotes
// come from, so it's the line people know), a "מקור" link below it, both, or none.
// Not on a private message, which has no topic.
function withTopicLink(text, postID) {
    const choice = iveltSetting("quoteSourceLink");
    const topicLine = /^\s*\[url=[^\]]*\]קעפל:[^\n]*?\[\/url\]\s*/;
    const forumLine = text.match(topicLine);
    text = text.replace(topicLine, '');

    const title = document.querySelector('.topic-title a')?.textContent.trim();
    if (!title) {
        // nothing to build our own links from: keep what the forum wrote
        return (forumLine ? forumLine[0] : '') + text;
    }
    const link = getPostLink(postID);
    const above = choice === 'source' || choice === 'none' ? '' :
        (forumLine ? forumLine[0].trim() : `[url=${link}]קעפל: ${title}[/url]`) + '\n\n';
    const below = choice === 'source' || choice === 'both' ? ` [url=${link}]מקור[/url]` : '';
    return above + (below ? text.trimEnd() + below + '\n' : text);
}

function iveltNotify(message, ms = 1500){

    let fadeTarget = document.querySelector('#ivelt-notify');
    if (!fadeTarget) {
        fadeTarget = document.createElement('div');
        fadeTarget.id = 'ivelt-notify'; // styled in css/appcss.css

        const container = document.querySelector('#page-body')
        container.insertBefore(fadeTarget, container.firstChild);
    }

    fadeTarget.style.opacity = "1";
    fadeTarget.textContent = message;
    clearTimeout(fadeTarget.hideTimer);
    fadeTarget.hideTimer = setTimeout(function() {
        fadeTarget.style.opacity = "0";
    }, ms);
}


// topic mapping via google sheet by טעכניש גערעדט
//https://docs.google.com/spreadsheets/d/1bziJ_h6bIRBXFSBJHT3aBsb13-QrEnrSjjy_-IS3FFw/edit?gid=1771705226#gid=1771705226


// the forum's CSP blocks this page from reaching Google Sheets, so the extension fetches the sheet (see js/topicMappingRelay.js)
function requestTopicMappingCsv() {
    return new Promise((resolve, reject) => {
        window.addEventListener('message', function onResult(e) {
            if (e.source !== window || !e.data || e.data.type !== 'ivelt-helper-topic-mapping-result') return;
            window.removeEventListener('message', onResult);
            e.data.error ? reject(new Error(e.data.error)) : resolve(e.data.text);
        });
        window.postMessage({ type: 'ivelt-helper-topic-mapping' }, location.origin);
    });
}

// the saved list, or null when there's none or it's damaged (so a bad copy can't stop the post buttons)
function parseSavedTopicMapping(saved) {
    try {
        const mappings = saved ? JSON.parse(saved) : null;
        return mappings && typeof mappings === 'object' ? mappings : null;
    } catch (e) {
        return null;
    }
}

async function fetchTopicMapping() {
    const now = Date.now();

// Check if we have cached data and if it's still valid
const cachedData = parseSavedTopicMapping(localStorage.getItem(CACHE_KEY));
const lastFetchTime = localStorage.getItem(CACHE_TIME_KEY);

const forceRefresh = iveltSetting("forceUpdateTopicMapCache") === true;

// With a saved list the post buttons don't wait for Google: an old one is used on this page and
// downloaded again for the next one. (The button can't simply be added later: the forum's phone
// menu takes the post buttons once, when parseDocument runs at the end of addBtn.) Only with no
// saved list, or "update the list now", does this page wait for the download
if (!forceRefresh && cachedData) {
    // one tab downloads it: another page opened while that download is under way doesn't start its own
    const startedAt = Number(localStorage.getItem(CACHE_STARTED_KEY)) || 0;
    if (!(lastFetchTime && now - lastFetchTime < CACHE_EXPIRY_MS) && now - startedAt > 60 * 1000) {
        localStorage.setItem(CACHE_STARTED_KEY, now.toString());
        downloadTopicMapping(now).catch(error => console.error("Error fetching topic mappings:", error));
    }
    return cachedData;
}

    try {
        return await downloadTopicMapping(now);
    } catch (error) {
        console.error("Error fetching topic mappings:", error);
        // keep using the list from last time, and try again on the next page
        return cachedData;
    }
}

// fetch the list from Google Sheets and save it, with the time
async function downloadTopicMapping(now) {
    const csvText = await requestTopicMappingCsv();
    const mappings = {};

    const rows = csvText.split("\n");
    rows.forEach(row => {
        const [sourceTopic, targetTopic] = row.split(",").map(cell => cell.trim());
        if (sourceTopic && targetTopic) {
            mappings[sourceTopic] = targetTopic;
        }
    });

    localStorage.setItem(CACHE_KEY, JSON.stringify(mappings));
    localStorage.setItem(CACHE_TIME_KEY, now.toString());
    return mappings;
}

function getCurrentTopicIdFromDOM() {
    const match = document.querySelector('.topic-title a')?.href?.match(/[?&]t=(\d+)/);
    return match?.[1] ?? null;
}

// A topic that isn't in the list (or with no list) often names its comments topic itself: a link
// in the topic's first post, or in its writer's signature next to a link to this topic, whose
// words, or the words right before it, say קאמענטארן / קאמענטירן. E.g. t=84957 (its first post),
// t=83424 and t=84696 (the signature). Any other post's link could be anything, so only those.
// What's found is kept for the topic's other pages, where that post may not be
const FOUND_COMMENTS_KEY = "ihFoundCommentsTopics";
const COMMENTS_WORD = /קאמענט(?:ארן|ירן)/;
let foundCommentsTopic; // this page's, once looked for

function findCommentsTopic(topicId) {
    if (foundCommentsTopic !== undefined) {
        return foundCommentsTopic;
    }
    let saved = {};
    try {
        saved = JSON.parse(localStorage.getItem(FOUND_COMMENTS_KEY)) || {};
    } catch (e) {}

    const linkedTopic = a => (a.href.match(/\/viewtopic\.php\?(?:[^#]*&)?t=(\d+)/) || [])[1];
    const places = [];
    // the topic's first post is the first one on its first page
    if (!/[?&]start=[1-9]/.test(location.search)) {
        const first = document.querySelector('.post .content');
        if (first) places.push(first);
    }
    document.querySelectorAll('.post .signature').forEach(sig => {
        if ([...sig.querySelectorAll('a[href*="viewtopic.php"]')].some(a => linkedTopic(a) === topicId)) {
            places.push(sig);
        }
    });

    let found = null;
    for (const place of places) {
        for (const a of place.querySelectorAll('a[href*="viewtopic.php"]')) {
            const target = linkedTopic(a);
            if (target && target !== topicId && COMMENTS_WORD.test(a.textContent + textBefore(a, place))) {
                found = target;
                break;
            }
        }
        if (found) break;
    }

    if (found && saved[topicId] !== found) {
        saved[topicId] = found;
        try {
            localStorage.setItem(FOUND_COMMENTS_KEY, JSON.stringify(saved));
        } catch (e) {}
    }
    foundCommentsTopic = found || saved[topicId] || null;
    return foundCommentsTopic;
}

// The words before the link on its own line, or else on the last line with words before it
// (t=83424 has an empty line between them), within the post or signature
function textBefore(link, place) {
    const range = document.createRange();
    range.setStart(place, 0);
    range.setEndBefore(link);
    const box = document.createElement('div');
    box.appendChild(range.cloneContents());
    box.querySelectorAll('br').forEach(br => br.replaceWith('\n'));
    box.querySelectorAll('a').forEach(a => a.replaceWith('\n'));
    return box.textContent.split('\n').filter(line => line.trim()).pop() || '';
}

function addQuoteInOtherTopicButton(btn, postID, topicMapping, imageData) {
    const currentTopicId = getCurrentTopicIdFromDOM();

    if (!currentTopicId) {
        console.error("Unable to determine the current topic ID.");
        return;
    }

    const targetTopicId = topicMapping?.[currentTopicId] || findCommentsTopic(currentTopicId);
    if (!targetTopicId) {
        return;
    }
    const href = getQuoteSourceHref(btn, postID);

    addSimpleButton(
        btn,
        null,
        'fa-comment',
        'ציטיר אינעם קאמענטארן אשכול',
        'ציטיר אינעם קאמענטארן אשכול',
        () => quoteInOtherTopic(href, postID, targetTopicId, imageData))

}

// The post's text from its quote (or PM reply) page. Fails with "cloudflare" when Cloudflare
// sent its check page instead, which it sometimes does for a page fetched in the background.
function fetchMsgText(url) {
    return fetch(url)
        .then(response => response.text().then(data => {
            const parser = new DOMParser();
            const doc = parser.parseFromString(data, "text/html");
            const message = doc.querySelector("#message-box #message");
            if (message) return message.innerText;
            const cloudflare = response.headers.get("cf-mitigated") === "challenge" || /Just a moment/i.test(doc.title);
            throw new Error(cloudflare ? "cloudflare" : "no message");
        }));
}

function fetchFailedMessage(error) {
    // Cloudflare lets it through once its check is passed in a normal tab
    return error && error.message === "cloudflare"
        ? "Cloudflare האט אפגעשטעלט. עפן איינמאל דעם ציטיר בלאט פון דער תגובה, און פרוביר נאכאמאל"
        : "קען נישט ברענגען די תגובה, פרוביר נאכאמאל";
}

async function quoteInOtherTopic(url, postID, targetTopicId, imageData) {
    if (!targetTopicId) {
        iveltNotify("דער אשכול האט נישט קיין קאמענטארן אשכול", 5000);
        return;
    }

    try {
        // Fetch the message text
        let res = await fetchMsgText(url);

        // Process the message text
        res = withTopicLink(replaceAttachmentsWithImgBBCode(res, imageData), postID);

        // Open the reply window
        // on the same address as this page: on another one the quote can't be put into its text box
        const replyURL = `${location.origin}/forum/posting.php?mode=reply&t=${targetTopicId}`;
        const replyWindow = window.open(replyURL, '_blank');

        if (!replyWindow) {
            iveltNotify("דער בראוזער האט נישט געלאזט עפענען א נייעם טעב. ערלויב פאפ-אפס פאר אייוועלט, און פרוביר נאכאמאל", 5000);
            return;
        }

        // Wait for the textarea to load. Give up after 30 seconds, or if the tab is closed: a reply
        // page that never gets one (signed out, an error page, the forum down) would keep this going
        replyWindow.onload = () => {
            const giveUpAt = Date.now() + 30000;
            const interval = setInterval(() => {
                try {
                    if (replyWindow.closed || Date.now() > giveUpAt) {
                        clearInterval(interval);
                        return;
                    }
                    const textarea = replyWindow.document.querySelector("#message-box textarea");
                    if (textarea) {
                        textarea.value = res;
                        clearInterval(interval);
                    }
                } catch (e) {
                    clearInterval(interval);
                }
            }, 100); // Retry every 100ms
        };
    } catch (error) {
        iveltNotify(fetchFailedMessage(error), 5000);
    }
}


whenIveltSettingsReady(preparePostDeletion);

whenIveltSettingsReady(() => {
    TOPIC_MAPPING_EXPIRE = iveltSetting("cachedTopicMappingExpire");
    COPY_ATTACHMENTS = iveltSetting("copyAttachments");
    // empty is never: the list is only fetched when there's none yet, or with "update the list now"
    CACHE_EXPIRY_MS = TOPIC_MAPPING_EXPIRE === '' ? Infinity : (TOPIC_MAPPING_EXPIRE || 3600) * 1000;
    addBtn();
});
