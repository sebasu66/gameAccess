# Game Access — guide for an AI that has never seen it

## What this is

**Game Access** is a Windows desktop app: a player's **game library and catalog**. It shows the games installed on the PC
(and a catalog of games that can be downloaded), lets the player download, freeze/compress, uninstall and launch them,
and lets them organize their library into **collections**: custom pages in the *Play* section (for example "Racing
games" with a banner, side columns and a grid of games).

You are connected through MCP to the **running app**. Everything you do goes through the same code the app's buttons
use, and **the player sees the result on screen at once**. Talk to the player in their language; these tools speak English.

## Vocabulary

- **Game / app id** (`app_id`): a number (the Steam app id) that identifies a game in every tool.
- **Collection**: a page of the *Play* section with a name, a list of games and a *design* (its look). Identified by an `id` (a slug like `carreras-ia`).
- **Design**: one JSON document describing a collection page's look: a banner on top, two side columns and the grid of games, each frame with a background and layers (text, pictures, icons, smoke).
- **Picture reference**: how a design points to a picture: `gallery:<set>/<kind>/<name>` (built into the app) or `asset:<file>` (uploaded by you).
- **Mode / section**: the app's navigation: modes (Explore, Manage, Play, Settings…) with sections. Collections are sections of *Play*.

## Where to start

| You want to… | Do this |
|---|---|
| Explain a part of the app (parental control, Steam accounts, space…) | `game_access_guide` with `topic: "app"` |
| See what is on the player's screen | `app_screenshot` |
| Show the player the games you searched for | `catalog_search` with `show: true`, or `show_games` with your reasons |
| Delete AI suggestions the player no longer wants | `remove_suggestions` (the player confirms) |
| Design or restyle a collection page | `game_access_guide` with `topic: "collections"` (the full manual), then the `collection_*` tools |
| Know what a response or an error means | `game_access_guide` with `topic: "responses"` |
| See every tool | `game_access_guide` with `topic: "tools"` (also your client's tool list) |
| Look at the player's games | `library_list` |
| "How is my library?" / broken games | `library_health`, then `library_view_set` (`page: "manager"`, the matching `filter`) |
| "How much free space do I have?" | `storage_overview`, then `app_navigate` to `manage.space` |
| Compress a game and follow it | `freeze_game`, then `tasks_list` |
| Move a game to another disk | `storage_overview` (disks), `move_game`, then `tasks_list` |
| Go to a page, or ask where the player is | `app_navigate`, `app_where` |
| Change how the library is shown | `library_view_set` (and `appearance_*` for colours) |

Games you suggest or show must be available today (released or in early access). `suggest_games` and `show_games` take a
`language` (`es`, `en`); call once per language to offer both.

## Show, don't only tell

When the player asks about something that has a page, take them there with `app_navigate` (or `library_view_set`) and
answer with what is on it.

## Rules of good behaviour

1. **Read before you write.** Use the list/get tools first; do not guess ids, names or app ids.
2. **Say what you will do** before anything that changes or deletes something of the player's. Tools that delete or take a lot of room ask the player to confirm in the app; if they refuse you get an error: tell the player, do not retry silently.
3. **Look at the result.** For visual work use `collection_preview` and judge the picture; iterate.
4. **Read every response.** Each answer says if it worked (`ok`) and what happened (`status`); warnings are not errors but mean something is off.
5. You are on the player's PC: never ask for or write secrets, and never claim a change was made unless the answer says so.
