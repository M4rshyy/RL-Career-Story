# RL Career Story

By **marshy** (m_arshy on Discord).

A free, open source add-on for **RL Career Hub** that puts a story in your **Player Career**: decisions, people who remember what you said, a social life, offline ranked, and more to do around your matches.

## What you need
- Windows, Rocket League and BakkesMod
- RL Career Hub (made and tested on 0.2.0-beta.38)
- A **Player Career**. The story stays out of a Manager Career.

RLCareer Overhaul is optional. If it sits next to the Hub, both work together.

## Install
1. Download the zip from [Releases](https://github.com/M4rshyy/RL-Career-Story/releases/latest) and unpack it somewhere it can stay, like your Documents.
2. Close RL Career Hub and Rocket League.
3. Double-click **Start Career Story.bat**. It opens the Hub with Career Story in it.

Windows may show a warning the first time, because the files aren't signed. All the code is in this folder, so anyone can check what it does.

Always start the Hub this way. If you open the Hub itself, your career works as normal, just without the story.

**Updates install themselves.** Each time you start Career Story, it looks on GitHub for a new version and puts it in this folder. Your careers and progress are kept somewhere else. Rather do it yourself? Make an empty file called `no-update` in this folder.

**Uninstall:** run **Uninstall.bat**, then delete the folder. If you are on loan, end the loan first (STORY page), because the Hub itself has no loans.

**Hub not found?** Make a file called `hub-folder.txt` in this folder, with the Hub's folder on the first line.

## What you get
**Story**
- A **STORY** page with your timeline, decisions, squad, rival and settings.
- Decisions after good and bad runs, transfers, finals and more. What you pick changes trust, morale, fans, money and form, and comes back later.
- Build-up before big matches, promises to the press, a review at the end of each season.
- **Your club:** become captain, spend your own money on the club, write your own events.

**People**
- Team-mates, pros, journalists and staff message you. Answer with a button or type it yourself.
- Beefs, duos and rivals on Socials, and posts about what you really did in your matches.

**Career**
- Loans, releases and bids from other regions.
- Ask your manager to bench, start, sell or sign someone.
- Sims that give the weaker team a fair chance, with a **wheel** you can spin once before each one.

**In Rocket League**
- Goals, saves and mechanics from your career matches turn up in the story.
- Your career name and picture in offline matches.
- **Team quick chat** on the D-pad, so your bot team-mates listen to you. Switch it on in the Hub's **Quick Chat** tab.
- Smarter bot moves: aerials, flicks and challenges.
- Pick your garage preset before a match.

**Ranked (offline)**
- Duel, Doubles and Standard against bots, with ranks and placements. It never touches your real rank.

## What it changes in your career by default
You can change this on the STORY page, under **Settings**.
- **Early rounds are one match** until the quarterfinals, for every club in your tournaments. Full series: **Early rounds**.
- **Your bot team-mates play at their own rating**, even on a lower difficulty. The Hub's way: **Team-mates play at**.
- **Your career name and picture** show in offline matches. The name: **Career name in matches**. The picture: see [Switching parts off](#switching-parts-off).
- **Only a few posts a day** ask you for an answer. More: **Posts to answer**.
- **Sims of your own matches** use Career Story's chances. This goes off together with **Story events**.

Make a copy of your saves before you try any add-on, this one too. They are in `%APPDATA%\rl-career-hub\saves`.

## What it does on your PC
Career Story is loaded into the Hub while it runs. **It changes no file of the Hub or of Rocket League.** It does put these things on your PC, and **Uninstall.bat** takes them away again:

| What | Where |
|---|---|
| A BakkesMod plugin, and one line that loads it | `%APPDATA%\bakkesmod\bakkesmod\plugins\rlcstorymoments.dll` and `cfg\plugins.cfg` |
| A small hook for the bots | `rlc_story_bots.pth` and `rlc_story_bots.py` in `%APPDATA%\Python\Python312\site-packages` |
| Its own data (ranked, your name, moments) | `%APPDATA%\bakkesmod\bakkesmod\data\rlcstory` |

- The story itself is kept inside your career save, so it moves along with it.
- The hook is loaded by every Python 3.12 of your Windows user, but does nothing unless it is the Hub's own.
- To load the story, the Hub is opened with Node's inspector on a random port that only your own PC can reach. It is closed as soon as the story is in. With the Overhaul, the Overhaul opens it, and it stays open as it normally does.
- It uses the internet only to look for a new version on GitHub and download it. Nothing about you or your career is sent.
- It needs no administrator rights and leaves BakkesMod's settings alone.
- The plugin only does its work in offline matches.

## Switching parts off
Most of it is under **Settings** on the STORY page. The rest is in the BakkesMod console (F6):

| Command | What goes off |
|---|---|
| `rlcstory_moments 0` | your matches in the story |
| `rlcstory_photo 0` | your picture in the game |
| `rlcstory_garage 0` | picking a garage preset from the Hub |
| `rlcstory_quick_chat 0` | the quick chat's menu in the game |
| `rlcstory_dpad_tactics 0` | the Hub's tactics on the D-pad |
| `rlcstory_forfeit 0` | bots giving up a blowout in ranked |
| `rlcstory_titles 0` | steady career titles on the scoreboard |

Bot moves: put an empty file called `moves-off` in `%APPDATA%\bakkesmod\bakkesmod\data\rlcstory\bots`. One called `off` switches off the bots' side of the quick chat too.

## Optional: a local AI
Without it, people answer with built-in lines, and everything works. If you want them to write their own, Career Story can use a language model on your own PC:
1. Make the folder `C:\RL Career Story AI`.
2. Put [llama.cpp](https://github.com/ggml-org/llama.cpp/releases) in its `bin` folder, so that `bin\llama-server.exe` is there.
3. Put a chat model in its `models` folder, as one `.gguf` file.

It runs only while someone is talking to you, and stops when a match starts.

## Something wrong?
- **Your matches don't show up in the story:** check that BakkesMod is loaded in Rocket League. After a game update it can take a while before BakkesMod works again.
- **No STORY in the top bar:** close the Hub and open it with **Start Career Story.bat**. It only shows in a Player Career.

The log is at `%TEMP%\RLCareer-Story.log`. Send it along with your Hub version when you report a problem. It has folder names of your PC in it, so look through it first.

## Build the plugin yourself
`plugin\build.cmd` makes `rlcstorymoments.dll`. It needs Visual Studio's C++ build tools and the BakkesMod SDK.

Tests that only need an installed Hub are in `test`:
- `node test/update-test.cjs`: the updates, with pretend releases (needs no Hub)
- `node test/team-chat-test.cjs`: the quick chat's side in the Hub
- `node test/quick-chat-test.cjs`: every quick chat line reaches the bots
- `node test/bot-moves-test.cjs`: the bot moves in every kind of bot
- `plugin\test-plugin.cmd`: the plugin's quick chat and titles, without the game

## License
**MIT.** Use it, change it, take code out of it, share it, put it in your own mod. The one condition: keep our copyright line and the [license](LICENSE) with it.

The bot moves and quick chat are by Ettyg99 and come with their own notice, which has to stay too. See [CREDITS.md](CREDITS.md).
