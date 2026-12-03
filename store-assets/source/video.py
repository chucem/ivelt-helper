# Renders the what's-new video from the current code, like the store images (render.py): the real
# extension on the demo forum pages, with the made-up users from demo.json, so no real account,
# post or private message is in it. Each scene is a page (forum, mobile, the extension's menu or
# settings) with a Yiddish caption and orange frames from the release skill's overlay.js, saved
# as a 1280x800 still; ffmpeg then crossfades the stills into an MP4.
#
# The scenes follow store-assets/video-script.md: when it changes, change SCENES here.
# Usage: python video.py [output.mp4]     (default: store-assets/ivelt-helper-<version>.mp4)
#   --stills  only the stills, in out/video/, to look at them before building
import base64, json, os, re, shutil, subprocess, sys

import render  # the demo pages and the browser with the extension

HERE = render.HERE
ROOT = render.ROOT
OVERLAY = open(os.path.join(ROOT, '.claude', 'skills', 'release', 'video', 'overlay.js'), encoding='utf-8').read()
VERSION = json.load(open(os.path.join(render.EXT, 'manifest.json'), encoding='utf-8'))['version']
STILLS = os.path.join(HERE, 'out', 'video')
W, H = 1280, 800
FADE = 0.5
MOBILE = (412, 860)
BLUE = '#163a66'

# the forum's nested quotes, by the demo users, for the quotes-inside-quotes scene
NESTED = ('<blockquote><div><cite>שמערל האט געשריבן:</cite>'
          '<blockquote><div><cite>זלמן האט געשריבן:</cite>'
          '<blockquote><div><cite>בערל האט געשריבן:</cite>'
          'ווייסט איינער ווי מען שטעלט אן די טונקעלע טעמע?</div></blockquote>'
          'אין די אנשטעלונגען, אונטער קאלירן.</div></blockquote>'
          'א שיינעם דאנק, עס ארבעט!</div></blockquote>'
          'געזונטערהייט, הנאה האבן.')


def overlay(page):
    page.evaluate(OVERLAY)


def caption(page, text, marks=(), pad=6):
    overlay(page)
    for sel in marks:
        page.evaluate('([s, p]) => __v.mark(s, p)', [sel, pad])
    page.evaluate('t => __v.cap(t)', text)


def still(page, name):
    path = os.path.join(STILLS, name + '.png')
    page.screenshot(path=path)
    return path


def framed(b, name, shot_png, text, kind):
    """A mobile page (in a phone) or the extension's menu, on the blue background with the caption."""
    page = b.ctx.new_page()
    page.set_viewport_size({'width': W, 'height': H})
    src = 'data:image/png;base64,' + base64.b64encode(shot_png).decode()
    if kind == 'phone':
        box = ('<div style="padding:14px;background:#111;border-radius:34px;box-shadow:0 12px 40px rgba(0,0,0,.45)">'
               f'<img src="{src}" style="display:block;height:556px;border-radius:22px"></div>')
    else:
        box = (f'<img src="{src}" style="display:block;max-height:584px;border-radius:10px;'
               'box-shadow:0 12px 40px rgba(0,0,0,.45)">')
    page.set_content(f'<html><body style="margin:0;width:{W}px;height:{H}px;background:{BLUE};display:flex;'
                     f'justify-content:center;align-items:flex-start;padding-top:22px;box-sizing:border-box">{box}</body></html>')
    page.wait_for_timeout(200)
    caption(page, text)
    path = still(page, name)
    page.close()
    return path


def card(b, name, title, *lines):
    page = b.ctx.new_page()
    page.set_viewport_size({'width': W, 'height': H})
    page.set_content('<html><body style="margin:0"></body></html>')
    overlay(page)
    page.evaluate('([t, l]) => __v.card(t, ...l)', [title, list(lines)])
    path = still(page, name)
    page.close()
    return path


def forum(b, url, settings=None, size=(W, H)):
    page = b.open({'page': url, 'settings': settings or {}, 'viewport': list(size)})
    return page


def accounts(b):
    """The extension's menu with two saved accounts, בערל signed in."""
    users = render.DEMO['users']
    saved = [{'userId': str(users[n]['id']), 'name': n, 'avatar': render.avatar(n), 'expired': False,
              'savedAt': 0, 'profileCheckedAt': 0,
              'cookies': [{'name': 'phpbb3_sw7kk_k', 'value': 'demo', 'domain': '.ivelt.com', 'path': '/'}]}
             for n in ('בערל', 'זלמן')]
    b.settings({'multiAccounts': True})
    b.sw.evaluate('''list => new Promise((ok, fail) => { const o = indexedDB.open('accounts', 1);
        o.onupgradeneeded = () => o.result.createObjectStore('accounts');
        o.onerror = () => fail(o.error);
        o.onsuccess = () => { const t = o.result.transaction('accounts', 'readwrite');
            t.objectStore('accounts').put(list, 'list'); t.oncomplete = () => { o.result.close(); ok(); }; }; })''', saved)
    b.ctx.add_cookies([{'name': 'phpbb3_sw7kk_u', 'value': str(users['בערל']['id']),
                        'domain': '.ivelt.com', 'path': '/', 'secure': True}])
    page = b.ctx.new_page()
    page.set_viewport_size({'width': 460, 'height': 600})
    page.goto(f'chrome-extension://{b.ext_id}/popup.html')
    page.wait_for_selector('#accountsList .account_row', timeout=8000)
    page.wait_for_timeout(600)
    # the version the video is about, not a test build's -beta.N
    page.evaluate("v => { const e = document.getElementById('popup_version'); if (e) e.textContent = 'v' + v; }", VERSION)
    overlay(page)
    page.evaluate("() => __v.mark('#accountsSection', 4)")
    png = page.locator('body').screenshot()
    page.close()
    return png


def settings_scene(b, name, row, text, values=None):
    page = forum(b, 'ext:settings.html', values)
    page.eval_on_selector(row, 'e => e.scrollIntoView({block: "center"})')
    page.wait_for_timeout(300)
    caption(page, text, [row])
    path = still(page, name)
    page.close()
    return path


def mobile_png(page):
    page.wait_for_timeout(300)
    return page.screenshot()


SCENES = []  # (name, seconds), in order


def scene(name, seconds):
    def add(fn):
        SCENES.append((name, seconds, fn))
        return fn
    return add


@scene('01-opening', 4)
def _(b, n):
    return card(b, n, f'אייוועלט העלפער {VERSION}', 'די נייע זאכן')


# ---------- demo pages these scenes need, built on the topic page's shell ----------

TOPIC = render.DEMO['topic']
COMMENTS_TOPIC = 46400  # the demo topic's comments topic, named in its first post


def soup(html):
    return render.BeautifulSoup(html, 'html.parser')


# The notifications page (ucp.php?i=ucp_notifications), with the real page's markup (form#ucp, the
# pagination with "mark all", li.row.bg3 for unread with a checkbox, bg1/bg2 for read with it
# disabled) so the forum's own style shows it as on the forum; made-up users and topics
NOTIFS = [('באדאנקט', 'זלמן', 'Re: ' + TOPIC['title'], 'היינט, 11:40 am', True),
          ('ציטירט', 'שמערל', 'Re: וואס טוט זיך מיט די וועטער?', 'היינט, 11:12 am', True),
          ('באדאנקט', 'מאטל', 'Re: גוטע עצות פאר א נייעם קאמפיוטער', 'היינט, 10:51 am', True),
          ('דערמאנט', 'בערל', 'Re: ' + TOPIC['title'], 'היינט, 10:05 am', True),
          ('באדאנקט', 'שמערל', 'Re: וואס טוט זיך מיט די וועטער?', 'היינט, 9:30 am', True),
          ('תגובה', 'זלמן', 'Re: גוטע עצות פאר א נייעם קאמפיוטער', 'נעכטן, 8:14 pm', False),
          ('ציטירט', 'מאטל', 'Re: ' + TOPIC['title'], 'נעכטן, 6:02 pm', False)]


def notifications_page():
    s = soup(render.viewtopic())
    unread = sum(1 for x in NOTIFS if x[4])
    s.title.string = f'({unread}) אידישע וועלט פארומס - באנוצער קאנטראל צימער - דיינע נאטיפיקאציעס'
    rows = ''
    for i, (kind, by, ref, time, new) in enumerate(NOTIFS):
        cls = 'bg3' if new else ('bg1' if i % 2 else 'bg2')
        box = f'<input type="checkbox" name="mark[]" value="{9100 + i}"' + ('' if new else ' disabled') + '>'
        rows += (f'<li class="row {cls}"><dl><dt><div class="list-inner with-mark">'
                 f'<img class="avatar" src="{render.avatar(by)}" width="50" height="50" alt="">'
                 f'<div class="notifications"><a href="#"><p class="notifications_title"><strong>{kind}</strong> '
                 f'דורך <span class="username">{by}</span> אין: {ref}</p></a>'
                 f'<p class="notifications_time">{time}</p></div></div></dt>'
                 f'<dd class="mark">{box}<dfn>צייכן</dfn></dd></dl></li>')
    body = s.select_one('#page-body')
    body.clear()
    body.append(soup(
        '<form id="ucp" method="post" action="./ucp.php?i=ucp_notifications"><h2>דיינע נאטיפיקאציעס</h2>'
        '<div class="panel"><div class="inner"><p>א ליסטע פון דיינע נאטיפיקאציעס.</p>'
        '<div class="action-bar bar-top"><div class="pagination"><span></span>'
        '<a class="mark" href="#">צייכן אלע אלס געליינט</a> • נאטיפיקאציעס '
        f'[<strong>{len(NOTIFS)}</strong>]</div></div>'
        '<div class="notification_list"><ul class="topiclist two-columns"><li class="header"><dl><dt>'
        '<div class="list-inner with-mark">נאטיפיקאציעס</div></dt><dd class="mark">צייכן</dd></dl></li></ul>'
        f'<ul class="topiclist cplist two-columns">{rows}</ul></div>'
        '<div class="action-bar bar-bottom"><fieldset class="display-actions">'
        '<input type="submit" name="submit" value="צייכן אלס געליינט" class="button1"></fieldset></div>'
        '</div></div></form>'))
    return str(s)


# A locked topic: the forum shows "פארשפארט" instead of the reply button, no quote buttons and no
# quick reply; the extension's buttons go where the quote button would be
def locked_topic():
    # with a comments topic named in its first post, like the real locked news topics (t=84957), so
    # "ציטיר אינעם קאמענטארן אשכול" shows too
    s = soup(named_comments_topic())
    for a in s.select('a[href*="mode=quote"]'):
        (a.find_parent('li') or a).decompose()
    for a in s.select('.action-bar a.button[href*="mode=reply"]'):
        a.clear()
        a.append(soup('<span>פארשפארט</span> <i class="icon fa-lock fa-fw" aria-hidden="true"></i>'))
        a['title'] = 'דער אשכול איז פארשפארט'
    for f in s.select('#qr_postform'):
        f.decompose()
    return str(s)


# The topic, its first post naming its comments topic, the way news topics do
def named_comments_topic():
    html = render.viewtopic()
    first = render.DEMO['posts'][0]['id']
    # at the top of the first post, centered, as the real news topics have it (t=84957)
    note = (f'<div style="text-align:center"><a href="./viewtopic.php?t={COMMENTS_TOPIC}" class="postlink">'
            'אשכול פאר פראגעס און קאמענטירן</a></div><br>')
    s = soup(html)
    content = s.select_one(f'#post_content{first} .content')
    content.insert(0, soup(note))
    return str(s)


def with_page(path, builder):
    """Serves the given demo page for a path while a scene runs."""
    class Swap:
        def __enter__(self):
            self.old = render.PAGES.get(path)
            render.PAGES[path] = builder

        def __exit__(self, *a):
            if self.old:
                render.PAGES[path] = self.old
            else:
                render.PAGES.pop(path, None)
    return Swap()


# a preview of a reply, the way the forum shows one, put above the reply box
def preview(page, html):
    page.evaluate('''html => {
        const box = document.getElementById('postingbox') || document.getElementById('message-box');
        const p = document.createElement('div');
        p.id = 'ih-video-preview';
        p.className = 'post bg2';
        p.innerHTML = '<div class="inner"><div class="postbody"><h3>פריוויאו</h3><div class="content">' + html + '</div></div></div>';
        box.parentNode.insertBefore(p, box);
        p.scrollIntoView({block: 'start'}); window.scrollBy(0, -12);
    }''', html)
    page.wait_for_timeout(300)


CLIP = {}


@scene('02-mark-by-kind', 6)
def _(b, n):
    with with_page('/forum/ucp.php', notifications_page):
        page = forum(b, 'ucp.php?i=ucp_notifications')
        page.wait_for_selector('.ih-mark-kind', timeout=5000)
        caption(page, 'צייכן אלס געליינט לויט סארט, למשל נאר די באדאנקט',
                ['.action-bar.bar-top .pagination a.mark + .ih-mark-by-kind'])
        path = still(page, n)
        page.close()
    return path


@scene('03-topic-link', 5)
def _(b, n):
    page = forum(b, f'viewtopic.php?t={TOPIC["id"]}')
    page.click('h2.topic-title > a')
    page.wait_for_timeout(150)
    CLIP['topic'] = page.evaluate('navigator.clipboard.readText()')
    caption(page, 'א קליק אויפן נאמען פונעם אשכול קאפירט א "קעפל: ..." לינק', ['h2.topic-title > a'])
    path = still(page, n)
    page.close()
    return path


def reply_with(b, text):
    page = forum(b, f'posting.php?mode=reply&t={TOPIC["id"]}')
    page.eval_on_selector('#message', '(e, t) => { e.value = t; }', text)
    page.eval_on_selector('#message', 'e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 260)')
    page.wait_for_timeout(200)
    return page


@scene('04-topic-link-pasted', 5)
def _(b, n):
    page = reply_with(b, CLIP['topic'] + '\n')
    caption(page, 'אין א תגובה ווערט עס א לינק מיט "קעפל: ..."', ['#message'])
    path = still(page, n)
    page.close()
    return path


def link_preview(clip):
    m = re.match(r'\[url=(.*?)\](.*?)\[/url\]', clip)
    return f'<a class="postlink" href="{m.group(1)}">{m.group(2)}</a>'


@scene('05-topic-link-preview', 5)
def _(b, n):
    page = reply_with(b, CLIP['topic'] + '\n')
    preview(page, link_preview(CLIP['topic']))
    caption(page, 'אזוי זעט עס אויס אין דער תגובה', ['#ih-video-preview .content'])
    path = still(page, n)
    page.close()
    return path


@scene('06-post-link', 4)
def _(b, n):
    post = render.DEMO['posts'][1]['id']
    icon = f"#post_content{post} > p.author > a[href*='#p']"
    page = forum(b, f'viewtopic.php?t={TOPIC["id"]}')
    page.eval_on_selector(f'#p{post}', 'e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 160)')
    page.wait_for_timeout(200)
    page.click(icon, modifiers=['Shift'])
    page.wait_for_timeout(150)
    CLIP['post'] = page.evaluate('navigator.clipboard.readText()')
    caption(page, 'Shift+קליק אויפן אייקאן ביי א תגובה קאפירט איר לינק מיט א "קעפל: ..."', [icon])
    path = still(page, n)
    page.close()
    return path


@scene('08-topic-row', 6)
def _(b, n):
    page = forum(b, f'viewtopic.php?t={TOPIC["id"]}', {'stickyHeader': True, 'stickyTopicBar': True})
    post = render.DEMO['posts'][1]['id']
    page.eval_on_selector(f'#p{post}', 'e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 200)')
    page.evaluate("() => window.dispatchEvent(new Event('scroll'))")
    page.wait_for_selector('html.ih-topic-stuck', timeout=5000)
    page.wait_for_timeout(300)
    caption(page, 'דער נאמען פונעם אשכול מיט זיינע קנעפלעך בלייבט אויבן ביים סקראלן', ['.ih-sticky-topic'])
    path = still(page, n)
    page.close()
    return path


@scene('09-topic-row-setting', 5)
def _(b, n):
    return settings_scene(b, n, '.row:has(#stickyTopicBar)', 'מען צינדט עס אן אין די אנשטעלונגען',
                          {'stickyHeader': True, 'stickyTopicBar': True})


# The private message quote page (ucp.php?i=pm&mode=compose&action=quotepost&p=...): in a locked
# topic the forum's own quote page refuses, so the extension reads the post's text from here. The
# reply page's editor with the first post's quote in it, the way the forum fills it in
def pm_quote_page():
    post = render.DEMO['posts'][0]
    users = render.DEMO['users']
    text = (f'[quote={post["author"]} post_id={post["id"]} time=1792831267 user_id={users[post["author"]]["id"]}]\n'
            "זיכער פשוט! מיט'ן קליינעם אייקאן נעבן דעם נאמען פונעם שרייבער.\n[/quote]\n")
    html = render.posting()
    return re.sub(r'(<textarea[^>]*id="message"[^>]*>)(</textarea>)', lambda m: m.group(1) + text + m.group(2), html, count=1)


COMMENTS_BTN = 'a[title="ציטיר אינעם קאמענטארן אשכול"]'


def locked_page(b):
    page = forum(b, f'viewtopic.php?t={TOPIC["id"]}')
    first = render.DEMO['posts'][0]['id']
    page.wait_for_selector(f'#p{first} .post-buttons {COMMENTS_BTN}', state='attached', timeout=8000)
    page.evaluate('() => window.scrollTo(0, document.querySelector("h2.topic-title").getBoundingClientRect().top + scrollY - 20)')
    page.wait_for_timeout(200)
    return page, first


@scene('10-locked', 5)
def _(b, n):
    with with_page('/forum/viewtopic.php', locked_topic):
        page, first = locked_page(b)
        caption(page, 'אין א פארמאכטן אשכול ארבעטן די קנעפלעך אויך',
                ['.action-bar.bar-top a.button[title="דער אשכול איז פארשפארט"]', f'#p{first} .post-buttons'])
        path = still(page, n)
        page.close()
    return path


@scene('11-comments-named', 5)
def _(b, n):
    with with_page('/forum/viewtopic.php', locked_topic):
        page, first = locked_page(b)
        caption(page, 'און מען קען ציטירן אינעם קאמענטארן אשכול, אויך ווען דער אשכול אליין לינקט צו אים',
                [f'#p{first} .post-buttons {COMMENTS_BTN}', f'#post_content{first} .content a[href*="t={COMMENTS_TOPIC}"]'])
        path = still(page, n)
        page.close()
    return path


@scene('12-comments-reply', 5)
def _(b, n):
    with with_page('/forum/viewtopic.php', locked_topic), with_page('/forum/ucp.php', pm_quote_page):
        page, first = locked_page(b)
        with b.ctx.expect_page() as opened:
            page.click(f'#p{first} .post-buttons {COMMENTS_BTN}')
        reply = opened.value
        reply.set_viewport_size({'width': W, 'height': H})
        reply.wait_for_load_state()
        reply.wait_for_function("() => { const m = document.querySelector('#message'); return m && m.value.includes('[quote'); }",
                                timeout=10000)
        reply.eval_on_selector('#message', 'e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 260)')
        reply.wait_for_timeout(300)
        caption(reply, 'עס עפנט זיך א תגובה אינעם קאמענטארן אשכול, מיט דעם ציטאט שוין אריינגעלייגט', ['#message'])
        path = still(reply, n)
        reply.close()
        page.close()
    return path


@scene('13-settings', 6)
def _(b, n):
    page = forum(b, 'ext:settings.html')
    page.fill('#settingsFilter', 'קאפיר')
    page.wait_for_timeout(400)
    page.eval_on_selector('#settingsFilter', 'e => e.scrollIntoView({block: "start"})')
    page.evaluate('() => window.scrollBy(0, -20)')
    page.wait_for_timeout(200)
    caption(page, 'די אנשטעלונגען: אין גרופעס, מיט א זוך קעסטל און א "ניי" צייכן',
            ['#settingsFilter', '.row:not(.filtered-out) .new-tag'])
    path = still(page, n)
    page.close()
    return path


@scene('14-whats-new', 5)
def _(b, n):
    page = forum(b, 'ext:settings.html')
    page.click('#showWhatsNew')
    page.wait_for_selector('.ih-whats-new-dialog', timeout=5000)
    page.wait_for_timeout(400)
    caption(page, '"וואס איז ניי?" נעבן דער ווערסיע, מיט לינקס גלייך צו דער אנשטעלונג',
            ['.ih-whats-new-dialog a'])
    path = still(page, n)
    page.close()
    return path


@scene('15-thanks', 5)
def _(b, n):
    src = 'data:image/png;base64,' + base64.b64encode(
        open(os.path.join(HERE, 'video-assets', 'knapper.png'), 'rb').read()).decode()
    page = b.ctx.new_page()
    page.set_viewport_size({'width': W, 'height': H})
    page.set_content(f'<html><body style="margin:0;width:{W}px;height:{H}px;background:{BLUE};display:flex;'
                     'flex-direction:column;justify-content:center;align-items:center;gap:22px;'
                     'font-family:Arial,sans-serif;color:#fff">'
                     f'<img src="{src}" style="width:260px;height:260px;border-radius:24px;background:#fff;'
                     'box-shadow:0 12px 40px rgba(0,0,0,.45)">'
                     '<div dir="rtl" style="font-size:46px;font-weight:bold">קנאפער ידען</div></body></html>')
    page.wait_for_timeout(200)
    caption(page, 'א ריזיגן יישר כח פאר קנאפער ידען!')
    path = still(page, n)
    page.close()
    return path


def build(stills, out):
    args = ['ffmpeg', '-y', '-loglevel', 'error']
    for path, seconds in stills:
        args += ['-loop', '1', '-t', str(seconds), '-i', path]
    # the stills are at the browser's 2x: each one to 1280x800 first
    parts = [f'[{i}:v]scale={W}:{H}:flags=lanczos,setsar=1[s{i}]' for i in range(len(stills))]
    last, offset = 's0', 0.0
    for i in range(1, len(stills)):
        offset += stills[i - 1][1] - FADE
        label = f'v{i}'
        parts.append(f'[{last}][s{i}]xfade=transition=fade:duration={FADE}:offset={offset:.2f}[{label}]')
        last = label
    filt = ';'.join(parts) + f';[{last}]format=yuv420p,fps=30[out]'
    args += ['-filter_complex', filt, '-map', '[out]', '-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', out]
    subprocess.run(args, check=True)


if __name__ == '__main__':
    only_stills = '--stills' in sys.argv
    names = [a for a in sys.argv[1:] if not a.startswith('--')]
    out = names[0] if names else os.path.join(render.OUT, f'ivelt-helper-{VERSION}.mp4')
    shutil.rmtree(STILLS, ignore_errors=True)
    os.makedirs(STILLS)
    with render.sync_playwright() as pw:
        b = render.Browser(pw)
        try:
            # 1280x800 at the browser's 2x, so the stills are crisp; scaled down when built
            stills = [(fn(b, name), seconds) for name, seconds, fn in SCENES]
        finally:
            b.close()
    print(f'{len(stills)} stills in {STILLS}')
    if not only_stills:
        build(stills, out)
        print(f'video: {out}')
