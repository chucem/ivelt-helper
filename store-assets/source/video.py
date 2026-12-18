# Renders the what's-new video from the current code, like the store images (render.py): the real
# extension on the demo forum pages, with the made-up users from demo.json, so no real account,
# post or private message is in it. Each scene is a page (forum, mobile, the extension's menu or
# settings) with a Yiddish caption and orange frames from the release skill's overlay.js, saved
# as a 1280x800 still; ffmpeg then crossfades the stills into an MP4.
#
# The scenes follow store-assets/video-script.md: when it changes, change SCENES here.
# Usage: python video.py [output.mp4]     (default: store-assets/ivelt-helper-<version>.mp4)
#   --stills  only the stills, in out/video/, to look at them before building
#   --only=02,10b  only these scenes (with --stills, to check them)
import base64, json, os, re, shutil, subprocess, sys, urllib.parse
from pathlib import Path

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
USERS = render.DEMO['users']
FORUM_URL = 'https://www.ivelt.com/forum/'
OLD_POST = 7011990    # שמערל's post that זלמן quotes, with a mention of מאטל in it
GUIDE_POST = 7011950  # a post in another topic, linked from בערל's post
PM_ID = 880412        # the made-up private message
TIME = 1792831267


def soup(html):
    return render.BeautifulSoup(html, 'html.parser')


def cite(name, post, when='מאנטאג אקטאבער 12, 2026 9:30:12 am'):
    return (f'<cite><a href="./memberlist.php?mode=viewprofile&amp;u={USERS[name]["id"]}">{name}</a> האט געשריבן: '
            f'<a href="./viewtopic.php?p={post}#p{post}" data-post-id="{post}">↑</a>'
            f'<span class="responsive-hide">{when}</span></cite>')


# בערל's post, with bold, a color and a link, for quoting with formatting; and its BBCode, which
# the forum's quote page gives
BEREL_HTML = ('זיכער פשוט! מיט\'ן <strong class="text-strong">אייוועלט העלפער</strong> דריקט מען אויפ\'ן קליינעם '
              'אייקאן נעבן דעם נאמען, און דער לינק איז שוין <span style="color:#0a7f2e">קאפירט</span>. '
              f'מער אין <a href="{FORUM_URL}viewtopic.php?p={GUIDE_POST}#p{GUIDE_POST}" class="postlink">די אנווייזונגען</a>.')
BEREL_BBCODE = ('זיכער פשוט! מיט\'ן [b]אייוועלט העלפער[/b] דריקט מען אויפ\'ן קליינעם אייקאן נעבן דעם נאמען, און דער '
                'לינק איז שוין [color=#0a7f2e]קאפירט[/color]. '
                f'מער אין [url={FORUM_URL}viewtopic.php?p={GUIDE_POST}#p{GUIDE_POST}]די אנווייזונגען[/url].')
# זלמן's post: a quote of שמערל with "@מאטל" in it (the quote drops the mention tag), and a link
# to the extension's own website
ZALMEN_HTML = (f'<blockquote><div>{cite("שמערל", OLD_POST)}@מאטל האסטו שוין פרובירט די נייע ווערסיע?</div></blockquote>'
               'יא, ס\'איז זייער באקוועם. אלעס שטייט אויפ\'ן '
               '<a href="https://ivelthelper.com/" class="postlink">וועבסייט</a> פונעם עקסטענשען.')

# the private message quote page's text for a post: its source, as the forum puts it in a reply
PM_QUOTES = {
    OLD_POST: ('שמערל', 'Re: ' + TOPIC['title'], '[smention u=104]מאטל[/smention] האסטו שוין פרובירט די נייע ווערסיע?'),
    GUIDE_POST: ('שמערל', 'Re: ווי אזוי שטעלט מען אן א טונקעלע טעמע?',
                 'גייט אין די סעטינגס, אונטער "קאליר טעמע", און קלייבט "טונקל". עס טוישט זיך גלייך אויף אלע בלעטער, '
                 'אויך אויפן טעלעפאן.'),
}

# names for the mention list, a few with a space in them
MENTION_NAMES = [('שמערל', 103), ('שמערל בערגער', 105), ('שמערל ביבערפעלד', 106), ('שמערל גאלד', 107),
                 ('זלמן', 102), ('מאטל', 104), ('בערל', 101)]


def topic_page():
    s = soup(render.viewtopic())
    posts = render.DEMO['posts']
    s.select_one(f'#post_content{posts[0]["id"]} .content').clear()
    s.select_one(f'#post_content{posts[0]["id"]} .content').append(soup(BEREL_HTML))
    s.select_one(f'#post_content{posts[1]["id"]} .content').clear()
    s.select_one(f'#post_content{posts[1]["id"]} .content').append(soup(ZALMEN_HTML))
    return str(s)


def reply_page(message='', subject=None):
    html = render.posting()
    if subject:
        html = re.sub(r'(id="subject"[^>]*value=")[^"]*', lambda m: m.group(1) + subject, html, count=1)
    return re.sub(r'(<textarea[^>]*id="message"[^>]*>)(</textarea>)', lambda m: m.group(1) + message + m.group(2), html, count=1)


def notifications_page():
    """ucp.php?i=ucp_notifications, with the real page's markup, from the same notifications the bells show."""
    s = soup(render.viewtopic())
    n = render.DEMO['notifications']
    s.title.string = f'({n["badge"]}) אידישע וועלט פארומס - באנוצער קאנטראל צימער - דיינע נאטיפיקאציעס'
    rows = ''
    for i, item in enumerate(n['items']):
        box = f'<input type="checkbox" name="mark[]" value="{9100 + i}"' + ('' if item['unread'] else ' disabled') + '>'
        rows += (f'<li class="row {"bg3" if item["unread"] else "bg1"}"><dl><dt><div class="list-inner with-mark">'
                 f'<div class="notifications"><a href="#"><p class="notifications_title"><strong>{item["type"]}</strong> '
                 f'דורך <span class="username">{item["by"]}</span> אין: {item["ref"]}</p></a>'
                 f'<p class="notifications_time">{item["time"]}</p></div></div></dt>'
                 f'<dd class="mark">{box}</dd></dl></li>')
    body = s.select_one('#page-body')
    body.clear()
    body.append(soup(
        '<form id="ucp" method="post" action="./ucp.php?i=ucp_notifications"><h2>דיינע נאטיפיקאציעס</h2>'
        '<div class="action-bar bar-top"><div class="pagination">'
        f'נאטיפיקאציעס [<strong>{len(n["items"])}</strong>]</div></div>'
        f'<ul class="topiclist cplist two-columns">{rows}</ul>'
        '<input type="submit" name="submit" value="צייכן אלס געליינט" class="button1"></form>'))
    return str(s)


def profile_page(user_id):
    name = next((n for n, u in USERS.items() if u['id'] == user_id), None)
    if not name:
        return None
    u = USERS[name]
    return ('<html><body><div id="page-body"><form id="viewprofile"><div class="panel bg1"><div class="inner">'
            f'<dl class="left-box"><dt class="profile-avatar"><img class="avatar" src="{render.avatar(name)}"></dt>'
            f'<dd style="text-align: center;">{u["rank"]}</dd></dl>'
            '<dl class="left-box details profile-details">'
            f'<dt>באנוצער נאמען:</dt><dd><span class="username">{name}</span></dd>'
            '<dt>וואוינט:</dt><dd>ברוקלין</dd></dl></div></div>'
            '<div class="panel bg2"><div class="inner"><div class="column1"><h3>באנוצער סטאטיסטיק</h3><dl class="details">'
            f'<dt>זיך איינגעשריבן:</dt><dd>{u["joined"]}</dd><dt>סך הכל תגובות:</dt><dd>{u["posts"]}</dd>'
            '</dl></div></div></div></form></div></body></html>')


def member_list(name):
    rows = ''.join(f'<tr><td><a href="./memberlist.php?mode=viewprofile&amp;u={i}">{n}</a></td></tr>'
                   for n, i in MENTION_NAMES if n == name.strip())
    return f'<html><body><div id="page-body"><table id="memberlist"><tbody>{rows}</tbody></table></div></body></html>'


def pm_view_page():
    """A made-up private message from מאטל, read on ucp.php?i=pm&mode=view (built for the video)."""
    s = soup(render.viewtopic())
    first = s.select_one('#page-body div.post')
    posts = s.select('#page-body div.post')
    for p in posts[1:]:
        p.decompose()
    for el in s.select('#page-body > .action-bar, #page-body > h2, #qr_postform, #page-body > .topic-actions'):
        el.decompose()
    first['id'] = f'post-{PM_ID}'
    first['class'] = [c for c in first.get('class', []) if c != 'has-profile'] + ['pm', 'has-profile']
    for a in first.select('.username, .username-coloured'):
        a.string = 'מאטל'
        a['href'] = f'./memberlist.php?mode=viewprofile&u={USERS["מאטל"]["id"]}'
    for img in first.select('img.avatar'):
        img['src'] = render.avatar('מאטל')
    u = USERS['מאטל']
    for sel, text in (('.profile-rank', u['rank']), ('.profile-posts a', u['posts'])):
        if first.select_one(sel):
            first.select_one(sel).string = text
    if first.select_one('.profile-joined'):
        first.select_one('.profile-joined').clear()
        first.select_one('.profile-joined').append(soup(f'<strong>זיך איינגעשריבן אום:</strong> {u["joined"]}'))
    for h in first.select('h3'):
        h.clear()
        h.append('דער שיעור מארגן')
    buttons = first.select_one('.post-buttons')
    buttons.clear()
    buttons.append(soup(f'<li><a href="./ucp.php?i=pm&amp;mode=compose&amp;action=quote&amp;f=0&amp;p={PM_ID}" '
                        'title="ציטיר" class="button button-icon-only"><i class="icon fa-quote-left fa-fw" aria-hidden="true">'
                        '</i><span>ציטיר</span></a></li>'))
    content = first.select_one('.content')
    content.clear()
    content.append(soup('שלום בערל,<br>דער שיעור מארגן איז אום 8:30 אינדערפרי, אינעם קליינעם בית מדרש.<br>'
                        'ברענג ביטע מיט די ספרים פון לעצטע וואך. א גוטן טאג!'))
    # The forum's private message frame around it: the control panel's tabs, and its menu with the folders
    body = s.select_one('#page-body')
    first.extract()
    body.clear()
    tabs = ''.join(f'<li class="tab{" activetab" if t == "פריוואטע מעסעדזשעס" else ""}"><a href="#">{t}</a></li>'
                   for t in ('איבערבליק', 'פראפייל', 'סייט פרעפערענצן', 'פריוואטע מעסעדזשעס', 'באנוצער גרופעס'))
    menu = lambda *items: '<ul>' + ''.join(
        f'<li{" id=\"active-subsection\"" if a else ""}><a href="#"><span>{t}</span></a></li>' for t, a in items) + '</ul>'
    body.append(soup(
        '<h2 class="ucp-title">באנוצער קאנטראל צימער</h2>'
        f'<div id="tabs" class="tabs"><ul>{tabs}</ul></div>'
        '<div class="panel bg3"><div class="inner"><div style="width: 100%;">'
        '<div id="cp-menu" class="cp-menu" role="navigation"><div id="navigation" class="navigation">'
        + menu(('נייע פריוואטע מעסעדזש', False), ('דיינע דרעפט פריוואטע מעסעדזשעס', False))
        + menu(('אריינקומענדיגע', True), ('ארויסגייענדע', False), ('געשיקטע', False))
        + menu(('כללים, פאלדערס און סעטטינגס', False)) +
        '</div></div>'
        '<div id="cp-main" class="cp-main ucp-main panel-container"><h2>אריינקומענדיגע</h2><div id="ih-pm-slot"></div></div>'
        '</div></div></div>'))
    body.select_one('#ih-pm-slot').replace_with(first)
    crumbs = s.select('#nav-breadcrumbs .crumb')
    for crumb, text in zip(crumbs[1:], ('באנוצער קאנטראל צימער', 'פריוואטע מעסעדזשעס', 'אריינקומענדיגע')):
        a = crumb.select_one('a') or crumb
        (a.select_one('span') or a).string = text
    for crumb in crumbs[4:]:
        crumb.decompose()
    s.title.string = 'אידישע וועלט פארומס - באנוצער קאנטראל צימער - פריוואטע מעסעדזשעס - דער שיעור מארגן'
    return str(s)


def extra(route):
    """The forum pages these scenes read, on top of render.py's topic and reply pages."""
    url = urllib.parse.urlparse(route.request.url)
    q = {k: v[0] for k, v in urllib.parse.parse_qs(url.query).items()}
    html = None
    if url.path.endswith('/app.php/mentionloc'):
        text = q.get('q', '').strip()
        found = [{'key': n, 'value': n, 'user_id': i, 'type': 'user'} for n, i in MENTION_NAMES if n.startswith(text)]
        return route.fulfill(status=200, content_type='application/json', body=json.dumps(found, ensure_ascii=False))
    if url.path.endswith('/memberlist.php'):
        html = profile_page(int(q['u'])) if q.get('mode') == 'viewprofile' and q.get('u') else member_list(q.get('username', ''))
    elif url.path.endswith('/ucp.php'):
        if q.get('i') == 'ucp_notifications':
            html = notifications_page()
        elif q.get('action') == 'quotepost' and int(q.get('p', 0)) in PM_QUOTES:
            name, subject, text = PM_QUOTES[int(q['p'])]
            html = reply_page(f'[quote={name} post_id={q["p"]} time={TIME} user_id={USERS[name]["id"]}]\n{text}\n[/quote]\n', subject)
        elif q.get('mode') == 'view':
            html = pm_view_page()
        elif q.get('action') == 'quote':
            text = ('שלום בערל,\nדער שיעור מארגן איז אום 8:30 אינדערפרי, אינעם קליינעם בית מדרש.\n'
                    'ברענג ביטע מיט די ספרים פון לעצטע וואך. א גוטן טאג!')
            html = reply_page(f'[quote="מאטל" msg_id={PM_ID}]\n{text}\n[/quote]\n', 'Re: דער שיעור מארגן')
    elif url.path.endswith('/posting.php') and q.get('mode') == 'quote':
        html = reply_page(f'[quote="בערל" post_id={q.get("p")} time={TIME} user_id=101]\n{BEREL_BBCODE}\n[/quote]\n')
    if html is None:
        return route.fallback()
    return route.fulfill(status=200, content_type='text/html; charset=utf-8', body=html)


def google_logo(route):
    # the site logos in the link preview come from Google's logo service: a real one for the shot,
    # and for the extension's own site its icon, which the service doesn't have yet
    if 'ivelthelper.com' in route.request.url:
        return route.fulfill(path=str(Path(__file__).parent.parent.parent.parent / 'chucem.github.io/img/icon128.png'),
                             content_type='image/png')
    try:
        return route.continue_()
    except Exception:
        return route.abort()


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


def topic(b, settings=None):
    page = forum(b, f'viewtopic.php?t={TOPIC["id"]}', settings)
    return page


def to_post(page, post, offset=160):
    page.eval_on_selector(f'#p{post}', '(e, o) => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - o)', offset)
    page.wait_for_timeout(300)


def select_words(page, selector, start_text, end_text):
    """Selects from the start of one piece of text to the end of another, inside an element."""
    page.evaluate('''([sel, a, z]) => {
        const root = document.querySelector(sel);
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let startNode, startOff, endNode, endOff, n;
        while ((n = walker.nextNode())) {
            if (!startNode && n.nodeValue.includes(a)) { startNode = n; startOff = n.nodeValue.indexOf(a); }
            if (startNode && n.nodeValue.includes(z)) { endNode = n; endOff = n.nodeValue.indexOf(z) + z.length; }
        }
        const r = document.createRange();
        r.setStart(startNode, startOff); r.setEnd(endNode, endOff);
        const s = getSelection(); s.removeAllRanges(); s.addRange(r);
        document.dispatchEvent(new Event('selectionchange'));
        root.dispatchEvent(new MouseEvent('mouseup', {bubbles: true}));
    }''', [selector, start_text, end_text])
    page.wait_for_timeout(500)


# Chrome's own "the page says" box can't be captured, so it's drawn the way it looks, with the
# extension's own question in it
def fake_confirm(page, text):
    page.evaluate('''t => {
        const shade = document.createElement('div');
        shade.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;justify-content:center;align-items:flex-start;padding-top:18px';
        const box = document.createElement('div');
        box.id = 'ih-video-confirm';
        box.style.cssText = 'width:448px;background:#fff;color:#202124;border-radius:8px;padding:22px 24px 18px;font:14px Arial,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.35)';
        box.innerHTML = '<div style="font-size:16px;margin-bottom:14px" dir="ltr">www.ivelt.com says</div>'
            + '<div dir="rtl" style="font-size:15px;line-height:1.5;margin-bottom:22px"></div>'
            + '<div dir="ltr" style="display:flex;justify-content:flex-end;gap:8px">'
            + '<span style="padding:8px 16px;border:1px solid #dadce0;border-radius:18px;color:#1a73e8">Cancel</span>'
            + '<span style="padding:8px 22px;border-radius:18px;background:#1a73e8;color:#fff">OK</span></div>';
        box.children[1].textContent = t;
        shade.appendChild(box); document.body.appendChild(shade);
    }''', text)


CLIP = {}


@scene('02-bell-mark-read', 6)
def _(b, n):
    page = topic(b)
    page.wait_for_selector('#badankt_notification_list_button', timeout=5000)
    page.click('#badankt_notification_list_button')
    page.wait_for_timeout(500)
    caption(page, '"צייכן אלס געליינט" אין יעדן גלעקל באזונדער',
            ['#badankt_notification_list .header .header_settings a'])
    path = still(page, n)
    page.close()
    return path


@scene('03-bell-asks', 5)
def _(b, n):
    page = topic(b)
    page.wait_for_selector('#badankt_notification_list_button', timeout=5000)
    page.click('#badankt_notification_list_button')
    page.wait_for_timeout(400)
    asked = []
    page.once('dialog', lambda d: (asked.append(d.message), d.dismiss()))
    page.click('#badankt_notification_list .header .header_settings a')
    page.wait_for_function('() => true')
    for _ in range(40):
        if asked:
            break
        page.wait_for_timeout(250)
    fake_confirm(page, asked[0] if asked else '')
    caption(page, 'עס צייכנט אלע אומגעליינטע פון יענעם סארט, און פרעגט פריער מיט וויפיל', ['#ih-video-confirm'])
    path = still(page, n)
    page.close()
    return path


@scene('04-mention-in-quote', 6)
def _(b, n):
    zalmen = render.DEMO['posts'][1]['id']
    page = topic(b, {'mentionLinksById': True})
    to_post(page, zalmen, 120)
    page.hover(f'#post_content{zalmen} .content blockquote')
    page.wait_for_selector(f'#post_content{zalmen} blockquote a.ih-mention-link', timeout=8000)
    page.hover(f'#post_content{zalmen} blockquote a.ih-mention-link')
    page.wait_for_selector('.ih-profile-card', timeout=8000)
    page.wait_for_timeout(500)
    caption(page, 'א דערמאנונג אין א ציטאט איז אויך א לינק, מיטן קארטל',
            [f'#post_content{zalmen} blockquote a.ih-mention-link', '.ih-profile-card'])
    path = still(page, n)
    page.close()
    return path


@scene('05-mention-spaces', 5)
def _(b, n):
    page = forum(b, f'posting.php?mode=reply&t={TOPIC["id"]}')
    page.eval_on_selector('#message', 'e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 260)')
    page.click('#message')
    page.keyboard.type('א יישר כח ', delay=30)
    page.keyboard.type('@שמערל', delay=120)
    page.wait_for_timeout(900)
    page.keyboard.type(' ב', delay=250)
    # Hebrew letters are typed without key events here, and the forum's list searches on a key's
    # release: the list is asked again for the last letter, as that key's release does
    page.evaluate("() => tribute.showMenuFor(document.querySelector('#message'), false)")
    page.wait_for_function("() => [...document.querySelectorAll('.tribute-container li')].every(l => l.textContent.includes('שמערל ב'))",
                           timeout=8000)
    page.wait_for_timeout(900)
    caption(page, 'ביים שרייבן א דערמאנונג בלייבט די ליסטע אפן אויך נאך א ספעיס', ['.tribute-container'])
    path = still(page, n)
    page.close()
    return path


def hover_link(page, selector):
    page.eval_on_selector(selector, 'e => e.scrollIntoView({block: "center"})')
    page.wait_for_timeout(300)
    page.hover(selector)
    page.wait_for_selector('.ih-link-preview', timeout=8000)
    page.wait_for_function("() => !document.querySelector('.ih-link-preview').textContent.includes('לאודט')", timeout=8000)
    page.wait_for_timeout(700)


@scene('06-preview-post', 6)
def _(b, n):
    berel = render.DEMO['posts'][0]['id']
    page = topic(b, {'linkPreviews': True})
    link = f'#post_content{berel} .content a.postlink'
    hover_link(page, link)
    caption(page, 'האלט די מייזל אויף א לינק, און זע וואו עס פירט', [link, '.ih-link-preview'])
    path = still(page, n)
    page.close()
    return path


@scene('07-preview-site', 5)
def _(b, n):
    zalmen = render.DEMO['posts'][1]['id']
    page = topic(b, {'linkPreviews': True})
    link = f'#post_content{zalmen} .content > a.postlink'
    hover_link(page, link)
    page.wait_for_timeout(800)  # the logo
    caption(page, 'ביי אן אנדערע סייט ווייזט זיך איר נאמען און לאגא', [link, '.ih-link-preview'])
    path = still(page, n)
    page.close()
    return path


@scene('08-preview-setting', 5)
def _(b, n):
    return settings_scene(b, n, '.row:has(#linkPreviews)', 'מען צינדט עס אן אין די סעטינגס')


@scene('09-quote-selected', 6)
def _(b, n):
    berel = render.DEMO['posts'][0]['id']
    page = topic(b)
    to_post(page, berel, 200)
    select_words(page, f'#post_content{berel} .content', 'מיט\'ן', 'אנווייזונגען')
    page.wait_for_selector(f'#p{berel} .post-buttons .fa-i-cursor', timeout=5000)
    caption(page, 'ציטיר אנגעצייכנט: לינקס, באלד און קאלירן קומען מיט',
            [f'#p{berel} .post-buttons a:has(.fa-i-cursor)'])
    path = still(page, n)
    # the quote, for the next scene
    page.click(f'#p{berel} .post-buttons a:has(.fa-i-cursor)')
    page.wait_for_function("() => document.querySelector('#qr_postform textarea[name=message], textarea[name=message]').value.includes('[quote')",
                           timeout=8000)
    CLIP['quote'] = page.eval_on_selector('textarea[name=message]', 'e => e.value')
    page.close()
    return path


@scene('10-quote-in-box', 5)
def _(b, n):
    page = forum(b, f'posting.php?mode=reply&t={TOPIC["id"]}')
    page.eval_on_selector('#message', '(e, t) => { e.value = t; }', CLIP['quote'])
    page.eval_on_selector('#message', 'e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 260)')
    page.wait_for_timeout(300)
    caption(page, 'ווי זיי שטייען אין דער תגובה', ['#message'])
    path = still(page, n)
    page.close()
    return path


@scene('10b-quote-pm', 6)
def _(b, n):
    page = forum(b, f'ucp.php?i=pm&mode=view&f=0&p={PM_ID}')
    page.eval_on_selector(f'#post-{PM_ID}', 'e => window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 160)')
    page.wait_for_timeout(300)
    select_words(page, f'#post-{PM_ID} .content', 'דער שיעור', 'בית מדרש.')
    page.wait_for_selector(f'#post-{PM_ID} .post-buttons .fa-i-cursor', timeout=5000)
    caption(page, 'ציטיר אנגעצייכנט ארבעט אויך אין פריוואטע מעסעדזשעס',
            [f'#post-{PM_ID} .post-buttons a:has(.fa-i-cursor)'])
    path = still(page, n)
    page.close()
    return path


@scene('11-top-row-only', 6)
def _(b, n):
    values = {'stickyHeader': True, 'stickyTopicBar': True, 'stickyHeaderCrumbs': False}
    page = topic(b, values)
    to_post(page, render.DEMO['posts'][1]['id'], 200)
    page.evaluate("() => window.dispatchEvent(new Event('scroll'))")
    page.wait_for_selector('html.ih-topic-stuck', timeout=5000)
    page.wait_for_timeout(300)
    page.click('.ih-sticky-topic .search-box .button-search')
    page.wait_for_timeout(300)
    page.keyboard.type('טעמע', delay=60)
    page.wait_for_timeout(300)
    caption(page, 'אן אפציע צו ווייזן נאר די אויבערשטע שורה, און א זוך קנעפל אין דעם אשכול',
            ['.ih-sticky-topic .search-box'])
    path = still(page, n)
    page.close()
    return path


@scene('12-attach-offer', 5)
def _(b, n):
    page = forum(b, f'posting.php?mode=reply&t={TOPIC["id"]}', {'driveAccount': render.DEMO['drive_account']})
    page.evaluate('''() => {
        const dt = new DataTransfer();
        dt.items.add(new File([new Uint8Array(3 * 1024 * 1024)], 'חתונה בילדער.zip', {type: 'application/zip'}));
        document.querySelector('#message').dispatchEvent(new DragEvent('drop', {bubbles: true, cancelable: true, dataTransfer: dt}));
    }''')
    # the forum's own error box, as it shows for a refused file
    page.evaluate('''() => {
        const box = document.getElementById('phpbb_alert');
        box.querySelector('h3').textContent = 'שטרויכלונג';
        box.querySelector('.alert_text').textContent = 'די פייל איז צו גרויס, די מאקסימום גרויס איז 256 KiB.';
        const dark = document.getElementById('darken'); if (dark) dark.style.display = 'block';
        box.style.display = 'block';
    }''')
    page.wait_for_selector('#phpbb_alert .ivd-in-alert', timeout=5000)
    page.wait_for_timeout(400)
    caption(page, 'אן עטעטשמענט צו גרויס? דער Google Drive / Dropbox קנעפל ווייזט זיך גלייך', ['#phpbb_alert'])
    path = still(page, n)
    page.close()
    return path


@scene('13-thanks', 5)
def _(b, n):
    def pic(file):
        return 'data:image/png;base64,' + base64.b64encode(open(os.path.join(HERE, 'video-assets', file), 'rb').read()).decode()
    person = ('<div style="display:flex;flex-direction:column;align-items:center;gap:14px">'
              '<img src="{}" style="width:200px;height:200px;border-radius:22px;background:#fff;box-shadow:0 12px 40px rgba(0,0,0,.45)">'
              '<div dir="rtl" style="font-size:38px;font-weight:bold">{}</div></div>')
    page = b.ctx.new_page()
    page.set_viewport_size({'width': W, 'height': H})
    page.set_content(f'<html><body style="margin:0;width:{W}px;height:{H}px;background:{BLUE};display:flex;'
                     'justify-content:center;align-items:center;gap:90px;font-family:Arial,sans-serif;color:#fff;'
                     'padding-bottom:90px;box-sizing:border-box" dir="rtl">'
                     + person.format(pic('knapper.png'), 'קנאפער ידען')
                     + person.format(pic('pinchas-moshe.png'), 'פנחס משה') + '</body></html>')
    page.wait_for_timeout(300)
    caption(page, 'א ריזיגן יישר כח פאר קנאפער ידען פארן אנפירן די אפדעיט, און פאר פנחס משה!')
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
        b.ctx.route(re.compile(r'https://www\.ivelt\.com/forum/(ucp\.php|memberlist\.php|app\.php/mentionloc|posting\.php\?.*mode=quote).*'), extra)
        b.ctx.route('https://www.google.com/s2/favicons*', google_logo)
        render.PAGES['/forum/viewtopic.php'] = topic_page
        only = [a.split('=', 1)[1].split(',') for a in sys.argv if a.startswith('--only=')]
        try:
            # 1280x800 at the browser's 2x, so the stills are crisp; scaled down when built
            stills = [(fn(b, name), seconds) for name, seconds, fn in SCENES
                      if not only or any(name.startswith(o) for o in only[0])]
        finally:
            b.close()
    print(f'{len(stills)} stills in {STILLS}')
    if not only_stills:
        build(stills, out)
        print(f'video: {out}')
