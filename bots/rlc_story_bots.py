"""RL Career Story: switches on the team quick chat and the bot moves in the Hub's bots.

Both are RLCareer Overhaul's, from version 0.10.57. The code they call (the other files in BOTS) is unchanged, and the
changes to the Hub's bots below come from its install-quick-chat.py and install-bot-style.py:
Copyright (c) 2026 Ettyg99, MIT License, see licenses/RLCareer-Overhaul-0.10.57-LICENSE.txt in the Career Story folder.

The Overhaul makes those changes in the Hub's own files. This makes them in memory while a bot loads, so nothing in the
Hub's folder is touched and a Hub update doesn't undo it.

  quick chat   one change in career_tactics.py (patch below)
  bot moves    fast aerials, passes, flicks, recoveries, covering: the changes listed in install-bot-style.py
               (PATCHES), in Nexto, Ripple and the relay of the botpack bots

Added here: the kick-off lines go before the Hub's own plan for a kickoff (kickoff_chat below).

Loaded by rlc_story_bots.pth (Python user site-packages) at the start of every Python 3.12 run.
It does nothing unless the Python is the Hub's own (resources\\python\\python.exe).
To turn it all off: create a file named "off" in BOTS. Only the bot moves: a file named "moves-off".
"""
import os
import sys

BOTS = r"__BOTS_DIR__"
MARKER = b"# RLC Quick Chat v2"


def _hub_python():
    exe = os.path.normcase(os.path.abspath(sys.executable or ""))
    tail = os.path.normcase(os.path.join("resources", "python", "python.exe"))
    return exe.endswith(tail) and "rl career hub" in exe


def _log(text):
    try:
        file = os.path.join(BOTS, "hook.log")
        if os.path.exists(file) and os.path.getsize(file) > 65536:
            os.replace(file, file + ".old")
        import time
        with open(file, "a", encoding="utf-8") as out:
            out.write(time.strftime("%Y-%m-%d %H:%M:%S") + " pid " + str(os.getpid()) + " " + text + "\n")
    except OSError:
        pass


def patch(data):
    """The Overhaul's change to Keeper.hold, and its kick-off lines before the Hub's own plan for a kickoff.
    Returns (data, status); data is unchanged when the Hub's file is not the shape it expects."""
    data, status = quick_chat_patch(data)
    if MARKER not in data or b"kickoff_chat" in data:
        return data, status
    newline = b"\r\n" if b"\r\n" in data else b"\n"
    plan = b"        if self.kickoff_calls and self.index < len(packet.players) and packet.balls:" + newline + b"            called = self.kick_hold(packet)"
    if data.count(plan) != 1:
        return data, status + ", its kick-off lines after the Hub's own plan"
    return data.replace(plan, newline.join([
        b"        from rlc_story_bots import kickoff_chat",
        b"        asked, controls = kickoff_chat(self, packet)",
        b"        if asked:",
        b"            return controls",
        plan,
    ]), 1), status


def quick_chat_patch(data):
    """The Overhaul's own change to Keeper.hold (its install-quick-chat.py), on the source bytes."""
    if MARKER in data:
        return data, "already has quick chat"
    newline = b"\r\n" if b"\r\n" in data else b"\n"
    before = newline.join([
        b"        if not keepers or not packet.balls or self.index >= len(packet.players):",
        b"            self.pad = None",
        b"            return None",
    ])
    after = newline.join([
        b"        if not packet.balls or self.index >= len(packet.players):",
        b"            self.pad = None",
        b"            return None",
        b"        # RLC Quick Chat v2",
        b"        me = packet.players[self.index]",
        b"        if me.demolished_timeout <= 0 and me.air_state == AirState.OnGround:",
        b"            from rlc_quick_chat import quick_role",
        b"            handled, controls = quick_role(self, packet, me)",
        b"            if handled:",
        b"                return controls",
        b"        if not keepers:",
        b"            self.pad = None",
        b"            return None",
    ])
    if data.count(before) != 1:
        return data, "career_tactics.py has changed shape, quick chat left out"
    return data.replace(before, after, 1), "quick chat added"


_taker = {"kept": {}, "wrapped": False}


def _keep_taker():
    """Who takes this kickoff is settled when it starts. The Overhaul works it out again all the way to the ball, and
    once the taker is nearly there it takes the next bot for it: they then call each other's lines."""
    from rlc_bot_style import BotStyle
    original = BotStyle.kickoff_taker

    def kickoff_taker(packet, team):
        frame = packet.match_info.frame_num
        last, taker = _taker["kept"].get(team, (None, None))
        if taker is None or not 0 <= frame - last < 240:  # two seconds without a look at one: the next kickoff
            taker = original(packet, team)
        _taker["kept"][team] = (frame, taker)
        return taker

    BotStyle.kickoff_taker = staticmethod(kickoff_taker)
    _taker["wrapped"] = True


def kickoff_chat(bot, packet):
    """A kick-off line of yours goes before the Hub's plan for the kickoff: (True, controls), None for the bot's own
    driving. (False, None): you said nothing, or it is not for this bot, and the plan goes on."""
    from rlbot.flat import AirState, MatchPhase
    if bot.team != 0 or packet.match_info.match_phase != MatchPhase.Kickoff or not packet.balls or not 0 <= bot.index < len(packet.players):
        return False, None
    import rlc_quick_chat
    if not _taker["wrapped"]:
        _keep_taker()
    settings = rlc_quick_chat._refresh()
    if not settings:
        return False, None
    from rlc_bot_style import BotStyle
    BotStyle.kickoff_taker(packet, 0)  # from the first moment, with every car still on its spot
    if not settings[1] or settings[1][0] != "1":
        return False, None
    me = packet.players[bot.index]
    if me.demolished_timeout > 0:
        return False, None
    asked, controls = rlc_quick_chat.quick_role(bot, packet, me)
    if asked and me.air_state != AirState.OnGround:
        controls = None  # in the air: the bot lands itself first
    return asked, controls


def _style_target(file):
    """Which of the Overhaul's bot move files this is ("ripple/ripple_strength.py"), or None."""
    name = os.path.normcase(os.path.abspath(file)).replace("\\", "/")
    for relative in ("nexto/v5/bot_strength.py", "nexto/v5/bot.py", "ripple/ripple_strength.py", "calibrate/relay.py"):
        if name.endswith("/resources/rlbot/" + relative):
            return relative
    return None


def style_patches():
    """The Overhaul's own list of changes, out of its installer: {file: [(before, after), ...]}."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("rlc_install_bot_style", os.path.join(BOTS, "install-bot-style.py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.PATCHES


def restyle(relative, data, patches=None):
    """The Overhaul's own changes for its bot moves (its install-bot-style.py), on the source bytes.
    Returns (data, status). All of a file's changes or none: data is unchanged when one does not fit."""
    newline = b"\r\n" in data
    text = data.decode("utf-8").replace("\r\n", "\n")
    for before, after in (patches or style_patches())[relative]:
        if after in text:
            continue
        if text.count(before) != 1:
            return data, relative + " has changed shape, bot moves left out"
        text = text.replace(before, after)
    return (text.replace("\n", "\r\n") if newline else text).encode("utf-8"), "bot moves added"


def _styled(relative, file, source):
    """The code of one of those files with the bot moves in it; None: use it as it is."""
    try:
        data, status = restyle(relative, source)
        code = compile(data, file, "exec", dont_inherit=True) if data != source else None
    except Exception as error:  # a bot without the moves is better than no bot
        code, status = None, "bot moves left out: " + repr(error)
    _log(relative + ": " + status)
    return code


def _install_moves():
    """The Hub starts every bot with runpy.run_path(<script>): the script it reads there gets the changes."""
    import runpy
    original = runpy._get_code_from_file

    def get_code(*args):
        found = original(*args)
        file = args[-1]
        relative = _style_target(os.fsdecode(file))
        if relative is None:
            return found
        with open(file, "rb") as source:
            code = _styled(relative, os.fsdecode(file), source.read())
        if code is None:
            return found
        return (code,) + tuple(found[1:]) if isinstance(found, tuple) else code

    runpy._get_code_from_file = get_code


def _install(moves=True):
    import importlib.abc
    import importlib.machinery
    import importlib.util

    class Loader(importlib.machinery.SourceFileLoader):
        status = None

        def get_code(self, fullname):
            source = self.get_data(self.path)
            patched, Loader.status = patch(source)
            try:
                code = compile(patched, self.path, "exec", dont_inherit=True)
            except SyntaxError as error:
                Loader.status = "patched file did not compile (" + str(error) + "), original used"
                code = compile(source, self.path, "exec", dont_inherit=True)
            _log("career_tactics: " + Loader.status + " | launch token " + ("yes" if os.environ.get("RLC_INVENTORY_LAUNCH_TOKEN") else "NO") +
                 " | tactics file " + ("yes" if os.environ.get("RLCAREER_TACTICS") else "NO"))
            return code

    class StyleLoader(importlib.machinery.SourceFileLoader):
        def get_code(self, fullname):
            return _styled(_style_target(self.path), self.path, self.get_data(self.path)) or super().get_code(fullname)

    class Finder(importlib.abc.MetaPathFinder):
        def find_spec(self, name, path=None, target=None):
            if name != "career_tactics" and not (moves and name == "bot"):
                return None
            spec = importlib.machinery.PathFinder.find_spec(name, path)
            if spec is None or not (spec.origin or "").lower().endswith(".py"):
                return None
            if name == "bot" and _style_target(spec.origin) is None:
                return None  # Ripple's bot.py has the same name
            loader = (Loader if name == "career_tactics" else StyleLoader)(name, spec.origin)
            return importlib.util.spec_from_file_location(name, spec.origin, loader=loader)

    sys.meta_path.insert(0, Finder())
    # The Overhaul's modules, after everything else: an rlbot folder copy (if its installer ever works) wins.
    if BOTS not in sys.path:
        sys.path.append(BOTS)
    if moves:
        _install_moves()


try:
    if _hub_python() and os.path.isdir(BOTS) and not os.path.exists(os.path.join(BOTS, "off")):
        _install(moves=not os.path.exists(os.path.join(BOTS, "moves-off")))
except Exception as error:  # never stop a bot from starting
    _log("hook failed: " + repr(error))
