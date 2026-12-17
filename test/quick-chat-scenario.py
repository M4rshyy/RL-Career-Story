"""Run by quick-chat-test.cjs with the Hub's Python, the hook in a test user site, and test files.
Builds the Hub's own tactics bots (career_tactics.Keeper), both your bot team-mates and one opponent, and feeds them
a 3v3 (or 2v2) for a moment. Prints what each of them did as JSON.
Usage: quick-chat-scenario.py <rlbot folder> <case, words with dashes: kickoff, plan, 2v2, ahead, demo (an opponent by the ball)>"""
import json
import os
import sys
import time

sys.path.insert(0, sys.argv[1])
case = sys.argv[2].split("-")
import career_tactics  # noqa: E402  (through the hook)
from rlbot import flat  # noqa: E402


class Bot(career_tactics.Keeper):
    kickoff_calls = False
    field_info = None
    cur_tick = 0

    def __init__(self, index, team):
        self.index, self.team = index, team
        self.init_tactics()


def car(name, team, bot, x, y, vx=0.0, vy=0.0, yaw=0.0):
    return flat.PlayerInfo(name=name, team=team, is_bot=bot, boost=50, demolished_timeout=-1.0, air_state=flat.AirState.OnGround,
                           physics=flat.Physics(location=flat.Vector3(x, y, 17), velocity=flat.Vector3(vx, vy, 0),
                                                rotation=flat.Rotator(0, yaw, 0), angular_velocity=flat.Vector3()))


def packet(seconds):
    up, down = 1.5708, -1.5708
    if "kickoff" in case:
        players = [car("You", 0, False, 0, -4608, yaw=up), car("Nuqqet", 0, True, 2048, -2560, yaw=2.2), car("Tox", 0, True, -256, -3840, yaw=up),
                   car("Mech", 1, True, 0, 4608, yaw=down), car("Nico", 1, True, -2048, 2560, yaw=-0.9), car("snipjz.", 1, True, 256, 3840, yaw=down)]
    else:
        players = [car("You", 0, False, -1500, 2500) if "ahead" in case else car("You", 0, False, -2500, -3000),
                   car("Nuqqet", 0, True, 0, -900, 0, 1400, up), car("Tox", 0, True, 2000, -2600, yaw=up),
                   car("Mech", 1, True, 600 if "demo" in case else 1500, 700 if "demo" in case else 4000, yaw=down), car("Nico", 1, True, -3000, 4200), car("snipjz.", 1, True, 0, 4800)]
    if "2v2" in case:
        players = [players[0], players[1], players[3], players[4]]
    ball = flat.BallInfo(physics=flat.Physics(location=flat.Vector3(0, 0, 93), velocity=flat.Vector3(), rotation=flat.Rotator(), angular_velocity=flat.Vector3()))
    phase = flat.MatchPhase.Kickoff if "kickoff" in case else flat.MatchPhase.Active
    return flat.GamePacket(players=players, balls=[ball], match_info=flat.MatchInfo(match_phase=phase, seconds_elapsed=seconds))


first = packet(0)
bots = {p.name: Bot(i, p.team) for i, p in enumerate(first.players) if p.is_bot and (p.team == 0 or p.name == "Mech")}
PLAN = flat.ControllerState(throttle=0.33)
if "plan" in case:                                            # the Hub's own plan for this kickoff
    for bot in bots.values():
        bot.kickoff_calls = True
        bot.kick_hold = lambda _: PLAN
seen = {name: [] for name in bots}
start = time.monotonic()
while time.monotonic() - start < 1.6:
    now = packet(time.monotonic() - start)
    for name, bot in bots.items():
        c = bot.hold(now)
        seen[name].append("own" if c is None else "plan" if abs(c.throttle - 0.33) < 0.001 else "order")
    time.sleep(0.02)
time.sleep(0.4)                                               # the writer thread
out = os.path.join(os.path.dirname(os.environ["RLCAREER_TACTICS"]), "inventory-quick-bot.txt")
print(json.dumps({
    "hooked": any(type(f).__name__ == "Finder" for f in sys.meta_path),
    "patched": "quick_role" in career_tactics.Keeper.hold.__code__.co_names,
    "did": {name: {k: list.count(k) for k in ("own", "plan", "order") if list.count(k)} for name, list in seen.items()},
    "call": open(out, encoding="utf-8").read().splitlines()[1:] if os.path.exists(out) else None,
    "module": getattr(sys.modules.get("rlc_quick_chat"), "__file__", None),
}))
