// A theme only declares options in CSS; this file is the whole of what acts on them.
(() => {
	const
		root = document.documentElement,
		prefix = 'data-engine-',
		safe = /^[a-z][a-z0-9-]{0,31}$/,
		label = word => word[0].toUpperCase() + word.slice(1).replace(/-/g, ' '),
		words = property => getComputedStyle(root).getPropertyValue(property).trim()
			.replace(/^(["'])(.*)\1$/, '$2').split(/\s+/).filter(word => safe.test(word)),
		themeName = () => document.getElementById('app-theme-style')?.dataset.name || '',
		key = name => `themes-engine/${themeName()}/${name}`;

	const themeOptions = () => words('--engine-options').map(name => {
		const values = words('--engine-option-' + name);
		let value = null;
		try {
			value = localStorage.getItem(key(name));
		} catch (e) {
			console.warn(e);
		}
		return { name, values, value: values.includes(value) ? value : values[0] };
	}).filter(option => 1 < option.values.length);

	const apply = () => {
		[...root.attributes].forEach(attr => attr.name.startsWith(prefix) && root.removeAttribute(attr.name));
		const options = themeOptions();
		options.forEach(option => root.setAttribute(prefix + option.name, option.value));
		return options;
	};

	const newSelect = (className, title, choices, current) => {
		const select = document.createElement('select');
		select.className = className;
		select.style.cssText = 'width:100%;margin:2px 0';
		select.title = title;
		select.setAttribute('aria-label', title);
		choices.forEach(([value, text]) => select.add(new Option(text, value, value === current, value === current)));
		return select;
	};

	const layoutSelect = () => {
		const
			current = String(rl.settings.get('Layout')),
			select = newSelect('layout-select', rl.i18n('SETTINGS_GENERAL/LAYOUT', null, 'Layout'), [
				['0', rl.i18n('SETTINGS_GENERAL/LAYOUT_NO_SPLIT')],
				['1', rl.i18n('SETTINGS_GENERAL/LAYOUT_VERTICAL_SPLIT')],
				['2', rl.i18n('SETTINGS_GENERAL/LAYOUT_HORIZONTAL_SPLIT')]
			], current);
		// phones always show one pane
		select.classList.add('hide-mobile');
		select.addEventListener('change', () => {
			select.disabled = true;
			rl.app.Remote.saveSettings(error => {
				if (error) {
					select.value = current;
					select.disabled = false;
				} else {
					// the running app keeps the old layout in its own store
					location.reload();
				}
			}, { Layout: Number(select.value) });
		});
		return select;
	};

	const optionSelect = ({ name, values, value }) => {
		const select = newSelect('engine-option', label(name), values.map(v => [v, `${label(name)}: ${label(v)}`]), value);
		select.addEventListener('change', () => {
			try {
				localStorage.setItem(key(name), select.value);
			} catch (e) {
				console.warn(e);
			}
			root.setAttribute(prefix + name, select.value);
		});
		return select;
	};

	addEventListener('rl-view-model', event => {
		const view = event.detail;
		if ('SystemDropDown' !== view.viewModelTemplateID) {
			return;
		}
		const toggle = view.viewModelDom.querySelector('.color-scheme-toggle');
		if (!toggle) {
			return;
		}
		const item = document.createElement('li');
		item.className = 'dividerbar themes-engine';
		item.setAttribute('role', 'presentation');
		item.style.cssText = 'display:flex;flex-direction:column;padding:6px 8px';
		// a click would close the menu before the list opens
		item.addEventListener('click', e => e.stopPropagation());

		const render = () => item.replaceChildren(layoutSelect(), ...apply().map(optionSelect));
		render();
		toggle.before(item);

		// SnappyMail rewrites this element when the theme is changed
		const style = document.getElementById('app-theme-style');
		style && new MutationObserver(render).observe(style, { childList: true, characterData: true, subtree: true });
	});
})();
