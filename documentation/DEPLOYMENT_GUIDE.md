# Deployment Guide (Railway + Android APK)

## 1. Railway Services Architecture

| Service | Directory | Purpose |
|---|---|---|
| Service 1 | `backend/` | Node.js 20 / Express REST API |
| Service 2 | Railway MySQL | Managed MySQL 8 database |
| Service 3 | `salesperson-dashboard/` | Static web hosting (Nginx / Serve) |
| Service 4 | `admin-dashboard/` | Static web hosting (Nginx / Serve) |

## 2. Backend Deployment on Railway
1. Push the repository to GitHub (`.env` is excluded via `.gitignore`).
2. Create a new Railway project and add a **MySQL** service.
3. Add a **GitHub Repo** service with Root Directory set to `backend`.
4. Configure Environment Variables on the Backend service:
   - `PORT=5000`
   - `NODE_ENV=production`
   - `MYSQL_URL=${{MySQL.MYSQL_URL}}` (or `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_PORT` mapped from Railway MySQL variables)
   - `JWT_SECRET=<64-char random hex>`
   - `QR_SECRET=<64-char random hex>`
   - `QR_EXPIRY_MINUTES=30`
   - `RAZORPAY_KEY_ID=<rzp_test_...>`
   - `RAZORPAY_KEY_SECRET=<secret>`
   - `RAZORPAY_WEBHOOK_SECRET=<webhook_secret>`
   - `CORS_ORIGIN=https://salesperson.up.railway.app,https://admin.up.railway.app`
5. Build Command: `npm install`  
   Start Command: `npm start`
6. Initialize the MySQL schema & seed data once by running `npm run db:seed` via Railway CLI (`railway run npm run db:seed`) or importing `database/schema.sql` and `database/sample-data.sql`.
7. Generate a public HTTPS domain for the backend and verify `GET https://<your-backend-domain>/api/health`.

## 3. Web Dashboards Deployment
- Deploy `salesperson-dashboard/` and `admin-dashboard/` as separate static web services (or serve with `npx serve -s .`).
- Update `API_BASE_URL` in `salesperson-dashboard/js/config.js` and `admin-dashboard/js/config.js` to `https://<your-backend-domain>/api` (or set it from the Login screen's **Backend API URL** field).

## 4. Flutter Android APK / AAB Build
1. Ensure `flutter doctor` passes cleanly.
2. Update `defaultBaseUrl` in `customer-app/lib/config/api_config.dart` to `https://<your-backend-domain>/api`.
3. Run:
   ```bash
   cd customer-app
   flutter pub get
   flutter build apk --release
   ```
   Output APK: `customer-app/build/app/outputs/flutter-apk/app-release.apk`
4. For Google Play Store:
   ```bash
   flutter build appbundle --release
   ```
