# GenAI Mock Interview Platform — PostgreSQL Edition

A full-stack mock interview application built with a plain HTML/CSS/JavaScript frontend and a Node.js/Express backend. It includes signup/login, profile management, resume builder and preview, ATS-style resume-content analysis, HR and Technical interviews at three difficulty levels, Gemini-powered question generation and answer evaluation, browser speech recognition and synthesis, MediaPipe face/pose landmark analysis, OpenCV.js video-frame quality analysis, feedback history, and a dashboard.

## Database migration

The active backend now uses PostgreSQL through the `pg` package. It no longer uses MongoDB. The database module creates these tables automatically on first successful connection:

- `users`
- `resumes`
- `interviews`
- `feedback`
- `atsScores`

The application stores each record as JSONB to preserve the existing application data shape while using PostgreSQL UUID primary keys. This keeps the existing frontend response formats and application features intact. A new Neon database starts empty; MongoDB records are not automatically imported.

## Prerequisites

- Node.js 20 or newer
- A Neon PostgreSQL database (recommended) or another PostgreSQL database
- Google AI Studio Gemini API key for Gemini-generated questions and semantic evaluation
- Chrome or Edge; allow camera and microphone permissions
- Internet access for browser-loaded MediaPipe/OpenCV libraries

## Configure Neon / PostgreSQL

1. Create a project at https://neon.tech.
2. In the Neon dashboard, select **Connect**.
3. Choose the `main` branch, your database (commonly `neondb`) and a database role.
4. Copy the pooled connection string. Keep it private.
5. In the project root, create `.env`:

```bash
cp .env.example .env
```

6. Add your actual credentials:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require
GEMINI_API_KEY=your_actual_google_ai_studio_key
GEMINI_MODEL=gemini-3.6-flash
NODE_ENV=development
PORT=5050
```

Do not commit `.env` or expose these credentials in frontend files or screenshots. `.env` is ignored by Git.

## Install and run locally

Run from the folder containing `package.json`:

```bash
npm install
npm test
npm start
```

The backend listens on `http://localhost:5050` locally. On startup it connects to PostgreSQL and creates the five tables and indexes if they do not exist.

In VS Code, right-click the root `index.html` and choose **Open with Live Server**. Do not open HTML files using a `file://` URL.

Verify the backend and database:

```bash
curl -i http://localhost:5050/api/test
curl -i http://localhost:5050/api/health
```

A healthy response from `/api/health` includes `backend: "ready"`, `database: "connected"` and `geminiConfigured: true` when the Gemini key is configured.

## Gemini model

`GEMINI_MODEL` is read from `.env`. Use a model that is available to your Google AI Studio API key and supports `generateContent`. The default above is the model selected during the project setup; change it if your account's model list differs.

If Gemini is unavailable or quota is exhausted, the app uses its existing built-in question bank and clearly labelled local evaluation fallback. The fallback is not semantic Gemini evaluation.

## Render deployment

This project can be deployed as two Render services from the same GitHub repository.

### Backend — Render Web Service

- **Root Directory:** `.` (repository root)
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Environment:** Node

Set these environment variables in Render:

- `DATABASE_URL` — Neon connection string
- `GEMINI_API_KEY` — Gemini API key
- `GEMINI_MODEL` — available Gemini model
- `NODE_ENV` — `production`

Render provides the `PORT` variable automatically; the backend uses `process.env.PORT` and falls back to `5050` locally.

### Frontend — Render Static Site

- **Root Directory:** `.` (repository root)
- **Build Command:** leave blank
- **Publish Directory:** `.`

After creating the backend service, open `assets/js/config.js` and replace `https://YOUR-RENDER-BACKEND.onrender.com` with the actual backend URL. Commit and push the change, then deploy/redeploy the static site.

The frontend's API requests use `window.API_BASE_URL` from this single configuration file. For local Live Server, it automatically uses `http://localhost:5050`.

The backend currently enables CORS for frontend requests. For a stricter production setup, configure CORS to allow only your Render static-site domain.

## Functional test checklist

1. Create an account and log in.
2. Update profile details and refresh to verify persistence.
3. Create and save a resume; open its preview.
4. Run ATS analysis and verify the score is saved.
5. Start HR and Technical interviews at different difficulty levels.
6. Test microphone speech recognition and spoken questions.
7. Allow camera access and check MediaPipe/OpenCV processing.
8. Complete an interview and verify Gemini evaluation or the clearly labelled fallback.
9. Open feedback and dashboard; refresh and verify records persist.
10. Create a second account and verify account-specific records remain separate.

## Important limitations

- The ATS score is a local resume-content heuristic, not a score from a commercial ATS vendor.
- Face, eye-contact, posture and frame-quality indicators are approximate technical measurements; they are not definitive measures of confidence or personality.
- Speech recognition/synthesis and camera analysis depend on browser support, permissions, hardware and CDN access.
- A new Neon database starts empty. Existing MongoDB users, resumes, interviews and feedback require a separate export/import migration if they must be retained.
