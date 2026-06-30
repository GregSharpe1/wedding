---
description: Sync deduped production RSVP song requests from D1 into the private Spotify playlist The Sharpes Wedding Requests 2027.
agent: build
---

Use the `spotify-playlist-sync` skill for this task.

Sync the production RSVP song requests into Spotify with these rules:

- Export requests by running `npm run export:song-requests`.
- Use only the deduped exported requests.
- Target only the production D1 database.
- Find or create the private playlist `The Sharpes Wedding Requests 2027`.
- Auto-add only clear Spotify matches.
- Ask the user for confirmation only when a request is ambiguous.
- Skip unmatched requests instead of guessing.
- If possible, avoid adding tracks already present in the playlist.
- End by reporting added tracks, skipped duplicates, ambiguous requests, and unmatched requests.
