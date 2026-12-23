# AsoFit

See yourself in the cloth, then turn around in 3D — before the tailor cuts.

Upload 2–4 photos of yourself (front, left, back, right), pick a Nigerian cloth
style (aso-ebi, agbada, ankara, adire, satin), and AsoFit:

1. Runs a virtual try-on on every angle you uploaded (Clothsy API), so each
   view shows you wearing the outfit. Try-on images are AI-generated and
   labelled on screen.
2. Builds a 3D model from those dressed views that you can drag to rotate
   and zoom. Engine order: Hunyuan3D multiview on a free Hugging Face GPU
   Space first (no key needed), Tripo multiview-to-3D as backup when its
   API key is set.
3. Falls back to a drag-to-rotate turntable of the dressed views if 3D
   generation is unavailable or fails.
4. Turns optional height/chest/waist measurements into a size suggestion and
   a copyable tailor sheet.

## Demo mode

With no Clothsy key set, the app runs in a clearly labelled demo mode:
sample dressed views and a sample 3D model, never presented as your result.
Hunyuan3D needs no key, so once real dressed views exist the 3D step is real
even without a Tripo key.

## Environment variables

Set these on the server only (never in client code):

| Variable | Purpose |
| --- | --- |
| `CLOTHSY_API_KEY` | Clothsy try-on API key (`clothsy_live_…`), from the Clothsy platform under Developer API |
| `HF_TOKEN` | Optional. Raises the free Hunyuan3D GPU quota |
| `HUNYUAN_SPACE_URL` | Optional. Override the Hunyuan3D Space host |
| `TRIPO_API_KEY` | Optional backup. Tripo OpenAPI key, from platform.tripo3d.ai |

## Run locally

```bash
npm install
# create .env.local with the variables above, or skip it for demo mode
npm run dev                  # http://localhost:3421
```

Note: in real (non-demo) mode the garment image URL sent to Clothsy must be

- `POST /api/tryon` — validates consent, front photo required, 2–4 JPEG/PNG
  photos up to 4 MB. Uploads each photo to Clothsy `POST /images`, starts
  `POST /tryons` with the garment image URL and `consent: true`, polls
  `GET /tryons/{id}` until each view succeeds.
- `POST /api/model` — uploads the dressed views to the Hunyuan3D Space
  (`tencent/Hunyuan3D-2.1`, `generation_all` multiview slots front/back/
  left/right) and joins its free GPU queue. If that cannot start and
  `TRIPO_API_KEY` is set, falls back to Tripo
  `POST /v3/generation/multiview-to-model`.
- `GET /api/model?taskId=…` — polls the engine queue (Hunyuan3D queue
  stream read in a bounded window per poll, or Tripo task status) and
  returns a same-origin proxy URL for the GLB. The response names the
  engine and carries honest queue status text for the UI.
- `GET /api/model-file?url=…` — streams the GLB from the 3D engine hosts
  only (`*.hf.space`, Tripo).
- `GET /api/status` — reports whether keys are set (demo vs live).

Consent is required before any upload: the person must be an adult, the
photos must be their own, and they agree to processing for try-on and 3D
generation.
