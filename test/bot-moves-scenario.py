"""For bot-moves-test.cjs: loads one of the Hub's bot scripts the way the Hub does, and says what it got.
Usage: python.exe -c "<the Hub's own start>" is copied here: argv[1] = script, then its arguments."""
import json
import os
import runpy
import sys

script = sys.argv[1]
sys.argv = sys.argv[1:]
sys.path.insert(0, os.path.dirname(script))
run = runpy.run_path(script, run_name="rlc_story_check")     # everything but its last line: it never looks for a game
names = lambda f: set(f.__code__.co_names)
out = {"file": script}
if "CareerRipple" in run:
    out["adjust"] = "rlc_bot_style" in names(run["CareerRipple"].get_outputs)
    out["predictions"] = any(c is True for c in run["main"].__code__.co_consts) or "wants_ball_predictions" in str(run["main"].__code__.co_consts)
elif "Feed" in run:
    out["adjust"] = "rlc_bot_style" in names(run["Feed"].input_bytes) and "rlc_bot_style" in names(run["Feed"].with_tactics)
else:
    import bot
    out["adjust"] = "rlc_bot_style" in names(bot.Nexto.get_output)
    out["bot"] = bot.__file__
try:
    import rlc_bot_style
except ImportError:
    print(json.dumps(out))
    sys.exit()
out["module"] = rlc_bot_style.__file__
print(json.dumps(out))
