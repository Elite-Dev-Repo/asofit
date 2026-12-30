# Listing Pack Studio (working name)

Hanger shot in. Listing pack out.

For one-of-one thrift and resale sellers, starting with Nigerian Instagram
and WhatsApp okrika vendors. A brand photographs one hoodie and sells 500;
a reseller photographs one jacket and sells one jacket, so presentation
time is the margin. This turns the hanger or floor photo a seller already
took into a trusted listing pack in under a minute.

Product name is not decided yet. It lives in one constant,
`PRODUCT_NAME` in `lib/config.ts`.

## How it works

1. **Store mannequin, set once.** Upload one consented full-length portrait,
   or pick a sample base model placeholder (clearly labelled sample,
   demo only). Licensed base models replace the placeholders.
2. **Batch upload up to 20 garment photos** with title, category, size,
   condition, price, flaw note and measurements per item.
3. **Preflight before any credit is spent.** Silent fixes: resize to
   about 1600px, convert to JPEG, compress under 4 MB, EXIF orientation.
   Warnings for low resolution, framing and darkness. Footwear, bags and
   jewellery are rejected with a reason, because they cannot be placed
   on a model yet. A title is required, it improves garment placement.
4. **Generate.** Demo mode is the default: packs are assembled with a
   clearly labelled demo preview and no credits are spent. Real
   generation is opt-in per batch with an explicit credit confirmation,
   then Clothsy AI puts each garment on the seller's mannequin,
   1 credit per finished item, failed items refunded, idempotency key
   per item, sequential queue.
5. **Match check.** Preview beside the real photo. Approve, regenerate
   once, or drop the preview and keep the cleaned real pack.
6. **Listing pack.** Preview labelled on-image and in caption, original
   real photo always included, measurements card, copy-paste caption
   with disclosure, exports sized for Instagram 4:5, WhatsApp 9:16
   and square 1:1.

## The honesty rule

The preview shows drape and proportion. It is never evidence of
condition, exact colour, or fit. Colour comes from the real photo,
condition from the flaw note, fit from measurements. Every pack says so.

## Pricing shape

First 10 packs free, then pay per pack or bundles of 50 / 200 / 500.
Sellers only pay for packs they approved.

## Environment variables

Server only, set in the hosting dashboard. Never commit env files.

| Variable | Purpose |
| --- | --- |
| `CLOTHSY_API_KEY` | Clothsy try-on API key, from the Clothsy platform under Developer API |

## Run locally

```bash
npm install
npm run dev                  # http://localhost:3421, demo mode by default
```

## API

- `POST /api/pack-tryon` — real Clothsy try-on for one item. Multipart:
  `garment`, `mannequin` (JPEG/PNG up to 4 MB), `title`,
  `idempotencyKey`, `consent=true`, and `enableReal=true` from the
  seller's explicit opt-in. Without `enableReal=true` it refuses, so
  demo traffic can never spend a credit.
- `GET /api/status` — whether a Clothsy key is configured. Demo is the
  UI default either way.

Consent is required before any real generation: adult mannequin, own or
licensed photo, agree to AI try-on processing. AI previews are labelled
on the image and in the caption. Demo previews are labelled as demo.
