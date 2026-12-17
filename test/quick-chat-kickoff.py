"""Run by quick-chat-test.cjs: a 3v3 kickoff with the Hub's real plan for it (career_tactics.Keeper, with a kickoff.json like
the Hub writes) and the Overhaul's kick-off lines. The cars run in as they do in a kickoff. Prints what each bot did as JSON.
Usage: quick-chat-kickoff.py <rlbot folder> <you take it: you|bot>"""
import json
import os
import sys
import time

sys.path.insert(0, sys.argv[1])
import career_tactics  # noqa: E402  (through the hook)
from rlbot import flat  # noqa: E402


class Bot(career_tactics.Keeper):
    kickoff_calls = True
    tactics_file = os.environ["RLCAREER_TACTICS"]

    def __init__(self, index, team):
        self.index, self.team, self.field_info, self.cur_tick = index, team, None, 0
        self.init_tactics()


you = sys.argv[2] == "you"
# Name, start, and where it is when the ball is reached (2.2 s): the taker by the ball, the second behind it, the third back.
CARS = [("You" if you else "Nuqqet", (2048, -2560), (130, -130)), ("Tox", (-256, -3840), (-120, -1300)), ("Nuqqet" if you else "You", (0, -4608), (0, -3500)),
        ("Nico", (-2048, 2560), (-130, 130)), ("Mech", (256, 3840), (120, 1300)), ("snipjz.", (0, 4608), (0, 3500))]


def packet(n):
    part = min(1.0, n / 264)
    players = []
    for i, (name, a, b) in enumerate(CARS):
        x, y = a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part
        players.append(flat.PlayerInfo(name=name, team=0 if i < 3 else 1, is_bot=name != "You", boost=33, demolished_timeout=-1.0, air_state=flat.AirState.OnGround,
                                       physics=flat.Physics(location=flat.Vector3(x, y, 17), velocity=flat.Vector3(0, 900 if i < 3 else -900, 0),
                                                            rotation=flat.Rotator(0, 1.5708 if i < 3 else -1.5708, 0), angular_velocity=flat.Vector3())))
    ball = flat.BallInfo(physics=flat.Physics(location=flat.Vector3(0, 0, 93), velocity=flat.Vector3(), rotation=flat.Rotator(), angular_velocity=flat.Vector3()))
    return flat.GamePacket(players=players, balls=[ball], teams=[flat.TeamInfo(team_index=0, score=0), flat.TeamInfo(team_index=1, score=0)],
                           match_info=flat.MatchInfo(match_phase=flat.MatchPhase.Kickoff, seconds_elapsed=n / 120, frame_num=1000 + n, game_time_remaining=300.0))


bots = {name: Bot(i, 0) for i, (name, _, _) in enumerate(CARS[:3]) if name != "You"}
said = os.path.join(os.path.dirname(os.environ["RLCAREER_TACTICS"]), "inventory-quick-bot.txt")
did, lines, last = {name: {"drive": 0, "own": 0} for name in bots}, [], None
marks = {name: [] for name in bots}
time.sleep(0.01)
packet(0)
start = time.monotonic()
for n in range(264):
    now = packet(n)
    for name, bot in bots.items():
        bot.cur_tick = 1000 + n
        bot.tactics_tick(now)
        c = bot.hold(now)
        did[name]["own" if c is None else "drive"] += 1
        marks[name].append(None if c is None else [round(c.throttle, 2), round(c.steer, 2), bool(c.boost)])
    if n % 12 == 0:
        try:
            text = open(said, encoding="utf-8").read()
        except OSError:
            text = ""
        if text and text != last:
            last = text
            lines.append(text.splitlines()[1:])
    time.sleep(max(0, start + (n + 1) / 120 - time.monotonic()))
print(json.dumps({"did": did, "said": lines, "roles": {k: b.kick_role for k, b in bots.items()}, "call": {k: b.kick_call for k, b in bots.items()},
                  "at": {k: [m[60], m[200]] for k, m in marks.items()}}))
