# Stage 3 — Interactive Chat UI Acceptance

**Status:** Stage 3 remains open until the PRs are merged, deployed to the test environment, and the manual regression matrix is completed.

**Related implementation PRs:**
- Assistant-Service PR #115 — interactive cart/order intent routing and direct order answers.
- Angular-Ecommerce PR #75 — product cards, checkout handoff, recent-order cards and in-chat actions.

## 1. Product discovery and add-to-cart

When an authenticated customer asks to add a product, the assistant response should render a catalogue-backed product card rather than asking the customer to type variant details into chat.

The product card must provide:
- Product name and catalogue price.
- Available colour/variant buttons.
- Stock information where supplied by Product Service.
- Quantity controls bounded by available stock.
- An explicit **Confirm Add to Cart** action.

The cart must not change before the customer confirms. A successful add must show a truthful success state and the following actions:
- **View Cart**
- **Continue Shopping**
- **Proceed to Checkout**

### Manual acceptance

| ID | Action | Expected result |
|---|---|---|
| UI-01 | Send Add Item-21 to my cart while authenticated. | Item-21 product card appears with Black/White variant controls, stock and quantity controls. |
| UI-02 | Select Black and a valid quantity. | Selected variant and quantity are visibly reflected in the card. |
| UI-03 | Click Confirm Add to Cart. | Cart API is called once; success state appears only after the API succeeds. |
| UI-04 | Try a quantity above stock. | Quantity cannot be confirmed above available stock; no false success. |
| UI-05 | Click View Cart. | Opens the saved cart; selected colour, quantity and amount match the backend. |
| UI-06 | Click Proceed to Checkout after a successful add. | Refreshes saved cart, collects valid cart item IDs, and navigates to the existing authenticated checkout page. |

## 2. Cart and checkout

The chat cart review should display saved items, variants, quantities and totals. It should expose a **Proceed to Checkout** action.

The checkout page remains responsible for collecting delivery details. The chat must not ask customers to type checkout IDs, cart hashes, phone numbers or addresses into a confirmation template.

On successful checkout:
1. The customer is redirected to My Orders.
2. The newly created order row is highlighted briefly.
3. The chat receives a one-time order confirmation notice with the order ID highlighted.
4. The chat notice offers **View Recent Orders** (which opens the recent-order flow inside chat) and **Open Orders Page**.

### Manual acceptance

| ID | Action | Expected result |
|---|---|---|
| UI-07 | Ask Show me my cart. | Cart items and a Proceed to Checkout action are shown. |
| UI-08 | Click Proceed to Checkout. | Existing checkout route receives the actual saved cart item IDs. |
| UI-09 | Complete a safe test checkout. | On success, route changes to My Orders; no success is shown before the backend response. |
| UI-10 | Inspect My Orders and open chat. | New order row and chat order ID are briefly highlighted; chat notice offers View Recent Orders. |

Do not use real payment credentials or place real customer orders during acceptance testing.

## 3. Interactive recent-order cards

When a signed-in customer asks to see recent orders, the chat should render one card per returned order. A card may show:
- Order ID.
- Current order status.
- Total amount.
- Order date when available.

Each card provides:
- **View Details**
- **Track**
- **Payment**
- **Cancel** only when the order is eligible for cancellation (currently placed orders).

The action buttons send the selected order ID back through the chat conversation. Customers should not have to copy order IDs from the Orders page.

### Manual acceptance

| ID | Action | Expected result |
|---|---|---|
| UI-11 | Ask Show me my recent orders. | Recent orders appear as cards; latest order is briefly highlighted. |
| UI-12 | Click View Details on one card. | Details for that exact order appear in chat. |
| UI-13 | Click Track on one card. | Tracking request for that exact order is sent in chat. |
| UI-14 | Click Payment on one card. | Payment-status request for that exact order is sent in chat. |
| UI-15 | Inspect a cancelled order card. | Cancel action is not shown for an ineligible cancelled order. |

## 4. Cancellation inside chat

Clicking **Cancel** on an eligible order card must keep the customer in chat.

The assistant must show an order review with the order ID, items and total. The customer must explicitly click **Confirm Cancellation**. Before confirmation, no cancellation is submitted.

After success:
- Show the actual cancellation result.
- Report stock restoration only when Product Service confirms it.
- Offer **View Recent Orders** as an in-chat action.
- The refreshed order card shows cancelled and no longer offers Cancel.

### Manual acceptance

| ID | Action | Expected result |
|---|---|---|
| UI-16 | Click Cancel on a placed order card. | In-chat review appears; no cancellation has been submitted. |
| UI-17 | Click Keep Order / dismiss. | Order remains placed and stock is unchanged. |
| UI-18 | Click Confirm Cancellation. | Backend cancellation occurs once; success is shown only after service confirmation. |
| UI-19 | Click View Recent Orders after cancellation. | Refreshed cards show cancelled status; Cancel action is absent. |

## 5. Direct order questions

The UI must preserve the customer's question and display the backend's direct answer:
- Tracking automatically resolves the latest order when no ID is supplied.
- Payment status returns the authoritative status if the service exposes it; otherwise the assistant says it cannot confirm.
- A direct question such as “Is order #2037 cancelled now?” receives a concise yes/no status answer.
- These actions must not substitute a generic recent-orders list.

If tracking or payment data is not provided by the Order Service, the UI must not invent it.

## 6. Security and data integrity

- Guest users can browse public products but cannot see private order cards, order IDs, payment data, tracking data, or cancellation controls.
- All cart and order actions remain authenticated and server-authorized.
- A product-card preview is read-only; cart mutation requires explicit confirmation.
- Cancellation requires explicit confirmation and must not restore stock more than once.
- Failed API calls must not produce success messages.
- No database schema or migration changes are part of this UI work.

## 7. Stage 3 sign-off

- [ ] UI-01 through UI-19 completed in a dedicated authenticated test account.
- [ ] Guest privacy checks completed in a separate session.
- [ ] Backend order/payment/tracking responses match authoritative service data.
- [ ] Cart item IDs and order IDs are verified against service responses.
- [ ] Checkout and cancellation mutations are verified in the backend.
- [ ] No real payment or customer order was used.
- [ ] PR #75 CI is green and the PR is reviewed.
- [ ] PR #115 CI is green and the PR is reviewed.
- [ ] Both PRs are merged only after explicit owner approval.
- [ ] Both deployments are verified before Stage 3 is marked complete.
