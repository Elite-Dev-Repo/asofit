# AsoFit

Your cloth. Your body. Turn around in 3D — before the tailor cuts.

Upload your own cloth style image (no catalogue, no presets) plus 2–4 photos
of yourself (front, left, back, right), and AsoFit:

1. Runs a virtual try-on on every angle in your uploaded cloth (Clothsy API).
   Try-on images are AI-generated and labelled on screen.
2. An agent analyzes the images in your browser — cloth palette, skin tone,
   hair, body proportions, hem and sleeve read — using pixel analysis on
   canvas. No hosted LLM is claimed or used for this step.
3. Constructs an SVG model that looks like you: your actual silhouette is
   traced from each photo (border-colour background segmentation, contour
   tracing, smoothing), filled with your photo, your real face and hair
   mapped on top, and the garment region textured with real cloth cropped
   from your upload. Drag to rotate a full 360 degrees — traced angle
   layers crossfade and narrow with shifting shading. Auto-rotate and zoom
   included. If no clean silhouette can be traced (busy background), it
   falls back to a measured parametric model and says so on screen.
   Plain-background, full-length photos trace best.
4. Photo turntable of the dressed views as a secondary tab, plus an optional
   photoreal GLB attempt (Hunyuan3D free GPU first, Tripo backup) that never
   blocks the SVG model.
5. Optional height/chest/waist measurements become a size suggestion and a
   copyable tailor sheet.

## Demo mode

With no Clothsy key set, dressed views are clearly labelled samples (your
cloth image), never presented as a try-on. Agent analysis and SVG
construction still run for real on your uploads.

## Environment variables

Server only, set in the hosting dashboard. Never commit env files.

| Variable | Purpose |
| --- | --- |
| `CLOTHSY_API_KEY` | Clothsy try-on API key, from the Clothsy platform under Developer API |
| `HF_TOKEN` | Optional. Raises the free Hunyuan3D GPU quota for the GLB attempt |
| `HUNYUAN_SPACE_URL` | Optional. Override the Hunyuan3D Space host |
| `TRIPO_API_KEY` | Optional GLB backup. Tripo OpenAPI key |

## Run locally

```bash
npm install
npm run dev                  # http://localhost:3421, demo mode without keys
```

## API

- `POST /api/tryon` — multipart: `cloth` image, person photos
  (`front` required, 2–4 total, JPEG/PNG up to 4 MB), `consent=true`.
  Uploads cloth + photos to Clothsy, try-on per view, polls to completion.
- `POST /api/model` / `GET /api/model?taskId=…` — optional GLB generation
  (Hunyuan3D Space queue, Tripo fallback), honest queue status.
- `GET /api/model-file?url=…` — same-origin GLB proxy, engine hosts only.
- `GET /api/status` — demo vs live.

Consent is required before any upload: adult, own photos, agree to
processing for virtual try-on.
