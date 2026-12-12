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

## 2. The characters, the flowers and the music

| File | What it is |
|---|---|
| `public/models/boy.glb`, `public/models/girl.glb` | The two animated 3D characters (rigged, with animation clips) |
| `public/images/bakul-flower.png` | A real Bakul flower, cut out from a photo |
| `public/images/bakul-pile.png` | The real Bakul flowers from that day (roses removed) |
| `public/images/ground-brick.jpg` | The real brick ground from that day |
| `public/audio/bakultola.mp3` | "Bakultola" — original piano + strings music made for this memory |

### Editing the characters
The characters are realistic human bodies built from the CC0 MakeHuman base mesh, morph
targets, skeleton and skin weights, dressed and animated in Blender by a script:

```bash
pip install bpy==5.3.1   # Blender as a Python module (Python 3.13)
git clone --depth 1 --filter=blob:none --sparse https://github.com/makehumancommunity/makehuman mh
git -C mh sparse-checkout set makehuman/data
python scripts/blender/build_realistic_characters.py mh/makehuman/data out/
cp out/boy.glb out/girl.glb public/models/
```

Body shape (height, build, face), skin tone, hair and clothes are set in the `BOY` / `GIRL`
dictionaries and the `dress_boy` / `dress_girl` functions. Each animation clip (`Idle`,
`PickFlower`, `HoldLook`, `Watch`, `Reach`) is a small pose function in the same file.

### Adding a new animation
1. In `scripts/blender/build_characters.py`, add a clip with `bake_clip(arm, "MyClip", seconds, pose_fn)`.
2. Re-export the GLB (above).
3. Add a cue in `ANIMATION_CUES` in `src/lib/constants.ts`, e.g. `{ clip: "MyClip", at: 47 }`.

### The lines that rise while he gives her the flowers
Edit `FLOWER_LINES` in `src/lib/constants.ts` — one line per entry. `FLOWER_LINES_START` and
`FLOWER_LINE_EVERY` set when they begin and how long each one stays.

Clips can also be made in the Blender app (or taken from Mixamo) as long as they target the
same skeleton — they just need to be exported as named animations in the GLB.

### Music
Replace `public/audio/bakultola.mp3` with any mp3 (keep the name, or change `MUSIC_SRC`).
To regenerate the original piece: `python scripts/music/compose.py out.wav`.

## 3. Customise the words, timing and music

All in **`src/lib/constants.ts`**:

- `INTRO_TEXT`, `STORY_CUES`, `REPLAY_TEXT` — every line on screen (Bangla + the small English line).
  Each story cue has `from` / `to` in seconds.
- `SHOW_ENGLISH` — set to `false` for Bangla only.
- `MUSIC_SRC` — the background music file (set to `""` for the softly generated score).
- `ANIMATION_CUES` — when each character animation plays.
- `BOY_POS`, `GIRL_POS`, `TREE_POS`, `SUN_POS` — scene layout.
- `T` — story beats (when he picks the special flower, when the great flower forms, …).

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
| 25–40 s | **Flower particles** — as he lifts one flower, light rises from it; then real Bakul flowers float from his hands to her while your lines rise one by one |
| 36–50 s | **The memory comes alive** — the light gathers into one great Bakul flower with an arc of small flowers joining them |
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
      CharacterScene.tsx      loads the two animated GLB characters and plays ANIMATION_CUES from story time
      ParticleSystem.tsx      the GPU memory particles (one shader, six morph stages)
      BurstSystem.tsx         pooled golden particle bursts
    ui/
      IntroOverlay.tsx  StoryText.tsx  Bilingual.tsx  AudioControl.tsx
      MemoryControls.tsx  LoadingScreen.tsx  FallbackExperience.tsx
  hooks/
    useMemoryTimeline.ts     UI subscriptions to the story clock (no per-frame React renders)
    useResponsiveQuality.ts  device tier detection + presets, WebGL check
  lib/
    constants.ts       ← all personal content, layout and timing
    animationConfig.ts camera tracks, easing, shared GLSL noise
    particleUtils.ts   Bakul flower shapes, random helpers
    materials.ts       wind + rim-light shader patches
    audio.ts           generated soundscape (wind, birds, score, chimes)
    store.ts           tiny mutable store for per-frame state
public/
  images/  audio/  models/
scripts/
  blender/build_characters.py   models, rigs, animates and exports the two characters
  music/compose.py              composes and renders the background music
  cutout.py                     background removal helper for photos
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

- The characters are realistic 3D people, but not exact likenesses. Their faces come from
  MakeHuman body shapes, not from photos. For true look-alikes, create avatars from photos with a
  tool such as MetaPerson / Avaturn, then rig them on the same skeleton and swap the GLB files.
- Hair and clothes are simple shells (no strand simulation), so they read best at story distance.
- The tree, lawn and park are procedural, inspired by Chandrima Uddan rather than a scan of the exact spot.
