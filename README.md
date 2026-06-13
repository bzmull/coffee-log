# Coffee Log

A lightweight, mobile-first app for logging coffee brew sessions. Hosted on GitHub Pages, data stored in your own GitHub repo.

## Setup

### 1. Fork / create the app repo

Fork this repo (or copy the files into a new public GitHub repo). Enable GitHub Pages:
- Settings → Pages → Deploy from branch `main`, folder `/` (root)
- Your app URL will be `https://yourusername.github.io/coffee-log/`

### 2. Create a data repo

Create a **separate** GitHub repo for your data (e.g. `coffee-data`). It can be private. No files needed — the app will create `brews.json` automatically on first save.

### 3. Create a Personal Access Token (PAT)

1. Go to GitHub → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens**
2. Click **Generate new token**
3. Under **Repository access**, select your data repo only
4. Under **Permissions → Repository permissions**, set **Contents** to **Read and write**
5. Generate and copy the token

### 4. Configure the app

Open the app URL, tap the ⚙ gear icon, and fill in:
- **GitHub username** — your GitHub username (or org name)
- **Repository name** — your data repo name (e.g. `coffee-data`)
- **File path** — leave as `brews.json` unless you want a subfolder (e.g. `data/brews.json`)
- **Personal access token** — paste the token from step 3

Tap **Save & load brews**. The app connects to your data repo and you're ready to log.

> Your PAT is stored only in your browser's `localStorage` — it never leaves your device except to talk to the GitHub API.

## Sharing

The app repo contains zero personal data. To share the app structure with someone else:
- They fork the app repo
- They create their own data repo and PAT
- They configure the app with their own credentials

Their brews are completely separate from yours.

## Data format

Brews are stored as a flat JSON array in your data repo. Each entry:

```json
{
  "id": "uuid",
  "date": "2026-06-13",
  "roaster": "Blue Bottle",
  "bean": "Three Africas",
  "roast": "medium",
  "drinkType": "pourOver",
  "grinder": "Baratza Encore ESP",
  "grindSetting": "15",
  "waterTempF": 212,
  "rating": 4,
  "notes": "Slightly under-extracted, try coarser next time",
  "recipe": {
    "dose": 22,
    "yield": 360,
    "bloomTime": 30,
    "totalTime": "3:30"
  }
}
```

Supported drink types: `espresso`, `pourOver`, `chemex`, `aeropress`, `frenchPress`, `mokaPot`, `phin`, `siphon`, `coldBrew`, `turkishIbrik`, `clover`
