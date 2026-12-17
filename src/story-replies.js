'use strict';
// Copyright (c) 2026 marshy (m_arshy). MIT License, see LICENSE.
// RL Career Story: your answers on Socials.
// Every post aimed at you gets three answers of its own, written for what that post says, and each answer fits it
// more or less well: Good, Great, Amazing or Perfect. The better the fit, the more followers (and likes) you get.
//
// How well an answer fits is two things you can see before you pick:
//   1. is it about what they said (spot on), about the subject (on topic), or something you could say to anyone (safe)?
//   2. does the tone suit the post? Laughing off a joke works, laughing off your manager does not.
//
// Lines are written like the rest of the story's: {a|b} picks one, %name% is filled in (a line whose %name% is not
// known is skipped). A line is not offered again until the others for that kind of post have been used.

function createReplies() {
  const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return h >>> 0; };
  const GRADES = ['Good', 'Great', 'Amazing', 'Perfect'];
  const TONE_OF = { r: 'respect', c: 'callout', h: 'humble' };
  const KEY_OF = { respect: 'r', callout: 'c', humble: 'h' };

  // ---------- posts and the answers made for them ----------
  // [name, what the post says, tones from best to worst (r humble, c call out, h laugh it off), answers]
  // Named groups in the pattern (who, opp, n, what) fill %who% and so on.
  const POSTS = [
    // The Hub's fans
    ['whiffs', /rocket rundown|total whiffs|too big to fit/, 'hrc', {
      h: ["the rundown {crashed|gave up} at {game two|match three}. {they sent me the bill|they had to restart it} {😂|💀|}", "that's not a whiff count, that's {a phone number|my high score} {😂|}", "they show mine in {light years|scientific notation} now {😂|}", "i whiffed the button that opens the rundown {😂|💀|}"],
      c: ["there's a {goals|saves} column too. {read that one out as well|count both, that's only fair} {🙂|}", "you read the whole rundown and only posted the whiffs? {post the rest too|come on} {🙂|}", "call me out for the whiffs, that's fine. {just be there when they go in as well|then say it when i hit them too}"],
      r: ["{fair|ok, fair}. cutting the whiffs is {on the list|top of the list} this split. {count them again in a month|check back at the playoffs}", "true, too many whiffs. {first touch drills|an hour of freeplay} every morning until that number fits the screen"] }],
    ['go_pro', /can go pro|go win the major/, 'hrc', {
      h: ["so when do we start? i bring the {snacks|whiffs}, you bring the {mechanics|trophy} {😂|}", "i still think they {mixed up the emails|signed the wrong person}. there is hope for you too {😂|}", "deal. you win the major, i {hold the flag|do the dancing} {😂|}"],
      c: ["the {opens|qualifiers} are open to everyone. {sign up, i mean it|i'll watch your first match} {🙂|}", "easy to type, hard to do. {try one month of it|come to one practice} and we'll talk {🙂|}"],
      r: ["{honestly|genuinely}, enter the opens. {everybody started there|that's how i got here} {🤝|}", "then i'll see you at the major. {first round is on me|save me a seat} {🤝|}"] }],
    ['missed_ball', /missed the ball/, 'hrc', {
      h: ["the ball and me are {on a break|seeing other people|taking some space} {😂|}", "i just like to let the ball {feel confident|think it's safe} first {😂|}", "go on then, study me. {the lab opens at nine|i want my name on the paper} {🔬|😂|}", "i miss the ball. the ball {misses me too|never writes} {😂|💔|}"],
      c: ["you counted every miss? {count the touches too|then you saw the good ones as well} {👀|🙂|}", "say it when i hit them too, {that's all i ask|then we're fair} {🙂|}"],
      r: ["fair, i swung at {a lot of air|too much air} today. {ball first, everything else second|first touches all week}", "{yeah|true}, i have to hit those. {thanks for watching anyway|it will look different next week} {🙏|}"] }],
    ['crossbar', /crossbar/, 'hrc', {
      h: ["wait, the crossbar isn't {worth double|bonus points}? {😂|}", "the crossbar and i are {in a serious relationship|best friends at this point} {😂|💀|}", "new plan: aim for the bar and {score by accident|hope i miss} {😂|}"],
      c: ["hitting the bar is {two centimetres|a hair} from a goal. {say both|don't call it nothing} {🙂|}", "somebody had to take that shot. {nobody else was shooting|i'd take it again} {🙂|}"],
      r: ["{two|three} centimetres. {they go in next week|that bar owes me one} {🤝|}", "true, i have to keep those {under the bar|down}. {shooting drills|shooting practice} tomorrow"] }],
    ['hub_scoreboard', /^@me scoreboard/, 'hrc', {
      h: ["the scoreboard blocked me {😂|}", "my eyes were closed, what did it say? {😂|}"],
      c: ["i can read it, thanks. {did you see the replays as well|what did you think of the game itself} {🙂|}", "a scoreboard doesn't show {who tracked back|the hard work}. {have a look at the replay|watch it once} {🙂|}"],
      r: ["it says you {won|were better}. {gg|well played} {🤝|}"] }],
    ['did_nothing', /did nothing all series/, 'crh', {
      c: ["that's not true and you know it. {watch the defending|check the shots and the saves} {🙂|}", "nothing? {tell me which minute|show me}. i was {there for all seven games|back in goal half the night} {🙂|}"],
      h: ["not true, i also {used a lot of boost|got demoed a lot} {😂|}", "i did stand in the way {a lot|beautifully} {😂|}"],
      r: ["quiet series from me, {true|yes}. {the next one won't be|i owe you a better one}"] }],
    ['my_name', /keep my name out/, 'rch', {
      c: ["you brought my name up first. {i'm only answering|let's leave it there} {🙂|}", "say it to me, not about me. {my messages are open|i'm right here} {🙂|}"],
      h: ["what name? {i forgot it already|i only remember the car} {😂|}"],
      r: ["fair. {let's talk on the pitch|nothing but game from now on} {🤝|}"] }],
    ['sure_buddy', /sure buddy|run it back whenever/, 'crh', {
      c: ["then let's do it and stop posting. {tonight|you pick the server} {🙂|}", "you said whenever. {pick a day|i'm holding you to it} {🙂|}"],
      r: ["run it back. {any day|just say when} {🤝|}"],
      h: ["give me {ten minutes|a week} to {find my mechanics|warm up} {😂|}"] }],

    // Other players having a go at you (the Hub's lines)
    ['stalling', /stalling/, 'hrc', { h: ["that wasn't stalling, my car is just {slow|shy} {😂|}"], c: ["it's in the rules and everybody does it. {be honest|you would too} {🙂|}", "you had five minutes to {score|get the ball off me}. {don't blame the last twenty seconds|that's on both of us} {🙂|}"], r: ["fair, not the prettiest end. {job done though|it was a tactic, nothing personal}"] }],
    ['demo_kickoff', /demo every kickoff|goes for the demo/, 'hrc', { c: ["if it's that easy to read, {why did it work|move next time} {🙂|}", "it's part of the game and {you do it too|you know it}. {let's not act surprised|fair's fair} {🙂|}"], h: ["i aim for the ball. {the ball is rude and moves|i keep finding you} {😂|}"], r: ["noted, time for a new kickoff. {thanks for the scouting report|you read it well} {🤝|}"] }],
    ['demo_admins', /complained to the admins/, 'crh', { h: ["i wrote them a letter {with a stamp|in all caps}. {still waiting|no reply} {😂|}"], c: ["i never said that. {don't put words in my mouth|show me where} {🙂|}", "that's made up and {you know it|we both know it} {🙂|}"], r: ["never happened. a demo is part of the game {🤝|}"] }],
    ['demo_chat', /demos you then chats|demo spam|demo on the kickoff/, 'hrc', { c: ["demos are in the game for everyone. {look around a bit more|you get me as well} {🙂|}", "you bumped me twice before that one. {tell that part too|post that clip too} {🙂|}"], h: ["my brake pedal is {decoration|broken} {😂|}", "i was going for the boost and you were {parked on it|in the way} {😂|}"], r: ["fair, i'll keep the bumps {clean|for the bracket}. no hard feelings {🤝|}"] }],
    ['names', /not naming names|knows what he did/, 'crh', { h: ["i know what i did and i'd {like a lawyer|do it again} {😂|}", "is this about the {open net|snacks}? {😂|👀|}"], c: ["if you mean somebody, {say it to them|send a message}. {i'm easy to find|i don't bite} {🙂|}", "say it or don't. {the dm is open|i'd rather hear it straight} {🙂|}"], r: ["if something bothered you, {my dms are open|let's talk about it}. {i mean it|no drama} {🤝|}"] }],
    ['ballchase', /ballchasing|like the ball owes/, 'hrc', { h: ["the ball started it {😂|}", "it has my {wallet|house keys} {😂|}", "i see ball, i go to ball. {that's the whole playbook|coach is crying} {😂|}"], c: ["watch the rotation, not just the ball. {then tell me again|look where the other two are} {🙂|}", "someone has to go first. {that's the plan, not a chase|ask my teammates if they mind} {🙂|}"], r: ["fair, i can rotate {out earlier|a lot better}. {working on it|on the list for this week}"] }],
    ['back_post', /back post/, 'hrc', { h: ["back post? {is that a new map|which shop sells those} {😂|}", "i went once. {it was cold|didn't like the view} {😂|}"], c: ["i was back post {most of the night|for the two saves before that}. {one miss doesn't make it a habit|watch the whole half} {🙂|}"], r: ["{good note|fair}. back post rotations {this week|in scrims tomorrow}. {watch me|check again soon}"] }],
    ['kickoff_1v1', /kickoff is not/, 'hrc', { h: ["wait, there are other people {in the car park|on the pitch}? {😂|}", "tell my {thumb|boost button}, i have no control over it {😂|}"], c: ["a kickoff takes three people. {don't put that on one|look at where everyone went} {🙂|}"], r: ["fair, we need better cheating up. {on it|good point}"] }],
    ['overrated', /overrated|not sure what .* brings/, 'rch', { c: ["overrated by who? {i never rated myself|i just play} {🙂|}", "that's your opinion. {tell me after the next match as well|say it on the pitch} {🙂|}"], h: ["my mum rates me. {that's all i need|she's the whole fan club} {😂|}", "i bring the {snacks|vibes} and the occasional whiff {😂|}"], r: ["fair opinion. {i'd rather change it on the pitch|give me the rest of the split}"] }],
    ['talks', /talks more than|all talk|talks a big game/, 'hrc', { c: ["you're posting about me posting. {think about that|read it back} {🙂|}", "i answer people, that's all. {it's called being polite|you did tag me} {🙂|}"], h: ["talking is my {best mechanic|only consistent touch} {😂|}"], r: ["then i'll let the next one do the talking. {see you there|no more words}"] }],
    ['leaves_ranked', /ranked he leaves|ranked (they|she) leaves|queue into @me/, 'crh', { h: ["my router {sees your name and panics|is scared of you} {😂|}", "dinner was ready. {every time|it's always pasta} {😂|🍝|}"], c: ["that was {one game|my internet}, not a habit. {don't make it a story|check the rest} {🙂|}", "you weren't in that lobby for the {first five minutes|whole thing}. {ask the others what happened|there's more to it} {🙂|}"], r: ["next one i stay to the end, {promise|you have my word}. {send the invite|add me} {🤝|}"] }],
    ['trophies', /win something that matters|no trophies/, 'rch', { c: ["fair point, so let me {work on it|play for one}. {no need to say it every week|you can say it again in june} {🙂|}", "you need a whole team for a trophy. {don't hang it on one name|we're building one} {😤|}"], r: ["fair, the cabinet is empty. {that's why i train|not for long}"], h: ["i won {a raffle|most improved} in school. {doesn't count?|top that} {😂|}"] }],
    ['paid', /getting paid/, 'rch', { h: ["paid? nobody told me we {get paid|were getting paid} {😂|👀|}", "mostly in {boost pads|pizza} {😂|🍕|}"], c: ["talk to me about the game, not my {bank account|contract} {🙂|}", "i'd play this for free, and i did for {five years|most of my life}. {leave the money out of it|ask anyone} {🙂|}"], r: ["lucky to do this for a living. {now i have to earn it|i don't forget that} {🙏|}"] }],
    ['pass', /passed once/, 'crh', { h: ["i passed once. {2019|it was a sunday}. {never again|didn't come back} {😂|}", "every missed shot is a pass if you {believe|squint} {😂|}"], c: ["have a look at the assists before you {post that|say that} {🙂|}", "i pass when it's on. {you only clipped the one time it wasn't|watch the full match} {🙂|}"], r: ["fair. {looking for %mate% more|more passing} is the goal this week {🤝|}"] }],
    ['stats', /behind the stats/, 'crh', { c: ["you brought up the stats, not me. {i'd rather talk about the match|pick one} {🙂|}", "i don't hide. {ask me anything about that match|i'm right here answering you} {🙂|}"], h: ["it's the only thing in this team big enough to {hide behind|cover my whiffs} {😂|}"], r: ["fair, wins first. {i'd swap every stat for one|stats don't lift trophies}"] }],
    ['best_on_team', /best player on your team/, 'crh', { r: ["i'm not, and that's {the best part|why i like it here}. %mate% is different class", "best player on my team is {whoever has the ball|%mate%}. {easy question|ask anyone} {🤝|}"], h: ["i'm not even the best player in my {house|kitchen} {😂|}"], c: ["leave my teammates out of it. {we win together|all three of us earned it} {🙂|}"] }],
    ['ranked_hero', /ranked hero/, 'rch', { h: ["hero? {finally some respect|i'll take it, where's my cape} {🦸|😂|}"], c: ["ranked and matches are two different jobs. {i work at both|judge me on both} {🙂|}"], r: ["pro is another level, agreed. {learning it every week|that's why i'm here}"] }],
    ['goes_quiet', /goes quiet|big ones|games that matter|shows up when the cameras|disappears in/, 'rch', { c: ["that's one big game. {what about the others|name a second one} {🙂|}", "i didn't hide in that one, i {played badly|missed}. {there's a difference|call it what it was} {🙂|}"], r: ["fair, i owe a big one in a big one. {this time|no more words until then}"], h: ["i'm shy, {the lights are bright|there are so many people} {😂|}"] }],
    ['servers', /servers|about lag/, 'crh', { h: ["it was the servers. {and the sun|and my chair}. {and the moon|and the whiffs} {😂|}", "my lag is {all natural|between the ears} {😂|🧠|}"], c: ["i never blamed the servers. {show me where|check again} {🙂|}"], r: ["no excuses, ping or not. {i have to be better|that one's on me}"] }],
    ['ready', /hope he is ready|hope (they|she)|cannot wait to play @me|back for more/, 'crh', { c: ["we'll both be ready, {so less talking|let's just play} {🙂|}", "i'll be there on time. {make sure you are too|see you at kickoff} {🤝|}"], r: ["can't wait either. {best team wins|let's make it a good one} {🤝|}"], h: ["ready-ish. {give me one more coffee|i found one of my gloves} {😂|☕|}"] }],
    ['too_online', /tweets are spicier|hot takes|freeplay as|bring better takes|does on here/, 'hrc', { h: ["typing is {cardio|finger training} {😂|}", "my thumbs need {two jobs|rest days from freeplay} {😂|}"], c: ["you're here as well, {it's fine for both of us|same app, same hour} {🙂|}", "freeplay is done for today, {i'm allowed a phone|ask my coach} {🙂|}"], r: ["fair. {phone away, freeplay on|less posting, more training}. {see you out there|done} {🤝|}"] }],
    ['free_goals', /free goals|leave the net open|doing on defence/, 'hrc', { h: ["i keep the door open, {i was raised polite|it's hot in there} {😂|}", "my defence is a {concept|work of art, nobody gets it} {😂|}"], c: ["those were mistakes and i said so. {don't act like i gave up|i owned every one} {🙂|}"], r: ["too open at the back, true. {that gets fixed this week|we close that door next time} {🔒|}"] }],
    ['highlight_reel', /highlight reel/, 'rhc', { c: ["i post the bad ones too, {scroll down|have a look} {🙂|}", "the reel is for the people who like it. {you don't have to watch|nobody's forcing you} {🙂|}"], h: ["the blooper reel is longer {😂|}"], r: ["fair. {i'll take the ugly win next time|a win over a clip, always}"] }],
    ['talk_about_me', /talking about me|say it in the bracket/, 'crh', { c: ["if i have something to say, {i'll say it to you|i'll tag you}. {i haven't|that wasn't me} {🙂|}", "you heard wrong. {ask me next time|i've got no problem with you} {🤝|}"], r: ["all i said is that you're {tough to play|good}. {ask anyone|see you in the bracket} {🤝|}"], h: ["i talk about {food|everyone}, don't feel special {😂|}"] }],
    ['controller', /new controller/, 'hrc', { h: ["both. {sponsors, call me|christmas is coming} {🎁|😂|}", "this controller has {seen things|a crack and a soul} {😂|}"], c: ["the controller is fine. {you can say i played badly|just blame me} {🙂|}"], r: ["no new excuses, {same controller, better player|just more hours}. {watch|you'll see}"] }],
    ['boost', /stealing boost|free boost/, 'hrc', { h: ["i have a {boost problem|boost addiction}. first step is admitting it {😂|}", "i saw it, i was {hungry|thirsty} {😂|}"], c: ["we share the boost, {ask my teammates|it's a plan}. {you're watching one car|look at all three} {🙂|}"], r: ["fair, i'll leave you {the next one|a full hundred} {🤝|}"] }],
    ['what_a_save', /what a save|calculated/, 'hrc', { c: ["quick chat after my miss? {say gg and mean it|you can do better than that} {🙂|}", "i'd say that to you when it is {a good save|true} {🙂|}"], h: ["wrong button, i was going for {thanks|nice shot} {😂|}", "my d-pad is stuck {😂|🎮|}"], r: ["too much chat from me, {my bad|fair}. {gg|see you next time} {🤝|}"] }],
    ['chat', /toxic|chatting that|in chat|the bm|chat like that|same chat|bait me|all that chat|sent me a message|chat and not one/, 'rch', { r: ["if i went too far in chat, {sorry|my bad}. {gg|heat of the moment} {🤝|}", "fair, i'll leave the chat {alone|off} next time. {good game|gg} {🤝|}"], h: ["i typed {one handed|gg with the wrong keyboard}, explains the gameplay too {😂|}", "my chat wheel has {a mind of its own|better mechanics than me} {😂|}"], c: ["that was in the heat of it. {don't act like you've never done it|you typed a few too} {🙂|}", "we both said things. {say the whole story|i'll stop if you stop} {🤝|}"] }],
    ['celebrated', /celebrating a goal/, 'hrc', { h: ["you should see me when i {find parking|get the last slice} {🎉|😂|}", "i don't score often, {let me have it|i have to enjoy them} {😂|}"], c: ["let people enjoy a goal. {it's a game|you'd do the same} {🙂|}"], r: ["no disrespect meant, {just love the game|i just like scoring} {🤝|}"] }],
    ['tilted', /tilting/, 'hrc', { h: ["tilted? i was {horizontal|upside down} {😂|}", "my car drives like that {even when i'm calm|by design} {😂|}"], c: ["i was annoyed, not tilted. {you would be too|there's a difference} {🙂|}"], r: ["yeah, my head went. {working on that|that's the next thing to fix}"] }],
    ['faked', /faked @me/, 'hrc', { h: ["four times, {you missed the one in the tunnel|but who's counting} {😂|}", "i believed in you {every time|three times}. i'm a trusting person {😂|}"], c: ["you got one. {say well played next time instead|be nice about it} {🙂|}"], r: ["{good fake|nice moves}, honestly. {won't bite next time|i've got it on video now} {🤝|}"] }],
    ['no_gg', /no gg|before the end screen/, 'rch', { r: ["you're right, that was poor. gg, {well played|late but i mean it} {🤝|}", "gg. {should have said it there|sorry it's late} {🤝|}"], h: ["i pressed {leave|the wrong button} with my {elbow|forehead}. gg {😂|}"], c: ["i said gg {in the lobby|to your captain}. {ask them|check before you post} {🙂|}"] }],
    ['roll_us', /they would roll us/, 'rhc', { h: ["we did roll. {down the hill|in the wrong direction} {😂|}"], c: ["you won, enjoy it. {no need to rub it in|keep it classy} {🤝|}"], r: ["we talked, you played. {gg|fair enough} {🤝|}"] }],
    ['reset_attempts', /flip reset attempts/, 'hrc', { h: ["attempts? that was {modern art|interpretive dance} {😂|🎨|}", "one day. {one day|probably not tuesday} {😂|}"], c: ["how do you think people learn it? {you have to miss first|by missing it, a lot} {🙂|}"], r: ["i'll keep trying, {that's the only way it lands|thanks for the push} {🤝|}"] }],
    ['ballcam', /ballcam/, 'hrc', { h: ["wait, that's a button? {😂|}", "i was enjoying the view {😂|🌅|}"], c: ["play your own game and {i'll play mine|let me pick my camera} {🙂|}"], r: ["fair, i lost the ball too often. {camera's sorted now|that gets better}"] }],
    ['did_not_chat_good', /no chat, just ball|never gets tilted|classy|shoutout .* for the gg|nicest/, 'rhc', { r: ["means a lot. {win or lose, we shake hands|respect goes both ways} {🤝|}", "that's how i want to play it. {thank you|you too} {🤝|}"], h: ["i'm only calm because my {mic|keyboard} is broken {😂|}", "you should hear me {in the car|off stream} {😂|}"], c: ["more people should play like that. {looking at you, whole lobby|it costs nothing} {🙂|}"] }],

    // Other players being kind
    ['sleep_on', /sleep on|deserves way more|underrated|keep an eye on|quiet worker/, 'rhc', { r: ["appreciate you saying that out loud. {people will wake up|i'll keep working in the quiet} {🤝|}", "that means a lot from {you|someone who knows}. {i'll make it loud soon|won't waste it} {🙏|}"], h: ["shh, {let them sleep|don't wake them up}. {it's easier|i like the quiet} {🤫|😂|}"], c: ["talk about %mate% as well then. {nobody does|that's who they're sleeping on} {🙂|}"] }],
    ['top_ten', /not top 10/, 'rhc', { r: ["big words, {thank you|appreciate it}. {now i have to prove you right|i'll try to earn them} {🙏|}"], h: ["top 10 of what, {snacks eaten|boost wasted}? {😂|}", "please tell my {coach|manager}, slowly and loudly {😂|}"], c: ["put my two teammates on that list first, {then we can talk|i mean it} {🙂|}"] }],
    ['praise', /genuinely one of the best|best in the league|what a player|the real deal|built for this|future/, 'rhc', { r: ["that means a lot, {thank you|honestly}. {i'll keep working|plenty left to learn} {🙏|}", "{thank you|appreciate you}. {it's a team thing|%mate% makes it a lot easier} {🤝|}"], h: ["can you {say that again|repeat that} while my {mum|coach} is listening {😂|}", "{screenshotting|saving|framing} this for my next bad game {😂|}"], c: ["tell me again after a {bad|losing} week. {that's when it counts|then i'll believe you} {🙂|}"] }],
    ['mechanics', /cleanest mechanics|look easy/, 'rhc', { r: ["years of freeplay behind that, {so it means a lot|thank you} {🙏|}"], h: ["looks easy because you can't hear me {screaming|begging the ball} {😂|}", "don't watch the {warm-up|other half of the vod} then {😂|}"], c: ["tell people about the {hours|early mornings} too. {that's the real trick|nobody posts those} {🙂|}"] }],
    ['vods', /watching @me vods|makes me better|scrimming against/, 'rhc', { r: ["works both ways, i've got {yours|your vods} open too {🤝|}", "then let's scrim more, {we both win|any evening} {🤝|}"], h: ["skip the {first ten minutes|kickoffs}, trust me {😂|}"], c: ["watch %mate%'s ones too. {that's who i learn from|seriously} {🙂|}"] }],
    ['hard_worker', /hardest working|reason i grind|did not stop moving|everywhere|three players/, 'rhc', { r: ["that's the compliment i like most. {thank you|work never lies} {🙏|}", "see you in freeplay at {midnight|one} then {🤝|}"], h: ["i stop moving when {the boost runs out|i find the couch} {😂|}", "i was lost, {not everywhere|that's different} {😂|}"], c: ["say that about the whole team. {we're all in at nine|nobody here skips a day} {🙂|}"] }],
    ['rotations', /rotations are/, 'rhc', { r: ["coach is going to {frame this|read this out loud}. {thank you|appreciate it} {🤝|}", "rotations are a team thing, {%mate% makes mine look good|so this one's for the team} {🤝|}"], h: ["masterclass? i was {driving to the boost|lost} {😂|}", "i just go {wherever %mate% isn't|round and round} {😂|}"], c: ["more posts like this please. {the other two thirds matter|rotation wins games} {🙂|}"] }],
    ['lucky_team', /any team would be lucky/, 'rhc', { r: ["i'm the lucky one here. {but thank you|great group} {🤝|}"], h: ["wait until they hear me {sing|on comms} {😂|}"], c: ["it's the other way round. {tell them that|i'm the lucky one, put that in} {🙂|}"] }],
    ['game_sense', /reads the (play|game)|decision making|game sense/, 'rhc', { r: ["that's the part i work on most. {thanks for noticing|you made my day} {🧠|🙏|}"], h: ["i guess. {a lot|every single time} {😂|}", "one brain cell, {working overtime|full effort} {🧠|😂|}"], c: ["don't tell everyone, {i only have the one trick|they'll start faking me} {🤫|}"] }],
    ['a_problem', /is a problem|the real deal|annoying to play/, 'hrc', { h: ["my maths teacher said {the same|that too} {😂|}", "annoying is my {love language|best mechanic} {😂|}"], r: ["highest compliment there is. {same to you|thank you} {🤝|}"], c: ["hey, i'm {nice really|not a problem, i'm a person} {🙂|}"] }],
    ['win_things', /win a lot of|world champ/, 'rhc', { r: ["i'll remember who said it first. {thank you|you get a photo with it} {🏆|🙏|}"], h: ["can i get that in writing for my {mum|landlord}? {😂|}"], c: ["don't say it yet, {say it when we have done it|help us get there first} {🤞|}"] }],
    ['ranked_mate', /ranked queue with|carried me in a 2v2|good vibes in queue/, 'hrc', { h: ["carried? my back still {hurts|clicks} {😂|}", "i only remember {the whiffs|us laughing} {😂|}"], r: ["best kind of evening. {same time this week?|we go again} {🤝|}"], c: ["then add me and {stop queueing alone|let's go again} {🙂|}"] }],
    ['shadow_def', /shadow defence|brick wall|get anything past|defence today was/, 'rhc', { r: ["defence wins these, {glad someone sees it|thank you}. {tough to keep you out|you made me work} {🧱|🤝|}"], h: ["i hide in the net and {hope|close my eyes} {😂|🧱|}"], c: ["shadow defence deserves more posts like this. {tell the highlight pages|less flips, more of this} {🙂|}"] }],
    ['on_form', /on form nobody|was flying|out of his mind|played out of/, 'rhc', { r: ["one of those days where everything lands. {thank you|well played to you too} {🤝|}"], h: ["flying because i forgot {how to land|where the ground is} {😂|}"], c: ["tell me the same thing when i'm {off form|in a bad week}, that's when i need it {🙂|}"] }],
    ['work_goals', /work for every single goal|hardest series|a battle|it is a war|tough series|what a series|pressure was relentless|tough opponent/, 'rhc', { r: ["that was a proper fight. {gg, i needed ice after|respect, see you in the next one} {🤝|}", "best kind of series, {both of us left it all out there|no breaks}. gg {🤝|}"], h: ["i'm still {sweating|on the floor} {😂|}", "my controller needs {a holiday|physio} {😂|}"], c: ["name all three of us next time. {it took three|nobody did that alone} {🤝|}"] }],
    ['redirect', /redirect/, 'rhc', { r: ["%mate% put it on a plate, {i just said yes|all i did was be there} {🤝|}"], h: ["i was trying to {clear it|get out of the way} {😂|}"], c: ["that pass was {perfect|better than the shot}. {post about the pass|credit that too} {🙂|}"] }],
    ['kickoffs_good', /kickoffs were unreal/, 'rhc', { r: ["hours of kickoffs, {finally paid off|coach will love this}. thank you {🤝|}"], h: ["i close my eyes and {press everything|count to three} {😂|}"], c: ["that's all {coach|the practice}. {say thanks to them|put their name on it} {🙂|}"] }],
    ['air_dribble', /air dribble/, 'rhc', { r: ["been chasing that one for {months|a whole split}. thank you {🙏|}"], h: ["the ball was {stuck to me|holding on for its life} {😂|}", "i just couldn't get {it|the ball} off my nose {😂|}"], c: ["everyone can learn it, {stop saying you can't|start today}. {one hour a day|it's only time} {🙂|}"] }],
    ['glad_not', /do not have to play @me every week/, 'hrc', { h: ["my {neighbours|teammates} say the same {😂|}"], r: ["likewise. {once a split is enough for my heart|you're a nightmare too} {🤝|}"], c: ["i'll say the same about you. {don't sell yourself short|you'd have done fine} {🤝|}"] }],
    ['run_back', /run it back/, 'rch', { r: ["anytime. {same energy|that was fun} {🤝|}"], c: ["yes, and bring that same energy. {i want a proper game|no easy ones} {🤝|}"], h: ["after my {nap|ice bath} {😂|}"] }],
    ['great_games', /great games|had a blast|played .* today that|^gg @me|best of the/, 'rhc', { r: ["gg, {enjoyed every minute|that was a pleasure}. {see you soon|all the best until then} {🤝|}"], h: ["i enjoyed it {once my hands stopped shaking|from the respawn screen} {😂|}"], c: ["more series like that please, {everyone|the whole league} {🤝|}"] }],

    // Your matches: saves
    ['save_how', /how (did|on earth|in the world|do)|reach that|get there|get a touch|even see that/, 'hrc', { h: ["i have no idea either, {i was falling|i blinked} {😂|🤯|}", "physics looked away for a second {😂|}", "i jumped, i prayed, {it hit me|the ball did the rest} {🙏|😂|}"], r: ["read it early and {committed|went}. {glad it stayed out|one of my favourites} {🧤|}", "last bit of boost and {a long stretch|a lot of hope}. thank you {🧤|🙏|}"], c: ["ask %mate% too, {who cut off the pass|that's why i only had one side to cover} {🙂|}", "you'd have got there too, {don't clap like it's magic|it's just reading it early} {🙂|}"] }, 'save'],
    ['save_wall', /wall|closed the net|shut the door|locked it|said no|getting past|not a thing/, 'rhc', { c: ["i'm not a wall, {one did go in|check the first goal}. {we defend with three|thank the other two} {🙂|}", "a wall needs three bricks. {tag the other two|don't forget them} {🧱|}"], r: ["clean sheets are a three player job. {%mate% was huge too|proud of the back line} {🧱|🤝|}"], h: ["wall? i just {parked there|got stuck in the net} {😂|🧱|}"] }, 'save'],
    ['save_thought', /thought (they had|that one was in|it was in|it)|point blank|rocket from|no thanks|shot from/, 'rhc', { c: ["that's why you never stop playing. {kids, take note|go for every ball} {🙂|}", "never celebrate early. {i've done it too|we've all been there} {🙂|}"], h: ["so did i, {honestly|i was already sad} {😂|}"], r: ["never over until it crosses the line. {great shot from them though|respect to the shot} {🤝|}"] }, 'save'],
    ['save_match', /saved the series|kept us alive|was the match|won us that|the moment|own highlight/, 'rhc', { r: ["one save, but the boys {finished it|did the rest}. {what a team|that's a win for all of us} {💙|🤝|}", "that's the one i'll {remember|tell my kids about}. thank you {🙏|}"], h: ["i was more scared than {you|all of you} {😂|}"], c: ["one save doesn't win a match. {look who scored|the other two did the rest} {🙂|}"] }, 'save'],
    ['save_gloves', /gloves|keeper/, 'hrc', { h: ["size {medium|large} please, and {a little hat|knee pads} {🧤|😂|}", "do they come in {team colours|car size}? {🧤|😂|}"], r: ["keeper of the week goes to {the whole back line|everyone who tracked back}, but i'll {wear them|take the gloves} {🧤|🙏|}"], c: ["if i get gloves, {my teammates get medals|the post gets one too} {🧤|}"] }, 'save'],
    ['save_rewind', /rewind|replay the|the angle|physics|not be possible/, 'hrc', { h: ["i've watched it {ten times|all night} and i still {think it goes in|don't trust it} {😂|}", "physics sent me {a warning|an invoice} {😂|}"], r: ["glad somebody else is {replaying it too|still watching it}. {thank you|made my night} {🧤|🙏|}"], c: ["rewind a bit more, {look at the block before it|%mate% started that} {🙂|}"] }, 'save'],
    ['save_eats', /eats it|swats|criminal|illegal|absurd|disgusting|outrageous|unreal|ridiculous/, 'hrc', { h: ["officer, i can explain {😂|🚓|}", "i'll come quietly {🚓|😂|}"], c: ["be kind to the shooter, {that was a great shot|they did everything right} {🤝|}"], r: ["best feeling in the game. {thank you|love those} {🧤|🙏|}"] }, 'save'],

    ['save_read', /already there|saw it coming|going|instincts|positioning|anticipation|pure reading|teach that|read that shot|the season|last line/, 'rhc', { r: ["that's the part nobody sees. {thank you for noticing|glad you did} {🧤|🙏|}", "hours of replays went into that {one|read}. {thank you|worth it} {🧤|🙏|}"], h: ["i was just {parked there|late for the boost} {😂|}", "read it? i {guessed left|flipped a coin} {😂|🪙|}"], c: ["this is the part people should talk about. {reading beats reaching|more of these posts} {🙂|}"] }, 'save'],
    ['save_any', /save|stop|eats|reach/, 'hrc', { h: ["i still hear the {post|ball} {sighing|laughing} {😂|}", "full stretch, eyes {closed|half open} {😂|🧤|}"], r: ["keeping one out feels better than scoring. {thank you|really} {🧤|💙|}"], c: ["clap for the shot as well, {that was going top corner|it deserved a goal} {🤝|}"] }, 'save'],

    // Goals and mechanics
    ['hl_teach', /teach me|tutorial|show me|explain/, 'rhc', { r: ["first step: {air roll left until you dream about it|low gravity in freeplay for a week}. {you'll get it|i'll make that video} {🤝|}", "tutorial's coming. {start with slow, high touches|get the first touch right, the rest follows} {🤝|}"], h: ["step one: miss it {400|a thousand} times. {that's the tutorial|step two is the same} {😂|}", "if i knew how, i'd do it {twice|again} {😂|}"], c: ["it's all on video, go and {learn it|try it}. {no excuses|send me yours when it works} {🙂|}"] }, 'highlight'],
    ['hl_clip', /clip|frame|montage|save @me|wallpaper|mechanic of the day/, 'rhc', { r: ["send me the clip, {i want it on the wall too|my mum wants a copy} {🙏|}", "that %what% took {months|years}. {thank you for seeing it|this makes it worth it} {🙏|}"], h: ["please cut out {the part where i land|the celebration} {😂|}"], c: ["clip the pass too, {that's where it starts|don't cut it off} {🎬|}"] }, 'highlight'],
    ['hl_crazy', /jaw|chair|neighbours|discord|lost it|paused|pause the|head rent|retire|questioning/, 'hrc', { h: ["sorry to your {neighbours|chair} {😂|}", "you fell off yours, i fell off mine {😂|}"], r: ["reactions like this are why i try that %what%. {thank you|love it} {🙏|}", "messages like this {make my week|are the best part} {💙|🙏|}"], c: ["it took three months of {missing it|looking silly}. {tell people that part|nobody clips those} {🙂|}"] }, 'highlight'],
    ['hl_not_human', /not human|different planet|cooking|different|built different/, 'hrc', { h: ["very human, {ask my ankles|i had cereal for dinner} {😂|}", "cooking, but i {burnt the first five|had no recipe} {👨‍🍳|😂|}"], r: ["just a lot of hours in that %what%. {thank you|it finally came out in a real match} {🙏|}"], c: ["i'm very human, {watch the kickoff before it|you should see the misses} {🙂|}"] }, 'highlight'],
    ['hl_win', /you win|we get it|calm down|show off/, 'rhc', { h: ["sorry, i'll {score with my bumper|hit the post} next time {😂|}"], c: ["a clip doesn't win a match. {the next three minutes did|we still had to defend} {🙂|}"], r: ["haha, taking that one. {thank you|appreciate you} {🤝|}"] }, 'highlight'],
    ['hl_opp', /dream about|won't forget|will be seeing|aren't ready/, 'rch', { c: ["respect to them, {they defended it well|they had no chance on that one}. {don't laugh at them|it happens to me too} {🤝|}"], h: ["i'll be seeing it too, {i can't do it again|that was the only one} {😂|}"], r: ["all respect to them, {they defended it well|they made it hard}. felt great though {🙏|}"] }, 'highlight'],
    ['hl_any', /./, 'rhc', { r: ["that %what% has been {in freeplay for months|living in my training pack}. {so happy it's out|thank you} {🙏|}", "you don't get many of those. {i'll keep this one|thank you for the love} {💙|🙏|}"], h: ["that %what% works {one time in fifty|on tuesdays}. {you saw the one|lucky day} {😂|}", "nobody was more surprised than {me|my own car} {😂|🤯|}"], c: ["a %what% looks nice, but {look at the pass|the save before it won us that}. {clip both|talk about that too} {🙂|}", "go and try that %what% yourself. {really|i want to see clips} {🙂|}"] }, 'highlight'],
    ['drought', /finally|about time|back on the score|scoring again|the drought/, 'hrc', { h: ["i forgot what the net {looked like|sounded like} {😂|}", "{%n% matches|that long}? i was {saving them up|letting the others have a go} {😂|}", "please nobody touch {my socks|anything}, i'm not changing a thing {😂|}"], r: ["that weight is off. {thanks for sticking with me|thank you for the patience} {🙏|💙|}"], c: ["you can say it: i was {due|late}. {thanks for waiting|thanks for not giving up on me} {🙂|}"] }],
    ['filthy', /filthy|clean|nasty|dirty|disgusting|silky|tidy/, 'hrc', { h: ["i washed the car {after|twice} {🧼|😂|}", "someone bring {a mop|soap} {🧼|😂|}"], r: ["felt perfect off the {touch|bumper}. thank you {🙏|}"], c: ["be nice to the keeper in that clip, {great game from them|it happens to all of us} {🤝|}"] }],
    ['hattrick', /hat ?trick|three goals/, 'rhc', { r: ["three goals, and {%mate% was behind all of them|not one without the team} {🎩|💙|}"], h: ["i'm wearing the hat to {bed|training} {🎩|😂|}"], c: ["three goals, and {two came from %mate%|%mate% set up two}. {say that too|put that in the post} {🎩|}"] }],

    ['goal_cold', /ice cold|cold|clinical|without blinking|zero hesitation|like a vet|like it's nothing|no celebration|textbook|moved on|back to kickoff/, 'rhc', { c: ["i wasn't cold, i was {nervous|shaking}. {don't believe the replay|ask my hands} {🙂|}", "celebrate with the team, not with the camera. {that's how i see it|it was their goal too} {🤝|}"], h: ["i wasn't calm, i was {frozen|out of ideas} {🧊|😂|}"], r: ["that's the calm we practise. {thank you|coach will like that word} {🧊|🙏|}"] }, 'goal'],
    ['goal_opp', /had no answer|a gap|half a second|one look|paid for it|got punished|that was that/, 'rhc', { c: ["credit to %mate% for the gap. {a chance like that doesn't come by itself|that was the hard part} {🤝|}"], r: ["%mate% made that gap, i just {drove through|used} it {🤝|🎯|}", "one chance, one goal. {that's the job|love it when it works} {🎯|}"], h: ["half a second is {all the thinking i can do|longer than my attention span} {😂|}"] }, 'goal'],
    ['goal_any', /./, 'rhc', { r: ["every goal starts with %mate% winning it back {🤝|💙|}", "back on the list. {thank you for the noise|love scoring in front of you all} {💙|🙏|}", "that {one's for|goes to} everyone who {stayed up|believed} {💙|}"], h: ["i was aiming for the {other corner|crossbar, so technically a miss} {😂|}", "i pressed jump and {hoped|the rest is history} {😂|}"], c: ["don't only tag me, tag %mate%. {that goal starts there|i just finished it} {🤝|}", "say it when i miss as well, {that's when it counts|then i know you mean it} {🙂|}"] }, 'goal'],

    // Assists
    ['assist_season', /assist of the season|what a ball|tap it in/, 'rhc', { r: ["easy pass when you {run like that|finish like that} {🤝|}", "you still have to be there. {great run|what a finish} {🤝|}"], h: ["i was {shooting|trying to clear it} {😂|}", "don't ask me to do it {twice|again} {😂|}"], c: ["you scored it, {so take some credit|stop being so nice}. {great finish|that was the hard part} {🤝|}"] }, 'thanks'],
    ['chemistry', /chemistry|found me/, 'rhc', { r: ["i don't even look any more, {i know you're there|you're always there} {🤝|}", "hours of 2s together, {this is why|it shows} {🤝|}"], h: ["i closed my eyes and {hoped|passed}, same thing {😂|}"], c: ["that's practice, not luck. {tell them how many hours|same time tomorrow} {🤝|}"] }, 'thanks'],
    ['free_goal', /free goal|because of|thanks to/, 'hrc', { h: ["free? it's {one pizza|dinner}. {i take cash|sending the bill} {🍕|😂|}"], r: ["your goal, you did the hard bit {🤝|}"], c: ["nothing free about it, you {made the run|worked for that}. {own it|take the credit} {🤝|}"] }, 'thanks'],

    ['assist_credit', /belongs to|is for @me|starts with|the credit|half the goal|the assist|all of that goal|most of that goal|@me's/, 'hrc', { h: ["i'll take half, {cut it in the middle|you keep the good half} {😂|}", "can i have that {in writing|framed}? {my bonus depends on it|for my mum} {😂|}"], r: ["you buried it, so it's yours. {i'll take the hug|same again next week} {🤝|}"], c: ["no no, you put it in. {say it's yours|don't give it all away} {🤝|}"] }, 'thanks'],
    ['assist_any', /./, 'rhc', { r: ["you made that run {early|on time}, i just {saw it|said yes} {🤝|}", "nothing better than {setting you up|a goal we built together} {🤝|💙|}"], h: ["it was a shot, {but let's call it vision|don't tell anyone} {🤫|😂|}", "i passed because i was {out of boost|scared} {😂|}"], c: ["your run made that pass. {say that too|don't hide it} {🤝|}", "stop thanking me and {do it again|keep making those runs} {🙂|}"] }, 'thanks'],

    // Mistakes
    ['own_goal', /own[ -]goal|own net|own keeper|wrong (net|goal)|for the other team|that's our goal|other way|helped .* out|backwards touch|assisted [a-z ]+/, 'hrc', { h: ["you have to admit, {good finish|top corner} {😂|💀|}", "nobody said which net {counts|to aim at} {😂|}", "goal of the season, {wrong season|wrong side} {😂|💀|}"], r: ["that one hurts. {sorry to the boys|all on me}. {i'll get it back at the right end|never again}"], c: ["yes, own goal, {i said it first|no need to repost it}. {now let me fix it|next one's at the right end} {🙂|}"] }, 'mistake'],
    ['what_clear', /what was that (clear|touch|pass|decision)/, 'hrc', { h: ["an idea. {a bad one|it sounded better in my head} {😂|}", "modern art, {you'll get it in ten years|it's abstract} {🎨|😂|}", "i asked myself the same thing {mid air|while it was happening} {😂|}"], r: ["panicked and {hit it too early|rushed it}. {that's a two-touch ball next time|i'll take it to the corner next time}"], c: ["bad clear, true. {the one before it was good|say something about the other nine too} {🙂|}"] }, 'mistake'],
    ['didnt_clear', /didn't clear|panicked on|worst place|fancy at the back/, 'rhc', { r: ["that's on me. {boot it next time, no thinking|corner, every time, from now on}", "yeah, i should have {gone to the corner|just booted it}. {watching it back tonight|it won't happen twice}"], h: ["i wanted to {play it out from the back|be creative}. {never again|creativity is cancelled} {😂|}"], c: ["we play out from the back. {sometimes that costs you|it's the plan, not laziness} {🙂|}"] }, 'mistake'],
    ['word_coach', /word with the coach|vods to watch|drink|buying dinner/, 'hrc', { h: ["coach {already had the word|has the slides ready}. it was a long word {😂|💀|}", "dinner's on me, {again|third time this month} {😂|}"], r: ["already booked. {coach and me, tomorrow, nine o'clock|we're going through it tonight}"], c: ["we talk after every match, {win or lose|it's called coaching}. {no drama needed|don't make it a thing} {🙂|}"] }, 'mistake'],
    ['other_team', /other team (can score|was watching|wanted)/, 'hrc', { h: ["there's another team?? {😂|💀|}", "nobody tells me {anything|the rules} in this group chat {😂|}"], r: ["noted: {look up first|head up, then touch}. {my mistake|sorry, boys}"], c: ["i know who plays where, thanks. {one bad touch|let it go}. {we move on|next play} {🙂|}"] }, 'mistake'],
    ['present', /present|gift|handed them|gave (that|it|.* a) ?|thank you|will take that/, 'hrc', { h: ["it's {almost christmas|the season of giving} {🎁|😂|}", "i kept the {receipt|wrapping paper}, can i return it? {🎁|😂|}"], r: ["my giveaway, my fault. {the next one stays with us|no more presents}"], c: ["it was a mistake, not a present. {let's not act like i meant it|i'm angrier than you are} {🙂|}"] }, 'mistake'],
    ['criminal_touch', /criminal|hurt to watch|painful|studied|blooper|meme|crime|on loop|loose touch/, 'hrc', { h: ["i plead guilty, {please no jail|community service is fine} {🚓|😂|}", "imagine how it looked from {in here|the driver's seat} {😂|💀|}", "my first touch has {a lawyer|the right to remain silent} {😂|}"], r: ["hurt me more than you, {promise|believe me}. {first touch work tomorrow|it gets fixed}"], c: ["bad touch, i saw it. {posting it ten times won't change it|one clip is enough} {🙂|}"] }, 'mistake'],
    ['cost_us', /cost us|loss is on|blame for|because of @me/, 'rch', { r: ["won't hide from it. {that one's mine|my fault}. {i'll win you one back|the next one's on me too, in the good way}", "you're right, {that's on me|no excuses}. {i don't lose the same way twice|give me the next match}"], h: ["i've been {grounded by %mate%|told i'm on cooking duty} {😂|}"], c: ["we win as three and lose as three. {don't put it on one|i'll still take my share} {🙂|}"] }],
    ['n_gifts', /\d+ (giveaways|mistakes|gifts|goals (off|from))/, 'rhc', { r: ["%n% is {way too many|%n% too many}. {zero next match, that's the target|i count them too, believe me}", "%n% goals off me, {i know the number|that's the truth}. {fixing it this week|on it}"], h: ["%n% assists, just for {the wrong team|charity} {😂|💀|}", "at least i'm {consistent|reliable} {😂|}"], c: ["count them, fine, {but count what i put right too|then help me count the good ones}"] }],
    ['reset', /check on @me|needs a reset/, 'rhc', { r: ["i'm ok, thank you. {bad day, not a bad player|reset done, next match}"], h: ["tried turning it off and on, {still whiffing|updating now} {😂|🔄|}"], c: ["i've reset. {let's be fair and give it a week|now back me} {🙂|}"] }],

    // A scorer laughing at you
    ['mock_stats', /my stats thank you|needed that one|same time next|same again/, 'hrc', { c: ["laugh, that's fine. {just say gg as well|be a good winner} {🙂|}", "that's a goal for you, so {enjoy it|well done}. {no need for the rest|keep it friendly} {🤝|}"], h: ["my stats are {crying|suing} {😂|}", "loyalty card's full, {next one costs you|tenth one is free} {😂|}"], r: ["well taken. {i'll keep the next one|you punished it, fair play} {🤝|}"] }, 'mock'],
    ['mock_pass', /pass|set me up|found me better|on my car|plate|delivery|assist/, 'hrc', { h: ["perfect weight on it too, {you have to give me that|be honest} {😂|}", "can you tell the {stats people|league} to give me the assist? {😂|}", "i've been trying to pass like that {all season|to my own team} {😂|💀|}"], c: ["you still had to finish it. {say thanks and move on|don't make it ugly} {🙂|}", "everybody plays one of those. {you will too|i won't post yours} {🙂|}"], r: ["good finish, {i gave you the easy bit|you were there}. gg {🤝|}"] }, 'mock'],
    ['mock_free', /free goal|early christmas|easy money|was free|easiest goal|have to work|shouldn't have|gift|present|i'll take it|cheers for that/, 'hrc', { c: ["it counts the same, {so just take it|no need to rub it in} {🙂|}", "i'd not post yours. {remember that|think about it} {🙂|}"], h: ["i know, {i really shouldn't have|my teammates said the same} {😂|💀|}", "merry christmas i guess {🎄|😂|}"], r: ["fair, you were {awake and i wasn't|quicker}. gg {🤝|}"] }, 'mock'],
    ['mock_own', /on our team|switched sides|playing for us|transfer|forgot which|best teammate|our best player|mvp for us|man of the match|scoring for us|helping us|help/, 'crh', { h: ["where do i sign? {what's the pay like|do you have better snacks} {😂|✍️|}", "can i have a medal too? {🥇|😂|}", "i'll send my {invoice|agent} {😂|💼|}"], c: ["we look after each other here. {laugh at me, not at them|leave them alone} {🤝|}"], r: ["you take those when they come. {gg|see you next time} {🤝|}"] }, 'mock'],

    // Bumps and demos
    ['sit_down', /sit down/, 'hrc', { c: ["it's one bump. {say gg and play on|no need for a speech} {🙂|}", "i got back up, {that's the part that matters|and that's the game} {🤝|}"], h: ["thanks, {my legs were tired|i needed a break} {😂|🪑|}"], r: ["clean hit. {gg|got me} {🤝|}"] }, 'bump'],
    ['parked', /parked|left @me|upside down|in the corner|on the wall|in the net/, 'hrc', { h: ["cheapest parking in {town|the arena} {🅿️|😂|}", "comfy in there, {good wifi|nice view of your goal} {😂|}"], c: ["fair hit. {the post after it isn't needed|just drive on} {🙂|}", "i was waiting for the ball, {not for you|like you should} {🙂|}"], r: ["good bump, {right moment|well timed}. {i'll look sooner|got me} {🤝|}"] }, 'bump'],
    ['mirrors', /mirrors|look behind|see me coming|bumper|wake up|look up/, 'hrc', { h: ["mirrors are {extra|in the next update} {😂|🪞|}", "i thought that was {the wind|a speed bump} {😂|}"], c: ["good one, you got me. {now let's play the ball|both of us, ball next time} {🙂|}"], r: ["fair, head on a swivel {next time|from now on} {🤝|}"] }, 'bump'],
    ['bumped_orbit', /orbit|flattened|folded|deleted|bulldozed|ran straight|no mercy|goodbye|not brake|press f|rip /, 'hrc', { h: ["nice view from up there, {say hi to the satellites for me|waved at you} {🛰️|😂|}", "i saw my {house|whole career} from there {😂|💀|}", "my insurance {just called|says no} {📞|😂|}", "flat is a {shape|lifestyle} {😂|}"], c: ["that's allowed, so i'm not complaining. {don't make it a fight|%who% did their job} {🤝|}", "three seconds out, {that's all it was|nothing more to it}. {let's talk about the match|who won the half} {🙂|}"], r: ["clean hit from %who%, {nothing to say|got me fair} {🤝|}", "clean hit, {got me fair|part of the game} {🤝|}"] }, 'bumped'],
    ['demo_by_me', /shadow realm|dimension|respawn screen|shadow zone|deleted|erased|removed|evaporated|violence|bumper cars|angry|parked on|ran through|flattened/, 'rch', { c: ["no bad blood with %who%. {it's part of the job|please don't turn it into one} {🤝|}", "be nice to %who%, {they'd do the same|it happens to everyone} {🤝|}", "it was for the ball, {not for the clip|not for fun} {🙂|}"], h: ["i was going for the ball, {i swear|your honour} {😂|💥|}", "brakes are on order {😂|🚗|}"], r: ["nothing personal, %who%. {all love|good game} {🤝|}", "part of the game, {they'd do the same|no hard feelings} {🤝|}"] }, 'demo'],

    // Before a big match
    ['warmed_up', /warmed up|slept well|homework/, 'crh', { c: ["enough talk, {let's play|see you on the pitch} {🤝|}", "you say that every time. {let the match decide|tell me after it} {🙂|}"], h: ["i slept {three hours|on the keyboard}, does that count? {😂|}"], r: ["all set. {hope you are too|good luck} {🤝|}"] }, 'trash'],
    ['bracket', /bracket|christmas|bring tissues|couldn't have picked/, 'crh', { c: ["respect the other names in it too. {everyone worked to be there|nobody is an easy one} {🙂|}", "nobody has won anything yet. {that counts for both of us|play first, talk later} {🙂|}"], h: ["i smiled too, {i thought it was someone else|nervously} {😅|😂|}"], r: ["good draw for everyone watching. {see you there|good luck} {🤝|}"] }, 'trash'],
    ['nap', /nap|alarm|won't take long|five minutes|double speed|over breakfast|enough|no further/, 'hrc', { c: ["don't sleep on anyone, {that's how people go out early|ask last year's favourites} {🙂|}", "you can say that after the match. {not before|try me then} {🙂|}"], h: ["you lasted longer than {i do watching me|my coach} {😂|}"], r: ["we did our homework on you too. {should be fun|see you there} {🤝|}"] }, 'trash'],
    ['whats_coming', /what's coming|already over|enjoy the warm-up|nervous|sleep well|already has a winner|is ours|i'll take it|in the final/, 'crh', { c: ["then show it on the pitch, {not here|not on your phone} {🙂|}", "say it to my face at kickoff {🙂|🤝|}"], r: ["let's see when the ball drops. {good luck|see you out there} {🤝|}"], h: ["nobody told me, {i already bought snacks|should i still come} {😂|}"] }, 'trash'],
    ['last_time', /last time|same again|another one|back for more|history lesson|quick reminder|fun fact|remember|got us once|owe|paid|payback|got one over/, 'crh', { c: ["last time you were better, i can say that. {can you say it if it goes the other way|now we start at zero} {🙂|}", "that was {months ago|one match}. {we're a different team now|let it go} {🙂|}"], r: ["you got that one fair. {let's settle it|this one's a new game} {🤝|}"], h: ["my memory is {bad|as good as my first touch}, {what happened?|remind me after} {😂|}"] }, 'trash'],
    ['pre_kind', /looking forward|excited for|ready for|best team win|tough one|all respect|respect to @me|put on a show/, 'rhc', { r: ["same here. {let's give them a show|leave it all out there} {🤝|}", "wouldn't want it against anyone else. {good luck|see you out there} {🤝|}"], h: ["go easy on me, {i'm fragile|my mum is watching} {😂|}"], c: ["same to you, and {no excuses after|let's give them a show} {🤝|}"] }, 'trash'],
    ['doubt_easy', /easily|without breaking|clear|no chance|isn't ready|gets cooked/, 'crh', { c: ["nobody is an easy game. {respect both teams|you'll see} {🙂|}", "that's a bit rude to {both teams|three people who train all day}. {wait for the match|talk after} {🙂|}"], r: ["they're strong, no argument. {so are we|we'll show up}"], h: ["cooked? {at least i'll be warm|medium rare please} {😂|🍳|}"] }, 'doubt'],
    ['doubt_hype', /hyping|too early|forgetting who|hand up|honestly believe|actually think|thought so/, 'crh', { c: ["you don't have to believe it, {just watch it|just be fair after} {🙂|}", "i never asked for the hype. {judge me on the match|you lot started it} {🙂|}"], r: ["fair to ask. {answer comes on the pitch|let us show you}"], h: ["i put my hand up and {dropped the controller|hit the lamp} {😂|✋|}"] }, 'doubt'],
    ['gloat', /went quiet|quiet all of a sudden|where did everybody|were saying|told you|like i said|as promised|talk is free|don't score goals|all that before/, 'rch', { h: ["i lost my {voice|keyboard}, and the match {😂|}", "i was told to {stay off my phone|read a book} {😂|📚|}"], r: ["you said it and did it. {well played|no excuses here} {🤝|}"], c: ["you won, well done. {no need to kick someone who's down|be a good winner} {🤝|}"] }],

    // Beef
    ['beef_bracket', /keep talking|see you (in|next|soon)|bring your highlights|waiting|tell it to|save it for/, 'crh', { c: ["this isn't a fight for me. {it's a match|let's play and shake hands} {🤝|}", "you keep bringing it up, not me. {drop it and play|i'm over it} {🙂|}"], r: ["deal. {see you there, no more posts|the pitch can talk now} {🤝|}"], h: ["my battery is at 3 percent, {continue tomorrow|saved by the charger} {😂|🔋|}"] }, 'beef'],
    ['beef_obsessed', /obsessed|thinking about me|still on this|still going|round two|typing fast|loud for|relax|one goal/, 'crh', { c: ["you tagged me, so i answered. {that's how this works|it's only manners} {🙂|}", "we could also just stop. {your choice|i'm fine with that} {🤝|}"], h: ["it's my only hobby {apart from whiffing|and i'm bad at it} {😂|}"], r: ["you're right, enough from me. {gg|see you on the pitch} {🤝|}"] }, 'beef'],

    // Ranked
    ['rank_up', /placed|is now|new rank|unlocked|placements|hits /, 'rhc', { r: ["long climb to %what%. {thank you|on to the next one} {📈|🙏|}"], h: ["%what%, and only {a hundred|forty} tilted games {😂|}"], c: ["%what% is nice, {but the matches matter more|ask me about the next match} {🙂|}"] }, 'rankup'],
    ['rank_carry', /carry me|forget us/, 'hrc', { h: ["carry you? i can barely {carry my controller|carry myself} {😂|}"], r: ["never forget who queued with me. {tonight?|you're next} {🤝|}"], c: ["no carries here, {learn it with me|you'll play your own part} {🙂|}"] }, 'rankup'],
    ['rank_down', /derank|dropping to|back to the lobby|and lost/, 'hrc', { h: ["just visiting, {i missed the food|checking on the old neighbours} {😂|}", "%what% called, {they wanted me back|they kept my room} {😂|}"], r: ["deserved, i played {badly|tired}. {back up this week|reset and climb}"], c: ["ranks go down, {that's normal|it happens to everyone}. {don't quit over it|look at the season} {🙂|}"] }, 'derank'],
    ['pro_ranked', /in my ranked|random teammate|that one hurt|who is @me|ranked lobby|ranked session|we don't talk/, 'hrc', { h: ["i was the one {apologising in chat|stealing your boost} {😂|}", "what happens in ranked {stays in ranked|we take to the grave} {🤐|😂|}"], r: ["gg, {that was fun|good lobby}. {run it again|add me} {🤝|}"], c: ["be nice in those lobbies, {everyone|that counts for pros too} {🙂|}"] }, 'duo'],

    // The word after a word: someone made up with you, or cheered your answer.
    ['shake', /good game|all love|no hard feelings|fair enough|water under|we're good|all good|^gg|gg[,.]?$|^(👊|🙏|🤝)|@me (🤝|🙏|👊)$|respect @me|always 🤝/, 'rhc', { r: ["gg, {no bad blood here|see you at the next one}. {good luck until then|all respect} {🤝|}", "{that's how it should be|nothing but respect}. {good luck out there|until next time} {🤝|}"], h: ["hug? {no? ok, a bumper tap|fine, a quick chat then} {😂|🤝|}"], c: ["see, {we can be normal about this|that's how it should go every time} {🤝|}"] }],
    ['went_viral', /(post|reply|clip) .*(everywhere|all over|every group chat)|all over my timeline|went viral|blew up overnight/, 'rhc', { r: ["did not expect this many people. {thank you all|hi everyone} {🙏|💙|}", "no idea how that happened but {thank you|i'm grateful} {🙏|}", "happy people liked it. back to training {now|tomorrow} {💙|}"], h: ["my phone is {melting|at two percent}, please stop {😂|😭|}", "my mum has called {twice|three times} about it {😭|😂|}", "all that training and this is what i'm known for {😂|💀|}"], c: ["so you do see my posts. {where was the like|hit follow then} {🙂|👀|}", "now watch a match as well, not just the post {🙂|}", "{remember|keep} this energy on match day {🙂|👀|}"] }],
    ['cheered', /clapping back|has bars|hold back|chose violence|got 'em|right back|champ|legend|no notes|said it|called it|believed|everybody say sorry|respect on/, 'rhc', { c: ["no need to pile on them, {it's done|we're good} {🤝|}", "i only said what's fair. {nothing more|now leave them be} {🙂|}"], h: ["i wrote that one {in the shower|and ran away} {😂|}"], r: ["had to stand up for {myself|the boys} there. {glad you're with me|thanks for having my back} {💙|}"] }],
    ['owned_it', /owning|accountability|mature|proper|bounce back|classy|no trash talk|not one word|do the talking|kept it|humble|zero ego|a leader|that's a pro/, 'rhc', { r: ["you make a mistake, you say so. {that's all|simple} {🤝|}", "that's how i was raised. {thank you|means a lot} {💙|🙏|}"], h: ["don't look at my {chat history|ranked chat} then {😂|}"], c: ["everyone should be allowed to say that. {try it once|it's not that hard} {🙂|}"] }],
    ['receipts', /aged like|aged badly|ten minutes|hide @me|delete @me|quotes|receipts|screenshots are|really said all that|all that (before|just)|so much before/, 'rhc', { h: ["can somebody delete my {account|mouth} {😂|💀|}", "past me {talks too much|is banned from posting} {😂|}"], r: ["i said it and i didn't back it up. {fair game|i'll wear it}. {next time|i'll answer on the pitch}"], c: ["i said it, so i own it. {nobody needs to dig for it|no hiding} {🙂|}"] }],
    ['ratioed', /ratio'?d|blaming the fans|arguing with|fighting/, 'rhc', { r: ["wrong of me, {the fans were right to be upset|you pay for the ticket}. {sorry|my bad} {🙏|}"], h: ["i've {taken my own phone away|given my phone to %mate%} {📵|😂|}"], c: ["hear me out before you pile on. {i read all of them|talk to me, not at me} {🙂|}"] }],

    // Fans and clubs around a move
    ['tx_rumour', /scouting|are watching|at the match|analyst|taking notes|have noticed|i can see it|who says no|jerseys|gets? @me|it's over for/, 'hrc', { h: ["i just waved at a man with a notebook, {that's all|he looked lost} {👀|😂|}", "my agent told me to {say nothing|post a smiley}: {🙂|🤐}"], r: ["head is here, {full focus|nothing else matters this week}. {thank you though|means a lot} {🙏|}"], c: ["ask me, not the rumour page. {nothing is signed|i'd tell you first} {🙂|}"] }, 'tx'],
    ['tx_welcome', /welcome to|so happy you're here|colours|bingo|one of us|save our season|please be good|so back/, 'rhc', { r: ["what a welcome. {can't wait to play for you|i'll give you everything} {💙|🙏|}", "already feels like home. {see you at the first one|let's make it a good one} {💙|}"], h: ["no pressure then {😅|😂|}", "i got lost twice {in the building|on the way in}, but i'm here {😂|💙|}"], c: ["hold me to it. {if i don't work hard, tell me|i want you to be honest with me} {🤝|}"] }, 'tx'],
    ['tx_doubted', /on loan\?|really\?|not convinced|questions|renting|borrowing|the level|needed more|manage your|calm down|few games|to prove/, 'crh', { c: ["give me {a month|five matches} before you decide. {that's fair, isn't it|i'd give you that} {🙂|}", "you haven't seen me in this team yet. {wait for one match|watch first} {🙂|}"], r: ["fair, you don't know me yet. {give me a month|let me earn it} {🤝|}"], h: ["renting me? {check for scratches before you return me|please don't lose the receipt} {🚗|😂|}"] }, 'tx'],
    ['tx_stay', /keep @me|sign @me|don't you dare|leaving|going back|petition|lock the door|best loan|permanent|finish the job/, 'rhc', { r: ["you're going to make me {emotional|cry}. {i love it here|thank you for everything} {💙|🙏|}"], h: ["i've hidden in the {boot room|storage}, tell no one {🤫|😂|}"], c: ["tell the club, not me. {i've said what i want|i'd love that too} {🙂|}"] }, 'tx'],
    ['pre_fan', /pacing|can't eat|hands are sweating|we believe|bring it home|cancelled my plans|called in sick|dentist|skipping class|your moment|scarf|jersey on|snacks ready|the dentist/, 'rhc', { r: ["we feel it. {we'll leave everything out there for you|this one's for you} {💙|🔥|}"], h: ["your hands? {you should see mine|i can't feel my thumbs} {😅|😂|}", "tell your {boss|teacher} i'll write the note {📝|😂|}"], c: ["be loud for all three of us. {from the first minute|even if we go one down} {📣|}"] }, 'tx'],

    // A good or bad day, in general
    ['good_shift', /^respect to @me|good (game|shift|performance)|great (game|shift|performance)|strong (game|shift|performance)|big (game|shift|performance)|played well|was class|ran the show|for that one|for the effort|for today|shoutout|doing well|carries himself|carries (them|her)|keeps getting better|deserves more credit|what a signing/, 'rhc', { r: ["good shift from all three of us, {but i'll take the compliment|really}. {thank you|see you at the next one} {💙|🙏|}", "left everything out there today. {glad it showed|thanks for seeing it} {💙|🙏|}"], h: ["sore thumbs, {happy heart|no regrets} {😅|😂|}", "my coach has {a list of eleven things|notes}, but thank you {😂|📝|}"], c: ["say it to the whole team, {they ran just as much|i had two good ones next to me} {🤝|}", "remember this when it's {a bad day|not going well}, please {🙂|}"] }],
    ['off_day', /rough one|was off|looked lost|wasn't at it|shocker|best day|finest hour|best game|best performance|best night|'s night|rough night|long day|tough day|rough day|long night|tough night|happens to everyone|tough one|long one/, 'rhc', { h: ["i left my {hands|brain} at home today {😂|💀|}", "even my {autosave|car} wants to forget this one {😂|💀|}", "somebody played on my account, {i swear|it was my cat} {🐈|😂|}"], r: ["not my day, and no excuse for it. {i'll be there on the next one|it stays in today}", "flat from start to finish, i know. {sleep, review, go again|it won't be two in a row}"], c: ["one bad day. {look at the last five|be fair about it} {🙂|}"] }],
    ['do_better', /do better|keep doing that|big response|next one has to|has to be better|has to change/, 'rhc', { r: ["no argument from me. {the response comes next match|watch the next one}", "agreed. {i don't want to play like that either|that's on the wall for this week}"], h: ["i'm asking my {controller|horoscope} for the same thing {😂|🔮|}"], c: ["you're right, and {you can hold me to it|ask me again in a week} {🤝|}"] }],
    ['where_was', /where was|what happened to|who replaced|talk to @me|wake up|check on/, 'hrc', { h: ["i was there, {check the back of the net|third car from the left} {😂|}", "my twin {played today|says sorry} {😂|👯|}", "still looking for me too, {send a search party|last seen near the boost} {🔦|😂|}"], c: ["i was there, i was just bad. {say that instead|that's the honest version} {🙂|}", "right here, {talking to you|not hiding}. {what do you want to know|ask away} {🙂|}"], r: ["too quiet from me, {yes|you're right}. {you'll see me next time|i'll be there on the next one}"] }],

    // The ones you play with, and your club, after a series
    ['tm_club', /give it up|love (for|to)|take a bow|(shift|excellent|game) from|hard work pays|consistency|our player|one of our own|one (big|happy)|1 (big|happy)/, 'rhc', { r: ["proud to wear this shirt. {thank you for the support|it's all three of us} {💙|🙏|}", "thank you. {the two next to me deserve the same post|this one is for everybody at the club} {🤝|💙|}", "{happy to give something back|glad i could help}. {great fans, great team|see you all at the next one} {💙|}"], h: ["can i get that {on a mug|framed in the hallway} {😂|☕|}", "whoever runs this account deserves {a raise|the day off} {😂|}", "mum, i'm {on the club page|famous} {😂|}"], c: ["now post one for {%mate%|the other two} as well {🙂|🤝|}", "same again next week, {hold us to it|you can write that down} {💪|}"] }, 'team'],
    ['tm_goals', /goals|the ball and|coffee|energy drink/, 'rhc', { r: ["your passes did the work, i just {finished them|tapped them in} {🤝|💙|}", "three of us, {one scoresheet|one team}. thank you for the {space|ball every time} {🤝|}"], h: ["it was the coffee, {definitely the coffee|i had four} {☕|😂|}", "please keep giving it to me, {i'm bad at everything else|it's all i can do} {😂|}"], c: ["you made the hard runs today, {say that too|take some credit} {🤝|}"] }, 'team'],
    ['tm_assists', /assists|passer|unselfish|generous|smart|plate/, 'rhc', { r: ["you made those runs, {i only had to look up|the pass was the easy bit} {🤝|}", "i'd rather {set one up|see you score} than {score|hit another post}. {same again next time|love this team} {💙|}"], h: ["i was aiming for {the goal|the back wall}, you were in the way {😂|}", "on a plate, with {a side salad|extra sauce} {🍽️|😂|}"], c: ["next time i'm shooting, {so be ready for the rebound|you can pass} {🙂|}"] }, 'team'],
    ['tm_saves', /saves|back there|in goal|rotation/, 'rhc', { r: ["you two cut off {the passing lane|half the net}, that's why i {could reach them|only had one corner left} {🧱|🤝|}", "any time. {you score, i'll stay home|that's what i'm there for} {🤝|🧤|}"], h: ["it's fine, the goal and i {are close now|had a nice chat} {😂|}", "you can come {home|back} sometimes, i made {tea|dinner} {😂|🍵|}"], c: ["next time one of you stays back with me, {please|deal} {🙂|}"] }, 'team'],
    ['tm_mvp', /mvp|player of the match|best on the pitch/, 'rhc', { r: ["give it to all three of us, {we earned it together|that's a team one} {🏆|🤝|}", "couldn't be the mvp without {you two|the passes}. {thank you|for real} {💙|🤝|}"], h: ["can the mvp skip {the review|cleaning duty} tomorrow? {asking for me|no? ok} {😂|}", "i'd like to thank my {controller|mum|alarm clock} {🏆|😂|}"], c: ["i'd have voted for you, {that defending was huge|look at your second half} {🤝|}"] }, 'team'],
    ['tm_food', /dinner|drinks|snacks|team rules|pizza|food/, 'hrc', { h: ["my wallet {left the group chat|was demoed} {😂|💀|}", "one pizza, three forks, {final offer|take it or leave it} {🍕|😂|}"], r: ["you earned it, {i'm paying|it's on me}. {see you at eight|thank you both for today} {🍕|🤝|}"], c: ["i paid last time, {remember|check the receipts}. {your turn|new rule} {🙂|}"] }, 'team'],
    ['tm_together', /next to|comms|rotations were|listened|panicked|their job|group chat|bus is loud|voice chat|love this team|proud of us|stuck together|all three|never doubted|nothing better|told you|fought for|great energy|like this|lately|great job|top work|big effort|good shift/, 'rhc', { r: ["we needed everyone for that one, {and everyone was there|and nobody hid}. {well played|so happy for us} {🤝|💙|}", "best team i've played in. {thank you both|really}. {again next time|let's keep it like this} {💙|🤝|}", "that's what happens when we {talk|trust each other}. {proud of us|love you lot} {💙|}"], h: ["i doubted us {once|for a second}, {around kickoff|then i saw you two warm up} {😂|}", "i muted you both in game one, {it helped|sorry} {😂|}", "who are you and what did you do with my {team|teammates} {😂|}"], c: ["let's do it again before we {get comfortable|celebrate too much}. {training at ten|we're not done} {🤝|💪|}"] }, 'team'],
    ['tm_bench', /for you too|seat warm|your turn|prep|vod work|out there with us/, 'rhc', { r: ["so proud of you {two|all}. {i'll be ready when you need me|best seat in the house} {💙|👏|}"], h: ["i did the {shouting|snacks}, that counts {😂|🍿|}"], c: ["save me a spot for the next one, {i mean it|i'm ready} {🤝|💪|}"] }, 'team'],
    ['tm_loss', /lose together|all three|go again|heads up|chin up|not our day|rough one|hurts|my fault|i was off|owe us|still back/, 'rhc', { r: ["some of that was on me. {thanks for standing next to me|thank you for this}. {we fix it tomorrow|next one is ours} {🤝|💙|}", "needed to hear that. {same team tomorrow|i'm not going anywhere} {💙|}"], h: ["group hug, then {we never watch that replay|ice cream} {😂|🍦|}"], c: ["no more sorry, {let's talk about the second goals we gave up|let's look at it together}. {training at ten|bring your notes} {🤝|}"] }, 'team'],
    ['tm_any', /./, 'rhc', { r: ["couldn't do it without you {two|lot}. {see you tomorrow|love this team} {🤝|💙|}", "all three of us today. {great job|well played} to you too {🤝|💪|}", "you were {huge|so good} today as well. {thank you|don't forget that} {💙|🤝|}"], h: ["we should win more often, {it's fun|i like it} {😂|}", "i only came for the {team photo|snacks} {😂|📸|}"], c: ["nice, now {let's do it twice in a row|the next one}. {no slowing down|i'm already in the lobby} {💪|🤝|}"] }, 'team'],

    // Your own people: coach, manager, agent
    ['co_kickoffs', /kickoffs until/, 'hrc', { h: ["My hands would like a word with you, coach 😂", "{Typed this with my nose|My thumbs have left the chat}, coach 😂"], r: ["First to every ball next match, coach. {Worth it|Promise} 🙏"], c: ["Some of that was the whole team, coach. {Ask them for extra kickoffs too|We all need that one}"] }, 'staff'],
    ['co_shadow', /shadow defence/, 'rhc', { r: ["An hour of shadow defence and I finally {get it|see it}. Thanks coach 🙏", "Nobody's getting past that now. {Same again tomorrow?|Good session, coach} 🤝"], h: ["My shadow is better at it than me, coach 😂"], c: ["Can we show the others that clip too, coach? {We all need it|It helped me}"] }, 'staff'],
    ['co_recover', /recoveries|wave dash/, 'rhc', { r: ["Landing on four wheels, finally. Thanks coach 🙏", "Feels faster already, coach. {Same again tomorrow?|That one clicked} 🤝"], h: ["I'm {dizzy|still spinning}, coach 😂"], c: ["Put %mate% on that list too, coach. {That's who I chase back|We push each other}"] }, 'staff'],
    ['co_train', /training this week|work rate|good session|good one today|quiet days|where the work happens/, 'rhc', { r: ["Nobody sees these days, they see the {result|weekend}. Thanks coach 🙏", "Good group to work with, coach. {Back at nine|Same energy tomorrow} 🤝"], h: ["I only work hard because you {hide the snacks|lock the door}, coach 😂"], c: ["The whole group was good, coach. {Say it to them too|They'd love to hear it}"] }, 'staff'],
    ['co_reps', /reps behind|hours in free ?play|working on that|picked every moment|trusts their own/, 'rhc', { r: ["You were there for every {bad one|miss} too, coach. This one's yours as well 🙏", "All those evenings, coach. {Worth it|It finally came out in a match} 🙏"], h: ["They didn't see the {other 400|ones that hit the roof}, thank god 😂"], c: ["Tell them how many we missed first, coach 🙂"] }, 'staff'],
    ['co_rough', /results aren't there|tough run|head up|losing runs|one off day|learning day|waves|count the chances|next one is close/, 'rhc', { r: ["Needed to read that. {Head's up, coach|I'm not going anywhere, coach} 🙏", "The work's there, so it'll come. Thanks for {sticking with me|believing it}, coach 🙏"], h: ["If goals come in waves I'm {still on the beach|holding a surfboard}, coach 🏄😂"], c: ["I need you to be hard on me now, coach. {Don't go easy|I can take it}"] }, 'staff'],
    ['st_welcome', /welcome|good to have @me|delighted|joins us/, 'rhc', { r: ["Thanks for the trust. {Can't wait to get started|First one in tomorrow} 🤝", "Happy to be here. {Let's build something|Let's get to work} 💙"], h: ["Which door is the {kitchen|training room}? Asking for me 😂"], c: ["Be honest with me from day one, please. {That's how I learn|I can take it} 🤝"] }, 'staff'],
    ['mg_bad', /not good enough|in a row|no excuses|need more|don't play like this/, 'rhc', { r: ["You're right, boss. {You'll get more from me|No excuses from me}. {Starting tomorrow|Watch the next one}", "Understood, boss. {That run ends with us|I'll carry my part} {next match|this week}"], h: ["Fair, boss. I'd be {shouting|annoyed} too. I'll fix my part"], c: ["Tell me straight what you need from me, boss. {I'll do it|I want to fix it}"] }, 'staff'],
    ['mg_good', /outstanding|that's the standard|good shift|stood up|professional|solid|earn my trust|credit where|form of|keep feeding/, 'rhc', { r: ["Standard set. {Now we keep it there|We hold it}, boss 🤝", "Means a lot from you, boss. {Same again next week|Ready for the next one} 🤝"], h: ["Can I get that {printed|on a mug}, boss? ☕😂"], c: ["It took all three of us, boss. {Tell the others too|They deserve it as well}"] }, 'staff'],
    ['mg_simple', /track back|the simple ones/, 'hrc', { h: ["I heard 'nice', boss. The rest was {static|bad signal} 😂"], r: ["Pretty ones and simple ones, boss. {And I'll track back|You'll get both} 🤝"], c: ["Simple is what you asked for, boss. {It works|Give the team the credit}"] }, 'staff'],
    ['st_event', /big week|same preparation|just more games|what we work for|knows the job/, 'rhc', { r: ["Routine, sleep, focus. {We're ready|See you on the bus} 🤝"], h: ["Slept twice already to be safe 😂"], c: ["Nobody go easy in training this week, please. {I need it|We need it}"] }, 'staff'],
    ['co_breath', /breathing/, 'hrc', { h: ["{In, out, whiff|Breathing in, breathing out, missing the ball}. Like that, coach? 😂"], r: ["Nine o'clock, coach. {I'll be there|Bringing my own mat} 🧘"], c: ["Can the manager join this one too, coach? 🙂"] }, 'staff'],
    ['st_nod', /^(🙏|👊|🤝|always)|(🙏|👊|🤝) @me$/, 'rhc', { r: ["🤝 {Same team|Always}", "{Good people|Good team around me} 🤝"], h: ["{Few words, as always|One emoji, big feelings} 😂", "{Frame that|Longest message of the week} 😂"], c: ["You can say it with words too, you know 🙂"] }, 'staff'],
    ['ag_followers', /following @me|the brand|followers/, 'hrc', { h: ["{Four thousand of them|Most of them} are my mum 😂", "They're here for the whiffs 😂"], r: ["Thank you to every one of them. {And to you|We keep building} 🙏"], c: ["Followers are nice, but how did I play? {Be honest|That's what I want to know} 🙂"] }, 'staff'],
    ['ag_deal', /deal done|signed and sealed|new deal|contracts? (are|is)|contract signed|phone's been|interesting conversations|loan done/, 'rhc', { r: ["Couldn't have done it without you. {Great work|Now my part} 🤝", "You do the talking, I'll do the playing. {Good team|Deal} 🤝"], h: ["I signed where the sticky note was 😂✍️"], c: ["Let me play first, then we talk money. {Deal?|One good month first} 🙂"] }, 'staff'],
    ['ag_clip', /clip it|my client|sponsors|clubs are watching|phone just got busier|heater|on the cv/, 'hrc', { h: ["Client is a big word for someone who {tripped over the ball warming up|still can't park} 😂"], r: ["You sell it, I'll keep {making them|doing it}. Good team 🤝"], c: ["Tell them about the team, not just the clip 🙂"] }, 'staff']
  ];

  // Some kinds only fit a jab, some only a kind word ("classy in chat" is not "toxic in chat").
  const at = name => POSTS.findIndex(p => p[0] === name);
  const KIND_FROM = at('did_not_chat_good'), KIND_TO = at('great_games');
  const CROSS = new Set(['good_shift', 'shake', 'cheered', 'owned_it']);
  const MEAN = new Set(['off_day', 'do_better', 'where_was', 'receipts', 'ratioed', 'cost_us', 'n_gifts', 'reset', 'gloat']);
  const suits = (name, i, bad) => bad ? !(i >= KIND_FROM && i <= KIND_TO) && !CROSS.has(name) : !(i < KIND_FROM) && !MEAN.has(name);
  const TOPIC_OF = { shadow_def: 'save', redirect: 'highlight', air_dribble: 'highlight', mechanics: 'highlight' };

  // ---------- on topic ----------
  // About the subject, not about the exact words.
  const TOPIC = {
    save: { r: ["love a clean sheet {🧤|}", "the back line was great {today|in that one} {🧱|}", "thank you, defending is {underrated|half the game} {🤝|}"], c: ["tag the whole back line, {not just me|it takes three} {🧱|}", "credit to the shot too, {it was a good one|that was close} {🤝|}", "more love for {defending|saves} please {🧤|}"], h: ["big {car|bumper}, small net {😂|}", "right place, {right time|some luck} {😅|}", "the {post|ball} helped {😂|}"] },
    highlight: { r: ["that one felt {good|great} {🙏|}", "thank you, {a lot of freeplay in that|years of practice} {🙏|}", "the support is {unreal|amazing}, thank you {💙|}"], c: ["{clip the build-up as well|there are two other cars in that clip} {🙂|}", "you can learn that too, {go and try it|start tonight} {🙂|}"], h: ["don't ask me to {repeat it|do it again} {😂|}", "half {skill|luck}, half {luck|panic} {😂|}", "my hands did that {without me|on their own} {😂|}"] },
    goal: { r: ["good to see it go in {🙏|}", "{a goal and a good night|always nice to score} {💙|}", "great work {before it|in the build-up} {🤝|}"], c: ["tag the others too, {three of us made that|it's their goal as well} {🤝|}", "{say it again when i miss|keep that energy for the bad days} {🙂|}"], h: ["the net was {big today|hard to miss} {😂|}", "closed my eyes and {shot|hoped} {😂|}"] },
    team: { r: ["{great win|good job} all of us {🤝|💪|}", "{team first|the three of us} {💙|🤝|}", "{proud of this group|happy with that one} {💙|}"], c: ["{keep that level|same again next match} {💪|}", "{don't stop there|we can still do better}, all of us {🤝|}"], h: ["{who's buying food|i'm still shaking} {😂|}", "{we make it look hard|my heart can't take it} {😅|😂|}"] },
    thanks: { r: ["{good goal|well finished} {🤝|}", "{love playing with you|always looking for you} {🤝|}", "that's teamwork {💙|}"], c: ["{you did that yourself|take the credit}, i mean it {🤝|}", "{keep making those runs|same again next time} {🙂|}"], h: ["glad one of us {can finish|is awake} {😂|}", "you did the hard part {🙏|}"] },
    mistake: { r: ["{my fault|on me}, no excuses", "i'll {look at it|work on it} tomorrow", "{bad moment|bad read}. we go again"], c: ["everyone makes one. {today it was me|be fair about it}", "you try it with {three|two} cars in your face {🙂|}"], h: ["let's {delete the replay|never speak of it} {😂|}", "i'd like a {refund|redo} on that {one|touch} {😂|}", "not my {finest|proudest} second {😅|}"] },
    blame: { r: ["{you're right to be annoyed|i get it}. i'll be better", "we lost, and i had my part in it. {next one|we go again}"], c: ["{win together, lose together|support is for the bad days too}", "three of us were out there. {be fair|ask all of us} {🙂|}"], h: ["rough one. {i'll hide for a day|send chocolate} {😅|}", "{the group chat is quiet too|i'm cooking for the team this week} {😅|}"] },
    mock: { r: ["{gg|good game}, you took your chance {🤝|}", "{fair play|respect}. see you next time"], c: ["{enjoy it|celebrate it}, {just keep it friendly|we'll shake hands after} {🤝|}", "you got me once. {say gg and play on|be a good winner} {🙂|}"], h: ["i'll never {hear the end of it|live this down} {😂|}", "i deserve that {😂|}"] },
    bump: { r: ["{good hit|fair enough} {🤝|}"], c: ["{play the ball next time|the ball was over there} {🙂|}"], h: ["{that hurt|i felt that} {😂|}", "my {bumper|paint job} will never be the same {😂|🔧|}"] },
    bumped: { r: ["{part of the game|it happens}, good hit {🤝|}"], c: ["{i got up again|three seconds}, {no big deal|nothing to make a fuss about} {🙂|}", "i saw it, {fair hit|no complaints}. {let's play on|next one} {🤝|}"], h: ["{ouch|still ringing} {😂|}", "i need {a new bumper|a mechanic} {😂|🔧|}"] },
    demo: { r: ["all in the game {🤝|}"], c: ["{part of the game|they'd do the same}, no hard feelings {🤝|}"], h: ["{oops|didn't see them} {😂|}", "wrong pedal {😂|}"] },
    trash: { r: ["{see you out there|good luck} {🤝|}", "we'll let the {match|ball} talk"], c: ["{show it on the pitch|less talking, more playing} {🙂|}", "respect goes both ways, {remember that|let's keep it there} {🤝|}"], h: ["{you're making me nervous|my hands are sweating} {😂|}"] },
    doubt: { r: ["we'll {do our talking out there|give it everything}"], c: ["{wait for the match|watch first, then post} {🙂|}", "nobody works this hard to {lose|be an easy game} {😤|}"], h: ["{a small chance is still a chance|we might surprise you} {😅|}"] },
    beef: { r: ["{no bad blood|all good} from me {🤝|}"], c: ["{say it to me directly|let's sort it out like adults} {🤝|}"], h: ["we should {start a podcast|get a room with snacks} {😂|}"] },
    rankup: { r: ["the grind pays off {📈|🙏|}"], c: ["{ranks are nice, wins are better|thank my ranked partner too} {🙂|}"], h: ["{good teammates|good snacks} got me there {😂|}"] },
    derank: { r: ["bad session, {back soon|good lesson}"], c: ["{it's one bad session|be nice, it happens to you too} {🙂|}"], h: ["ranked is {a lifestyle|pain} {😂|}"] },
    duo: { r: ["good games, {always fun|let's do it again} {🤝|}"], c: ["{we both played well|give them credit too} {🤝|}"], h: ["i was {just there|the passenger} {😂|}"] },
    media: { r: ["{thanks for the questions|enjoyed the chat} {🤝|}"], c: ["{listen to the whole answer|that was one line of a long answer} {🙂|}"], h: ["i should {read before i speak|bring a lawyer next time} {😂|}"] },
    tx: { r: ["{thank you for the support|appreciate all of you} {💙|}"], c: ["{ask me directly|don't believe every rumour} {🙂|}"], h: ["i just {drive the car|work here} {😂|}"] },
    praise: { r: ["{really kind of you|that means a lot} {🙏|}", "reading this {made my day|before training helps} {🙏|}"], c: ["{tell my teammates too|they deserve it as much as i do} {🤝|}", "{remember this post on a bad day|say it again when we lose} {🙂|}"], h: ["{who paid you|is this my mum's account} {😂|}", "{screenshotting this for bad days|saving this for my next whiff} {😂|}"] },
    critic: { r: ["{fair point|i hear you}. {working on it|i'll do better}", "thanks for being straight with me"], c: ["{say it to me, not about me|you can tell me directly}. {i do listen|i don't bite} {🙂|}", "{be fair|watch the whole match}, {then tell me again|that's all i ask} {🙂|}"], h: ["{i read that in my coach's voice|even my mum liked this post} {😂|}", "{hard to argue|you got me there} {😂|}"] },
    banter: { r: ["haha, {good one|love it} {🤝|}"], c: ["{careful, i can read|you know i see these} {🙂|}"], h: ["{you got me|i'm telling my mum} {😂|}"] },
    staff_good: { r: ["Thank you, {that means a lot|I'll keep going} 🙏", "{Glad to have you with me|Good to work with people like you} 🤝", "{I won't let you down|You can count on me} 🤝"], c: ["{The whole team earned that|Say it to the others too} 🤝", "{Keep pushing me|Don't go easy on me now} 🙂"], h: ["{Good people around me|Easy with a team like this} 🙏", "Don't {tell the others|make me blush} 😂"] },
    staff_bad: { r: ["{Understood|Heard}. {Back to work|I'll be better}", "I know. {Working on it|It'll turn}", "{Thanks for being straight with me|I needed to hear that}"], c: ["{Then help me fix it|Tell me what you need from me}", "{Tell me in the office next time|Let's talk about it in person} 🙂"], h: ["{On me|I own that}. {Long way to go|Plenty to learn}"] }
  };

  // ---------- safe: you could say it to anyone ----------
  const SAFE = {
    good: { r: ["{thank you|thanks|appreciate it} {🙏|}", "{cheers|much love} {💙|}", "{thanks for watching|glad you're here} {🙏|}", "{thanks for the kind words|nice to read that|very kind} {🙏|}", "{have a good one|see you at the next match|see you soon} {💙|}", "{love the support|thanks for being here|you're the best} {💙|}"],
      c: ["{tag the team too|same to my teammates} {🤝|}", "{stay for the next one|see you next match then} {🙂|}", "{say that to the others too|don't forget the other two} {🙂|}", "{i'll hold you to that|don't change your mind next week} {🙂|}", "{be nice to everyone else too|pass it on} {💙|}"],
      h: ["{haha thanks|stop it} {😂|😅|}", "{nah|you're too kind} {😅|}", "{i'm blushing|you made me smile} {😅|}", "{it was nothing|anyone could do it|lucky me} {😅|}", "{i'll take it|don't jinx it} {😅|😂|}"] },
    bad: { r: ["{noted|message received|i see you}", "{all love|no problem} {🤝|}", "{thanks for the feedback|we move on}", "{have a nice day|take care} {🤝|}", "{we go again|onto the next one|next match}", "{that's your opinion and that's fine|everyone can have a view}"],
      c: ["{be nice|be kind} {🙂|}", "{was that needed|is that fair} {🙂|}", "{i can read this, you know|i do see these} {🙂|}", "{say it properly|say it to me then} {🙂|}", "{i'm still a person|there's a person here} {🙂|}", "{not cool|come on now} {🙂|}", "{let's keep it friendly|keep it respectful} {🤝|}"],
      h: ["{oh well|it is what it is} {😅|}", "{haha sure|that's life} {😂|}", "{oops|whoops} {😅|}", "{it happens|what can you do} {😅|}", "{i'll live|we laugh so we don't cry} {😅|}", "{noted with a tear|ouch} {😂|}"] }
  };
  // The safe ones for the ones you play with.
  const SAFE_TEAM = { r: ["{love you guys|love you lot} {💙|}", "{see you tomorrow|see you in training} {🤝|}", "{well played|top work} {👊|🤝|}", "{thanks mate|cheers mate} {🤝|}"], c: ["{check the group chat|call me later} {📱|}", "{next one|focus on the next one} {💪|}", "{early night please|go to bed} {🙂|}"], h: ["{haha stop|you lot} {😂|}", "{ok ok|easy now} {😂|}", "{i'm tired|i need a nap} {😅|😴|}"] };
  // The safe ones for your own staff.
  const SAFE_STAFF = { r: ["{Thanks|Thank you|Cheers} 🙏", "{Noted|Will do|Got it} 👍", "{See you tomorrow|See you at training} 👋", "{We go again|Onto the next one} 🤝"], c: ["{Tell the others too|That goes for all of us} 🤝", "{Let's talk about it tomorrow|Come and find me after training} 🙂", "{Be honest with me|Keep me sharp} 🙂"], h: ["{Haha|Oh well} 😅", "{I try|Doing my best} 😅", "{Don't jinx it|We'll see} 😅"] };

  // ---------- reading a post ----------
  const GROUPS = ['who', 'opp', 'n', 'what'];
  const esc = t => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function plain(state, post) {
    const me = (state.players || []).find(p => p && p.id === state.userPlayerId) || {};
    let t = ' ' + String(post.text || '').replace(/[’`´]/g, "'").toLowerCase() + ' ';
    const mine = (state.social && state.social.mine && state.social.mine[0] && state.social.mine[0].handle) || '';
    for (const h of new Set([mine, String(me.name || '').toLowerCase().replace(/[^a-z0-9_.]/g, '')])) if (h) t = t.replace(new RegExp('@' + esc(String(h).toLowerCase()) + '(?![a-z0-9_])', 'g'), '@me');
    return t.trim();
  }
  // Who did it to whom: "flattened by X", "X deleted @me", "X got sent to ...", "@me parked on X".
  function nameIn(state, text) {
    let best = null;
    for (const p of state.players || []) {
      if (!p || !p.name || p.isUser || p.name.length < 2) continue;
      const n = p.name.toLowerCase();
      const i = text.indexOf(n);
      if (i < 0 || (best && best.length >= p.name.length)) continue;
      if (!/[a-z0-9]/i.test(text[i - 1] || ' ') && !/[a-z0-9]/i.test(text[i + n.length] || ' ')) best = p.name;
    }
    return best;
  }
  const FAMILY = { team: ['team'], mistake: ['mistake', 'blame', 'critic'], blame: ['blame', 'mistake', 'critic'], critic: ['mistake', 'blame', 'critic'], praise: ['save', 'highlight', 'goal', 'praise'], mock: ['mock'], goal: ['goal', 'highlight'], highlight: ['highlight', 'goal'], save: ['save'],
    thanks: ['thanks'], bump: ['bump', 'bumped'], bumped: ['bumped', 'bump'], demo: ['demo'], trash: ['trash', 'doubt', 'beef'], doubt: ['doubt', 'trash'], beef: ['beef', 'mock', 'trash'], rankup: ['rankup', 'duo'], derank: ['derank', 'duo'], duo: ['duo', 'rankup', 'derank'], media: ['media'], drought: ['goal'], staff: ['staff'] };
  const only = name => (POSTS[at(name)] || [])[4];
  function read(state, post, voice) {
    const text = plain(state, post);
    const staff = !!post.rlcStaff;
    const about = post.rlcAbout || {};
    const bad = staff ? /not good enough|in a row|no excuses|aren't there|tough run|head up|losing|off day|learning day|waves|count the chances/.test(text) : post.tone === 'callout';
    let topic = staff ? (bad ? 'staff_bad' : 'staff_good') : about.t === 'drought' ? 'goal' : about.t && about.t !== 'staff' ? about.t : voice && voice.detect ? voice.detect(post) : bad ? 'critic' : 'praise';
    if (!TOPIC[topic]) topic = bad ? 'critic' : 'praise';
    if (!about.t && !staff) { // the Hub's own posts: good or bad, by how they were meant
      if (bad && ['save', 'thanks', 'highlight', 'goal', 'praise', 'mistake'].includes(topic)) topic = 'critic';
      if (!bad && ['mistake', 'critic', 'bumped', 'mock'].includes(topic)) topic = 'praise';
    }
    const family = new Set([topic, ...(FAMILY[staff ? 'staff' : about.t || topic] || [])]);
    let hit = null;
    // The ones for "any goal", "any save" only count when nothing more exact does.
    const any = x => x[1].source === '.';
    for (const [i, [name, re, tones, lines, only]] of [...[...POSTS.entries()].filter(x => !any(x[1])), ...[...POSTS.entries()].filter(x => any(x[1]) && x[1][4] === topic)]) {
      if (only === 'staff' ? !staff : staff) continue;
      if (!only && !suits(name, i, bad)) continue;
      if (only && only !== 'staff' && only !== 'tx' && !family.has(only)) continue;
      if (only === 'tx' && about.t && about.t !== 'tx') continue;
      const m = text.match(re);
      if (m) { hit = { name, tones, lines, groups: m.groups || {} }; break; }
    }
    if (hit && !staff && !about.t && !only(hit.name)) topic = TOPIC_OF[hit.name] || (bad ? 'critic' : 'praise');
    const vars = {};
    const who = /demo|bump/.test(topic) || (hit && /bumped|demo/.test(hit.name)) ? nameIn(state, text) : null;
    if (who) vars.who = who;
    const n = text.match(/(?:^|[^\d.-])(\d{1,2})(?![\d.]|\s*-\s*\d)/);
    if (n && num(n[1]) > 1) vars.n = n[1];
    if (about.what) vars.what = String(about.what);
    // Without a match of its own: what usually suits a post like this.
    const tones = hit ? hit.tones : staff ? 'rhc' : bad ? (['trash', 'doubt', 'beef'].includes(topic) ? 'crh' : topic === 'blame' ? 'rhc' : 'hcr') : 'rhc';
    return { text, topic, staff, bad, hit, tones, vars };
  }

  // ---------- writing the three answers ----------
  const FILLER = new Set('thanks thank support everyone everybody guys cheers appreciate the a an to of in on for and is it that this was be i im you me my your we our with at so but not no do did just all one as if they them their he she his her are have has had get got from by or its it\'s i\'m what how who when why yes ok lol ngl tbh fr icl honestly more like up out some will can would'.split(' '));
  const contentWords = t => String(t || '').toLowerCase().replace(/@[\w.]+/g, ' ').replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).map(w => w.replace(/('s|')$/, '')).filter(w => w.length > 2 && !FILLER.has(w));
  function mem(s) {
    const r = (s.replyVoice ||= {});
    r.used ||= [];  // lines offered lately, oldest first
    r.posts ||= {}; // the answers shown under a post: opening it again shows the same three
    r.stats ||= [0, 0, 0, 0];
    return r;
  }
  function remember(m, id) { const i = m.used.indexOf(id); if (i >= 0) m.used.splice(i, 1); m.used.push(id); if (m.used.length > 500) m.used.splice(0, m.used.length - 500); }

  // The wording without names, emoji and filler words: two answers with the same shape read as the same answer.
  const shape = (voice, text) => voice.skeleton(text) || String(text).replace(/@[\w.]+/g, ' ').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  // A line from a list: never used first, then the one used longest ago. The same wording is never offered twice.
  function write(voice, m, list, id, vars, r, seen) {
    const open = list.map((t, i) => ({ t: voice.prune(t, vars), i })).filter(x => x.t);
    if (!open.length) return null;
    const age = x => m.used.indexOf(id + ':' + x.i);
    const order = open.map(x => ({ x, a: age(x), k: r() })).sort((a, b) => (a.a < 0 ? -1 : a.a) - (b.a < 0 ? -1 : b.a) || a.k - b.k).map(o => o.x);
    for (const x of order) {
      for (let tries = 0; tries < 24; tries++) {
        const text = voice.expand(voice.fill(x.t, vars), r);
        const sk = shape(voice, text);
        if (seen.has(sk)) continue;
        seen.add(sk);
        remember(m, id + ':' + x.i);
        return { text, fresh: age(x) < 0 };
      }
    }
    return null;
  }

  // How spot on each answer is (2 about their words, 1 on topic, 0 safe), from the best tone to the worst.
  // A perfect answer is there a bit less than half of the time, and it is not always in the same place.
  const DEALS = [[2, 1, 0], [2, 0, 1], [2, 2, 1], [2, 1, 1], [1, 2, 0], [1, 2, 1], [1, 0, 2], [0, 2, 1], [1, 1, 0]];
  const TONE_FIT = [1, 0, -1];
  // spot: 0-2. place: where the tone stands for this post (0 best, 2 worst).
  const gradeOf = (spot, place) => spot <= 0 ? 0 : Math.max(0, Math.min(3, spot + TONE_FIT[place]));

  function options(state, s, post, ctx, voice) {
    if (!post || !post.handle || !voice || !voice.prune) return null;
    const m = mem(s);
    if (m.posts[post.id]) return m.posts[post.id].map(o => ({ tone: o.tone, text: o.text }));
    let k = 0;
    const r = () => { k++; return (hash(post.id + ':' + (state.seed || '') + ':' + s.careerId + ':' + post.text + ':' + k) % 100000) / 100000; };
    const p = read(state, post, voice);
    const vars = Object.assign({ mate: ctx && ctx.mate }, p.vars);
    // seen: everything you answered or were offered lately. recent: only the last posts, for when all of it has been used.
    const seen = new Set(), recent = new Set(), last = new Set(), own = new Set();
    for (const x of ((state.social && state.social.mine) || []).slice(0, 200)) if (x && x.text) seen.add(shape(voice, x.text));
    const before = Object.keys(m.posts).sort((a, b) => b - a);
    before.forEach((id, i) => { for (const o of m.posts[id]) { seen.add(shape(voice, o.text)); if (i < 60) recent.add(shape(voice, o.text)); if (i < 12) last.add(shape(voice, o.text)); } });
    const deal = p.hit ? DEALS[Math.floor(r() * DEALS.length) % DEALS.length] : [[1, 1, 0], [1, 0, 1], [0, 1, 1], [1, 1, 1]][Math.floor(r() * 4) % 4];
    const made = {};
    [...p.tones].forEach((key, place) => {
      const pools = [
        [0, 'safe:' + (p.staff ? 'staff' : p.topic === 'team' ? 'team' : p.bad ? 'bad' : 'good') + ':' + key, (p.staff ? SAFE_STAFF : p.topic === 'team' ? SAFE_TEAM : SAFE[p.bad ? 'bad' : 'good'])[key]],
        [1, 'topic:' + p.topic + ':' + key, TOPIC[p.topic][key]],
        [2, 'post:' + (p.hit && p.hit.name) + ':' + key, p.hit ? p.hit.lines[key] || [] : []]
      ];
      // The level asked for, or the nearest one that still has something new to say.
      const want = deal[place];
      const levels = [want, ...[2, 1, 0].filter(l => l !== want).sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || b - a)];
      for (const barred of [seen, recent, last, own]) {
        for (const level of levels) {
          const [spot, id, list] = pools[level];
          const line = write(voice, m, list, id, vars, r, barred);
          if (line) { for (const set of [seen, recent, last, own]) set.add(shape(voice, line.text)); made[key] = { tone: TONE_OF[key], text: '@' + post.handle + ' ' + line.text, grade: gradeOf(spot, place) }; break; }
        }
        if (made[key]) break;
      }
    });
    const list = ['r', 'h', 'c'].map(key => made[key]).filter(Boolean); // humble, laugh it off, call out
    if (list.length !== 3) return null;
    m.posts[post.id] = list;
    const ids = Object.keys(m.posts);
    if (ids.length > 80) for (const id of ids.sort((a, b) => a - b).slice(0, ids.length - 80)) delete m.posts[id];
    return list.map(o => ({ tone: o.tone, text: o.text }));
  }

  // ---------- an answer you wrote yourself ----------
  // ai: 0-3 from the local AI, when it read it. Otherwise: is it about their post, does the tone suit it, is it more
  // than two words, and have you said it before?
  function gradeTyped(state, s, post, text, tone, voice, ai) {
    const said = String(text || '').replace(/@[\w.]+/g, ' ').trim();
    const words = said.split(/\s+/).filter(w => /[a-z0-9]/i.test(w));
    if (words.length < 2) return 0;
    const sk = voice && voice.skeleton ? voice.skeleton(said) : said.toLowerCase();
    const before = ((state.social && state.social.mine) || []).slice(1, 60).some(x => x && x.text && (voice && voice.skeleton ? voice.skeleton(x.text) : x.text.toLowerCase()) === sk);
    if (before) return 0;
    const p = read(state, post, voice);
    const theirs = new Set([...contentWords(p.text), ...(p.hit ? Object.values(p.hit.lines).flat().flatMap(contentWords) : []), ...Object.values(TOPIC[p.topic]).flat().flatMap(contentWords)]);
    const stem = w => w.replace(/(ing|ed|es|s)$/, '');
    const stems = new Set([...theirs].map(stem));
    const mine = [...new Set(contentWords(said))];
    const about = mine.filter(w => theirs.has(w) || stems.has(stem(w))).length;
    const key = KEY_OF[tone] || 'r';
    const place = Math.max(0, p.tones.indexOf(key));
    let score = about ? (about >= 2 ? 2 : 1) + TONE_FIT[place] : 0; // something you could say to anyone is a safe answer, like the ones on the buttons
    if (about && (/[\u{1F300}-\u{1FAFF}]/u.test(said) || /\b(ha(ha)+|lol|lmao)\b/i.test(said)) && key === 'h') score += 0.5;
    if (words.length > 45) score -= 1;
    const own = Math.max(0, Math.min(3, Math.floor(score)));
    if (ai == null || !Number.isFinite(Number(ai))) return own;
    // The AI understands jokes the word count misses; the word count keeps it from calling everything perfect.
    return Math.max(0, Math.min(3, Math.round((2 * Math.max(0, Math.min(3, Number(ai))) + own) / 3)));
  }

  // ---------- what a good one is worth ----------
  const GAIN = [1, 1.6, 2.8, 6];
  const LIKES = [1, 1.6, 4, 10];
  function gradeFor(state, s, post, text, tone, voice, ai) {
    const shown = mem(s).posts[post.id];
    const norm = t => String(t || '').replace(/\s+/g, ' ').trim();
    const picked = shown && shown.find(o => norm(o.text) === norm(text));
    return picked ? { grade: picked.grade, picked: true } : { grade: gradeTyped(state, s, post, text, tone, voice, ai), picked: false };
  }
  // After the Hub posted it. result is the Hub's own ({ gain, post }): its follower count is the start of it.
  function reward(state, s, post, tone, result, voice, ai) {
    const mine = result && result.post;
    const me = (state.players || []).find(p => p && p.id === state.userPlayerId);
    if (!mine || !me) return null;
    const { grade, picked } = gradeFor(state, s, post, mine.text, tone, voice, ai);
    const base = Math.max(0, num(result.gain));
    const extra = Math.round(base * (GAIN[grade] - 1));
    if (extra > 0) { me.followers = num(me.followers) + extra; result.gain = base + extra; }
    mine.followers = num(me.followers);
    // People like a good answer: a perfect one beats the post it answers.
    const r = (hash('likes:' + mine.id + ':' + post.id) % 1000) / 1000;
    const theirs = num(post.likes) * (post.rlcViral ? 0.2 : 1); // under a post that blew up most people never read the answers
    mine.likes = Math.max(Math.round(num(mine.likes) * LIKES[grade]), grade === 3 ? Math.round(theirs * (1.3 + r)) : grade === 2 ? Math.round(theirs * (0.5 + r * 0.4)) : 0);
    mine.reposts = Math.max(Math.round(num(mine.reposts) * LIKES[grade]), grade >= 2 ? Math.round(mine.likes * (0.04 + r * 0.06)) : 0);
    mine.views = Math.max(Math.round(num(mine.views) * LIKES[grade]), mine.likes * 14);
    mine.rlcGrade = grade;
    const m = mem(s);
    m.stats[grade]++;
    m.streak = grade >= 2 ? num(m.streak) + 1 : 0;
    result.rlcGrade = grade;
    result.rlcWord = GRADES[grade];
    result.rlcLikes = mine.likes;
    return { grade, word: GRADES[grade], picked, extra, fx: grade === 3 ? { morale: 1 } : {} };
  }
  // What a fan says under a perfect one.
  const CROWD = [
    "{best reply on this app today|reply of the week}, no contest. %me% {🏆|😭|}", "%me% {won the replies|ate with that one|didn't have to do them like that} {😭|😂|🔥|}", "{i came for the post and stayed for|screaming at|printing out} the reply from %me% {😂|💀|}",
    "%me% is {funnier than my whole discord|better at this than the actual game, and that's saying something} {😂|}", "{the timing|the delivery} on that %me% reply {👌|😂|}", "someone give %me% {a podcast|the admin account} {already|} {🎙️|😂|}"
  ];
  const CROWD_KIND = [
    "%me% {always answers like a class act|gets it}. {that's why i'm a fan|easy to support} {💙|}", "{the reply|that answer} from %me% {made my day|says a lot} {💙|🙏|}", "{more players like|take notes from} %me% please {💙|👏|}"
  ];
  function crowd(s, voice, tone, me, r) {
    const m = mem(s);
    const list = tone === 'respect' ? CROWD_KIND : CROWD;
    const line = write(voice, m, list, 'crowd:' + (tone === 'respect' ? 'k' : 'f'), { me }, r, new Set());
    return line ? line.text : null;
  }

  // ---------- going viral ----------
  // Now and then a post takes off: yours, your answer, or one about you. The chance is small and grows with your
  // followers and with where you stand: key player, starter or sub, your club's place in the table and the last week's
  // results. at: { status, place, wins }.
  const VIRAL_GAP = 4; // days before another one can
  function viralChance(followers, at) {
    const known = Math.max(0, Math.min(1, Math.log10(Math.max(1, num(followers)) / 200) / 3.4)); // 200 followers: 0, half a million: 1
    const status = at.status === 'key' ? 0.015 : at.status === 'starter' ? 0.01 : 0;
    const place = at.place >= 1 && at.place <= 3 ? 0.015 : at.place >= 1 && at.place <= 8 ? 0.007 : 0;
    return 0.015 + known * 0.045 + status + place + Math.min(3, num(at.wins)) * 0.005;
  }
  // How far it goes. Even a small account can have one that everybody sees, a big one goes further.
  function viralNumbers(followers, r) {
    const size = r(), tier = size < 0.7 ? 0 : size < 0.94 ? 1 : 2;
    const reach = 5000 * Math.pow(Math.max(5000, num(followers)) / 5000, 0.7) * [1, 3, 8][tier];
    const views = Math.min(6e7, Math.round(reach * (20 + r() * 40)));
    const likes = Math.round(views * (0.04 + r() * 0.035));
    return { tier, views, likes, reposts: Math.round(likes * (0.1 + r() * 0.12)), replies: Math.round(likes * (0.05 + r() * 0.09)) };
  }
  const short = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n);
  const BUZZ = [
    "{opened the app and|woke up and} that %me% post is everywhere {😂|😭|}", "why is %me% all over my timeline {😭|😂|👀|}", "people who don't even play the game are sending me the %me% post, it's all over {😂|🤯|}",
    "{i was following|remember when i followed} %me% before that one went viral {😤|💙|}", "that %me% post is in every group chat i'm in {😂|💀|}", "%me% posted it like nothing and it blew up overnight {😭|🤯|}",
    "my dad just showed me the %me% post, and he doesn't know what a flip reset is {😭|😂|}", "half my feed is people quoting %me% {right now|today} {👀|😂|}", "%me% broke the timeline with one post {🤯|🔥|}",
    "okay who shared the %me% post in our work chat {💀|😂|}", "every account i follow has answered that %me% post by now {👀|😭|}", "never seen a rocket league post do numbers like that one from %me% {🤯|📈|}"
  ];
  const BUZZ_ABOUT = ["{opened the app and|woke up and} that post about %me% is everywhere {😂|👀|}", "why is %me% all over my timeline {😭|😂|👀|}", "that post about %me% is in every group chat i'm in {😂|💀|}", "everybody is talking about %me% {right now|today} because of one post {👀|😂|}", "one post about %me% and the whole scene shows up {😂|🍿|}", "that %me% thread has more replies than the final had viewers {💀|😂|}"];
  const BUZZ_REST = 300; // days before the same one can come back: then nobody says anything
  // Every post gets one roll, the first time it is seen here. An own post gets its numbers the Hub's way: some the next
  // day, all of them the day after. Returns what happened, for the toast and the crowd.
  function viral(state, s, at, voice) {
    const social = state.social, m = mem(s), me = (state.players || []).find(p => p && p.id === state.userPlayerId);
    if (!social || !Array.isArray(social.posts) || !me) return [];
    const v = m.viral ||= { seen: num(state.nextId, 1) - 1, on: null, n: 0, wait: [] };
    const all = social.posts.concat(social.mine || []), out = [], today = Math.round(Date.parse(state.currentDate + 'T00:00:00Z') / 864e5);
    const salt = id => { let k = 0; return () => { k++; return (hash('viral:' + (s.careerId || state.seed || '') + ':' + id + ':' + k) % 100000) / 100000; }; };
    const same = id => all.filter(p => p && p.id === id);
    const fresh = [...new Map(all.filter(p => p && Number.isInteger(p.id) && p.id > v.seen).map(p => [p.id, p])).values()].sort((a, b) => a.id - b.id);
    v.seen = Math.max(v.seen, num(state.nextId, 1) - 1);
    const handle = '@' + (((social.mine || [])[0] || {}).handle || String(me.name || '').toLowerCase().replace(/[^a-z0-9_]/g, ''));
    const chance = viralChance(me.followers, at || {});
    for (const p of fresh) {
      const own = !!(p.mine || p.own), about = !own && (p.mention || p.rlcAbout) && !(p.rlcAbout && p.rlcAbout.t === 'viral');
      if ((!own && !about) || p.kind === 'staff' || v.on != null && today - v.on < VIRAL_GAP) continue;
      const r = salt(p.id);
      if (r() >= chance * (own ? 1 : 0.25)) continue;
      const n = viralNumbers(Math.max(num(me.followers), own ? 0 : num(p.followers) * 0.5), r);
      // New followers: a slice of everybody who saw it, less when it is about you, never a whole new audience.
      const gain = Math.round(Math.min(Math.max(250, num(me.followers) * [0.05, 0.09, 0.15][n.tier]), n.views * (0.0012 + r() * 0.0016)) * (own ? 1 : 0.5));
      const later = own && p.target;
      for (const x of same(p.id)) {
        x.rlcViral = n.tier + 1;
        if (x.target) x.target = { views: n.views, likes: n.likes, reposts: n.reposts, replies: n.replies };
        else Object.assign(x, { views: Math.max(num(x.views), n.views), likes: Math.max(num(x.likes), n.likes), reposts: Math.max(num(x.reposts), n.reposts), replies: Math.max(num(x.replies), n.replies) });
      }
      v.on = today; v.n++;
      v.wait.push({ id: p.id, own, gain, likes: n.likes, views: n.views, day: later ? today + 1 : today });
    }
    for (const w of v.wait.slice()) {
      if (today < w.day) continue;
      v.wait.splice(v.wait.indexOf(w), 1);
      me.followers = num(me.followers) + w.gain;
      const r = salt('buzz' + w.id), said = v.said ||= {}, list = (w.own ? BUZZ : BUZZ_ABOUT).filter(t => !(today - said[hash(t)] < BUZZ_REST));
      const pick = list[Math.floor(r() * list.length)], line = voice && pick ? write(voice, m, [pick], 'buzz:' + hash(pick), { me: handle }, r, new Set()) : null;
      if (line) said[hash(pick)] = today;
      out.push({ id: w.id, own: w.own, gain: w.gain, likes: w.likes, views: w.views, buzz: line && line.text, r,
        toast: `${w.own ? 'Your post' : 'A post about you'} is blowing up! ${short(w.likes)} likes, ${short(w.views)} views, +${w.gain.toLocaleString('en-US')} followers.` });
    }
    return out;
  }

  return { viral, viralChance, viralNumbers, options, reward, gradeFor, gradeTyped, read, crowd, GRADES, POSTS, TOPIC, SAFE, SAFE_STAFF, SAFE_TEAM };
}

if (typeof module !== 'undefined') module.exports = { createReplies };
