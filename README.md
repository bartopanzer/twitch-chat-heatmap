# Twitch VOD ChatMap

See the most active moments of a Twitch VOD at a glance. ChatMap draws a chat activity heatmap under the video seek bar and can export the chat as a plain-text log.

Made for streamers, channel staff and viewers who want to find key moments, review a VOD's chat or look back at their own messages.

[![Install from Greasy Fork](https://img.shields.io/badge/Install-Greasy%20Fork-670000)](https://greasyfork.org/it/scripts/603809-twitch-vod-chatmap)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](#credits-and-license)

## ✨ Features

- Chat heatmap under the seek bar: the busier the chat, the stronger the color.
- Hover to see the message count of each minute.
- Load the whole VOD or only a time range; ranges loaded later are added to your saved progress.
- Load, pause, resume and reset at any time.
- Progress saved locally, so you can continue later on the same VOD.
- Optional TXT export of the chat, with relative timestamps and VOD details.
- Minimal terminal-style panel inside the chat, in English or in your browser language.

## 🎯 Use cases

- **Streamers:** find clip-worthy moments and see how chat reacted.
- **Moderators and staff:** go back to a point of a VOD and read what happened in chat.
- **Viewers:** find your own messages by searching the exported file.
- **Analysis:** keep a local record of a VOD's chat.

## 📦 Installation

1. Install a userscript manager such as [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
2. Install the script from [Greasy Fork](https://greasyfork.org/it/scripts/603809-twitch-vod-chatmap).
3. Open any Twitch VOD (`twitch.tv/videos/...`).

## 📋 How to use

1. Open a Twitch VOD and start playback if needed.
2. Keep `export` on `no` for the heatmap only, or select `yes` before loading to also save chat text.
3. Optionally set the time range to load (default: the whole VOD), then click `[load]`. You can pause and resume whenever you want.
4. Click `[export]` to download the TXT file.

### Panel controls

| Control | What it does |
| --- | --- |
| `range` | Start and end time to load. Empty end means the end of the VOD. Accepts `HH:MM:SS`, `MM:SS` or seconds. |
| `export` | `yes` saves usernames and message text while loading. `no` (default) counts messages only. |
| `[load]` / `[resume]` | Starts or continues loading the selected range. |
| `[pause]` | Stops loading; progress is kept. |
| `[export]` | Downloads the saved chat as a TXT file. |
| `[reset]` | Deletes all local data of the current VOD. |
| `language` | Appears when your browser language is supported: Italian, Spanish, French, German or Portuguese. |
| `info` | Support links and a diagnostic summary you can copy for bug reports. |

Click the panel title to collapse or expand it.

## 📝 Chat export

Export is off by default. Enable it before loading: messages counted without saving text cannot be recovered later. The file lists messages in time order:

```text
[00:12:34] username: message
```

Emotes appear as their text name. To find messages from a user or a word, open the file in a text editor and search.

## 🔒 Privacy

- Requests go only to Twitch. No external servers, no analytics.
- Session headers stay in memory and are never saved or exported.
- Progress is stored in your browser; usernames and message text only when export is on. `[reset]` deletes the data of the current VOD.

## ⚠️ Limitations

Twitch may reject requests or return incomplete chat, and may change its internals at any time. 100% means all intervals were traversed according to Twitch's responses, not that every message was verified. Exports can be partial.

## 🙏 Support

If you find it useful, please rate the script on [Greasy Fork](https://greasyfork.org/it/scripts/603809-twitch-vod-chatmap). Bugs and ideas are welcome in the [GitHub issues](https://github.com/bartopanzer/twitch-chat-heatmap/issues).

## Credits and license

Adaptation by bartopanzer, based on TwitchVODEnhancer (2026) and sooqua's TwitchVODEnhancer. Released under the MIT license; the original copyright notices are preserved.

Unofficial and not affiliated with Twitch.
