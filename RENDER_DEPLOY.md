# Render Deployment Guide (API + Pixel-Art Web)

Deploy the **API first**, then the **Static Site**, then link their URLs.

---

## Step 1: Deploy the FastAPI Service (`cricket-score-predictor-api`)

1. Push this repository to GitHub (see git commands below).
2. In the [Render Dashboard](https://dashboard.render.com/), click **New → Blueprint** (or **New → Web Service**).
   - **Runtime:** Python 3 (`PYTHON_VERSION=3.10.14`)
   - **Plan:** Free
   - **Build Command:** `pip install -r api/requirements.txt`
   - **Start Command:** `uvicorn api.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/health`
3. Wait for the first deploy to finish and copy your API's public URL (for example, `https://cricket-score-predictor-api.onrender.com`).

---

## Step 2: Deploy the Static Site (`cricket-score-predictor-web`)

1. In Render, create or configure the Static Site from the same repository (or use the Blueprint `render.yaml`).
   - **Build Command:** `cd web && npm install && npm run build`
   - **Publish Directory:** `web/dist`
   - **Rewrite Rule:** `/*` → `/index.html`
   - **Environment Variable:** Set `VITE_API_URL` to your Step 1 API URL (e.g., `https://cricket-score-predictor-api.onrender.com`).
2. Trigger a deploy and copy your Static Site's public URL (for example, `https://cricket-score-predictor-web.onrender.com`).

---

## Step 3: Update CORS (`ALLOWED_ORIGINS`) on the API

1. Go back to `cricket-score-predictor-api` → **Environment** in Render.
2. Set `ALLOWED_ORIGINS` to your Step 2 Static Site URL (comma-separated if you have multiple domains, no trailing slash), e.g.:
   ```
   https://cricket-score-predictor-web.onrender.com
   ```
3. Save changes so Render restarts the API with the updated CORS allowlist.

---

## Local Development

```bash
# Terminal 1: API
uvicorn api.main:app --reload --port 8000

# Terminal 2: Web (copy web/.env.example to web/.env first)
cd web && npm install && npm run dev
```
