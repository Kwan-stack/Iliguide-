# Deployment and scope notes (fix phase)

## Deployment
- The old live site (`iliguide-7yzgn8irv-kwan24.vercel.app`) is older than `main` on this fork. Findings made on it may already be fixed in `main`.
- After merging the open PRs, redeploy the Vercel project `iliguide-my-copy-vn88` from `main`, then run the short live check: Cancel Booking on a test booking, a PWD rejection through to the visitor notice, one duty-shift display, the logbook print preview, the Reports "Expired" column, and a free Mimbalot booking's QR on the Tickets page.
- Database migrations in `supabase/migrations/` must be applied before the new build is used (three were applied to project `xiyybsijpdrrkufwphuv`: admin cancellation, PWD rejection notification, expired booking count).

## Out of scope (documented, no code)
- **Gatekeeper receipt / life-jacket step (W18-G5).** Payments are collected by the City Treasurer; site staff do not collect entrance money, and Timoga issues its own paper ticket. SRS BR-23 and SC-07 treat receipting as external.
- **Sikyop route, package, briefing and flashlight fields (W25-G3).** No Sikyop interview exists and the SRS does not list them as requirements.
- **Timoga not visible to the Tourism Office (W11-1, O7).** By design: Timoga is privately run with its own Site Administrator; the Office manages Tinago, Mimbalot and Sikyop.
- **Visitor limit.** No destination has an official visitor limit, so screens show "No approved limit set" unless the Office sets one.
