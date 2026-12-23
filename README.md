# AsoFit

See yourself in the cloth, then turn around in 3D — before the tailor cuts.

Upload 2–4 photos of yourself (front, left, back, right), pick a Nigerian cloth
style (aso-ebi, agbada, ankara, adire, satin), and AsoFit:

1. Runs a virtual try-on on every angle you uploaded (Clothsy API), so each
   view shows you wearing the outfit. Try-on images are AI-generated and
   labelled on screen.
2. Builds a 3D model from those dressed views (Tripo multiview-to-3D) that
   you can drag to rotate and zoom.
3. Falls back to a drag-to-rotate turntable of the dressed views if 3D
   generation is unavailable or fails.
4. Turns optional height/chest/waist measurements into a size suggestion and
   a copyable tailor sheet.

## Demo mode

With no API keys set, the app runs in a clearly labelled demo mode: sample
dressed views and a sample 3D model, never presented as your result. Adding
the keys below switches on the real pipeline with no code change.

## Environment variables

Set these on the server only (never in client code):

| Variable | Purpose |
| --- | --- |
| `CLOTHSY_API_KEY` | Clothsy try-on API key (`clothsy_live_…`), from the Clothsy platform under Developer API |
| `TRIPO_API_KEY` | Tripo OpenAPI key, from platform.tripo3d.ai |

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in keys, or leave blank for demo mode
npm run dev                  # http://localhost:3421
```

Note: in real (non-demo) mode the garment image URL sent to Clothsy must be

- `POST /api/tryon` — validates consent, front photo required, 2–4 JPEG/PNG
  photos up to 4 MB. Uploads each photo to Clothsy `POST /images`, starts
  `POST /tryons` with the garment image URL and `consent: true`, polls
  `GET /tryons/{id}` until each view succeeds.
- `POST /api/model` — sends the dressed views to Tripo
  `POST /v3/generation/multiview-to-model` as view-keyed inputs
  (`front`/`left`/`back`/`right`, model `v3.1-20260211`).
- `GET /api/model?taskId=…` — polls Tripo `GET /v3/tasks/{task_id}` and
  returns a same-origin proxy URL for the GLB, because Tripo model URLs
  expire quickly.
- `GET /api/model-file?url=…` — streams the GLB from Tripo hosts only.
- `GET /api/status` — reports whether keys are set (demo vs live).

Consent is required before any upload: the person must be an adult, the
photos must be their own, and they agree to processing for try-on and 3D
generation.
