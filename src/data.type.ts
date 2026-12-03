// ================= AUTH =================
export interface SignUp {
  email: string;
  password: string;
  role_type: 'user' | 'seller';
}

export interface Login {
  email: string;
  password: string;
}

// ================= PRODUCTS =================
export interface ProductVariant {
  variant_id: number;
  color: string;
  stock: number;
}

export interface Product {
  id: number;
  name: string;
  price: number;
  category?: string;
  image?: string;
  description?: string;
  variants: ProductVariant[];
}

// ================= CART =================
export interface AddToCartPayload {
  productId: number;
  variantId: number;
  name: string;
  color: string;
  price: number;
  quantity: number;
}

export interface CartItem {
  cart_item_id?: number;
  product_id: number;
  variant_id: number;
  name: string;
  color: string;
  price: number;
  quantity: number;
}

// ================= CHECKOUT =================
export interface CheckoutPayload {
  contact: string;
  address: string;
  checkout_request_id: string;
  selected_cart_item_ids?: number[];
  payment_method?: 'cash_on_delivery' | 'demo_upi';
}

// ================= ORDERS =================
export interface Order {
  order_id: number;
  status: 'placed' | 'processing' | 'cancelled' | 'failed';
  total_price: number;
  payment_method?: 'cash_on_delivery' | 'demo_upi';
  created_at: string;
}
