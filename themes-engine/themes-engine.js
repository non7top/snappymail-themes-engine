// A theme only declares what it wants in CSS; this file is the whole of what acts on it.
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
		refresh();
		return options;
	};

	// read after the option attributes are set, so an option can switch any of this
	let groupMin, marks = [], queued = false;
	const refresh = () => {
		marks = words('--engine-marks');
		const min = parseInt(getComputedStyle(root).getPropertyValue('--engine-group-min').replace(/["']/g, ''), 10);
		groupMin?.(1 < min && min <= 50 ? min : 0);
		schedule();
	};

	const
		folderIcons = { '\u{1F4E5}': 'inbox', '\u{1F4E7}': 'sent', '\u{1F5CE}': 'drafts', '\u26A0': 'junk',
			'\u{1F5D1}': 'trash', '\u{1F5C4}': 'archive' },
		setMark = (element, name, value) => {
			if (null == value) {
				element.removeAttribute(name);
			} else if (element.getAttribute(name) !== String(value)) {
				element.setAttribute(name, value);
			}
		},
		paint = () => {
			queued = false;
			const folder = document.querySelector('.b-folders a.selected'),
				checked = document.querySelectorAll('.messageListItem.checked').length;
			setMark(root, 'data-mail-folder', marks.includes('folder') && folder
				? folderIcons[folder.dataset.icon] || 'other' : null);
			// how many messages the toolbar buttons would act on
			setMark(root, 'data-mail-selection', marks.includes('selection')
				? checked || (document.querySelector('.messageListItem.selected') ? 1 : 0) : null);
			document.querySelectorAll('.messageListItem .senderParent').forEach(sender => {
				const on = marks.includes('sender'),
					initial = on ? sender.textContent.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() : null,
					hue = on ? [...sender.title].reduce((sum, c) => (sum * 31 + c.codePointAt(0)) % 9973, 0) % 8 : null;
				setMark(sender, 'data-mail-initial', initial);
				setMark(sender, 'data-mail-hue', hue);
			});
		},
		schedule = () => {
			if (!queued) {
				queued = true;
				requestAnimationFrame(paint);
			}
		};

	// widest last; a short one folds into the next, except today
	const
		day = (date, offset = 0) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset),
		iso = date => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-'),
		bucket = (date, now) => {
			const age = Math.round((day(now) - day(date)) / 864e5), year = date.getFullYear();
			if (1 > age) {
				return { rank: 4, unit: 'day', from: day(now), to: day(now) };
			}
			if (2 > age) {
				return { rank: 3, unit: 'day', ago: -1, from: day(now, -1), to: day(now, -1) };
			}
			if (7 > age) {
				return { rank: 2, unit: 'week', from: day(now, -6), to: day(now, -2) };
			}
			if (30 > age) {
				return { rank: 1, unit: 'month', from: day(now, -29), to: day(now, -7) };
			}
			return year === now.getFullYear()
				? { rank: 0, unit: 'year', from: new Date(year, 0, 1), to: day(now, -30) }
				// earlier years stand alone, a label must not claim another year's mail
				: { rank: year - now.getFullYear(), from: new Date(year, 0, 1), to: new Date(year, 11, 31) };
		},
		regroup = (messages, min) => {
			const now = new Date(), buckets = new Map(), target = new Map();
			messages.forEach(msg => {
				const found = bucket(new Date(msg.dateTimestamp() * 1000), now);
				buckets.has(found.rank) || buckets.set(found.rank, { ...found, count: 0 });
				buckets.get(found.rank).count++;
			});
			let carried = [];
			[...buckets.values()].sort((a, b) => b.rank - a.rank).forEach(b => {
				const count = carried.reduce((sum, c) => sum + c.count, b.count);
				if (0 < b.rank && 4 > b.rank && count < min && [...buckets.keys()].some(rank => 0 <= rank && rank < b.rank)) {
					carried.push(b);
					return;
				}
				// an earlier year never takes newer mail
				const merged = 0 > b.rank ? [b] : [...carried, b];
				const group = {
					...b,
					from: new Date(Math.min(...merged.map(m => m.from))),
					to: new Date(Math.max(...merged.map(m => m.to)))
				};
				merged.forEach(m => target.set(m.rank, group));
				carried = [];
			});

			const
				rtf = new Intl.RelativeTimeFormat(root.lang || undefined, { numeric: 'auto' }),
				list = [];
			let current;
			messages.forEach(msg => {
				const group = target.get(bucket(new Date(msg.dateTimestamp() * 1000), now).rank);
				if (current?.group !== group) {
					const from = iso(group.from), to = iso(group.to);
					current = {
						group,
						id: from,
						label: group.unit ? rtf.format(group.ago || 0, group.unit) : String(group.from.getFullYear()),
						// by sent date, as the list is; "before" excludes its day
						search: from === to ? 'senton=' + from : `sentsince=${from}&sentbefore=${iso(day(group.to, 1))}`,
						messages: []
					};
					list.push(current);
				}
				current.messages.push(msg);
			});
			return list;
		};

	addEventListener('rl-view-model.create', event => {
		const view = event.detail;
		if ('MailMessageList' !== view.viewModelTemplateID || !view.groupedList) {
			return;
		}
		const daily = view.groupedList;
		groupMin = ko.observable(0);
		view.groupedList = ko.computed(() => {
			const groups = daily(), min = groupMin();
			// ids are yyyymmdd when grouped by date; grouping by sender stays as it is
			return min && groups.every(group => /^\d{8}$/.test(group.id))
				? regroup(groups.flatMap(group => group.messages), min)
				: groups;
		});
		// a merged header no longer gives the day, so each row must
		const format = view.timeFormat;
		view.timeFormat = ko.computed(() => groupMin() ? 'AUTO' : format());
		apply();
		new MutationObserver(schedule).observe(document.body,
			{ childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'title'] });
	});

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
			refresh();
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
