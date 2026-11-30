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
    if (/cysa|security|comptia|cyber|network/.test(n)) t.add('cyber')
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
