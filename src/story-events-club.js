'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: the cards for story-club.js. Captain, promises, your money in the club, your own events, and the days
// around the tournaments. Same format as story-events.js. h.club(what, c) does the part that is more than numbers.

function clubCatalogue(api) {
  const A = api || {};
  const pickOf = (n, list) => list[Math.abs(Math.round(Number(n) || 0)) % list.length];
  const the = name => /^(open\b|the\b)/i.test(name) || /\d$/.test(name) && !/^RLCS/.test(name) ? String(name) : 'the ' + name;
  const The = name => { const t = the(name); return t.charAt(0).toUpperCase() + t.slice(1); };
  const ord = n => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  const says = (what, extra) => (c, s, h) => h.club(what, extra ? Object.assign({}, c, typeof extra === 'function' ? extra(c) : extra) : c);
  const where = c => c.host ? c.host : 'the arena';
  const talk = how => c => A.talkText ? A.talkText(c, how) : '';

  return [
    // =====================================================================
    // CAPTAIN
    // =====================================================================
    {
      key: 'captain_ask', on: 'captainAsk', cat: 'Captain', kicker: 'The armband', pri: 88, cooldown: 30,
      title: c => c.again ? 'The captaincy is yours again, if you want it' : `${c.mgr} wants you as captain`,
      body: c => [
        `${c.mgr} closes the door and gets to the point. "I've watched how you are with the others, and I've watched how you play. I want you to be the captain of ${c.club}."`,
        c.oldName ? (c.oldMad ? `Until now that was ${c.oldName}. ${c.oldName} doesn't know about this conversation yet.` : `Until now that was ${c.oldName}, who says it's fine either way.`) : 'The team has been without one for a while.',
        'Captains give the talk before the big matches, look after the others, and the manager listens to them more. They also get the blame first.'
      ],
      choices: c => [
        { label: 'Take it', fx: { morale: 6, followersPct: 4 }, run: says('cap-yes'),
          then: `You shake on it. ${c.mgr} tells the team the same afternoon, and there is a photo of you with the armband on every channel ${c.club} has.` },
        c.oldName && { label: `Take it, with ${c.oldName} as vice-captain`, fx: { morale: 4, followersPct: 2 }, run: says('cap-vice'),
          then: `You go to ${c.oldName} first, before anybody announces anything. "Do this with me." ${c.oldName} thinks about it for a second and nods. It's the best first decision you could make.` },
        { label: 'Not now', fx: { form: 0.3 }, run: says('cap-no'),
          then: `"I'd rather just play for now." ${c.mgr} looks disappointed but gets it. The question will come back.` }
      ]
    },
    {
      key: 'captain_talk', on: 'captainTalk', cat: 'Captain', pri: 97, cooldown: 0,
      kicker: c => c.isFinal ? 'Captain, before the final' : 'Captain, before the match',
      title: c => c.isFinal ? `The final against ${c.opp}. They're waiting for you to say something` : `Ten minutes until ${c.opp}`,
      body: c => [c.room, 'You are the captain. Read the room, then say what they need to hear.'],
      choices: [
        { label: '"Breathe. It\'s the same game we play every day."', run: says('talk-calm'), then: talk('calm') },
        { label: '"Look at me. We are not losing this one."', run: says('talk-fire'), then: talk('fire') },
        { label: '"We haven\'t won anything yet. Phones away."', run: says('talk-feet'), then: talk('feet') },
        { label: '"One last time: kickoffs, rotations, who goes when."', run: says('talk-plan'), then: talk('plan') }
      ]
    },
    {
      key: 'captain_mate', on: 'captainMate', cat: 'Captain', kicker: 'Captain', pri: 72, cooldown: 14,
      title: c => c.bad === 'form' ? `${c.who} can't hit a ball right now` : `${c.who} has gone quiet`,
      body: c => [
        c.bad === 'form' ? pickOf(c.v, [`${c.who} missed three open nets in this morning's scrim and didn't even get angry about it. That's the part that worries you.`, `Nothing works for ${c.who} at the moment. The touches are heavy, the challenges are late, and everybody sees it.`])
          : pickOf(c.v, [`${c.who} turns up, plays, and leaves. No jokes, no voice chat after scrims. Yesterday you saw "left the group" and then "joined the group" two minutes later.`, `${c.who} used to be the loud one. For two weeks now you've heard "nice" and "my bad" and nothing else.`]),
        'The others are looking at you. This is what a captain is for.'
      ],
      choices: c => [
        { label: 'Take them out for food, no Rocket League talk', fx: { moneyW: -0.1 }, run: says('mate-out'),
          then: `You end up in a burger place until midnight. You hear about a sick dog, a bad landlord and nothing about rotations. The next day ${c.who} is the first one online.` },
        { label: 'Go through the replays together', run: says('mate-vod'),
          then: c.bad === 'form' ? `Two hours, one problem: ${c.who} has been turning in too early. You find it in the fourth replay and fix it in the fifth.` : `You open the first replay and ${c.who} sighs. Wrong tool. It wasn't about the game.` },
        { label: 'Cover for them on the pitch for a while', run: says('mate-cover'),
          then: `You take the ugly jobs, the long rotations and the bad kickoffs, and leave ${c.who} the fun ones. It costs you a bit of your own game. ${c.who} notices.` },
        { label: 'Be hard on them', run: says('mate-tough'),
          then: () => (A.toughWorked && A.toughWorked(c)) ? `"You're better than this and you know it." It goes very quiet. Then ${c.who} plays the angriest, best scrim of the year.` : `"You're better than this and you know it." ${c.who} looks at you, takes the headset off and walks out. That was not what they needed.` }
      ]
    },
    {
      key: 'captain_row', on: 'captainRow', cat: 'Captain', kicker: 'Captain', pri: 74, cooldown: 30,
      title: c => `${c.a} and ${c.b} aren't speaking`,
      body: c => [
        pickOf(c.v, [
          `It started with a kickoff. ${c.a} went, ${c.b} went too, and the ball went in. Since then they call the score to each other and nothing else.`,
          `${c.b} posted a clip where ${c.a} looks terrible. "It was a joke." ${c.a} didn't laugh, and changed the Wi-Fi password.`,
          `${c.a} says ${c.b} streams until four in the morning and then sleeps through scrims. ${c.b} says ${c.a} isn't their mother. Both have a point.`,
          `It's about who sits where. ${c.a} has had the seat by the window since day one. ${c.b} got there first this morning and won't move.`,
          `They both think they should take the first kickoff. They've now lost two scrims because both of them went, and one because nobody did.`,
          `Somebody ate somebody's food. You wish it was a better story than that, but ${c.a} and ${c.b} haven't said a word to each other in two days.`
        ]),
        'Both have already been to you to explain why the other one is wrong.'
      ],
      choices: c => [
        { label: 'Put them in one room until it\'s sorted', run: says('row-sit'), fx: { morale: 2 },
          then: 'It takes forty minutes. First nothing, then shouting, then somebody laughs. They come out with one set of rules and half a pizza.' },
        { label: `${c.a} is right`, run: says('row-a'), then: `You say it out loud, and ${c.a} is grateful. ${c.b} nods, says "okay, captain" and means something else.` },
        { label: `${c.b} is right`, run: says('row-b'), then: `You say it out loud, and ${c.b} is grateful. ${c.a} nods, says "okay, captain" and means something else.` },
        { label: `Let ${c.mgr} deal with it`, run: says('row-boss'),
          then: `${c.mgr} gives them both the same speech. It stops, officially. Both of them know it landed on your desk first.` }
      ]
    },
    {
      key: 'captain_voice', on: 'captainVoice', cat: 'Captain', kicker: 'Captain', pri: 68, cooldown: 30,
      title: c => pickOf(c.v, ['The team wants a day off', 'Nobody likes the new schedule', 'The team wants its say', 'Phones in a box', 'One more sponsor day']),
      body: c => [
        pickOf(c.v, [
          `${c.a} comes to you as the captain. "We've done eleven days in a row. Can you ask ${c.mgr} for Sunday?" ${c.mgr} has already booked scrims for Sunday.`,
          `${c.mgr} wants scrims to start at nine in the morning. ${c.a} wants to know if you can talk some sense into somebody, because at nine nobody here can hit a ball.`,
          `${c.mgr} has changed the kickoff plays without asking anybody. ${c.a} and the others hate them, and now they are all looking at you.`,
          `${c.mgr} wants everybody's phone in a box during practice, all day. ${c.a} has a girlfriend, a group chat and a problem with that. "You're the captain. Say something."`,
          `A sponsor wants the whole team for a day of filming, three days before a match. ${c.mgr} has already said yes. ${c.a} would rather practise, and so would everybody else.`
        ])
      ],
      choices: c => [
        { label: 'Back the team', fx: { trust: -1, morale: 2 }, run: says('voice-team'), then: `You go in and say it plainly: the team isn't having it. ${c.mgr} gives in, and isn't happy about how it went. The others are.` },
        { label: `Back ${c.mgr}`, run: says('voice-boss'), then: `"It stays as it is, and I want everybody there." They do it. Nobody brings you coffee for a week, but the work gets done.` },
        { label: 'Find something in the middle', fx: { morale: 1 }, run: says('voice-deal'), then: pickOf(c.v, ['Half of Sunday off, and a short scrim in the evening. Nobody is thrilled and everybody can live with it.', 'Eleven instead of nine. Both sides say they won.', 'You keep two of the new plays and throw out the third. The third one was terrible anyway.', 'Phones in the box during scrims, and out of it during breaks. The box gets a name by the end of the week.', 'Half a day of filming, and everybody is back for the evening scrims. The sponsor gets fewer videos and better ones.']) }
      ]
    },
    {
      key: 'captain_lost', on: 'captainLost', cat: 'Captain', kicker: 'The armband', pri: 86, cooldown: 0,
      title: c => `${c.nextName} is the new captain`,
      body: c => [
        c.why === 'bench' ? `"I can't have a captain who isn't on the pitch." ${c.mgr} says it kindly. It doesn't help.`
          : c.why === 'team' ? `"They don't follow you any more, and I can't fix that for you." ${c.mgr} has been putting this talk off for days, and you can tell.`
          : `"I gave you three weeks." ${c.mgr} doesn't sit down. "I need somebody I can count on."`,
        `${c.nextName} takes over from today. You can earn it back.`
      ],
      choices: c => [
        { label: `Hand it over properly`, fx: { trust: 2, morale: -3 }, run: says('team-up'), then: `You give ${c.nextName} the armband in front of everybody and say they'll do it well. It costs you something. People remember how you did it.` },
        { label: 'Say nothing and train', fx: { form: 1, morale: -5 }, then: 'You put the headset on and don\'t take it off until dark. Nobody dares to ask.' },
        { label: 'Tell them they\'re making a mistake', fx: { trust: -4, morale: 2, followersPct: 2 }, then: `"Maybe," says ${c.mgr}. "But it's mine to make." The story is online before dinner.` }
      ]
    },

    // =====================================================================
    // PROMISES
    // =====================================================================
    {
      key: 'promise_ask', on: 'promiseAsk', cat: 'Promise', kicker: 'On the record', pri: 79, cooldown: 0,
      title: c => `What are you promising for ${the(c.event)}?`,
      body: c => [
        pickOf(c.v, [`${c.reporter} from ${c.outlet} has the recorder running. "Everybody says they take it one game at a time. I don't want that. What do you promise for ${the(c.event)}?"`,
          `"One sentence for the front page," says ${c.reporter} from ${c.outlet}. "What will ${c.club} do at ${the(c.event)}?"`,
          `${c.reporter} from ${c.outlet} is collecting predictions for ${the(c.event)}. Yours goes next to your photo.`]),
        c.last ? `${c.reporter} turns a page. "${c.last} So?"` : 'Whatever you say, people will come back to it.'
      ],
      choices: c => [
        { label: '"We\'re winning it."', fx: { followersPct: 4, pressure: 0.1 }, run: says('promise', { pk: 'win', pq: 'We\'re winning it.' }), then: `${c.reporter} underlines it twice. "Thank you, that's the headline." It is written down now.` },
        { label: '"Top four. Hold me to it."', fx: { followersPct: 2 }, run: says('promise', { pk: 'top4', pq: 'Top four. Hold me to it.' }), then: 'A promise you can keep, and one you can be held to. They will.' },
        { label: `"I'll score ${c.n} goals."`, fx: { followersPct: 2 }, run: says('promise', { pk: 'goals', pq: `I'll score ${c.n} goals.` }), then: `Somebody sets up a counter on Socials within the hour. It says 0 of ${c.n}.` },
        { label: '"No promises."', fx: { morale: 1 }, then: `${c.reporter} sighs and closes the notebook. Nothing to live up to, nothing to talk about.` }
      ]
    },
    {
      key: 'word_kept', on: 'wordKept', cat: 'Promise', kicker: 'You said it', pri: 90, cooldown: 0,
      title: c => c.kind === 'win' ? 'You said you\'d win it. You won it' : c.kind === 'top4' ? 'You said top four' : `You said ${c.n}. You scored ${c.goals}`,
      body: c => [
        `"${c.quote}" The quote from before ${the(c.event)} is back everywhere, and this time the replies are all the same: they called it.`,
        c.kept >= 3 ? `That makes ${c.kept} promises kept. When you say something now, people believe it.` : c.broken ? 'A few people had their screenshots ready for the other outcome. They have gone very quiet.' : `${c.mgr} has printed the headline and stuck it on the fridge.`
      ],
      choices: c => [
        { label: 'Post the quote and the result', fx: { followersPct: 10, morale: 5, moneyW: 0.8 }, then: 'No caption. It doesn\'t need one. A sponsor you had never heard of wants your face on a controller by the evening.',
          run: (cc, s, h) => h.tweet(pickOf(c.v, ['said what i said.', 'told you.', 'i don\'t do predictions. i do promises.'])) },
        { label: 'Thank the team', fx: { followersPct: 4, morale: 6 }, run: says('team-up'), then: `"I said it. They did it." ${c.mate} puts it on the wall of the practice room.` },
        { label: 'Say what comes next', fx: { followersPct: 6, pressure: 0.1 }, run: says('promise-next'), then: 'You don\'t even let them finish the question. The next one is on the record now too.' }
      ]
    },
    {
      key: 'word_broken', on: 'wordBroken', cat: 'Promise', kicker: 'You said it', pri: 86, cooldown: 0,
      title: c => c.missed ? `You promised to ${c.promised}. You're not even going` : c.kind === 'goals' ? `You said ${c.n}. It was ${c.goals}` : `"${String(c.quote).length > 60 ? 'We\'re winning it' : c.quote}"`,
      body: c => [
        c.missed ? `The teams for ${the(c.event)} are out, and ${c.club} aren't one of them. "${c.quote}" That's what you said. Everybody has found it again.` : c.kind === 'goals' ? `The counter stopped at ${c.goals} of ${c.n}. Somebody has framed it.` : `You promised to ${c.promised} at ${the(c.event)}. ${c.club} finished ${c.place ? ord(c.place) : 'nowhere near it'}. The quote is doing more numbers today than it did on the day you said it.`,
        c.broken >= 3 ? `That's ${c.broken} now. There is an account that only posts your promises.` : 'A microphone appears in front of you. "Do you still stand by what you said?"'
      ],
      choices: c => [
        { label: '"That\'s on me."', fx: { trust: 1, morale: -2, followersPct: 2 }, then: 'No excuses, no "but". The interview is eleven seconds long, and it\'s the one thing from that day people like you for.' },
        { label: '"Next one, then."', fx: { followersPct: 4, pressure: 0.2 }, run: says('promise-next'), then: 'You can hear somebody behind the camera laugh. They write it down. Here we go again.' },
        { label: 'Make fun of yourself', fx: { followersPct: 4, trust: -1, morale: 2 }, then: 'Your own post gets more laughs than all the others put together. It takes the sting out of it.',
          run: (cc, s, h) => h.tweet(c.missed ? 'bold of me to make plans for an event i\'m watching on tv' : c.kind === 'goals' ? `i can play or i can count. not both` : pickOf(c.v, ['in my defence, i didn\'t say WHICH year', 'new policy: i only make promises after the event', 'ok who let me near a microphone'])) },
        { label: 'Say the others let you down', fx: { followersPct: -4, trust: -3 }, run: says('team-down'), then: `You hear yourself say it and know straight away. ${c.mate} has already seen it.` }
      ]
    },

    // =====================================================================
    // YOUR MONEY, YOUR OWN EVENTS
    // =====================================================================
    {
      key: 'kid_done', on: 'kidDone', cat: 'Club', kicker: 'Money well spent', pri: 70, cooldown: 0,
      title: c => `${c.who} is better than a month ago`,
      body: c => [
        `The coaching you paid for is over. ${c.who} was rated ${c.from} when it started${c.to > c.from ? ` and is at ${c.to} now` : ''}. ${c.inThree ? 'In the last scrims it was hard to miss.' : 'In the last scrim against you, they won the first two games.'}`,
        `${c.who} turns up at your door with a present. It's a mug. It says "World's Okayest Mentor".`
      ],
      choices: c => [
        { label: 'Use the mug on stream', fx: { followersPct: 4, morale: 3 }, run: says('kid-up'), then: 'Four hundred people ask where they can buy one.' },
        { label: `Tell ${c.mgr} to keep an eye on them`, fx: { trust: 1 }, run: says('kid-up'), then: `"Already am," says ${c.mgr}. ${c.who} hears about it within the hour and can't sit still for the rest of the day.` },
        { label: 'Keep training together', fx: { form: 0.5 }, run: says('kid-up'), then: `Every Tuesday and Thursday from now on. You're not sure anymore who is teaching who.` }
      ]
    },
    {
      // You wrote this one yourself (c.own holds it).
      key: 'own_event', on: 'ownEvent', cat: 'Your event', kicker: 'Written by you', pri: 85, cooldown: 0,
      title: c => JSON.parse(c.own).title,
      body: c => JSON.parse(c.own).text.split(/\n+/).map(t => t.trim()).filter(Boolean),
      choices: c => JSON.parse(c.own).choices.map(x => ({
        label: x.t, fx: ((A.FX || {})[x.fx] || [])[1] || {}, run: says('own', { code: x.fx }),
        then: x.then || { fansUp: 'People like it. A lot.', fansDown: 'It doesn\'t go down well online.', moraleUp: 'That felt good.', moraleDown: 'You think about it for the rest of the day.', formUp: 'The next day everything on the pitch works.', formDown: 'Your head isn\'t in the game for a while.', moneyUp: 'It pays.', moneyDown: 'It wasn\'t cheap.', matesUp: 'The others love it.', matesDown: 'The others are not impressed.' }[x.fx] || 'And that was that.'
      }))
    },

    // =====================================================================
    // THE TOURNAMENTS: THE DRAW, THE DAYS BEFORE, THE DAYS THERE
    // =====================================================================
    {
      key: 'show_draw', on: 'showDraw', cat: 'RLCS', kicker: 'The draw', pri: 78, cooldown: 0,
      title: c => `Group ${c.group}: ${c.t1}, ${c.t2}${c.t3 ? ', ' + c.t3 : ''}`,
      body: c => [
        `The draw for ${the(c.event)} is live and the whole team is around one screen. ${c.club} come out in Group ${c.group}, with ${c.t1} and ${c.t2} as the names everybody looks at.`,
        c.hard === 'hard' ? pickOf(c.v, [`"Oh no," says ${c.a}. The desk is already calling it the group of death.`, `${c.a} reads the names twice and puts the phone down. Every expert has an arrow pointing at your group.`, `It goes quiet in the room. "Well," says ${c.mgr}, "at least we won't have to wait for the good teams."`]) : c.hard === 'easy' ? `${c.a} tries not to smile and fails. The desk says you should be through this one without breaking a sweat.` : `${c.b} shrugs. "Could be worse. Could be better."`
      ],
      choices: c => [
        { label: c.hard === 'hard' ? '"Good. Let\'s get them early."' : '"We\'ll go through as first."', fx: { followersPct: 4, pressure: 0.1 }, run: says('team-warm'), then: `The camera was on you. It's the clip they use for the trailer, and ${c.t1} have seen it as well.` },
        { label: 'Start on the replays tonight', fx: { form: 0.5, morale: -1 }, run: says('team-warm'), then: `${c.t1}, all of their last ten series, two pots of coffee. By three in the morning you know what they do on every kickoff.` },
        { label: '"It\'s a group. You have to win it anyway."', fx: { trust: 1 }, then: `${c.mgr} nods and turns the stream off. Back to work.` }
      ]
    },
    {
      key: 'show_travel', on: 'showTravel', cat: 'RLCS', kicker: 'On the way', pri: 66, cooldown: 0,
      title: c => c.host ? `The flight to ${c.host}` : 'The flight out',
      body: c => [pickOf(c.v, [
        `Your controllers are in a bag, and the bag is on the way to a different country. The airline says "by tomorrow, probably". You play in three days.`,
        `Four hours of delay. ${c.a} is asleep on a suitcase, ${c.b} has started a tournament of card games with two complete strangers, and ${c.mgr} is on the phone with everyone.`,
        `There's a whole team from another region on your plane. Nobody says anything for an hour. Then somebody gets out a laptop and two controllers.`
      ])],
      choices: c => pickOf(c.v, [
        [{ label: 'Buy a new controller and get used to it', fx: { moneyW: -0.1, form: 0.3 }, then: 'It feels wrong for a day and fine after that. Your own bag arrives the evening before the first match. You keep the new one.' },
          { label: `Borrow ${c.a}'s spare`, fx: { morale: 3 }, run: says('team-up'), then: `The left stick pulls a little. You win the scrim anyway, and ${c.a} tells everybody it was the controller.` }],
        [{ label: 'Join the card game', fx: { morale: 5 }, run: says('team-up'), then: `You lose everything you have, which is eleven sweets. ${c.b} is unbearable about it for the whole flight.` },
          { label: 'Sleep while you can', fx: { form: 0.5 }, then: 'Headphones, hood, gone. You get off the plane as the only one who knows what day it is.' }],
        [{ label: 'Take the second controller', fx: { morale: 4, followersPct: 3 }, then: 'Forty minutes of 1v1 above the clouds. You win by one. Both teams agree it never happened, and somebody posts it anyway.' },
          { label: 'Watch how they play', fx: { form: 0.6 }, then: 'You don\'t say a word. You just look over the seat and take notes in your head.' }]
      ])
    },
    {
      key: 'show_photo', on: 'showPhoto', cat: 'RLCS', kicker: 'Media day', pri: 66, cooldown: 0,
      title: c => `Photos for ${the(c.event)}`,
      body: c => [`Smoke machine, red light, a man who says "give me angry" every four seconds. This is the picture they will show every time your name comes up at ${the(c.event)}.`, `${c.a} went for crossed arms. ${c.b} blinked in all of them.`],
      choices: c => [
        { label: 'Crossed arms, no smile', fx: { followersPct: 3 }, then: 'You look like you are about to take somebody\'s house. The organisers love it.' },
        { label: 'The silliest face you can do', fx: { followersPct: 4, morale: 3, trust: -1 }, then: `It's on a big screen, ten metres high, for a whole week. ${c.mgr} can't look at it. The crowd cheers every time.` },
        { label: 'Point at the trophy behind the camera', fx: { followersPct: 3, pressure: 0.1 }, run: says('team-warm'), then: 'They didn\'t ask for it and they use it for the poster.' }
      ]
    },
    {
      key: 'show_scrim', on: 'showScrim', cat: 'RLCS', kicker: 'Leaked', pri: 66, cooldown: 0,
      title: 'Somebody leaked the scrim results',
      body: c => [`A list with the scrims before ${the(c.event)} is online. According to it, ${c.club} lost nine out of ten. Half of it isn't true, and you can't say which half.`, 'Everybody has an opinion about it, and you have a match to prepare.'],
      choices: c => [
        { label: 'Laugh about it in public', fx: { followersPct: 4, morale: 2 }, then: 'One post, one joke, done. By the evening people have decided the list was fake.', run: (cc, s, h) => h.tweet('only nine? the list is missing a few') },
        { label: 'Use it', fx: { form: 0.6 }, run: says('team-warm'), then: `You print it and tape it to the door of the practice room. Everybody has to walk past it. ${c.a} starts turning up half an hour early.` },
        { label: 'Find out who did it', fx: { morale: -2, trust: 1 }, then: 'It takes two days. It was an intern at another team who wanted to look important. It was two days you could have used better.' }
      ]
    },
    {
      key: 'show_walkout', on: 'showWalkout', cat: 'RLCS', kicker: 'Opening day', pri: 82, cooldown: 0,
      title: c => c.eventKind === 'worlds' ? 'The World Championship opens' : `Opening day in ${where(c)}`,
      body: c => [
        `The lights go down. You stand in a tunnel with ${c.a} and ${c.b} and feel the bass in your stomach. A woman with a headset counts on her fingers: five, four.`,
        `Then your name, very loud, and a wall of noise. How do you walk out?`
      ],
      choices: c => [
        { label: 'Run out and get them going', fx: { followersPct: 6, morale: 4 }, run: says('team-warm'), then: 'You cup a hand behind your ear and the whole left side stands up. You will hear that sound for weeks.' },
        { label: 'Slow, with the headset already on', fx: { form: 0.5, followersPct: 2 }, then: 'No smile, no wave. The commentators talk about you for a full minute, and you didn\'t do anything.' },
        { label: 'Stop for the kids in the front row', fx: { followersPct: 5, morale: 5 }, then: 'One of them has your name on a cardboard sign, spelled wrong. You sign it. It\'s the picture of the day.' }
      ]
    },
    {
      key: 'show_fans', on: 'showFans', cat: 'RLCS', kicker: 'At the event', pri: 67, cooldown: 0,
      title: 'The queue goes around the corner',
      body: c => [`Half an hour of signing at the ${c.club} stand. It was planned for fifty people. There are three hundred, and some of them have been here since the doors opened.`, 'You have a scrim in forty minutes.'],
      choices: c => [
        { label: 'Stay until everyone has a signature', fx: { followersPct: 7, morale: 5, form: -0.4 }, then: 'Your hand hurts and you miss the scrim. The last one in the queue is nine years old and can\'t say a word. Worth it.' },
        { label: 'Half an hour, then go', fx: { followersPct: 2, trust: 1 }, then: 'You do what was agreed, and you do it properly. The rest get a wave and a photo from afar.' },
        { label: 'Play 1v1s against the fans instead', fx: { followersPct: 6, morale: 3 }, then: 'Somebody puts two stations up. You beat twenty-two people and lose to a girl with a mechanical flip reset. She is going to tell everybody about it, and she should.' }
      ]
    },
    {
      key: 'show_mic', on: 'showMic', cat: 'RLCS', kicker: 'At the event', pri: 66, cooldown: 0,
      title: 'They want to put a microphone on you',
      body: c => [`"Mic'd up" is the thing everybody watches after ${the(c.event)}. They want your voice from the next series, all of it, with subtitles.`, `${c.b} is already worried. Some of the things that get said during kickoffs can't be subtitled.`],
      choices: c => [
        { label: 'Do it, all of it', fx: { followersPct: 8, trust: -1 }, then: `Eleven minutes of you shouting "leave it" and one of ${c.a} singing. It's the most watched video of the event.` },
        { label: 'Do it, but you decide what goes out', fx: { followersPct: 4 }, then: 'You cut two sentences and leave the singing in. Good judgement.' },
        { label: 'No. What we say stays with us', fx: { trust: 1, form: 0.3 }, then: `${c.mgr} is relieved. Two of your calls are ones you don't want anybody to hear.` }
      ]
    },
    {
      key: 'show_desk', on: 'showDesk', cat: 'RLCS', kicker: 'At the event', pri: 66, cooldown: 0,
      title: 'A seat at the analyst desk',
      body: c => [`Somebody on the panel has lost their voice, and they ask if you want to sit at the desk for the next match. Live, with make-up, in front of everybody who watches ${the(c.event)}.`],
      choices: c => [
        { label: 'Take the seat and show what you know', fx: { followersPct: 6, moneyW: 0.3 }, then: 'You explain one rotation with a pen and a replay, and the caster says "huh" live on air. They ask if you would do it again.' },
        { label: 'Take the seat and make jokes', fx: { followersPct: 8, trust: -1 }, then: 'You predict everything wrong and make the host cry with laughter. There is a compilation by the evening.' },
        { label: 'You have your own match to think about', fx: { form: 0.4, trust: 1 }, then: 'You watch the match from the practice room instead, with the sound off.' }
      ]
    },
    {
      key: 'show_tech', on: 'showTech', cat: 'RLCS', kicker: 'At the event', pri: 67, cooldown: 0,
      title: 'Technical pause',
      body: c => [`The screens go black in the middle of the warm-up match on the main stage. Twenty minutes, they say. Then another twenty. The crowd starts a wave, and all the cameras need something to point at.`],
      choices: c => [
        { label: 'Give the crowd something to do', fx: { followersPct: 6, morale: 4 }, then: `You and ${c.a} play rock, paper, scissors against the front row over the big screen. Nobody wants the game to come back.` },
        { label: 'Keep your hands warm', fx: { form: 0.5 }, run: says('team-warm'), then: 'Gloves, stretches, a stress ball. When the screens come back on, you are the only ones who haven\'t gone cold.' },
        { label: 'Sleep for twenty minutes', fx: { form: 0.3, followersPct: 2 }, then: 'On the floor, behind the desk, hood over your face. The camera finds you. Somebody puts a blanket on you, live.' }
      ]
    },
    {
      key: 'show_breakfast', on: 'showBreakfast', cat: 'RLCS', kicker: 'At the event', pri: 66, cooldown: 0,
      title: 'Breakfast with the enemy',
      body: c => ['Every team sleeps in the same hotel, so every team stands in the same queue for the same eggs. This morning the only free seats are at a table with three players you may have to knock out tomorrow.', `${c.a} looks at you. "Your call."`],
      choices: c => [
        { label: 'Sit down with them', fx: { morale: 4, followersPct: 2 }, then: 'It turns out they argue about exactly the same things as you do. Nobody talks about the bracket, and everybody thinks about it.' },
        { label: 'Sit down and ask about their last scrims', fx: { form: 0.5 }, then: 'One of them says more than they should. The other two kick them under the table. You butter your toast and remember every word.' },
        { label: 'Eat standing up', fx: { morale: 1, form: 0.2 }, run: says('team-up'), then: `You, ${c.a} and ${c.b} have breakfast on a window sill. It becomes a thing you do every day, and after a win you're not allowed to change it.` }
      ]
    },
    {
      key: 'show_legend', on: 'showLegend', cat: 'RLCS', kicker: 'At the event', pri: 67, cooldown: 0,
      title: 'Somebody you used to watch',
      body: c => ['Backstage you walk into a former world champion. You know every goal of theirs, because you spent a whole summer trying to copy them. They know your name.', '"I watched you yesterday," they say. "Do you want to hear what I saw?"'],
      choices: c => [
        { label: 'Listen', fx: { form: 0.8, morale: 2 }, then: 'Ten minutes, two salt shakers and a napkin. You wait too long on the back post, every single time. Nobody had ever told you.' },
        { label: 'Ask for a photo first', fx: { followersPct: 6, morale: 4 }, then: 'You look twelve years old in that picture. It\'s the best thing you post all week.' },
        { label: 'Ask them for a 1v1', fx: { followersPct: 4, morale: 3 }, then: 'They laugh, sit down and beat you by two. Retired, they said.' }
      ]
    },
    {
      key: 'show_home', on: 'showHome', cat: 'RLCS', kicker: 'At the event', pri: 66, cooldown: 0,
      title: 'A call from home',
      body: c => [`The whole family is watching ${the(c.event)}. They've moved the TV, invited the neighbours and cooked for twenty people. Somebody's uncle wants to know why you don't just shoot more.`, 'They\'ve put you on speaker.'],
      choices: c => [
        { label: 'Talk until somebody has to come and get you', fx: { morale: 7 }, then: 'You hear about the neighbour\'s dog, a broken oven and who cried at your last goal. You hang up and feel about two metres tall.' },
        { label: '"I\'ll call you after we win."', fx: { form: 0.4, pressure: 0.1 }, then: 'It goes quiet, and then twenty people cheer into one phone. Now you have to.' },
        { label: 'Ask the uncle what he would do', fx: { followersPct: 2, morale: 4 }, then: 'He has a plan. The plan has a drawing. You show it to the team and hang it up in the practice room.' }
      ]
    },
    {
      // What really happened in the group stage.
      key: 'show_groups', on: 'showGroups', cat: 'RLCS', pri: 83, cooldown: 0,
      kicker: c => c.through ? 'Through the groups' : 'Out of the groups',
      title: c => c.through ? `${c.club} are in the last ${c.left}` : 'It ends in the group stage',
      body: c => c.through ? [
        `${c.w} ${c.w === 1 ? 'win' : 'wins'}${c.l ? ` and ${c.l} ${c.l === 1 ? 'loss' : 'losses'}` : ' and not one loss'} in the groups of ${the(c.event)}, and you're still here. Half of the teams are packing their bags tonight.`,
        `${c.opp ? `Next up: ${c.opp}. ` : ''}${c.round === 'upper' ? 'You\'re in the upper bracket, so you can afford to lose once. Better not to need it.' : c.round === 'lower' ? 'You\'re in the lower bracket. Lose once, and it\'s over.' : 'From here on you don\'t get a second chance.'}`
      ] : [
        `${c.w ? `${c.w} ${c.w === 1 ? 'win' : 'wins'} and ${c.l} ${c.l === 1 ? 'loss' : 'losses'}` : 'Not one win'}, and that's ${the(c.event)} over for ${c.club}. Your flight is in three days. Nobody thought you would need an earlier one.`,
        `${c.a} has gone to bed without a word. Through the wall you can hear the crowd for somebody else.`
      ],
      choices: c => c.through ? [
        { label: 'Take the team out for one hour', fx: { morale: 4 }, run: says('team-up'), then: `One hour turns into two. ${c.b} does an impression of ${c.mgr} that nobody will ever forget, and ${c.mgr} was standing behind the door.` },
        { label: c.opp ? `Start on ${c.opp} tonight` : 'Watch the others tonight', fx: { form: 0.6 }, run: says('team-warm'), then: 'You find something in the third replay: they always leave the same corner open when they\'re ahead. You write it on your hand.' },
        { label: 'Go out to the fans who stayed', fx: { followersPct: 5, morale: 2 }, then: 'There are about sixty of them, singing in an empty hall. Now there are sixty-one.' }
      ] : [
        { label: 'Stay and watch every match', fx: { form: 0.8, morale: -2 }, then: 'Row nine, a notebook and a hood. You write down everything the winners do that you don\'t. It fills eleven pages.' },
        { label: 'Find the fans who came for you', fx: { followersPct: 5, morale: 1 }, then: 'You say sorry. They say "next year". One of them gives you a scarf.' },
        { label: 'Get everybody out of bed and out of the hotel', fx: { morale: 4 }, run: says('team-up'), then: `Bowling, at eleven at night. ${c.a} is terrible at it, and laughs for the first time that day.` }
      ]
    },
    {
      key: 'open_small', on: 'openSmall', cat: 'RLCS', kicker: 'Qualifier weekend', pri: 63, cooldown: 0,
      title: 'Three friends from school',
      body: c => [`In the waiting room of ${the(c.event)} you meet a team nobody has ever heard of. Three friends from school, no coach, no club, no sponsor. They got through four qualifiers to be here, and one of them has your picture as their avatar.`],
      choices: c => [
        { label: 'Wish them luck and mean it', fx: { morale: 4, followersPct: 2 }, then: 'They lose, and they post a picture of your message. It says "gl, enjoy every second". It has more likes than the final.' },
        { label: 'Ask if they want to scrim next week', fx: { followersPct: 4, form: 0.2 }, then: `They're better than you expected. ${c.b} loses a kickoff to a fifteen-year-old and has to hear about it for days.` },
        { label: 'Stay in your own lobby', fx: { form: 0.4 }, then: 'You were one of them not that long ago. You think about that for a second, and then you warm up.' }
      ]
    },
    {
      key: 'open_late', on: 'openLate', cat: 'RLCS', kicker: 'Qualifier weekend', pri: 64, cooldown: 0,
      title: 'It\'s past midnight',
      body: c => [`Three series before yours went the full distance, and ${the(c.event)} is four hours behind. You should have played at nine. ${c.a} is asleep on the keyboard and typing "ggggggg" into the team chat.`],
      choices: c => [
        { label: 'Everybody up, ten push-ups', fx: { form: 0.4 }, run: says('team-warm'), then: 'Three people on three webcams doing terrible push-ups at half past twelve. It works, though.' },
        { label: 'Coffee, a lot of it', fx: { form: 0.5, morale: -2 }, then: 'You\'re very fast. You\'re also awake until seven in the morning.' },
        { label: 'Complain in public', fx: { followersPct: 4, trust: -1 }, then: 'Everybody who is still awake agrees with you. The organisers don\'t.', run: (cc, s, h) => h.tweet('we were supposed to play at 9. it is now tomorrow') }
      ]
    },
    {
      key: 'open_costream', on: 'openCostream', cat: 'RLCS', kicker: 'Qualifier weekend', pri: 63, cooldown: 0,
      title: c => `Everybody is streaming ${the(c.event)}`,
      body: c => [`It's a weekend of matches from your own desk, and half the scene is streaming it. A big streamer asks for your camera and your voice during the games. Good money, a lot of eyes.`],
      choices: c => [
        { label: 'Camera on', fx: { followersPct: 6, moneyW: 0.3, form: -0.3 }, then: 'Forty thousand people see your cat walk over the keyboard in overtime. You win that game. The cat gets its own account.' },
        { label: 'Camera on, sound off', fx: { followersPct: 3, moneyW: 0.15 }, then: 'They get your face and none of your calls. The chat learns to read lips.' },
        { label: 'Not while we play', fx: { form: 0.4 }, then: 'Door closed, phone off. Nobody sees you for two days.' }
      ]
    },
    {
      key: 'open_lag', on: 'openLag', cat: 'RLCS', kicker: 'Qualifier weekend', pri: 64, cooldown: 0,
      title: 'The internet picks today',
      body: c => [`Two hours until the first match of ${the(c.event)} and your ping jumps from 12 to 300 and back. The provider says somebody will come by on Tuesday.`],
      choices: c => [
        { label: `Drive to ${c.a}'s place and play there`, fx: { morale: 4, form: -0.2 }, run: says('team-up'), then: `You play the whole day on a kitchen table next to ${c.a}, with a chair that creaks on every jump. Best qualifier in months, whatever the result.` },
        { label: 'Pay for a line that always works', fx: { moneyW: -0.4, form: 0.5 }, then: 'A man with a van and a lot of cable is there in fifty minutes. It costs a small fortune. Ping: 8.' },
        { label: 'Play through it', fx: { form: -0.4, morale: -1, followersPct: 3 }, then: 'You spend half the first game guessing where the ball is. You\'re not bad at guessing.' }
      ]
    },
    {
      key: 'open_party', on: 'openParty', cat: 'RLCS', kicker: 'Qualifier weekend', pri: 63, cooldown: 0,
      title: 'A pub full of your fans',
      body: c => [`A pub shows ${the(c.event)} on the big screen, and it's only for ${c.club} fans. They've asked if you would come by when the matches are done.`],
      choices: c => [
        { label: 'Go, whatever the result', fx: { followersPct: 5, morale: 5 }, then: 'They sing your name when you walk in. Somebody\'s dad explains to you how you should have played it. He has a point.' },
        { label: 'Send a video', fx: { followersPct: 3 }, then: 'Thirty seconds, a thank you and a wave. They play it three times.' },
        { label: 'Pay for the first round', fx: { moneyW: -0.15, followersPct: 6 }, then: 'You can\'t be there, so your money is. By midnight there is a picture of you on the wall between two footballers.' }
      ]
    },

    // =====================================================================
    // AWARDS
    // =====================================================================
    {
      key: 'event_award', on: 'eventAward', cat: 'RLCS', kicker: 'Award', pri: 89, cooldown: 0,
      title: c => `${c.award} of ${the(c.event)}: you`,
      body: c => [
        `It's official. ${c.value ? `With ${c.value}, nobody at ${the(c.event)} did better. ` : 'Nobody played a better tournament than you. '}${c.more ? `And that's not all: ${c.more} as well.` : ''}`,
        `There's a small trophy, a bigger photo, and ${c.payText} with it. It's in your trophy cabinet.`
      ],
      choices: c => [
        { label: 'Enjoy it for a day', fx: { morale: 8, followersPct: 7 }, run: says('award'), then: 'You put it on the desk, right in the camera\'s view, and pretend it has always been there.' },
        { label: 'Give it to the team', fx: { trust: 2, morale: 5, followersPct: 4 }, run: (cc, s, h) => { h.club('award', c); h.club('team-up', c); }, then: `It goes on the shelf in the practice room, next to ${c.a}'s plant. "You don't get those numbers alone," you say, and mean it.` },
        { label: 'Send it home', fx: { morale: 10, followersPct: 3 }, run: says('award'), then: 'Two days later there is a photo: your trophy, on a kitchen shelf, between the cookbooks.' }
      ]
    },
    {
      key: 'awards_night', on: 'awardsNight', cat: 'RLCS', kicker: 'RLCS Awards', pri: 92, cooldown: 0,
      title: c => c.n ? `You're up for ${c.n === 1 ? c.noms : c.n + ' awards'}` : 'The RLCS Awards',
      body: c => [
        c.n ? `The season is over, and tomorrow night the RLCS hands out its awards. You're nominated: ${c.noms}.` : 'The season is over, and tomorrow night the RLCS hands out its awards. You\'re not nominated this time, but you\'re invited.',
        `Red carpet, round tables, ${c.a} in a suit that's two sizes too big. What do you wear?`
      ],
      choices: [
        { label: 'A proper suit', fx: { followersPct: 3, morale: 2 }, run: says('night-go'), then: 'Somebody on the red carpet asks who made it. You have no idea. "A shop," you say.' },
        { label: 'Your team shirt', fx: { trust: 1, followersPct: 3 }, run: says('night-go'), then: c => `${c.mgr} sees the pictures and sends a single heart. It might be the first one ever.` },
        { label: 'Something nobody will forget', fx: { followersPct: 7, trust: -1 }, run: says('night-go'), then: 'It has lights in it. That\'s all anybody needs to know.' }
      ]
    },
    {
      key: 'awards_result', on: 'awardsResult', cat: 'RLCS', kicker: 'RLCS Awards', pri: 93, cooldown: 0,
      title: c => c.nWon ? `"And the award goes to... ${c.me}!"` : 'The envelope says somebody else',
      body: c => {
        const won = String(c.won || '').split('|').filter(Boolean);
        return won.length ? [`${won.join(' and ')}. Your whole table is on its feet. You have about fifteen steps to think of something to say.`]
          : [c.n ? 'You do the face everybody does: nodding, clapping, very happy for them. The camera stays on you for a second too long.' : 'You clap for people you\'ve beaten and people who\'ve beaten you. On the way out you look at the trophies on the table for a while.'];
      },
      choices: c => c.nWon ? [
        { label: 'Thank the people who got you here', fx: { morale: 8, followersPct: 6, trust: 2 }, run: says('night'), then: 'You forget half of them and say so. The half you remember are crying.' },
        { label: '"I\'m coming for all of them next year."', fx: { followersPct: 10, pressure: 0.2, moneyW: 1 }, run: says('night'), then: 'The room goes "ooooh". It\'s on a shirt two days later, and you get a share of it.' },
        { label: 'Call your team up on stage', fx: { morale: 6, followersPct: 5 }, run: (cc, s, h) => { h.club('night', c); h.club('team-up', c); }, then: `${c.a} trips on the stairs. ${c.b} takes the microphone and can't find the words. It's the best moment of the night.` }
      ] : [
        { label: 'Remember how this feels', fx: { form: 1, morale: -2 }, then: 'You keep the menu card from the table. It goes on the wall above your screen.' },
        { label: 'Enjoy the party', fx: { morale: 6, followersPct: 2 }, then: 'It turns out half the scene can\'t dance, and the other half shouldn\'t.' }
      ]
    }
  ];
}

if (typeof module !== 'undefined') module.exports = { clubCatalogue };
