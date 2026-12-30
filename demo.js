// The demo keeps the app's rules: choices come from the same list, wrong answers come back, accents are forgiven.
(() => {
const APP = 'https://fox-glot.netlify.app/'
const SAMPLES = [
  { name: 'Top French words', locale: 'fr-FR', text: 'être, to be\navoir, to have\npas, not\nvous, you\naller, to go' },
  { name: 'Café in Madrid', locale: 'es-ES', text: 'la cuenta, the bill\nuna mesa, a table\nsin gluten, gluten-free\npara llevar, to take away\nestá rico, it’s tasty' },
  { name: 'Flat in Berlin', locale: 'de-DE', text: 'die Miete, the rent\nder Schlüssel, the key\ndie Kaution, the deposit\nder Vertrag, the contract\nder Nachbar, the neighbour' },
  { name: 'Trains in Tokyo', locale: 'ja-JP', text: '駅, station\n切符, ticket\n出口, exit\n地下鉄, underground\n電車, train' },
]
const LOCALES = ['ar-SA', 'zh-CN', 'zh-HK', 'nl-NL', 'en-GB', 'fr-FR', 'de-DE', 'el-GR', 'hi-IN', 'it-IT', 'ja-JP', 'ko-KR', 'pl-PL', 'pt-BR', 'pt-PT', 'ru-RU', 'es-ES', 'es-MX', 'sv-SE', 'tr-TR', 'uk-UA', 'vi-VN', 'cy-GB']
const MIN = 4, MAX = 6

const $ = (s) => document.querySelector(s)
/** el('p', {class: 'x'}, 'text', child): everything the visitor typed goes in as text, never as HTML. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) k.startsWith('on') ? (node[k] = v) : v !== undefined && node.setAttribute(k, v)
  node.append(...children)
  return node
}
const icon = (d, size, stroke) => {
  const t = document.createElement('template')
  t.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" ${stroke ? 'fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"' : ''}><path d="${d}"/></svg>`
  return t.content.firstChild
}
const SPEAKER = 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5ZM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11'
const HEART = 'M12 21C5 15.5 2.5 12.300 2.500 8.700 2.500 5.900 4.700 4 7.200 4 9.200 4 11 5.200 12 7c1-1.800 2.800-3 4.800-3 2.500 0 4.700 1.900 4.700 4.700 0 3.600-2.500 6.800-9.500 12.300Z'
const shuffle = (list) => {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

// --- Voice

const synth = window.speechSynthesis
synth?.getVoices() // some browsers only load voices after the first request
const spoken = (l) => (/^(yue|zh.*-(hk|mo))\b/i.test(l.replace('_', '-')) ? 'yue' : l.toLowerCase().split(/[-_]/)[0])
const findVoice = (locale) => {
  const all = synth?.getVoices() ?? []
  return all.find((v) => v.lang.replace('_', '-') === locale) ?? all.find((v) => spoken(v.lang) === spoken(locale))
}
function say(text, locale) {
  if (!synth || !locale) return
  // Chrome fills the voice list late. Say the word when it arrives.
  synth.onvoiceschanged = synth.getVoices().length ? null : () => { synth.onvoiceschanged = null; say(text, locale) }
  const voice = findVoice(locale)
  if (!voice) return
  const u = new SpeechSynthesisUtterance(text)
  u.voice = voice; u.lang = voice.lang; u.rate = 0.85
  synth.cancel()
  synth.speak(u)
}

// --- The list

const sheet = $('#sheet'), panel = $('#lesson'), pim = $('.stage .pim'), box = $('#words'), problem = $('#problem'), picker = $('#locale')
const names = new Intl.DisplayNames(['en'], { type: 'language' })
picker.append(...LOCALES.map((l) => ({ l, n: names.of(l) })).sort((a, b) => a.n.localeCompare(b.n)).map(({ l, n }) => el('option', { value: l }, n)), el('option', { value: '' }, 'Another language, no sound'))

const chips = [...SAMPLES, { name: 'My own words', text: '' }].map((s) => el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => fill(s) }, s.name))
$('#samples').append(...chips)
const press = (name) => chips.forEach((c) => c.setAttribute('aria-pressed', String(c.textContent === name)))
function fill(s) {
  box.value = s.text
  if (s.locale) picker.value = s.locale
  else box.focus()
  press(s.name)
  complain('')
}
function complain(text) {
  problem.textContent = text
  box.setAttribute('aria-invalid', String(!!text))
}
box.addEventListener('input', () => { press('My own words'); complain('') })

/** Throws a message the visitor can act on. */
function read(text) {
  const words = [], seen = new Set()
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return
    const at = line.search(/[,،，、;؛\t]/)
    const word = (at < 0 ? line : line.slice(0, at)).trim(), meaning = at < 0 ? '' : line.slice(at + 1).trim()
    if (!word || !meaning) throw new Error(`Line ${i + 1} needs a word, a comma and its translation, such as “hola, hello”.`)
    if (seen.has(word)) throw new Error(`“${word}” is in the list twice. Remove one of them.`)
    seen.add(word)
    words.push({ word, meaning })
  })
  const meanings = new Set(words.map((w) => w.meaning.toLowerCase())).size
  if (words.length < MIN) throw new Error(`Add ${MIN - words.length} more. Pim needs at least ${MIN} words to make a lesson.`)
  if (meanings < MIN) throw new Error(`Use at least ${MIN} different translations, so there are wrong answers to choose from.`)
  return words
}

// --- The lesson

const plain = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase().replace(/ß/g, 'ss').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
const exact = (t) => t.normalize('NFC').toLowerCase().replace(/’/g, "'").trim().replace(/\s+/g, ' ')
let run

function start(words, locale) {
  const chosen = words.slice(0, MAX)
  const latin = chosen.every((w) => /^[\p{Script=Latin}\p{M}\p{P}\p{Zs}\p{N}]+$/u.test(w.word))
  const hears = !!findVoice(locale)
  const first = shuffle(chosen).map((w, i) => ({ w, type: hears && i % 3 === 1 ? 'listen' : 'meaning' }))
  const second = shuffle(chosen).slice(0, 3).map((w, i) => ({ w, type: latin && i === 2 ? 'type' : 'word' }))
  const steps = [...first, ...second]
  run = { words, chosen, locale, steps, at: 0, total: steps.length, right: 0, hearts: 5, missed: new Set() }
}

function options(w, key) {
  const picked = [w]
  for (const c of shuffle(run.words)) {
    if (picked.length === 4) break
    if (picked.every((p) => p.word.toLowerCase() !== c.word.toLowerCase() && p.meaning.toLowerCase() !== c.meaning.toLowerCase())) picked.push(c)
  }
  return shuffle(picked).map((c) => ({ text: c[key], right: c === w }))
}

const foreign = (text, tag = 'span') => el(tag, { lang: run.locale || undefined, dir: 'auto' }, text)
const speaker = (w) => el('button', { type: 'button', class: 'play', 'aria-label': 'Play the word', onclick: () => say(w.word, run.locale) }, icon(SPEAKER, 30, true))

function show() {
  const { w, type } = run.steps[run.at]
  const hears = !!findVoice(run.locale)
  const title = { meaning: 'What does this mean?', listen: 'Which word do you hear?', word: 'Which word is it?', type: 'Type the word' }[type]
  const hearts = el('span', { class: 'hearts', role: 'img', 'aria-label': `${run.hearts} hearts left` }, icon(HEART, 24), String(run.hearts))
  const asked = el('div', { class: 'asked' }, ...(type === 'listen' ? [speaker(w), el('button', { type: 'button', class: 'quiet', onclick: () => { if (done) return; run.steps[run.at] = { w, type: 'meaning' }; show() } }, 'Can’t listen now')] : type === 'meaning' ? [...(hears ? [speaker(w)] : []), foreign(w.word)] : [el('span', { dir: 'auto' }, w.meaning)]))
  if (type !== 'listen') asked.lastChild.id = 'asked'
  const after = el('div', { class: 'after', role: 'status' })
  const bar = el('progress', { max: run.total, value: run.right, 'aria-label': 'Lesson progress' })
  // Focus lands on the heading or the answer box, so its name has to carry the question too.
  const task = type === 'listen' ? 'task' : 'task asked'
  const heading = el('h2', { id: 'task', tabindex: '-1', 'aria-labelledby': task }, title)
  let done = false

  function grade(ok, spelling) {
    if (done) return
    done = true
    pim.dataset.mood = ok ? 'cheer' : 'comfort'
    if (ok) bar.value = ++run.right
    else {
      run.missed.add(w)
      run.steps.push(run.steps[run.at])
      run.hearts = Math.max(0, run.hearts - 1)
      hearts.lastChild.textContent = String(run.hearts)
      hearts.setAttribute('aria-label', `${run.hearts} hearts left`)
    }
    if (type !== 'listen') say(w.word, run.locale)
    const next = el('button', { type: 'button', class: 'primary', onclick: advance }, 'Continue')
    after.append(
      el('p', {}, el('b', { class: ok ? 'ok' : 'no' }, ok ? (spelling ? 'Right, but watch the spelling. ' : 'Right! ') : 'Not quite. '), foreign(w.word, 'b'), ' means ', el('span', { dir: 'auto' }, w.meaning), ok ? '.' : '. It will come back in a moment.'), next)
    next.focus({ preventScroll: true })
    next.scrollIntoView({ block: 'nearest' })
  }

  let answer
  if (type === 'type') {
    const input = el('input', { class: 'typed', lang: run.locale || undefined, 'aria-labelledby': task, enterkeyhint: 'done', placeholder: 'Accents are optional', autocapitalize: 'none', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false' })
    const check = el('button', { class: 'primary' }, 'Check')
    answer = el('form', { class: 'type', onsubmit: (e) => {
      e.preventDefault()
      if (!input.value.trim()) return input.focus()
      input.readOnly = true
      check.remove()
      const other = run.words.some((x) => x !== w && exact(x.word) === exact(input.value))
      const same = exact(input.value) === exact(w.word)
      grade(same || (!other && !!plain(w.word) && plain(input.value) === plain(w.word)), !same)
    } }, input, check)
  } else {
    const key = type === 'meaning' ? 'meaning' : 'word'
    const buttons = options(w, key).map((o) => {
      const b = el('button', { type: 'button', dir: 'auto', lang: key === 'word' && run.locale ? run.locale : undefined, onclick: () => {
        buttons.forEach((x) => { x.b.disabled = true; if (x.o.right) x.b.classList.add('right') })
        if (!o.right) b.classList.add('wrong')
        grade(o.right)
      } }, o.text)
      return { b, o }
    })
    answer = el('div', { class: 'choices' }, ...buttons.map((x) => x.b))
  }

  pim.dataset.mood = 'happy'
  panel.replaceChildren(el('div', { class: 'bar' }, bar, hearts), heading, asked, answer, after, el('button', { type: 'button', class: 'quiet', onclick: edit }, 'Change the list'))
  if (type === 'type') answer.firstChild.focus({ preventScroll: true })
  else heading.focus({ preventScroll: true })
  // A phone keyboard covers the lower half, and a long answer or a short screen can leave the question above the top.
  if (heading.getBoundingClientRect().top < 0 || (type === 'type' && matchMedia('(pointer: coarse)').matches)) panel.firstChild.scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' })
  if (type === 'listen') say(w.word, run.locale)
}

function advance() {
  run.at++
  run.at < run.steps.length ? show() : finish()
}

function edit() {
  synth?.cancel()
  panel.hidden = true
  sheet.hidden = false
  pim.dataset.mood = 'happy'
  sheet.querySelector('h2').focus({ preventScroll: true })
  toStage()
}

function finish() {
  const n = run.chosen.length, first = n - run.missed.size
  const copied = el('span', { role: 'status' })
  const text = run.words.map((w) => `${w.word}, ${w.meaning}`).join('\n')
  const course = text === SAMPLES[0].text // these words are already in the app's French course
  const heading = el('h2', { tabindex: '-1' }, first === n ? 'Perfect! Pim is full.' : 'Lesson done. Pim is full.')
  pim.dataset.mood = 'cheer'
  panel.replaceChildren(
    heading,
    el('p', {}, `You got ${first} of ${n} words right every time.${run.words.length > n ? ` This demo uses your first ${n}. The app uses them all.` : ''}`),
    el('ul', { class: 'learned' }, ...run.chosen.map((w) => el('li', {}, foreign(w.word, 'b'), el('span', { dir: 'auto' }, w.meaning)))),
    el('p', {}, course ? 'These words are in the app’s French course, with 330 more.' : `Want to keep them? In the app, choose “Paste a list” and paste your words.${run.words.length < 10 ? ` A list there needs 10 words, so add ${10 - run.words.length} more.` : ''}`),
    el('div', { class: 'actions' },
      course ? el('a', { class: 'primary', href: APP, target: '_blank', rel: 'noopener' }, 'Open the French course') : el('a', { class: 'primary', href: `${APP}#/list/new`, target: '_blank', rel: 'noopener', onclick: async () => {
        try { await navigator.clipboard.writeText(text); copied.textContent = 'Copied.' } catch { copied.textContent = 'Copying is blocked here. Your words are still in the list on this page.' }
      } }, 'Copy and open the app'),
      el('button', { type: 'button', class: 'quiet', onclick: () => { start(run.words, run.locale); show() } }, 'Play again'),
      el('button', { type: 'button', class: 'quiet', onclick: edit }, 'Change the list'), copied))
  heading.focus({ preventScroll: true })
  toStage()
}

const still = matchMedia('(prefers-reduced-motion: reduce)')
const toStage = () => { if ($('.stage').getBoundingClientRect().top < 0) $('.stage').scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' }) }
/** The list shrinks into Pim's mouth, and the lesson comes back out. */
const swallow = [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-14px) scale(.55, .3)', opacity: 1, offset: 0.7 }, { transform: 'translateY(-26px) scale(.05, .02)', opacity: 0 }]
let busy = false

sheet.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (busy) return
  let words
  try { words = read(box.value) } catch (err) { complain(err.message); return box.focus() }
  complain('')
  busy = true
  start(words, picker.value)
  $('.stage').style.minHeight = `${$('.stage').offsetHeight}px` // the page must not jump while the panels swap
  toStage()
  if (!still.matches) {
    pim.dataset.mood = 'eat'
    await sheet.animate(swallow, { duration: 650, easing: 'cubic-bezier(.5, 0, .75, 0)' }).finished
    sheet.style.visibility = 'hidden'
    await new Promise((r) => setTimeout(r, 450))
    sheet.style.visibility = ''
  }
  sheet.hidden = true
  panel.hidden = false
  show()
  if (!still.matches) panel.animate([...swallow].reverse().map(({ offset, ...k }) => k), { duration: 550, easing: 'cubic-bezier(.16, 1, .3, 1)' })
  $('.stage').style.minHeight = ''
  busy = false
})

// Holding Enter down must not also press Continue, which would skip the correction.
panel.addEventListener('keydown', (e) => { if (e.repeat && e.key === 'Enter') e.preventDefault() })

fill(SAMPLES[0])

// The opening button starts the first question. The list editor is one press away, in the lesson.
$('.hero .primary').addEventListener('click', (e) => {
  e.preventDefault()
  $('.stage').scrollIntoView()
  if (panel.hidden) sheet.requestSubmit()
  else panel.querySelector('h2').focus({ preventScroll: true })
})

// --- The ten biggest words speak

const ten = [...document.querySelectorAll('.ramp button')], key = $('.key'), hint = key.textContent
ten.forEach((b) => { b.onclick = () => {
  setTimeout(() => { key.textContent = findVoice('fr-FR') ? hint : 'This device has no French voice, so it cannot say these words.' }, synth?.getVoices().length ? 0 : 1500)
  say(b.textContent, 'fr-FR')
  ten.forEach((x) => x.classList.toggle('said', x === b))
} })

// --- Scrolling through the 1,000 most common words

const climb = $('.climb'), screen = $('.screen'), level = $('.level'), ride = $('.ride'), rider = $('.rider')
const words = window.WORDS, known = [...document.querySelectorAll('.talk i')], lines = [...document.querySelectorAll('.talk li')]
let pinned = false, last = 0, queued = false, place = null
// [scroll, words]: slow from 170 to 210, where five of the six lines are completed. In between, each step multiplies the count, because each new word is said less often.
const STOPS = [[0, 1], [0.45, 100], [0.55, 170], [0.8, 210], [1, 1000]]
function reached(p) {
  const i = Math.max(1, STOPS.findIndex(([at]) => p <= at)), [a, from] = STOPS[i - 1], [b, to] = STOPS[i]
  return from * (to / from) ** ((p - a) / (b - a))
}

function draw() {
  queued = false
  const { top, bottom } = climb.getBoundingClientRect(), far = pinned ? -top / (climb.offsetHeight - screen.offsetHeight) : 1
  if (pinned) place = far >= 0 && far <= 1 ? far : null
  else if (top > innerHeight / 2 || bottom < innerHeight / 2) place = null
  // The last part of the scroll rests on the finished picture.
  const x = reached(Math.min(1, Math.max(0, far / 0.94))), n = Math.round(x), i = Math.min(999, Math.floor(x))
  const height = words[i - 1][2] + (x - i) * (words[i][2] - words[i - 1][2]) // between two words, so every bit of scroll moves something
  level.style.transform = `scaleY(${height / 100})`
  ride.style.transform = `translateY(${-height}%)`
  screen.querySelector('.wrap').style.setProperty('--share', `${height}%`) // the letters change colour where the gold crosses them
  if (n === last) return
  last = n
  const [word, meaning, share] = words[n - 1]
  $('.number').textContent = n.toLocaleString('en')
  $('.word b').textContent = word
  $('.word span').textContent = meaning
  $('.share b').textContent = `${Math.round(share)}%`
  rider.dataset.mood = n === 1000 ? 'cheer' : 'happy'
  known.forEach((w) => w.classList.toggle('on', w.dataset.r <= n))
  lines.forEach((l) => l.classList.toggle('done', !l.querySelector('i:not(.on)')))
}
const redraw = () => { if (!queued) { queued = true; requestAnimationFrame(draw) } }
if (words) {
  const root = document.documentElement.classList
  addEventListener('scroll', redraw, { passive: true })
  const fit = () => {
    // Too short for the pinned scene, such as a phone on its side or very large text: show it finished, as a normal section.
    root.add('js') // measure the pinned layout, even when coming back from the other one
    pinned = screen.querySelector('.wrap').scrollHeight <= innerHeight + 1
    root.toggle('js', pinned)
    // Turning the phone or resizing the window keeps the visitor's place in the scene.
    if (place !== null) scrollTo(0, climb.getBoundingClientRect().top + scrollY + (pinned ? place * (climb.offsetHeight - screen.offsetHeight) : 0))
    last = 0
    redraw()
  }
  // A phone's address bar changes the height while scrolling. Switching layout then would make the page jump.
  let width = innerWidth
  addEventListener('resize', () => {
    if (innerWidth === width && matchMedia('(pointer: coarse)').matches) { last = 0; return redraw() }
    width = innerWidth
    fit()
  })
  document.fonts?.ready.then(fit)
  fit()
} else document.documentElement.classList.remove('js')

// --- Letters from many languages drift behind the page. They move away from a pointer or finger, and scrolling stirs them.

const LETTERS = [...'あñЖ字ßع한çअλøקéก語üяんœğФ文ö가ل']
let moving = !still.matches, lastScroll = scrollY
const toggle = el('button', { type: 'button', class: 'motion', 'aria-label': 'Pause the moving letters', onclick: () => { moving = !moving; label() } })
const label = () => {
  toggle.setAttribute('aria-label', `${moving ? 'Pause' : 'Move'} the ${moving ? 'moving ' : ''}letters`)
  toggle.replaceChildren(icon(moving ? 'M7 5h3.500v14H7ZM13.500 5H17v14h-3.500Z' : 'M8 5l11 7-11 7Z', 22))
}
label()
$('.top .open').before(toggle)

const fields = [...document.querySelectorAll('.hero, .try, .app, .end')].map((section) => {
  const layer = el('div', { class: 'letters', 'aria-hidden': 'true' })
  section.prepend(layer)
  const f = { section, seen: false, w: 0, h: 0, list: [] }
  // Each letter is painted once. Moving it is then work for the graphics chip, which keeps slow phones smooth.
  f.draw = () => { for (const l of f.list) l.node.style.transform = `translate(${l.x}px, ${l.y}px) translate(-50%, -50%) rotate(${l.turn}rad)` }
  f.move = (dt) => {
    for (const l of f.list) {
      l.x += (l.dx + l.px) * dt; l.y += (l.dy + l.py) * dt
      l.turn += l.spin * dt
      if (Math.abs(l.turn) > 0.4) l.spin = -Math.sign(l.turn) * Math.abs(l.spin)
      l.px *= 0.06 ** dt; l.py *= 0.06 ** dt // a push fades within about a second
      const r = l.size * 0.62 // they turn back at the edges, so none is ever cut in half
      if (l.x < r || l.x > f.w - r) { const s = l.x < r ? 1 : -1; l.dx = s * Math.abs(l.dx); l.px = s * Math.abs(l.px); l.x = Math.max(r, Math.min(f.w - r, l.x)) }
      if (l.y < r || l.y > f.h - r) { const s = l.y < r ? 1 : -1; l.dy = s * Math.abs(l.dy); l.py = s * Math.abs(l.py); l.y = Math.max(r, Math.min(f.h - r, l.y)) }
    }
  }
  const push = (e, reach, force) => {
    if (!moving) return
    const box = layer.getBoundingClientRect()
    for (const l of f.list) {
      const x = l.x - (e.clientX - box.left), y = l.y - (e.clientY - box.top), d = Math.hypot(x, y) || 1
      if (d < reach) { const k = force * (1 - d / reach) / d; l.px = Math.max(-700, Math.min(700, l.px + x * k)); l.py = Math.max(-700, Math.min(700, l.py + y * k)) }
    }
  }
  section.addEventListener('pointermove', (e) => push(e, 190, 220), { passive: true })
  section.addEventListener('pointerdown', (e) => push(e, 380, 900), { passive: true })
  new ResizeObserver(() => {
    const w = section.clientWidth, h = section.clientHeight
    if (!w || (w === f.w && h === f.h)) return
    for (const l of f.list) { l.x *= w / f.w; l.y *= h / f.h }
    f.w = w; f.h = h
    if (!f.list.length) {
      // One letter to a cell, so they start spread out.
      const n = Math.max(8, Math.min(24, Math.round(w * h / 34000))), across = Math.max(2, Math.round(Math.sqrt(n * w / h))), down = Math.ceil(n / across), some = shuffle(LETTERS)
      f.list = Array.from({ length: n }, (_, i) => {
        const way = Math.random() * Math.PI * 2, speed = 14 + Math.random() * 16
        const size = (w < 600 ? 44 : 60) + Math.random() * (w < 600 ? 50 : 90)
        return { node: el('span', { style: `font-size: ${size}px` }, some[i]), size, x: (i % across + 0.2 + Math.random() * 0.6) * w / across, y: (Math.floor(i / across) + 0.2 + Math.random() * 0.6) * h / down, dx: Math.cos(way) * speed, dy: Math.sin(way) * speed, px: 0, py: 0, turn: Math.random() * 0.6 - 0.3, spin: 0.06 + Math.random() * 0.08 }
      })
      layer.append(...f.list.map((l) => l.node))
      f.move(0)
    }
    f.draw()
  }).observe(section)
  return f
})

// One loop for the page. It stops when no letters are on screen or they are paused.
let before = 0, running = false
function tick(now) {
  const dt = Math.min(0.05, (now - before) / 1000), seen = fields.filter((f) => f.seen), scrolled = scrollY - lastScroll
  before = now; lastScroll = scrollY
  for (const f of seen) {
    if (scrolled) for (const l of f.list) l.py = Math.max(-260, Math.min(260, l.py - scrolled * l.size / 60))
    f.move(dt)
    f.draw()
  }
  running = moving && seen.length > 0
  if (running) requestAnimationFrame(tick)
}
const wake = () => { if (!running && moving && fields.some((f) => f.seen)) { running = true; before = performance.now(); lastScroll = scrollY; requestAnimationFrame(tick) } }
toggle.addEventListener('click', wake)
const watch = new IntersectionObserver((entries) => {
  for (const e of entries) fields.find((f) => f.section === e.target).seen = e.isIntersecting
  wake()
})
fields.forEach((f) => watch.observe(f.section))
})()
