const puppeteer = require('/project/node_modules/puppeteer');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function check(ok, what) {
	console.log((ok ? 'PASS ' : 'FAIL ') + what);
	ok || (process.exitCode = 1);
}

(async () => {
	const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
	const page = await browser.newPage();
	page.on('pageerror', e => check(false, 'no script errors: ' + e.message));
	await page.setViewport({ width: 1200, height: 750 });
	const dismiss = async () => {
		// a new account is asked for its identity first, sometimes late
		await page.waitForSelector('dialog[open]', { timeout: 5000 }).catch(() => 0);
		for (let i = 0; 5 > i && await page.$('dialog[open]'); ++i) {
			await sleep(500);
			await page.evaluate(() => {
				const yes = [...document.querySelectorAll('dialog[open] .btn')].find(b => 'Yes' === b.textContent.trim());
				yes ? yes.click() : document.querySelector('dialog[open] .close')?.click();
			});
			await sleep(1000);
		}
	};
	await page.goto('http://web:8000/', { waitUntil: 'domcontentloaded' });
	await page.waitForSelector('input[type=password]', { visible: true });
	await sleep(1000);
	await page.type('input[name=Email]', 'test@example.test');
	await page.type('input[type=password]', 'pass');
	await page.keyboard.press('Enter');
	await page.waitForSelector('.messageListItem', { visible: true, timeout: 30000 });
	await dismiss();

	// a saved identity stops the popup that otherwise follows every load
	await page.evaluate(() => new Promise(done => rl.app.Remote.request('IdentityUpdate', done, { Id: '', Email: 'test@example.test', Name: 'Test' })));
	await page.evaluate(() => new Promise(done => rl.app.Remote.request('SystemFoldersUpdate', done, { trash: 'Trash' })));
	await page.evaluate(() => new Promise(done => rl.app.Remote.saveSettings(done, { listGrouped: 1 })));
	await page.reload({ waitUntil: 'domcontentloaded' });
	await page.waitForSelector('.groupLabel', { visible: true, timeout: 30000 });
	await dismiss();
	const labels = () => page.$$eval('.groupLabel', e => e.map(x => x.textContent).join());
	const counts = await page.$eval('.messageListPlace', list => [...list.children].reduce((all, e) => {
		e.matches('.groupLabel') ? all.push(0) : e.matches('.messageListItem') && all[all.length - 1]++;
		return all;
	}, []).join());
	// yesterday and 3 days old are too few, so they join the month
	const shown = await labels();
	check('today,this month' === shown && '1,5' === counts, `short date groups fold into a wider one: ${shown} (${counts})`);
	const oldest = await page.$$eval('.messageListItem time', times => times[times.length - 1].textContent);
	check(!/^\d{1,2}:\d\d/.test(oldest), `older rows show their date: ${oldest}`);
	const mark = name => page.evaluate(n => document.documentElement.getAttribute(n), name);
	check('inbox' === await mark('data-mail-folder'), 'the folder is marked');
	check('0' === await mark('data-mail-selection'), 'nothing is selected');
	check('A' === await page.$eval('.senderParent', e => e.dataset.mailInitial)
		&& /^[0-7]$/.test(await page.$eval('.senderParent', e => e.dataset.mailHue)), 'senders are marked');
	await page.click('.messageListItem .checkboxMessage');
	await sleep(300);
	check('1' === await mark('data-mail-selection'), 'checking a message is counted');
	await page.click('.messageListItem .checkboxMessage');
	await sleep(300);

	const rows = () => page.$$eval('.messageListItem', e => e.length);
	await Promise.all([sleep(3000), page.$$('.groupLabel').then(headers => headers[headers.length - 1].click())]);
	check(5 === await rows(), `a merged header searches its dates: ${await rows()} of 5, ${await page.evaluate(() => location.hash)}`);
	await page.evaluate(() => location.hash = '#/mailbox/INBOX');
	await sleep(2000);
	await page.click('.b-folders a[data-icon="\u{1F5D1}"]');
	await sleep(2000);
	check('trash' === await mark('data-mail-folder'), 'the trash folder is marked');
	await page.screenshot({ path: '/shots/trash.png' });
	await page.evaluate(() => location.hash = '#/mailbox/INBOX');
	await sleep(2000);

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
	const headers = await page.$$eval('.groupLabel', e => e.length);
	check(null === await mark('data-mail-folder') && !await page.$('[data-mail-initial]')
		&& 4 === headers, 'a theme asking for nothing gets no marks and daily groups');
	await page.$eval('#app-theme-style', (s, text) => s.textContent = text, css);
	await sleep(200);
	check('data-engine-density=compact' === await attributes(), 'the options come back with their theme');

	// an opened message survives reloads in the address and hides the list without a split
	await page.evaluate(() => location.hash = '#/mailbox/INBOX');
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
