# ChatMap for Twitch VODs

**ChatMap for Twitch VODs** is a userscript that draws a **chat activity heatmap** under the seek bar of Twitch VODs, so you can find the key moments at a glance. It counts messages per minute, saves your progress locally and, if you want, exports the chat to a TXT file.

Useful for streamers, staff and moderators, and anyone who wants to analyze a VOD's chat or find their own messages.

## Features

- Heatmap of messages per minute under the seek bar, with a tooltip on hover.
- Load the whole VOD or just a **time range** (`HH:MM:SS`, `MM:SS` or seconds). Ranges loaded later are added to the progress already saved.
- **Pause and resume**: progress is kept and loading continues from where it stopped.
- **Periodic saves** every few thousand messages, with a short pause so Twitch is not overloaded.
- **More stable resume**: when you resume, each unfinished interval restarts a few seconds before where it stopped, using a fresh request instead of the old cursor. Duplicates are ignored.
- **Time-based fallback**: if Twitch rejects a page cursor, the interval continues second by second instead of getting stuck.
- **TXT chat export** (optional, off by default).
- Terminal-style panel in English; the browser language can be enabled from the panel (Italian, Spanish, French, German, Portuguese).
- Full reset of a VOD's local data with `[reset]`.

## Installation

1. Install a userscript manager, such as [Tampermonkey](https://www.tampermonkey.net/) or Violentmonkey.
2. Install the script from [Greasy Fork](https://greasyfork.org/it/scripts/603809-twitch-vod-chatmap), or open the [`twitch-vod-chatmap.user.js`](https://raw.githubusercontent.com/bartopanzer/twitch-chat-heatmap/main/twitch-vod-chatmap.user.js) file in this repository and confirm the installation.
3. Open a VOD on `twitch.tv/videos/...`: the panel appears in the lower part of the chat.

## Usage

| Control | What it does |
| --- | --- |
| `[load]` / `[resume]` | Starts or resumes loading |
| `[pause]` | Pauses and saves |
| `[export]` | Downloads the chat as a TXT file |
| `[reset]` | Deletes the VOD's local data (asks for confirmation; unavailable while loading) |
| `range` | Start and end of the range. Empty end = until the end of the VOD |
| `export: yes / no` | Also saves the chat text while loading |

To export the text, set `export: yes` **before** a fresh scan: messages already counted cannot be rebuilt from their IDs alone.

## Privacy

- Requests go only to Twitch's GraphQL endpoint. No external servers, no remote libraries.
- Session headers are kept in memory only and are never written to the local database, exports or the info panel.
- Progress and message IDs are stored in IndexedDB in your browser. If you enable export, chat text and usernames are stored too.
- Turning export off stops collecting new text but does not erase text already saved; use `[reset]` for that.
- Browser storage is tied to the site and is not an encrypted vault.
- The panel's animated background is drawn by the script itself, with no images or network files; it is disabled when the browser asks for reduced motion.

## Limitations

- Twitch may reject requests, so complete retrieval is not guaranteed.
- 100% means the intervals were traversed according to the responses received, not an independent audit of the chat or the exported text.
- With the time-based fallback, a single second holding more messages than fit in one page may be partial. In that case the `info` section shows a note next to the message count.
- The export can be partial if the scan is partial.
- Unofficial and not affiliated with Twitch.

## Reporting problems

Open an [issue on GitHub](https://github.com/bartopanzer/twitch-chat-heatmap/issues) or post on Greasy Fork. In the panel, under `info`, the `copy` button copies a technical summary (version, intervals, last error) to attach to your report. It does not contain session headers.

## License

MIT.

## Changelog

### 0.21.0
- More stable resume: restarts with a fresh request a few seconds before the stopping point.
- Periodic saves and a short pause every few thousand messages.
- Time-based fallback when Twitch rejects the page cursor: no more blocked intervals.
- `[reset]` zeroes the counters and heatmap immediately and deletes the local data.
- New panel look: title, bordered buttons, faint animated background, colors in the info section.
