---
name: spotify-playlist-sync
description: Use when syncing RSVP song requests from the production Cloudflare D1 database into Spotify, creating or updating the private playlist "The Sharpes Wedding Requests 2027", or resolving ambiguous Spotify matches.
---

# Spotify Playlist Sync

Use this skill for the wedding RSVP song-request sync workflow.

## Use When

- The user wants to pull song requests from D1 and add them to Spotify.
- The task is about the playlist `The Sharpes Wedding Requests 2027`.
- The task involves the `spotify` MCP server plus the production RSVP database.

## Do Not Use When

- The task is only about the RSVP site UI.
- The task is only about changing RSVP schema or submission validation.
- The task is only about music playback on the website.

## Preconditions

- The `spotify` MCP server must be configured and available in opencode.
- The environment variables `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, and `SPOTIFY_REDIRECT_URI` must be set before opencode starts.
- After changing `opencode.json`, the user must restart opencode before the MCP server is available.

## Production Source Of Truth

- Database: `thesharpes-wedding-rsvps`
- Wrangler config: `wrangler.production.toml`
- Export script: `npm run export:song-requests`

## Workflow

1. Run `npm run export:song-requests` to export deduped production RSVP song requests as JSON.
2. Read the JSON and use its `requests` array as the only source of truth for the sync, except for explicit ignore rules below.
3. Find a playlist named `The Sharpes Wedding Requests 2027` in the current Spotify account.
4. If it does not exist, create it as a private playlist.
5. If possible, read the playlist's existing tracks first and avoid adding duplicates that are already present.
6. For each exported request, search Spotify for the best track match.
7. Auto-add only clear matches.
8. If a request is ambiguous, stop and ask the user which result to use or whether to skip it.
9. Skip unmatched requests rather than guessing.
10. Report the final sync result with added, ambiguous, unmatched, and skipped items.

## Match Policy

- Treat an exact or obviously dominant result as a clear match.
- Treat short, generic, remix-heavy, live-version-heavy, or multi-artist collisions as ambiguous.
- Prefer the original studio track when the request is vague and one canonical version clearly dominates the result set.
- Never silently guess when two or more results are materially plausible.

## Reporting

Always include:

- Playlist ID or URL used
- Number of deduped requests processed
- Tracks added
- Requests skipped because the track was already in the playlist
- Ambiguous requests that needed review
- Unmatched requests

## Guardrails

- Production only for this workflow unless the user explicitly asks to change it.
- Do not modify RSVP data in D1.
- Do not add tracks for blank or whitespace-only requests.
- Do not add multiple copies of the same RSVP request just because it appeared in multiple rows.
- Ignore requests tied to production `invite_id = 12`. Do not add or re-add those requests to the playlist even if they appear in the production export.
