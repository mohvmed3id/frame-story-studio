# FRAME — Cinematic Story Studio for Letterboxd

**FRAME** is a full-stack creative studio web application that transforms your Letterboxd movie reviews, ratings, and film logs into high-resolution **1080 × 1920** Instagram Stories.

---

## Features

- **Letterboxd Integration**:
  - **Find my profile** (`/connect`): enter a public username, confirm the profile, and import it from Letterboxd's public RSS feed. No password or cookies. RSS holds only recent activity and has no older pages, and profile pages are not scraped.
  - **Full Archive Import (ZIP / CSV)**: upload your Letterboxd export `.zip` or `.csv` files for your whole history.
  - **Profile and film library** (`/profile`, `/library`): import status and retry, search, rating and year filters, sorting, pagination, reviewed and logged-only views.
- **TMDB Movie Integration**: Backend-proxied integration with The Movie Database (TMDB) API for searching films and retrieving posters, backdrops, release years, directors, cast members, production companies, and descriptions — plus a CORS-safe image proxy for crisp canvas PNG exports.
- **1080 × 1920 Story Editor (Fabric.js)**:
  - Fully editable elements: movie poster, profile picture, username, movie title, release year, half-star rating, freely resizable/movable review text, Letterboxd branding badge, custom text, and decorative cinema elements.
  - Exact transform controls (X, Y, width, height, rotation), typography inspector (10 curated Google Fonts, size, weight, alignment, line height, letter spacing, shadows), colors, opacity, alignment buttons, and magnetic alignment snap guides.
  - **6 Art-Directed Templates** (*Midnight Showcase*, *Editorial Magazine*, *Criterion Minimal*, *Cinema Ticket*, *Backdrop Noir*, *Critic's Quote*) that adapt automatically to your movie & review data.
  - **Layers Panel**: Select, rename, reorder z-index, show/hide, lock/unlock, and delete layers.
  - **Full Undo / Redo History**: Every canvas operation is tracked (`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y`).
  - **Exact 1080 × 1920 PNG Export**: Clean high-resolution PNG export preserving positions, rotations, fonts, shadows, and image fidelity.
- **Persistent Designs & Settings**: Save, reopen, duplicate, and delete designs; customize profile avatar, handle, branding defaults, and securely connect your TMDB credentials on the backend.

---

## Quick Start

### 1. Prerequisites
- **Node.js 20+** and **npm**

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Add your TMDB API key or Read Access Token (free at [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api)):
```env
PORT=4000
TMDB_READ_ACCESS_TOKEN=your_tmdb_v4_read_access_token
# or
TMDB_API_KEY=your_tmdb_v3_api_key
```
Set `DATABASE_URL` to store libraries in Postgres. Without it they go to an embedded database in `server/data/pg`, which a redeploy without a persistent volume erases.

> **Security Note**: TMDB credentials are stored exclusively on the backend and are never bundled into or sent to the frontend. You can also connect your TMDB key directly from **Settings → Connected Services**, which validates and stores it securely on the server in `.env.local`.

### 4. Run in Development
```bash
npm run dev
```
- Frontend Studio: `http://localhost:5173`
- Backend API: `http://localhost:4000`

### Tests
```bash
npm test
```

### 5. Build & Run for Production
```bash
npm run build
npm start
```
In production mode, the Express server serves both the `/api` routes and the compiled React frontend on `http://localhost:4000`.

---

## Exporting Your Letterboxd Data

1. Sign in to [letterboxd.com/settings/data/](https://letterboxd.com/settings/data/).
2. Click **Export Your Data** to download your `.zip` archive.
3. Open FRAME **Profile**, click **Import export**, and drop the `.zip` archive (or individual `reviews.csv` / `diary.csv` files).
4. Pick any review and click **Create Story** to open it in the Story Editor.
