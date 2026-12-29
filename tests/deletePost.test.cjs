// Requires jsdom (npm install --no-save jsdom); run: node --test tests/deletePost.test.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const topicHTML = read('store-assets/source/site/forum/viewtopic.html');
const editHTML = read('store-assets/source/site/forum/posting.html');
const source = read('extension/js/addTopicButtons.js');
const editURL = 'https://www.ivelt.com/forum/posting.php?mode=edit&p=6837660';
const markedURL = editURL + '#ivelt-helper-delete';

function setup(t, html = topicHTML, url = 'https://www.ivelt.com/forum/viewtopic.php?t=48', settings = { deletePostButton: true }) {
    const dom = new JSDOM(html, { url, runScripts: 'outside-only' });
    t.after(() => dom.window.close());
    const w = dom.window;
    const activity = { requests: 0, submissions: 0, inputs: 0 };
    w.iveltSetting = name => settings[name];
    w.whenIveltSettingsReady = callback => {
        // Exercise the editor startup; topic initialization is tested separately below.
        if (callback === w.preparePostDeletion) callback();
    };
    w.setTimeout = () => 0;
    w.confirm = () => { throw new Error('No extra confirmation should be shown'); };
    w.fetch = () => { activity.requests++; throw new Error('No background request should be sent'); };
    w.document.addEventListener('submit', event => {
        event.preventDefault();
        activity.submissions++;
        activity.savedMessage = new w.FormData(event.target).get('message');
    });
    w.document.addEventListener('input', () => { activity.inputs++; });
    return { w, activity, load: () => w.eval(source) };
}

function topic(t, settings) {
    const setupResult = setup(t, topicHTML, undefined, settings);
    const { w } = setupResult;
    setupResult.load();
    const post = w.document.getElementById('p6837660');
    const buttons = post.querySelector('.post-buttons');
    buttons.insertAdjacentHTML('afterbegin', `<li><a href="${editURL}&sid=session">Edit</a></li>`);
    return { ...setupResult, post, buttons };
}

function editor(t, url = markedURL, action = editURL, settings) {
    const result = setup(t, editHTML, url, settings);
    const form = result.w.document.querySelector('#postform');
    form.setAttribute('action', action);
    form.querySelector('[name="message"]').value = 'Original response';
    form.insertAdjacentHTML('beforeend', '<input type="hidden" name="attachment_data[0][attach_id]" value="123">');
    return { ...result, form, message: form.querySelector('[name="message"]') };
}

test('only own editable posts get a delete link beside Edit', t => {
    const { w, post, buttons } = topic(t);
    w.addDeletePostButton(buttons);
    const button = buttons.querySelector('.ih-delete-post');
    assert.ok(button);
    assert.equal(button.parentElement.previousElementSibling.querySelector('a').textContent, 'Edit');
    assert.equal(button.href, editURL + '&sid=session#ivelt-helper-delete');
    assert.equal(button.hasAttribute('data-ih-action'), false, 'native navigation works in menu copies and new tabs');
    assert.equal(button.cloneNode(true).href, button.href);
    w.addDeletePostButton(buttons);
    assert.equal(buttons.querySelectorAll('.ih-delete-post').length, 1);
    button.parentElement.remove();
    post.querySelector('.postprofile .username').href = './memberlist.php?mode=viewprofile&u=99';
    w.addDeletePostButton(buttons);
    assert.equal(buttons.querySelector('.ih-delete-post'), null, 'cannot delete someone else’s post');
    post.querySelector('.postprofile .username').href = './memberlist.php?mode=viewprofile&u=1';
    buttons.querySelector('a[href*="mode=edit"]').remove();
    w.addDeletePostButton(buttons);
    assert.equal(buttons.querySelector('.ih-delete-post'), null, 'no delete link without edit permission');
});

test('signed-out pages get no delete link', t => {
    const { w, buttons } = topic(t);
    w.document.querySelector('#username_logged_in').remove();
    w.addDeletePostButton(buttons);
    assert.equal(buttons.querySelector('.ih-delete-post'), null);
});

test('normal initialization adds the delete link alongside the other enhancements', async t => {
    const { w, buttons } = topic(t);
    w.fetchTopicMapping = async () => ({});
    w.parseDocument = () => {};
    w.$ = () => {};
    await w.addBtn();
    assert.equal(buttons.querySelectorAll('.ih-delete-post').length, 1);
    assert.ok(buttons.querySelectorAll('.custom-btn').length > 1);
});

test('a late profile menu still adds the delete link', async t => {
    const { w, buttons } = topic(t);
    const profile = w.document.querySelector('#username_logged_in a[href*="mode=viewprofile"]');
    const parent = profile.parentNode;
    profile.remove();
    w.parseDocument = () => {};
    w.$ = () => {};
    w.addDeleteButtonsWhenProfileReady();
    parent.appendChild(profile);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(buttons.querySelectorAll('.ih-delete-post').length, 1);
});

test('the marked edit page prepares exactly a period; only clicking Send submits', t => {
    const { w, form, message, activity, load } = editor(t);
    const subject = form.querySelector('[name="subject"]').value;
    const before = [...new w.FormData(form)].filter(([name]) => name !== 'message');
    load();
    assert.equal(message.value, '.');
    assert.equal(activity.inputs, 1, 'notify drafts and unsaved-change listeners');
    assert.equal(activity.submissions, 0);
    assert.equal(activity.requests, 0);
    assert.equal(w.document.activeElement, message);
    assert.equal(message.selectionStart, 1);
    assert.equal(form.querySelector('[name="subject"]').value, subject);
    const after = [...new w.FormData(form)].filter(([name]) => name !== 'message');
    assert.deepEqual(after.map(([name, value]) => [name, typeof value === 'string' ? value : value.name]),
        before.map(([name, value]) => [name, typeof value === 'string' ? value : value.name]));
    assert.match(w.document.getElementById('ivelt-notify').textContent, /שיק/);
    form.querySelector('[name="post"]').click();
    assert.equal(activity.submissions, 1);
    assert.equal(activity.savedMessage, '.');
});

test('warns that attachments stay, only when the post has any', t => {
    const notice = w => w.document.getElementById('ivelt-notify').textContent;
    const withFile = editor(t);
    withFile.load();
    assert.match(notice(withFile.w), /עטעטשמענטס בלייבן/);
    assert.equal(withFile.form.querySelector('[name="attachment_data[0][attach_id]"]').value, '123', 'the attachment itself is not touched');

    const without = editor(t);
    without.form.querySelector('[name="attachment_data[0][attach_id]"]').remove();
    without.load();
    assert.doesNotMatch(notice(without.w), /עטעטשמענטס/);
    assert.match(notice(without.w), /שיק/);
});

test('consumes the marker so subsequent initialization cannot overwrite further typing', t => {
    const { w, message, activity, load } = editor(t);
    load();
    assert.equal(w.location.hash, '');
    message.value = 'Changed my mind';
    w.preparePostDeletion();
    assert.equal(message.value, 'Changed my mind');
    assert.equal(activity.submissions, 0);
});

for (const [name, url, action] of [
    ['ordinary edit', editURL, editURL],
    ['another fragment', editURL + '#something-else', editURL],
    ['reply', editURL.replace('mode=edit', 'mode=reply') + '#ivelt-helper-delete', editURL],
    ['wrong post', markedURL, editURL.replace('6837660', '99')],
    ['foreign form action', markedURL, editURL.replace('www.ivelt.com', 'example.com')]
]) {
    test(`${name} leaves the original message intact`, t => {
        const { message, activity, load } = editor(t, url, action);
        load();
        assert.equal(message.value, 'Original response');
        assert.equal(activity.submissions, 0);
        assert.equal(activity.requests, 0);
    });
}

test('a challenge page keeps the marker for when the normal edit page loads', t => {
    const { w, activity, load } = setup(t, '<title>Just a moment</title>', markedURL);
    load();
    assert.equal(w.location.hash, '#ivelt-helper-delete');
    assert.equal(activity.submissions, 0);
    assert.equal(activity.requests, 0);
});

for (const [name, settings] of [['unset', {}], ['off', { deletePostButton: false }]]) {
    test(`setting ${name} hides the delete link and leaves marked edits alone`, t => {
        const { w, buttons } = topic(t, settings);
        w.addDeletePostButton(buttons);
        assert.equal(buttons.querySelector('.ih-delete-post'), null);
        const { message, activity, load } = editor(t, markedURL, editURL, settings);
        load();
        assert.equal(message.value, 'Original response');
        assert.equal(activity.inputs, 0);
        assert.equal(activity.submissions, 0);
    });
}

test('preparing the deletion waits for the settings bridge', t => {
    const { w, message, load } = editor(t);
    w.eval(read('extension/js/settingsReady.js'));
    // Let topic initialization finish without contacting the mapping service.
    w.fetchTopicMapping = async () => ({});
    load();
    assert.equal(message.value, 'Original response');
    w.fetchTopicMapping = async () => ({});
    w.parseDocument = () => {};
    w.$ = () => {};
    let requestedKeys;
    w.chrome = { storage: { local: { get(keys, callback) {
        requestedKeys = keys;
        callback({ deletePostButton: true });
    } } } };
    w.eval(read('extension/js/settingsHandler.js'));
    assert.ok(requestedKeys.includes('deletePostButton'));
    assert.equal(message.value, '.');
});
