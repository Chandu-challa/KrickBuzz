# GEMINI_IMAGE_PROMPTS.md — KRIKBUZZ LIVE Original Brand Assets

All prompts below are for **original, non-copyrighted KRIKBUZZ LIVE** visual identity using the **Midnight Cricket** color palette (`#081525` midnight navy, `#11243A` card slate, `#00D68F` live emerald, `#F5B942` broadcast gold, `#FF5364` wicket crimson).

> **Status:** Existing brand assets from `assests/` and `frontend/public/TeamLogos/` have already been optimized into WebP in `frontend/public/assets/` (`logo.webp`, `hero-bg.webp`, `login-bg.webp`, `teams/team-[1-5].webp`). The prompts below serve as the reproducible design specification for regenerating or expanding any asset via Google Gemini Image Generation.

---

## 1. Branding Assets

### 1.1 Primary Logo — `logo.webp`
- **Purpose:** Header navbar, footer, login/register brand badge.
- **Aspect Ratio:** `16:5` (horizontal lockup)
- **Recommended Resolution:** `1600×500` px (cropped cleanly to `816×238` WebP)
- **Format / Destination:** `frontend/public/assets/branding/logo.svg` or `logo.webp`
- **Prompt:**
  > Minimal modern sports broadcast wordmark logo reading "KRIKBUZZ LIVE" with a sleek dynamic cricket ball speed-trail emblem on the left. Crisp white and vibrant emerald green (#00D68F) typography on a transparent or deep midnight navy (#081525) background. Clean geometric lines, flat vector aesthetic, no bevels, no copyrighted cricket league symbols, high legibility at small navbar sizes.

### 1.2 App Icon / Favicon — `app-icon.png`
- **Purpose:** Browser tab icon, PWA icon, mobile home screen shortcut.
- **Aspect Ratio:** `1:1`
- **Recommended Resolution:** `512×512` px
- **Format / Destination:** `frontend/public/assets/branding/app-icon.png`
- **Prompt:**
  > Minimal rounded-square sports app icon featuring a stylized stitched cricket ball launching upward along an emerald green (#00D68F) trajectory arc over deep midnight navy (#081525), subtle gold (#F5B942) accent spark. Flat modern vector design, zero text, centered composition with generous padding.

---

## 2. Stadium Photography Backgrounds

### 2.1 Landing Hero Stadium Background — `hero-bg.webp`
- **Purpose:** Full-bleed atmospheric landing hero background behind dark overlay.
- **Aspect Ratio:** `16:9`
- **Recommended Resolution:** `1920×1080` px (WebP, quality ~78%)
- **Format / Destination:** `frontend/public/assets/backgrounds/hero-bg.webp`
- **Prompt:**
  > Wide-angle photorealistic cinematic night photograph of a massive modern cricket stadium under towering LED floodlights, subtle volumetric mist drifting across the lush emerald outfield, glowing deep navy night sky (#081525), packed out-of-focus crowd silhouette, no team logos, no readable sponsor boards, editorial sports photography, dramatic clean composition with darker left side for crisp white text overlay.

### 2.2 Login / Registration Stadium Background — `login-bg.webp`
- **Purpose:** Full-screen atmospheric backdrop for `/login` and `/register`.
- **Aspect Ratio:** `16:9`
- **Recommended Resolution:** `1920×1080` px (WebP, quality ~76%)
- **Format / Destination:** `frontend/public/assets/backgrounds/login-bg.webp`
- **Prompt:**
  > Moody high-contrast night view from the upper tier of a cricket stadium looking down at an illuminated green pitch strip, faint floodlight lens haze, subtle emerald-tinted night atmosphere (#081525), zero text, zero brand logos, shallow depth of field, calm dark center suitable for a glassmorphic authentication card.

---

## 3. Original Fictional Club Logos (`team-[1-5].webp`)

- **Aspect Ratio:** `1:1` | **Resolution:** `512×512` px | **Format:** WebP / SVG
- **Destination:** `frontend/public/assets/teams/`
- **Rule:** Completely original fictional emblems — never copy IPL, ICC, or international board trademarks.

| File | Club Name | Prompt Summary |
|---|---|---|
| `team-1.webp` | **Deccan Falcons** | Geometric shield crest featuring a fierce stylized falcon wing in emerald (#00D68F), gold (#F5B942), and navy (#081525), clean vector sports emblem, white background, no copyrighted text. |
| `team-2.webp` | **Western Stallions** | Modern minimalist horse-head crest framed in a crisp circular shield, deep cobalt blue, gold (#F5B942), and white trim, clean flat sports badge. |
| `team-3.webp` | **Himalayan Panthers** | Sleek angular snow-panther emblem beside twin mountain peaks inside a diamond crest, icy cyan, slate navy, and crisp white accents, vector logo. |
| `team-4.webp` | **Kalinga Cobras** | Bold symmetrical cobra hood crest with crossed subtle cricket seam lines, deep teal, emerald (#00D68F), and gold highlights, clean modern sports mark. |
| `team-5.webp` | **Bengal Roar** | Powerful minimalist tiger silhouette crest framed in a hexagonal badge, fiery amber gold (#F5B942), charcoal navy, and crisp white outlines. |

---

## 4. Fictional Player Avatars (Optional Future Expansion)

- **Aspect Ratio:** `1:1` | **Resolution:** `400×400` px | **Format:** WebP
- **Destination:** `frontend/public/assets/players/`
- **Prompt:**
  > Clean stylized sports portrait bust silhouette of a fictional cricket player wearing a plain unbranded navy-and-emerald jersey, soft stadium rim lighting against a dark slate (#11243A) background, minimal editorial illustration style, no real-person likeness, no copyrighted kit logos.

---

## 5. Decorative Textures & Empty-State Illustrations

### 5.1 Subtle Turf Grid Texture — `turf-grid.webp`
- **Aspect Ratio:** `16:9` | **Resolution:** `1280×720` px | **Destination:** `frontend/public/assets/decorative/`
- **Prompt:**
  > Ultra-subtle dark abstract geometric texture combining faint mown cricket grass stripes and delicate technical telemetry grid lines in deep midnight navy (#081525) and barely visible emerald (#00D68F) opacity. Seamless, clean, non-distracting background surface.

### 5.2 Empty-State Cricket Stumps Illustration — `empty-match.svg`
- **Aspect Ratio:** `4:3` | **Resolution:** Vector SVG | **Destination:** `frontend/public/assets/decorative/`
- **Prompt:**
  > Minimal flat line-art vector illustration of three cricket stumps with bails resting neatly on a dark slate circle (#172D46) and a glowing emerald dot (#00D68F) ball beside them, clean UI empty-state style, zero text, no heavy shadows.
