# snappymail-themes-engine

A [SnappyMail](https://github.com/the-djmaze/snappymail) plugin for what a theme
cannot do, because a theme is only CSS.

It adds layout buttons (no split, vertical split, horizontal split) to the
account menu, above the light and dark ones. Pressing one saves the setting and
reloads the page. Phones always show one pane, so they are hidden there. It works
with any theme.

![account menu](docs/menu.png)

## Options a theme can declare

A theme lists its options and their values in its CSS. The first value is the
default.

```css
:root {
	--engine-options: "density accent";
	--engine-option-density: "comfortable compact";
	--engine-option-accent: "blue green violet";
}

html[data-engine-density="compact"] .messageListItem { padding: 2px 0; }
html[data-engine-accent="green"] { --accent: #2e7d32; }
```

The plugin shows a row of buttons for each in the account menu and sets
`data-engine-<name>="<value>"` on `<html>`. The choice is kept per theme in the
browser. Names and values are `a-z`, `0-9` and `-`, starting with a letter.

## Marks and date grouping

A theme that asks for nothing gets nothing. It asks in the same CSS:

```css
:root {
	--engine-marks: "folder selection sender";
	--engine-group-min: "3";
}
```

| mark | what appears | where |
|---|---|---|
| `folder` | `data-mail-folder="inbox"`, `sent`, `drafts`, `junk`, `trash`, `archive` or `other` | `<html>` |
| `selection` | `data-mail-selection="0"` and up: the messages the toolbar buttons would act on | `<html>` |
| `sender` | `data-mail-initial="A"` and `data-mail-hue="0"` to `"7"` | each `.senderParent` |

With `--engine-group-min` set, the date headers of a list grouped by SnappyMail
become today, yesterday, this week, this month, this year and earlier years.
Today always stands alone. Another recent group with fewer messages than the
number joins the next wider one. Clicking a header searches its dates. It counts
the messages on the page shown.

Both are read after the theme's options are applied, so an option can switch them:

```css
html[data-engine-grouping="daily"] { --engine-group-min: "0"; }
```

## What can change what

| | can change |
|---|---|
| a theme | how SnappyMail looks: CSS, images, fonts |
| this plugin | the Layout setting, `data-engine-*` attributes, and its own keys in the browser's storage |

- A theme cannot run code. snappy-plugin-manager installs only static files from
  a theme package, and this plugin reads nothing from a theme but the names and
  values above. A theme installed by hand is not checked.
- The plugin adds no server actions; its PHP only loads its script.
- CSS itself can still hide or relabel things.
- SnappyMail's content security policy keeps CSS from loading images from other
  hosts as long as `use_local_proxy_for_external_images` in the `[labs]` section
  of `application.ini` is on (the default). Turning it off, adding hosts in
  `content_security_policy` or enabling debug mode loosens this.

## Install

With [snappy-plugin-manager](https://github.com/non7top/snappy-plugin-manager):
add `https://github.com/non7top/snappymail-themes-engine` to its repositories,
press "Check for updates" and install.

By hand: unpack `themes-engine-X.Y.Z.tgz` from the
[latest release](https://github.com/non7top/snappymail-themes-engine/releases/latest)
into `data/_data_/_default_/plugins/`.

Then enable it in the admin panel under Extensions.

## Verify a release

```
gh attestation verify themes-engine-X.Y.Z.tgz --repo non7top/snappymail-themes-engine
```

```
cosign verify-blob --bundle themes-engine-X.Y.Z.tgz.cosign.bundle \
  --certificate-identity-regexp '^https://github\.com/non7top/snappymail-themes-engine/\.github/workflows/release\.yml@.+$' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com themes-engine-X.Y.Z.tgz
```

## Development

```
make test
make lint
```

Both run in containers. The test installs the packaged plugin into SnappyMail
3.3.3, switches the layout from the menu and leaves screenshots in
`/tmp/snappymail-themes-engine-test/shots`.

## License

Apache License 2.0; see [LICENSE](LICENSE) and [NOTICE](NOTICE).
