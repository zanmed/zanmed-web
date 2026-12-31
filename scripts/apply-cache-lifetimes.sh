#!/usr/bin/env bash
# Sets cache lifetimes for the catalogue and shared layout to "days".
# Safe to run more than once. Run from the project root (Git Bash is fine).
#
# Why: with cacheLife("default") (15 min) or "hours", every page that includes the
# footer/header data was re-rendered and re-written to Vercel's cache every 15-60 minutes,
# even though the data only changes when you edit it in the admin. Every admin edit
# already clears the matching tag (updateTag / revalidateTag), so a longer lifetime
# does not delay edits; it only removes pointless refreshes.
set -euo pipefail

# Catalogue + shared-layout data: tags are cleared by the admin actions, so 1 day is safe.
DAYS_FILES=(
  lib/data/categories.ts
  lib/data/collections.ts
  lib/data/hero-slides.ts
  lib/data/llms.ts
  lib/data/products.ts
  lib/data/search.ts
  lib/data/sitemap.ts
  components/site/ideas.tsx
)
for f in "${DAYS_FILES[@]}"; do
  [ -f "$f" ] || { echo "missing: $f"; exit 1; }
  sed -i -E 's/cacheLife\("(default|hours)"\)/cacheLife("days")/g' "$f"
done

# WhatsApp leads: new leads from customers do NOT invalidate this cache, so it must stay short
# or new leads would not show in the admin for a day.
f=lib/data/whatsapp-orders.ts
[ -f "$f" ] || { echo "missing: $f"; exit 1; }
sed -i -E 's/cacheLife\("(default|hours|days)"\)/cacheLife("minutes")/g' "$f"

echo "Cache lifetimes updated. Remaining profiles in use:"
grep -rhoE 'cacheLife\("[a-z]+"\)' lib components app | sort | uniq -c