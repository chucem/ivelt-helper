// The font setting on the settings page (applied by js/forumFont.js, also to the sample line here).

// The file is kept in chrome.storage.local, which holds 5 MB in older Chrome versions
const FONT_FILE_LIMIT = 2.5 * 1024 * 1024;

function initFontSetting(items){
	const nameInput = document.getElementById('forumFontName');
	const fileInput = document.getElementById('forumFontFile');

	showFontFields(items.forumFont);
	showFontFileName(items.forumFontFile);

	document.getElementById('forumFont').addEventListener('change', e => {
		showFontFields(e.currentTarget.value);
		if(e.currentTarget.value === 'installed') suggestInstalledFonts();
	});
	nameInput.addEventListener('focus', suggestInstalledFonts);
	nameInput.addEventListener('change', () => checkInstalledFont(nameInput.value.trim()));
	checkInstalledFont((items.forumFontName || '').trim());
	fileInput.addEventListener('change', () => {
		if(fileInput.files[0]) saveFontFile(fileInput.files[0]);
		fileInput.value = ''; // so the same file can be picked again
	});
}

function showFontFields(choice){
	document.getElementById('forumFontNameField').classList.toggle('hidden', choice !== 'installed');
	document.getElementById('forumFontFileField').classList.toggle('hidden', choice !== 'file');
}

function showFontFileName(file){
	document.getElementById('forumFontFileName').textContent = file ? file.name : '';
}

// The real list of the computer's fonts, where the browser gives it (it asks the user first).
// Without it the name can still be typed.
let fontsSuggested = false;
async function suggestInstalledFonts(){
	if(fontsSuggested || !window.queryLocalFonts) return;
	fontsSuggested = true;
	try {
		const families = new Set((await window.queryLocalFonts()).map(font => font.family));
		if(!families.size) return;
		document.getElementById('installedFonts').replaceChildren(...[...families].sort().map(family => new Option(family, family)));
	} catch(e) {}
}

async function checkInstalledFont(name){
	const missing = document.getElementById('forumFontNameMissing');
	missing.classList.add('hidden');
	if(!name) return;
	const source = [name, name + ' Regular', name + ' Medium'].map(n => `local("${n.replace(/["\\]/g, '')}")`).join(', ');
	try {
		await new FontFace('ivelt-helper-check', source).load();
	} catch(e) {
		missing.classList.remove('hidden');
	}
}

async function saveFontFile(file){
	if(file.size > FONT_FILE_LIMIT){
		notify('די פייל איז צו גרויס, עס קען זיין ביז 2.5 MB');
		return;
	}

	const buffer = await file.arrayBuffer();
	try {
		await new FontFace('ivelt-helper-check', buffer).load();
	} catch(e) {
		notify('די פייל איז נישט קיין גוטע פאנט, פרוביר אן אנדערע');
		return;
	}

	let binary = '';
	const bytes = new Uint8Array(buffer);
	for(let i = 0; i < bytes.length; i += 0x8000)
		binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));

	const forumFontFile = { name: file.name, data: btoa(binary), variable: isVariableFont(buffer) };
	try {
		await chrome.storage.local.set({ forumFontFile });
	} catch(e) {
		notify('עס האט נישט געקלאפט, פרוביר נאכאמאל');
		return;
	}
	showFontFileName(forumFontFile);
	notify();
}

// A variable font has all its weights in one file (an "fvar" table), so its bold is a real one
function isVariableFont(buffer){
	const view = new DataView(buffer);
	if(![0x00010000, 0x74727565, 0x4F54544F].includes(view.getUint32(0))) return false; // woff: not checked
	for(let i = 0; i < view.getUint16(4); i++)
		if(view.getUint32(12 + 16 * i) === 0x66766172) return true;
	return false;
}
