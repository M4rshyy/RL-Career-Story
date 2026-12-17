'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: the event catalogue.
// Each event listens to one signal (`on`), checks `when`, and offers choices with consequences.
// fx keys: trust, morale, followers, followersPct, money, moneyW (weeks of wage), pressure (+ is bad), form, request.

function storyCatalogue() {
  const pickOf = (n, list) => list[Math.abs(Math.round(Number(n) || 0)) % list.length];
  const cap = t => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);
  const hash = text => { let h = 2166136261; for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const pick = (c, list) => list[hash(String(c.date) + String(c.score || '') + String(c.opp || '')) % list.length];
  const isBench = role => !['starter', 'key', 'star', 'captain'].includes(role);
  const ord = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  const poss = name => /s$/i.test(String(name)) ? name + "'" : name + "'s";
  const goalsText = n => n === 1 ? 'one goal' : n + ' goals';

  return [
    // =====================================================================
    // FORM: streaks and slumps
    // =====================================================================
    {
      key: 'losing_streak_3', on: 'series', cat: 'Form', kicker: 'Slump', pri: 62, cooldown: 25,
      when: c => c.streak <= -3 && c.streak > -5,
      title: 'Three defeats in a row',
      body: c => [
        `The ${c.opp} loss makes it three straight. The scrim block felt different this morning: nobody talking during reviews, headphones staying on between maps.`,
        `${c.mgr} hasn't said anything yet, but everyone at ${c.club} knows the next series matters more than it should.`
      ],
      choices: [
        { label: 'Call a players-only meeting', fx: { morale: 4, trust: 2 }, flags: { slumpChoice: 'meeting' },
          then: c => `You booked a room, closed the door and said what everyone was thinking. It got loud for a while. By the end ${c.mate} was laughing again, and the evening scrims had more energy than the last two weeks put together.` },
        { label: 'Grind extra hours alone', fx: { form: 1, morale: -3 }, flags: { slumpChoice: 'grind' },
          then: 'Free play until 3am, then ranked until your hands hurt. Your touch is sharper. You also slept four hours, and it shows in the team chat.' },
        { label: 'Blame the patch notes in an interview', fx: { followersPct: 3, trust: -4, pressure: 0.3 }, flags: { slumpChoice: 'excuse' },
          then: c => `The clip of you saying the new hitboxes "aren't real Rocket League" did numbers. ${c.mgr} sent one message afterwards: "Focus on what we control."` }
      ]
    },
    {
      key: 'losing_streak_5', on: 'series', cat: 'Form', kicker: 'Crisis', pri: 75, cooldown: 40,
      when: c => c.streak <= -5,
      title: c => `${c.mgr} wants a word`,
      body: c => [
        `${-c.streak} series without a win. You get the message from ${c.mgr} before you've even closed the scoreboard: "My office. 10 minutes."`,
        `There is no shouting. It's worse than that. ${c.mgr} just asks what you think is going wrong, and waits.`
      ],
      choices: [
        { label: 'Take responsibility', fx: { trust: 5, morale: -3, pressure: -0.3 }, flags: { comebackArmed: true, comebackFrom: 'owned' },
          then: c => `"It's on me. My rotations have been late and I've been forcing plays." ${c.mgr} nods slowly. "Good. Now we can fix it." You leave feeling worse, but trusted.` },
        { label: 'Ask for a few days off', fx: { morale: 8, form: -1, trust: -2 }, flags: { comebackArmed: true, comebackFrom: 'rest' },
          then: 'You spend three days not touching the game. You walk, you sleep, you eat food that is not delivered. When you come back the car feels strange for an hour, and then it feels like yours again.' },
        { label: 'Say the system is the problem', fx: { trust: -6, morale: 3, pressure: 0.5 }, flags: { comebackArmed: true, comebackFrom: 'system' },
          then: c => `You lay it out: the rotation plan, the kickoff calls, the scrim partners. ${c.mgr} listens, then says "Noted," in a voice that means the opposite. You were honest. Whether that was smart is another question.` }
      ]
    },
    {
      key: 'comeback_complete', on: 'series', cat: 'Arc', kicker: 'The comeback', pri: 82, cooldown: 60, arc: 'comeback',
      when: (c, s) => s.flags.comebackArmed && c.streak >= 3,
      title: 'From crisis to comeback',
      body: c => [
        `Three wins on the bounce. A few weeks ago ${c.club} couldn't buy a series. Now the same people writing the obituaries are writing about "the turnaround".`,
        c.flags.comebackFrom === 'owned' ? `It started the day you sat in ${c.mgr}'s office and took the blame. Nobody has forgotten that.`
          : c.flags.comebackFrom === 'rest' ? 'It started with three days away from the game. Turns out the reset was what you needed.'
          : `You said the system was broken. Since then the system has changed, and you are winning. You were right. ${c.mgr} would rather not talk about it.`
      ],
      choices: [
        { label: 'Credit the whole squad', fx: { trust: 4, morale: 4 }, flags: { comebackArmed: false },
          then: c => `"This was all five of us plus staff." ${c.mate} reposts it with a single fire emoji. Dressing-room credit is the kind that lasts.` },
        { label: 'Remind everyone who doubted you', fx: { followersPct: 8, trust: -2 }, flags: { comebackArmed: false },
          then: 'You quote-tweet three of the worst takes from the slump with nothing but a scoreboard screenshot. The replies are carnage. The followers keep coming.' }
      ]
    },
    {
      key: 'winning_streak_3', on: 'series', cat: 'Form', kicker: 'On a run', pri: 50, cooldown: 25,
      when: (c, s) => c.streak >= 3 && c.streak < 6 && !s.flags.comebackArmed,
      title: 'Riding the wave',
      body: c => [
        `${c.club} have won three straight, and you can feel it in the building. Scrim partners are suddenly "busy". The ${c.event} broadcast has started calling you a dark horse.`,
        'A journalist asks how good this team can be.'
      ],
      choices: [
        { label: '"One series at a time."', fx: { trust: 3 },
          then: c => `It's the most boring answer possible and ${c.mgr} loves it. The journalist does not.` },
        { label: '"Best team in the region. Easily."', fx: { followersPct: 7, pressure: 0.2 }, flags: { talkedBig: true },
          then: 'The quote is on every highlight account within an hour. You have just made the next series a lot more interesting.' },
        { label: 'Treat the team to dinner', fx: { moneyW: -1, morale: 5, trust: 2 },
          then: c => `Too many plates, one argument about rotations that ${c.mate} insists they won, and a group photo that ends up as the club's banner. Worth every cent.` }
      ]
    },
    {
      key: 'receipts', on: 'series', cat: 'Arc', kicker: 'Receipts', pri: 70, cooldown: 30,
      when: (c, s) => s.flags.talkedBig && !c.won,
      title: '"Best team in the region"',
      body: c => [
        `${c.score} to ${c.opp}. Within minutes your "best team in the region" clip is back, this time cut next to the final scoreboard.`,
        `${c.oppStar ? c.oppStar + ' posts a single clown emoji.' : 'Their players post a single clown emoji.'} Your mentions are a war zone.`
      ],
      choices: [
        { label: 'Own it with a joke', fx: { followersPct: 5, morale: 2 }, flags: { talkedBig: false },
          then: 'You post the clip yourself: "ok maybe second best". The internet decides you are funny. Disaster averted, barely.',
          run: (c, s, h) => h.tweet('ok maybe second best in the region. back to work') },
        { label: 'Delete the original and go quiet', fx: { followersPct: -3, morale: -2 }, flags: { talkedBig: false },
          then: 'You delete the post. Screenshots are forever. The silence reads as embarrassment, because it is.' },
        { label: 'Double down', fx: { followersPct: 9, trust: -4, pressure: 0.3 },
          then: '"One bad series doesn\'t change anything." Bold. The pressure on the next one has doubled, and you just volunteered for it.' }
      ]
    },
    {
      key: 'backed_it_up', on: 'series', cat: 'Arc', kicker: 'Backed it up', pri: 55, cooldown: 30,
      when: (c, s) => s.flags.talkedBig && c.won && c.streak >= 5,
      title: 'You said it. You meant it.',
      body: c => [`Five straight. The "best team in the region" quote has aged like wine. The same accounts that mocked it are now asking ${c.club} for interviews.`],
      choices: [
        { label: 'Let the results talk', fx: { trust: 3, followersPct: 4 }, flags: { talkedBig: false },
          then: 'You say nothing at all. The silence says plenty.' },
        { label: 'Post the receipts', fx: { followersPct: 10, trust: -1 }, flags: { talkedBig: false },
          then: 'Old quote, new scoreboard, side by side. Your best-performing post of the season.',
          run: (c, s, h) => h.tweet('told you.') }
      ]
    },
    {
      key: 'winning_streak_6', on: 'series', cat: 'Form', kicker: 'Unbeaten', pri: 58, cooldown: 60,
      when: c => c.streak >= 6,
      title: 'Nobody can beat you',
      body: c => [
        `Six series. Six wins. Analysts are pulling up the replays frame by frame, looking for what changed at ${c.club}.`,
        'You know what changed: everyone is playing like they have nothing to lose. The trick is keeping it that way.'
      ],
      choices: [
        { label: 'Keep the routine exactly the same', fx: { form: 1, trust: 2 },
          then: 'Same warm-up, same snacks, same seat. You are not superstitious. You are just not changing anything.' },
        { label: 'Push for harder scrim partners', fx: { form: 1, morale: -2 },
          then: 'You book scrims against the best teams who will take them. You lose most of them, and learn more in a week than in a month.' },
        { label: 'Enjoy it a little', fx: { morale: 6, followersPct: 3 },
          then: 'You stream a victory-lap session with the team and spend two hours laughing at your own old clips.' }
      ]
    },
    {
      key: 'quiet_spell', on: 'series', cat: 'Form', kicker: 'Goal drought', pri: 52, cooldown: 30,
      when: c => c.appeared && c.quietRun >= 3,
      title: 'Where did the goals go?',
      body: c => [
        `${c.quietRun} series in a row with one goal or fewer. Your shots are either hitting the post, flying over, or landing straight in the keeper's lap.`,
        `A stats account posts your numbers next to last month's. It isn't kind.`
      ],
      choices: [
        { label: 'Shooting drills, every day', fx: { form: 1 }, flags: { droughtFix: 'drills' },
          then: 'Two hundred power shots a day for a week. Your wrists complain. Your accuracy does not.' },
        { label: 'Sit down with the coach and the replays', fx: { trust: 3, form: 1, morale: -1 }, flags: { droughtFix: 'replays' },
          then: 'The replays are honest: you are shooting early, from bad angles, because you are thinking about the drought. Knowing that helps.' },
        { label: 'Ignore it, goals will come', fx: { morale: 4 }, flags: { droughtFix: 'ignore' },
          then: 'You mute the stats accounts and play your game. Confidence is a tactic too.' }
      ]
    },
    {
      key: 'drought_over', on: 'series', cat: 'Arc', kicker: 'Drought over', pri: 54, cooldown: 30,
      when: (c, s) => s.flags.droughtFix && c.appeared && c.goals >= 3,
      title: 'The drought is over',
      body: c => [
        `${goalsText(c.goals)} against ${c.opp}. ${c.flags.droughtFix === 'drills' ? 'All those power shots in empty lobbies paid off.' : c.flags.droughtFix === 'replays' ? 'The replay sessions are paying off: better angles, better patience.' : 'You said the goals would come. They came.'}`
      ],
      choices: [
        { label: 'Celebrate with the fans', fx: { followersPct: 5, morale: 3 }, flags: { droughtFix: null },
          then: 'You post the goal compilation with "never left". The comment section is a party.' },
        { label: 'Back to work', fx: { trust: 3, form: 1 }, flags: { droughtFix: null },
          then: 'One good night is a start, not an answer. You are in the training room the next morning before anyone else.' }
      ]
    },
    {
      key: 'career_night', on: 'series', cat: 'Form', kicker: 'Career night', pri: 64, cooldown: 20,
      when: c => c.appeared && c.won && (c.goals >= 5 || (c.goals >= 3 && c.mvp)),
      title: c => `${c.goals} goals against ${c.opp}`,
      body: c => [
        `That was the best you have ever played. ${goalsText(c.goals)}, ${c.assists} assists, ${c.saves} saves, and the series ${c.score}.`,
        pick(c, ['The caster ran out of words around the fourth goal.', 'Chat was spamming your name before the final whistle.', 'Even the opposition bench applauded the last one.'])
      ],
      choices: [
        { label: 'Shout out your teammates', fx: { trust: 3, morale: 3 },
          then: c => `"${c.mate} and ${c.mate2} did the hard work, I just finished it." Not entirely true, and everybody loves you for saying it.` },
        { label: 'Post your highlight reel', fx: { followersPct: 12 },
          then: 'You cut it yourself, set it to something loud and post it before midnight. It is your most-watched post ever.',
          run: (c, s, h) => h.tweet('one of those nights. ' + c.goals + ' goals vs ' + c.oppShort) },
        { label: 'Stay humble, it is one series', fx: { trust: 2, form: 1 },
          then: 'You decline two interviews and go back to reviewing the goals you missed. There were a few.' }
      ]
    },
    {
      key: 'series_mvp', on: 'series', cat: 'Form', kicker: 'MVP', pri: 48, cooldown: 25,
      when: c => c.mvp && c.won && c.goals < 5,
      title: 'Series MVP',
      body: c => [`The broadcast puts your face on screen with the MVP graphic after the ${c.score} win over ${c.opp}. ${c.goals} goals, ${c.assists} assists, ${c.saves} saves.`, 'The post-match interviewer has a microphone in your face before you have taken your headset off.'],
      choices: [
        { label: '"Team effort. Always."', fx: { trust: 3, morale: 2 },
          then: c => `${c.mgr} likes that answer more than the MVP award.` },
        { label: '"I was the best player out there."', fx: { followersPct: 8, trust: -2 },
          then: 'True. Also, maybe something you think rather than say. The clip travels.' },
        { label: 'Dedicate it to the fans', fx: { followersPct: 5, morale: 2 },
          then: 'The fans who travelled to watch are in the front row holding your name. You point at them. They lose their minds.' }
      ]
    },

    // =====================================================================
    // SQUAD: bench, recall, debut, teammates
    // =====================================================================
    {
      key: 'dropped', on: 'role', cat: 'Squad', kicker: 'Dropped', pri: 85, cooldown: 30,
      when: c => c.dropped,
      title: 'You are out of the starting three',
      body: c => [
        `${c.mgr} tells you before the team sheet goes public. It's short: "We're going in another direction for now. Keep working."`,
        'The team chat goes quiet when you open it. Everyone has already seen the lineup.'
      ],
      choices: [
        { label: 'Accept it and work harder', fx: { trust: 5, morale: -4 }, flags: { benchReaction: 'accept' },
          then: c => `You shake ${c.mgr}'s hand, say "understood", and are first into the next scrim as the sixth man. People notice.` },
        { label: 'Demand a real explanation', chance: 0.5, fx: { trust: -2, morale: 3 }, flags: { benchReaction: 'demand', recallPromised: true },
          then: c => `You push. ${c.mgr} pushes back, then finally gives you something concrete: "Show me two good weeks and the spot is yours."`,
          failFx: { trust: -6, morale: -2 }, failFlags: { benchReaction: 'demand' },
          fail: c => `You push. ${c.mgr} doesn't move an inch. "The decision is made." The door closes a little harder than it needed to.` },
        { label: 'Post something cryptic', fx: { followersPct: 6, trust: -7 }, flags: { benchReaction: 'cryptic' },
          then: 'A black square and the word "noted." Everyone knows exactly what it means. Agents start sending messages within the hour.',
          run: (c, s, h) => h.tweet('noted.') }
      ]
    },
    {
      key: 'recalled', on: 'role', cat: 'Squad', kicker: 'Recalled', pri: 72, cooldown: 30,
      when: c => c.recalled,
      title: 'Back in the starting three',
      body: c => [
        `Your name is back on the team sheet. ${c.flags.recallPromised ? `${c.mgr} kept their word: two good weeks, and the spot is yours again.` : c.flags.benchReaction === 'accept' ? 'You never complained once on the bench. Someone was paying attention.' : `${c.mgr} doesn't make a speech about it. Just a nod in the corridor.`}`,
        'The first scrim back feels faster than you remember.'
      ],
      choices: [
        { label: 'Promise to repay the faith', fx: { trust: 4, morale: 3 }, flags: { recallPromised: false, benchReaction: null },
          then: 'You tell the staff they will not regret it. Now you have to make that true.' },
        { label: 'Keep your head down and play', fx: { form: 1, morale: 2 }, flags: { recallPromised: false, benchReaction: null },
          then: 'No speeches. Just your best warm-up in weeks.' }
      ]
    },
    {
      key: 'promise_broken', on: 'series', cat: 'Arc', kicker: 'Broken promise', pri: 66, cooldown: 60,
      when: (c, s) => s.flags.recallPromised && c.benchRun >= 4,
      title: '"Two good weeks"',
      body: c => [`It has been a lot longer than two weeks. You have trained well, you have said the right things, and you are still watching ${c.club} from the bench.`, `${c.mgr} avoids eye contact in the corridor now.`],
      choices: [
        { label: 'Hold them to it', chance: 0.55, fx: { trust: -1, morale: 4, pressure: -0.2 }, flags: { recallPromised: false },
          then: c => `You remind ${c.mgr} of the promise. A long pause. "You're right. You start next week." A promise kept, eventually.`,
          failFx: { trust: -5, morale: -4 }, failFlags: { recallPromised: false },
          fail: c => `"Circumstances change." That's all ${c.mgr} will say. You know where you stand now.` },
        { label: 'Ask your agent to find a way out', fx: { request: true, trust: -3 }, flags: { recallPromised: false },
          then: c => `${c.agent} has been waiting for this call. "Leave it with me." The transfer request is in by the evening.` },
        { label: 'Let it go', fx: { morale: -3, trust: 2 }, flags: { recallPromised: false },
          then: 'You decide it is not worth the fight. Not yet, anyway.' }
      ]
    },
    {
      key: 'long_bench', on: 'series', cat: 'Squad', kicker: 'Splinters', pri: 60, cooldown: 35,
      when: (c, s) => c.benchRun >= 3 && !s.flags.recallPromised,
      title: 'Another series from the bench',
      body: c => [`That's ${c.benchRun} series in a row watching ${c.club} from the side of the stage. You know every one of ${c.mate}'s pre-game rituals by heart now.`, 'Your agent has called twice this week.'],
      choices: [
        { label: 'Ask about a move', fx: { request: true, trust: -2 },
          then: c => `You call ${c.agent} back. "About time." The transfer request goes in. Now it's up to the market.` },
        { label: 'Keep your head down', fx: { trust: 4, morale: -3 },
          then: 'You keep showing up, keep scrimming as sixth man, and keep your mouth shut. Patience is a skill too.' },
        { label: 'Start streaming your scrims', fx: { followersPct: 10, moneyW: 0.5, trust: -2 },
          then: 'If they won\'t put you on the stage, you will build your own. The streams grow fast. The staff are not thrilled.' }
      ]
    },
    {
      key: 'first_appearance', on: 'series', cat: 'Squad', kicker: 'Debut', pri: 82, cooldown: 0,
      when: c => c.firstForClub,
      title: c => `First series for ${c.club}`,
      body: c => [
        `Your first series in ${c.club} colours ends ${c.score} against ${c.opp}${c.goals ? `, with ${goalsText(c.goals)} of your own` : ''}.`,
        c.won ? 'The team pile on you after the last game. It already feels like home.' : 'It isn\'t the start you dreamed of, but the staff tell you they saw enough.'
      ],
      choices: [
        { label: 'Thank the fans for the welcome', fx: { followersPct: 6 },
          then: c => `You post a photo from the stage with "${c.clubShort}, let's go". The club account reposts it.` },
        { label: 'Talk about the team, not yourself', fx: { trust: 3 },
          then: 'In the interview you name every teammate and the coach. It plays well in the building.' }
      ]
    },
    {
      key: 'heated_comms', on: 'series', cat: 'Squad', kicker: 'Heated comms', pri: 55, cooldown: 45,
      when: (c, s) => !c.won && c.appeared && c.streak <= -2 && !s.flags.feud,
      title: c => `${c.mate} loses it in voice`,
      body: c => [
        `Late in the series against ${c.opp}, you go for a challenge, it goes wrong and they score. ${c.mate} unloads on you in voice comms: "Why are you ALWAYS up there?"`,
        'The rest of the series is played in silence. The whole squad heard it.'
      ],
      choices: [
        { label: 'Fire back', fx: { morale: 2, trust: -3 }, flags: { feud: true, feudWith: c => c.mate },
          then: c => `"Maybe if you rotated I wouldn't have to be." You both say things. ${c.mgr} has to step in. This isn't over.` },
        { label: 'Clear the air after the match', fx: { trust: 2, morale: 3 },
          then: c => `You find ${c.mate} outside the arena. Ten awkward minutes, one apology each. It's fine. Mostly.` },
        { label: 'Take it to the manager', fx: { trust: 1, morale: -1 }, flags: { feud: true, feudWith: c => c.mate },
          then: c => `${c.mgr} says they will "handle it." ${c.mate} finds out you went to the staff. The cold war begins.` }
      ]
    },
    {
      key: 'feud_resolved', on: 'series', cat: 'Arc', kicker: 'Old wounds', pri: 58, cooldown: 30,
      when: (c, s) => s.flags.feud && c.won && c.appeared,
      title: c => `${c.flags.feudWith || c.mate} wants to talk`,
      body: c => [`After the win over ${c.opp}, ${c.flags.feudWith || c.mate} waits for you by the bus. It's the first time you've spoken properly since the blow-up.`, '"We play better when we\'re not fighting. You know that, right?"'],
      choices: [
        { label: 'Bury the hatchet', fx: { morale: 5, trust: 3 }, flags: { feud: false, feudWith: null },
          then: 'You shake hands, then hug it out, which is worse for both of you but somehow works. The team chat comes back to life.' },
        { label: 'Keep your distance', fx: { morale: -2, form: 1 },
          then: '"Let\'s just win." A truce, not peace. It works on the stage. Off it, things stay cold.' }
      ]
    },

    // =====================================================================
    // RIVALRY ARC
    // =====================================================================
    {
      key: 'rival_born', on: 'series', cat: 'Rivalry', kicker: 'A rival emerges', pri: 78, cooldown: 120, arc: 'rivalry',
      when: (c, s) => c.appeared && !c.won && c.oppStarId != null && (s.nemesis[c.oppStarId] || 0) >= 2 && !s.rival,
      onCreate: (c, s, h) => h.setRival(c.oppStarId),
      title: c => `${c.oppStar} again`,
      body: c => [
        `Second time ${c.oppStar} has torn you apart. ${goalsText(c.oppStarGoals)} today, and a celebration right in front of your corner of the stage.`,
        `Somebody has already made the edit: your face, ${c.oppStar}'s goals, a dramatic soundtrack. The scene has decided this is a rivalry. Now you decide what kind.`
      ],
      choices: [
        { label: 'Show respect', fx: { trust: 2, followersPct: 2 },
          run: (c, s) => { if (s.rival) s.rival.tone = 'respect'; },
          then: c => `"${c.oppStar} is one of the best in the world right now. I'll be ready next time." Classy. ${c.oppStar} likes the post.` },
        { label: 'Call them out', fx: { followersPct: 9, trust: -2 },
          run: (c, s, h) => { if (s.rival) s.rival.tone = 'beef'; h.tweet(`@${String(c.oppStar).toLowerCase().replace(/\s+/g, '')} enjoy it while it lasts`); },
          then: c => `"Enjoy it while it lasts." ${c.oppStar} replies with a laughing emoji and a highlight of their goal. The internet grabs the popcorn.` },
        { label: 'Study every replay of them', fx: { form: 1, morale: -1 },
          run: (c, s) => { if (s.rival) s.rival.tone = 'study'; },
          then: c => `You watch every ${c.oppStar} replay you can find. You learn their favourite kickoff, their recovery habits, the challenge they always go for. Next time you'll know.` }
      ]
    },
    {
      key: 'rival_win', on: 'series', cat: 'Rivalry', kicker: 'Rivalry', pri: 76, cooldown: 10, arc: 'rivalry',
      when: (c, s) => c.rivalMeet && c.won && (c.rivalW || 0) <= 3,
      title: c => `You beat ${c.rival}'s team`,
      body: c => [
        `${c.club} ${c.score} ${c.opp}. ${c.rival} walks off the stage without shaking anyone's hand.`,
        `Head to head since the rivalry started: ${c.rivalW} wins for you, ${c.rivalL} for them.`
      ],
      choices: c => [
        { label: 'Handshake and respect', fx: { trust: 3, followersPct: 3 },
          then: `You go over to ${c.rival}'s side and offer your hand anyway. They take it. The photo becomes the image of the weekend.` },
        { label: 'Celebrate in their direction', fx: { followersPct: 10, trust: -3, morale: 3 },
          then: `You turn to ${c.rival}'s corner and do their own celebration back at them. The crowd explodes. Their fans will never forgive you, and your fans will never forget it.` },
        { label: 'Say nothing, just leave', fx: { form: 1, morale: 2 },
          then: 'You pack your peripherals and leave. The scoreboard says everything you would.' }
      ]
    },
    {
      key: 'rival_loss', on: 'series', cat: 'Rivalry', kicker: 'Rivalry', pri: 74, cooldown: 10, arc: 'rivalry',
      when: (c, s) => c.rivalMeet && !c.won && (c.rivalL || 0) <= 4 && (s.seen.rival_born || 0) > 0 && c.date !== (s.rival && s.rival.since),
      title: c => `${c.rival} wins round ${c.rivalMeets}`,
      body: c => [
        `${c.opp} ${c.oppWins}-${c.myWins} over ${c.club}. ${c.rival} finds you after the handshake line and says something only you can hear.`,
        `It's ${c.rivalW}-${c.rivalL} in their favour or yours, depending on who you ask, and right now you are not asking.`
      ],
      choices: c => [
        { label: 'Use it as fuel', fx: { form: 1, morale: -2 },
          then: 'You write what they said on a sticky note and put it on your monitor. It will stay there until you win.' },
        { label: 'Fire back online', fx: { followersPct: 6, trust: -3 },
          then: `You post the one moment you outplayed ${c.rival} in the whole series. Petty? Absolutely. The replies love it.` },
        { label: 'Congratulate them publicly', fx: { trust: 2, morale: -1 },
          then: `"Good series ${c.rival}. See you next time." It costs you something to type that. People respect it.` }
      ]
    },
    {
      key: 'rival_final', on: 'series', cat: 'Rivalry', kicker: 'The showdown', pri: 92, cooldown: 60, arc: 'rivalry',
      when: c => c.rivalMeet && c.isFinal,
      title: c => c.won ? `You beat ${c.rival} in the final` : `${c.rival} beat you in the final`,
      body: c => c.won ? [
        `The rivalry everyone wanted. A final. ${c.club} ${c.score} ${c.opp}, and when the last goal goes in you are already out of your chair.`,
        `${c.rival} sits staring at the screen for a long time. Then they stand up, walk across the stage and hold out a hand.`
      ] : [
        `The rivalry everyone wanted. A final. ${c.opp} win it ${c.oppWins}-${c.myWins}, and ${c.rival} lifts the trophy ten metres from where you are sitting.`,
        'You stay in your seat until the confetti stops falling.'
      ],
      choices: c => c.won ? [
        { label: 'Take the handshake', fx: { trust: 4, followersPct: 8, morale: 5 },
          then: `You shake hands. ${c.rival} says "this one's yours, next one's mine". You have never respected anyone more.` },
        { label: 'Lift the trophy in their direction', fx: { followersPct: 15, trust: -2, morale: 6 },
          then: 'The photo of you holding the trophy towards their bench becomes the most famous image of the season. Villain or icon, depending on who you support.' }
      ] : [
        { label: 'Congratulate them face to face', fx: { trust: 4, morale: -3, followersPct: 3 },
          then: `You walk over before the trophy lift and shake ${c.rival}'s hand. "You earned it." The broadcast catches all of it.` },
        { label: 'Walk straight off the stage', fx: { morale: -2, form: 1, followersPct: -2 },
          then: 'You do not watch the lift. You do not do interviews. You go straight to the bus and replay the series in your head all the way home.' }
      ]
    },
    {
      key: 'rival_settled', on: 'series', cat: 'Rivalry', kicker: 'Rivalry decided', pri: 70, cooldown: 365, arc: 'rivalry',
      when: (c, s) => c.rivalMeet && ((c.rivalW || 0) >= 4 || (c.rivalL || 0) >= 5),
      title: c => (c.rivalW || 0) >= 4 ? `You have ${c.rival}'s number` : `${c.rival} has your number`,
      body: c => [
        (c.rivalW || 0) >= 4 ? `${c.rivalW} wins to ${c.rivalL}. Whatever this rivalry was, it now has an answer, and it's you.`
          : `${c.rivalL} defeats to ${c.rivalW}. However hard you work, ${c.rival} keeps finding a way.`,
        'A podcast wants both of you on the same episode to talk about it.'
      ],
      choices: [
        { label: 'Do the podcast together', fx: { followersPct: 12, morale: 3 },
          run: (c, s) => { s.rival = null; s.nemesis = {}; },
          then: c => `Two hours of stories, arguments and one very honest moment about the final. You walk out almost friends with ${c.rival}. Almost.` },
        { label: 'Decline, the rivalry stays on stage', fx: { form: 1, trust: 2 },
          run: (c, s) => { s.rival = null; s.nemesis = {}; },
          then: 'Some things are better left unsaid. The rivalry fades into the history books, where it belongs.' }
      ]
    },
    {
      key: 'bogey_team', on: 'series', cat: 'Rivalry', kicker: 'Bogey team', pri: 57, cooldown: 60,
      when: (c, s) => !c.won && c.teamLossRun >= 3 && !c.rivalMeet,
      title: c => `${c.opp} have your number`,
      body: c => [`Third straight defeat to ${c.opp}. They seem to know exactly what ${c.club} is going to do before you do it.`, 'Someone on the analysis desk calls them "your kryptonite". It sticks.'],
      choices: [
        { label: 'Build a special game plan', fx: { trust: 3, form: 1 }, flags: { bogeyPlan: c => c.opp },
          then: c => `You spend a week with the coaching staff building a plan just for ${c.opp}. Next time, you'll be ready.` },
        { label: '"They are just another team."', fx: { morale: 3 },
          then: 'You refuse to give them any space in your head. Whether that works, the next meeting will tell you.' }
      ]
    },
    {
      key: 'bogey_broken', on: 'series', cat: 'Arc', kicker: 'Curse lifted', pri: 60, cooldown: 60,
      when: (c, s) => c.won && s.flags.bogeyPlan && s.flags.bogeyPlan === c.opp,
      title: c => `The ${c.opp} curse is over`,
      body: c => ['The special game plan worked. Every rotation, every kickoff call, every bait you rehearsed.', `${c.club} ${c.score} ${c.opp}. The kryptonite jokes stop tonight.`],
      choices: [
        { label: 'Credit the coaching staff', fx: { trust: 5 }, flags: { bogeyPlan: null },
          then: 'You make sure everyone knows who drew it up. The staff will remember that.' },
        { label: 'Post the scoreboard', fx: { followersPct: 6 }, flags: { bogeyPlan: null },
          then: 'No caption. None needed.' }
      ]
    },
    {
      key: 'revenge_old_club', on: 'series', cat: 'Transfer', kicker: 'Homecoming', pri: 68, cooldown: 60,
      when: c => c.formerClub,
      title: c => c.won ? `Beating ${c.opp}, your old club` : `Losing to ${c.opp}, your old club`,
      body: c => c.won
        ? [`${c.club} ${c.score} ${c.opp}. You know every one of their habits because you used to share a scrim room with them.`, 'Their fans boo every touch you take. By the end, some of them are clapping.']
        : [`${c.opp} ${c.oppWins}-${c.myWins}. Your old team beat you and their fans let you hear it the whole way.`, 'One of your old teammates finds you afterwards with a grin: "Miss us?"'],
      choices: c => c.won ? [
        { label: 'Refuse to celebrate', fx: { trust: 2, followersPct: 5 },
          then: 'You keep your hands down after the winner. Respect for the people who gave you a chance. Their fans notice.' },
        { label: 'Celebrate in front of their fans', fx: { followersPct: 10, morale: 4, trust: -2 },
          then: 'You cup your ear to the away section. You will never be welcome back there, and you have decided you do not care.' }
      ] : [
        { label: 'Laugh it off', fx: { morale: 2 },
          then: '"Not even a little." You both laugh. Some bridges are still standing.' },
        { label: 'Promise revenge next time', fx: { followersPct: 4, form: 1, morale: -1 },
          then: 'You circle the next meeting in your calendar.' }
      ]
    },

    // =====================================================================
    // MANAGER TRUST AND STANDING
    // =====================================================================
    {
      key: 'trust_low', on: 'trust', cat: 'Club', kicker: 'Thin ice', pri: 73, cooldown: 45,
      when: c => c.dir === 'low',
      title: c => `${c.mgr} is losing faith`,
      body: c => [`It's in the small things. ${c.mgr} stops asking your opinion in reviews. Your name is said less on the tactics board.`, 'One of the analysts pulls you aside: "You need to fix this with the boss. Soon."'],
      choices: [
        { label: 'Ask for honest feedback', fx: { trust: 6, morale: -3 },
          then: c => `You ask ${c.mgr} straight out what you need to do. You get a list. It's long and some of it stings. But it's a start.` },
        { label: 'Let your play do the talking', fx: { form: 1, trust: 1 },
          then: 'No meetings, no emails. Just early scrims and late reviews.' },
        { label: 'Ask your agent to sound out other clubs', fx: { trust: -3, request: true },
          then: c => `${c.agent} makes some quiet calls. Not quiet enough: ${c.mgr} hears about it by Friday.` }
      ]
    },
    {
      key: 'trust_high', on: 'trust', cat: 'Club', kicker: 'Trusted', pri: 60, cooldown: 90,
      when: c => c.dir === 'high',
      title: c => `${c.mgr} wants you to lead`,
      body: c => [`"I want you calling the plays." ${c.mgr} says it like it's nothing, but nobody at ${c.club} has been given that job this season.`, 'Shot-calling means the wins are on you, and so are the losses.'],
      choices: [
        { label: 'Accept the shot-calling', fx: { trust: 4, morale: 4, pressure: -0.2 }, flags: { shotcaller: true },
          then: 'Your voice is the first one in comms now. The others follow it. It is terrifying, and you love it.' },
        { label: 'Politely decline', fx: { morale: 2, trust: -1 },
          then: c => `"I play better when I can just play." ${c.mgr} understands, a little disappointed.` }
      ]
    },
    {
      key: 'standing_warned', on: 'standing', cat: 'Club', kicker: 'Final warning', pri: 86, cooldown: 60,
      when: c => c.kind === 'warned',
      title: 'Your place at the club is at risk',
      body: c => [`It isn't official, but it might as well be. ${poss(c.club)} staff have told your agent that your standing at the club is "under review".`, `${c.agent} doesn't sugar-coat it: "Turn it around in the next few weeks or they will start shopping you."`],
      choices: [
        { label: 'Promise to turn it around', fx: { trust: 4, pressure: -0.4, morale: -2 },
          then: 'You meet the staff yourself and promise them a different player from now on. They will be watching.' },
        { label: 'Tell your agent to prepare an exit', fx: { request: true, morale: 2 },
          then: c => `If they don't want you, you'll find someone who does. ${c.agent} starts making calls.` }
      ]
    },
    {
      key: 'standing_listed', on: 'standing', cat: 'Transfer', kicker: 'Transfer listed', pri: 88, cooldown: 90,
      when: c => c.kind === 'listed',
      title: c => `${c.club} have put you up for sale`,
      body: c => [`The club account doesn't announce it, but every agent in the region knows by lunchtime: ${c.club} are open to offers for you.`, 'Some of your teammates text you. Some very obviously do not.'],
      choices: [
        { label: 'Fight for your place', fx: { trust: 5, morale: -3, pressure: -0.5 },
          then: 'You tell the staff you are not leaving. They don\'t take you off the list, but they hear you.' },
        { label: 'Embrace it, find a new home', fx: { morale: 4, followersPct: 3 },
          then: c => `You post "new chapter loading" and ${c.agent}'s phone starts ringing.` }
      ]
    },
    {
      key: 'morale_low', on: 'morale', cat: 'Personal', kicker: 'Low', pri: 54, cooldown: 45,
      when: c => c.stage === 'restless' || c.stage === 'angry' || c.stage === 'wantsout',
      title: 'You are not enjoying this any more',
      body: c => ['You load into scrims and feel nothing. You used to count down to match days. Now you count down to them being over.', 'A friend from your ranked days messages to ask if you are OK.'],
      choices: [
        { label: 'Talk to someone about it', fx: { morale: 8, trust: 1 },
          then: 'You tell your friend the truth. Then you tell the team psychologist. Saying it out loud helps more than you expected.' },
        { label: 'Play some casual with old friends', fx: { morale: 6, form: -1 },
          then: 'A night of rumble, hoops and terrible mechanics with the people you started with. You remember why you love this game.' },
        { label: 'Push through it', fx: { form: 1, morale: -2 },
          then: 'You decide to grind through it. That works until it doesn\'t. You\'re not sure which this is yet.' }
      ]
    },

    // =====================================================================
    // TRANSFERS AND CONTRACTS
    // =====================================================================
    {
      key: 'offer_received', on: 'offer', cat: 'Transfer', kicker: 'Interest', pri: 77, cooldown: 14,
      title: c => `${c.offerClub} want you`,
      body: c => [`${c.agent} calls, a bit too excited: "${c.offerClub} have made an approach. They see you as a ${c.offerRole}."`, `It's in your inbox now. Before you answer, ${c.agent} wants to know how to play it in public.`],
      choices: [
        { label: 'Use it as leverage', fx: { trust: -3, followersPct: 4 }, flags: { leverage: true },
          then: c => `You make sure ${c.club} knows exactly who called. ${c.mgr} is not amused, but the staff suddenly ask about your contract.` },
        { label: 'Shut it down publicly', fx: { trust: 6, morale: 2 },
          then: c => `"I'm happy at ${c.club}." Loyalty plays very well inside the building. The offer is still in your inbox if you change your mind.` },
        { label: 'Keep it quiet and listen', fx: { morale: 1 },
          then: c => `You tell ${c.agent} to keep talking, quietly. The offer is waiting in your inbox.` }
      ]
    },
    // ---------- your squad (story-squad.js does the benching, selling and signing) ----------
    {
      key: 'squad_fit', on: 'squadFit', cat: 'Squad', kicker: 'The manager asks you', pri: 84, cooldown: 0,
      title: c => pick(c, [`Would ${c.who} fit in here?`, `${c.mgr} wants your opinion on ${c.who}`, `"What do you think of ${c.who}?"`]),
      body: c => [
        pick(c, [`${c.mgr} waves you over after practice and closes the door. "You've been playing well and I trust your eye. I'm thinking about ${c.who}. Would that work with you out there?"`,
          `A coffee with ${c.mgr}, just the two of you. "I don't ask many players this. ${c.who}: yes or no? You're the one who has to play with them."`,
          `${c.mgr} turns the laptop around. It's a ${c.who} replay. "Be honest. Is this what we're missing?"`]),
        c.free ? `${c.who} has no club, so it wouldn't cost a fee. It could be done ${c.when}.` : `${c.who} plays for ${c.from2}. It would cost about ${c.fee}, and it would happen ${c.when}.`,
        c.friend ? `You and ${c.who} get on well.` : c.foe ? `You and ${c.who} don't get on at all.` : null
      ],
      choices: c => [
        { label: 'Yes, get them', fx: { morale: 2 },
          then: `"Good. That's what I thought too." ${c.mgr} is already looking for a phone number. If it works out, it was your tip. If it doesn't, the same.`, run: (x, s, h) => h.squad('fit-yes', x) },
        c.weak ? { label: `Yes, in place of ${c.weak}`, fx: {},
          then: `${c.mgr} raises an eyebrow. "So it's ${c.who} in and ${c.weak} out. All right. That stays between us." Things like that rarely stay between two people.`, run: (x, s, h) => h.squad('fit-swap', x) } : null,
        c.alt ? { label: `I'd rather have ${c.alt}`, fx: {},
          then: `"${c.alt}? ${c.altFrom ? `From ${c.altFrom}.` : 'No club at the moment.'} I hadn't looked at that." ${c.mgr} writes the name down and underlines it twice.`, run: (x, s, h) => h.squad('fit-alt', x) } : null,
        { label: 'We\'re good as we are', fx: { morale: 2 },
          then: `"Fair enough. I like that you stand by them." Word gets around that you backed your team-mates.`, run: (x, s, h) => h.squad('fit-no', x) }
      ],
      ignored: c => `You never gave ${c.mgr} an answer about ${c.who}. The idea went back into the drawer.`
    },
    {
      key: 'squad_keep', on: 'squadKeep', cat: 'Squad', kicker: 'The manager asks you', pri: 83, cooldown: 0,
      title: c => pick(c, [`Should ${c.who} keep the place?`, `${c.mgr} asks about ${c.who}`, `"Be honest with me about ${c.who}"`]),
      body: c => [
        pick(c, [`${c.mgr} walks with you to the car park. "${c.who} isn't having the best time. You play next to them every week. What do you see?"`,
          `"Between us," says ${c.mgr}. "${c.inName} is knocking on the door and ${c.who} isn't giving me much right now. What would you do?"`]),
        c.losing ? 'The results haven\'t been good either, so something is going to change. It\'s a question of what.' : `Nothing has to change today. But ${c.mgr} is thinking about it, and wants to hear it from you.`
      ],
      choices: c => [
        { label: `Start ${c.inName}`, fx: {},
          then: `"Three series, then we look again." ${c.inName} is in and ${c.who} is out. ${c.who} will want to know why.`, run: (x, s, h) => h.squad('keep-bench', x) },
        { label: `Keep ${c.who} in`, fx: { morale: 2 },
          then: `"All right. I'll tell ${c.who} you said that." The next day ${c.who} is first in the practice room.`, run: (x, s, h) => h.squad('keep-stay', x) },
        c.sellable ? { label: 'It\'s time to sell', fx: {},
          then: `${c.mgr} says nothing for a moment. "That's a big call. But I asked." ${c.who} goes on the list for the next window.`, run: (x, s, h) => h.squad('keep-sell', x) } : null,
        { label: 'That\'s your decision', fx: {}, then: `"It is," says ${c.mgr}. "But I'd have liked to hear something." ${c.who} keeps the place for now.` }
      ],
      ignored: c => `You let the question about ${c.who} hang in the air. ${c.mgr} left the team as it was.`
    },
    {
      key: 'squad_new', on: 'squadNew', cat: 'Squad', kicker: 'New team-mate', pri: 78, cooldown: 0,
      title: c => pick(c, [`${c.who} has arrived`, `First day for ${c.who}`, `${c.who} signs for ${c.club}`]),
      body: c => [
        c.from2 ? `${c.who} walks in with a controller in one hand and a ${c.from2} bag in the other. Everybody at ${c.club} knows whose idea this was: yours.` : `${c.who} hasn't had a team for a while and it shows: forty minutes early on the first day. Everybody at ${c.club} knows whose idea this was: yours.`,
        'How do you start?'
      ],
      choices: c => [
        { label: 'Show them around', fx: { morale: 3 }, then: `You take ${c.who} past the practice room, the good coffee and the chair nobody should sit in. By lunch it feels like they've been here for months.`, run: (x, s, h) => h.squad('new-show', x) },
        { label: 'Straight into scrims', fx: {}, then: `Headsets on, no small talk. The first hour is chaos. In the second one ${c.who} starts being where you need them.`, run: (x, s, h) => h.squad('new-scrim', x) },
        { label: 'Give them some space', fx: { morale: 1 }, then: `You say hi and leave it at that. ${c.who} unpacks, plugs in and finds their own rhythm.` }
      ],
      ignored: c => `${c.who} settled in without much help from you.`
    },
    // ---------- loans and the transfer window (story-transfers.js does the moving) ----------
    {
      key: 'loan_offer', on: 'txLoan', cat: 'Transfer', kicker: 'Loan offer', pri: 88, cooldown: 0,
      title: c => `${c.club2} want you on loan`,
      body: c => [
        c.why === 'asked'
          ? `${c.agent} did what you asked: "I called everybody. ${c.club2} picked up first, ${c.rank}. They have a place for you."`
          : c.streak >= 3
            ? `${c.agent} calls before you're out of free play: "${c.streak} good games in a row and look who rings. ${c.club2}, ${c.rank}. They want you on loan."`
            : `${c.agent} calls: "${c.club2}, ${c.rank}. They've been going through your last games and they want you on loan."`,
        `It would be ${c.long}, until ${c.untilText}: ${c.events}. ${c.starts ? `${c.coach2} wants you in the starting three.` : 'You\'d start on the bench and fight for a place.'} Your contract with ${c.own} stays as it is, and you come back when it's over.`,
        c.big === 'worlds' ? "You read that right: the World Championship." : null
      ],
      choices: c => [
        { label: `Go to ${c.club2}`, fx: { morale: 3 },
          then: `${c.agent} gives them the nod. Now ${c.own} have to agree: they answer tomorrow.`,
          run: (x, s, h) => h.transfer('loan-yes', x) },
        c.starts
          ? { label: 'Yes, for better money', fx: { morale: 1 },
            then: c.bonusOk ? `${c.agent} plays it cool for an hour. ${c.club2} pay a quarter on top while you're there. Now ${c.own} have to agree.` : `${c.club2} laugh, politely. The wage stays what it is, but the place is yours if ${c.own} agree.`,
            run: (x, s, h) => h.transfer('loan-bonus', x) }
          : { label: 'Only if I start', fx: {},
            then: c.startOk ? `A long silence on the line. Then: "Fine. You start." Now ${c.own} have to agree: they answer tomorrow.` : `${c.coach2} won't promise it: "Nobody starts here before I've seen them in training." No deal, but they'll keep watching you.`,
            run: (x, s, h) => h.transfer(c.startOk ? 'loan-start' : 'loan-no', x) },
        { label: `Stay at ${c.own}`, fx: { trust: 5 },
          then: `You turn them down, and you make sure ${c.mgr} hears it from you. That counts for something here. ${c.club2} say they'll keep watching.`,
          run: (x, s, h) => h.transfer('loan-no', x) }
      ],
      ignored: c => `You never gave an answer. ${c.club2} looked somewhere else.`
    },
    {
      key: 'loan_start', on: 'move', cat: 'Transfer', kicker: 'On loan', pri: 92, cooldown: 0,
      when: c => c.loan && !c.back,
      title: c => `On loan at ${c.newClub}`,
      body: c => [
        `${c.oldClub} said yes. The jersey says ${c.newClub} now, the contract still says ${c.oldClub}. You're here until ${c.untilText}: ${c.events}.`,
        c.starts ? `${c.coach2} puts the line-up on the screen for the first meeting. You're in it.` : `${c.coach2} shakes your hand: "Show me something in training and you'll play."`
      ],
      choices: [
        { label: 'I want to make them keep me', fx: { trust: 4, morale: 1 }, flags: { loanAim: 'stay' },
          then: 'You say it out loud in the first meeting. Nobody laughs. Play like it and they\'ll call your agent.' },
        { label: 'I\'m here to play and to learn', fx: { form: 1, morale: 3 }, flags: { loanAim: 'learn' },
          then: 'New team, new habits, no baggage. You haven\'t felt this fresh in months.' },
        { label: c => `Tell the ${c.oldClub} fans you'll be back`, fx: { followersPct: 4 }, flags: { loanAim: 'back' },
          then: c => `"See you soon." The ${c.oldClub} fans promise to watch every match. The ${c.newClub} fans noticed too.` }
      ]
    },
    {
      key: 'loan_wants_you', on: 'loanEnd', cat: 'Transfer', kicker: 'End of the loan', pri: 91, cooldown: 0,
      when: c => c.want,
      title: c => `${c.club2} want to keep you`,
      body: c => [
        `The loan is over. ${c.line}`,
        `${c.coach2} has already called ${c.own}, and ${c.agent} has already called you: "They want to sign you, for good. Say the word and the offer is on the table tonight."`
      ],
      choices: c => [
        { label: 'Get it done', fx: { trust: -3, morale: 5 },
          then: `The offer is in your inbox: sign it, or push for more first. Then ${c.own} have to sell, and ${c.club2} are bidding well over the asking price.`,
          run: (x, s, h) => h.transfer('buy', x) },
        c.again ? { label: 'Another loan first', fx: { trust: -1 },
          then: `"Until ${c.untilText}, then we talk again," says ${c.agent}. ${c.own} sign it tomorrow.`,
          run: (x, s, h) => h.transfer('loan-again', x) } : null,
        { label: `Fight for my place at ${c.own}`, fx: { trust: 8, morale: 2 },
          then: `You thank ${c.club2} and go home. ${c.mgr} has watched every one of those games, and you walk back in as a different player.`,
          run: (x, s, h) => h.transfer('buy-no', x) }
      ],
      ignored: c => `You never called back, and ${c.club2} moved on. You're a ${c.own} player again.`
    },
    {
      key: 'loan_end', on: 'loanEnd', cat: 'Transfer', kicker: 'End of the loan', pri: 90, cooldown: 0,
      when: c => !c.want,
      title: c => c.early ? `Back at ${c.own} early` : `The loan at ${c.club2} is over`,
      body: c => [
        c.line,
        c.early ? `${c.club2} let you go without much noise. ${c.mgr} wants to know what happened.`
          : c.v === 'good' ? `You did well there. ${c.mgr} has seen it, and your place at ${c.own} is waiting.`
            : c.v === 'ok' ? `Not spectacular, not bad: you played, and that was the point. ${c.mgr} says it did you good.`
              : c.v === 'little' ? `You hardly got the chance to show anything. ${c.mgr} isn't holding that against you.`
                : `It didn't click. ${c.coach2} wishes you luck, and means it as goodbye.`
      ],
      choices: c => [
        { label: 'Put what I learned to work', fx: { form: 1, trust: 2 },
          then: 'You bring two new set pieces and a better warm-up home with you. The others pretend not to copy it.' },
        { label: `Ask ${c.mgr} where I stand`, fx: {},
          then: 'You knock on the door on your first day back. Check your Chats.',
          run: (x, s, h) => h.talk('manager', `${x.me} is back from a loan at ${x.club2} (${x.line}) and asks where they stand now. You are their manager at ${x.own}. Be honest, in two sentences.`, x.v === 'good' ? 'Where you stand? In my three, after what I saw. Don\'t make me regret it.' : 'You start where everyone starts: in training, on Monday. Win your place and it\'s yours.') }
      ]
    },
    {
      key: 'window_open', on: 'txWindow', cat: 'Transfer', kicker: 'Transfer window', pri: 82, cooldown: 30,
      title: 'The transfer window is open',
      body: c => [
        `Clubs can buy again${c.closesText ? `, until ${c.closesText}` : ''}. ${c.n ? `${c.watchers} have been asking about you.` : 'Nobody has asked about you yet, but every club is looking.'}`,
        `${c.agent}: "Tell me what you want and I'll work the phones."`
      ],
      choices: c => [
        { label: 'Find me a bigger club', fx: { trust: -3 },
          then: `"That's what I like to hear." ${c.agent} starts calling. It stays quiet for about a day, then ${c.mgr} hears about it.`,
          run: (x, s, h) => h.transfer('want', Object.assign({}, x, { want: 'up' })) },
        c.loans ? { label: 'Find me a loan with minutes', fx: { trust: -1 },
          then: `${c.agent} makes a list of teams where you'd play. "Give me a few days."`,
          run: (x, s, h) => h.transfer('search', x) } : { label: 'See what comes', fx: {},
          then: `You let ${c.agent} answer the phone and get back to training.`,
          run: (x, s, h) => h.transfer('want', Object.assign({}, x, { want: 'open' })) },
        { label: `I'm staying at ${c.club}`, fx: { trust: 6, morale: 2 },
          then: `You tell ${c.mgr} before anyone can ask. ${c.agent} puts the phone on silent until the window closes.`,
          run: (x, s, h) => h.transfer('want', Object.assign({}, x, { want: 'stay' })) }
      ],
      ignored: c => `You never told ${c.agent} what you want, so the phone stays on and the options stay open.`
    },
    {
      key: 'ask_release', on: 'askRelease', cat: 'Transfer', kicker: 'Contract', pri: 96, cooldown: 0,
      title: c => `Ask ${c.own} to let you go?`,
      body: c => [
        `You have ${c.seasons2 === 1 ? 'one season' : `${c.seasons2} seasons`} left here. If ${c.boss} agrees, your contract ends today and you're a free agent: no fee, and you pick from the clubs that call.`,
        `${c.agent}: "${c.yes >= 0.9 ? 'They\'d let you go without a fight.' : c.yes >= 0.7 ? 'I think they\'d say yes.' : c.yes >= 0.45 ? 'Could go either way, and they won\'t like the question.' : 'They need you. I\'d expect a no, and a bad week after it.'} Once you're out, there's no way back in."`
      ],
      choices: c => [
        { label: 'Ask to be released', chance: c.yes, fx: {},
          then: `${c.boss} signs the papers and shakes your hand. You're a free agent: the clubs that want you are on the Hub's home screen.`,
          run: (x, s, h) => h.transfer('release', x),
          failFx: { trust: -8, morale: -2 }, fail: `${c.boss} reads your message twice. "No. You have a contract here, and I need you." The rest of the meeting is very short.` },
        { label: 'Leave it', fx: {}, then: 'You close the laptop. Nobody ever has to know you thought about it.' }
      ],
      ignored: 'You never asked. The contract stays in the drawer.'
    },
    {
      key: 'new_club', on: 'move', cat: 'Transfer', kicker: 'New colours', pri: 90, cooldown: 0,
      when: c => !c.loan,
      title: c => `Welcome to ${c.newClub}`,
      body: c => [`It's done. The ${c.oldClub} chapter is over, and the jersey on the desk has ${c.newClub} printed across the front.`, 'The first team meeting is in an hour. You have time to decide who you want to be here.'],
      choices: [
        { label: 'Come in humble', fx: { trust: 5, morale: 2 },
          then: 'You introduce yourself to every member of staff, learn the analysts\' names, and ask more questions than you answer. A good first impression.' },
        { label: 'Promise trophies', fx: { followersPct: 10, pressure: 0.4 }, flags: { promisedTrophies: c => c.season },
          then: '"I came here to win titles." The fans love it. The bar has just been set.' },
        { label: 'Ask about the starting spot', fx: { morale: 3, trust: -2 },
          then: 'You ask the question everyone wants to ask and nobody does. The manager respects the ambition. Maybe.' }
      ]
    },
    {
      key: 'contract_signed', on: 'contract', cat: 'Transfer', kicker: 'Contract', pri: 63, cooldown: 30,
      title: 'Pen to paper',
      body: c => [`The contract is signed. ${c.club} have committed to you, and you to them.`, 'The club media team wants a signing photo.'],
      choices: [
        { label: 'Pose with the jersey', fx: { followersPct: 5, trust: 2 },
          then: 'The photo goes out with a fire emoji from the club account. Your family shares it four times each.' },
        { label: 'Just get back to training', fx: { trust: 3, form: 1 },
          then: 'Signing is not the finish line. You are scrimming within the hour.' }
      ]
    },
    {
      key: 'rumour_mill', on: 'day', cat: 'Media', kicker: 'Rumour mill', weight: 1.2, cooldown: 200,
      title: 'You are trending for the wrong reasons',
      body: c => [
        `A rumour account with a suspiciously good track record posts that "a top-four team" has been asking about you.`,
        `Your phone lights up. Fans of ${c.club} want an answer. Your agent ${c.agent} wants you to say nothing.`
      ],
      choices: [
        { label: 'Deny it', fx: { trust: 3 },
          then: c => `"Fake news. Happy at ${c.club}." Clean, quick, done.` },
        { label: '"Never say never."', fx: { followersPct: 6, trust: -4 },
          then: 'Three words, and now three clubs are asking your agent about your contract.',
          run: (c, s, h) => { if (c.mateId != null) h.talk(c.mateId, `A rumour says a top team wants ${c.me}, your teammate, and ${c.me} publicly said "never say never". You want to know if they are leaving.`, 'never say never?? 💀 bro'); } },
        { label: 'No comment', fx: { followersPct: 2 },
          then: 'You say nothing. The rumour runs for a few days, then the internet moves on.' }
      ]
    },

    {
      key: 'transfer_link', on: 'day', cat: 'Transfer', kicker: 'Transfer talk', weight: 1, cooldown: 170,
      when: c => c.bigClub && c.rating >= 70 && c.season >= 1,
      title: c => `${c.bigClub} linked with you`,
      body: c => [
        `${pick(c, ['Dani Brooks at The Boost Report', 'Mateo Ruiz at Kickoff Weekly', 'Sam Okafor at RL Pulse'])} reports that ${c.bigClub} have "made enquiries" about you.`,
        `${c.mate} has already sent you the link with three question marks. ${c.mgr} has not said anything yet, which is worse.`
      ],
      choices: [
        { label: "Tell your teammates it's nothing", fx: { trust: 2 },
          then: c => `You tell ${c.mate} you are going nowhere. Check your Chats.`,
          run: (c, s, h) => { if (c.mateId != null) h.talk(c.mateId, `There is a rumour ${c.bigClub} want to sign ${c.me}. ${c.me} told you it's nothing and they're staying. You're relieved but you tease them a bit.`, 'good. was about to fight someone 😂'); } },
        { label: 'Let it run', fx: { followersPct: 5, trust: -3, pressure: 0.1 },
          then: c => `You like the post and say nothing. ${c.bigClub} fans flood your mentions; ${c.mgr} notices.`,
          run: (c, s, h) => {
            if (c.mateId != null) h.talk(c.mateId, `There is a rumour ${c.bigClub} want to sign ${c.me}, your teammate, and ${c.me} liked the post instead of denying it. You are a bit hurt. Ask them straight.`, 'you liked the post?? so you\'re leaving or what');
            h.talk('manager', `A rumour says ${c.bigClub} want ${c.me}, and ${c.me} has not denied it. You are their manager. You are not happy, but stay professional. Ask them to keep their head on this team.`, `Seen the noise about ${c.bigClub}. Until someone tells me otherwise, you're my player. Act like it.`);
          } },
        { label: 'Ask your agent what is real', fx: { morale: 1 },
          then: c => `${c.agent} says there was a phone call, nothing more. A journalist has messaged you anyway.`,
          run: (c, s, h) => h.talk({ kind: 'journalist', key: pick(c, ['j:dani', 'j:mateo', 'j:sam']) }, `You reported that ${c.bigClub} enquired about ${c.me}. Message ${c.me} for a comment, politely but directly.`, `Hi ${c.me}, any comment on the ${c.bigClub} links? Happy to keep it off the record if you want.`) }
      ]
    },
    {
      key: 'contract_talks', on: 'day', cat: 'Transfer', kicker: 'Contract talks', weight: 1.4, cooldown: 150,
      when: c => c.contractLeft === 1 && c.hasClub,
      title: 'Your contract is running down',
      body: c => [
        `One season left on your deal at ${c.club}. ${c.agent} has had a first meeting with the club, and ${c.mgr} wants to hear from you directly.`,
        'How you play this will be remembered.'
      ],
      choices: [
        { label: 'Ask for a raise and a starting spot', fx: { trust: -2, morale: 3 },
          then: c => `You make your demands clear. ${c.mgr} is going to reply in your Chats.`,
          run: (c, s, h) => h.talk('manager', `In contract talks, ${c.me} asked for a raise and a guaranteed starting spot. You are their manager: noncommittal but open, and you want them to earn it on the pitch.`, `Heard what you asked for. Earn it over the next few weeks and we'll talk properly.`) },
        { label: 'Say you want to stay', fx: { trust: 4, morale: 1 },
          then: c => `You tell ${c.mgr} you want to stay at ${c.club}. It lands well.`,
          run: (c, s, h) => h.talk('manager', `${c.me} just told you, their manager, that they want to stay at ${c.club} in contract talks. You are pleased and want to keep them.`, `Good to hear. We want you here too. Leave the details to me and your agent.`) },
        { label: 'Keep your options open', fx: { trust: -4, followersPct: 2 },
          then: 'You say you want to see what is out there. Word gets around fast.',
          run: (c, s, h) => {
            h.talk('manager', `In contract talks, ${c.me} told you they are keeping their options open. You are their manager and you are annoyed, but you keep it short.`, `Options open? Fine. I'll remember that when I pick the team.`);
            h.talk({ kind: 'journalist', key: pick(c, ['j:mateo', 'j:sam', 'j:dani']) }, `You heard ${c.me} is not committing to a new contract at ${c.club}. Ask them about it.`, `Hearing you haven't committed to a new deal at ${c.club}. Is that fair to say?`);
          } }
      ]
    },
    {
      key: 'media_day', on: 'day', cat: 'Media', kicker: 'Media day', weight: 1.1, cooldown: 110,
      when: c => c.hasClub && c.season >= 1,
      title: c => `Media day at ${c.club}`,
      body: c => [
        `The league's media day. ${pick(c, ['Dani Brooks from The Boost Report', 'Mateo Ruiz from Kickoff Weekly', 'Sam Okafor from RL Pulse'])} has asked for ten minutes with you.`,
        `It is a real interview: you answer in your own words, and whatever you say ends up in print.`
      ],
      choices: [
        { label: 'Do the interview', fx: {},
          then: c => `The interview is waiting in your Chats. Three questions, on the record.`,
          run: (c, s, h) => {
            const key = pick(c, ['j:dani', 'j:mateo', 'j:sam']);
            const topic = c.rivalName ? `${poss(c.club)} season, and ${c.me}'s rivalry with ${c.rivalName}` : c.counters && c.counters.streak <= -2 ? `${poss(c.club)} bad run of form` : `${poss(c.club)} season and ${c.me}'s own form`;
            const q = c.rivalName ? `Let's start with ${c.rivalName}. What is it between you two?` : `How would you sum up ${poss(c.club)} season so far?`;
            h.interview(key, topic, q);
          } },
        { label: 'Give them the usual lines', fx: { trust: 1, followersPct: -1 },
          then: '"We take it one game at a time." Nobody will remember it, which was the point.' },
        { label: 'Skip it', fx: { trust: -2, followersPct: 1 },
          then: c => `You skip media day. ${c.mgr} gets an email from the league about it.` }
      ]
    },
    // =====================================================================
    // MEDIA AND PERSONAL
    // =====================================================================
    {
      key: 'swept_presser', on: 'series', cat: 'Media', kicker: 'Swept', pri: 59, cooldown: 30,
      when: c => c.swept && c.bestOf >= 5,
      title: c => `${c.opp} sweep ${c.club}`,
      body: c => [`${c.score}. Not a single game. In the press room, the first question is: "What went wrong?"`, 'Every camera is pointed at you.'],
      choices: [
        { label: 'Credit the opponent', fx: { trust: 2, followersPct: 2 },
          then: c => `"${c.opp} were better in every part of the game today." Honest and graceful. Nobody can clip it into anything ugly.` },
        { label: 'Blame the setup and the lag', fx: { morale: 3, trust: -3, followersPct: -2 },
          then: 'The organisers release a statement saying the servers were fine. That was a mistake.' },
        { label: 'Promise a response', fx: { pressure: 0.2, morale: 2 }, flags: { promisedResponse: true },
          then: '"Watch the next series." Short. The pressure is on, but you put it there yourself.' }
      ]
    },
    {
      key: 'response_delivered', on: 'series', cat: 'Arc', kicker: 'Response', pri: 57, cooldown: 30,
      when: (c, s) => s.flags.promisedResponse,
      title: c => c.won ? 'The response you promised' : 'The response never came',
      body: c => c.won
        ? [`You told everyone to watch the next series. ${c.club} ${c.score} ${c.opp}. Promise kept.`]
        : [`You told everyone to watch the next series. They did: ${c.opp} won ${c.oppWins}-${c.myWins}.`, 'The press-room clip is back.'],
      choices: c => c.won ? [
        { label: 'Point back at the clip', fx: { followersPct: 7, morale: 3 }, flags: { promisedResponse: false },
          then: 'You quote-tweet your own press conference: "told you." It gets more likes than the match highlight.' },
        { label: 'Stay level', fx: { trust: 3 }, flags: { promisedResponse: false },
          then: 'You just say the team responded well. You already made your point on the stage.' }
      ] : [
        { label: 'Own it', fx: { trust: 2, morale: -2 }, flags: { promisedResponse: false },
          then: '"I said watch the next one. You watched. We weren\'t good enough." Hard to argue with.' },
        { label: 'Keep your head down', fx: { followersPct: -3 }, flags: { promisedResponse: false },
          then: 'You decline every interview for a week. The memes fade eventually.' }
      ]
    },
    {
      key: 'viral_clip', on: 'series', cat: 'Media', kicker: 'Viral', pri: 45, cooldown: 30,
      when: c => c.appeared && c.goals >= 3,
      title: 'Your clip is everywhere',
      body: c => [`One of your goals against ${c.opp} is all over the internet. ${pick(c, ['A ceiling shot nobody saw coming.', 'A flip reset that hung in the air for a full second.', 'A double tap off the backboard while being demoed.'])}`, 'Even pros who have never heard of you are quote-tweeting it.'],
      choices: [
        { label: 'Repost with a cocky caption', fx: { followersPct: 12, trust: -1 },
          then: 'You post it with "light work". The replies split between love and rage, and both count as engagement.',
          run: (c, s, h) => h.tweet('light work') },
        { label: 'Shout out the pass', fx: { followersPct: 6, trust: 2, morale: 2 },
          then: c => `"None of that happens without ${c.mate}'s pass." ${c.mate} pins your post to their profile.` },
        { label: 'Stay off the internet', fx: { morale: 3, form: 1 },
          then: 'You turn off your notifications and go back to training. The clip goes viral with or without you.' }
      ]
    },
    {
      key: 'toxic_replies', on: 'series', cat: 'Media', kicker: 'The replies', pri: 44, cooldown: 40,
      when: c => !c.won && c.appeared && c.streak <= -2 && c.goals === 0,
      title: 'The comment section turns',
      body: c => [`Scoreless against ${c.opp}. Your mentions are full of people who have never hit Champ telling you to retire.`, 'One reply has two thousand likes. You read it four times.'],
      choices: [
        { label: 'Mute everything and move on', fx: { morale: 3 },
          then: 'Mute words, mute accounts, close the app. The noise is gone and your head is clearer for it.' },
        { label: 'Clap back', fx: { followersPct: 7, trust: -2, morale: -2 },
          then: 'You quote-tweet the worst one with your rank history. Satisfying for an hour. Exhausting for a week.' },
        { label: 'Log off for a week', fx: { morale: 7, followersPct: -3 },
          then: 'Seven days offline. You come back lighter. Your engagement does not.' }
      ]
    },
    {
      key: 'podcast_invite', on: 'day', cat: 'Media', kicker: 'Podcast', weight: 1, cooldown: 220,
      title: 'A podcast wants you on',
      body: c => ['One of the biggest Rocket League podcasts has invited you on next week. Two hours, no topics off-limits.', `They make it clear they want to ask about life at ${c.club}.`],
      choices: [
        { label: 'Talk about the grind', fx: { followersPct: 6, morale: 2 },
          then: 'You talk about the 3am ranked sessions, the nerves, the ups and downs. Listeners love how honest it is.' },
        { label: 'Spill some club drama', fx: { followersPct: 14, trust: -8, pressure: 0.3 },
          then: c => `You tell the story about the scrim argument. And the one about the bootcamp house. By Tuesday, ${c.mgr} has heard the episode. Twice.` },
        { label: 'Politely decline', fx: { trust: 1 },
          then: 'Not this time. Maybe when you have a trophy to talk about.' }
      ]
    },
    {
      key: 'sponsor_dm', on: 'day', cat: 'Media', kicker: 'Sponsor', weight: 1, cooldown: 220,
      when: c => true,
      title: 'A brand slides into your DMs',
      body: c => ['A peripheral brand you have never heard of offers you money to post about their new controller. The controller is... fine.', 'The money is better than fine.'],
      choices: [
        { label: 'Take the deal', fx: { moneyW: 2, followersPct: -1 },
          then: 'One post, one stream mention, one cheque. A few followers roll their eyes at the ad. Your wallet does not.' },
        { label: 'Only if you can use it in scrims first', chance: 0.6, fx: { moneyW: 1, trust: 1 },
          then: 'You test it for a week. It holds up. You post an honest review and they pay anyway.',
          failFx: { morale: -1 }, fail: 'You try it for a week. The stick drift is impossible to ignore. You turn the deal down.' },
        { label: 'Decline', fx: { trust: 1, morale: 1 },
          then: 'Your setup stays your setup.' }
      ]
    },
    {
      key: 'fan_letter', on: 'day', cat: 'Personal', kicker: 'Fan mail', weight: 0.8, cooldown: 240,
      title: 'A letter from a young fan',
      body: c => ['The club forwards you an actual paper letter. A twelve-year-old has drawn your car, badly, and written that they started playing because of you.', '"When I grow up I want to be on a team like you."'],
      choices: [
        { label: 'Send a signed jersey', fx: { moneyW: -0.3, morale: 5, followersPct: 2 },
          then: 'You sign the jersey and add a note. Their parent posts a video of them opening it. You watch it more times than you will admit.' },
        { label: 'Invite them to watch a match', fx: { morale: 6, followersPct: 4, trust: 1 },
          then: 'They sit in the front row at the next series with a sign twice their size. You wave at them before every game.' }
      ]
    },
    {
      key: 'veteran_question', on: 'day', cat: 'Personal', kicker: 'The veteran', weight: 0.7, once: true,
      when: c => c.age >= 30,
      title: '"How long can you keep going?"',
      body: c => [`At ${c.age}, you are older than most of the casting desk. A young reporter asks, with all respect, how many more seasons you have in you.`, 'The room goes quiet.'],
      choices: [
        { label: '"As long as I keep winning."', fx: { followersPct: 6, pressure: 0.2 },
          then: 'The quote ends up on a banner in the crowd at the next event.' },
        { label: '"Age is just a number on a birth certificate."', fx: { morale: 4, followersPct: 3 },
          then: 'The room laughs. You get a new nickname from the scene.' },
        { label: 'Talk about mentoring the younger players', fx: { trust: 5 },
          then: c => `You talk about what you have learned and what you want to pass on to players like ${c.mate}. The staff notice.` }
      ]
    },
    {
      key: 'mentor_request', on: 'day', cat: 'Squad', kicker: 'Mentor', weight: 0.8, cooldown: 200,
      when: c => c.mateId != null,
      title: c => `${c.mate} asks for help`,
      body: c => [`${c.mate} catches you after scrims. They have been struggling with their defensive rotations and want to know if you can help.`, 'It means extra time you will not spend on your own game.'],
      choices: [
        { label: 'Spend evenings with them', fx: { trust: 4, morale: 2, form: -1 },
          then: c => `You run 1v1s and defensive drills with ${c.mate} every evening for a week. Their rotations get noticeably sharper. Your own training suffers a little, but you have a friend for life.` },
        { label: 'Send them your favourite training packs', fx: { trust: 1 },
          then: 'Quick, helpful, and it costs you nothing. They appreciate it.' },
        { label: 'Say you are too busy', fx: { form: 1, trust: -2 },
          then: c => `"Maybe another time." ${c.mate} nods. It isn't mentioned again.` }
      ]
    },

    // =====================================================================
    // BIG STAGE
    // =====================================================================
    {
      // The question comes from story-buildup.js, with three answers to it. What you say is judged after the match.
      key: 'big_match_press', on: 'bigMatch', cat: 'Big stage', pri: 94, cooldown: 0,
      // A captain already has the team talk before this one; only a final gets both.
      when: (c, s) => c.isFinal || !(s.capt && s.capt.on && s.capt.talkFx === c.fixtureId),
      kicker: c => c.isFinal ? 'Before the final' : 'Before the match',
      title: c => c.isFinal ? `The final: ${c.mine} v ${c.opp}` : `${cap(c.stageName) || 'Match day'}: ${c.mine} v ${c.opp}`,
      body: c => [
        `${c.event}, best of ${c.bestOf}. ` + pickOf(c.v, [
          `${c.reporter} from ${c.outlet} catches you on the way to your setup and holds out a microphone.`,
          `One last stop before warm-up: the press corner. ${c.reporter} from ${c.outlet} has time for a single question.`,
          `The camera light goes on. ${c.reporter} from ${c.outlet} is standing next to it.`,
          `${c.reporter} from ${c.outlet} has been waiting by the practice room for half an hour, for one question.`
        ]),
        `"${c.ask}"`
      ],
      choices: c => [
        { label: `"${c.bold}"`, fx: { followersPct: 3, pressure: 0.1 }, run: (cc, s, h) => h.press(c, 'bold', c.bold),
          then: pickOf(c.v + 1, ['The clip is everywhere within the hour. Now you have to back it up.', `${c.reporter} raises an eyebrow and writes it down word for word. ${c.opp} will see it before they log in.`, 'You hear someone behind the camera say "oh, that\'s the headline". It is.']) },
        { label: `"${c.calm}"`, fx: { trust: 1 }, run: (cc, s, h) => h.press(c, 'calm', c.calm),
          then: pickOf(c.v + 2, [`${c.mgr} nods from the back of the room. No headlines, no problems.`, `A good answer, given by someone who has a match to play. ${c.reporter} thanks you and lets you go.`, `It won't trend, but ${c.opp}'s players will notice it too.`]) },
        { label: `"${c.light}"`, fx: { morale: 3 }, run: (cc, s, h) => h.press(c, 'light', c.light),
          then: pickOf(c.v + 3, ['The whole press corner laughs, and so do you. Your shoulders drop for the first time today.', `${c.reporter} tries to ask a follow-up and can't stop laughing.`, `${c.mate} is still repeating it during warm-up.`]) },
        { label: 'Walk past, headset on', fx: { form: 0.2, followersPct: -1 }, run: (cc, s, h) => h.press(c, 'none', null),
          then: 'You point at your headset and keep walking. The match is the only thing in your head.' }
      ]
    },
    {
      key: 'big_event_soon', on: 'eventSoon', cat: 'Big stage', kicker: c => c.eventKind === 'worlds' ? 'Worlds' : 'Major', pri: 71, cooldown: 20,
      when: c => c.bigStage,
      title: c => `${/\d$/.test(c.event) ? c.event : 'The ' + c.event} is days away`,
      body: c => [
        `${c.club} will be at ${c.event}. ${c.eventKind === 'worlds' ? 'The World Championship. The event every player dreams about.' : 'A Major: big arena, big crowd, big stakes.'}`,
        `${c.mgr} gives the squad one choice for how to spend the final days.`
      ],
      choices: [
        { label: 'Intense bootcamp', fx: { moneyW: -1, form: 1, morale: -1 },
          then: 'Twelve-hour days in a rented bootcamp house. You will arrive sharp, tired and very sick of each other.' },
        { label: 'Rest and reset', fx: { morale: 6 },
          then: 'Light scrims, long sleeps, one team dinner. You will arrive fresh.' },
        { label: 'Lean into media day', fx: { followersPct: 10, form: -1 },
          then: 'Photo shoots, hype videos, a player-cam feature. Your face is on the event poster. Your training time is not.' }
      ]
    },
    {
      key: 'trophy', on: 'eventDone', cat: 'Big stage', kicker: 'Champions', pri: 95, cooldown: 0,
      when: c => c.champion,
      title: c => `${c.club} win ${c.event}!`,
      body: c => [
        `Confetti everywhere. ${c.club} are champions of ${c.event}${c.mvpMe ? ', and you are the event MVP' : ''}.`,
        c.flags && c.flags.promisedTrophies ? 'When you joined you promised trophies. Here is the first.' : 'Your hands are shaking when they give you the trophy.'
      ],
      choices: [
        { label: 'Lift it for the fans', fx: { followersPct: 15, morale: 8 }, flags: { promisedTrophies: null },
          then: 'You lift it towards the crowd and the noise is unlike anything you have ever heard. That photo will be on your wall forever.' },
        { label: 'Hand it to the manager first', fx: { trust: 8, morale: 6 }, flags: { promisedTrophies: null },
          then: c => `You walk the trophy to ${c.mgr} before anyone else touches it. ${c.mgr} is crying. Nobody will ever let them forget it.` },
        { label: 'Call home before anything else', fx: { morale: 10, followersPct: 5 }, flags: { promisedTrophies: null },
          then: 'Before the interviews, before the photos, you find a quiet corner and call the people who drove you to your first LAN.' }
      ]
    },
    {
      key: 'final_heartbreak', on: 'eventDone', cat: 'Big stage', kicker: 'Heartbreak', pri: 84, cooldown: 0,
      when: c => !c.champion && c.place === 2,
      title: c => `Runners-up at ${c.event}`,
      body: c => [`So close. ${c.club} finish second at ${c.event}. Silver medals feel heavier than you expect.`, 'You watch the other team lift the trophy from the side of the stage.'],
      choices: [
        { label: 'Use it as fuel', fx: { form: 1, morale: -2 }, flags: { fuel: true },
          then: 'You make the losing scoreboard your phone background. Every time you unlock your phone, you remember.' },
        { label: 'Be proud of the run', fx: { morale: 5, trust: 2 },
          then: 'Second out of the whole field. You make sure the team celebrates that tonight. The trophies can wait.' }
      ]
    },
    {
      key: 'big_event_exit', on: 'eventDone', cat: 'Big stage', kicker: 'Eliminated', pri: 69, cooldown: 0,
      when: c => c.bigStage && !c.champion && c.place > 2,
      title: c => `Out of ${/\d$/.test(c.event) ? '' : 'the '}${c.event}`,
      body: c => [`${c.club} finish ${ord(c.place)} at ${c.event}. The flight home is long and very quiet.`, 'The analysts are already asking what changes the roster needs.'],
      choices: [
        { label: 'Lead the team review', fx: { trust: 4, morale: -2 },
          then: 'You put the VODs on the big screen and go through every mistake, starting with your own.' },
        { label: 'Take a proper break', fx: { morale: 6, form: -1 },
          then: 'A week away from everything. You come back hungry.' },
        { label: 'Thank the travelling fans', fx: { followersPct: 6, morale: 2 },
          then: 'You record a video thanking everyone who travelled. The comments are kinder than you deserve.' }
      ]
    },
    {
      key: 'event_deep_run', on: 'eventDone', cat: 'Big stage', kicker: 'Deep run', pri: 50, cooldown: 0,
      when: c => !c.bigStage && !c.champion && c.place >= 3 && c.place <= 4,
      title: c => `Top four at ${c.event}`,
      body: c => [`${c.club} finish ${ord(c.place)} at ${c.event}. Not a trophy, but people are starting to take you seriously.`],
      choices: [
        { label: 'Aim higher out loud', fx: { followersPct: 5, pressure: 0.2 },
          then: '"Next time, we win it." Ambition is contagious.' },
        { label: 'Quietly build on it', fx: { trust: 3, form: 1 },
          then: 'You save the VOD of the semi-final loss and study it all week.' }
      ]
    },

    // =====================================================================
    // MILESTONES
    // =====================================================================
    {
      key: 'rating_mark', on: 'rating', cat: 'Milestone', kicker: 'Levelling up', pri: 52, cooldown: 0,
      title: c => `You hit ${c.mark} overall`,
      body: c => [
        `The latest ratings update has you at ${c.mark}. ${c.mark >= 85 ? 'That is world-class territory. Kids are copying your settings.' : c.mark >= 75 ? 'That is a real pro rating. Other teams scout you now.' : 'All those extra hours are finally showing up in the numbers.'}`
      ],
      choices: [
        { label: 'Share it with the fans', fx: { followersPct: 5 },
          then: 'You post the rating card. Somebody says it should be higher. You agree.' },
        { label: 'Set the next target', fx: { form: 1 },
          then: c => `You write ${c.mark + 5} on a sticky note and put it on your monitor.` }
      ]
    },
    {
      key: 'follower_mark', on: 'followers', cat: 'Milestone', kicker: 'Milestone', pri: 40, cooldown: 0,
      title: c => `${c.markText} followers`,
      body: c => [`You just passed ${c.markText} followers. ${c.mark >= 100000 ? 'You are a genuine name in the scene now.' : c.mark >= 10000 ? 'People recognise your username at events.' : 'Your little corner of the internet keeps growing.'}`],
      choices: [
        { label: 'Run a giveaway', fx: { moneyW: -0.5, followersPct: 6 },
          then: 'A controller and a signed jersey. The giveaway post gets more replies than anything you have ever posted.' },
        { label: 'Post a thank-you', fx: { followersPct: 2, morale: 2 },
          then: 'A short, honest thank-you post. It means more to you than to them, probably.',
          run: (c, s, h) => h.tweet(c.markText + ' of you now. thank you, genuinely.') }
      ]
    },
    {
      key: 'goal_mark', on: 'goals', cat: 'Milestone', kicker: 'Milestone', pri: 46, cooldown: 0,
      when: c => c.mark >= 50,
      title: c => `${c.mark} career goals`,
      body: c => [`That one was goal number ${c.mark}. The club puts together a compilation of every one of them.`],
      choices: [
        { label: 'Pick a favourite publicly', fx: { followersPct: 4 },
          then: 'You pick one from your first season. Nobody else remembers it. That is why it is your favourite.' },
        { label: 'Thank everyone who assisted', fx: { trust: 3, morale: 2 },
          then: 'You list every player who ever set you up. It takes a while.' }
      ]
    },
    {
      key: 'title_earned', on: 'title', cat: 'Milestone', kicker: 'New title', pri: 47, cooldown: 0,
      title: 'A new title for your banner',
      body: c => ['A new player title has been added to your profile. It will sit under your name in every lobby from now on.'],
      choices: [
        { label: 'Equip it straight away', fx: { followersPct: 3, morale: 2 },
          then: 'You equip it immediately and queue a casual match just to show it off.' },
        { label: 'Save it for a special occasion', fx: { morale: 1 },
          then: 'Some things are worth saving.' }
      ]
    },

    // =====================================================================
    // IN-GAME MOMENTS (from the BakkesMod plugin)
    // =====================================================================
    {
      key: 'moment_highlight', on: 'moment', cat: 'Media', kicker: 'Highlight', pri: 66, cooldown: 12,
      when: c => c.kind === 'highlight',
      title: c => `Your ${c.what} is going viral`,
      body: c => [
        `The ${c.what} you scored has been clipped, slowed down and posted by every highlight account going. Your notifications have not stopped since you left the server.`,
        `${c.mgr} sends a single message: "Nice. Now do it again in a final."`
      ],
      choices: [
        { label: 'Post the clip with a cocky caption', fx: { followersPct: 8, trust: -1 },
          then: 'You post it with "just a normal touch." It becomes your most-liked post. Some pros quote it with a skull.',
          run: (c, s, h) => h.tweet(`just a normal ${c.what} 🤷`) },
        { label: 'Credit the training-pack grind', fx: { followersPct: 4, trust: 2, form: 1 },
          then: 'You reply to the clip account: "hundreds of hours in free play for that one." Respect pours in.' },
        { label: 'Keep it low-key', fx: { morale: 3, trust: 2 },
          then: 'You let the clip speak for itself. The staff like that you didn\'t make it about you.' }
      ]
    },
    {
      key: 'moment_mistakes', on: 'moment', cat: 'Media', kicker: 'Rough night', pri: 64, cooldown: 14,
      when: c => c.kind === 'mistakes',
      title: c => `${c.count} goals came from your mistakes`,
      body: c => [
        `The fans have done the analysis for you. ${c.count} of the goals ${c.club} conceded started with a touch of yours, and the clips are all over your mentions.`,
        `In the review session, ${c.mgr} pauses the VOD on each one and waits for you to talk.`
      ],
      choices: [
        { label: 'Own every one of them', fx: { trust: 4, morale: -3 },
          then: '"That\'s on me. That\'s on me. That one\'s on me too." It\'s painful. It\'s also the fastest way out of the hole.' },
        { label: 'Point at the rotations around you', fx: { trust: -3, morale: 2 },
          then: c => `You argue nobody was covering. ${c.mate} folds their arms. The review goes on a lot longer than planned.` },
        { label: 'Book extra defensive drills', fx: { form: 1, morale: -1 },
          then: 'Shadow defence, clears under pressure, first touches off the wall. You will not give that ball away again. Hopefully.' }
      ]
    },

    // =====================================================================
    // YOUR REAL MATCHES (runs across the matches you play in Rocket League)
    // =====================================================================
    {
      key: 'rl_drought', on: 'rlrun', cat: 'Form', kicker: 'Goal drought', pri: 68, cooldown: 20,
      when: c => c.kind === 'drought',
      title: c => `${c.n} matches without a goal`,
      body: c => [
        `Four career matches in a row and your name hasn't been on the scoresheet once. The stats accounts have noticed, and so has ${c.mgr}.`,
        `${c.mate} tells you not to worry about it. The way ${c.mate} says it, they are a little worried about it.`
      ],
      choices: [
        { label: 'Extra shooting drills after practice', fx: { form: 1, morale: -1 },
          then: 'Power shots, redirects, open-net finishing. Hundreds of them. Your wrists hurt. The net will not know what hit it.' },
        { label: 'Play for the team: assists and saves', fx: { trust: 2, followersPct: -1 },
          then: c => `You tell ${c.mgr} you will be the one making the plays, not finishing them. The staff love it. Your highlight reel does not.` },
        { label: 'Ignore it, goals come in waves', fx: { morale: 2, trust: -1 },
          then: 'You mute the stats accounts and play your game. Confidence is half of finishing anyway.' }
      ]
    },
    {
      key: 'rl_drought_over', on: 'rlrun', cat: 'Form', kicker: 'Drought over', pri: 70, cooldown: 10,
      when: c => c.kind === 'drought_over',
      title: c => `The drought ends after ${c.n} matches`,
      body: c => [
        `${c.n} matches without a goal, and then it finally goes in. The bench is on its feet. You aren't even sure how you celebrated.`,
        'The same accounts that counted the drought are now posting the goal.'
      ],
      choices: [
        { label: 'Celebrate like you won a Major', fx: { followersPct: 4, morale: 3 },
          then: 'You run the length of the stage, knee slide and all. It is a lot for one goal. Nobody minds.' },
        { label: 'Dedicate it to the fans who stuck with you', fx: { followersPct: 3, trust: 1 },
          then: '"For everyone who kept the faith." The post does numbers. The faithful feel seen.' },
        { label: 'Quote the doubters', fx: { followersPct: 5, trust: -2 },
          then: 'You find the "is he washed?" post and reply with the clip. Petty? Yes. Satisfying? Also yes.',
          run: (c, s, h) => h.tweet('drought? what drought') }
      ]
    },
    {
      key: 'rl_hot', on: 'rlrun', cat: 'Form', kicker: 'On fire', pri: 69, cooldown: 25,
      when: c => c.kind === 'hot',
      title: c => `${c.goals} goals in your last ${c.n} matches`,
      body: c => [
        `You have scored in every one of your last ${c.n} matches. ${c.goals} goals in total. Opponents have started double-covering you in rotations.`,
        `${c.agent} has already sent you a message: "We should talk about what this is worth."`
      ],
      choices: [
        { label: 'Let your agent push for a performance bonus', fx: { moneyW: 2, trust: -1 },
          then: c => `${c.agent} gets you a bonus for the run. ${c.mgr} pays it, but you can tell they did not enjoy the meeting.` },
        { label: 'Stay hungry, change nothing', fx: { form: 1, morale: 2 },
          then: 'Same warm-up, same snacks, same seat on the bus. You are not touching anything while it\'s working.' },
        { label: 'Credit the setup play', fx: { trust: 2, followersPct: 2 },
          then: c => `In your interview you talk only about ${c.mate}'s passing. It's half true and entirely the right thing to say.` }
      ]
    },
    {
      key: 'rl_errors', on: 'rlrun', cat: 'Form', kicker: 'Analysis', pri: 67, cooldown: 25,
      when: c => c.kind === 'errors',
      title: () => 'The analyst finds a pattern',
      body: c => [
        `Three matches in a row, a goal against has started with your touch. ${c.count} in total. The analyst has cut them into one video and booked a room.`,
        `${c.mgr} is in the room too. So is a very large screen.`
      ],
      choices: [
        { label: 'Watch every clip, take notes', fx: { form: 1, trust: 2, morale: -2 },
          then: 'It is the longest forty minutes of your career. But by the end you can see it: you are challenging too early, every time.' },
        { label: 'Ask for time with the sports psychologist', fx: { morale: 3, money: -150 },
          then: 'You pay for extra sessions yourself. The mistakes are not about mechanics. They never were.' },
        { label: '"It\'s variance. It\'ll even out."', fx: { morale: 1, trust: -3 },
          then: c => `${c.mgr} pauses the video and looks at you for a long time. The meeting ends early. That is not a good sign.` }
      ]
    },
    {
      key: 'rl_mech_milestone', on: 'rlrun', cat: 'Milestone', kicker: 'Mechanics', pri: 66, cooldown: 5,
      when: c => c.kind === 'mech',
      title: c => `${c.n} mechanical goals in your career`,
      body: c => [
        `Flip resets, ceiling shots, double taps: that is ${c.n} goals in real matches you would not see from most pros. Your favourite is the ${c.fav} (${c.favCount} of them).`,
        'A coaching site wants you to break it down for them. A peripheral brand wants it in a montage. Your teammates want you to pass more.'
      ],
      choices: [
        { label: 'Record a tutorial', fx: { followersPct: 6, form: -1 },
          then: c => `"How I hit the ${c.fav}, explained." It becomes required viewing in ranked. Your opponents have watched it too.` },
        { label: 'Do the sponsored montage', fx: { moneyW: 2, followersPct: 3 },
          then: 'Slow motion, bass drops, your best goals. You get paid, and the edit is genuinely fire.' },
        { label: 'Keep your secrets', fx: { trust: 1, morale: 2 },
          then: 'Some things should stay in free play. Your opponents will just have to keep guessing.' }
      ]
    },

    // =====================================================================
    // SOCIALS (your replies to the posts about you)
    // =====================================================================
    {
      key: 'reply_beef', on: 'reply', cat: 'Rivalry', kicker: 'Beef', pri: 64, cooldown: 14,
      when: c => c.kind === 'beef_start',
      title: c => `You and ${c.whoName} are going at it`,
      body: c => [
        `Your reply to ${c.whoName} has taken off. The quote posts are choosing sides, and someone has already made a "${c.me} vs ${c.whoName}" thumbnail.`,
        `${c.mgr} sends one line: "Is this going to be a thing?"`
      ],
      choices: c => [
        { label: 'Double down', fx: { followersPct: 4, trust: -2 },
          then: `You post a clip of your best goal with the caption "for ${c.whoName}." It is now definitely a thing.`,
          run: (cc, s, h) => h.tweet(`some of us let our game talk. @${String(c.whoName).toLowerCase().replace(/[^a-z0-9_]/g, '')} 🤫`) },
        { label: 'Squash it in DMs', fx: { trust: 2, morale: 1 },
          then: `You message ${c.whoName} directly. A few lines later it's "gg, see you in the bracket" from both sides. Grown-up stuff.`,
          run: (cc, s) => { if (s.beefs) delete s.beefs[c.whoId]; } },
        { label: 'Let your game do the talking', fx: { form: 1 },
          then: `You don't post again. Next time you play ${c.whoName}'s team, the scoreboard can answer.` }
      ]
    },
    {
      key: 'beef_match', on: 'series', cat: 'Rivalry', kicker: 'Beef', pri: 72, cooldown: 7,
      when: (c, s) => {
        if (!c.appeared) return false;
        const b = Object.values(s.beefs || {}).find(x => x.teamId === c.oppId);
        if (!b) return false;
        c.beefName = b.name; c.beefId = b.id;
        return true;
      },
      title: c => c.won ? `Receipts for ${c.beefName}` : `${c.beefName} gets the last word`,
      body: c => c.won
        ? [`${c.club} ${c.score} ${c.opp}. After everything that was said online, you won the one argument that counts.`, `${c.beefName} logs off without posting. Your mentions are a party.`]
        : [`${c.opp} ${c.oppWins}-${c.myWins} ${c.club}. ${c.beefName} won, and ${c.beefName}'s first post is a screenshot of your reply from last week.`, 'Your mentions are not a party.'],
      choices: c => c.won
        ? [
          { label: 'Post the scoreboard', fx: { followersPct: 5, trust: -1 },
            then: `One image, no caption. ${c.beefName}'s fans hate it. Your fans frame it.`,
            run: (cc, s, h) => h.tweet(`${c.score}. that's the post.`) },
          { label: 'Handshake, it\'s over', fx: { trust: 2, followersPct: 2 },
            then: `You find ${c.beefName} after the match and shake hands. "Good games." It's done, and it ends well for you.`,
            run: (cc, s) => { if (s.beefs) delete s.beefs[c.beefId]; } },
          { label: 'Say nothing at all', fx: { morale: 3 },
            then: 'Silence is louder. Everyone knows what the result means.' }
        ]
        : [
          { label: 'Congratulate them publicly', fx: { trust: 2, followersPct: 1 },
            then: `"Fair play ${c.beefName}, you were better today." The beef ends, and you come out of it looking like the adult.`,
            run: (cc, s) => { if (s.beefs) delete s.beefs[c.beefId]; } },
          { label: 'Blame the lag', fx: { followersPct: -2, morale: 1 },
            then: 'The ping graph you post shows nothing unusual. The replies are brutal.' },
          { label: 'Go quiet and get to work', fx: { form: 1, morale: -2 },
            then: `You mute ${c.beefName}'s name and book extra scrims. Next time.` }
        ]
    },
    {
      key: 'reply_hot_head', on: 'reply', cat: 'Media', kicker: 'Media team', pri: 63, cooldown: 45,
      when: c => c.kind === 'hot_head',
      title: () => 'The club\'s media team calls',
      body: c => [
        `${c.n} clap-backs at fans in three weeks. The club's media officer has a printout of every one of them.`,
        '"We love the personality. We do not love the screenshots ending up in sponsor meetings."'
      ],
      choices: [
        { label: 'Promise to tone it down', fx: { trust: 2, morale: -1 },
          then: 'You agree to count to ten before replying. You get to about four most days. It\'s progress.' },
        { label: 'Your account, your voice', fx: { trust: -3, followersPct: 3 },
          then: 'You tell them the fans like you because you are real. They like that less than the fans do.' },
        { label: 'Let your agent run the account for a while', fx: { trust: 1, followersPct: -2 },
          then: c => `${c.agent} takes over your posting. Your feed is now 80% sponsor codes. Calm, though.` }
      ]
    },
    {
      key: 'reply_bond', on: 'reply', cat: 'Squad', kicker: 'Duo', pri: 62, cooldown: 30,
      when: c => c.kind === 'bond',
      title: c => `You and ${c.whoName}: the duo`,
      body: c => [
        `Fans have started calling you and ${c.whoName} a duo. Every assist between you gets clipped, and you keep hyping each other up online.`,
        'The club\'s content team wants to lean into it.'
      ],
      choices: c => [
        { label: 'Room together at events', fx: { morale: 3, form: 1 },
          then: `Late-night replay sessions with ${c.whoName}. Your rotations together are getting telepathic.` },
        { label: 'Start a duo stream', fx: { followersPct: 5, moneyW: 1 },
          then: `Two hours of ranked and banter with ${c.whoName}. Chat is ruthless. The numbers are great.` },
        { label: 'Keep it professional', fx: { trust: 1 },
          then: 'Good teammates, not best friends. It works fine.' }
      ]
    },
    {
      key: 'reply_showboat', on: 'reply', cat: 'Club', kicker: 'Manager', pri: 63, cooldown: 45,
      when: c => c.kind === 'showboat',
      title: () => 'Less posting, more playing',
      body: c => [
        `${c.mgr} has seen your replies under the highlight clips. All of them.`,
        '"The goals are great. The attitude under the goals, I could do without."'
      ],
      choices: [
        { label: '"Fair, I\'ll calm down."', fx: { trust: 2, followersPct: -1 },
          then: 'You go quiet online for a while. It helps more than you expected.' },
        { label: '"The fans love it."', fx: { trust: -2, followersPct: 3 },
          then: c => `${c.mgr} says the fans don't pick the lineup. Point taken, on both sides.` },
        { label: '"Then I\'ll back it up next match."', fx: { morale: 2 }, flags: { promisedResponse: true },
          then: 'Big words. Now you have to deliver them.' }
      ]
    },

    // =====================================================================
    // SEASON
    // =====================================================================
    {
      key: 'season_review', on: 'season', cat: 'Season', kicker: 'New season', pri: 93, cooldown: 0,
      title: c => `Season ${c.to} begins`,
      body: c => {
        return [
          `Season ${c.from} is in the books${c.grade ? `, and ${c.gradeBy} gave yours ${/^[AF]/.test(c.grade) ? 'an' : 'a'} ${c.grade}` : ''}. A new season starts today at ${c.club}.`,
          c.flags && c.flags.promisedTrophies ? 'You promised trophies when you arrived. The fans have not forgotten.' : 'Before the first scrim, everyone at the club is asked what they want from this season.'
        ];
      },
      choices: [
        { label: 'Chase silverware', fx: { pressure: 0.3, morale: 3, followersPct: 3 }, flags: { ambition: 'trophies' },
          then: 'You write "TROPHIES" on the whiteboard in the scrim room. Nobody wipes it off.' },
        { label: 'Keep improving', fx: { form: 1, trust: 3 }, flags: { ambition: 'growth' },
          then: 'You set personal targets with the coaching staff. Small steps, every week.' },
        { label: 'Enjoy the ride', fx: { morale: 6 }, flags: { ambition: 'joy' },
          then: 'You remind yourself that you are being paid to play a video game. You plan to enjoy every minute.' }
      ]
    },
    {
      key: 'upset_win', on: 'series', cat: 'Form', kicker: 'Giant killers', pri: 53, cooldown: 30,
      when: c => c.won && c.upset,
      title: c => `${c.club} stun ${c.opp}`,
      body: c => [`Nobody gave ${c.club} a chance against ${c.opp}. ${c.score} at the end, and the favourites are left staring at their monitors.`, 'The casters call it the upset of the event.'],
      choices: [
        { label: '"We believed even if nobody else did."', fx: { followersPct: 7, morale: 3 },
          then: 'Perfect underdog soundbite. The clip goes out with dramatic music.' },
        { label: '"We are not underdogs."', fx: { trust: 2, pressure: 0.2, followersPct: 3 },
          then: 'Confidence. The expectations go up, and you welcomed them in.' }
      ]
    }
  ];
}

if (typeof module !== 'undefined') module.exports = { storyCatalogue };
