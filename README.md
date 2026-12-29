# Plant Tracker

A personal web app for daily plant photos, measurements and care. The site runs on GitHub Pages. A Google Apps Script saves everything to Google Drive.

## Files

| File | What it is |
|---|---|
| `index.html`, `style.css`, `app.js` | The app |
| `manifest.webmanifest`, `sw.js` | Make the app installable and able to open offline |
| `config.js` | The Apps Script web app URL |
| `google-script/Code.gs` | The backend, with placeholder login details |
| `google-script/AI.gs` | Gemini health checks, predictions and monthly report |

## Set up

1. At [script.google.com](https://script.google.com), signed in to the plant tracker Gmail, create a project and paste in `google-script/Code.gs`.
2. Set `LOGIN_USER` in the script. In **Project settings > Script properties**, add `LOGIN_PASSWORD` with your password. Never commit the password, because this repo is public.
3. Choose `setup` in the function list, press **Run** and allow access.
4. **Deploy > New deployment > Web app**. Execute as **Me**, access **Anyone**. Copy the `/exec` URL.
5. Put that URL in `config.js`.
6. In the repo, open **Settings > Pages** and deploy from the `main` branch, `/ (root)`.

After changing the script, use **Deploy > Manage deployments > Edit > New version** so the URL stays the same.

## Install on a phone

- **Android (Chrome):** tap **Install app** on the login or home page, or use the ⋮ menu > **Install app**.
- **iPhone (Safari):** Share > **Add to Home Screen**.

Saving and AI checks need internet.

## Where data is stored

```
Plant Growth Project/
  Plant Data            Google Sheet: Plants, Growth, Care, Photos, AI Log
  Images/
    P001 Desert Rose/   P001_2026-12-29.jpg ...
```

Photos stay private in Drive. The `AI Log` tab holds the AI results.

## AI

Add `GEMINI_API_KEY` in **Project settings > Script properties**. Never commit the key. For automatic weekly checks, add a time-driven trigger for `weeklyChecks` on the Apps Script **Triggers** page.
