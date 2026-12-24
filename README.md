<img src="public/logo.svg" width="54" alt="">

# OpenStreamKit

Run a live giveaway from your own computer. Collect names, close entries and reveal each winner on a transparent OBS overlay. The studio and overlay share a local Node.js server, so you can keep the controls off stream.

[العربية](#العربية) · [Français](#français) · [Chat input](#chat-input) · [Contributing](CONTRIBUTING.md)

## Quick start

Use Node.js 20 or newer and a recent desktop browser. There are no dependencies to install.

```sh
git clone https://github.com/soufiane7/OpenStreamKit.git
cd OpenStreamKit
npm start
```

You can also [download the source ZIP](https://github.com/soufiane7/OpenStreamKit/archive/refs/heads/main.zip), unzip it and run `node server.js` from the folder containing that file.

1. Open the [studio](http://127.0.0.1:4178/) on the same computer. Choose a language, a title, a keyword and a time limit. Select **No timer** for manual control.
2. In OBS, add a **Browser** source. Paste the address from **Copy OBS URL** and set the source to 1920 × 1080. Keep the local server running.
3. Click **Open entries**. Paste usernames, one per line or separated by commas, and click **Add names**. Try three names in a practice round before going live.
4. Click **Close entries** or wait for the timer to expire. Click **Draw a winner**. You can draw more names from the remaining pool.
5. Click **Export CSV** before starting a new round or stopping the server. The file contains the draw order, usernames and UTC timestamps.

The purple background only appears in the preview. The [overlay](http://127.0.0.1:4178/overlay) itself is transparent. Use **Apply changes** to send adjustments to OBS. The language and overlay settings apply to the whole session. The title stays in the language you type.

## Chat input

Manual entry works on its own. For automatic entries, connect a bot you already run on this computer. Version 0.1.0 includes a local HTTP endpoint and a [Python example](examples/chat.py). There is no built-in Kick, YouTube or Twitch login.

Open a round, select **Connect chat**, then **Copy session token**. Run the example with Python 3 and paste the token when prompted.

```sh
python3 examples/chat.py viewer_01 '!join'
```

On Windows, use `py examples/chat.py viewer_01 "!join"`. Replace the keyword if you changed it. The example also accepts the token via the `OPENSTREAMKIT_TOKEN` environment variable. Keep the token out of chat, source control and screenshots.

To integrate a bot, forward each message from its event handler. Use the authenticated account handle as the username.

```http
POST /api/chat HTTP/1.1
Host: 127.0.0.1:4178
Content-Type: application/json
Authorization: Bearer <session-token>

{"user":"viewer_01","message":"!join"}
```

| Result | Meaning |
| --- | --- |
| 200 with `{"added":1,"duplicates":0}` | The viewer entered the draw. |
| 200 with `{"added":0,"duplicates":1}` | The viewer already entered. |
| 200 with both counts at zero | The message did not match the keyword. |
| 400 | Check the error code for a closed round, invalid input or a full list. |
| 401 | Copy the current session token. It changes on each server start. |

Only a whole message matching the keyword enters the round. Capitalization and surrounding spaces do not matter. Chat statistics count the messages forwarded to this endpoint during open entries. Forward every message if you want a count of all chatters. Messages themselves are discarded.

## How the draw works

- Names may contain 1–32 Unicode letters, numbers, underscores, dots and hyphens. Use a letter, number or underscore first. A leading @ is optional.
- Matching normalizes Unicode and compares lowercase names. This prevents duplicate handles within a round. The tool cannot verify account ownership or detect people with multiple accounts.
- The server uses Node’s `crypto.randomInt` to choose a position in the remaining list. Winners are removed before the next draw. Closing entries freezes the list.
- The studio shows the latest 100 remaining names and the full winner history. Each round accepts up to 5,000 distinct entries. The chat counter tracks up to 50,000 distinct names.
- The overlay polls twice a second. It receives the latest winner, total and presentation settings. The full participant list stays in the studio.

## Local operation

The server only listens on `127.0.0.1`. Use the printed URL, including the numeric address. To change ports, set the `PORT` environment variable for the server and any bot. For example, on macOS or Linux run `PORT=5000 npm start`.

Use a trusted computer and keep the server local. Other programs on the same machine can access the studio. Do not publish the server through a tunnel or reverse proxy. Use the overlay as your browser source and keep the studio private.

Reloading a tab preserves the current round. Stopping the server erases the session, including settings. **New round** clears entries, results and statistics while keeping presentation settings. Export winners first.

## العربية

شغّل الأمر `node server.js` من داخل مجلد المشروع، ثم افتح [لوحة التحكم](http://127.0.0.1:4178/) واختر العربية. انسخ رابط OBS وأضفه كمصدر متصفح بمقاس 1920 × 1080. افتح التسجيل وأدخل أسماء المشاركين يدويًا أو اربط بوت الدردشة المحلي. أغلق التسجيل ثم اسحب اسم الفائز. صدّر النتائج قبل بدء جولة جديدة أو إيقاف الخادم.

## Français

Lancez `node server.js` dans le dossier du projet, puis ouvrez le [studio](http://127.0.0.1:4178/) et choisissez le français. Ajoutez le lien OBS comme source Navigateur en 1920 × 1080. Ouvrez les inscriptions et collez les pseudos ou connectez un bot local. Fermez les inscriptions, effectuez le tirage et exportez les résultats avant de changer de manche ou de couper le serveur.

## Development

Run `npm test` for the server, draw and localization tests. See [CONTRIBUTING.md](CONTRIBUTING.md) for the manual browser checks.

Released under the [MIT license](LICENSE).
