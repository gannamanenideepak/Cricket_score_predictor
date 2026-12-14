# 🚀 Deployment Guide — Cricket Score Predictor

This guide covers all methods to deploy the **Cricket Score Predictor** Streamlit web application.

---

## 🌟 Option 1: Streamlit Community Cloud (Recommended & Free)

Deploying to **Streamlit Community Cloud** takes less than 2 minutes and is permanently free.

### Step-by-Step Instructions:
1. **Push your changes to GitHub**:
   ```bash
   git add .
   git commit -m "Add Streamlit UI and deployment configuration"
   git push origin main
   ```

2. **Sign in to Streamlit Cloud**:
   - Go to [share.streamlit.io](https://share.streamlit.io/)
   - Sign in with your GitHub account (`gannamanenideepak`).

3. **Deploy the App**:
   - Click the **"New app"** button.
   - Set **Repository**: `gannamanenideepak/Cricket_score_predictor`
   - Set **Branch**: `main`
   - Set **Main file path**: `app.py`
   - (Optional) Customize the App URL under Advanced Settings.
   - Click **Deploy!** 🚀

Streamlit Cloud will automatically install dependencies from `requirements.txt` and launch your app.

---

## 🤗 Option 2: Hugging Face Spaces (Free)

Hugging Face Spaces offers free cloud hosting with GPU/CPU tiers.

1. Go to [huggingface.co/spaces](https://huggingface.co/spaces) and click **Create new Space**.
2. Name your space (e.g. `cricket-score-predictor`).
3. Select **Streamlit** as the Space SDK.
4. Set visibility to **Public**.
5. Push this repository's files to your Hugging Face Space repository:
   ```bash
   git remote add space https://huggingface.co/spaces/YOUR_USERNAME/cricket-score-predictor
   git push space main
   ```
6. Your Space will build and launch automatically!

---

## 🐳 Option 3: Docker Deployment

The repository includes a production-ready `Dockerfile` and `docker-compose.yml`.

### Build & Run with Docker:
```bash
# Build the Docker image
docker build -t cricket-score-predictor .

# Run the container
docker run -p 8501:8501 cricket-score-predictor
```

### Run with Docker Compose:
```bash
docker compose up -d
```
Access the application at `http://localhost:8501`.

---

## ☁️ Option 4: Render / Railway / Heroku

The repository includes a `Procfile` pre-configured for web processes:
```
web: streamlit run app.py --server.port=$PORT --server.address=0.0.0.0 --server.enableCORS=false --server.enableXsrfProtection=false
```

### Deploying on Render:
1. Go to [render.com](https://render.com/) and create a **Web Service**.
2. Connect your GitHub repository.
3. Configuration:
   - **Environment**: `Python 3` (or `Docker`)
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `streamlit run app.py --server.port=$PORT --server.address=0.0.0.0`
4. Click **Create Web Service**.

---

## 💻 Local Execution

To run the application locally anytime:

```bash
# 1. Install dependencies
pip install -r requirements.txt

# 2. Launch the Streamlit application
streamlit run app.py
```

The app will open automatically in your browser at `http://localhost:8501`.

---

## 📁 Key Deployment Files in Repository:
- [`app.py`](file:///Users/deepakgannamaneni/Desktop/Cricket_score_predictor/app.py) — Main Streamlit application
- [`model_engine.py`](file:///Users/deepakgannamaneni/Desktop/Cricket_score_predictor/model_engine.py) — Prediction & analytics engine
- [`requirements.txt`](file:///Users/deepakgannamaneni/Desktop/Cricket_score_predictor/requirements.txt) — Python dependencies
- [`.streamlit/config.toml`](file:///Users/deepakgannamaneni/Desktop/Cricket_score_predictor/.streamlit/config.toml) — Stadium visual theme and server settings
- [`Dockerfile`](file:///Users/deepakgannamaneni/Desktop/Cricket_score_predictor/Dockerfile) — Container build instructions
- [`docker-compose.yml`](file:///Users/deepakgannamaneni/Desktop/Cricket_score_predictor/docker-compose.yml) — Compose orchestration file
- [`Procfile`](file:///Users/deepakgannamaneni/Desktop/Cricket_score_predictor/Procfile) — Cloud process definition
