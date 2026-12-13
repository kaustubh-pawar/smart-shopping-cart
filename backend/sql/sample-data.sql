-- ============================================================================
-- Smart Shopping Cart - Sample Seed Data
-- Default demo password for all seeded accounts: Password@123
-- ============================================================================

USE smart_shopping_cart;

-- Store Settings
INSERT INTO store_settings (setting_key, setting_value) VALUES
  ('store_name', 'SmartCart Superstore'),
  ('store_address', '101 Tech Park Avenue, Bengaluru, Karnataka 560001'),
  ('store_phone', '+91-80-4123-4567'),
  ('store_gstin', '29ABCDE1234F1Z5'),
  ('qr_expiry_minutes', '30'),
  ('low_stock_threshold', '10')
ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value);

-- Users (bcrypt hash of "Password@123" generated with cost 10)
INSERT INTO users (full_name, email, phone, password_hash, role, staff_code, status) VALUES
  ('Store Administrator', 'admin@smartcart.local', '9800000001', '$2b$10$tWcyj5MTG9XTDHMNeid3qOqLY5NLiGL8rUkKrp4rKMo/Y9G7Ubl7O', 'admin', 'ADM-001', 'active'),
  ('Aachal Tandulkar', 'aachaltandulkar1118@gmail.com', NULL, '$2b$10$.SRy/mHlYXpwocnMc0s.t.nS1.jNHl5K9S4uuTP43UIuJwJIqlDyS', 'admin', 'ADM-002', 'active'),
  ('Priya Sharma', 'staff@smartcart.local', '9800000002', '$2b$10$tWcyj5MTG9XTDHMNeid3qOqLY5NLiGL8rUkKrp4rKMo/Y9G7Ubl7O', 'staff', 'STF-001', 'active'),
  ('Rohan Verma', 'exitdesk@smartcart.local', '9800000003', '$2b$10$tWcyj5MTG9XTDHMNeid3qOqLY5NLiGL8rUkKrp4rKMo/Y9G7Ubl7O', 'staff', 'STF-002', 'active'),
  ('Aarav Patel', 'customer@smartcart.local', '9800000004', '$2b$10$tWcyj5MTG9XTDHMNeid3qOqLY5NLiGL8rUkKrp4rKMo/Y9G7Ubl7O', 'customer', NULL, 'active'),
  ('Sneha Nair', 'sneha@smartcart.local', '9800000005', '$2b$10$tWcyj5MTG9XTDHMNeid3qOqLY5NLiGL8rUkKrp4rKMo/Y9G7Ubl7O', 'customer', NULL, 'active')
ON DUPLICATE KEY UPDATE full_name = VALUES(full_name);

-- Categories
INSERT INTO categories (category_name, description, status) VALUES
  ('Beverages', 'Juices, soft drinks, tea, coffee, and bottled water', 'active'),
  ('Snacks & Bakery', 'Biscuits, chips, chocolates, and baked items', 'active'),
  ('Dairy & Breakfast', 'Milk, butter, cheese, cereals, and oats', 'active'),
  ('Staples & Grocery', 'Rice, pulses, flour, cooking oil, and spices', 'active'),
  ('Personal Care', 'Soaps, shampoos, toothpaste, and skincare', 'active')
ON DUPLICATE KEY UPDATE description = VALUES(description);

-- Products (using internal Code-128 SKUs so no GS1 prefixes are fabricated)
INSERT INTO products (product_name, description, sku, barcode, barcode_type, category_id, price, gst_percent, stock_quantity, low_stock_threshold, status) VALUES
  ('Fresh Press Orange Juice 1L', '100% cold-pressed Valencia orange juice', 'SSC-BEV-1001', 'SSC-BEV-1001', 'CODE128', 1, 120.00, 12.00, 45, 10, 'active'),
  ('Artisan Cold Brew Coffee 250ml', 'Smooth slow-steeped Arabica cold brew', 'SSC-BEV-1002', 'SSC-BEV-1002', 'CODE128', 1, 95.00, 12.00, 32, 10, 'active'),
  ('Himalayan Mineral Water 1L', 'Natural spring mineral water bottle', 'SSC-BEV-1003', 'SSC-BEV-1003', 'CODE128', 1, 40.00, 18.00, 120, 20, 'active'),
  ('Sea Salt Kettle Chips 150g', 'Crispy kettle-cooked potato chips', 'SSC-SNK-2001', 'SSC-SNK-2001', 'CODE128', 2, 65.00, 12.00, 60, 15, 'active'),
  ('70% Dark Chocolate Bar 100g', 'Single-origin roasted cacao bar', 'SSC-SNK-2002', 'SSC-SNK-2002', 'CODE128', 2, 150.00, 18.00, 8, 10, 'active'),
  ('Multigrain Digestive Biscuits 250g', 'High-fiber whole wheat digestive pack', 'SSC-SNK-2003', 'SSC-SNK-2003', 'CODE128', 2, 55.00, 18.00, 50, 10, 'active'),
  ('Organic Rolled Oats 500g', 'Wholegrain rolled oats for breakfast', 'SSC-DRY-3001', 'SSC-DRY-3001', 'CODE128', 3, 180.00, 5.00, 28, 10, 'active'),
  ('Farm Fresh Toned Milk 1L', 'Pasteurized homogenized toned milk carton', 'SSC-DRY-3002', 'SSC-DRY-3002', 'CODE128', 3, 68.00, 0.00, 5, 12, 'active'),
  ('Premium Basmati Rice 1kg', 'Aged long-grain aromatic basmati rice', 'SSC-STP-4001', 'SSC-STP-4001', 'CODE128', 4, 165.00, 5.00, 40, 10, 'active'),
  ('Cold-Pressed Groundnut Oil 1L', 'Unrefined pure groundnut cooking oil', 'SSC-STP-4002', 'SSC-STP-4002', 'CODE128', 4, 290.00, 5.00, 22, 8, 'active'),
  ('Herbal Mint Toothpaste 150g', 'Fluoride-free refreshing mint gel', 'SSC-PRC-5001', 'SSC-PRC-5001', 'CODE128', 5, 110.00, 18.00, 35, 10, 'active'),
  ('Aloe Vera Moisturizing Soap 125g', 'Gentle plant-based hydrating bath bar', 'SSC-PRC-5002', 'SSC-PRC-5002', 'CODE128', 5, 75.00, 18.00, 7, 10, 'active')
ON DUPLICATE KEY UPDATE product_name = VALUES(product_name);

-- Initial Inventory Logs
INSERT INTO inventory_logs (product_id, staff_id, change_type, quantity_changed, previous_quantity, new_quantity, reason)
SELECT product_id, 2, 'INITIAL', stock_quantity, 0, stock_quantity, 'Initial store stock load'
FROM products
WHERE NOT EXISTS (
  SELECT 1 FROM inventory_logs il WHERE il.product_id = products.product_id AND il.change_type = 'INITIAL'
);
