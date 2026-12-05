/**
 * "Did you know?" items for the Scroll feed: short facts and trivia between cards.
 * Most are about the courses you study (picked by course name); some are general fun ones.
 * Facts with a `q` show as trivia: question first, tap to reveal the answer.
 */
export type FactTopic = 'fitness' | 'nutrition' | 'cyber' | 'body' | 'game' | 'study' | 'general'
export interface Fact { id: string; topic: FactTopic; q?: string; a: string }

const F = (topic: FactTopic, list: (string | [string, string])[]): Fact[] =>
  list.map((x, i) => (typeof x === 'string' ? { id: `${topic}${i}`, topic, a: x } : { id: `${topic}${i}`, topic, q: x[0], a: x[1] }))

export const FACTS: Fact[] = [
  ...F('fitness', [
    'The gluteus maximus is the largest muscle in the body.',
    'The smallest skeletal muscle is the stapedius, inside your middle ear.',
    'Adults have 206 bones. Babies are born with around 300, and many fuse as they grow.',
    'More than half of your bones are in your hands and feet (106 of 206).',
    'The femur is the longest and strongest bone in the body.',
    'The Achilles tendon is the thickest and strongest tendon in the body.',
    ['Which bone is not attached to any other bone?', 'The hyoid, in your neck. It anchors the tongue.'],
    ['What kind of bone is the kneecap?', 'A sesamoid bone: a bone that grows inside a tendon.'],
    ['Which muscle is nicknamed the "second heart"?', 'The calf (especially the soleus). Squeezing it pumps blood back up from the legs.'],
    'Tendons connect muscle to bone. Ligaments connect bone to bone.',
    'Your heart beats about 100,000 times a day.',
    'Well-trained endurance athletes can have resting heart rates in the 40s.',
    'The diaphragm does most of the work of quiet breathing.',
    'Myth: lactic acid causes next-day soreness. DOMS comes from small muscle damage and inflammation; lactate clears within about an hour.',
    'Myth: crunches burn belly fat. You can\'t spot-reduce fat; it comes off the whole body.',
    'Strength gains in the first weeks of training are mostly neural: your nervous system learns to recruit more motor units before muscles grow.',
    'Type I (slow-twitch) fibres are small and tireless. Type II (fast-twitch) are bigger and stronger but tire quickly.',
    'Marathon runners tend to have more type I fibres; sprinters more type II.',
    ['Which energy system powers a 10-second sprint?', 'ATP-PC (the phosphagen system).'],
    'Wolff\'s law: bone gets denser along the lines of stress you put on it. Lifting builds bone.',
    'Davis\'s law: soft tissue remodels along the lines of stress, which is why posture habits stick.',
    'Golgi tendon organs sense tension and can make a muscle relax (autogenic inhibition). That\'s why you hold a static stretch for about 30 s.',
    'Muscle spindles sense stretch and fire the stretch reflex. That\'s why bouncing into a stretch makes the muscle tighten.',
    ['What do the rotator cuff muscles spell?', 'SITS: supraspinatus, infraspinatus, teres minor, subscapularis.'],
    'The hamstrings are three muscles (biceps femoris, semitendinosus, semimembranosus); the quadriceps are four.',
    'Your skeleton is rebuilt bit by bit: roughly all of it over about 10 years.',
    'Laid end to end, an adult\'s blood vessels would stretch about 100,000 km.',
    ['What does "plantar" mean?', 'The sole of the foot. Plantarflexion points the toes down.'],
    'EPOC ("afterburn") is real, but small: most of the calories come from the workout itself.',
    'Myth: the tongue is the strongest muscle. By force, the masseter (jaw muscle) wins.',
  ]),
  ...F('nutrition', [
    '1 g of fat = 9 kcal. Protein and carbs = 4 kcal. Alcohol = 7 kcal.',
    'Your body stores carbohydrate as glycogen, roughly 500 g, mostly in muscle.',
    'An adult body is about 50–60% water.',
    'Creatine is one of the most researched supplements; it helps refill phosphocreatine for short, hard efforts.',
    ['Which macronutrient makes you feel fullest per calorie?', 'Protein.'],
    'Losing just 2% of body weight in fluid can hurt performance.',
  ]),
  ...F('cyber', [
    'The first computer "bug" was a real moth, found in a Harvard Mark II relay in 1947 and taped into the logbook.',
    '"Phishing" dates from the mid-1990s AOL era; the "ph" nods to phone "phreaking".',
    'The Morris worm (1988) was one of the first internet worms and led to the first CERT.',
    '"123456" keeps showing up as one of the most common leaked passwords.',
    'Stuxnet (found in 2010) damaged uranium centrifuges by quietly reprogramming their controllers (PLCs).',
    'WannaCry (2017) spread with the EternalBlue SMB exploit. A researcher stopped it by registering a kill-switch domain.',
    ['Where does the "kill chain" come from?', 'Lockheed Martin adapted the military idea in 2011: 7 stages from reconnaissance to actions on objectives.'],
    'CVSS scores run from 0.0 to 10.0. 9.0 and up is Critical.',
    ['Port 3389?', 'RDP (Remote Desktop). 22 = SSH, 443 = HTTPS, 53 = DNS.'],
    'A "zero-day" is called that because the vendor has had zero days to fix it.',
    'Log4Shell (2021) let attackers run code just by getting a server to log one crafted string.',
    'MITRE ATT&CK is a free catalogue of real attacker tactics and techniques.',
    'A honeypot is a decoy built to be attacked, so defenders can watch the attacker.',
    'In 2017 Google and CWI showed a practical SHA-1 collision ("SHAttered").',
    'Year after year, Verizon\'s breach report finds most breaches involve a human element.',
    'Fred Cohen coined "computer virus" for his 1983 experiments; his adviser Len Adleman suggested the name.',
    'Creeper (1971) crawled across ARPANET printing "I\'m the creeper, catch me if you can!" Reaper was written to delete it.',
    'The ILOVEYOU worm (2000) hid in "LOVE-LETTER-FOR-YOU.txt.vbs" and spread to millions of PCs by email.',
    'The 2013 Target breach started with network credentials stolen from an HVAC contractor.',
    'SolarWinds (2020): attackers hid the SUNBURST backdoor inside a signed Orion software update.',
    'Heartbleed (2014) let anyone read up to 64 KB of a server\'s memory per request through OpenSSL\'s heartbeat feature.',
    'Colonial Pipeline (2021) shut down after a ransomware attack; the US later recovered part of the ransom.',
    'MITRE launched the CVE list in 1999 so everyone could name the same vulnerability the same way.',
    ['What do NIST CSF 2.0\'s six functions cover?', 'Govern, Identify, Protect, Detect, Respond, Recover (Govern was added in 2024).'],
    ['NIST SP 800-61 rev 2 incident response phases?', 'Preparation → Detection & Analysis → Containment, Eradication & Recovery → Post-Incident Activity.'],
    ['The Diamond Model\'s four corners?', 'Adversary, capability, infrastructure, victim.'],
    'The Pyramid of Pain: changing a file hash costs an attacker nothing; changing their TTPs hurts the most.',
    ['What does STRIDE stand for?', 'Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege.'],
    'A salt makes two identical passwords hash differently, which defeats rainbow tables.',
    '"Living off the land": attackers use tools already on the system, like PowerShell, so nothing new looks suspicious.',
    ['Which Nmap scan is "half-open"?', 'The SYN scan (-sS): it never finishes the TCP handshake.'],
    ['Ports 389 and 636?', 'LDAP and LDAPS. 445 = SMB, 25 = SMTP, 23 = Telnet (cleartext!).'],
    'Kerberos is named after Cerberus, the three-headed dog: client, server and the key distribution centre.',
    'False positive = an alert with no real attack. False negative = a real attack with no alert (the dangerous one).',
    'SOAR tools run playbooks automatically, like blocking an IP or isolating a host the moment an alert fires.',
    'Least privilege: give each account only the access it needs, so a stolen login can do less damage.',
    // post-quantum cryptography
    'SIKE, a post-quantum finalist, was broken in 2022 in about an hour on one laptop core. No quantum computer needed.',
    'Your browser probably already uses post-quantum crypto: Chrome and Firefox default to X25519MLKEM768 for TLS.',
    'Shor\'s algorithm (1994) can break RSA and elliptic curves, but only on a quantum computer far bigger than any built so far.',
    'Grover\'s algorithm only halves symmetric key strength, so AES-256 stays safe in a quantum world.',
    '"Harvest now, decrypt later": traffic recorded today could be decrypted once a big enough quantum computer exists.',
    'Classic McEliece, from 1978, is the oldest public-key scheme still unbroken, but its public keys can top a megabyte.',
    'An ML-DSA signature is about 50 times larger than an ECDSA one: around 3.3 KB versus about 70 bytes.',
    'Kyber is named after the crystals in Star Wars lightsabers, Dilithium after Star Trek\'s warp-drive crystals.',
    'Signal added post-quantum key agreement (PQXDH) in 2023, and iMessage followed with PQ3 in 2024.',
    'NIST plans to disallow RSA and elliptic-curve crypto after 2035.',
    'Lamport one-time signatures, from 1979, are built from nothing but a hash function, and still underpin modern hash-based signatures.',
  ]),
  ...F('body', [
    'Paul Ekman\'s seven universal expressions: happiness, sadness, fear, anger, surprise, disgust and contempt.',
    'Microexpressions flash across the face in under half a second.',
    'Contempt is the only universal expression that\'s one-sided: one lip corner pulled up.',
    'A real (Duchenne) smile uses the muscles around the eyes, not just the mouth.',
    'Myth: crossed arms always mean defensive. They can mean cold or comfortable. Read clusters and changes from baseline.',
    'Myth: liars avoid eye contact. Studies find they don\'t reliably, and some hold it longer on purpose.',
    'Pupils widen with interest and mental effort, not just with low light.',
    'The "7% words, 38% voice, 55% body" rule is misquoted: Mehrabian only tested feelings in mixed messages.',
    'Feet often point where a person wants to go; a turned-away foot can mean they\'re ready to leave.',
    'Darwin wrote "The Expression of the Emotions in Man and Animals" in 1872, a century before microexpression research.',
    'In the 1960s Ekman showed photos to the Fore people of Papua New Guinea, who read the basic expressions the same way.',
    'Ekman and Friesen\'s FACS (1978) codes every visible face movement as numbered "action units".',
    'Surprise is the briefest emotion: it rarely lasts more than a second before turning into another one.',
    ['Fear or surprise?', 'Both raise the brows and widen the eyes, but in fear the brows also pull together and the lips stretch back.'],
    'Disgust wrinkles the nose and raises the upper lip.',
    'Anger: brows lowered and drawn together, a hard stare, lips pressed tight or squared.',
    'Sadness pulls the inner corners of the eyebrows up, which few people can do on purpose.',
    'Fake smiles tend to switch on and off abruptly and are often lopsided.',
    ['What is "leakage"?', 'An emotion slipping out while someone tries to hide it. Microexpressions are one kind.'],
    'Always get a baseline first: how does this person act when relaxed? Changes from it matter more than any single cue.',
    'Pacifying behaviours (touching the neck or face, rubbing hands) are self-soothing, and they rise under stress.',
    'Covering the base of the neck (the suprasternal notch) often shows feeling threatened or insecure.',
    'Steepling (fingertips touching) is usually read as confidence.',
    'Mirroring: people in rapport often copy each other\'s posture without noticing (the "chameleon effect").',
    'Edward Hall\'s personal space zones (1966): intimate, personal (about 0.5–1.2 m), social, and public.',
    'People spot lies only about 54% of the time on average, barely better than a coin flip.',
    'Turning your torso away from someone ("ventral denial") often signals dislike or disagreement.',
    'In Bulgaria a nod can mean "no" and a head shake "yes".',
    'A thumbs-up is rude in some places, including parts of the Middle East and West Africa.',
    'Blink rate tends to go up under stress or heavy thinking.',
  ]),
  ...F('game', [
    'The Prisoner\'s Dilemma was framed at RAND in 1950; Albert Tucker gave it the prison story and the name.',
    'John Nash described his equilibrium in 1950 and shared the 1994 Nobel prize in economics.',
    'In Axelrod\'s 1980 tournaments the simplest strategy won: Tit for Tat.',
    'In the ultimatum game, people often reject offers under about 20–30%, even though saying no leaves them with nothing.',
    ['Strangers must meet in New York with no plan. Where do most pick?', 'Grand Central Station at noon: a Schelling focal point.'],
    'Rock-paper-scissors has no pure-strategy equilibrium: the best plan is a random third each.',
    'In a second-price (Vickrey) auction, bidding your true value is the best strategy.',
    'The 2012 Nobel (Roth and Shapley) was for stable matching, used to match US doctors to hospitals.',
    'The "tragedy of the commons" (Hardin, 1968): shared resources get overused when each person gains from taking more.',
    'Von Neumann and Morgenstern\'s "Theory of Games and Economic Behavior" (1944) launched the field.',
    'Von Neumann\'s minimax theorem (1928): every two-player zero-sum game has a best mixed strategy for each side.',
    ['What is a zero-sum game?', 'One player\'s gain is exactly the other\'s loss, like who wins a chess game.'],
    'A dominant strategy is your best move no matter what anyone else does.',
    'In the Prisoner\'s Dilemma, confessing is dominant for both, yet both would be better off staying silent.',
    'Stag hunt: hunting together pays more but only works if you trust the other person; two equilibria.',
    'Pareto efficient: nobody can be made better off without making someone else worse off.',
    'Backward induction: solve a sequential game from the last move back to the first.',
    'In the centipede game, logic says grab the pot at once, but real players usually cooperate for several rounds.',
    'In the dictator game, many people hand over part of the money even though they could keep all of it.',
    '"Guess 2/3 of the average guess": the equilibrium answer is 0, but most real guesses land well above it.',
    'The winner\'s curse: in auctions for something of unknown value, the winner tends to have overpaid.',
    'Shubik\'s dollar auction (1971): people end up bidding more than $1 to win a $1 bill.',
    'Braess\'s paradox: adding a new road can make traffic slower for everyone.',
    'Studies of pro soccer penalty kicks found kickers and goalies mix their sides close to what game theory predicts.',
    'The folk theorem: in a game repeated forever, cooperation can last if players care enough about the future.',
    'Akerlof\'s "Market for Lemons" (1970): hidden quality can drive good used cars out of the market.',
    'Spence shared the 2001 Nobel for signalling: a costly signal (like a degree) can show what you\'re worth.',
    'Schelling and Aumann shared the 2005 Nobel for using game theory to understand conflict and cooperation.',
    ['What is "cheap talk"?', 'Free, non-binding communication. It only works when interests line up.'],
    'Mutually assured destruction: a sure second strike makes attacking first irrational.',
    'Axelrod\'s lessons from Tit for Tat: be nice, retaliate, forgive, and be clear.',
  ]),
  ...F('study', [
    'Ebbinghaus mapped the forgetting curve in 1885. Spaced reviews, like this app\'s, flatten it.',
    'Testing yourself beats rereading: it\'s called the testing effect.',
    'Mixing topics (interleaving) feels harder but sticks better than one topic at a time.',
    'Sleep helps lock in what you studied that day, which is why the Before-bed review works.',
    'Explaining an idea in your own words is one of the fastest ways to find what you don\'t know yet.',
  ]),
  ...F('general', [
    'Octopuses have three hearts and blue blood.',
    'Bananas are berries. Strawberries aren\'t.',
    'A day on Venus is longer than its year.',
    'Sharks are older than trees.',
    'Wombat poop is cube-shaped.',
    'Oxford University is older than the Aztec Empire.',
    'Cleopatra lived closer in time to the Moon landing than to the building of the Great Pyramid.',
    'Your brain is about 2% of your weight but uses about 20% of your energy.',
    'Flamingos are pink because of pigments in the food they eat.',
    'The Eiffel Tower grows about 15 cm taller in summer heat.',
    ['What is a group of flamingos called?', 'A flamboyance.'],
    ['What is Scotland\'s national animal?', 'The unicorn.'],
    ['Where was Hawaiian pizza invented?', 'Canada (Ontario, 1962).'],
    'Honey doesn\'t spoil: pots found in ancient Egyptian tombs were still edible.',
  ]),
]

/** Which fact topics fit the courses in the feed (from their names). Study + general always fit. */
export function topicsFor(courseNames: string[]): Set<FactTopic> {
  const t = new Set<FactTopic>(['study', 'general'])
  for (const n of courseNames.map((s) => s.toLowerCase())) {
    if (/nasm|cpt|fitness|trainer|anatomy|kinesi|exercise/.test(n)) ['fitness', 'nutrition'].forEach((x) => t.add(x as FactTopic))
    if (/cysa|security|comptia|cyber|network|crypt|quantum/.test(n)) t.add('cyber')
    if (/body|micro|expression|language/.test(n)) t.add('body')
    if (/game theory|strategy/.test(n)) t.add('game')
  }
  return t
}

const SEEN_KEY = 'study-cards:facts-seen'
function seen(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')
  } catch {
    return []
  }
}

/** A fact to show next: course topics 3× as likely as general ones, unseen ones first. */
export function nextFact(topics: Set<FactTopic>, rnd = Math.random, seenIds = seen()): Fact {
  const fits = FACTS.filter((f) => topics.has(f.topic))
  const fresh = fits.filter((f) => !seenIds.includes(f.id))
  const from = fresh.length ? fresh : fits
  const ws = from.map((f) => (f.topic === 'general' || f.topic === 'study' ? 1 : 3))
  let r = rnd() * ws.reduce((a, b) => a + b, 0)
  for (let i = 0; i < from.length; i++) if ((r -= ws[i]) <= 0) return from[i]
  return from[from.length - 1]
}

export function markFactSeen(id: string) {
  try {
    const s = seen().filter((x) => x !== id)
    s.push(id)
    // Once everything has been seen, the oldest drop off first.
    localStorage.setItem(SEEN_KEY, JSON.stringify(s.slice(-Math.floor(FACTS.length * 0.8))))
  } catch {
    /* fine */
  }
}
