// Database Type Definitions for Stock Management System

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'READY_TO_PICKUP'
  | 'CANCELLED'
  | 'Stock Deb'
  | 'Stock Other Branch'
  | 'In Order'
  | 'Particular Issue'
  | 'Ready to Issue'
  | 'Ready to Pick Up'
  | 'Issued';

export type Zone = '1' | '2' | '3' | '4' | '5' | '';

export interface Order {
  id: string;
  order_no: string;

  // New aviation-specific fields
  part_no: string | null;
  nrc_number: string | null;
  ordered_by: string | null;
  plane_registration: string | null;
  zone: Zone | null;
  note: string | null;
  quantity: number | null;
  alt_pn: string | null;
  stock_deb: string | null;
  ordered_date: string | null;
  eta: string | null;

  // New editable columns
  mechanic_notes: string | null;
  ea_note: string | null;
  inspector_note: string | null;
  qa_note: string | null;
  supplier_info: string | null;
  tracking_no: string | null;
  cost: string | null;
  priority: string | null;
  department: string | null;
  remarks: string | null;

  // Existing fields
  customer_name: string | null;
  status: OrderStatus;
  created_at: string;
  updated_at: string;
}

export interface UserSettings {
  id: string;
  user_id: string;
  setting_name: string;
  setting_value: SettingsValue;
  created_at: string;
  updated_at: string;
}

export interface SettingsValue {
  fontSize?: 'small' | 'medium' | 'large';
  fontColor?: string;
  rowColor?: string;
  statusFilter?: OrderStatus | 'ALL';
  dateRange?: {
    start: string | null;
    end: string | null;
  };
}

export interface OrderRowColor {
  id: string;
  order_id: string;
  user_id: string;
  background_color: string | null;
  text_color: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderPresence {
  id: string;
  order_id: string;
  user_id: string;
  user_email: string;
  last_seen: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  stock_qty: number;
  min_qty: number;
  location: string | null;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  qty: number;
  created_at: string;
  products?: {
    sku: string;
    name: string;
  } | null;
}

export interface ExcelImportRow {
  partNumber: string;
  quantity: number;
  description?: string;
}

// Utility type for orders with joined row colors
export interface OrderWithColors extends Order {
  order_row_colors?: OrderRowColor | null;
}

// Filter types for orders list
export interface OrderFilters {
  search: string;
  dateRange: {
    start: string | null;
    end: string | null;
  };
  status: OrderStatus | 'ALL';
}

// Pagination state
export interface PaginationState {
  currentPage: number;
  pageSize: number;
  totalCount: number;
}
