# Home and Create use the local renderer

- **Symptom:** Deployed home-page previews failed with an unexpected end of JSON response.
- **Root cause:** The shared home/Create renderer depended on external Zhipu through `/api/jianpu`, which could return an empty response in deployment.
- **Fix:** Route home and Create preview/export rendering through local `/api/translate`; document this as a repository requirement.
- **Verification:** Both affected Douglas exercise scripts returned valid SVG from the local renderer.
