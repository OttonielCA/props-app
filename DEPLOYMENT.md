# Deployment Guide for NBA Prop Scanner

This project is configured for a separated deployment: **Next.js Frontend on Vercel** and **FastAPI Backend on Render**.

## 1. Prerequisites
- GitHub Repository with the project code pushed.
- Accounts on [Vercel](https://vercel.com) and [Render](https://render.com).
- Supabase Project URL and Anon Key.
- TheOddsAPI Key.

---

## 2. Deploying the Backend (Render)
We will deploy the backend as a **Web Service** on Render.

1.  **Create New Web Service**:
    - Connect your GitHub repository.
    - **Root Directory**: `backend` (Important!)
    - **Runtime**: Python 3
    - **Build Command**: `pip install -r requirements.txt`
    - **Start Command**: `gunicorn -w 4 -k uvicorn.workers.UvicornWorker main:app`
    - **Instance Type**: Free (or Starter for persistent uptime).

2.  **Environment Variables**:
    Add the following variables in the Render Dashboard:
    - `PYTHON_VERSION`: `3.11.6` (Optional, `runtime.txt` handles this)
    - `ODDS_API_KEY`: Your key from TheOddsAPI.
    - `SUPABASE_URL`: Your Supabase Project URL.
    - `SUPABASE_KEY`: Your Supabase `service_role` key (or `anon` key if RLS allows write, but `service_role` is safer for backend).
    - `GOOGLE_API_KEY`: For AI explanations.
    - `FRONTEND_URL`: The URL of your Vercel deployment (e.g., `https://your-app.vercel.app`). *Add this AFTER deploying the frontend.*
    - `AUTO_START_ENGINE`: `true`

3.  **Free Tier Limitation**:
    - The free instance spins down after 15 minutes of inactivity.
    - The background scanner loop will pause when the instance sleeps.
    - Initial request after sleep may take ~50s.

---

## 3. Deploying the Frontend (Vercel)
We will deploy the frontend as a Next.js project.

1.  **Create New Project**:
    - Import your GitHub repository.
    - **Root Directory**: `frontend` (Click "Edit" next to Root Directory and select `frontend`).
    - **Framework Preset**: Next.js (Auto-detected).
    - **Build Command**: `next build` (Default).

2.  **Environment Variables**:
    Add the following variables in the Vercel Dashboard:
    - `NEXT_PUBLIC_API_URL`: The URL of your deployed Render backend (e.g., `https://your-app.onrender.com`).
    - `NEXT_PUBLIC_SUPABASE_URL`: Your Supabase Project URL.
    - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Your Supabase Anon Key.

3.  **Deploy**:
    - Click **Deploy**.

---

## 4. Final Configuration
1.  **Update CORS**: Once the Frontend is live, copy its URL (e.g., `https://nba-scanner.vercel.app`).
2.  **Update Backend**: Go to Render -> Environment Variables and add/update `FRONTEND_URL` with the Vercel URL.
3.  **Redeploy Backend**: Trigger a manual deploy on Render to apply the new environment variable.

## 5. Verification
- Open the Vercel URL.
- Login/Signup (uses Supabase Auth).
- Check the "System Console" at the bottom to see if the Backend is connected (it should show logs/status).
