# Database Design — Smart Shopping Cart

Database Engine: **MySQL 8** (`utf8mb4_unicode_ci`, `InnoDB`)  
Schema script: [schema.sql](file:///Users/kaustubhmanoharpawar/Downloads/Smart_Shopping_Cart/database/schema.sql)  
Seed script: [sample-data.sql](file:///Users/kaustubhmanoharpawar/Downloads/Smart_Shopping_Cart/database/sample-data.sql)

## Entity-Relationship Overview

```mermaid
erDiagram
  users ||--o| carts : owns
  users ||--o{ orders : places
  users ||--o{ inventory_logs : records
  users ||--o{ exit_logs : verifies
  categories ||--o{ products : groups
  carts ||--o{ cart_items : contains
  products ||--o{ cart_items : referenced_by
  orders ||--o{ order_items : includes
  products ||--o{ order_items : sold_as
  orders ||--o{ payments : settled_by
  products ||--o{ inventory_logs : audited_in
  orders ||--o{ exit_logs : checked_in
```

## Key Design Decisions

1. **Unified RBAC `users` Table**:
   - Customers, salespersons (`staff`), and administrators (`admin`) share the `users` table with an explicit `role ENUM('customer', 'staff', 'admin')` and unique `staff_code` for employees.
   - Prevents duplicate emails across portals and allows single-table JWT verification.
2. **Authoritative Monetary Precision (`DECIMAL(10, 2)`)**:
   - All prices, GST percentages, tax amounts, and totals are stored as `DECIMAL` (never `FLOAT`/`DOUBLE`) and computed in integer paise on the backend.
3. **Barcode Integrity**:
   - `products.barcode` and `products.sku` have `UNIQUE` indexes.
   - Manufacturer barcodes preserve `EAN13` or `UPCA` check digits; internal items use `CODE128` (`SSC-...`) so GS1 prefixes are never fabricated.
4. **Transactional Safety**:
   - Payment finalization uses `SELECT ... FOR UPDATE` on `orders` and `products` so stock is deducted exactly once and idempotency is preserved.
   - Exit verification uses `SELECT ... FOR UPDATE` + conditional `UPDATE orders ... WHERE order_status = 'PAID' AND exit_verified_at IS NULL` so concurrent exit gates cannot approve the same QR twice.
5. **QR Security**:
   - `orders.qr_token_hash` stores a 64-char SHA-256 hex digest of the HMAC-SHA256 signed payload (`SSC1.<orderId>.<expUnix>.<nonce>.<sig>`). No customer PII or payment secrets are embedded in the QR.
