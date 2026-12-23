# POW

Short-video app: record, edit, post, message and go LIVE. Live at https://pow-279.pages.dev

- `web/` the app (plain JavaScript, no build step)
- `ios/` the iPhone app around it (Capacitor)
- `supabase/migrations/` the database and its access rules
- `tools/pack.py` packs `web/` into one Cloudflare Pages worker
- `codemagic.yaml` builds the IPA

## Make the IPA

1. In [Codemagic](https://codemagic.io/apps), add this repository and choose the `codemagic.yaml` setup.
2. Start the **POW iPhone app (IPA)** workflow on `main`.
3. Download `POW.ipa` from the build's artifacts.

The app needs iOS 17.5 or newer. The IPA is unsigned, so it has to be signed as you install it, for example with AltStore or Sideloadly. The App Store and TestFlight need a paid Apple Developer account and a signed build.

## Run it on a computer

`npm start`, then open http://localhost:8123. Add `?u=test` to keep everything in that browser instead of Supabase.
