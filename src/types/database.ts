export type UserRole = "CUSTOMER" | "ADMIN";
export type OrderStatus = "PENDING" | "UNDER_REVIEW" | "CONFIRMED" | "REJECTED" | "CANCELLED";
export type PrescriptionStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface User {
  userId: number;
  fullName: string;
  email: string;
  phone?: string;
  role: UserRole;
}

export interface Customer {
  customerId: number;
  userId: number;
  address?: string;
}

export interface Admin {
  adminId: number;
  userId: number;
  adminLevel: string;
}

export interface Category {
  categoryId: number;
  name: string;
  description?: string;
}

export interface Medicine {
  medicineId: number;
  categoryId: number;
  name: string;
  description?: string;
  price: number;
  quantity: number;
  expiryDate: string;
  requiresPrescription: boolean;
  categories?: Category;
}

export interface CartItem {
  cartItemId: number;
  cartId: number;
  medicineId: number;
  quantity: number;
  medicines?: Medicine;
}

export interface Order {
  orderId: number;
  customerId: number;
  orderDate: string;
  deliveryAddress: string;
  totalAmount: number;
  status: OrderStatus;
}

export interface Prescription {
  prescriptionId: number;
  orderId: number;
  reviewedBy?: number | null;
  filePath: string;
  uploadDate: string;
  status: PrescriptionStatus;
  adminNote?: string | null;
}