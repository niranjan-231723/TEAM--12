# UI Polish — Branch `ui/polish`

Branch: `ui/polish` (branched from `fix/backend-hardening`). No merge and no push.

## What changed

### Design language
- Added a minimal warm dark palette: near-black charcoal background, bone-white text, one warm amber accent (`#e0a35f`), and restrained borders. Green/red are limited to the existing status/error use.
- Added `Instrument Serif` for display headings and brand; Inter for UI text; JetBrains Mono for numbers and metadata.
- Page headings now use the serif display face; the brand uses the same serif with the period in the accent color.
- The 3D hero scene is kept, but its colors and surfaces were aligned to the warm palette.

### Content and copy
- Rewrote page descriptions per view; removed the old awkward map of per-page subtitle strings.
- Fixed grammar and redundant wording:
  - “0 solutions” / “1 solution” / “N solutions” now pluralize correctly.
  - File/test counts now read “1 file”, “2 files”, “1 test”, “3 tests”.
  - CI status is normalized: “CI passed”, “CI failed”, “CI pending”, “CI not run”.
  - “Not selected” was replaced by meaningful labels: “Selected”, “Eligible”, or “Ineligible”.
  - Empty states now explain what to do.
  - Compare-result count uses correct pluralization.
  - Modal copy now says “This will merge/close pull request #N on GitHub immediately.”
  - Error dismiss uses a plain `×` instead of a close-icon SVG.
- API offline message changed from “backend … port 5000” to “Cannot reach the API. Check that the backend is running.”

### Layout and structure
- Added a quiet progress line (1px, amber) that appears only while a request is busy.
- Issue, pull request, and history rows now have a monospace index/number column (`#12`, `01`, …), giving list rows a more deliberate editorial structure instead of generic icon-less flex rows.
- Issues and pull requests pages now have clear panel headings (“All open issues” / “All open pull requests”) instead of a count-only header.
- History section heading is now “Recent comparisons”.
- Compare selection panel has a small uppercase kicker “New comparison”.
- Solution status labels are more informative.
- Removed the unused icon system (`paths` and `Icon`) — there are no AI-style generic icons left.

### Responsive
- Mobile refinements:
  - `h1` steps down to 42px at ≤900px and 36px at ≤600px.
  - Solution cards stack their title and status on narrow screens.
  - List rows use tighter gaps and shorter number column on ≤600px.
  - The repository chip is hidden at ≤420px to prevent overflow at small widths.
- Kept and verified existing breakpoints for the top navigation, 3D scene, stats, and forms.

## Verification
- `cd project/frontend && npm run build` succeeds.
- Backend tests are unaffected (33 pass) because only frontend files changed.

## Note
The backend hardening branch (`fix/backend-hardening`) remains separate and unchanged by this UI pass.
