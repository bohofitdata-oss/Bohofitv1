# Architecture rules

- Keep MCP tool definitions in `src/lib/mcp/tools/`, register them in `src/lib/mcp/index.ts`, and expose them through the TanStack Vite MCP plugin; this keeps the catalogue and generated endpoints aligned.
- Protect MCP with the app's OAuth issuer and forward each verified caller token through the existing user-scoped data helper; this preserves per-member RLS boundaries.
- Keep public studio facts and class display names in `src/lib/site-facts.ts`, separate from booking schedules and payment identifiers; presentation updates must not change transactional logic.
- Use the shared `TM` component for prominent trademark treatments; consistent superscripts avoid repeated inline styling.
- Reuse `TrainingEntry` for public beginner/advanced panels and pass the selected level through validated Group Classes search state; entry links must show the intended level without bypassing its eligibility warning.
- Keep intro video playback muted with a poster, explicit playback control and reduced-motion preference handling; the opening must remain usable without autoplay.
- Pass page-specific consultation times and concern notes as optional booking props, with defaults unchanged; UnPause and 50+ share slot configuration without altering inserts or notifications.
- Keep 50+ body-map focus data browser-safe and separate from its presentation; map dots, mobile chips and MCP use the same selection catalogue.
- Keep Group Classes plans in a shared catalogue used by the page and Razorpay handlers; derive server charge amounts from plan IDs, never browser prices.
- Keep class footage partitioned by level in the browser-safe format catalogue and combine both partitions for all-access; shared selectors and tests prevent cross-level leakage.
- Keep comparison standards in a browser-safe catalogue and treat unverified competitor cells as questions, not negative claims; this keeps public positioning evidence-led.
- Bind group membership checkout to a validated plan marker in the existing booking goal field and verify provider order amounts before marking paid; retain legacy booking plan enums and payment RPC.
- Keep paid Group Classes entry in a page-local modal using the existing payment and membership-terms components; the existing booking page remains the free-trial flow.
- Submit public trial requests through a validated server function with fixed booking state; never read private bookings back through anonymous browser access.
- Prefetch public routine/rulebook assets into blobs before enabling download buttons; synchronous clicks retain mobile browser download activation.
- Keep class operating rules and routine-level mapping in the browser-safe class-rulebook catalogue with tests; display changes must not alter membership terms or scheduling.
- Keep public Google review excerpts in a dated browser-safe snapshot with original wording and source link; one-off imports must not expose account data or require runtime credentials.
- Run progress score recalculation and consultation slot availability through server functions backed by service-only RPCs, with `attachSupabaseAuth` registered in `src/start.ts`; this avoids exposing `SECURITY DEFINER` reads to browser clients.