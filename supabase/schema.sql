-- ENUMS
CREATE TYPE user_role AS ENUM ('CUSTOMER', 'ADMIN');
CREATE TYPE order_status AS ENUM ('PENDING', 'UNDER_REVIEW', 'CONFIRMED', 'REJECTED', 'CANCELLED');
CREATE TYPE prescription_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- 1. Users Table
CREATE TABLE users (
  "userId" SERIAL PRIMARY KEY,
  "fullName" VARCHAR(150) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  phone VARCHAR(30),
  role user_role NOT NULL DEFAULT 'CUSTOMER'
);

-- 2. Customers Table
CREATE TABLE customers (
  "customerId" SERIAL PRIMARY KEY,
  "userId" INT UNIQUE NOT NULL REFERENCES users("userId") ON DELETE CASCADE,
  address VARCHAR(255)
);

-- 3. Admins Table
CREATE TABLE admins (
  "adminId" SERIAL PRIMARY KEY,
  "userId" INT UNIQUE NOT NULL REFERENCES users("userId") ON DELETE CASCADE,
  "adminLevel" VARCHAR(50) NOT NULL DEFAULT 'PHARMACIST'
);

-- 4. Categories Table
CREATE TABLE categories (
  "categoryId" SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  description TEXT
);

-- 5. Medicines Table
CREATE TABLE medicines (
  "medicineId" SERIAL PRIMARY KEY,
  "categoryId" INT NOT NULL REFERENCES categories("categoryId") ON DELETE RESTRICT,
  name VARCHAR(180) NOT NULL,
  description TEXT,
  price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
  quantity INT NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  "expiryDate" DATE NOT NULL,
  "requiresPrescription" BOOLEAN NOT NULL DEFAULT FALSE
);

-- 6. Carts Table (1:1 with Customers)
CREATE TABLE carts (
  "cartId" SERIAL PRIMARY KEY,
  "customerId" INT UNIQUE NOT NULL REFERENCES customers("customerId") ON DELETE CASCADE,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 7. CartItems Table
CREATE TABLE cart_items (
  "cartItemId" SERIAL PRIMARY KEY,
  "cartId" INT NOT NULL REFERENCES carts("cartId") ON DELETE CASCADE,
  "medicineId" INT NOT NULL REFERENCES medicines("medicineId") ON DELETE CASCADE,
  quantity INT NOT NULL CHECK (quantity > 0),
  UNIQUE ("cartId", "medicineId")
);

-- 8. Orders Table
CREATE TABLE orders (
  "orderId" SERIAL PRIMARY KEY,
  "customerId" INT NOT NULL REFERENCES customers("customerId") ON DELETE CASCADE,
  "orderDate" TIMESTAMP NOT NULL DEFAULT NOW(),
  "deliveryAddress" VARCHAR(255) NOT NULL,
  "totalAmount" DECIMAL(10, 2) NOT NULL CHECK ("totalAmount" >= 0),
  status order_status NOT NULL DEFAULT 'PENDING'
);

-- 9. OrderItems Table
CREATE TABLE order_items (
  "orderItemId" SERIAL PRIMARY KEY,
  "orderId" INT NOT NULL REFERENCES orders("orderId") ON DELETE CASCADE,
  "medicineId" INT NOT NULL REFERENCES medicines("medicineId") ON DELETE RESTRICT,
  quantity INT NOT NULL CHECK (quantity > 0),
  "unitPrice" DECIMAL(10, 2) NOT NULL CHECK ("unitPrice" >= 0)
);

-- 10. Prescriptions Table
CREATE TABLE prescriptions (
  "prescriptionId" SERIAL PRIMARY KEY,
  "orderId" INT NOT NULL REFERENCES orders("orderId") ON DELETE CASCADE,
  "reviewedBy" INT REFERENCES admins("adminId") ON DELETE SET NULL,
  "filePath" VARCHAR(500) NOT NULL,
  "uploadDate" TIMESTAMP NOT NULL DEFAULT NOW(),
  status prescription_status NOT NULL DEFAULT 'PENDING',
  "adminNote" TEXT
);