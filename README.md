# Smart Shopping Cart with Mobile Barcode Scanning and QR-Based Checkout System

A complete software-based smart retail system enabling customers to scan product barcodes with their smartphones, manage a digital cart, pay securely via Razorpay (Test Mode), receive a PDF tax invoice, and present a single-use, time-limited HMAC-SHA256 QR pass at the store exit.

## Project Structure

- [backend/](file:///Users/kaustubhmanoharpawar/Downloads/Smart_Shopping_Cart/backend) — Node.js / Express REST API, MySQL 8 integration, Razorpay verification, PDFKit invoice generator, `bwip-js` barcode generator, and HMAC QR security.
- [customer-app/](file:///Users/kaustubhmanoharpawar/Downloads/Smart_Shopping_Cart/customer-app) — Flutter 3.x Android customer application (`mobile_scanner`, `qr_flutter`, `razorpay_flutter`, `provider`).
- [salesperson-dashboard/](file:///Users/kaustubhmanoharpawar/Downloads/Smart_Shopping_Cart/salesperson-dashboard) — Browser dashboard for product management, barcode label printing, inventory adjustments, and camera-based QR exit verification (`html5-qrcode`).
- [admin-dashboard/](file:///Users/kaustubhmanoharpawar/Downloads/Smart_Shopping_Cart/admin-dashboard) — Browser dashboard for staff accounts, categories, products, inventory audit logs, orders, payments, reports, and store settings.
- [database/](file:///Users/kaustubhmanoharpawar/Downloads/Smart_Shopping_Cart/database) — MySQL 8 schema ([schema.sql](file:///Users/kaustubhmanoharpawar/Downloads/Smart_Shopping_Cart/database/schema.sql)) and sample seed data ([sample-data.sql](file:///Users/kaustubhmanoharpawar/Downloads/Smart_Shopping_Cart/database/sample-data.sql)).
- [documentation/](file:///Users/kaustubhmanoharpawar/Downloads/Smart_Shopping_Cart/documentation) — [API_DOCUMENTATION.md](file:///Users/kaustubhmanoharpawar/Downloads/Smart_Shopping_Cart/documentation/API_DOCUMENTATION.md), [DATABASE_DESIGN.md](file:///Users/kaustubhmanoharpawar/Downloads/Smart_Shopping_Cart/documentation/DATABASE_DESIGN.md), [DEPLOYMENT_GUIDE.md](file:///Users/kaustubhmanoharpawar/Downloads/Smart_Shopping_Cart/documentation/DEPLOYMENT_GUIDE.md), and [postman_collection.json](file:///Users/kaustubhmanoharpawar/Downloads/Smart_Shopping_Cart/documentation/postman_collection.json).

## Quick Start

### 1. Database & Backend Setup
1. Ensure MySQL 8 is running locally.
2. Configure `backend/.env` (see `backend/.env.example`) with your MySQL credentials, `JWT_SECRET`, `QR_SECRET`, and Razorpay Test Mode keys.
3. Install dependencies and seed the database:
   ```bash
   cd backend
   npm install
   npm run db:seed
   npm start
   ```
4. Run automated backend tests:
   ```bash
   cd backend
   npm test
   ```

### 2. Demo Credentials (Seeded by `sample-data.sql`)
Password for all demo accounts: `Password@123`
- **Admin:** `admin@smartcart.local` (or Staff ID `ADM-001`)
- **Salesperson:** `staff@smartcart.local` (or Staff ID `STF-001`)
- **Customer:** `customer@smartcart.local`

### 3. Web Dashboards
Serve `salesperson-dashboard/` and `admin-dashboard/` with any static HTTP server (e.g., `npx serve salesperson-dashboard -p 3001` and `npx serve admin-dashboard -p 3002`) and sign in.

### 4. Flutter Customer App
```bash
cd customer-app
flutter pub get
flutter test
flutter run
```
For Android emulator testing against local backend, `ApiConfig.defaultBaseUrl` defaults to `http://10.0.2.2:5000/api`. For production Railway deployment, update `customer-app/lib/config/api_config.dart` and run `flutter build apk --release`.
