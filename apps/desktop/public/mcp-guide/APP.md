# Every part of Game Access, to explain it to the player

Use this when the player asks what something is or how to do it. Explain it in their language and in plain words, and
**take them there** with `app_navigate` so they see it. `app_screenshot` shows you what they are looking at. Do not
describe a button you have not seen: look first.

## Where everything is

| Part | What it is for | Page (`app_navigate`) |
|---|---|---|
| Play | The player's installed games: grid, decks by genre, hive, and their own collections | `play.all`, `play.decks`, `play.hive`, `play.collection` |
| Explore › Catalog | The store: search and filters, a game's page with video, reviews and Download | `explore.catalog` |
| Explore › New games | What is new in the catalog and ready to download | `explore.newGames` |
| Explore › Taste profile | What the player likes and does not like | `explore.tasteProfile` |
| Explore › Smart search | Where a search you made is shown to the player (`show_games`, `catalog_search` with `show`) | `explore.smartSearch` |
| Explore › AI suggestions | Long reports on games you recommend (`suggest_games`) | `explore.aiSuggestions` |
| Manage › Library Manager | Every game with its state, size and problems; linked accounts | `manage.inventory` (tabs `games`, `accounts`) |
| Manage › Downloads | What is downloading, queued and finished | `manage.downloads` |
| Manage › Space | Disks, compressing and moving games | `manage.space` |
| Settings › General | Games and downloads folders, Steam, AI, AI control (this connection), options | `settings.general` |
| Settings › Appearance | Style, colours and type | `settings.appearance` |
| Settings › Parental control | Content filter, the parent's key and Kid mode | `settings.parental` |
| Settings › Plugins | Download sources | `settings.plugins` |
| Game Access | News, support, the plan and the account | `gameAccess.news`, `gameAccess.support`, `gameAccess.subscription` |

**Big Picture** (F11, or the controller's menu button to leave) is the library full screen for a controller. You cannot
navigate while it is on.

## Plans

BASIC is free, with limited features. **PLUS** is the complete app: parental control and AI control are part of it.
`plan_status` says which one the player has.

## Parental control (needs PLUS)

Two things that work together, both in `settings.parental`:

1. **Content filter**: hides adult games from the catalog. Levels: off; adult-only (sexual content meant only for
   adults); strict (also suggested sexual content). Violence and gore is a separate switch.
2. **Kid mode**: a separate Windows account for the child, where only Game Access's big screen runs, like a console.
   The parent chooses which games the child sees, the hours each day, the minutes per day and, if wanted, per game.
   Five minutes before time ends the child is warned; then the game closes. Outside the hours Windows does not let the
   account sign in.

The **parent's key** is the only password. Setting it turns parental control on and locks Settings, the Library Manager
and the parental screens.

How to set it up, step by step, for a player who asks: open `settings.parental`; press Start; choose the parent's key;
choose the filter; name the child's account (Windows asks for permission); choose their games. The proposed time is
2 hours a day. Recommend giving the parent's own Windows account a password, or the child can sign into it. The first
time the child opens a Steam game, an adult signs in to Steam there and ticks "Remember me".

You can read it (`parental_get`) and, only with the parent's key typed by the parent in the app, change it
(`parental_set`). Never ask for the key.

## Getting games

- **Download** from a game's page or with `download_game`. Game Access picks the disk and follows every step in
  `manage.downloads`, where a download can be paused, resumed, retried or cancelled.
- **Sources** come from plugins (`settings.plugins`). Without one, the catalog shows games but not download links.
- **Steam games** the player owns, and free ones, are installed by Steam with its own window: the player confirms there.
- **Import or link**: games already on the PC can be brought into the library from the Library Manager.

## Steam accounts

Link accounts in `manage.inventory`, tab `accounts` (or `link_account`); the player signs in on Steam's own page. Each
account adds its whole library. To play or install a game of another account, Game Access restarts Steam with the
account that owns it, if Steam remembers it on this PC ("Remember me"). Otherwise the player has to sign in once.
The switch can be turned off in `settings.general`, tab `steam`.

## Making room

- **Compress** (`freeze_game`): Windows compression; the game stays playable. Undo with `thaw_game`.
- **Deep compress**: much smaller; Play uncompresses it first.
- **Move** to another disk (`move_game`), or empty a whole disk from `manage.space`.
- **Uninstall** (`uninstall_game`): the player is asked first. A Steam game stays in its account and can come back.

## Making it theirs

- **Collections**: the player's own pages in Play (see topic `collections`).
- **Appearance**: style, colours, font and figures (`appearance_*`).
- **AI control** (`settings.general`, tab `mcp`): which AIs are allowed, whether Game Access asks before acting, and the
  companion drawing that shows what you are doing, with or without sound.
