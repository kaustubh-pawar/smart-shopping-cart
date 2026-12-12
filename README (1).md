# Smart Shopping Cart with Mobile Barcode Scanning and QR-Based Checkout System

A software-based smart shopping system that lets customers scan product
barcodes using their smartphones, add products to a digital cart, pay
online, receive a digital invoice and present a unique QR code for exit
verification.

The system includes three user-facing applications: 1. **Customer mobile
app** --- Flutter Android application. 2. **Salesperson dashboard** ---
web application for product management, barcode generation/printing,
inventory and QR exit verification. 3. **Admin dashboard** --- web
application for staff, products, inventory, orders, payments and
reports.

The backend is a Node.js/Express REST API connected to MySQL. Razorpay
is used in test mode during development.

------------------------------------------------------------------------

## 1. Project workflow

1.  Customer logs in to the mobile application.
2.  Customer scans a product barcode.
3.  The app sends the barcode to the backend.
4.  The backend retrieves the product name, price, tax and stock from
    MySQL.
5.  Customer adds the product to the cart and can change quantities or
    remove items.
6.  The backend recalculates the checkout amount.
7.  Customer completes payment through Razorpay.
8.  The backend verifies the payment using trusted server-side
    verification.
9.  The system creates the order, updates inventory safely and generates
    a digital invoice.
10. The backend creates a unique, time-limited QR token for the paid
    order.
11. Customer displays the QR code at the store exit.
12. A salesperson scans it using the dashboard.
13. The backend checks authenticity, payment status, expiry and previous
    use.
14. A valid, unused QR is marked as exit-verified and the customer may
    leave.

**Important:** This is a software-based project. It does not require an
Arduino, ESP32, RFID reader or electronic trolley.

------------------------------------------------------------------------

## 2. Technology stack

  Layer                      Technology
  -------------------------- ----------------------------------------------
  Customer mobile app        Flutter 3.x / Dart
  Product barcode scanning   `mobile_scanner` / Google ML Kit
  QR display                 `qr_flutter`
  Backend                    Node.js 20 LTS, Express.js
  Database                   MySQL 8
  Authentication             JWT, bcrypt
  QR security                HMAC-SHA256 and secure random tokens
  Payments                   Razorpay Test Mode
  Web dashboards             HTML, CSS, JavaScript
  Exit QR scanner            `html5-qrcode`
  Barcode generation         `bwip-js`
  PDF invoice                PDFKit
  API testing                Postman
  Version control            Git and GitHub
  Hosting                    Railway for API, database and web dashboards
  Android distribution       APK / Android App Bundle (AAB)

Check current package compatibility before installing dependencies.

------------------------------------------------------------------------

## 3. Hardware requirements

  Component                          Purpose
  ---------------------------------- -------------------------------------------
  Android smartphone                 Customer app and product barcode scanning
  Laptop / PC                        Development and administration
  Webcam or tablet camera            Scanning customer QR codes at the exit
  Wi-Fi router / Internet            Connect apps to the backend
  Printed barcode labels             Product identification
  Barcode label printer (optional)   Printing product labels
  Handheld 2D scanner (optional)     Alternative exit scanner

------------------------------------------------------------------------

## 4. Software prerequisites

Install: - Flutter SDK and Dart - Android Studio and Android SDK -
Visual Studio Code - Node.js 20 LTS and npm - MySQL 8 - Postman - Git -
Google Chrome

Verify installations:

``` bash
flutter doctor
node -v
npm -v
mysql --version
git --version
```

Resolve Android toolchain issues reported by `flutter doctor` before
building the mobile app.

------------------------------------------------------------------------

## 5. Create the project

``` bash
mkdir smart-shopping-cart
cd smart-shopping-cart

mkdir backend
mkdir customer-app
mkdir salesperson-dashboard
mkdir admin-dashboard
mkdir database
mkdir documentation
```

### Recommended folder structure

``` text
smart-shopping-cart/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   ├── database.js
│   │   │   └── razorpay.js
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   │   ├── qrService.js
│   │   │   ├── paymentService.js
│   │   │   ├── invoiceService.js
│   │   │   └── barcodeService.js
│   │   ├── utils/
│   │   └── app.js
│   ├── server.js
│   ├── .env
│   ├── .env.example
│   └── package.json
├── customer-app/
│   ├── lib/
│   │   ├── config/
│   │   ├── models/
│   │   ├── services/
│   │   ├── providers/
│   │   ├── screens/
│   │   └── widgets/
│   └── pubspec.yaml
├── salesperson-dashboard/
│   ├── index.html
│   ├── login.html
│   ├── dashboard.html
│   ├── products.html
│   ├── add-product.html
│   ├── barcode-generator.html
│   ├── inventory.html
│   ├── qr-verification.html
│   ├── exit-history.html
│   ├── css/
│   └── js/
├── admin-dashboard/
│   ├── index.html
│   ├── login.html
│   ├── dashboard.html
│   ├── staff.html
│   ├── products.html
│   ├── categories.html
│   ├── inventory.html
│   ├── orders.html
│   ├── payments.html
│   ├── reports.html
│   ├── settings.html
│   ├── css/
│   └── js/
├── database/
│   ├── schema.sql
│   └── sample-data.sql
├── documentation/
│   ├── API_DOCUMENTATION.md
│   └── DATABASE_DESIGN.md
└── README.md
```

This is a recommended structure; create additional files as
implementation requires.

------------------------------------------------------------------------

## 6. Database design

Create the database:

``` sql
CREATE DATABASE smart_shopping_cart;
USE smart_shopping_cart;
```

Recommended tables:

  Table            Purpose
  ---------------- ----------------------------------
  users            Customer accounts
  staff            Salesperson accounts
  admins           Administrator accounts
  categories       Product categories
  products         Product details and barcode
  carts            Customer shopping carts
  cart_items       Products and quantities in carts
  orders           Order and checkout details
  order_items      Products included in each order
  payments         Gateway transaction records
  inventory_logs   Stock additions and deductions
  exit_logs        QR verification history

A shared `users` table with role-based access can be used instead of
separate customer, staff and admin authentication tables. Choose one
consistent design before implementing authentication.

### Suggested product fields

``` text
product_id, product_name, description, sku, barcode,
category_id, price, gst_percent, stock_quantity,
image_url, status, created_at, updated_at
```

### Suggested order fields

``` text
order_id, user_id, subtotal, tax_amount, grand_total,
payment_status, order_status, qr_token_hash,
qr_expires_at, exit_verified_at, created_at
```

### Suggested payment fields

``` text
payment_id, order_id, gateway_order_id, gateway_payment_id,
payment_amount, payment_status, payment_method,
verified_at, created_at
```

### Suggested inventory log fields

``` text
log_id, product_id, staff_id, change_type,
quantity_changed, previous_quantity, new_quantity,
reason, created_at
```

Use primary keys, foreign keys, unique constraints and indexes. Store
money using `DECIMAL`, not floating-point columns.

------------------------------------------------------------------------

## 7. Backend setup

Initialize the backend:

``` bash
cd backend
npm init -y
```

Install packages:

``` bash
npm install express mysql2 dotenv cors bcrypt jsonwebtoken
npm install razorpay crypto bwip-js pdfkit
npm install express-rate-limit helmet
npm install --save-dev nodemon
```

Create `.env`:

``` env
PORT=5000

DB_HOST=localhost
DB_USER=root
DB_PASSWORD=YOUR_MYSQL_PASSWORD
DB_NAME=smart_shopping_cart
DB_PORT=3306

JWT_SECRET=YOUR_LONG_RANDOM_JWT_SECRET
QR_SECRET=YOUR_LONG_RANDOM_QR_SECRET

RAZORPAY_KEY_ID=YOUR_RAZORPAY_KEY_ID
RAZORPAY_KEY_SECRET=YOUR_RAZORPAY_KEY_SECRET
RAZORPAY_WEBHOOK_SECRET=YOUR_WEBHOOK_SECRET
```

Never commit `.env` to Git. Add it to `.gitignore`. Use strong, unique
secrets.

### Backend responsibilities

-   Authentication and role authorization
-   Product and barcode lookup
-   Cart management
-   Server-side price and tax calculation
-   Order creation
-   Payment order creation and verification
-   Invoice generation
-   QR token generation and validation
-   Inventory updates
-   Staff and admin operations

### Planned REST API routes

**Authentication**

``` text
POST /api/auth/register
POST /api/auth/login
POST /api/auth/logout
GET  /api/auth/profile
```

**Products**

``` text
GET    /api/products
GET    /api/products/barcode/:barcode
GET    /api/products/:id
POST   /api/products
PUT    /api/products/:id
DELETE /api/products/:id
```

**Cart**

``` text
GET    /api/cart
POST   /api/cart/items
PUT    /api/cart/items/:id
DELETE /api/cart/items/:id
```

**Orders and invoices**

``` text
POST /api/orders
GET  /api/orders
GET  /api/orders/:id
GET  /api/orders/:id/invoice
```

**Payments**

``` text
POST /api/payments/create
POST /api/payments/verify
POST /api/payments/webhook
```

**Barcode and inventory**

``` text
POST /api/barcodes/generate
GET  /api/barcodes/:productId
GET  /api/barcodes/:productId/label
GET  /api/inventory
POST /api/inventory/adjust
GET  /api/inventory/logs
```

**Salesperson**

``` text
GET  /api/staff/dashboard
GET  /api/staff/products
GET  /api/staff/orders
POST /api/staff/verify-qr
GET  /api/staff/exit-history
```

**Admin**

``` text
GET  /api/admin/dashboard
GET  /api/admin/staff
POST /api/admin/staff
PUT  /api/admin/staff/:id
GET  /api/admin/orders
GET  /api/admin/payments
GET  /api/admin/reports
```

These are planned endpoints, not prebuilt functionality. Implement and
test each endpoint before connecting the frontend.

------------------------------------------------------------------------

## 8. Product and barcode management

The salesperson product workflow:

1.  Sign in to the salesperson dashboard.
2.  Open Product Management and choose Add Product.
3.  Enter product name, SKU, category, price, tax and stock.
4.  Enter an existing manufacturer barcode or request an internal
    barcode.
5.  Backend checks that the barcode is unique.
6.  Save the product in MySQL.
7.  Generate and preview the barcode.
8.  Download or print the label.
9.  Attach the label to the product.

Install barcode generation library:

``` bash
npm install bwip-js
```

Barcode rules: - Preserve manufacturer EAN-13 or UPC-A barcodes when
available. - For products without a manufacturer barcode, create an
internal unique SKU and encode it using Code 128. - Do not fabricate
GS1-issued identifiers. - Ensure each barcode maps to one product. -
Print a human-readable number beneath the barcode.

------------------------------------------------------------------------

## 9. Customer Flutter application

Create the app:

``` bash
cd ..
flutter create customer-app
cd customer-app
```

Add packages:

``` bash
flutter pub add http
flutter pub add mobile_scanner
flutter pub add qr_flutter
flutter pub add provider
flutter pub add shared_preferences
flutter pub add razorpay_flutter
```

Suggested screens:

1.  Splash
2.  Login
3.  Registration
4.  Home
5.  Barcode scanner
6.  Product details
7.  Shopping cart
8.  Checkout
9.  Payment
10. Digital bill
11. QR code
12. Order history
13. Profile

### Barcode scanning

Use `mobile_scanner` to read the barcode with the phone camera. Send the
scanned value to the backend product lookup API. Add the returned
product to the cart.

The backend must supply product name, price, tax and stock. Do not trust
price or tax values sent by the mobile app.

### Cart calculation

``` text
Subtotal = Sum of (Unit Price × Quantity)
Tax = Sum of applicable product taxes
Grand Total = Subtotal + Tax
```

Recalculate the final payable amount on the backend before creating a
payment order.

### Payment flow

1.  Backend creates a Razorpay payment order.
2.  Flutter opens Razorpay checkout.
3.  Customer completes or cancels payment.
4.  App sends the payment details to the backend.
5.  Backend verifies the payment signature and trusted payment status.
6.  Only then does the backend mark the order as paid.
7.  Invoice and QR token are created after verified payment.

------------------------------------------------------------------------

## 10. Digital invoice and QR checkout

### Invoice contents

-   Store name and address
-   Invoice number and order ID
-   Date and time
-   Product names and quantities
-   Unit prices
-   Applicable taxes
-   Subtotal and grand total
-   Payment status and reference

Generate the PDF invoice on the backend using PDFKit.

### QR security

After payment is verified:

1.  Generate a cryptographically secure, unpredictable token.
2.  Associate it with the order.
3.  Set an expiry time.
4.  Store a secure token hash or identifier in the database.
5.  Return the QR payload to the customer app.
6.  Render the QR using `qr_flutter`.

The QR should contain an opaque token, not payment secrets or sensitive
customer information. Use HMAC-SHA256 to protect token integrity where
appropriate.

------------------------------------------------------------------------

## 11. Salesperson dashboard

Build a browser-based dashboard with these pages:

### Login

-   Staff ID or email
-   Password
-   Secure authentication

### Overview

-   Product count
-   Order count
-   Low-stock alerts
-   Today's verified exits

### Product management

-   Add, edit, search and deactivate products
-   View product details
-   Manage product barcodes

### Barcode generator

-   Select a product
-   Generate and preview barcode
-   Download or print label

### Inventory

-   View stock
-   Adjust stock
-   View stock movement history
-   Identify low-stock products

### QR exit verification

-   Activate camera
-   Scan customer QR
-   Send token to backend
-   Display verification result
-   Show authorized order details

Possible verification results:

  Result         Action
  -------------- -------------------------------------
  VALID          Confirm verification and allow exit
  INVALID        Reject QR
  EXPIRED        Ask customer to contact staff
  ALREADY_USED   Reject duplicate use
  UNPAID         Reject exit

Exit verification must be atomic and single-use. Two terminals must not
be able to approve the same order.

------------------------------------------------------------------------

## 12. Admin dashboard

Recommended sections:

**Dashboard** - Total sales - Total orders - Registered customers -
Active products - Low-stock products

**Staff management** - Add and edit salesperson accounts - Activate or
deactivate accounts - Assign roles

**Products and categories** - View and manage products - Manage
categories - Review barcode records

**Inventory** - Current stock - Stock adjustments - Inventory logs -
Low-stock alerts

**Orders and payments** - View orders and order items - View payment
status and references - View exit status

**Reports** - Daily, weekly and monthly sales - Product-wise sales -
Inventory reports - Exit verification reports

Only authorized administrators should access admin APIs.

------------------------------------------------------------------------

## 13. Railway deployment

Railway can host the backend, database and browser-based dashboards. It
does not build or distribute the native Android APK.

Recommended Railway services:

  Service     Deployment
  ----------- ---------------------------
  Service 1   Node.js backend API
  Service 2   MySQL database
  Service 3   Salesperson web dashboard
  Service 4   Admin web dashboard

### Backend

1.  Push the project to GitHub.
2.  Create a Railway project.
3.  Add a service from the backend repository.
4.  Configure build and start commands.
5.  Add environment variables in Railway.
6.  Connect the Railway MySQL service.
7.  Generate a public HTTPS domain.
8.  Test the deployed API using Postman.

Use Railway-provided database connection variables, not `localhost`, for
the deployed database.

### Dashboards

Deploy salesperson and admin dashboards as separate web services.
Configure both to call the public HTTPS backend URL.

### Flutter Android build

Set the app's API base URL to the actual Railway API domain:

``` dart
const String baseUrl =
    "https://YOUR-RAILWAY-API-DOMAIN/api";
```

Build an APK:

``` bash
flutter build apk --release
```

APK output:

``` text
build/app/outputs/flutter-apk/app-release.apk
```

Build an Android App Bundle for Play Store distribution:

``` bash
flutter build appbundle --release
```

A production deployment also needs HTTPS, secure secrets, database
backups and persistent/object storage for product images and generated
documents.

------------------------------------------------------------------------

## 14. Security requirements

1.  Hash passwords using bcrypt.
2.  Use JWT authentication.
3.  Enforce role-based access for customers, staff and admins.
4.  Validate API inputs.
5.  Use parameterized SQL queries.
6.  Never expose Razorpay secret keys in Flutter or browser JavaScript.
7.  Verify payment signatures on the backend.
8.  Confirm payment status through trusted server-side verification.
9.  Generate unpredictable QR tokens.
10. Make QR tokens expire.
11. Prevent QR reuse.
12. Record exit verification history.
13. Use database transactions for payment, inventory and exit
    operations.
14. Use HTTPS in production.
15. Apply rate limiting to login and payment endpoints.

**Payment and inventory rule:** A client-side success screen is not
proof of payment. Mark an order as PAID only after server-side
verification. Deduct stock exactly once using transactions and
idempotency protections.

------------------------------------------------------------------------

## 15. Development roadmap

### Phase 1 --- Project setup

-   Install tools.
-   Create GitHub repository.
-   Create project directories.
-   Initialize Node.js backend.
-   Create Flutter project.
-   Create MySQL database.

**Milestone:** Development environment is ready.

### Phase 2 --- Database and backend

-   Create database tables.
-   Connect Node.js to MySQL.
-   Implement authentication.
-   Implement product and cart APIs.
-   Test APIs using Postman.

**Milestone:** Backend can authenticate users and return product data.

### Phase 3 --- Product and barcode management

-   Build salesperson login.
-   Build product management pages.
-   Add products to MySQL.
-   Generate internal barcodes.
-   Print barcode labels.
-   Implement inventory updates.

**Milestone:** Staff can manage products and generate labels.

### Phase 4 --- Customer app

-   Build login and registration.
-   Build home screen.
-   Integrate barcode scanner.
-   Fetch products from backend.
-   Implement cart and quantity management.
-   Calculate cart totals.

**Milestone:** Customer can scan products and maintain a digital cart.

### Phase 5 --- Checkout and payment

-   Implement checkout.
-   Connect Razorpay test mode.
-   Verify payments on backend.
-   Create orders.
-   Update inventory safely.
-   Generate PDF invoices.

**Milestone:** Customer can complete a test purchase and receive a bill.

### Phase 6 --- QR generation

-   Generate secure QR token.
-   Associate token with order.
-   Display QR in Flutter.
-   Implement token expiry.

**Milestone:** Every verified paid order has a unique checkout QR.

### Phase 7 --- Exit verification

-   Build QR verification page.
-   Integrate `html5-qrcode`.
-   Connect scanner to backend.
-   Validate payment status.
-   Prevent QR reuse.
-   Store exit logs.

**Milestone:** Salesperson can verify customer checkout.

### Phase 8 --- Admin dashboard

-   Build admin login.
-   Build dashboard statistics.
-   Implement staff, product and category management.
-   Implement inventory, order and payment reports.

**Milestone:** Admin can manage and monitor the store.

### Phase 9 --- Integration and testing

-   Connect all applications to deployed API.
-   Test registration and login.
-   Test barcode scanning and cart.
-   Test payment success and failure.
-   Test QR valid, invalid, expired and reused cases.
-   Test inventory updates and role permissions.

**Milestone:** End-to-end system works.

### Phase 10 --- Deployment

-   Deploy backend on Railway.
-   Deploy MySQL on Railway.
-   Deploy both dashboards.
-   Configure environment variables.
-   Build Flutter APK.
-   Install APK on Android phones.
-   Perform final testing.

**Milestone:** Deployed system is ready for demonstration.

------------------------------------------------------------------------

## 16. Testing checklist

### Customer app

-   [ ] Registration and login work.
-   [ ] Barcode scanner detects product barcodes.
-   [ ] Product details are correct.
-   [ ] Unknown barcode is handled.
-   [ ] Cart quantity and removal work.
-   [ ] Tax and total are correct.
-   [ ] Payment success and failure are handled.
-   [ ] Invoice is generated.
-   [ ] QR code is displayed.

### Salesperson dashboard

-   [ ] Staff login works.
-   [ ] Product creation and editing work.
-   [ ] Barcode generation works.
-   [ ] Barcode labels print correctly.
-   [ ] Inventory updates work.
-   [ ] QR scanner detects codes.
-   [ ] Valid QR is accepted.
-   [ ] Invalid, expired and reused QR codes are rejected.
-   [ ] Exit history is recorded.

### Admin dashboard

-   [ ] Admin login works.
-   [ ] Staff management works.
-   [ ] Product and category management works.
-   [ ] Inventory records are correct.
-   [ ] Orders and payments are visible.
-   [ ] Reports display correct information.
-   [ ] Unauthorized access is blocked.

------------------------------------------------------------------------

## 17. Development rules

1.  Complete the database and backend before integrating Flutter.
2.  Use the database as the source of truth for product details and
    prices.
3.  Never calculate the final payable amount only in Flutter.
4.  Never generate a checkout QR before verified payment.
5.  Never allow a QR code to be used more than once.
6.  Never store payment secrets in frontend code.
7.  Keep customer, salesperson and administrator permissions separate.
8.  Maintain an audit record of inventory changes.
9.  Use real manufacturer barcodes where available.
10. Test every API before connecting it to the UI.
11. Use sample products and Razorpay test mode during development.
12. Use persistent storage for files that must survive deployment.

------------------------------------------------------------------------

## 18. First development milestone

Start with **Phase 1 and Phase 2**. Do not begin with the Flutter
scanner or dashboard design before the backend is ready.

The first milestone is:

1.  Start the Node.js server.
2.  Connect it to MySQL.
3.  Insert a sample product with a barcode.
4.  Call the product barcode API using Postman.
5.  Receive the correct product name, price and stock.
6.  Confirm that the API returns the expected response.

After this works, build the salesperson product-management module and
then integrate the Flutter barcode scanner.

------------------------------------------------------------------------

## Final expected deliverables

-   Flutter Android customer application
-   Salesperson web dashboard
-   Admin web dashboard
-   Node.js / Express backend
-   MySQL database
-   Product barcode generation and printing
-   Mobile barcode scanning
-   Digital shopping cart
-   Razorpay payment integration
-   PDF digital invoice
-   Unique QR-based checkout
-   Secure exit verification
-   Inventory and staff management
-   Sales and payment reports
-   Railway-hosted backend and dashboards
-   Android APK for customer installation
