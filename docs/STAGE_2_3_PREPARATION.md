# KRIKBUZZ LIVE — Stage 2 & Stage 3 Preparation Guide & Interview Q&A

> **Purpose:** Complete technical walkthrough and interview prep for **Stage 2 (Design System & Brand Assets)** and **Stage 3 (Landing & Authentication UI)**.  
> **Rule:** Every detail below reflects the **actual implemented code and verified numbers** as of 2026-12-22. Backend auth endpoints (`POST /api/auth/login`, `POST /api/auth/signup`) are explicitly marked as *upcoming in Stage 5*.

---

## 1. Quick Walkthrough Pitch (60 Seconds)

> "In Stage 2, I turned the Midnight Cricket brand palette into centralized CSS custom properties mapped into Tailwind CSS v4 via `@theme inline`, added an accessible complementary light theme backed by React 19's `useSyncExternalStore`, wrapped the app in Framer Motion's `<MotionConfig reducedMotion="user">`, optimized all 18 MB of original PNG assets down to ~507 KB of crisp WebP (-97.2%), and built reusable accessible primitives (`Button`, `Input`, `Card`, `Badge`, `Skeleton`, `BrandLogo`, `ThemeToggle`). In Stage 3, I built the responsive Landing page (`/`) with honest preview states, plus the Login (`/login`) and Registration (`/register`) pages using React Hook Form, Zod, a live 4-stage password strength indicator, and a typed `services/auth.ts` client wired to the real assessment API paths without faking authentication success."

---

## 2. Brand Asset Optimization Evidence (`assests/` → `frontend/public/assets/`)

All original files in `assests/` were kept **completely untouched**. Converted using `sharp` (bundled inside Next.js):

| Original File | Source Size | Output File | Dimensions | Optimized Size | Reduction |
| --- | --- | --- | --- | --- | --- |
| `assests/Logo.png` | 3.73 MB (2688×1512) | `public/assets/branding/logo.webp` | 816×238 | **33.8 KB** | **-99.1%** |
| `assests/Herosection.png` | 8.06 MB (2688×1512) | `public/assets/backgrounds/hero-stadium.webp` | 1920×1080 | **321.5 KB** | **-96.1%** |
| `assests/LoginBackground.png` | 6.22 MB (2688×1512) | `public/assets/backgrounds/login-stadium.webp` | 1920×1080 | **151.3 KB** | **-97.6%** |
| **Total** | **18.01 MB** | — | — | **506.6 KB** | **-97.2%** |

### Real Engineering Catch During Logo Processing
1. Initial `sharp.trim()` kept ~45% blank white below the logo because of faint near-white edge pixels at the bottom.
2. When chaining `.extract().trim()` directly in `sharp`, libvips threw `extract_area: bad extract area` because operation ordering runs `trim()` before `extract()` internally.
3. **Fix:** Materialized the extracted horizontal band with `.toBuffer()`, then ran `.trim({ threshold: 25 })`, added symmetric padding (`.extend(...)`), and saved as `816×238` WebP (`33.8 KB`). Verified visually with an image inspection.

---

## 3. Stage 2 — Design System File-by-File Walkthrough

### [frontend/app/globals.css](file:///f:/250445/KrickBuzz/frontend/app/globals.css)
- Defines all official **Midnight Cricket** tokens under `:root, [data-theme="dark"]`:
  - `--kb-bg`: `#081525` (canvas)
  - `--kb-card`: `#11243a` (surface)
  - `--kb-elevated`: `#172d46` (elevated)
  - `--kb-accent`: `#00d68f` (primary CTA, active nav, live dot)
  - `--kb-text-primary`: `#ffffff`
  - `--kb-text-secondary`: `#a9b8ca`
  - `--kb-text-muted`: `#74869b`
  - `--kb-border`: `#263b52`
  - `--kb-highlight`: `#f5b942` (predictions/stats)
  - `--kb-danger`: `#ff5364` (wickets/errors)
- Defines `[data-theme="light"]` complementary light theme overrides with tuned darker green (`#008a5c`) and amber (`#b57700`) so text contrast remains readable on white surfaces.
- Maps `--kb-*` variables into Tailwind CSS v4 using **`@theme inline`** so components use semantic classes (`bg-canvas`, `bg-surface`, `text-accent`, `border-border`) instead of hard-coded hex values.
- Adds global `:focus-visible` ring (`2px solid var(--kb-accent)`), `.kb-live-dot` pulse animation, `.kb-skeleton` shimmer, and `@media (prefers-reduced-motion: reduce)` disabling animations cleanly.

### [frontend/components/providers/app-providers.tsx](file:///f:/250445/KrickBuzz/frontend/components/providers/app-providers.tsx)
- Wraps the entire app in `<MotionConfig reducedMotion="user">` so Framer Motion respects OS accessibility settings globally.
- Manages theme state using **React 19's `useSyncExternalStore`** instead of `useState` + `useEffect`.
  - **Real ESLint 10 catch:** Initially calling `setTheme(saved)` inside `useEffect` triggered `react-hooks/set-state-in-effect` (cascading render warning/error). Switching to `useSyncExternalStore` with a `storage` event listener and `() => "dark"` server snapshot solved it cleanly with **zero** cascading renders and full multi-tab sync!

### Reusable Primitives (`frontend/components/ui/`)
- **[lib/utils.ts](file:///f:/250445/KrickBuzz/frontend/lib/utils.ts)** — `cn()` combining `clsx` + `tailwind-merge` so caller classes override default Tailwind classes cleanly without specificity bugs.
- **[button.tsx](file:///f:/250445/KrickBuzz/frontend/components/ui/button.tsx)** — `forwardRef` Framer Motion button with 5 variants (`primary`, `secondary`, `ghost`, `highlight`, `danger`), 3 sizes, hover lift, tap press scale (`0.98`), disabled guard, and built-in `isLoading` spinner.
- **[input.tsx](file:///f:/250445/KrickBuzz/frontend/components/ui/input.tsx)** — uses `React.useId()` for unique label/error/hint ARIA IDs, `aria-invalid`, `aria-describedby`, `role="alert"` on errors, optional icon/right-slot (for show/hide password), and `forceDark` prop for dark stadium auth overlays.
- **[card.tsx](file:///f:/250445/KrickBuzz/frontend/components/ui/card.tsx)** — `default`, `elevated`, `interactive` surface variants.
- **[badge.tsx](file:///f:/250445/KrickBuzz/frontend/components/ui/badge.tsx)** — `live` (with animated pulse dot), `accent`, `highlight`, `wicket`, `neutral`.
- **[skeleton.tsx](file:///f:/250445/KrickBuzz/frontend/components/ui/skeleton.tsx)** — shimmer placeholder with `aria-hidden="true"`.
- **[brand-logo.tsx](file:///f:/250445/KrickBuzz/frontend/components/ui/brand-logo.tsx)** — crisp white rounded container around `logo.webp` so the dark-navy + emerald logo has sharp contrast in both dark and light themes.
- **[theme-toggle.tsx](file:///f:/250445/KrickBuzz/frontend/components/ui/theme-toggle.tsx)** — accessible icon toggle (`aria-label` updates dynamically).

### Layout Shell (`frontend/components/layout/`)
- **[navbar.tsx](file:///f:/250445/KrickBuzz/frontend/components/layout/navbar.tsx)** — sticky translucent header (`backdrop-blur-md`), primary links to in-page sections (zero dead 404 links!), theme toggle, Sign In / Get Started buttons, and animated mobile drawer with `aria-expanded` & `aria-controls`.
- **[footer.tsx](file:///f:/250445/KrickBuzz/frontend/components/layout/footer.tsx)** — balanced 4-column footer with original KRIKBUZZ LIVE identity.

---

## 4. Stage 3 — Landing & Authentication UI Walkthrough

### Validation & API Layer
- **[frontend/lib/validators/auth.ts](file:///f:/250445/KrickBuzz/frontend/lib/validators/auth.ts)**
  - `loginSchema`: trims email, validates format, requires password ≥ 8 chars.
  - `registerSchema`: validates name (2–80 chars), email, password complexity (8+ chars, uppercase, number), and cross-field `.refine()` ensuring `password === confirmPassword` mapped to the `confirmPassword` error path.
  - `getPasswordStrength()`: deterministic 0–4 score returning label (`Too short`, `Weak`, `Fair`, `Good`, `Strong`) and individual boolean checks (`length`, `uppercase`, `number`, `special`).
- **[frontend/services/auth.ts](file:///f:/250445/KrickBuzz/frontend/services/auth.ts)**
  - `loginRequest()` → `POST /api/auth/login`
  - `signupRequest()` → `POST /api/auth/signup`
  - Uses our shared `apiRequest<T>()` wrapper. **Never fakes a logged-in session** — when Stage 5 backend endpoints aren't active yet, `404` displays a clear honest message.

### Pages
- **[app/page.tsx](file:///f:/250445/KrickBuzz/frontend/app/page.tsx) + [landing-content.tsx](file:///f:/250445/KrickBuzz/frontend/components/landing/landing-content.tsx)**
  - **Server/Client split:** `page.tsx` stays a Server Component; interactive motion lives inside `LandingContent`.
  - Hero uses `next/image` with `fill`, `priority`, and `sizes="100vw"` for optimal Largest Contentful Paint (LCP), overlaid with a dark Midnight Cricket gradient for readable white contrast.
  - Live match card & upcoming/teams cards are **explicitly labeled Preview / Placeholder** — zero fake live claims. Original fictional team names only (no copyrighted team trademarks).
- **[components/auth/auth-shell.tsx](file:///f:/250445/KrickBuzz/frontend/components/auth/auth-shell.tsx)** — shared stadium backdrop (`login-stadium.webp`), dark overlay, Framer Motion entrance card, back link, responsive padding.
- **[app/login/page.tsx](file:///f:/250445/KrickBuzz/frontend/app/login/page.tsx) + [login-form.tsx](file:///f:/250445/KrickBuzz/frontend/components/auth/login-form.tsx)** — Email + Password with Show/Hide toggle, `noValidate` (so accessible Zod messages replace inconsistent browser tooltips), loading spinner, `401`/`404`/network error handling.
- **[app/register/page.tsx](file:///f:/250445/KrickBuzz/frontend/app/register/page.tsx) + [register-form.tsx](file:///f:/250445/KrickBuzz/frontend/components/auth/register-form.tsx)** — Uses `useWatch` (NOT `watch()` which re-renders more broadly) for the live 4-segment Password Strength Indicator, Confirm Password toggle, `409`/duplicate email handling, and accessible success banner.

---

## 5. Deep Interview Q&A (22 Questions — Stages 2 & 3)

### A. Design System & CSS Architecture
**Q1. Why use CSS custom properties + Tailwind v4 `@theme inline` instead of hard-coding hex colors in components?**  
It creates a single source of truth. Changing the Midnight Cricket palette or adding `[data-theme="light"]` updates every button, card, border, and badge automatically without touching component files — and eliminates drift where developers invent slightly different shades.

**Q2. How does Tailwind CSS v4 `@theme inline` differ from `tailwind.config.js` in v3?**  
Tailwind v4 moves configuration straight into CSS. `@theme inline` maps utility tokens like `bg-surface` or `text-accent` directly to runtime CSS variables (`var(--kb-card)`), enabling dynamic theme switching (`data-theme="dark"` ↔ `"light"`) without shipping duplicate stylesheets.

**Q3. Why did you keep `forceDark` on auth form inputs even when light mode is toggled?**  
Because `/login` and `/register` always render over a dark floodlit stadium photo with a dark gradient overlay. If inputs flipped to light surfaces while the glass card stayed dark, contrast and visual coherence would break.

**Q4. Why load fonts using `next/font/google` (`Plus_Jakarta_Sans`, `JetBrains_Mono`)?**  
`next/font` self-hosts the font files at build time with zero runtime requests to Google servers, avoids layout shift (CLS) via automatic fallback metrics, and exposes CSS variables (`--font-plus-jakarta`, `--font-jetbrains-mono`) directly to Tailwind.

**Q5. Why use `JetBrains Mono` for scores, overs, and match IDs?**  
Monospaced / tabular numerals stop the score card from jittering horizontally when digits change live every 3 seconds (e.g., `121/3` → `122/3` → `128/3`).

**Q6. What does `cn()` (`clsx` + `tailwind-merge`) solve?**  
`clsx` joins conditional class strings cleanly, while `tailwind-merge` resolves conflicting Tailwind utilities (e.g., `cn("px-5", "px-2")` keeps only `px-2` instead of letting CSS source order decide unpredictably).

### B. React 19, Next.js & Performance
**Q7. Why did you use `useSyncExternalStore` for the theme toggle instead of `useState` + `useEffect`?**  
Calling `setState` synchronously inside `useEffect` triggers a second cascading render on mount and violates React 19's `react-hooks/set-state-in-effect` lint rule. `useSyncExternalStore` reads `localStorage` cleanly on the client, returns `"dark"` deterministically during SSR (preventing hydration mismatch), and listens to browser `storage` events so multiple open tabs stay in sync.

**Q8. Why does `<html>` include `suppressHydrationWarning`?**  
If a user previously selected light mode, `data-theme` updates on the client immediately after mount. `suppressHydrationWarning` prevents harmless attribute-mismatch warnings on `<html>` only (it does not silence children mismatches).

**Q9. How did you optimize the 18 MB of images, and why not serve the PNGs directly?**  
Serving 18 MB of raw 2688×1512 PNGs crushes mobile load time and Largest Contentful Paint (LCP). Resizing and encoding to WebP via `sharp` cut total payload to **506.6 KB (-97.2%)** while keeping sharp 1920×1080 backgrounds and a symmetrically cropped `816×238` logo. Originals stay untouched in `assests/`.

**Q10. Why add `priority` and `sizes="100vw"` to the hero `<Image>`?**  
`priority` preloads the hero background so it isn't lazy-loaded behind the fold (protecting LCP). `sizes="100vw"` tells the browser/Next.js image optimizer the exact rendered width so smaller mobile screens don't download desktop-sized pixels.

**Q11. Why did you keep `app/page.tsx` as a Server Component and move motion into `LandingContent`?**  
Next.js App Router ships zero JavaScript for Server Components. Keeping route metadata, layout shells, and static framing on the server minimizes the client JS bundle while confining Framer Motion and event handlers to Client Components.

**Q12. What was the `sharp` pipeline bug you hit while trimming the logo?**  
Chaining `.extract().trim()` threw `extract_area: bad extract area` because libvips reorders operations internally. Materializing the extracted region into a buffer via `.toBuffer()` before calling `.trim()` solved it cleanly.

### C. Accessibility & Animation
**Q13. How do you ensure animations never hurt accessibility or motion-sensitive users?**  
The entire app is wrapped in `<MotionConfig reducedMotion="user">`, and CSS keyframes (`.kb-live-dot`, `.kb-skeleton`) are turned off inside `@media (prefers-reduced-motion: reduce)`. Animations use GPU-composited `transform`/`opacity` only and never delay data updates.

**Q14. How does your `Input` component support screen readers?**  
It generates a unique ID with `React.useId()` connecting `<label htmlFor>`, sets `aria-invalid={Boolean(error)}`, links `aria-describedby` to either the error or hint message, and renders error text with `role="alert"` so screen readers announce validation failures immediately.

**Q15. Why include `:focus-visible` instead of `:focus` globally?**  
`:focus-visible` displays the crisp `#00D68F` outline for keyboard navigation (Tab/Enter/Space) without putting distracting focus rings around buttons after ordinary mouse clicks.

**Q16. How does the mobile menu support keyboard/assistive tech?**  
The toggle button exposes `aria-expanded={open}`, `aria-controls="mobile-nav"`, and dynamic `aria-label` (`Open menu` / `Close menu`), matching the animated `<nav id="mobile-nav">`.

### D. Forms, Validation & Auth Security
**Q17. Why use React Hook Form + Zod instead of manual `useState` form fields?**  
React Hook Form minimizes re-renders (uncontrolled inputs under the hood), and Zod gives one runtime + TypeScript schema (`z.infer<typeof registerSchema>`) with clean cross-field rules like matching `confirmPassword`.

**Q18. Why use `useWatch` in `RegisterForm` instead of `watch()`?**  
`useWatch` subscribes only to the `password` field needed for the strength meter, isolating re-renders and aligning cleanly with React 19 compiler/ESLint best practices.

**Q19. Why put `noValidate` on `<form>`?**  
Native HTML5 validation popups look inconsistent across browsers, ignore Midnight Cricket styling, and block custom accessible `role="alert"` messages. `noValidate` delegates all validation to Zod with consistent UI feedback.

**Q20. If you validate email and password on the frontend with Zod, why validate again on the Django backend?**  
Frontend validation is strictly for **user experience**, never security. Any attacker can bypass the browser using `curl` or Postman and send empty fields, duplicate emails, weak passwords, or `"role": "ADMIN"` directly to `/api/auth/signup`. The backend is always the security boundary.

**Q21. Why did your Login and Register forms show an honest 404 message instead of simulating a successful login?**  
Faking login success hides real integration issues and breaks assessment trust. Wiring straight to `POST /api/auth/login` and `POST /api/auth/signup` via `services/auth.ts` guarantees Stage 5 connects seamlessly with zero mock code left behind.

**Q22. Why do you never send a `role` field from the Registration form?**  
A user registering through the public UI must **always** receive the `FAN` role assigned server-side by Django. Sending or trusting a client-supplied `role` creates a critical privilege-escalation vulnerability.

---

### Real Engineering Catches Solved During Stage 2–3
1. **`sharp` pipeline order:** Chaining `.extract().trim()` threw `extract_area: bad extract area` — fixed by materializing `.toBuffer()` before `.trim()`.
2. **ESLint 10 `react-hooks/set-state-in-effect`:** Synchronous `setTheme()` in `useEffect` — fixed cleanly with React 19 `useSyncExternalStore`.
3. **Next.js 16 Cache Components prerender rule:** `new Date().getFullYear()` in `Footer` threw `blocking-prerender-current-time` — fixed with a deterministic static copyright year `2026` so `/` stays 100% statically prerendered.

## 6. Quick Revision Cheat Sheet

| Item | Exact Value |
| --- | --- |
| Primary bg / card / elevated | `#081525` / `#11243A` / `#172D46` |
| Accent / highlight / danger | `#00D68F` / `#F5B942` / `#FF5364` |
| Fonts | `Plus Jakarta Sans` + `JetBrains Mono` |
| Brand assets payload | `18.01 MB` → **`506.6 KB` (`-97.2%`)** |
| Added packages | `lucide-react`, `framer-motion`, `clsx`, `tailwind-merge`, `react-hook-form`, `zod`, `@hookform/resolvers` |
| Theme mechanism | `[data-theme="dark"|"light"]` + `useSyncExternalStore` + `@theme inline` |
| Motion accessibility | `<MotionConfig reducedMotion="user">` + CSS media query |
| Routes built | `/` (Landing), `/login`, `/register` |
| Auth contract wired | `POST /api/auth/login`, `POST /api/auth/signup` (backend arrives Stage 5) |
