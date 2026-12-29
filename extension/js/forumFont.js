// Shows the forum in the font chosen in the settings: the old Android font, one installed on the
// computer, or a font file. Runs at document_start on the forum, and in the <head> of the settings
// page for the sample line there.
// The forum asks for Verdana, Arial etc. Those names are given the chosen font, instead of setting a
// font on the page, so icons and code keep theirs and nothing has to be overridden one by one.
(function(){
	const FORUM_FONTS = ['Verdana', 'Arial', 'Helvetica', 'Helvetica Neue', 'Trebuchet MS', 'Lucida Grande', 'Open Sans', 'Droid Sans'];
	const HEBREW = 'U+0590-05FF, U+FB1D-FB4F';
	const isForum = location.protocol !== 'chrome-extension:';
	let added = [];
	let latest = 0;
	let notForum = false;

	const quote = name => '"' + name.replace(/["\\\n]/g, '') + '"';

	// Whether the computer has any of these fonts
	function hasFont(source){
		return new FontFace('ivelt-helper-test', source).load().then(() => true, () => false);
	}

	// What to draw with: regular and bold, or no bold when the font has none (the browser makes it
	// then), and the letters it's for. null is the forum's own font.
	async function getFont(items){
		if(items.forumFont === 'old'){
			const url = weight => `url("${chrome.runtime.getURL(`fonts/NotoSansHebrew-${weight}.ttf`)}")`;
			return { regular: url('Regular'), bold: url('Bold'), range: HEBREW };
		}

		const name = (items.forumFontName || '').trim();
		if(items.forumFont === 'installed' && name){
			// local() looks for a font's full name, which can have the weight in it
			const regular = [name, name + ' Regular', name + ' Medium'].map(n => `local(${quote(n)})`).join(', ');
			const bold = `local(${quote(name + ' Bold')})`;
			if(!await hasFont(regular)) return null;
			return { regular, bold: await hasFont(bold) ? bold : null };
		}

		const file = items.forumFontFile;
		if(items.forumFont === 'file' && file && file.data){
			const source = decodeFile(file.data);
			return { regular: source, bold: file.variable ? source : null, isFile: true };
		}

		return null;
	}

	// A plain loop: Uint8Array.from() with a function froze a phone for most of a second on a big font
	function decodeFile(data){
		const binary = atob(data);
		const bytes = new Uint8Array(binary.length);
		for(let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
		return bytes.buffer;
	}

	async function apply(){
		const run = ++latest;
		const items = await chrome.storage.local.get(['forumFont', 'forumFontName']);
		// the file can be big, so it's only read when it's the one chosen
		if(items.forumFont === 'file') Object.assign(items, await chrome.storage.local.get('forumFontFile'));
		const font = await getFont(items).catch(() => null);
		if(run !== latest || notForum) return; // changed again meanwhile

		added.forEach(face => document.fonts.delete(face));
		added = [];
		if(!font) return;

		for(const family of FORUM_FONTS){
			// The browser reads a font file again for every name. Verdana, the forum's main font, comes
			// first, and the page gets a turn before each of the others, so it doesn't freeze meanwhile
			if(font.isFile && added.length){
				await new Promise(resolve => setTimeout(resolve));
				if(run !== latest || notForum) return;
			}
			const own = `local(${quote(family)})`;
			[['400', font.regular, own], ['700', font.bold, `local(${quote(family + ' Bold')}), ${own}`]].forEach(([weight, source, ownSource]) => {
				if(!source) return;
				// the real font of that name first, for the letters the chosen one doesn't have
				addFace(new FontFace(family, ownSource, { weight }));
				addFace(new FontFace(family, source, { weight, unicodeRange: font.range || 'U+0-10FFFF' }));
			});
		}
	}

	function addFace(face){
		added.push(face);
		document.fonts.add(face);
	}

	apply();

	// Another page at a forum address (e.g. Cloudflare's check page) keeps its own look
	if(isForum){
		document.addEventListener('DOMContentLoaded', () => {
			if(document.getElementById('page-body')) return;
			notForum = true;
			added.forEach(face => document.fonts.delete(face));
			added = [];
		});
	}

	// switch live when the setting is changed
	chrome.storage.onChanged.addListener((changes, area) => {
		if(area === 'local' && (changes.forumFont || changes.forumFontName || changes.forumFontFile))
			apply();
	});
}());
