// Sound effects synthesized with WebAudio – no audio files, no licenses.
// Browsers (especially on mobile) only allow sound after a user gesture, so
// `unlockAudio()` is called from the first pointer press.

export const MUTE_KEY = 'viking-loot-muted'
let ctx: AudioContext | null = null
let master: GainNode | null = null
let muted = (() => { try { return localStorage.getItem(MUTE_KEY) === '1' } catch { return false } })()

export const isMuted = () => muted
export function setMuted(m: boolean) {
  muted = m
  try { localStorage.setItem(MUTE_KEY, m ? '1' : '0') } catch { /* private mode */ }
}

/** The shared AudioContext, created on first use. Ignores the effects mute (music has its own switch). */
function context(): AudioContext | null {
  if (!ctx) {
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      ctx = new AC()
      master = ctx.createGain()
      master.gain.value = 0.6
      master.connect(ctx.destination)
    } catch { return null }
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function audio(): AudioContext | null {
  return muted ? null : context()
}

export function unlockAudio() {
  context()
  startMusic()
}

// ---------------------------------------------------------------- music
// Short, original loops – one theme per world, one for bosses and one for the events (0.7).
// Each is 32 quarter notes (8 bars) of lead + bass + a little percussion, synthesized with
// WebAudio and scheduled slightly ahead so it stays in time. A new theme crossfades in.
export const MUSIC_KEY = 'viking-loot-music'
let musicOn = (() => { try { return localStorage.getItem(MUSIC_KEY) !== '0' } catch { return true } })()
let musicGain: GainNode | null = null
let musicTimer: ReturnType<typeof setTimeout> | undefined
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)

export type ThemeId = 'coast' | 'fjords' | 'ice' | 'muspelheim' | 'asgard' | 'niflheim' | 'jotunheim' | 'svartalfheim' | 'boss' | 'event'
type Perc = 'shaker' | 'drum' | 'bell' | 'timpani' | 'none'
export type Theme = {
  bpm: number
  /** MIDI numbers, 0 = rest. One entry per quarter note, 8 bars. */
  melody: number[]
  /** One root per bar. */
  bass: number[]
  lead: OscillatorType
  leadVol?: number
  /** Lowpass on the lead (for the harsher waves). */
  lowpass?: number
  /** A second voice this many semitones under the lead. */
  harmony?: number
  /** Notes held longer – a slow, airy feel. */
  legato?: boolean
  perc: Perc
}

export const THEMES: Record<ThemeId, Theme> = {
  // Kusten: the old shanty in D minor (Dm Gm C A Dm Bb A Dm)
  coast: {
    bpm: 104, lead: 'triangle', perc: 'shaker',
    melody: [62, 0, 65, 69, 67, 65, 64, 62, 60, 0, 64, 67, 69, 67, 65, 64, 62, 0, 65, 69, 70, 69, 67, 65, 64, 67, 65, 64, 62, 0, 0, 0],
    bass: [38, 43, 36, 45, 38, 46, 45, 38],
  },
  // Fjordarna: a calm flute over A minor (Am G F G Am F G Am)
  fjords: {
    bpm: 92, lead: 'sine', leadVol: 0.6, perc: 'shaker', legato: true,
    melody: [69, 0, 72, 76, 74, 72, 71, 0, 67, 69, 71, 72, 71, 0, 69, 0, 69, 0, 72, 76, 79, 77, 76, 74, 72, 71, 69, 67, 69, 0, 0, 0],
    bass: [45, 43, 41, 43, 45, 41, 43, 45],
  },
  // Isriket: high, bell-like notes in E minor (Em C D B Em C B Em)
  ice: {
    bpm: 84, lead: 'sine', leadVol: 0.45, perc: 'bell', legato: true,
    melody: [76, 0, 79, 0, 83, 0, 81, 79, 78, 0, 74, 0, 76, 0, 0, 0, 76, 0, 79, 83, 84, 83, 81, 79, 78, 79, 81, 78, 76, 0, 0, 0],
    bass: [40, 36, 38, 35, 40, 36, 35, 40],
  },
  // Muspelheim: a hammering D phrygian with drums (Dm Eb Dm Eb Gm Eb Dm Dm)
  muspelheim: {
    bpm: 116, lead: 'sawtooth', leadVol: 0.32, lowpass: 1300, perc: 'drum',
    melody: [62, 62, 63, 62, 65, 63, 62, 0, 62, 62, 63, 65, 67, 65, 63, 0, 69, 69, 70, 69, 67, 65, 63, 65, 62, 63, 65, 63, 62, 0, 62, 0],
    bass: [38, 39, 38, 39, 43, 39, 38, 38],
  },
  // Asgård: a bright, stately D major with a second voice and timpani (D G D A G D A D)
  asgard: {
    bpm: 96, lead: 'triangle', harmony: 5, perc: 'timpani',
    melody: [74, 0, 78, 81, 79, 78, 76, 0, 74, 76, 78, 79, 81, 0, 0, 0, 83, 81, 79, 78, 76, 78, 79, 76, 74, 73, 76, 73, 74, 0, 0, 0],
    bass: [38, 43, 38, 45, 43, 38, 45, 38],
  },
  // Niflheim (fas 4): slow and ghostly in B minor (Bm G Em F# Bm G F# Bm)
  niflheim: {
    bpm: 72, lead: 'sine', leadVol: 0.5, perc: 'none', legato: true, harmony: 12,
    melody: [71, 0, 0, 74, 73, 0, 71, 0, 69, 0, 0, 71, 67, 0, 0, 0, 71, 0, 74, 78, 76, 0, 74, 73, 71, 0, 69, 73, 71, 0, 0, 0],
    bass: [47, 43, 40, 42, 47, 43, 42, 47],
  },
  // Jotunheim (0.8): heavy giant steps in G minor, low brass over timpani (Gm Gm Eb F Gm Cm D Gm)
  jotunheim: {
    bpm: 80, lead: 'sawtooth', leadVol: 0.3, lowpass: 900, harmony: 7, perc: 'timpani',
    melody: [55, 0, 58, 0, 62, 0, 60, 58, 55, 0, 58, 60, 62, 0, 0, 0, 63, 62, 60, 58, 60, 0, 65, 0, 67, 65, 62, 60, 62, 58, 55, 0],
    bass: [43, 43, 39, 41, 43, 36, 38, 43],
  },
  // Svartalfheim (0.9): hammers on anvils in E harmonic minor, a gritty lead over ringing bells (Em Am B Em Em C B Em)
  svartalfheim: {
    bpm: 100, lead: 'square', leadVol: 0.26, lowpass: 1100, harmony: 12, perc: 'bell',
    melody: [64, 0, 67, 64, 69, 0, 72, 69, 71, 0, 75, 71, 76, 0, 0, 0, 76, 75, 72, 71, 72, 0, 69, 67, 66, 0, 63, 66, 64, 0, 0, 0],
    bass: [40, 45, 47, 40, 40, 36, 35, 40],
  },
  // Bosses: fast and driving in C minor (Cm Cm Fm G Ab Fm G Cm)
  boss: {
    bpm: 132, lead: 'square', leadVol: 0.28, lowpass: 1500, perc: 'drum',
    melody: [72, 72, 75, 72, 79, 77, 75, 74, 72, 72, 75, 77, 79, 0, 79, 0, 80, 79, 77, 75, 74, 75, 77, 74, 72, 71, 72, 74, 72, 0, 72, 0],
    bass: [36, 36, 41, 43, 44, 41, 43, 36],
  },
  // Events: a merry dance in G major (G C C G G C D G)
  event: {
    bpm: 112, lead: 'triangle', perc: 'shaker',
    melody: [67, 71, 74, 71, 72, 76, 74, 0, 72, 74, 76, 72, 74, 0, 71, 0, 67, 71, 74, 71, 72, 76, 74, 72, 71, 69, 66, 69, 67, 0, 0, 0],
    bass: [43, 48, 48, 43, 43, 48, 50, 43],
  },
}
/** The theme of each world (Kusten … Svartalfheim). */
export const WORLD_THEMES: ThemeId[] = ['coast', 'fjords', 'ice', 'muspelheim', 'asgard', 'niflheim', 'jotunheim', 'svartalfheim']

/** A theme being played; the old one keeps playing while it fades out. */
type Player = { id: ThemeId; gain: GainNode; step: number; nextBeat: number; until?: number }
let players: Player[] = []
let wanted: ThemeId = 'coast'
const FADE = 1.6

export const isMusicOn = () => musicOn
export function setMusicOn(on: boolean) {
  musicOn = on
  try { localStorage.setItem(MUSIC_KEY, on ? '1' : '0') } catch { /* private mode */ }
  if (on) startMusic(); else stopMusic()
}
/** The theme that plays (or will play when the music starts). */
export const musicTheme = () => wanted

function voice(c: AudioContext, dest: AudioNode, freq: number, t: number, dur: number, type: OscillatorType, vol: number, lowpass?: number) {
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  let node: AudioNode = o
  if (lowpass) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass; o.connect(f); node = f }
  node.connect(g).connect(dest)
  o.start(t); o.stop(t + dur + 0.05)
}

function hiss(c: AudioContext, dest: AudioNode, t: number, dur: number, freq: number, vol: number) {
  const len = Math.ceil(c.sampleRate * dur)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let k = 0; k < len; k++) d[k] = (Math.random() * 2 - 1) * (1 - k / len)
  const src = c.createBufferSource()
  src.buffer = buf
  const hp = c.createBiquadFilter()
  hp.type = 'highpass'; hp.frequency.value = freq
  const g = c.createGain()
  g.gain.value = vol
  src.connect(hp).connect(g).connect(dest)
  src.start(t)
}

/** A low thump: a sine that drops fast (drum) or slowly (timpani). */
function thump(c: AudioContext, dest: AudioNode, t: number, from: number, to: number, dur: number, vol: number) {
  const o = c.createOscillator()
  const g = c.createGain()
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(dest)
  o.start(t); o.stop(t + dur + 0.05)
}

function playStep(c: AudioContext, dest: AudioNode, th: Theme, i: number, t: number) {
  const beat = 60 / th.bpm
  const m = th.melody[i]
  if (m) {
    const nextRest = !th.melody[(i + 1) % th.melody.length]
    const dur = beat * (th.legato ? (nextRest ? 2.6 : 1.3) : nextRest ? 1.8 : 0.9)
    const vol = th.leadVol ?? 0.5
    voice(c, dest, hz(m), t, dur, th.lead, vol, th.lowpass)
    if (th.harmony) voice(c, dest, hz(m - th.harmony), t, dur, th.lead, vol * 0.45, th.lowpass)
  }
  if (i % 4 === 0 || i % 4 === 2) voice(c, dest, hz(th.bass[Math.floor(i / 4)]), t, beat * (th.legato ? 2.2 : 1.6), 'sine', 0.7)
  switch (th.perc) {
    case 'shaker': hiss(c, dest, t + beat / 2, 0.05, 5000, 0.18); break
    case 'drum':
      if (i % 2 === 0) thump(c, dest, t, 130, 45, 0.22, 0.9)
      hiss(c, dest, t + beat / 2, 0.04, 6000, 0.14)
      break
    case 'bell':
      if (i % 8 === 4 && m) voice(c, dest, hz(m + 24), t + beat / 2, beat * 2, 'sine', 0.12)
      break
    case 'timpani': if (i % 8 === 0) thump(c, dest, t, 98, 70, 0.9, 0.8); break
    case 'none': break
  }
}

function schedule() {
  const c = ctx
  if (!c || !musicGain) return
  for (const p of players) {
    const th = THEMES[p.id]
    // After the tab was asleep, skip ahead instead of playing a burst of late notes.
    if (p.nextBeat < c.currentTime - 0.1) p.nextBeat = c.currentTime + 0.05
    while (p.nextBeat < c.currentTime + 0.25 && (p.until === undefined || p.nextBeat < p.until)) {
      playStep(c, p.gain, th, p.step, p.nextBeat)
      p.nextBeat += 60 / th.bpm
      p.step = (p.step + 1) % th.melody.length
    }
  }
  // drop the themes that have faded out
  const gone = players.filter(p => p.until !== undefined && p.until + 0.5 < c.currentTime)
  gone.forEach(p => p.gain.disconnect())
  players = players.filter(p => !gone.includes(p))
  musicTimer = setTimeout(schedule, 60)
}

function addPlayer(c: AudioContext, id: ThemeId, fadeIn: boolean) {
  const gain = c.createGain()
  gain.connect(musicGain!)
  const now = c.currentTime
  if (fadeIn) { gain.gain.setValueAtTime(0.0001, now); gain.gain.exponentialRampToValueAtTime(1, now + FADE) }
  players.push({ id, gain, step: 0, nextBeat: now + (fadeIn ? 0.3 : 0.1) })
}

/** Change to a world's, the bosses' or the events' theme; the old one fades out over 1.6 s. */
export function setMusicTheme(id: ThemeId) {
  if (id === wanted) return
  wanted = id
  const c = ctx
  if (!c || !musicGain || musicTimer === undefined) return // the music starts with this theme
  const now = c.currentTime
  for (const p of players) {
    if (p.until !== undefined) continue
    p.gain.gain.cancelScheduledValues(now)
    p.gain.gain.setValueAtTime(Math.max(p.gain.gain.value, 0.0001), now)
    p.gain.gain.exponentialRampToValueAtTime(0.0001, now + FADE)
    p.until = now + FADE
  }
  addPlayer(c, id, true)
}

export function startMusic() {
  if (!musicOn || musicTimer !== undefined) return
  if (typeof document !== 'undefined' && document.hidden) return
  const c = context()
  if (!c || !master) return
  if (!musicGain) {
    musicGain = c.createGain()
    musicGain.gain.value = 0.09
    musicGain.connect(master)
  }
  players.forEach(p => p.gain.disconnect())
  players = []
  addPlayer(c, wanted, false)
  schedule()
}

export function stopMusic() {
  if (musicTimer !== undefined) clearTimeout(musicTimer)
  musicTimer = undefined
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopMusic(); else if (ctx) startMusic() })
}

type ToneOpts = { type?: OscillatorType; vol?: number; at?: number; slide?: number; lowpass?: number; attack?: number }

function tone(freq: number, dur: number, o: ToneOpts = {}) {
  const c = audio()
  if (!c || !master) return
  const t = c.currentTime + (o.at ?? 0)
  const osc = c.createOscillator()
  const g = c.createGain()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(freq, t)
  if (o.slide) osc.frequency.exponentialRampToValueAtTime(o.slide, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(o.vol ?? 0.15, t + (o.attack ?? 0.008))
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  let node: AudioNode = osc
  if (o.lowpass) {
    const f = c.createBiquadFilter()
    f.type = 'lowpass'; f.frequency.value = o.lowpass
    osc.connect(f); node = f
  }
  node.connect(g).connect(master)
  osc.start(t); osc.stop(t + dur + 0.05)
}

function noise(dur: number, freq: number, vol: number, at = 0) {
  const c = audio()
  if (!c || !master) return
  const t = c.currentTime + at
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length)
  const src = c.createBufferSource()
  src.buffer = buf
  const f = c.createBiquadFilter()
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2
  const g = c.createGain()
  g.gain.value = vol
  src.connect(f).connect(g).connect(master)
  src.start(t)
}

export const sfx = {
  /** Short war-horn blast when a viking is sent out. */
  dispatch() {
    tone(147, 0.32, { type: 'sawtooth', vol: 0.09, slide: 165, lowpass: 900, attack: 0.04 })
    tone(220, 0.3, { type: 'sawtooth', vol: 0.05, slide: 247, lowpass: 1100, attack: 0.04 })
  },
  /** Axe hitting wood. */
  chop() {
    noise(0.09, 1600, 0.5)
    tone(170, 0.09, { type: 'square', vol: 0.06, slide: 70, lowpass: 600 })
  },
  /** Coin pling when the loot is taken. */
  coin() {
    tone(1319, 0.1, { type: 'triangle', vol: 0.12 })
    tone(1976, 0.22, { type: 'triangle', vol: 0.1, at: 0.07 })
  },
  /** A viking sits down to wait on the ship. */
  wait() {
    tone(392, 0.16, { type: 'triangle', vol: 0.1 })
    tone(294, 0.26, { type: 'triangle', vol: 0.1, at: 0.12 })
  },
  /** The last seat is taken. */
  overflow() {
    tone(110, 0.5, { type: 'sawtooth', vol: 0.12, slide: 55, lowpass: 500 })
    noise(0.3, 300, 0.4)
  },
  win() {
    ;[523, 659, 784, 1047].forEach((f, i) => tone(f, i === 3 ? 0.6 : 0.18, { type: 'triangle', vol: 0.13, at: i * 0.11 }))
    tone(1568, 0.5, { type: 'sine', vol: 0.05, at: 0.33 })
  },
  lose() {
    ;[392, 330, 262].forEach((f, i) => tone(f, i === 2 ? 0.6 : 0.22, { type: 'triangle', vol: 0.11, at: i * 0.2 }))
  },
  /** A stone crumbles. */
  crumble() {
    noise(0.35, 420, 0.55)
    tone(90, 0.3, { type: 'sine', vol: 0.12, slide: 50 })
  },
  /** Hidden loot shows its colour. */
  reveal() {
    ;[880, 1109, 1319].forEach((f, i) => tone(f, 0.14, { type: 'sine', vol: 0.07, at: i * 0.05 }))
  },
  click() { tone(880, 0.05, { type: 'square', vol: 0.03, lowpass: 2500 }) },
  /** A padlock springs open. */
  unlock() {
    tone(1568, 0.05, { type: 'square', vol: 0.05, lowpass: 3000 })
    tone(988, 0.08, { type: 'square', vol: 0.05, lowpass: 2500, at: 0.06 })
    ;[1319, 1760].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.08, at: 0.14 + i * 0.07 }))
  },
  /** Ice cracks and melts away. */
  thaw() {
    noise(0.12, 3200, 0.35)
    noise(0.25, 1800, 0.25, 0.08)
    ;[2093, 1568, 1319].forEach((f, i) => tone(f, 0.12, { type: 'sine', vol: 0.05, at: 0.05 + i * 0.06 }))
  },
  /** The ice melts a little (one move closer to thawing). */
  drip() { tone(1760, 0.08, { type: 'sine', vol: 0.05, slide: 1200 }) },
  /** A powder keg goes off. */
  explode() {
    noise(0.5, 180, 0.9)
    noise(0.25, 900, 0.4, 0.02)
    tone(70, 0.5, { type: 'sine', vol: 0.2, slide: 35 })
  },
  /** The tide washes over a pile. */
  wave() {
    noise(0.7, 600, 0.35)
    noise(0.5, 1400, 0.15, 0.15)
  },
  /** A cage opens and the prisoner runs free. */
  free() {
    ;[523, 659, 784].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.09, at: i * 0.08 }))
    noise(0.08, 2600, 0.2)
  },
  /** The raven caws. */
  raven() {
    tone(620, 0.16, { type: 'sawtooth', vol: 0.06, slide: 380, lowpass: 1800 })
    tone(560, 0.2, { type: 'sawtooth', vol: 0.06, slide: 320, lowpass: 1800, at: 0.22 })
  },
  /** A boss roars (when a raid starts and when it is lost). */
  bossRoar() {
    tone(110, 0.7, { type: 'sawtooth', vol: 0.12, slide: 70, lowpass: 700, attack: 0.08 })
    tone(165, 0.6, { type: 'sawtooth', vol: 0.06, slide: 90, lowpass: 900, attack: 0.08, at: 0.05 })
    noise(0.5, 300, 0.25, 0.05)
  },
  /** The boss flinches as its loot is taken. */
  bossHit() {
    tone(220, 0.14, { type: 'square', vol: 0.05, slide: 140, lowpass: 1200 })
  },
  /** The boss is beaten and sinks into the sea. */
  bossDefeat() {
    tone(196, 0.9, { type: 'sawtooth', vol: 0.09, slide: 55, lowpass: 800 })
    noise(0.9, 500, 0.35, 0.3)
  },
  /** The valkyrie swoops down: a rising whoosh and two bright notes (0.6). */
  valkyrie() {
    noise(0.35, 1400, 0.12)
    tone(784, 0.18, { type: 'triangle', vol: 0.07, at: 0.12 })
    tone(1175, 0.28, { type: 'triangle', vol: 0.06, at: 0.24 })
  },
  /** Valhalla's gate opens: a bright chord (0.6). */
  gate() {
    ;[523, 784, 1047, 1319].forEach((f, i) => tone(f, 0.4, { type: 'sine', vol: 0.06, at: i * 0.06 }))
  },
  /** Asgård's gold is taken: a richer jingle of coins (0.7). */
  gold() {
    ;[1568, 1976, 2349, 2637].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.08, at: i * 0.045 }))
    noise(0.12, 5200, 0.12, 0.02)
  },
  /** A house is broken open but still stands: a heavy wooden thud (0.7). */
  thud() {
    noise(0.14, 700, 0.55)
    tone(110, 0.16, { type: 'sine', vol: 0.14, slide: 60 })
  },
  /** Ylva takes the colour of the first loot she touches: a rising shimmer (0.7). */
  shimmer() {
    ;[988, 1319, 1661, 1976].forEach((f, i) => tone(f, 0.2, { type: 'sine', vol: 0.05, at: i * 0.04 }))
  },
  /** Three stars: a bright little chime after the win jingle (0.7). */
  perfect() {
    ;[1568, 2093, 2637].forEach((f, i) => tone(f, 0.35, { type: 'sine', vol: 0.06, at: 0.15 + i * 0.12 }))
  },
  /** A world is conquered: a horn call and a big chord (0.7). */
  conquer() {
    tone(196, 0.5, { type: 'sawtooth', vol: 0.08, slide: 220, lowpass: 1000, attack: 0.06 })
    tone(294, 0.5, { type: 'sawtooth', vol: 0.05, slide: 330, lowpass: 1200, attack: 0.06 })
    ;[392, 494, 587, 784].forEach(f => tone(f, 1.1, { type: 'triangle', vol: 0.06, at: 0.45, attack: 0.03 }))
  },
  /** Skattkistan opens (0.7): a creaking lid, then a bright jingle of coins and a chord. */
  chest() {
    tone(140, 0.4, { type: 'sawtooth', vol: 0.05, slide: 220, lowpass: 700, attack: 0.05 })
    ;[1319, 1568, 1976, 2349, 2637].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.07, at: 0.35 + i * 0.06 }))
    ;[523, 659, 784, 1047].forEach(f => tone(f, 0.9, { type: 'triangle', vol: 0.05, at: 0.7, attack: 0.03 }))
  },
  /** Danny Dingus swaps treasures: a rising and a falling whistle that cross, and a boing (0.7). */
  swap() {
    tone(520, 0.5, { type: 'triangle', vol: 0.07, slide: 1040 })
    tone(1040, 0.5, { type: 'triangle', vol: 0.06, slide: 520 })
    tone(180, 0.25, { type: 'sine', vol: 0.12, slide: 320, at: 0.5 })
  },
  /** The avalanche (0.8): a deep rumble and snow hissing down the slope. */
  avalanche() {
    tone(55, 0.9, { type: 'sine', vol: 0.18, slide: 38, attack: 0.08 })
    noise(1.0, 300, 0.5)
    noise(0.8, 2400, 0.16, 0.25)
  },
  /** The giant lifts a treasure and sets it down: a grunt and a heavy landing (0.8). */
  giant() {
    tone(82, 0.3, { type: 'sawtooth', vol: 0.08, slide: 62, lowpass: 400 })
    noise(0.2, 300, 0.6, 0.45)
    tone(60, 0.35, { type: 'sine', vol: 0.18, slide: 40, at: 0.45 })
  },
  /** The mine cart rolls on its rails (0.9): a clatter of wheels and a squeal. */
  cart() {
    for (let k = 0; k < 4; k++) noise(0.06, 1800, 0.12, k * 0.11)
    tone(1400, 0.25, { type: 'sawtooth', vol: 0.025, slide: 1100, lowpass: 3000, at: 0.1 })
    tone(70, 0.5, { type: 'sine', vol: 0.08, slide: 60 })
  },
  /** A cave-in (0.9): a crack, then rock tumbling down. */
  cavein() {
    noise(0.08, 4000, 0.25)
    tone(90, 0.6, { type: 'sine', vol: 0.18, slide: 45, at: 0.05 })
    noise(0.7, 500, 0.45, 0.1)
  },
  /** The ship sails into a newly opened world on the map: wind and a horn (0.7). */
  sail() {
    noise(0.8, 900, 0.18)
    tone(220, 0.6, { type: 'sawtooth', vol: 0.05, slide: 247, lowpass: 900, attack: 0.1, at: 0.3 })
  },
  /** The scout looks over the island. */
  scout() {
    tone(659, 0.25, { type: 'triangle', vol: 0.08 })
    tone(988, 0.35, { type: 'triangle', vol: 0.07, at: 0.18 })
  },
}
