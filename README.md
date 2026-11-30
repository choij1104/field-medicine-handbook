# Field Medicine Handbook

Offline, evidence-based first aid for adults when help is delayed.
Publisher: HAKOYA LLC dba Auravyx Systems. App ID: `com.hakoyallc.fieldmedicine`.

## Layout
- `content/` — chapters, sources, kit (the single source for the app and the companion book)
- `src/` — app shell, CSS, JS
- `build.py` — validates content (every item cites a known source) and builds `index.html` and `www/`
- `.github/workflows/` — `ios.yml` (TestFlight) and `android.yml` (signed AAB), manual trigger

## Content rule
No step enters `content/chapters.json` without its primary source read first. Sources and the date they were checked are in `content/sources.json` and shown in the app.

## Build
```
python3 build.py
```

## Store secrets (entered by the owner in GitHub Settings → Secrets → Actions)
iOS (automatic signing, same as TOXCARD): `APPSTORE_API_KEY_ID`, `APPSTORE_API_ISSUER_ID`, `APPSTORE_API_PRIVATE_KEY` (.p8 text), `APPLE_TEAM_ID`
Android: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`

## Disclaimer
General first aid information from published guidelines. Not medical advice, not a diagnosis, and not a substitute for 911, Poison Help (1-800-222-1222), or training.
