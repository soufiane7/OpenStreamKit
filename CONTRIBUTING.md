# Contributing

Small, focused changes are welcome. For a new platform integration, describe the expected event format and privacy implications in an issue before implementing it.

1. Fork the repository and create a branch.
2. Start the studio with `npm start`. The app only needs Node.js 20 or later.
3. Add tests for changes to the draw rules or API. Run `npm test`.
4. Include the observed behavior and how you tested it in your pull request. Use fictional usernames in examples. Remove chat logs, tokens and personal details from reports.

## Project layout

| File | Purpose |
| --- | --- |
| `studio.js` | Round state, validation, timing and draws |
| `server.js` | Local HTTP routes and request checks |
| `public/app.js` | Studio controls and CSV export |
| `public/screen.js` | Shared renderer for the preview and OBS |
| `public/translations.js` | English, French and Arabic text |
| `examples/chat.py` | Example bot client using the Python standard library |

## Manual checks

Open the studio and overlay side by side. Try a manual round and a timed round. Enter a duplicate, remove a name, draw twice and export the CSV. Check that the overlay never exposes the participant list. Test Arabic right-to-left layout, long titles and narrow screens. Verify that hiding the overlay and applying changes removes it from the second window.
