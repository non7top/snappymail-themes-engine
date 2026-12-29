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

	// the markup of the light/dark buttons, so a theme styles these the same way
	const buttonRow = (className, title, choices, current, choose) => {
		const row = document.createElement('div');
		row.className = className;
		row.style.cssText = 'display:flex;gap:4px';
		row.setAttribute('role', 'group');
		row.setAttribute('aria-label', title);
		const buttons = choices.map(([value, text, icon]) => {
			const button = document.createElement('button');
			button.type = 'button';
			button.tabIndex = -1;
			button.dataset.value = value;
			button.style.flex = '1';
			button.title = text;
			button.setAttribute('aria-label', text);
			if (icon) {
				button.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
					+ ' stroke-width="2" style="vertical-align:middle"><rect x="3" y="4" width="18" height="16" rx="2"/>'
					+ icon + '</svg>';
			} else {
				button.textContent = text;
			}
			button.addEventListener('click', () => value !== current && choose(value, mark, row));
			return button;
		});
		const mark = value => {
			current = value;
			buttons.forEach(button => {
				const active = button.dataset.value === value;
				button.classList.toggle('active', active);
				button.setAttribute('aria-pressed', active);
			});
		};
		mark(current);
		row.append(...buttons);
		return row;
	};

	const layoutRow = () => {
		const row = buttonRow('layout-toggle', rl.i18n('SETTINGS_GENERAL/LAYOUT', null, 'Layout'), [
			['0', rl.i18n('SETTINGS_GENERAL/LAYOUT_NO_SPLIT'), ' '],
			['1', rl.i18n('SETTINGS_GENERAL/LAYOUT_VERTICAL_SPLIT'), '<path d="M10 4v16"/>'],
			['2', rl.i18n('SETTINGS_GENERAL/LAYOUT_HORIZONTAL_SPLIT'), '<path d="M3 11h18"/>']
		], String(rl.settings.get('Layout')), (value, mark, group) => {
			group.querySelectorAll('button').forEach(button => button.disabled = true);
			rl.app.Remote.saveSettings(error => {
				if (error) {
					group.querySelectorAll('button').forEach(button => button.disabled = false);
				} else {
					// the running app keeps the old layout in its own store
					location.reload();
				}
			}, { Layout: Number(value) });
		});
		// phones always show one pane; the wrapper, as a theme may set display on the row itself
		const wrap = document.createElement('section');
		wrap.className = 'hide-mobile';
		wrap.append(row);
		return wrap;
	};

	const optionRow = ({ name, values, value }) => {
		const row = buttonRow('engine-option', label(name), values.map(v => [v, label(v)]), value, (chosen, mark) => {
			try {
				localStorage.setItem(key(name), chosen);
			} catch (e) {
				console.warn(e);
			}
			root.setAttribute(prefix + name, chosen);
			mark(chosen);
		});
		row.dataset.option = name;
		return row;
	};

	addEventListener('rl-view-model', event => {
		const view = event.detail;
		if ('SystemDropDown' !== view.viewModelTemplateID) {
			return;
		}
		// themes without light and dark have no toggle: then go above Logout, the last entry
		const anchor = view.viewModelDom.querySelector('.color-scheme-toggle')
			|| view.viewModelDom.querySelector('menu > li:last-of-type');
		if (!anchor) {
			return;
		}
		const item = document.createElement('li');
		item.className = 'dividerbar color-scheme-toggle themes-engine';
		item.setAttribute('role', 'presentation');
		item.style.cssText = 'display:flex;flex-direction:column;gap:4px';
		// a click would close the menu
		item.addEventListener('click', e => e.stopPropagation());

		const render = () => item.replaceChildren(layoutRow(), ...apply().map(optionRow));
		render();
		anchor.before(item);

		// SnappyMail rewrites this element when the theme is changed
		const style = document.getElementById('app-theme-style');
		style && new MutationObserver(render).observe(style, { childList: true, characterData: true, subtree: true });
	});
})();
