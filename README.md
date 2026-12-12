# বকুলতলার স্মৃতি — The Memory Beneath the Bakul Tree

An interactive, cinematic 3D memory: a boy gathering fallen Bakul flowers under a tree in
Chandrima Uddan while the girl stands nearby, watching him.

Built with **Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 · Three.js · React Three Fiber · Drei ·
postprocessing · Framer Motion · Lucide**.

---

## 1. Run it locally

You need **Node.js 20+**.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

Production build (static files in `out/`):

```bash
npm run build
npx serve out        # or any static file server
```

Useful URL options:

| URL | What it does |
|---|---|
| `/?q=low` / `?q=mid` / `?q=high` | Force a quality level (it is detected automatically otherwise) |
| `/?debug` | Exposes `window.__memory` in the console (e.g. `__memory.xp.t = 40` jumps to 40 s) |

---

## 2. Replace the photos (no code changes)

Everything personal lives in `public/images/`. Replace a file with one **of the same name**:

| File | What it is | Tips |
|---|---|---|
| `boy.png` | His portrait | **Transparent PNG** cut-out works best (head + shoulders) |
| `girl.png` | Her portrait | **Transparent PNG** cut-out works best |
| `bakul-pile.png` | The real Bakul flowers from that day (roses removed) | Shown resting on the brick ring around the tree |
| `ground-brick.jpg` | The real brick ground from that day | Used for the walkway and tree ring |
| `bakul-flower.png` | A single Bakul flower sprite | Used for every falling / floating flower |

To cut a person out of a normal photo you can use any background remover
(remove.bg, Photoshop, Canva), or the included script:

```bash
pip install rembg pillow
python scripts/cutout.py my-photo.jpg public/images/girl.png
```

**Note about the boy's photo:** the current one is a mirror selfie, so the app flips it back to
his real orientation. If you replace it with a normal (non-mirror) photo, set
`MIRROR_BOY_PHOTO = false` in `src/lib/constants.ts`.

If a portrait file is missing, the app shows a soft abstract silhouette instead — it never
pretends a placeholder is one of the real people.

---

## 3. Customise the words, timing and music

All in **`src/lib/constants.ts`**:

- `INTRO_TEXT`, `STORY_CUES`, `REPLAY_TEXT` — every line on screen (Bangla + the small English line).
  Each story cue has `from` / `to` in seconds.
- `SHOW_ENGLISH` — set to `false` for Bangla only.
- `MUSIC_SRC` — put an mp3 in `public/audio/` and set e.g. `"/audio/ambient.mp3"`.
  Left empty, a soft generated score (pad + music-box notes) plays instead.
- `BOY_POS`, `GIRL_POS`, `TREE_POS`, `SUN_POS` — scene layout.
- `T` — story beats (when he picks the special flower, when the portraits appear, …).

Camera moves are keyframed in `WORLD_TRACK` inside `src/lib/animationConfig.ts`.

---

## 4. Deploy on Vercel

1. Push this folder to a GitHub repository.
2. On https://vercel.com → **Add New → Project** → import the repository.
3. Framework preset: **Next.js** (auto-detected). No environment variables are needed.
4. Click **Deploy**.

Or from the terminal: `npm i -g vercel && vercel` (then `vercel --prod`).

Because the project uses `output: "export"`, the `out/` folder can also be uploaded to any static
host (Netlify, GitHub Pages, Cloudflare Pages). To host it inside a sub-folder, build with
relative paths: `NEXT_PUBLIC_BASE=. npm run build`.

---

## 5. How the experience flows (~66 seconds)

| Time | Scene |
|---|---|
| Intro | Dark void, glowing motes, *“কিছু মুহূর্ত আসলে কখনো চলে যায় না।”* → **স্মৃতির ভেতরে চলো** |
| 0–9 s | **Passage of time** — particles stream past, abstract clock rings turn, motes become tiny Bakul flowers |
| 9–20 s | **The Bakul tree** — warm white flash, slow camera reveal of the tree, light shafts, dust, falling flowers |
| 20–25 s | **The two of them** — he bends and gathers flowers one by one; she watches him |
| 25–36 s | **Flower particles** — as he lifts one flower, light rises from it, swirls around him, streams to her and blooms into Bakul flowers |
| 36–50 s | **The memory comes alive** — the light becomes their two portraits, then one great Bakul flower with an arc of small flowers joining them |
| 50–66 s | **The final moment** — everything slows, the camera drifts back, the world softens; closing lines and **স্মৃতিটা আবার ফিরে দেখো** |

### Interactions
- **Move the mouse / finger** — nearby particles part around it; the camera follows gently (parallax).
- **Tap / click a falling flower** — it dissolves into golden light (with a soft chime).
- **Tap empty space** — a breath of wind moves through the tree.
- **Scroll / swipe up–down** — move forward or back through the story.
- **Pause button (or Space)** — *Memory Mode*: time stops, drag to orbit, pinch/scroll to zoom, tap flowers. Press play to continue.
- **Speaker button** — mute / unmute. Sound only starts after pressing *Enter*.

---

## 6. Project structure

```
src/
  app/
    layout.tsx            fonts (Noto Serif Bengali, Hind Siliguri, Cormorant), metadata
    page.tsx              → ClientExperience (client-only dynamic import)
    globals.css
  components/
    experience/
      MemoryExperience.tsx    root: Canvas, overlays, input, WebGL fallback, error boundary
      SceneRoot.tsx           story clock, world/void switch, post-processing (bloom, vignette, grain)
      CameraRig.tsx           keyframed cinematic camera, parallax, phone framing, Memory Mode orbit
      TimeTransition.tsx      Scenes 1–2: intro void + passage of time
      BakulEnvironment.tsx    sky, fog, lights, brick walkway & tree ring, grass, distant trees, light shafts, dust
      BakulTree.tsx           procedural Bakul tree (tapered branch tubes + instanced leaf clusters with wind)
      FallingFlowers.tsx      falling / fallen / picked flowers (instanced), tap-to-dissolve
      CharacterScene.tsx      the two figures: rigged, animated, back-lit with a warm rim light
      ParticleSystem.tsx      the GPU memory particles (one shader, seven morph stages)
      PortraitProjections.tsx 2.5D layered photo-portraits with a golden dissolve
      BurstSystem.tsx         pooled golden particle bursts
    ui/
      IntroOverlay.tsx  StoryText.tsx  Bilingual.tsx  AudioControl.tsx
      MemoryControls.tsx  LoadingScreen.tsx  FallbackExperience.tsx
  hooks/
    useMemoryTimeline.ts     UI subscriptions to the story clock (no per-frame React renders)
    useResponsiveQuality.ts  device tier detection + presets, WebGL check
  lib/
    constants.ts       ← all personal content, layout and timing
    animationConfig.ts camera tracks, easing, shared GLSL noise, portrait layout
    particleUtils.ts   photo → particle sampling, Bakul flower shapes, placeholders
    materials.ts       wind + rim-light shader patches
    audio.ts           generated soundscape (wind, birds, score, chimes)
    store.ts           tiny mutable store for per-frame state
public/
  images/  audio/  models/
scripts/
  cutout.py            background removal helper for new photos
```

---

## 7. Performance notes

- Quality is chosen per device (`useResponsiveQuality`): particle counts, leaf cards, grass,
  shadows and bloom all scale down on phones and low-memory devices; `PerformanceMonitor`
  lowers the pixel ratio further if frames drop.
- All large sets are GPU-driven: one draw call each for leaves, grass, flowers and the
  ~9–22 k memory particles (morphing is done entirely in the vertex shader).
- Per-frame values never go through React state.
- No WebGL → a lighter 2D version of the same story (layered images, CSS falling flowers).

---

## 8. Known limitations

- **The figures are stylised, faceless golden-hour silhouettes.** Building realistic 3D people
  from two photos isn't reliably possible in the browser, so their real faces appear instead in
  the 2.5D photo-portraits (Scene 6). Close up in Memory Mode, the figures read as simple forms.
- The tree, grass and park are procedural, inspired by Chandrima Uddan rather than a scan of the exact spot.
- The generated music is intentionally minimal; add your own track via `MUSIC_SRC` for a richer score.
