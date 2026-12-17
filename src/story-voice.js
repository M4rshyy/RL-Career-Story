'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: how people word things on Socials.
// Every post and reply is built from swappable pieces ("{a|b|c}" picks one, "%me%" fills in a name), written in the
// author's own style (some type in lowercase, some always add an emoji, some say "ngl"), and checked against what was
// said recently: the same wording never goes out twice. tidy() does the same for the Hub's own posts.

function createVoice() {
  const num = (v, d = 0) => Number.isFinite(v) ? v : d;
  const hash = text => { let h = 2166136261; for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const FILLER = new Set('ngl honestly lowkey bro yo ok okay man fr tbh lol lmao real talk not gonna lie literally genuinely just so the a'.split(' '));
  const EMOJI = /\p{Extended_Pictographic}|️|‍/gu;
  // What is compared: the words, without names, emoji, punctuation or filler.
  const skeletonOf = text => String(text || '').toLowerCase().replace(/@[\w.]+/g, ' ').replace(EMOJI, ' ').replace(/[^a-z0-9' ]+/g, ' ')
    .split(/\s+/).filter(w => w && !FILLER.has(w)).join(' ');
  // Names of players and clubs (so "Welcome, X" and "Welcome, Y" count as the same post).
  let namesFor = null, namesSet = new Set();
  function names(state) {
    const key = state && state.players ? state.players.length + ':' + (state.teams || []).length : '';
    if (key && key !== namesFor) {
      namesFor = key;
      namesSet = new Set();
      for (const x of [...(state.players || []), ...(state.teams || [])]) for (const w of String(x && x.name || '').toLowerCase().split(/[^a-z0-9']+/)) if (w.length > 1) namesSet.add(w);
      for (const w of 'a the to of in on for and is it we you he she they me my our your that this was'.split(' ')) namesSet.delete(w);
    }
    return namesSet;
  }
  let shapeState = null;
  const skeleton = text => {
    const n = shapeState ? names(shapeState) : null;
    return skeletonOf(text).split(' ').filter(w => w && !/^\d+$/.test(w) && !(n && n.has(w))).join(' ');
  };

  const G = {
    // ---------- fans and pros, after your real matches ----------
    fan_highlight: [
      '%me% {THAT|that|the} %WHAT% {😭😭|🤯|🔥🔥|💀}{| vs %opp%| against %opp%}',
      '{nah|no way|bro what|excuse me|hold on} %me% is {cooking|different|on another planet|not human|built different}. %what% in a {real|pro|proper|league} match{??|?!|}',
      '{rewatched|replayed|looped|slowed down} the %what% {40|50|like 30|way too many|a hundred} times %me%',
      '%me% {teach me|show me|drop a tutorial for|explain} the %what% {please i\'m begging|i\'m on my knees|i\'ll pay|i\'ve been trying for months|my whole lobby needs it}',
      '{how is nobody talking about|can we talk about|we need to talk about|nobody is ready for} the %what% from %me%{| against %opp%}{??|.|}',
      'the %what% from %me% {lives in my head rent free|should be illegal|just ended my ranked career|has me questioning my own mechanics|is my new wallpaper}',
      '%me% {hit|pulled off|landed|casually did} a %what%{| against %opp%} and {my jaw is on the floor|i fell off my chair|i woke up the neighbours|i had to pause the stream|my whole discord lost it}',
      '{ok|alright|fine} %me%{,|} {you win|we get it|calm down|show off}. that %what% was {absurd|ridiculous|stupid good|outrageous|art}',
      '{someone|somebody} {clip|save|frame} %me%\'s %what% {before it disappears|right now|for the montage|for the end of season video}',
      '%opp% {will be seeing|are going to dream about|won\'t forget} that %what% from %me% {for weeks|tonight|for a while} {😭|💀|}'
    ],
    clip_highlight: [
      '%name% with the %what% {🤯|👀|🔥} {Career clip of the year?|Clip of the season?|Somebody frame this.|Instant replay needed.|Goal of the week contender.}',
      '{WHAT a|What a|Unreal|Ridiculous|Outrageous} %what% from %me%{| against %opp%}. {%club% fans are not ok|%club% fans, breathe|The %club% bench lost it|Rewind that|Sound on}',
      '{This|That} %what% by %me% {needs to be studied|belongs in a museum|is going straight in the montage|will be on repeat all week|broke the replay button}',
      '%me% {just did|pulled off|casually landed} a %what% in a {pro|live|competitive|league} match{. Casually.|. No big deal.| like it was nothing.|.}',
      '{📼|🎥|🎬} %name%. %what%. {That\'s it. That\'s the post.|Watch it twice.|Run it back.|Turn the sound up.|You\'re welcome.}',
      '{Clip incoming|We have a clip|Mechanic of the day|Highlight of the day}: %what% from %me%{| vs %opp%} {🔥|🤯|👀}'
    ],
    fan_goal: [
      '{clean|filthy|nasty|tidy|cold|lovely|silky} %what% {from|by} %me%{| against %opp%| vs %opp%} {🔥|🎯|💥|}',
      'that %what% {from|by} %me% was {filthy|disgusting|cold|clinical|ice cold|textbook|perfect}',
      '%me% {finishing|putting it away|burying it|slotting it home} {like it\'s nothing|with zero hesitation|without blinking|like a vet}{| against %opp%}',
      '{goal|GOAL|another one|and again} for %me%{!|.} {%what%, no notes|the %what% was clean|i\'m a fan|keep feeding %them%|%opp% had no answer}',
      '%me% {really said|just said} "%what%" {and moved on|and jogged back|no celebration needed|and went back to kickoff}',
      '{%me% on the scoresheet again|%me% scores again|%me% finds the net|%me% gets one}{.|!} {that %what% though|lovely %what%|%what% straight in|what a %what%}',
      '{saw|watched|caught} the %what% from %me% {live|on stream|twice|in slow mo} {🔥|👏|}',
      '%opp% {left|gave} %me% {a gap|half a second|one look} and {paid for it|got punished|that was that} {😤|🎯|}'
    ],
    clip_drought: [
      '%n% matches. {finally|at last|about time}. %me% is {back on the scoresheet|scoring again|off the mark}',
      '{the drought is OVER|drought over|the wait is over}. %me% scores for the first time in %n% matches',
      '{%n% games without a goal and then this|it took %n% matches but} %me% {is back|found the net|remembered how to score}'
    ],
    club_hattrick: [
      '🎩 {HAT TRICK|Hat trick} for %name%! %n% goals {today|in one match|on the night}{| against %opp%}.',
      '%n% goals. %name%. {That\'s a hat trick 🎩|Hat trick secured 🎩|Take the match ball home 🎩}',
      '%n% for %name% {🎩🎩🎩|🎩}{| vs %opp%}. {What a performance.|Some day at the office.|Unstoppable.|Take a bow.}'
    ],
    thanks: [
      '{what a ball|what a pass|that pass|that ball|unreal pass} {from|by} %me% {🤝|🙏|}{| today| tonight}',
      '%me% {with the pass|set the table|did all the work}, i just {had to tap it in|had to finish it|put my name on it|had to show up}',
      '%me% {assist of the season|best pass i\'ve had all year|put that on a plate for me|with the vision}',
      '{easiest goal of my life|couldn\'t miss from there|free goal|tap in} {thanks to|courtesy of|because of} %me% {🤝|😂|}',
      '{half|most|all} of that goal {is|was} %me%\'s. the {pass|read|ball} was {perfect|unreal|on a plate|ridiculous}',
      '%me% {saw the run|found me|picked me out|knew where i was going}. {that\'s chemistry|we\'ve been working on that|told you it\'d click|we drill that every day}',
      'give %me% {the assist|the credit|half the goal} for that one. {what a ball|vision|ridiculous pass|i just finished it}',
      '{that goal|my goal|this one}{| vs %opp%} {belongs to|is for|starts with} %me%. {what a pass|perfect ball|i owe you}'
    ],
    fan_own: [
      '%me% {scored for the other team|just scored an own goal|put it in %their% own net|helped %opp% out} {💀|😭|🙃}',
      'that {own-goal touch|own goal|backwards touch} from %me% is {going in the blooper reel|a crime|already a meme|on loop in my head}',
      '{bro|man|lmao} %me% {really|actually} {beat %their% own keeper|found the wrong net|assisted %opp%} {💀|😂}',
      '%me% {that\'s the wrong net|wrong goal mate|you were meant to go the other way|that\'s our goal} {💀|😭|🙃}'
    ],
    fan_giveaway: [
      '%me% {gave that one away|handed them that goal|gift-wrapped that one|gave %opp% a present} {tbh|ngl|honestly|}',
      '%me% what was that {clear|touch|pass|decision} {😭|💀|🙃}',
      '%club% {conceded|went behind|got punished} because %me% {panicked on the ball|lost it in the worst place|tried to be fancy at the back|didn\'t clear it}',
      '{someone tell|nobody told} %me% the other team {can score too|was watching|wanted the ball} {💀|😂}',
      '%me% {owes the keeper a drink|needs a word with the coach|is buying dinner|has some vods to watch} after that {giveaway|turnover|touch}',
      'the {giveaway|turnover|loose touch} from %me% {was criminal|hurt to watch|cost us that one|was painful}',
      '{%opp% said thank you|%opp% will take that} {for the gift|after that touch} from %me% {🎁|😂|💀}'
    ],
    mock_own: [
      '{thanks for the help|cheers for the help|appreciate the help} %me% {😂|🤝|🙏}',
      '{couldn\'t have done it without|team effort with|shoutout to|big thanks to|special thanks to} %me% {😂|💀}',
      '%me% {on our team now?|switched sides?|playing for us today|wants a transfer?|forgot which net is his?} {😂|💀|}',
      '{best teammate i had today|our best player today|mvp for us|man of the match for us} was %me% {😂|🤝}',
      '%me% {scoring for us|helping us out|doing our job for us} {again|today|now} {😂|💀|🙏}'
    ],
    mock_giveaway: [
      '{appreciate|thanks for|loved|enjoyed|cheers for} the {pass|gift|present|delivery|assist} %me% {😂|🎁|🙏}',
      '%me% {set me up nicely|found me better than my teammates do|put it right on my car|served that on a plate} {😂|💀}',
      '{free goal|early christmas|easy money|gift of the season} {courtesy of|from|thanks to} %me% {🎁|😂}',
      '%me% {i\'ll take it|thanks, i needed that one|you shouldn\'t have|same time next week?|my stats thank you} {😂|🙏}',
      '{didn\'t even have to work for that one|that one was free|easiest goal i\'ve scored all year}, {thanks|cheers|ty} %me% {😂|🎁}'
    ],
    fan_demo: [
      '%me% just {deleted|erased|removed|evaporated} %victim% {💥|🗑️|}',
      '%victim% got sent to {the shadow realm|another dimension|the respawn screen|the shadow zone} by %me%',
      '{%me% chose violence|%me% playing bumper cars|%me% woke up angry} {today|tonight}. %victim% {felt that|is still respawning|needs a new car}',
      '%me% {parked on|ran through|flattened} %victim% {lol|💥|😂}'
    ],
    player_bump: [
      'sit down %me% {🚗💨|😂|}',
      '{parked|left} %me% {on the wall|in the corner|upside down|in the net} {😂|💨}',
      '%me% {didn\'t see me coming|forgot to look behind|got the full bumper} {😂|🚗}',
      '{check your mirrors|mind the bumper|look up next time} %me% {😂|💨}'
    ],
    fan_bumped: [
      '%me% got {absolutely flattened|sent into orbit|folded|deleted} by %by% {lol|😂|💀}',
      '%by% {deleted|bulldozed|ran straight through} %me% {there|and kept going|at full speed} {😂|💀}',
      '{rip|press f for} %me%. %by% {showed no mercy|did not brake|said goodbye} {💀|😂}'
    ],
    fan_save: [
      '%me% that save was {criminal|illegal|absurd|disgusting|outrageous|ridiculous|unreal} {🧱|🧤|😭|}',
      '{EPIC SAVE|epic save|what a save|huge save|massive save} %me%{,|.|!} how did %they% {reach that|get there|even see that|get a touch}',
      '%me% {is a wall|built a wall|said no|shut the door|closed the net|locked it down} {today|tonight|vs %opp%|against %opp%} {🧱|🙅|🔒|}',
      '{nothing|not a thing|zero} getting past %me% {today|tonight|vs %opp%|in that series} {🧱|🧤|}',
      '{that save|the save|that stop} {from|by} %me% {saved the series|kept us alive|was the match|won us that game|deserves its own highlight|was the moment}',
      '%me% {read that shot|was already there|saw it coming|knew exactly where it was going}{.|,} {keeper instincts|elite positioning|that\'s anticipation|pure reading of the game|you can\'t teach that}',
      '{how|how on earth|how in the world} did %me% {save that|get a touch on that|keep that out|stop that} {😭|🤯|💀|}',
      '%opp% {really thought|thought} {they had it|that one was in} {until|and then} %me% {showed up|said no|got there} {😂|🧱|}',
      '{give|get} %me% {the gloves|a keeper award|keeper of the week} {after that save|for that stop|already} {🧤|🧱|}',
      '{rewind|replay} the save from %me%. {that should not be possible|still don\'t know how|physics said no|i need the angle}',
      '{shot|point blank shot|rocket} from %opp% and %me% {just eats it|swats it away|says no thanks} {🧱|😤|}'
    ],
    fan_blame: [
      '{honestly|not gonna lie|real talk} %me% cost us {today|that one|against %opp%}. %n% goals off {%their% mistakes|turnovers|giveaways}',
      '%n% {mistakes|giveaways}, %n% goals. {%me% has to be better|rough one from %me%|someone check on %me%|%me% needs a reset}',
      '{we lost that because of|that loss is on|blame for that one goes to} %me%. {%n% goals from mistakes|%n% gifts to %opp%}. {not good enough|tough watch|has to change}'
    ],

    // ---------- answers to your replies ----------
    beef_new: [
      'scoreboard says otherwise %me% 😂', '%me% {cute|ok|sure}. see you next time', '%me% {ok we\'ll see|we\'ll see about that} 🍿',
      '{talk is cheap|big talk} %me%. the {scoreboard|replays} {don\'t lie|say hi}', '%me% {relax|easy}{,|.} it\'s one goal {😂|🙃}',
      '%me% {typing fast for someone who lost|loud for someone on the losing side} {😂|🙃}'
    ],
    beef_hot: [
      'keep talking %me%. see you in the bracket', '%me% you\'re still on this? 😂 scoreboard', '%me% big words for someone i just scored on',
      '{still going|round two|again}? %me% {i\'m loving this|see you on the pitch|bring your highlights} {🍿|😂|}',
      '%me% {save it for the match|tell it to the scoreboard}. {i\'ll be waiting|see you soon}', '%me% {you\'re obsessed|can\'t stop thinking about me huh} {😂|💀}'
    ],
    thank_all: [
      '{read|saw|went through} {all of these|every single one of these|every message today}{.|, honestly.} {thank you|you\'re unreal|means a lot} {💙|🙏|🤝|}',
      '{can\'t answer everybody|too many to answer one by one}{ today|}, but {i read them all|i see you all}. {thank you|love you guys|appreciate every one of you} {💙|🙏|🫶|}',
      '{to everyone who wrote today|to everybody in my mentions}: {thank you|you have no idea how much that helps}. {back to work tomorrow|more to come|we keep going} {💙|🙏|🔥|}'
    ],
    beef_crowd: [
      'the %name% vs %by% beef is the best thing on this app 🍿', '%by% and %me% going at it again 🍿🍿',
      '{someone|somebody} {get|grab} the popcorn, %me% and %by% {are at it again|are still going} 🍿',
      '{this|the} %me% / %by% {rivalry|feud} {is cinema|has me refreshing all day|needs a documentary} {🍿|🎬}'
    ],
    // ---------- before a big match ----------
    // An opponent talking before you meet. %stage% is only there for a knockout, %event% for an event with a name.
    trash: [
      '%me% {hope|make sure} you {warmed up|slept well|did your homework}. {you\'ll need it|not that it helps|we\'re not going easy} {😂|🙂|}',
      '{saw|checked|opened} the bracket {and smiled|and laughed|twice to be sure}. {hi|see you soon|no offence} %me% {👋|😂|}',
      '%club% in the %stage%? {i\'ll take it|christmas came early|couldn\'t have picked better myself}. {see you there|bring tissues|hi} %me% {🎁|😂|}',
      '%me% {is who we\'ve got|is up next|again}? {ok|cool|fine}. {back to my nap|i\'ll set an alarm|won\'t take long} {😴|🙃|}',
      '{someone tell|can someone tell|somebody warn} %me% {what\'s coming|this one is already over|to enjoy the warm-up, best part of the day} {😂|🍿|}',
      '{been looking forward to this|circled this one|had this one in the calendar}. %me% {enjoy being nervous|you know what\'s coming|sleep well} {🙂|😈|}',
      '{watched|went through|studied} %me%\'s {games|vods|last series} {for five minutes|on double speed|over breakfast}. {that was enough|got everything i need|no further questions} {🙃|😂|}',
      'the %stage% {is ours|already has a winner}. {nothing personal|sorry|love you though} %me% {🤷|😂|}'
    ],
    // They won the last one.
    trash_lead: [
      '{last time was|still thinking about that} %last%, %me%. {same again?|want another one?|one more for the collection?} {😂|🙃|}',
      '%me% {back for more|really coming back for more|didn\'t have enough} {after|of} %last%{?|??} {respect the courage|brave|ok then} {😂|💀|}',
      '{remember|forgot about} %last%, %me%? {i do|we don\'t|i have it framed} {🖼️|😂|}',
      '{history lesson for|quick reminder for|fun fact for} %me%: %last%. {class dismissed|that\'s all|see you soon} {📚|🙂|}'
    ],
    // You won the last one.
    trash_behind: [
      '%me% {got us once|got one over us}. {once|enjoy it while it lasts|that was a warm-up}. {not this time|my turn|payback} {😤|👀|}',
      '{owe|i owe} %me% one {from last time|for that last series}. {consider it paid|paying it back|with interest} {💸|😤|}',
      '%last% {still bothers me|has been on my wall since|keeps me up at night}. {today we fix it|your turn to feel it|see you soon} %me% {😤|👀|}'
    ],
    // Someone who respects you.
    pre_respect: [
      '{looking forward to|excited for|ready for} {this one|playing} %me%. {may the best team win|let\'s put on a show|good luck} {🤝|🙏|}',
      '{big one coming up|this is the one everybody wanted}. {good luck|all respect} %me%{, see you out there|, let\'s make it a good one|} {🤝|}',
      '%me% {is always a tough one|never makes it easy}. {gl|good luck|can\'t wait} {🤝|🙏|}',
      '{respect|all respect} to %me% {before|ahead of} {the %stage%|this one}. {after that, friends again|we go to war, then we shake hands|let\'s go} {🤝|}'
    ],
    // ---------- transfers and loans ----------
    tx_scout: [
      '{is it true|wait, is it true} %club% {are scouting|are watching|had someone at the match for} %me%?? {👀|i need to sit down|my heart}',
      '%club% {scout|analyst} {spotted|seen} {at|watching} %me%\'s last {match|series}. {draw your own conclusions|interesting|just saying} {👀|}',
      '%me% to %club%{?|, i can see it|, who says no?} {👀|🔥|just putting it out there|}',
      '{if|the day} %club% {get|sign} %me% {it\'s over for everyone|i\'m buying two jerseys|the league has a problem} {😤|🔥|}',
      '{everyone\'s sleeping on|nobody talks about} %me% and {meanwhile|now} %club% {are taking notes|have noticed} {📝|👀|}'
    ],
    tx_welcome: [
      'WELCOME TO %club% %me% {🔥|💙|🥳|}',
      '{welcome|so happy you\'re here} %me%! {give it everything|show them|let\'s cook} {💙|🔥|}',
      '%me% {at|in} %club% colours {looks right already|hits different|is a thing now} {😍|🔥|}',
      '{did not have|who had} %me% {joining|on loan at} %club% on {my|their} bingo card{?|} {but i\'ll take it|love it|we are so back} {🔥|}',
      '{please be good|no pressure but save our season|you\'re one of us now} %me% {🙏|💙|}'
    ],
    tx_doubt: [
      '%me% {at|for} %club%? {on loan?|really?} {we\'ll see|i have questions|not convinced} {🤔|😬|}',
      '{so we\'re borrowing|we\'re renting} %me% {instead of fixing the team|and calling it a plan}. {great|cool|ok} {🙃|}',
      '{nothing against|no offence to} %me% but {is this the level now|we needed more than this|this doesn\'t change anything} {😐|}',
      '%club% {fans|people}, {manage your expectations|calm down}. %me% {has done it for a few games|still has everything to prove}'
    ],
    tx_stay: [
      '{KEEP %me%|SIGN %me%|don\'t you dare let %me% leave}. {whatever it costs|sell the bus if you have to|i\'m begging} %club% {😭|🙏|}',
      '%me% {leaving|going back} {is the worst news of the week|and i\'m not okay|already?? we just got started} {😭|💔|}',
      '{petition to|someone please} {lock the door|hide the paperwork} until %club% sign %me% {for good|permanently} {✍️|😤|}',
      '{best loan|best business} %club% {ever did|did in years}: %me%. {now finish the job|make it permanent|pay the money} {💸|🙏|}'
    ],
    // Your own fans.
    pre_fan: [
      '{pacing around my room|can\'t eat|can\'t focus at work|my hands are sweating} {and it\'s not even started|before %opp%|already}. {go get it|we believe|bring it home} %me% {🙏|💙|🔥|}',
      '%opp% {is just a name|can be beaten|are good. we\'re better|don\'t scare me}. {let\'s go|all in|come on} %me% {🔥|😤|}',
      '{cancelled my plans|called in sick|told my boss i have a dentist appointment|skipping class} for {this|%club% vs %opp%|the %stage%}. {make it worth it|don\'t let me down|worth it} %me% {🙏|😂|}',
      '%me% {this is your moment|this is what you grind for|time to show them|write your name on this one}{.| 🔥| 💙}',
      'the %stage%. {THE %stage%|we\'re actually here|i\'m not ready}. {come on|let\'s go|bring it home} %me% {😭|🔥|}',
      '{scarf on|jersey on|snacks ready|stream\'s open|volume up}. {let\'s do this|it\'s time|go on} %me% {💙|🔥|}'
    ],
    // People who don't believe.
    pre_doubt: [
      '%opp% {win this easily|take this without breaking a sweat|clear}. {sorry|nothing against you|just being honest} %me%',
      '{being realistic|no hate but|unpopular opinion:} %me% {isn\'t ready for|has no chance against|gets cooked by} %opp%',
      '{everyone hyping|y\'all hyping} %me% {like %opp% aren\'t sitting right there|and forgetting who they\'re playing|way too early} {😬|🙃|}',
      '{put your hand up|raise your hand} if you {actually think|honestly believe} %me% {beats|gets past} %opp%. {thought so|yeah|exactly} {🙃|}',
      '%me% {always goes quiet in|disappears in|has never shown up in} the {big ones|games that matter}. {prove me wrong|watch|screenshot this} {👀|}'
    ],
    // Big neutral accounts.
    pre_caster: [
      '%club% vs %opp%. {The %stage%.|Today.|Next up.} {Who you got?|Predictions below.|Don\'t blink.|We\'re not ready.} {🍿|👀|🔥}',
      '%name% vs %rival%. {Again.|Here we go again.|The one everybody wanted.|Somebody is going home unhappy.} {Who you got?|Score predictions?|Clear your schedule.} {🍿|👀|🔥}',
      '{Match of the day|The one to watch|Appointment viewing}: %club% vs %opp%{ at %event%|}. {%name% to show up?|Best of %bo%.|Set a reminder.} {👀|🔥|🍿}',
      '{One series|Best of %bo%}. {Winner takes the trophy.|No second chances.|Everything on the line.} %club%. %opp%. {🔥|🏆|⚡}'
    ],
    // ---------- after it, about what was said ----------
    post_eat: [
      '{ok|alright|fine} %me%. {you backed it up|that was deserved|i\'ll be quiet now}. {gg|well played} {🤝|}',
      '{gg|well played} %me%. {i talked, you played|the better team won today|no excuses from me} {🤝|}',
      '{deleting my posts brb|logging off for a bit|someone take my phone}. {gg|fair play} %me% {💀|😂|}',
      '%me% {got me there|had the last word}. {respect|gg}. {next time though|run it back soon} {😤|👀|}'
    ],
    post_gloat: [
      '{it went quiet|so quiet all of a sudden|where did everybody go}, %me% {🤫|😂|}',
      '%score%. {what was all that before the match|you were saying|nothing else to add}, %me%{?|} {😂|🙃|}',
      '{told you|like i said|as promised}. {gg|better luck next time|until next time} %me% {👋|😂|}',
      '{talk is free|posts don\'t score goals}, %me%. %score% {🙂|😂|}'
    ],
    receipts_good: [
      '%me% {said it|called it} {and did it|and then went and did it|with the whole chest, and delivered}. {%score%|star behaviour|this is why i\'m a fan} {🔥|🐐|}',
      '{"%quote%"|all that talk before the match} {and then|followed by} a %score% {win|over %opp%}. {legend|that\'s how you do it|no notes} %me% {🔥|😤|}',
      '{put some respect on|apologise to|everybody say sorry to} %me% {right now|immediately}. {told you before the match|backed every word up|%score% btw} {🔥|😤|}'
    ],
    receipts_bad: [
      '"%quote%" {aged like milk|has aged badly|lasted about ten minutes} {💀|😬|} %me%',
      '%me% {talked|chatted} {all that|so much} before {%opp%|the match} {and lost %score%|just to lose %score%} {💀|😬|😂|}',
      '{someone|somebody} {hide|delete} %me%\'s {pre-match interview|quotes} {please|quickly|before %opp% fans find it} {💀|😭|}',
      '{bring the receipts out|screenshots are coming out}. %me% {really said all that|said a lot for a %score%} {😂|😬|}'
    ],
    classy_win: [
      '{no trash talk|not one word before the match|didn\'t say a thing}, {just|and then} %score%. {class|that\'s a pro|respect} %me% {👏|💙|}',
      '%me% {let the game do the talking|kept it classy and won anyway}. {love it|that\'s my player|more of this} {👏|💙|}'
    ],
    squash: [
      'respect %me% 🤝', 'all love %me%, gg', '{fair enough|no hard feelings|respect} %me%{, gg|. see you next time|}{ 🤝|}',
      '%me% {gg|good game}{, all love|, no hard feelings}', '%me% {water under the bridge|we\'re good|all good}{ 🤝|}'
    ],
    ratio: [
      '%me% ratio\'d a fan for pointing out the obvious 💀', '%me% blaming the fans now lol',
      '%me% {fighting|arguing with} {fans|the timeline} {instead of fixing the giveaways|after that game} {💀|lol}'
    ],
    clap_love: [
      '%me% clapping back 😂 i respect it', 'ok %me% has bars', '%me% {didn\'t hold back|chose violence in the replies} {😂|💀} {respect|love it}'
    ],
    owning: [
      'respect to %me% for owning it', '%me% taking accountability, love to see it',
      '{proper|mature} response from %me%. {that\'s a pro|respect|that\'s how you bounce back}'
    ],
    deal: ['%me% 😂😂 deal', '%me% i\'ll buy, you carry', '%me% {dinner\'s on me|fine, i\'m paying} {😂|🤝}', '%me% {done|say less}{. next one\'s yours too| 😂}'],
    duo_cheeky: ['%me% 😂😂 delete this', '%me% the replays say otherwise', '%me% {who carried who|check the stats} {😂|🙄}'],
    humble_king: ['%me% humble king 👑', '%me% {staying humble|zero ego}{, love it| 👑|. that\'s a leader}'],
    at_praise: [
      '%me% {played well|was everywhere|was class|ran the show} {today|tonight} {🔥|👏|}', '{shoutout|big shoutout|respect} to %me% {for that one|today|for the effort}',
      '%me% {keeps getting better|is the real deal|deserves more credit|is a problem for the league}', '{good|great|strong|big} {game|shift|performance} from %me% {👏|🔥|}'
    ],
    at_critic: [
      '%me% {had a rough one|was off today|needs a reset|looked lost|wasn\'t at it|had a shocker}{| tonight| today}',
      'not %me%\'s {best day|finest hour|best game|best performance|night} {😬|💀|}',
      '%me% {has to do better|can\'t keep doing that|needs to wake up|needs a big response next time}',
      '{someone|somebody} {check on|wake up|talk to} %me% {😬|💀}',
      '{where was|what happened to|who replaced} %me% {today|tonight|out there}{?|??} {😬|💀|}',
      '{long|tough|rough} {day|night|one} for %me%{.|,} {happens to everyone|bounce back please|next one has to be better}'
    ],

    // ---------- your own team, after a series ----------
    team_win: [
      '{what a win|big win that|good win|lovely win|huge win|needed that one}{| against %opp%}. {love this team|proud of us|nothing better than winning with this lot|great energy from all three} %me% {🤝|💙|🔥|}',
      '{we move|on to the next one|another one for the boys|that\'s how you do it|three points, good night}. {good shift|great job|big effort|top work} %me%{| and %mate%} {🤝|💪|👊|}',
      '%score%{| against %opp%}. {told you we\'d get it done|never doubted us|we stuck together|we fought for that one} %me% {😤|💙|🤝|}',
      '{comms were perfect today|rotations were on point today|we actually listened to each other today|nobody panicked today|everyone did their job today}. {keep it up|more of that|same again next time} %me% {🤝|🔥|}',
      '{dinner is on|drinks are on|snacks are on} %me% {tonight|after that win}, {team rules|i don\'t make the rules|it\'s only fair} {😂|🍕|}',
      '{so easy|so much fun} to play {next to|with} %me% {when we\'re like this|on days like this|lately} {🤝|💙|}',
      '{group chat is loud tonight|the bus is loud tonight|voice chat is chaos right now} after that one {😂|🔥|} {well played|love you lot} %me%'
    ],
    team_win_goals: [
      '%goals% goals from %me% today. {i just pass and watch|we just had to defend|makes my job easy} {😂|🔥|🎯|}',
      '{just give|get} %me% the ball {and get out of the way|and start the celebration|and jog back} {😂|😤|}. %goals% {goals|of them} today',
      '%me% {was on one today|was everywhere today|could not miss today}, %goals% goals {in that series|and still passing it around} {🔥|🤯|}',
      '{who gave|who let} %me% {that much coffee|an energy drink} {before the series|before kickoff}. %goals% goals {😂|☕|}'
    ],
    team_win_assists: [
      '%assists% assists from %me%. {i owe at least one of those goals|best passer in this league, i said it|every one on a plate} {🤝|🎯|}',
      '{scoring is easy|finishing is easy} when %me% {puts it there|passes like that|plays like that}. %assists% assists today {🙏|🤝|}',
      '{unselfish|generous|smart} as always from %me%, %assists% assists. {people should talk about that more|the highlight pages won\'t show it but we saw it} {💙|👏|}'
    ],
    team_win_saves: [
      '%saves% saves. {%me% won us that|that\'s why we won|i stopped counting}. {thank you|i owe you one|drinks on me} %me% {🧱|🧤|🙏}',
      '{i went up|we all went up} for everything because %me% was {back there|in goal|behind us}. %saves% saves {🧱|🤝|}',
      '{sorry for leaving you alone back there|sorry about my rotation} %me%. %saves% saves, {legend|what a shift|unreal} {😂|🧤|}'
    ],
    team_win_mvp: [
      'mvp %me%. {no debate|not even close|who else|deserved} {🏆|👑|🔥|}',
      '{give|get} %me% the mvp {and a day off|and a pizza|and frame it} {😂|🏆|}',
      '{played with|shared a pitch with} the mvp today. {thanks for the win|nice to meet you|love it} %me% {😂|👑|🤝|}'
    ],
    team_win_bench: [
      '{that one was for you too|wish you were out there with us|we kept your seat warm} %me%. {your turn next|back soon|see you in training} {💙|🤝|}',
      '%me% {helped us prep all week for this|did all the vod work for this one}. {team win, all of us|that counts too} {🤝|👏|}'
    ],
    team_loss: [
      '{heads up|chin up|all good} %me%. {we win together, we lose together|that one\'s on all three of us|we go again|we\'ll fix it together} {💙|🤝|}',
      '{not our day|rough one|that one hurts}. {still wouldn\'t swap this team|still backing every one of us|we review it and come back} %me% {🤝|💙|}',
      '{my fault as much as anyone\'s today|i was off too|i owe us two goals from today} %me%. {next one is ours|we\'ll get it back} {😤|🤝|}'
    ],
    club_you: [
      '%score%{| against %opp%}. {Big shift from|Excellent from|What a game from|Take a bow,} %me% {👏|🔥|💪|}',
      '{Win secured|Job done|Another W}. {Give it up for|Some love for|Show some love to} %me% {👏|💙|🔥}',
      '%me% {today|in that one}: {%goals% goals, |}{%assists% assists, |}{%saves% saves, |}{one|1} {big|happy} {win|fanbase} {✅|🔥|💪}',
      '{Player of the match?|Who was your player of the match?|Best on the pitch?} {We say|We\'re going with|Easy:} %me% {🏆|👏|}',
      '{Hard work pays off|Consistency|That\'s our player|One of our own}. %me% {💙|👏|🔥}'
    ],

    // ---------- clubs (the Hub's result posts) ----------
    club_win: [
      '{Job done|Three points|Win secured|Another one|That\'s the way|Business as usual|Big one|Huge result|Good win|Solid shift}{| against %opp%| vs %opp%}. %score% {🔥|✅|💪|}',
      '%score%{| vs %opp%}. {Back to work|On to the next|Good day at the office|Recover and go again|Focus on the next one|Enjoy it tonight, back at it tomorrow|Onwards|Keep stacking}.',
      '{Big|Huge|Solid|Professional|Gritty|Clinical|Dominant|Hard-fought} {win|result|performance} {today|tonight|from the boys}{| against %opp%}. %score% {✅|🔥|}',
      '{W|WIN|Victory} %score%{| vs %opp%}{ 🔥| ✅|!}',
      '{The boys delivered|Proud of the squad|Squad performance|Team effort|What a team|Everyone stepped up}{| against %opp%}. %score%{.| 💪}',
      '%score% {and we move on|in the bag|- that\'s the standard|and counting}{.| 💪}',
      'Full time{| vs %opp%}: %score%. {Thank you for the support|Great energy from the team|Points on the board|More of that please|Loud crowd, big win|That\'s for you, fans}.',
      '{Another|One more} {W|win} {on the board|in the bag|for the collection}{| against %opp%}: %score% {💪|✅|}',
      '{That|This} {is|was} how we {do it|play|respond}{| against %opp%}. %score%{.| 🔥}',
      '{Huge effort|What a performance|Boys were brilliant|Big shift from everyone|Clinical from start to finish|We kept our heads|Character win|Proud of that one|Patience paid off|Never in doubt|Defence was rock solid|The plan worked|Statement made|Exactly what we needed|Great reaction from the team|Momentum building}{| against %opp%| vs %opp%}. %score%. {More of the same next time|Recovery day tomorrow|Enjoy this one|We keep pushing|That is the level|Onto the next one|Thanks for the noise|Stay humble, stay hungry|Next week we go again|The work continues|Grateful for this team|Big week ahead|Not done yet|We celebrate, then we reset|Keep believing|Head down, keep going}{.| 💪| ✅| 🔥}'
    ],
    club_loss: [
      '{Not our day|Tough one|Not good enough|Hard lesson|Painful one|Frustrating day|Off day}{| against %opp%}. %score%. {We go again|Heads up|Back to the drawing board|We\'ll learn from it|We bounce back}.',
      '%score%{| vs %opp%}. {Disappointing|Not the result we wanted|Frustrating|Not acceptable}. {Back stronger|Reset and respond|We regroup|Lessons learned}.',
      '{Credit to|Fair play to|Well played to|Congrats to} {the opponents|%opp%|them}. %score%. {We regroup|Onto the next|Lessons to take|We\'ll be back}.',
      'Full time{| vs %opp%}: %score%. {We owe you one|Thanks for sticking with us|We\'ll be better|Not good enough from us|Sorry fans}.',
      '%score% {defeat|loss}{| to %opp%}. {Chin up|Plenty to work on|No excuses|We respond next time|Back to training}.',
      '{Tonight|Today} {didn\'t go our way|wasn\'t our night|hurts}{| against %opp%}. %score%. {Back to training|Heads high|We fix it}.',
      '{Not good enough|We fell short|Tough day at the office|Hard one to take|We made it hard for ourselves|Mistakes cost us|Couldn\'t find our rhythm|Not our level today|We let that slip|Small margins|They wanted it more today|Nothing went our way|A day to forget|We owe the fans better|Frustrating from start to finish|Too many errors}{| against %opp%| vs %opp%}. %score%. {We regroup|Back to the drawing board|Heads up, we go again|Lessons learned|We\'ll be back|The response starts tomorrow|Back to training|Time to reset|We fix it together|No excuses|We stick together|Next one matters more|Thanks for the support|Chin up|We learn and move on|Hungry for the next one}.'
    ],
    // a pro's everyday posts (the Hub's own pool is small, so its repeats get reworded with these)
    player_life: [
      '{ranked|solo queue|2s ranked|casual|3s ranked} {is|has been} {genuinely unplayable|actually cursed|testing my patience|a different game|pure chaos|weirdly fun} {today|this week|right now|tonight}',
      '{two|three|four|five} hours of {aerial training|free play|kickoff practice|replay review|1v1s|dribble drills|air roll practice} {and my hands are done|and i still whiffed the first touch|and i feel unstoppable|done, dinner time|and zero progress|and it finally clicked}',
      '{scrims|practice|vod review|team training} {went well|was brutal|was humbling|was a vibe|was long|was actually fun} today. {back at it tomorrow|need sleep|good signs|the work continues|we are cooking|plenty to fix}',
      '{new|fresh|different} {setup|binds|camera settings|controller|deadzone|car} {feeling good|might be the answer|might be a mistake|already paying off|takes some getting used to|is a game changer}',
      '{coffee|energy drink|tea|matcha} number {two|three|four|five} and {it\'s not even noon|scrims haven\'t started|i\'m still tired|i can hear colours|we keep going}',
      '{shoutout|big shoutout|love|respect} to {the boys|my team|the staff|everyone who messaged|our analyst|the fans} {for today|this week|lately|for the support}',
      '{someone explain|who invented|why does|still can\'t figure out} {the double tap|50/50s|ceiling shots|the bounce on this map|kickoff timing|wall reads|backboard defence} {to me|honestly|at this point|this week}',
      '{rest day|day off|recovery day|lazy sunday}. {gaming anyway|touching grass|catching up on sleep|watching other teams play|cooking for once|no rocket league allowed}',
      '{watching|rewatching|going through} {our|last night\'s|the} {vods|replays|games|clips} {and wow|and i have notes|and i want to cry|so you don\'t have to|and it\'s not that bad actually|with snacks}',
      '{can\'t wait for|counting down to|locked in for|ready for} {the weekend|the next match|matchday|the next event|the next series|the playoffs}',
      '{that feeling when|nothing beats|best part of the day:} {a clean rotation|a perfect pass|an open net|a ceiling shot that actually works|a clutch save|winning the 50}',
      '{my|our} {kickoffs|rotations|aerials|recoveries|passing|shooting} {are|have been} {elite|terrible|questionable|improving|on another level|all over the place} {lately|this week|today|recently}',
      '{internet|wifi|pc|controller} {died|dropped|crashed|is acting up} {mid scrim|in overtime|again|twice today}. {send help|unreal|we move|character building}',
      '{new|fresh} {season|split|week}, {new me|same goals|let\'s get it|time to climb|no excuses}',
      '{grinding|practising|working on} {flip resets|musty flicks|half flips|speed flips|air dribbles|fast aerials} {all night|until it works|again|every day this week}'
    ],
    // a club's coach (the Overhaul's coach posts), in their own words
    coach_win: [
      '{Proud of the group|Really pleased with the team|Good work from everyone|Happy with that performance|A mature performance|The players earned that one|Great response from the team|That was a complete performance}{| against %opp%| vs %opp%}. %score%. {We keep building|Back to work tomorrow|Still plenty to improve|On to the next series|The process is working|Enjoy it, then we reset|The details made the difference|Good foundations to build on}.',
      '{Series won|Job done|A good day|A strong series}{| against %opp%}: %score%. {The preparation paid off|The plan held up|The team stayed calm under pressure|Everyone did their job|Communication was excellent today|We controlled the big moments|The players trusted the structure}.',
      '{GG|Well played|Respect to} %opp%. {Pleased to come out on top|Happy to take it|Glad we closed it out|Good to get it done} %score%. {Lots of positives|Good signs|Still more to give|A step forward|We will keep pushing}.'
    ],
    coach_loss: [
      '{Not our day|Disappointing result|A frustrating one|Hard to take|Not the performance we wanted|We fell short today|Tough series|We made it difficult for ourselves}{| against %opp%| vs %opp%}. %score%. {We review it and move on|Plenty to work on|The response matters now|Back to the training room|We learn from this|Heads up, we go again|The group will bounce back|We take responsibility and improve}.',
      '{GG|Credit to|Well played} %opp%{| - better on the day| - they deserved it}. %score%. {We have things to fix|We will watch it back|Lessons to take into the next one|We go again|Time to regroup}.',
      '{Lost|Dropped|Came up short in} {that one|the series}{| against %opp%}, %score%. {Small margins|Mistakes cost us|We were close but not close enough|Not good enough from us}. {Work starts tomorrow|We stay together|We will be better}.'
    ],
    coach_training: [
      '{Good|Solid|Productive|Sharp|Focused|Honest} {session|day|block|practice} with {the team|the group|%club%} today. {Clear focus for the next series|A few things to take forward|The players responded well|Good intensity throughout|We worked on the details|Rotation work paying off|Plenty of energy in the room}.',
      '{Long day|Busy day|Good hours} {in the practice room|on the training pitch|with the boys}. {%club% are working hard|The group is hungry|Everyone is pushing each other|Small improvements every day}.'
    ],
    coach_hire: [
      '{Happy|Excited|Proud|Delighted} to {be joining|join|start with} %club%{.|!} {Looking forward to getting to work|Thanks for the warm welcome|Time to get started|Big ambitions here|Can\'t wait to meet the players}.',
      '{New chapter|New challenge|Fresh start}: {head coach at %club%|joining %club%|coaching %club%}. {Let\'s get to work|Thank you for the trust|Excited for what\'s next}.'
    ],
    club_signing: [
      '{Welcome|Welcome aboard|A warm welcome}{,| to the family,| to %team%,} %player%{.| 🖊️| ✍️| 🤝}',
      '{Official|Confirmed|It\'s official|Done deal}: %player% {joins|signs for|is joining} %team%{.| ✍️| 🤝}',
      '%player% is {here|ours|one of us|in the building}. {Welcome to %team%|Let\'s get to work|Big things ahead}{.| 🖊️}',
      '{Introducing|Say hello to|Please welcome} {our newest signing|our new player|the newest member of %team%}{,| -} %player%{.| 👋| ✍️}',
      '{Pen to paper|Signed and sealed|Ink is dry}{.|:} %player% {is a %team% player|joins the roster|is with us}{.| ✍️}',
      '%player% {in %team% colours|wearing our badge|on the roster}{.|!} {Looks right|Feels right|Let\'s go}{.| 🔥}',
      '{New signing|Roster news|Squad update}: {say hi to|welcome} %player%{.|!} {More to come|Let\'s build|The work starts now}{.| 🤝}'
    ],
    club_departure: [
      '%player% {departs|leaves|moves on from} %team%. {Thank you for everything|Thanks for the memories|Good luck in the next chapter}{.| 🤍| 🙏}',
      '{Farewell|Goodbye|So long}{,|} %player%. {Always part of our story|You\'ll always be family|Thank you for every game}{.| 🤍}',
      '{Thank you|Thanks}{,|} %player%{.|!} {Best of luck with what comes next|All the best for the future|The door is always open}{.| 🙏| 🤍}',
      '{Update|Roster update}: %player% {has left|is leaving|parts ways with} %team%. {We wish them well|Good luck|Thanks for everything}{.| 🤍}',
      '{It\'s time to say goodbye to|We part ways with|Today we say thank you to} %player%{.|,} {Forever one of ours|Go well|Good luck out there}{.| 🤍}'
    ],
    club_injury: [
      '{Team news|Roster update|Update}: %player% {is unavailable|is out|is sidelined|will miss the next games} {for now|until further notice|for a while}. {Get well soon|Rest up|We\'re behind you}{.| 🙏| 💙}',
      '%player% {will be away from the roster|is taking time out|steps away} {for the coming weeks|for now|for a bit}. {We are behind you|Back soon|Take your time}{.| 🙏}',
      '{Wishing|Sending} %player% {a quick recovery|all the best|strength}{.|!} {See you back soon|Come back stronger|The team has you}{.| 💙}',
      '{Unfortunately|Sadly|Bad news:} %player% {won\'t be available|is out|misses out} {for the next few weeks|for now|for a while}{.| 🙏}'
    ],
    player_move: [
      '{officially|it\'s official|done deal}{.|,|:} %team%{.|!} {let\'s get to work|new chapter|big things coming}{| 🖊️| 🙏| 🔥}',
      '{new home|new colours|new team}{:|.} %team%{.|!} {can\'t wait to get started|let\'s go|ready}{| 🔥| 🙏}',
      '{the next chapter is in|onto a new chapter with|signed with} %team%{.|!} {grateful|excited|hungry}{| 🙏| 😤}',
      '%team% {fam|family}{,| -} {let\'s get to work|i\'m here|let\'s win things}{| 🔥| 🤝}'
    ],
    club_congrats: [
      '{Congratulations|Congrats|Huge congratulations} to %team% on %event%. {Deserved winners|Well deserved|What a run}.',
      '{Hats off|Respect} to %team%, {champions of|winners of} %event%. {Well played|Deserved}.',
      '%event% goes to %team%. {Congratulations|Congrats} {from all of us|to the whole team}.',
      '{Big respect|Respect|Credit|Hats off|Well played} to %team%{,| -} {%event% champions|winners at %event%|the best team at %event%}. {A deserved title|They earned it|Proper run|Brilliant all week|Hard to argue with that|We\'ll be coming for it next time|Enjoy it|Some level}{.| 👏| 🏆}',
      '{What a run from|Take a bow,|Champions:|Top of the pile:} %team% {at %event%|win %event%|lift %event%}. {Congratulations from everyone here|Well deserved|Enjoy the celebrations|Respect from us|See you at the next one}{.| 👏| 🏆}'
    ],

    // ---------- your answers (reply choices), by what the post was about ----------
    opt_highlight_respect: ['{appreciate it|thank you|thanks|cheers|means a lot} {🙏|}{| hours in free play for that one| been working on that one| plenty more where that came from}', '{thank you|thanks}{!| 🙏} {that one felt good|still buzzing|the team made space for it|i\'ll take it}', '{means a lot|love the support|glad you enjoyed it} {🙏|}'],
    opt_highlight_callout: ['{just a normal touch|light work|that was me warming up|standard} {tbh|🤷|}', '{told you|said it last week|i warned you}{,|.} {i do this|the mechanics are real|get used to it}', '{wait till you see|that\'s not even} {the next one|my best} {😏|}'],
    opt_highlight_humble: ['{lucky it went in|got a good bounce|honestly half luck|it could have gone anywhere} {😅|tbh|}', 'the {pass|setup|work} from %mate% made that one', '{still can\'t believe|no idea how} that went in {😅|😂}'],
    opt_goal_respect: ['{more to come|plenty more coming|appreciate the love|thanks for the support} {🙏|}', '{thanks|cheers}, {felt good to score|happy to help the team|great feeling}', '{appreciate it|love that}{!|} {need more of those|good to get one}'],
    opt_goal_callout: ['{told you i\'d get one|they should have marked me|easy finish|they left me open}', '{keep doubting|keep sleeping on me}{,|.} {i\'ll keep scoring|works for me}', '{that\'s what i do|standard|routine finish} {🤷|😏|}'],
    opt_goal_humble: ['{team goal really|just in the right place|the boys did the hard work} {😅|}', '{right place right time|tap in honestly}{.|,} {all the team|credit to the build up}', '{easy finish|simple one} after {great work|a great move} {🙏|}'],
    opt_thanks_respect: ['{you made the run|great run|perfect run}, i just found you {🤝|}', '{we do that again|run it back} {next match|next week} {🤝|💪}', '{that\'s|this is} {chemistry|why we drill it|what we practise} {🤝|}'],
    opt_thanks_callout: ['you owe me dinner for that one {😂|}', 'i\'m adding that to my {assist|highlight} reel {😂|}', '{put it on my stats|that\'s my goal really|i\'ll take half} {😂|}'],
    opt_thanks_humble: ['{all you|your finish}{,|.} {what a finish|i just passed it}', 'you did the hard part {🙏|}', '{easy pass|simple ball}, {great finish|you buried it}'],
    opt_mistake_respect: ['{fair|fair enough}. that one\'s on me', '{noted|heard}. it won\'t happen twice', '{yep|yeah}, {bad touch|bad read}. {learning from it|back to training}'],
    opt_mistake_callout: ['come play then {🙂|}', 'easy to say from the {couch|sofa}', '{you try|try it} with {three|two} guys on you {🙂|}'],
    opt_mistake_humble: ['watching the replay now. won\'t happen again', 'yeah i owe the {boys|team} one', '{my bad|that\'s on me}. {buying the team dinner|extra hours this week}'],
    opt_blame_respect: ['fair criticism. i\'ll be better', 'heard. {next match|next one}', '{not good enough from me|i know}. {i\'ll fix it|on to the next}'],
    opt_blame_callout: ['easy to say from the {couch|sofa}', 'we lose together, we win together. try supporting', '{funny|interesting}, you were quiet {when we won|last week} {🙂|}'],
    opt_blame_humble: ['you\'re right. that\'s on me', 'i\'ll take that one', '{all on me|my fault} today. {sorry to the fans|i\'ll make it right}'],
    opt_mock_respect: ['gg. enjoy it while it lasts', 'gg, good finish', '{fair|gg}. {see you next time|rematch soon}'],
    opt_mock_callout: ['you needed my help to score. think about that {😂|}', 'see you next time. bring your highlights', '{enjoy it|frame it}{,|.} {won\'t happen again|first and last time}'],
    opt_mock_humble: ['yeah that one\'s on me. gg', 'can\'t argue with that {😂|}', '{deserved|fair}, {nice finish|gg}'],
    opt_bump_respect: ['fair bump {😂|}', 'clean demo, respect', '{nice timing|good hit}{,|.} {respect|gg}'],
    opt_bump_callout: ['enjoy it. i\'m parking on your car next time', 'demo me all you want, check the scoreboard', '{i\'ll remember that|noted} {😂|🚗}'],
    opt_bump_humble: ['didn\'t even see you coming', 'i had that coming', '{yep|yeah} {got me|flattened} {😂|}'],
    opt_bumped_respect: ['{😂|} happens', 'part of the game', '{fair|clean} hit {tbh|}'],
    opt_bumped_callout: ['respawned and still better', 'watch the replay, i was boosting', '{lucky hit|they got lucky}{,|.} {scoreboard though|check the result}'],
    opt_bumped_humble: ['yeah i got flattened {😂|}', 'that one hurt', '{need|got} to {check my mirrors|look up more}'],
    opt_demo_respect: ['nothing personal {😂|}', 'gg to them', '{all part of the game|just doing my job} {😂|}'],
    opt_demo_callout: ['they\'ll respawn in 3 seconds. i\'ll be waiting', 'park the bus, i\'ll park on it', '{next|who\'s next}? {🚗💨|😂}'],
    opt_demo_humble: ['they had it coming', 'lucky angle {😂|}', '{good timing|right place}{, that\'s all| honestly}'],
    opt_save_respect: ['{keeper mode|on duty|doing my job back there} {🧱|🧤}', '{appreciate it|thank you|cheers}', '{thanks|cheers}{!|}{ that one felt good| keeper duty| the team covered well}'],
    opt_save_callout: ['nothing gets past me', 'shoot at me again, i dare you', '{wall|brick wall} {🧱|}. {try harder|next}', '{they need a better shot|aim for the corners next time}{ 🙂|}'],
    opt_save_humble: ['the team pressured that shot', 'got a touch, that\'s all', '{mostly luck|lucky read}{ honestly|}{ 😅|}'],
    opt_rankup_respect: ['appreciate it {🙏|} grind doesn\'t stop', 'thank you! next rank soon', '{thanks|cheers}{!|} {on to the next one|still climbing}'],
    opt_rankup_callout: ['should have been there weeks ago tbh', 'easy. next.', '{late|overdue} if anything {😏|}'],
    opt_rankup_humble: ['got carried a bit ngl {😅|}', 'still learning in ranked lol', '{good teammates|lucky lobbies} {helped|did half of it} {😅|}'],
    opt_derank_respect: ['fair, bad session. back tomorrow', 'it happens, i\'ll be back', '{rough night|bad day}. {back at it tomorrow|it\'ll come back}'],
    opt_derank_callout: ['come queue then {🙂|}', 'one bad night and everyone\'s an analyst', '{see you|i\'ll be back} {by the weekend|in two days} {🙂|}'],
    opt_derank_humble: ['yeah that one\'s on me {😂|}', 'tilted queue, i deserved that', '{should have stopped|should have logged off} {hours ago|after two} {😂|}'],
    opt_duo_respect: ['best duo in the game {🤝|}', 'again tomorrow, same time', '{good games|great session} {today|tonight} {🤝|}'],
    opt_duo_callout: ['you were the boosted one {😂|}', 'i carried and you know it', '{check the stats|watch the replays} {😂|}'],
    opt_duo_humble: ['you carried me tbh', 'all you today {🙏|}', '{you|you were} {on fire|unreal} today'],
    opt_media_respect: ['thanks for having me {🙏|}', 'good chat, thanks for the questions', '{enjoyed that|good one}{,|.} {thanks|cheers}'],
    opt_media_callout: ['i stand by every word', 'said what i said', '{no regrets|meant it}{.|} {🤷|}'],
    opt_media_humble: ['might have said too much {😅|}', 'came out spicier than i meant lol', '{maybe|probably} {too honest|a bit much} there {😅|}'],
    opt_beef_respect: ['all love. see you on the pitch', 'respect. gg', '{no hard feelings|all good}{.|,} {gg|see you soon}'],
    opt_beef_callout: ['say it to my face next match', 'scoreboard next time. screenshot this', '{talk is cheap|keep talking}{.|,} {see you there|i\'ll answer on the pitch}'],
    opt_beef_humble: ['let\'s leave it. gg', 'water under the bridge', '{enough|that\'s enough} from me{.|,} {gg|all love}'],
    opt_trash_respect: ['{good luck|gl}. {may the best team win|see you out there|looking forward to it} {🤝|}', '{should be a good one|big respect}{.|,} {see you soon|let\'s play}', '{no words|nothing to say} {needed|from me}. {good luck|see you there} {🤝|}'],
    opt_trash_callout: ['{save it|keep that energy} for {after the match|the handshake}. {you\'ll need it|i\'ll remind you}', '{screenshot this|write this down}: {we win|you go home early|you lose} {🙂|📸|}', '{talking already|all that noise}? {must be nervous|sounds like nerves} {😂|🙃|}', '{last words|famous last words}. {see you soon|enjoy them} {👋|🙂|}'],
    opt_trash_humble: ['{you might be right|we\'ll see}, {i\'m just here to play|just happy to be here} {😅|}', '{fair|true}{.|,} {you\'re the favourite|we\'re the underdogs}. {no pressure on me then|nothing to lose} {😅|}', '{i\'m nervous enough already|don\'t remind me} {😂|😅|}'],
    opt_doubt_respect: ['{fair|fair enough}. {let\'s see after the match|hope we change your mind}', '{noted|heard}. {we\'ll answer on the pitch|watch the game}'],
    opt_doubt_callout: ['{screenshot it|saved|bookmarked}. {talk to me after|see you in my mentions later} {📸|🙂|}', '{bet|ok bet}. {we win this one|come back after the match} {🙂|😤|}', '{keep doubting|keep that same energy}{.|,} {please|it helps} {😤|}'],
    opt_doubt_humble: ['{could be|you might be right}. {we\'ll give it everything|we\'ll fight for it}', '{they\'re good, no lie|tough opponent}{.|,} {we\'ll try|one ball at a time} {😅|}'],
    opt_praise_respect: ['{appreciate it|thank you|thanks}{!| 🙏} {means a lot|more to come|onto the next}', '{love the support|thanks for watching} {🙏|💙|}'],
    opt_praise_callout: ['{only the start|get used to it|told you} {😏|🔥|}', '{you\'ve seen nothing yet|wait till the playoffs} {😏|}'],
    opt_praise_humble: ['{team effort|all the boys|still learning} {🙏|}', '{just doing my job|plenty to improve} {🙏|tbh|}'],
    opt_critic_respect: ['{fair|fair enough}. {working on it|i\'ll be better}', '{heard|noted}. {next one|back to training}'],
    opt_critic_callout: ['{come play then|easy from the couch|you\'d last two minutes} {🙂|}', '{ok|cool}{.|,} {see you in the comments when we win|bookmark this}'],
    opt_critic_humble: ['{yeah|honestly} {rough one|bad day}. {back to work|i\'ll bounce back}', '{not my best|could be better}, {i know|fair}'],
    opt_banter_respect: ['{haha|😂} {fair|love it}', '{good one|you got me} {😂|}'],
    opt_banter_callout: ['{who asked|ratio|ok and}{ 😂|}', '{bold|brave} {words|take} {😂|🙃}'],
    opt_banter_humble: ['{can\'t argue|you\'re not wrong} {😂|}', '{fair point|true} {honestly|tbh} {😂|}']
  };
  // An ending your reply can carry, so the same answer rarely reads the same twice.
  const TAIL = {
    respect: '{|||. on to the next|. more to come|. back to work tomorrow|. appreciate you|. big week ahead|, means a lot|. see you next match|. onwards|. the boys earned it|. love this team|. good energy all round|. thanks for watching|. we keep going|. proud of the squad|. more of that please}',
    callout: '{|||. bookmark this|. get used to it|. stay tuned|. noted|. see you next week|. keep watching|. receipts saved|. you\'ll see|. same time next week|. remember this one|. watch this space|. not done yet|. tell your friends}',
    humble: '{|||. still learning|. long way to go|. the team deserves the credit|. we go again|. plenty to work on|. one game at a time|. heads down|. back to the grind|. just grateful|. nothing changes|. focus on the next one|. it\'s a team game|. small steps}'
  };
  // An ending a fan can add after their reaction.
  const FAN_TAIL = {
    hype: '{|||||. what a player|. can\'t stop watching it|. actual cinema|. season highlight already|. the league isn\'t ready|. built for this|. what a signing}',
    callout: '{|||||. rough watch|. yikes|. not the vibe|. please fix this|. every week with this|. i can\'t watch}',
    respect: '{|||||. love to see it|. chemistry is real|. more of this please|. that\'s a team}'
  };
  const MOCK_TAIL = '{||||. see you next time|. gg|. same again next week?|. don\'t change|. love playing you|. keep it up|. sending a thank you card}';
  const FAN_KINDS = new Set(['fan_highlight', 'fan_goal', 'fan_own', 'fan_giveaway', 'fan_demo', 'fan_bumped', 'fan_save', 'fan_blame', 'at_praise', 'at_critic', 'thanks']);
  // The mood of each kind of post, for the emoji someone adds.
  const TONE = { fan_giveaway: 'callout', fan_own: 'callout', fan_blame: 'callout', mock_own: 'callout', mock_giveaway: 'callout', player_bump: 'callout',
    fan_bumped: 'callout', at_critic: 'callout', trash: 'callout', trash_lead: 'callout', trash_behind: 'callout', pre_doubt: 'callout', tx_doubt: 'callout', post_gloat: 'callout', receipts_bad: 'callout', pre_respect: 'respect', post_eat: 'respect', classy_win: 'respect', ratio: 'callout', beef_new: 'callout', beef_hot: 'callout', clap_love: 'callout', duo_cheeky: 'callout',
    thanks: 'respect', squash: 'respect', owning: 'respect', deal: 'respect', humble_king: 'respect', team_loss: 'respect' };
  const TOPICS = new Set(['highlight', 'goal', 'thanks', 'mistake', 'blame', 'mock', 'bump', 'bumped', 'demo', 'save', 'rankup', 'derank', 'duo', 'media', 'beef', 'trash', 'doubt', 'praise', 'critic', 'banter']);

  // ---------- building a line ----------
  function fill(template, vars) {
    return template.replace(/%(\w+)%/g, (m, k) => {
      if (k === 'WHAT') return String(vars.what || '').toUpperCase();
      if (k === 'them') return ({ he: 'him', she: 'her' })[String(vars.they || '').toLowerCase()] || 'them';
      return vars[k] != null && vars[k] !== '' ? String(vars[k]) : ({ they: 'they', their: 'their', mate: 'the team', club: 'the club' })[k] || '';
    });
  }
  function expand(template, r) {
    let t = template;
    for (let guard = 0; guard < 40 && /\{[^{}]*\}/.test(t); guard++) t = t.replace(/\{([^{}]*)\}/, (m, body) => { const opts = body.split('|'); return opts[Math.floor(r() * opts.length) % opts.length]; });
    return t.replace(/\s+([,.!?])/g, '$1').replace(/\s{2,}/g, ' ').replace(/^[\s,]+|\s+$/g, '');
  }
  // A person's way of typing: decided by their name, so the same person always writes the same way.
  const PREFIX = ['ngl', 'honestly', 'lowkey', 'bro', 'yo', 'ok but', 'man', 'genuinely'];
  const SUFFIX = ['fr', 'tbh', 'ngl', 'lol', 'no lie', 'icl'];
  const MOOD = { hype: ['🔥', '😭', '🤯', '💯', '👏', '🙌', '🐐', '😤'], callout: ['😂', '💀', '🙃', '🤡', '😬'], respect: ['🤝', '🙏', '💙', '👏'], neutral: ['👀', '😂', '🤷'] };
  function style(text, who, kind, tone, r) {
    if (kind === 'club' || kind === 'clip' || kind === 'me') return text;
    const h = who ? hash(String(who).toLowerCase()) : Math.floor(r() * 1e9);
    let t = text;
    if (h % 10 < 6) t = t.split(/(@[\w.]+)/).map(part => part.startsWith('@') ? part : part.replace(/\b(?![A-Z]{3,}\b)\w+/g, w => w.toLowerCase())).join('');
    const hasEmoji = /\p{Extended_Pictographic}/u.test(t);
    const habit = (h >>> 4) % 4; // 0: never adds emoji, 3: nearly always
    if (!hasEmoji && habit && r() < habit * 0.3) { const pool = MOOD[tone] || MOOD.neutral; t += ' ' + pool[(h >>> 7) % pool.length]; }
    const talk = (h >>> 11) % 5; // 0-1: plain, 2: a favourite opener, 3: a favourite ending, 4: both now and then
    if ((talk === 2 || talk === 4) && r() < 0.35 && !/^@/.test(t)) t = PREFIX[(h >>> 14) % PREFIX.length] + ' ' + t.charAt(0).toLowerCase() + t.slice(1);
    if ((talk === 3 || talk === 4) && r() < 0.35) t = t.replace(/([\s]*\p{Extended_Pictographic}[\p{Extended_Pictographic}️‍\s]*)?$/u, m => ' ' + SUFFIX[(h >>> 17) % SUFFIX.length] + (m || ''));
    if (!/[.!?\p{Extended_Pictographic}]$/u.test(t) && (h >>> 20) % 4 === 0) t += r() < 0.5 ? '!' : '.';
    return t.replace(/\s{2,}/g, ' ').trim();
  }

  // ---------- what has been said ----------
  function mem(s) {
    s.voice ||= {};
    s.voice.used ||= [];
    s.voice.offered ||= [];
    return s.voice;
  }
  const MEMORY = 1200; // about a season of posts: older than that, people have forgotten
  const remember = (list, sk, max) => { if (!sk) return; list.push(sk); if (list.length > max) list.splice(0, list.length - max); };
  function wallSet(state, s, skip) {
    shapeState = state || shapeState;
    const set = new Set(mem(s).used);
    const posts = (state && state.social && state.social.posts) || [];
    for (const p of posts.slice(0, 500)) if (p && p !== skip) set.add(skeleton(p.text));
    for (const p of ((state && state.social && state.social.archive) || []).slice(0, 300)) if (p && p !== skip) set.add(skeleton(p.text));
    set.delete('');
    return set;
  }

  // A new line of `kind` that is not like anything said recently. opts: { who, as ('fan'|'pro'|'club'|'clip'|'me'), tone, r }
  const KNOWN = new Set(['they', 'their', 'them', 'mate', 'club', 'WHAT']);
  // A template with what we don't know taken out: a choice that needs it is dropped ("{| vs %opp%}" becomes "{}"),
  // and the whole template only when there is no way around it.
  function prune(template, vars) {
    const missing = k => !(KNOWN.has(k) || (vars[k] != null && vars[k] !== ''));
    const store = [];
    const bad = o => (o.match(/%(\w+)%/g) || []).some(m => missing(m.slice(1, -1))) || [...o.matchAll(/\u0001(\d+)\u0002/g)].some(x => store[x[1]] === null);
    let t = template;
    for (let guard = 0; guard < 80 && /\{[^{}]*\}/.test(t); guard++) t = t.replace(/\{([^{}]*)\}/, (m, body) => {
      const keep = body.split('|').filter(o => !bad(o));
      store.push(keep.length ? '{' + keep.join('|') + '}' : null);
      return '\u0001' + (store.length - 1) + '\u0002';
    });
    if (bad(t)) return null;
    for (let guard = 0; guard < 80 && /\u0001\d+\u0002/.test(t); guard++) t = t.replace(/\u0001(\d+)\u0002/g, (m, i) => store[i]);
    return t;
  }
  function say(state, s, kind, vars = {}, opts = {}) {
    shapeState = state || shapeState;
    const r = opts.r || Math.random;
    const list = (G[kind] || []).map(t => prune(t, vars || {})).filter(Boolean);
    if (!list.length) return null;
    const tone = opts.tone || TONE[kind] || 'hype';
    if (opts.suffix == null && FAN_KINDS.has(kind)) opts = Object.assign({}, opts, { suffix: FAN_TAIL[tone] || FAN_TAIL.hype });
    if (opts.suffix == null && /^mock_/.test(kind)) opts = Object.assign({}, opts, { suffix: MOCK_TAIL });
    const seen = opts.seen || wallSet(state, s, opts.skip);
    let best = null;
    for (let i = 0; i < 250; i++) {
      let core = expand(fill(list[Math.floor(r() * list.length) % list.length], vars || {}), r);
      if (opts.suffix) { const m = core.match(/[\s\p{Extended_Pictographic}\uFE0F\u200D]*$/u); const end = m ? m[0] : ''; const base = core.slice(0, core.length - end.length).trim(); core = (base + (/[.!?]$/.test(base) ? ' ' + expand(opts.suffix, r).replace(/^[.,]\s*/, '') : expand(opts.suffix, r)) + (end.trim() ? ' ' + end.trim() : '')).trim(); }
      const text = style(core, opts.who, opts.as || 'fan', tone, r);
      const sk = skeleton(text);
      best = text;
      if (sk && !seen.has(sk)) { seen.add(sk); remember(mem(s).used, sk, MEMORY); return text; }
    }
    remember(mem(s).used, skeleton(best), MEMORY);
    return best;
  }

  // ---------- your reply choices ----------
  function yourReplies(state) {
    shapeState = state || shapeState;
    const set = new Set();
    for (const p of ((state && state.social && state.social.posts) || [])) if (p && (p.mine || p.own)) set.add(skeleton(p.text));
    return set;
  }
  // What a post is about, from its words (the Hub's own posts carry no topic).
  function detect(post) {
    const t = String(post && post.text || '').toLowerCase();
    if (/own goal|own net|wrong net|other team/.test(t)) return 'mistake';
    if (/\bsave|wall|keeper|🧱|🧤/.test(t)) return 'save';
    if (/pass|assist|ball from|set (me )?up|tap it in/.test(t)) return /appreciate the|thanks for the/.test(t) && /😂/.test(t) ? 'mock' : 'thanks';
    if (/demo|bump|flatten|parked|deleted/.test(t)) return 'bumped';
    if (/clear|giveaway|gave (that|it)|panick|missed|whiff|cost us|rough|worst/.test(t)) return 'critic';
    if (/flip reset|double tap|ceiling|air dribble|flick|musty|bicycle/.test(t)) return 'highlight';
    if (/goal|scor|finish|shot/.test(t)) return 'goal';
    if (post && post.tone === 'callout') return 'critic';
    if (post && (post.tone === 'respect' || post.tone === 'hype')) return 'praise';
    return 'banter';
  }
  function optionFor(state, s, topic, tone, post, vars, r, seen) {
    const kind = 'opt_' + (TOPICS.has(topic) ? topic : 'banter') + '_' + tone;
    if (!G[kind]) return null;
    const text = say(state, s, kind, vars, { as: 'me', r, seen, suffix: TAIL[tone] });
    remember(mem(s).offered, skeleton(text), 400);
    return '@' + post.handle + ' ' + text;
  }
  // Three fresh answers (respect, callout, humble) for a post the story wrote.
  // The same post shows the same choices if you open it again.
  function cached(s, key, make) {
    const v = mem(s);
    v.cache ||= {};
    if (v.cache[key]) return v.cache[key];
    const list = make();
    v.cache[key] = list;
    const keys = Object.keys(v.cache);
    if (keys.length > 60) for (const k of keys.slice(0, keys.length - 60)) delete v.cache[k];
    return list;
  }
  function options(state, s, topic, post, vars, r) {
    shapeState = state || shapeState;
    return cached(s, 's' + post.id, () => makeOptions(state, s, topic, post, vars, r));
  }
  function makeOptions(state, s, topic, post, vars, r) {
    const seen = yourReplies(state);
    for (const x of mem(s).offered) seen.add(x);
    return ['respect', 'callout', 'humble'].map(tone => ({ tone, text: optionFor(state, s, topic, tone, post, vars, r, seen) })).filter(o => o.text);
  }
  // The Hub's own answers for its posts: any you have already used or been offered is swapped for a fresh one.
  function freshen(state, s, list, post, vars, r) {
    shapeState = state || shapeState;
    if (!Array.isArray(list) || !post) return list;
    return cached(s, 'h' + post.id, () => makeFresh(state, s, list, post, vars, r));
  }
  function makeFresh(state, s, list, post, vars, r) {
    const mine = yourReplies(state);
    const offered = new Set(mem(s).offered);
    const seen = new Set([...mine, ...offered]);
    const topic = detect(post);
    const out = list.map(o => {
      if (!o || typeof o.text !== 'string') return o;
      const sk = skeleton(o.text);
      if (sk && !mine.has(sk) && !offered.has(sk)) { seen.add(sk); remember(mem(s).offered, sk, 400); return o; }
      const text = optionFor(state, s, topic, ['respect', 'callout', 'humble'].includes(o.tone) ? o.tone : 'respect', post, vars, r, seen);
      return text ? Object.assign({}, o, { text }) : o;
    });
    return out;
  }

  // ---------- the Hub's own posts ----------
  // Posts since the last look that say what something already said: club results are written again with their score,
  // posts at you are written again for what they are about, and anyone else's repeat is taken down.
  function opponentOf(state, clubId, date) {
    const f = (state.fixtures || []).find(x => x && x.played && x.date === date && (x.homeId === clubId || x.awayId === clubId));
    if (!f) return null;
    const other = (state.teams || []).find(t => t && t.id === (f.homeId === clubId ? f.awayId : f.homeId));
    return other ? (other.name || other.short || null) : null;
  }
  // A player or club named in a post (longest name first).
  function whoIn(state, text) {
    const t = String(text || '');
    const list = (state.players || []).map(x => x && x.name).filter(n => n && n.length > 1 && t.includes(n)).sort((a, b) => b.length - a.length);
    return list[0] || null;
  }
  function teamNamedIn(state, text) {
    const t = String(text || '');
    const list = (state.teams || []).map(x => x && x.name).filter(n => n && n.length > 2 && t.includes(n)).sort((a, b) => b.length - a.length);
    return list[0] || null;
  }
  function tidy(state, s, ctx) {
    shapeState = state || shapeState;
    const social = state && state.social;
    if (!social || !Array.isArray(social.posts)) return { rewritten: 0, removed: 0 };
    const v = mem(s);
    // Posts not looked at yet (marked once looked at: the Hub writes some posts early and shows them days later,
    // so their numbers say nothing about when they appeared).
    const fresh = social.posts.filter(p => p && !p.rlcV).sort((a, b) => num(a.id) - num(b.id));
    if (!fresh.length) return { rewritten: 0, removed: 0 };
    for (const p of fresh) p.rlcV = 1;
    v.lastId = Math.max(num(v.lastId, -1), ...fresh.map(p => num(p.id, -1)));
    const freshSet = new Set(fresh);
    const answered = new Set(social.posts.filter(p => p && p.replyTo != null).map(p => p.replyTo));
    // wall: what is on the wall and in the archive. seen: that plus everything said lately (the Hub's posts are checked
    // against both; the story's own posts only against the wall, since the voice already kept them apart from what it said).
    const wall = new Set();
    for (const p of social.posts) if (p && !freshSet.has(p)) wall.add(skeleton(p.text));
    for (const p of (social.archive || []).slice(0, 300)) if (p) wall.add(skeleton(p.text));
    wall.delete('');
    const seen = new Set([...v.used, ...wall]);
    seen.delete('');
    const me = state.userPlayerId;
    const handle = ctx && ctx.handle;
    let rewritten = 0;
    const drop = new Set();
    let k = 0;
    const r = () => { k++; return (hash(state.currentDate + ':' + v.lastId + ':' + k) % 100000) / 100000; };
    for (const p of fresh) { // oldest first
      const sk = skeleton(p.text);
      const dup = sk && (p.rlcStory ? wall.has(sk) : seen.has(sk));
      if (!dup) { if (sk) { seen.add(sk); wall.add(sk); if (!p.rlcStory) remember(v.used, sk, MEMORY); } continue; }
      const overhaulCoach = p.kind === 'coach' && p.rlcCoachId && !p.rlcStory;
      if (p.mine || p.own || (p.kind === 'coach' && !overhaulCoach) || p.kind === 'creator' || p.answered || answered.has(p.id)) { seen.add(sk); wall.add(sk); continue; }
      if (p.gif) { drop.add(p); continue; } // a GIF post that repeats an old one: taken down
      let text = null;
      const score = String(p.text).match(/\b(\d+)\s*[-–]\s*(\d+)\b/);
      const congrats = String(p.text).match(/^Congratulations to (.+?) on (.+?)\./);
      const named = whoIn(state, p.text);
      const teamIn = teamNamedIn(state, p.text);
      const club = (p.kind === 'club' && p.name) || teamIn;
      const coachClub = overhaulCoach ? ((state.teams || []).find(t => t && t.id === p.clubId) || {}).name : null;
      if (overhaulCoach) {
        const kind = score ? (/loss|tough|credit to them|chances|review|defeat/i.test(p.text) ? 'coach_loss' : 'coach_win')
          : /session|productive|practice/i.test(p.text) ? 'coach_training' : /joining|head coach/i.test(p.text) ? 'coach_hire' : null;
        text = kind ? say(state, s, kind, { score: score ? score[1] + '-' + score[2] : null, opp: opponentOf(state, p.clubId, p.date), club: coachClub }, { as: 'club', r, seen }) : null;
        if (!text) { seen.add(sk); continue; } // a coach post is never taken down
      } else if (p.kind === 'club' && named && /welcome|one of us|newest signing|joins|official|is here|introducing|signs/i.test(p.text)) text = say(state, s, 'club_signing', { player: named, team: club }, { as: 'club', r, seen });
      else if (p.kind === 'club' && named && /depart|farewell|leaves|left|thank you for everything|good luck|part of our story|goodbye/i.test(p.text)) text = say(state, s, 'club_departure', { player: named, team: club }, { as: 'club', r, seen });
      else if (p.kind === 'club' && named && /unavailable|sidelined|away from the roster|injur|rest up|recovery|ill\b|sick/i.test(p.text)) text = say(state, s, 'club_injury', { player: named, team: club }, { as: 'club', r, seen });
      else if (p.kind === 'player' && teamIn && /officially|colours|colors|chapter|get to work|new home|signed|joining/i.test(p.text)) text = say(state, s, 'player_move', { team: teamIn }, { who: p.name, as: 'fan', r, seen });
      else if (p.kind === 'club' && congrats) text = say(state, s, 'club_congrats', { team: congrats[1], event: congrats[2] }, { as: 'club', r, seen });
      else if (p.kind === 'club' && score) {
        const lost = /not our day|tough|not good enough|lesson|disappoint|defeat|loss|regroup|go again/i.test(p.text);
        text = say(state, s, lost ? 'club_loss' : 'club_win', { score: score[1] + '-' + score[2], opp: opponentOf(state, p.clubId, p.date) }, { as: 'club', r, seen });
      } else if (p.kind === 'player' && p.targetId == null && !p.replyTo && !p.mention) {
        text = say(state, s, 'player_life', {}, { who: p.name, as: 'fan', tone: 'neutral', r, seen });
      } else if (p.targetId === me && handle) {
        const t = detect(p);
        const bad = t === 'critic' || t === 'mistake' || t === 'mock' || p.tone === 'callout';
        const kind = { save: 'fan_save', thanks: 'thanks', mock: 'mock_giveaway', bumped: 'player_bump' }[t] || (bad ? 'at_critic' : 'at_praise');
        text = say(state, s, kind, Object.assign({ me: '@' + handle, they: ctx.they, their: ctx.their, club: ctx.clubShort }, {}), { who: p.name, as: 'fan', tone: bad ? 'callout' : 'hype', r, seen });
      }
      if (text) { p.text = text; if (p.rlcCoachTextFr) delete p.rlcCoachTextFr; rewritten++; wall.add(skeleton(text)); }
      else drop.add(p);
    }
    for (let i = social.posts.length - 1; i >= 0; i--) if (drop.has(social.posts[i])) social.posts.splice(i, 1);
    return { rewritten, removed: drop.size };
  }

  return { say, options, freshen, tidy, detect, skeleton, expand, fill, prune, style, opponentOf, GRAMMAR: G };
}

if (typeof module !== 'undefined') module.exports = { createVoice };
