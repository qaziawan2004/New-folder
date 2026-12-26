# Water Crises Alert

Community reports for Karachi water shortages, leakages, and flooding, with a live map and admin status updates.

## Accounts and ratings

The map and public reports can be viewed without signing in. Users create an account with their name, father's name, email, and password to submit reports, confirm issues, and rate resolved reports. Passwords are stored as bcrypt hashes (existing scrypt hashes continue to work). Sign-in requires the email and password followed by a one-time code sent to that email; codes expire after 10 minutes and allow up to five attempts. Configure SMTP on the API server to deliver sign-in codes. Admin access is separate and uses the server's `ADMIN_PASSWORD`; the admin view can update report status and review rating details. There is no default admin password.

## Run locally

1. Install dependencies in `client` and `server` with `npm install`.
2. Copy `server/.env.example` to `server/.env` and set `MONGO_URI`, `ADMIN_PASSWORD`, `JWT_SECRET`, and the SMTP settings (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`).
3. Start MongoDB.
4. In `server`, run `npm start`.
5. In `client`, run `npm run dev` and open the URL Vite prints.

The local API runs on `http://localhost:5170`. The admin login password must exactly match `ADMIN_PASSWORD` in the server environment; a 401 response means the password did not match.

## Deploy to Vercel

Deploy the frontend and API as two Vercel projects from this repository:

### API project

1. Import the repository and set **Root Directory** to `server`.
2. Create/connect a MongoDB database reachable from Vercel.
3. Create a Vercel Blob store with public access for report photos and connect it to this project with `BLOB_READ_WRITE_TOKEN`.
4. Add these Vercel environment variables:
   - `MONGO_URI`: the production MongoDB connection string.
   - `ADMIN_PASSWORD`: a strong admin password.
   - `JWT_SECRET`: a long, randomly generated secret.
   - `CLIENT_ORIGIN`: the deployed frontend origin, such as `https://your-app.vercel.app`.
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`: credentials and sender address for an SMTP account that can send sign-in codes. Set `SMTP_SECURE=true` when using implicit TLS (commonly port 465); port 587 uses `false`.
5. Deploy and verify `https://your-api.vercel.app/healthz` returns `{"status":"ok"}`.

### Frontend project

1. Import the same repository as a second Vercel project and set **Root Directory** to `client`.
2. Add `VITE_API_URL` with the deployed API origin only, such as `https://your-api.vercel.app` (no trailing slash and no `/api`). Do not set it to the frontend URL.
3. Deploy. If the frontend URL changes, update `CLIENT_ORIGIN` in the API project and redeploy it.

Vercel builds `VITE_API_URL` into the frontend, so set it before deploying and redeploy after changing it. The current frontend-only deployment does not provide API routes: if `/api/reports` on the frontend URL returns the app's HTML page, deploy the API project above and point `VITE_API_URL` to that API's origin. The admin login uses the API project's `ADMIN_PASSWORD`; an HTTP 401 means the submitted password did not match that environment variable. Change the variable in Vercel rather than disabling authentication.

After both projects are deployed, verify the API project's `/healthz` returns `{"status":"ok"}` and `/api/reports` returns JSON. Set the frontend's `VITE_API_URL` to the API project's origin (not the frontend URL), then redeploy the frontend so the value is included in its build.

New production photo uploads are stored in Vercel Blob because Vercel function filesystems are temporary. Existing local files under `server/uploads` are not migrated automatically.
