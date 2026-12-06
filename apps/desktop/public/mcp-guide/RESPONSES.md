# How Game Access answers

Every tool answers **structured JSON** (and the same JSON as text).

## Success

```json
{ "ok": true, "status": "applied", "...": "tool specific data", "warnings": [], "next_steps": ["…"] }
```

- `ok: true` — the tool did what it says. `status` names exactly what happened (e.g. `created`, `updated`, `valid`).
- `warnings` — **it worked, but something is off** (a picture that does not exist, an element that was ignored). Read them and fix them.
- `next_steps` — what is sensible to do next.

## Failure

The call comes back marked as an error (`isError: true`) with:

```json
{ "ok": false, "error": { "code": "collection_not_found", "message": "There is no collection \"x\".", "hint": "Call collection_design_list to see the ids." } }
```

`code` is stable (safe to branch on); `message` says what went wrong; `hint` says how to fix it. **Nothing was changed** when a call fails.

## Error codes of the collection tools

| code | meaning | what to do |
|---|---|---|
| `bad_argument` | a required argument is missing or of the wrong type | read the tool's input schema |
| `collection_not_found` | no collection with that `id` | `collection_design_list` |
| `design_not_found` | no example or saved design with that name | `collection_design_list` |
| `design_invalid` | the JSON is not a valid design (not an object, wrong `format`, no `mosaic`…) | `game_access_guide` topic `collections`; try `collection_design_check` |
| `design_too_big` | a picture inside the design (a `data:` URL) is too large to keep | upload it with `collection_asset_upload` and use `asset:<file>` |
| `asset_too_big` | the picture is over 6 MB | shrink it |
| `asset_unsupported` | the file is not PNG, JPEG, WebP or GIF | convert it |
| `asset_failed` | the picture could not be read or saved | check `message` |
| `preview_unavailable` | pictures of the window need the desktop app | use the installed app |
| `app_not_ready` | the app is still opening | wait a few seconds and retry |
| `unknown_tool` | no such tool | `game_access_guide` topic `tools` |

Errors of other tools may come without a `code`: then `message` is all there is.
