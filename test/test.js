const puppeteer = require('/project/node_modules/puppeteer');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function check(ok, what) {
	console.log((ok ? 'PASS ' : 'FAIL ') + what);
	ok || (process.exitCode = 1);
}

(async () => {
	const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
	const page = await browser.newPage();
	await page.setViewport({ width: 1200, height: 750 });
	const dismiss = async () => {
		await sleep(1500);
		// a new account is asked for its identity first
		await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.querySelector('.close')?.click()));
		await sleep(1000);
		await page.evaluate(() => [...document.querySelectorAll('dialog[open] .btn')].find(b => 'Yes' === b.textContent.trim())?.click());
		await sleep(1000);
	};
	await page.goto('http://web:8000/', { waitUntil: 'domcontentloaded' });
	await page.waitForSelector('input[type=password]', { visible: true });
	await sleep(1000);
	await page.type('input[name=Email]', 'test@example.test');
	await page.type('input[type=password]', 'pass');
	await page.keyboard.press('Enter');
	await page.waitForSelector('.messageListItem', { visible: true, timeout: 30000 });
	await dismiss();

	const openMenu = async () => {
		await page.click('#top-system-dropdown-id');
		await page.waitForSelector('.layout-toggle button', { visible: true, timeout: 10000 });
	};
	const active = () => page.$eval('.layout-toggle button.active', b => b.dataset.value);
	await openMenu();
	const fits = await page.$$eval('.themes-engine button', buttons => buttons.every(b => {
		const box = b.getBoundingClientRect(), menu = b.closest('menu').getBoundingClientRect();
		return box.width && box.left >= menu.left && box.right <= menu.right;
	}));
	check(fits, 'the buttons fit inside the menu');
	await page.screenshot({ path: '/shots/menu.png' });

	const attributes = () => page.evaluate(() => [...document.documentElement.attributes]
		.filter(a => a.name.startsWith('data-engine-')).map(a => `${a.name}=${a.value}`).join());
	check('data-engine-density=comfortable' === await attributes(), 'only the valid option is applied, at its default');
	// "x\"y" is one bad word and is dropped
	check('comfortable,compact' === await page.$$eval('.engine-option button', o => o.map(x => x.dataset.value).join()), 'bad values are dropped');
	await page.click('.engine-option button[data-value=compact]');
	check(await page.$eval('.themes-engine', e => !!e.offsetParent), 'the menu stays open on a click');
	check('data-engine-density=compact' === await attributes(), 'choosing an option sets the attribute');
	check('solid' === await page.evaluate(() => getComputedStyle(document.body).outlineStyle), 'the theme reacts to it');
	await page.reload({ waitUntil: 'domcontentloaded' });
	await page.waitForSelector('.messageListItem', { visible: true, timeout: 30000 });
	await dismiss();
	check('data-engine-density=compact' === await attributes(), 'the choice survives a reload');
	await openMenu();
	// what SnappyMail does on a theme switch: the style element gets the other theme's CSS
	const css = await page.$eval('#app-theme-style', s => s.textContent);
	await page.$eval('#app-theme-style', s => s.textContent = ':root { color-scheme: light dark; }');
	await sleep(200);
	check('' === await attributes() && !await page.$('.engine-option'), 'a theme without options clears them');
	await page.$eval('#app-theme-style', (s, text) => s.textContent = text, css);
	await sleep(200);
	check('data-engine-density=compact' === await attributes(), 'the options come back with their theme');

	for (const [value, name, cls] of [['2', 'horizontal', 'sm-msgView-bottom'], ['0', 'none', ''], ['1', 'vertical', 'sm-msgView-side']]) {
		await Promise.all([page.waitForNavigation(), page.click(`.layout-toggle button[data-value="${value}"]`)]);
		await page.waitForSelector('.messageListItem', { visible: true, timeout: 30000 });
		await dismiss();
		const found = await page.evaluate(() => ['sm-msgView-side', 'sm-msgView-bottom']
			.filter(c => document.documentElement.classList.contains(c)).join());
		check(found === cls, `layout switched to ${name}`);
		await openMenu();
		check(value === await active(), `the ${name} button is pressed`);
	}
	await page.setViewport({ width: 390, height: 800 });
	await sleep(500);
	check(await page.$eval('.layout-toggle', e => !e.offsetParent), 'no layout buttons on a phone');
	await browser.close();
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1); });
