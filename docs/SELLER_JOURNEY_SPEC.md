# Seller journey (Sea Food & Aqua Food): flows and requirements for mobile

Status: Draft for build · Date: 2026-11-15
Companion to: [BUSINESS_PROFILE_SPEC.md](BUSINESS_PROFILE_SPEC.md), which covers registration up to approval. This document starts where that one ends: an **approved (Active) seller**.

**Sources of truth.**
- **Web portal:** `SarwaMart_UI-1`, seller pages under `src/pages/portal/{listings,requests,proposals,negotiations,invoices}`.
- **API:** `SarwaMart_API`, Listings, Bids, Proposals, Negotiation, Deals, Invoices, TradeEligibility.

Where the web and the API disagree, **the API wins**. Web behaviours that must not be copied are called out in §11.

---

## 1. Sea Food vs Aqua Food: what changes for a seller

Every seller has exactly **one product type**, chosen in Business Profile step 5. Admins can change it later. The product type drives the whole journey:

| Aspect | Sea Food seller | Aqua Food seller |
|---|---|---|
| Where stock comes from | Coastal ports | Inland aqua farms |
| Sourcing field on a listing | "Sourcing Coastal Port *" | "Sourcing Aqua Farm *" |
| Sourcing options | The seller's own mapped `coastalPorts` | The seller's own mapped `inlandAquaFarms` |
| Categories offered when listing | Sea Food categories mapped to the seller | Aqua Food categories mapped to the seller |
| Icon / accent | Anchor | Droplet |
| Wording in labels | "Seafood Freshness", "Seafood Grade" | "Aquafood Freshness", "Aquafood Grade" |
| Buyer requests the seller sees | Sea Food requests only | Aqua Food requests only |
| Proposals | Allowed on Sea Food requests only | Allowed on Aqua Food requests only |
| Buyers who can bid on the listing | Sea Food buyers only | Aqua Food buyers only |

**How the app decides the product type.**
- Read `productTypeName` from `GET /auth/me`.
- If the name matches `/aqua|inland|farm/i`, it is Aqua Food. Anything else is Sea Food.
- Never hard-code the names. They come from the product-type master.

**Region rule.** On top of the product type, every proposal also needs a region match. The seller's operating districts or states must overlap the request's sourcing districts or states. Otherwise the server answers:

> "This request is sourcing from outside your operating region. You can respond only to requests that include your operating districts."

**Product type mismatch message.** It is built from both product type names. The two possible versions are:
- "Sea Food seller is not allowed to place a proposal on an Aqua Food request."
- "Aqua Food seller is not allowed to place a proposal on a Sea Food request."

**Order of checks.** The server checks the product type first, then the region. The app shows whichever message comes back, word for word.

---

## 2. Journey overview

```mermaid
flowchart TD
    A[Sign in with PIN] --> B{Account status}
    B -- UnderReview / Rejected --> R[Business Profile spec]
    B -- Active seller --> H[Home]

    H --> L1[Create listing]
    L1 --> L2[Draft]
    L2 -- Submit for approval --> L3[Pending approval]
    L3 -- Branch admin approves --> L4[Live]
    L3 -- Branch admin rejects --> LR[Rejected, with reason]
    L4 --> BID[Buyers bid]
    BID --> BA{Seller decides}
    BA -- Accept --> DEAL[Deal created, downpayment due in 60 min]
    BA -- Counter / negotiate --> NEG[Negotiation thread]
    BA -- Decline --> X1[Bid declined]
    NEG -- An offer is accepted --> DEAL

    H --> RQ1[Browse buyer requests of my product type]
    RQ1 --> RQ2[Request detail]
    RQ2 -- Eligible --> P1[Submit proposal]
    RQ2 -- Blocked --> PB[Show blocked reason]
    P1 --> P2{Buyer decides}
    P2 -- Accept --> DEAL
    P2 -- Counter --> NEG
    P2 -- Decline --> X2[Proposal declined]

    DEAL -- Admin records buyer downpayment --> INV[Seller invoice generated]
    DEAL -- 60 min pass unpaid --> EXP[Deal cancelled; quantity returned; fallback bids or proposals reactivated]
    INV --> SET[Admin settles invoice]
    INV -- Seller disagrees --> DIS[Raise dispute]
```

---

## 3. Navigation for an Active seller

| Bottom tab | Screen | Replaces today |
|---|---|---|
| Home | Seller dashboard (§4) | `SellerHomeScreen` |
| My Listings | My listings (§6) | `MyItemsScreen` |
| Requests | Buyer requests feed (§9) | `BuyerRequestsListScreen` (currently mock data) |
| Proposals | My proposals (§11) | `MyProposalsScreen` (currently mock data) |
| Invoices | Seller invoices (§12) | `InvoiceListScreen` |

**Header actions:**
- a **+ (Create listing)** button on Home and My Listings;
- a **bell** with the unread count from `GET /notifications/unread-count`;
- an **avatar** that opens Profile.

**Drawer:**
- Market (all live listings, read-only, §8);
- Notifications;
- Profile;
- Language (English / తెలుగు / हिन्दी);
- Sign out.

The web sidebar shows the same set for sellers: Dashboard, Seller Listings, Buyer Requests, My Listings, My Proposals, My Invoices.

**Shared rules for every screen:**
- **Language:** every string goes through `t()`, with the three languages listed above. Reuse the web translation files (`SarwaMart_UI-1/src/i18n/messages`), which are keyed by the English text.
- **Errors and refresh:** use the error envelope and conventions of BUSINESS_PROFILE_SPEC §3.2, the field `detail` holds the message. Every list supports pull-to-refresh and has a loading state, an empty state, and an error state with a Retry button.
- **Prices:** shown as `₹1,23,450.00` (Indian grouping). Price per unit is shown as `₹450 / kg`, using the listing's own unit (kg, ton or box).
- **Times:** shown in the device's local time. Countdowns ("Ends in 5h 12m") are shown for anything that has an `expiresAt` or a `downpaymentDueAt`.

---

## 4. F1: Home (seller dashboard)

**API calls:**
- `GET /seller/dashboard/overview`, with the date and category filters from `DashboardFilterQuery`;
- for drilldowns, `GET /seller/dashboard/drilldown/{metric}`;
- for the two short lists, `GET /listings/mine/top` and `GET /requests?page=1&pageSize=10`.

| Block | Content | Tap goes to |
|---|---|---|
| Greeting | "Hello, {name}", plus a product type chip (anchor or droplet) and the branch name | Profile |
| Summary tiles | Active listings · Bids received · Proposals submitted · Settled sales revenue | Drilldown list for that metric |
| Needs attention | Bids awaiting my reply · Counters from buyers · Deals awaiting buyer downpayment (with countdown) · Disputed invoices | The item |
| My live listings | Up to 10 cards, each with: name · remaining / total quantity · price · bid count · ends-in countdown | Listing detail (§7) |
| New buyer requests | Up to 10 requests of **my product type** | Request detail (§9) |
| Sales pipeline | Four steps: Offer accepted → Downpayment verified → Contract & dispatch → Invoice settled, each with a count | Filtered list |

**Filters.** A bar at the top with:
- a date range: Today, 7 days, 30 days, This month, or Custom;
- a category filter, limited to the seller's own categories.

**Empty state, for a seller with no listings:** an illustration, the text "Post your first {Sea Food|Aqua Food} stock", and a **Create listing** button.

---

## 5. F2: Create a listing

**Entry points:**
- the **+** button;
- "Post your stock" on Home;
- **Edit** on a Draft or Pending listing, which opens the same form prefilled.

**Before showing the form,** load:
- `GET /categories/mine`, the categories mapped to the seller (already limited to their product type). If that call fails, fall back to `GET /categories?productTypeId={my type}`. Never fall back to the unfiltered `/categories`;
- `GET /auth/me`, for the product type and the seller's `coastalPorts` / `inlandAquaFarms`. Cache it for the session.

**Precondition.** If the seller has no ports (Sea Food) or no farms (Aqua Food), the form can't be completed. Show this banner at the top:

> "No {coastal ports|aqua farms} are mapped to your account. Ask your branch officer to map them in your trader profile."

The banner has a **Call branch** action.

The form has four steps. Show a step indicator and Back / Continue buttons at the bottom. **Continue** validates only the current step.

### Step 1: Product info

| Field | Control | Rule |
|---|---|---|
| Category * | Picker of my categories | Required |
| Subcategory (variety) * | Picker of the chosen category's subcategories. Prefills the first one when the category changes | Required. Must belong to the category |
| Listing name * | Text, placeholder "e.g. Premium local Seer Fish (King Mackerel)" (Aqua Food: "e.g. Farm-fresh Vannamei Shrimp, 40 count") | 3–150 characters |
| Description & sourcing details * | Multiline, placeholder "Provide specifications, catching time, storage conditions, and port details..." (Aqua Food: "...harvest time, pond/farm details...") | Required on the client, at most 2000 characters |

Messages: "Please select a category.", "Please select a subcategory.", "Listing headline name is required.", "Description & sourcing details are required."

### Step 2: Pricing & specs

| Field | Control | Rule |
|---|---|---|
| Total quantity available * | Decimal keypad | Greater than 0 |
| Unit of measure * | Segmented control: `kg` (Kilograms), `ton` (Tons), `box` (Boxes) | Required |
| Price per unit (₹) * | Decimal keypad | Greater than 0 |
| Sourcing {Coastal Port \| Aqua Farm} * | Picker of **my** mapped ports or farms. Each row reads "{name} ({district}, {state})" | Required. The port or farm **name** is sent as `region` (at most 200 characters) |
| {Seafood \| Aquafood} freshness * | Chips: Live · Fresh on Ice · Frozen · Processed. Values sent: `Live`, `FreshOnIce`, `Frozen`, `Processed` | Required. Default `FreshOnIce` |
| {Seafood \| Aquafood} grade * | Chips: Grade A (Premium) · Grade B (Standard) · Grade C · Ungraded. Values sent: `A`, `B`, `C`, `Ungraded` | Required. Default `A` |
| Product specifications | Built from `GET /categories/{categoryId}/dimensions?subcategoryId=` (see the controls table below), sorted by `sortOrder` | A required dimension must have a value: '"{name}" is a required dimension.' |

Each dimension is drawn according to its `controlType`:

| `controlType` | Mobile control | Value sent |
|---|---|---|
| Textbox | Text input | The text |
| Checkbox | Switch | `true` or `false` |
| DropdownList | Picker of `sourceValues` | The chosen value |
| RadioButtonList | Radio chips of `sourceValues` | The chosen value |
| RadioButton | Yes / No chips | `Yes` or `No` |
| CheckboxList | Multi-select chips | The values joined with commas |
| Upload | Text input, placeholder "Provide link/reference for document or certificate..." | The text, at most 500 characters |

**Changing the category or subcategory** reloads the dimensions and clears any values that no longer apply.

Messages:
- "Total quantity must be a positive number greater than 0."
- "Price per unit must be a positive number greater than 0."
- "Please select the sourcing {coastal port|aqua farm}."

### Step 3: Bidding rules

| Field | Control | Rule |
|---|---|---|
| Fixed price / direct sale | Switch. Help text: "Buyers will purchase directly at your asking price without negotiation" | Sends `saleType: "DirectSale"` when on and `"Bid"` when off. Also sends `isDirectSale` |
| Allow partial bids | Switch, on by default. Help text: "Permit buyers to purchase portions of the total quantity" | |
| Minimum bid quantity ({uom}) * | Decimal keypad, shown only when partial bids are on | Greater than 0 and no more than the total quantity. Sent as `null` when partial bids are off |
| Listing validity | Stepper or slider: 12, 24, 36, 48, 60 or 72 hours. Default 24 | The server accepts 1–720 hours |

Messages:
- "Minimum bid quantity must be a positive number greater than 0."
- "Minimum bid quantity cannot exceed the total available quantity."

**Note for the seller.** The validity countdown restarts when an admin approves the listing (`expiresAt = approval time + validityHours`). Show the hint "Your listing goes live for {n} hours after approval."

### Step 4: Photos and submit

**Adding photos:**
- Two actions: **Take photo** (camera) and **Choose from gallery**. Use `expo-image-picker` and ask for permission only when the action is first used.
- Accept JPG and PNG, up to 5 MB each. Compress anything larger before upload, to a long edge of 1600 px at quality 0.8.
- Show the chosen photos as a thumbnail grid, each with a remove (×) button. The first photo is the cover.
- Photos are recommended, not required. With no photos, the category's default image is used.

**Bottom buttons:**
- **Save draft:** creates or updates the listing and uploads the photos, but does not submit it. The listing stays a Draft.
- **Submit for approval:** creates or updates the listing, uploads the photos, then submits it.

The calls are made in this order, stopping at the first failure:

1. Create: `POST /listings`, or `PUT /listings/{id}` when editing. The body:
   ```json
   { "name", "description", "categoryId", "subcategoryId", "quantity", "uom", "pricePerUnit",
     "freshness", "grade", "region", "allowPartialBids", "isDirectSale", "saleType",
     "minBidQuantity", "validityHours", "categoryIconUrl", "dimensions": [{ "dimensionId", "value" }] }
   ```
   The response contains the new listing's id (`listingId` or `id`).
2. If there are new photos: `POST /listings/{id}/images` with `{ "images": [{ "fileName", "base64Data" }] }`.
3. When editing, for each removed photo: `DELETE /listings/{id}/images/{imageId}`.
4. For Submit only: `POST /listings/{id}/submit`.

**If step 1 fails,** stay on the form and show `detail`.

**If step 1 succeeded but a later step fails,** the listing already exists as a Draft. Tell the seller:

> "Your listing was saved as a draft, but {photos couldn't be uploaded | it couldn't be submitted}. Open it from My Listings to try again."

Then go to the listing's detail page. **Never** create a second listing on retry.

**On success,** show the toast "Listing submitted for approval" or "Draft saved", and go to that listing's detail page.

**Server checks:**
- the account must be Active ("Your account must be active to create listings.");
- the seller must have a branch;
- the category must match the seller's product type, using the product type message;
- the subcategory must belong to the category;
- a required dimension can't be missing.

**Item number.** The server assigns one in the form `S({n})-dd-MM-yyyy`. Show it on cards and on the detail page.

---

## 6. F3: My listings and the listing lifecycle

**API:** `GET /listings/mine?page=&pageSize=20&status=`. Use infinite scroll.

**Tabs (status filters):** All · Draft · Pending · Live · Partially sold · Sold out · Rejected · Expired · Cancelled.

**Each card shows:**
- the cover photo, the name and the item number;
- the category, then the variety;
- the quantity, as "{remaining} of {total} {uom} left";
- the price per unit;
- a sale type chip, Bid or Direct;
- a status pill;
- a bid count badge;
- an ends-in countdown, for Live and Partially sold listings only.

```mermaid
stateDiagram-v2
    [*] --> Draft: Save draft / create
    Draft --> PendingApproval: Submit
    PendingApproval --> Draft: Seller edits (goes back to draft, must submit again)
    PendingApproval --> Live: Branch admin approves
    PendingApproval --> Rejected: Branch admin rejects (reason)
    Draft --> Cancelled: Seller cancels
    PendingApproval --> Cancelled: Seller cancels
    Live --> PartiallyAllocated: A bid is accepted for part of the quantity
    PartiallyAllocated --> PartiallyAllocated: More bids accepted
    Live --> SoldOut: Accepted quantity reaches the total
    PartiallyAllocated --> SoldOut
    SoldOut --> PartiallyAllocated: Deal cancelled (downpayment missed), quantity returned
    Live --> Expired: Validity ends
```

What the seller can do in each status:

| Status | Pill | Actions |
|---|---|---|
| Draft | Grey "Draft" | Edit · Submit for approval · Cancel |
| PendingApproval | Amber "Pending Approval" | Edit (sets it back to Draft; show "Editing moves this listing back to draft. Submit again after saving.") · Cancel |
| Live | Green "Live" | View bids · Share. No edits allowed; the server rejects them with 409 |
| PartiallyAllocated | Blue "Partially sold" | View bids and deals |
| SoldOut | Navy "Sold out" | View deals |
| Rejected | Red "Rejected" | Show `rejectionReason` in a red card. **Duplicate as new listing**, which opens the form prefilled. A rejected listing can't be edited or resubmitted |
| Expired | Grey "Expired" | Duplicate as new listing |
| Cancelled | Grey "Cancelled" | None |

**Cancel** asks first: "Cancel this listing? Buyers won't see it." It then calls `DELETE /listings/{id}`. Only Draft and Pending listings can be cancelled.

---

## 7. F4: Listing detail (seller view): bids received

**API calls:**
- `GET /listings/{id}` for the listing;
- `GET /bids/listing/{id}?page=1&pageSize=100` for its bids;
- for Direct Sale listings, `GET /direct-purchases/received?listingId={id}` for the purchases.

**Sections:**

1. **Gallery** of the photos.
2. **Header:** the name, item number, status pill and countdown.
3. **Facts grid:**
   - category / variety;
   - freshness and grade;
   - the sourcing port or farm (from `region`), with the anchor or droplet icon;
   - the quantity, as "{remaining} of {total} {uom}";
   - the price, the sale type and the minimum bid;
   - the branch.
4. **Specifications:** the dimension values.
5. **Rejection reason,** if any.
6. **Bids received** (Bid listings only), sorted with the actionable ones first: Pending, Countered, Negotiating, then the rest.

Each bid card shows:
- the anonymised buyer: "Buyer #A12", with rating and a Verified badge;
- price per unit, quantity requested and total value;
- placed-at time;
- the status pill;
- for bids that were already accepted, the quantity allocated.

| Bid status | Seller actions |
|---|---|
| Pending / Negotiating / Countered | **Accept** · **Counter** · **Decline** · **Open chat** |
| Accepted / PartiallyAccepted | View deal (downpayment status, §8) |
| Declined / Expired | None |

**Accept:** `POST /bids/{id}/accept`

1. First ask: "Accept {qty} {uom} at ₹{price}/{uom}? Total ₹{total}. The buyer must pay a downpayment within 60 minutes."
2. Some or all of the listing may have been allocated to other bids since this bid was placed. In that case the server answers 409 with `title` = `PARTIAL_QUANTITY_CONFIRMATION_REQUIRED`. Show:

   > "Only {available} {uom} is left (buyer asked for {requested} {uom}). Accept {available} {uom} instead?"

   On Yes, call `POST /bids/{id}/accept?confirmPartialQuantity=true`.
3. If the listing doesn't allow partial bids, the 409 `detail` explains it. Show it, and don't offer to accept less.
4. On success the response carries `dealId`, `quantityFinal`, `subtotal`, `sellerReceivable`, `downpaymentAmount` and `downpaymentDueAt`. Show a result sheet: "Bid accepted. Waiting for buyer's downpayment of ₹{amount} by {time}." Then refresh the listing and its bids.
5. If this acceptance sells out the listing, the server declines all its other open bids automatically. The list refreshes to show that.

**Counter:** `POST /bids/{id}/counter` with `{ "pricePerUnit", "quantity" }`.
- **Form:** a bottom sheet prefilled with the bid's values.
- **Rules:** the price must be greater than 0. The quantity must be greater than 0, no more than the remaining quantity, and at least the minimum bid when partial bids are on.
- **Result:** the bid becomes **Countered**, and the buyer receives "Seller Countered Your Bid".

**Decline:** `POST /bids/{id}/decline`, after asking: "Decline this bid? The buyer will be notified."

**Open chat:** opens the negotiation thread (§10), using `GET /negotiation/thread/1/{bidId}`.

**Direct Sale listings** show **Purchases** instead of bids: buyer #, quantity, amount and time. Direct purchases complete instantly, with no downpayment window. The seller receives "Your Listing Was Purchased".

---

## 8. F5: Deal and downpayment (seller view)

A deal is created when the seller accepts a bid, the buyer accepts a proposal, or an offer is accepted in negotiation. From the seller's side:

```mermaid
stateDiagram-v2
    [*] --> AwaitingDownpayment: Deal created (60-minute window)
    AwaitingDownpayment --> InvoiceGenerated: Admin records buyer's downpayment
    AwaitingDownpayment --> Cancelled: Window passes, or admin resets
    Cancelled --> [*]: Quantity returned; bids or proposals declined because of this deal become Pending again
    InvoiceGenerated --> [*]
```

**Downpayment amount:**
- 15% or 30% of what the buyer pays, depending on the buyer's payment agreement;
- what the buyer pays = subtotal plus the buyer's service charges.

**While waiting,** the bid or proposal card shows the amber pill "Awaiting buyer downpayment" with a live countdown to `downpaymentDueAt`. The seller can't act on it during this time.

**If the window passes:**
- the seller receives "Buyer Missed Downpayment — Deal Cancelled";
- the listing (or request) quantity is returned;
- bids that were declined because of this deal become **Pending** again, and the seller can accept one of them.

Show this banner on the listing:

> "A deal fell through. {n} bids are open again."

**Once the downpayment is paid:**
- the seller receives "New Invoice #{number}";
- the card shows "Invoice generated", with a link to the invoice.

**Seller receivable.** This is the subtotal adjusted by the **seller's** own service charges. Show it on the deal sheet as "You receive ₹{sellerReceivable}".

---

## 9. F6: Buyer requests (browse, detail, propose)

### Browse

**API:** `GET /requests?page=&pageSize=20&categoryId=&subcategoryId=&search=&deliveryPref=&minPrice=&maxPrice=`

**What the feed returns.** The server already limits it to the seller's product type and branch. Don't send `productTypeId`, and don't offer a product type filter.

**Filters, in a bottom sheet:**
- category, limited to my categories;
- variety;
- delivery preference;
- price range;
- search.

**Each card shows:**
- the name and item number;
- category / variety;
- the quantity wanted, as "{remaining} of {total} {uom}";
- the expected price, as "Expected ₹{p}/{uom}", or "Open price" when there is none;
- the delivery preference;
- the sourcing districts, shortened to "Kakinada, East Godavari +2";
- the proposal count;
- an ends-in countdown;
- an "Open to counter" chip, when the buyer accepts counters.

### Detail

**API:** `GET /requests/{id}`

**What it shows:**
- the facts above;
- the description and photos;
- the full list of sourcing states and districts;
- whether partial fills are allowed;
- the minimum proposal quantity;
- the anonymised buyer.

**Eligibility.** If the response has `tradeBlockedReason` (product type, region or role), show it in a red card with a lock icon and **hide** the proposal form. Examples:
- "Sea Food seller is not allowed to place a proposal on an Aqua Food request."
- "This request is sourcing from outside your operating region…"

**Existing proposal.** If I already have an open proposal on this request (`GET /proposals/mine` filtered by `requestId`), show it instead of the form, with Edit, Withdraw and Open chat actions. The server allows only one active proposal per seller per request.

### Submit proposal

**API:** `POST /proposals`

| Field | Rule |
|---|---|
| Price per unit (₹) * | Greater than 0. Prefill the buyer's expected price, if any |
| Quantity offered ({uom}) * | Greater than 0 and no more than the remaining quantity. If the request **doesn't allow partial fill**, it must equal the full remaining quantity: lock the field and show "Buyer needs the full quantity". Otherwise it must be at least the minimum proposal quantity |
| Note | Optional, at most 500 characters. Placeholder "Grade, size/count, catch or harvest time…" |
| Delivery info | Optional, at most 500 characters. Placeholder "Pickup at {my port/farm}, or delivery terms…". Offer quick-fill chips with my port or farm names |

**Body:** `{ "requestId", "pricePerUnit", "quantityOffered", "note", "deliveryInfo" }`.

**Server messages to show word for word:**
- "This request does not allow partial fills. You must offer the full quantity."
- "Offered quantity (x) exceeds available quantity (y)."
- "Minimum proposal quantity is {n} {uom}."
- "You already have an active proposal on this request."
- the product type and region messages from §1.

**On success,** show "Your proposal has been submitted successfully!" and go to the proposal in My Proposals. The buyer receives "New Proposal on {request}".

---

## 10. F7: Negotiation thread (bids and proposals)

**One screen serves both cases.**
- To open it: `GET /negotiation/thread/{sourceType}/{sourceId}`, where `sourceType` is 1 for a bid and 2 for a proposal. The server creates the thread if it doesn't exist yet.
- To load messages: `GET /negotiation/thread/{threadId}/messages?page=&pageSize=50`. They come back newest first; show them oldest at the top and paginate upward.
- **Header:** the item name, the counterparty (Buyer #…), the current status, and the "latest terms" (price × quantity = total).

| Message type | Display |
|---|---|
| Text | A chat bubble |
| Offer | A card with price per unit, quantity and total. For the **latest** offer from the **other side**, show **Accept**, **Counter** and **Reject** buttons |
| System event | A centred grey line, e.g. "Bid accepted. Awaiting buyer downpayment." |

| Action | API | Rules |
|---|---|---|
| Send message | `POST /negotiation/thread/{id}/message` with `{ "text" }` | Not allowed once the thread is resolved |
| Make offer | `POST /negotiation/thread/{id}/offer` with `{ "pricePerUnit", "quantity" }` | At most 20 offers and counters per thread ("Maximum of 20 exchanges reached.") |
| Counter | `PUT /negotiation/thread/{id}/offer/{msgId}/counter` with `{ "pricePerUnit", "quantity" }` | Only on the other side's latest offer |
| Accept | `PUT /negotiation/thread/{id}/offer/{msgId}/accept` | Only on the other side's latest offer. **Creates the deal immediately** (§8). Handles the same `PARTIAL_QUANTITY_CONFIRMATION_REQUIRED` 409 as bids; retry with `?confirmPartialQuantity=true` |
| Reject | `PUT /negotiation/thread/{id}/offer/{msgId}/reject` | Only on the other side's latest offer. **Sets the whole bid or proposal to Declined**, not just the offer. Confirm first: "Reject this offer? This ends the negotiation and the {bid\|proposal} is closed. To keep negotiating, send a counter instead." |
| Confirm deal | `POST /negotiation/thread/{id}/confirm` | Shown only if an accepted offer exists and no deal was created for it |

**Resolved threads.** When the thread is resolved, hide the message box and show "This negotiation is closed."

**Requests where "Open to counter offers" is off** (decided 2026-11-18; see BUYER_JOURNEY_SPEC §10 and B7):
- **Hidden actions:** in a proposal thread for such a request, hide **Make offer** and **Counter**.
- **Banner:** show "This buyer is not accepting counter offers. The buyer will accept or decline your proposal as sent."
- **Still allowed:** the seller can send text messages and edit or withdraw a Pending proposal. The buyer can't counter either (revised 2026-12-13), so the proposal is accepted or declined as submitted.
- **Server answer** if the seller tries anyway: 409 "This buyer is not accepting counter offers on this request."
- **Request cards and detail (§9):** show the chip "No counter offers" whenever `openToCounter` is false.

**Refreshing.** The API has a SignalR hub at `/hubs/negotiation` (`JoinThread(threadId)`); use it when available. Otherwise poll the messages every 10 seconds while the screen is open. In both cases, also refresh when a push notification "New Offer in Negotiation" arrives.

---

## 11. F8: My proposals

**API:** `GET /proposals/mine?page=&pageSize=20`

**Tabs:** Active (Pending, Countered, Negotiating) · Accepted (Accepted, Partially accepted) · Closed (Declined, Expired).

**Each card shows:**
- the request name and category;
- my price × quantity = total;
- the allocated quantity, once accepted;
- the status pill;
- a "Placed by admin" chip when `placedByAdmin` is true;
- the updated-at time.

| Status | Actions |
|---|---|
| Pending | **Edit:** `PUT /proposals/{id}` with the same fields as submit; only Pending proposals can be edited · **Withdraw:** `DELETE /proposals/{id}`, after asking "Withdraw this proposal?" · Open chat |
| Countered / Negotiating | Open chat, to accept, counter or reject the buyer's offer |
| Accepted / PartiallyAccepted | Deal status (§8) and invoice link |
| Declined / Expired | None. A withdrawn proposal also shows as Declined |

```mermaid
stateDiagram-v2
    [*] --> Pending: Submit
    Pending --> Pending: Edit
    Pending --> Declined: Withdraw, or buyer declines
    Pending --> Countered: Buyer counters
    Countered --> Negotiating: Offers exchanged
    Negotiating --> Accepted: An offer is accepted
    Pending --> Accepted: Buyer accepts
    Pending --> PartiallyAccepted: Buyer accepts less than offered
    Pending --> Declined: Request filled by another proposal
    Accepted --> Expired: Buyer misses downpayment
    Declined --> Pending: The deal that displaced it fell through ("Proposal Active Again")
```

---

## 12. F9: Invoices (seller side)

**List:** `GET /invoices?direction=&status=&from=&to=&page=&pageSize=20`. For status counts on the tabs, `POST /invoices/status-counts`.

**Tabs:** All · Pending · Approved · Partially paid · Settled · Disputed · Overdue · Cancelled.

**Each card shows:** the invoice number, product, buyer #, amount, amount due, status pill and date.

**Detail:** `GET /invoices/{id}`, plus `GET /invoices/{id}/settlements` for the payment history. It shows:
- **line items:** the base line "{product} × {qty} {uom}", followed by the seller's service charge lines (Fixed or Percentage, signed);
- **totals:** total, paid and due;
- **settlements:** date, amount and reference for each payment.

**Download PDF:** `GET /invoices/{id}/pdf`. Save the file, then open the system share sheet.

**Raise dispute:** `POST /invoices/{id}/dispute` with `{ "reason" }` (required).
- **Who:** only the invoice owner, and only once per invoice.
- **When:** not on a Settled invoice.
- **Result:** the other party receives "Dispute on Invoice". When it is resolved, the seller receives "Dispute Resolved".

**Settlement** is done by admins only; the seller can only view it.

---

## 13. F10: Notifications

**API calls:**
- `GET /notifications`, grouped by time period;
- `GET /notifications/unread-count`, for the badge;
- `PUT /notifications/{id}/read` and `PUT /notifications/read-all`.

**Push.** Register the device with the Devices API after sign-in.

Tapping a notification opens:

| Title the seller receives | Opens |
|---|---|
| New Bid on {listing} | Listing detail → bids |
| New Offer in Negotiation | The thread |
| Buyer Countered Your Proposal | The proposal's thread |
| Your Proposal Was Accepted | Proposal → deal status |
| Your Proposal Was Declined / Proposal No Longer Available | My Proposals → Closed |
| Proposal Active Again / Proposal Quantity Adjusted | The proposal |
| Deal Confirmed | Deal status |
| Buyer Missed Downpayment — Deal Cancelled | The listing or proposal |
| Your Listing Was Purchased | Listing detail → purchases |
| New Invoice #{n} | Invoice detail |
| Listing Rejected / listing approved | Listing detail |
| Proposal Submitted on Your Behalf | The proposal (placed by admin) |
| Dispute on Invoice / Dispute Resolved | Invoice detail |

---

## 14. F11: Profile (seller)

**API:** `GET /auth/me`. The profile is **read-only** for traders; only the branch officer can change it. It shows:

- name, phone (verified), email, address, member since, rating, and a Verified badge;
- the branch;
- **Trading profile:**
  - the product type, with the anchor or droplet chip;
  - operating states and districts;
  - "My Coastal Ports" or "My Aqua Farms", each with name, district and pincode;
  - my categories and varieties;
- service charges assigned to me, read-only;
- language, change PIN, and sign out.

**Footer:** "Need to change your product type, ports or categories? Contact your branch officer." The footer has a call button.

---

## 15. Status pills (single source)

Use `STATUS_PILL` in `tokens.ts`, extended with the keys below. The label goes through `t()`.

| Entity | Status → label → tone |
|---|---|
| Listing | Draft → Draft → grey · PendingApproval → Pending Approval → amber · Live → Live → green · PartiallyAllocated → Partially sold → blue · SoldOut → Sold out → navy · Rejected → Rejected → red · Expired → Expired → grey · Cancelled → Cancelled → grey |
| Bid / Proposal | Pending → Pending → amber · Countered → Countered → purple · Negotiating → Negotiating → blue · Accepted → Accepted → green · PartiallyAccepted → Partially Accepted → green · Declined → Declined → red · Expired → Expired → grey |
| Downpayment | Pending → Awaiting downpayment → amber · Paid → Downpayment received → green · Expired → Downpayment missed → red · InsufficientQuantity → Quantity unavailable → red |
| Invoice | Pending, Approved, PartiallyPaid → amber · Paid, Settled → green · Disputed, Overdue → red · Cancelled → grey |

---

## 16. Current mobile app vs this spec

| Area | Today (`src/screens/seller/*`) | Required |
|---|---|---|
| Sourcing on a listing | `region` is set to the **branch name**, falling back to the hard-coded "Kakinada Hub", and the label always says "Coastal Port" | A picker of the seller's own ports (Sea Food) or farms (Aqua Food) from `/auth/me`; the name is sent as `region` (§5) |
| Product type awareness | None; everything is worded as seafood | Labels, icons and sourcing follow the product type (§1) |
| Category fallback | Falls back to the unfiltered `/categories` | Fallback filtered to my product type, or an error state |
| Listing create failure | `'mock-id'` used when the response has no id; photo and submit errors swallowed | §5 failure handling; never fake ids |
| Freshness, grade and unit values | Display labels ("Fresh on Ice", "Kilograms (kg)") held as values | Send the API values (`FreshOnIce`, `A`, `kg`) |
| Buyer requests list and detail | Mock `BUYER_REQUESTS` | `GET /requests`, `GET /requests/{id}`, with `tradeBlockedReason` (§9) |
| Proposal submit / edit / withdraw | Missing | §9 and §11 |
| My proposals | Mock `MY_PROPOSALS` | `GET /proposals/mine` (§11) |
| Bids on my listing | `ItemDetailSellerScreen` uses mock `bidsForItem` | `GET /bids/listing/{id}`, with accept, counter and decline (§7). `negotiationService.ts` already has the calls; wire them in |
| Negotiation | `NegotiationScreen` uses mock `NEGOTIATION_THREAD` | Live thread (§10); `negotiationService.ts` already has the calls |
| Partial-quantity accept | Not handled | Confirmation with `confirmPartialQuantity=true` (§7, §10) |
| Downpayment window | Not shown | Countdown and states (§8) |
| Seller-side calls to admin endpoints | `negotiationService` contains `/admin/deals/{id}/downpayment`, `/invoices/bid/{id}/settle` and `/admin/bids` | Remove them from seller flows; they are admin-only and return 403 |
| Home | Mixes mock banners and items with live calls | §4, using the seller dashboard API |
| Profile | Calls `/auth/profile`, which doesn't exist | `GET /auth/me`, read-only (§14) |
| Languages | English and Telugu | English, Telugu and Hindi |

**Suggested structure:**
- **Services:** one service per area, `listingService`, `bidService`, `proposalService`, `negotiationService` (already exists; clean it up), `invoiceService` and `dashboardService`. All use a shared `apiFetch(path, init)` that handles the base URL, the token, the 401 refresh and `parseApiError`.
- **Stores:** a `useProfileStore` that caches `/auth/me` (product type, ports or farms, categories) for the session, and refreshes it on pull-to-refresh in Profile.
- **Shared components:** `ProductTypeChip`, `StatusPill`, `Countdown`, `MoneyText`, `QuantityText`, `OfferCard`, `ConfirmSheet`, `EmptyState` and `ErrorState`.

---

## 17. API gaps and open questions

| # | Item | Impact | Proposal |
|---|---|---|---|
| S1 | *Corrected 2026-11-18:* `ListingExpiryJob` and `RequestExpiryJob` **do** expire items, but only every 15 minutes, and `BidProposalExpiryJob` expires only **Pending** bids and proposals | A listing can look Live for up to 15 minutes after `expiresAt`. Countered and Negotiating bids stay open on an expired listing | Mobile treats `expiresAt < now` as Expired and hides the actions. API: include Countered and Negotiating in the bid and proposal expiry job |
| S2 | A **Rejected** listing can't be edited or resubmitted (updates are allowed only for Draft and Pending) | The seller must re-enter everything | Mobile offers "Duplicate as new listing". Alternatively, the API allows Rejected → Draft on edit |
| S3 | `region` is free text holding the port or farm **name**, not an id | Renaming or merging a port breaks the link; buyers can't filter by port or farm | Add `coastalPortId` / `inlandAquaFarmId` to listings |
| S4 | The listing create API doesn't check that `region` is one of the seller's mapped ports or farms | A modified client could send any text | Validate on the server |
| S5 | No seller endpoint lists "my deals" with downpayment state (`/deals/downpayments/mine` is for buyers) | The seller's countdown has to be pieced together from bid or proposal data | Add `GET /deals/mine?side=seller` |
| S6 | Withdrawing a proposal sets it to **Declined** | The seller can't tell "I withdrew" from "buyer declined" | Add a `Withdrawn` status |
| S7 | The thread's 20-exchange limit isn't exposed | The app can't show "{n} offers left" | Return `exchangeCount` and `maxExchanges` on the thread |
| Q1 | Should sellers be able to pause a Live listing or reduce its quantity? | Not supported today | Product decision |
| Q2 | Can a seller change product type themselves? | Today only an admin can, and existing listings keep their type | Keep admin-only (recommended) |

---

## 18. Acceptance criteria

1. **Sea Food listing.** A Sea Food seller creates a listing. The sourcing picker lists only their coastal ports, the labels say "Seafood…", and the listing reaches Pending Approval with the port name as its region.
2. **Aqua Food listing.** The same as 1, but an Aqua Food seller sees only their aqua farms, Aqua Food categories and "Aquafood…" labels.
3. **No ports or farms.** A seller with none mapped sees the banner from §5 and can't continue past step 2.
4. **Request feed.** A Sea Food seller's request feed contains no Aqua Food requests, and the reverse.
5. **Wrong product type.** Opening an Aqua Food request link as a Sea Food seller shows "Sea Food seller is not allowed to place a proposal on an Aqua Food request." and no form.
6. **Outside region.** A request sourcing only from districts outside the seller's footprint shows the region message and no form.
7. **Partial accept.** After a 60 kg bid is accepted on a 100 kg listing, accepting an 80 kg bid shows "Only 40 kg is left…". Confirming creates a 40 kg deal, and the listing becomes Sold out.
8. **Downpayment countdown.** After an accept, the bid shows "Awaiting buyer downpayment" with a countdown. When the window passes, the deal is cancelled and the displaced bids show Pending again.
9. **Negotiation actions.** Accept, Counter and Reject appear only on the other side's latest offer. After an accept, the thread is closed.
10. **Failures.** Every failure shows the server's `detail` text, and no screen moves forward after a failed call.
11. **Languages.** Every screen in this spec renders fully in Telugu and Hindi.

## 19. Test cases

| # | Seller | Setup | Action | Expected |
|---|---|---|---|---|
| T1 | Sea Food | Ports: Kakinada FH, Visakhapatnam FH | Create listing, step 2 | The sourcing options are exactly those two ports |
| T2 | Aqua Food | Farms: Sri Sai Aqua Farm | Create listing | Categories are Aqua Food only, and the sourcing label reads "Aqua Farm" |
| T3 | Any | Partial bids on, min 50, total 40 | Continue on step 3 | "Minimum bid quantity cannot exceed the total available quantity." |
| T4 | Any | A required dimension is empty | Continue on step 2 | '"{Count/Size}" is a required dimension.' |
| T5 | Any | Create succeeds, photo upload fails | Submit | The draft-saved message; opens the draft; no duplicate on retry |
| T6 | Any | Listing in Pending | Edit and save | The status returns to Draft, with the warning shown first |
| T7 | Any | Listing Live | Try to edit | Edit is hidden; a direct API call returns 409 |
| T8 | Sea Food | Aqua Food request (deep link) | Open | The blocked card with the product type message |
| T9 | Any | Request without partial fill, remaining 500 kg | Propose 300 kg | The quantity is locked at 500; the server message is shown if bypassed |
| T10 | Any | Already has a Pending proposal | Open the request again | Shows my proposal with Edit and Withdraw, not a new form |
| T11 | Any | Bid Countered | Buyer makes a new offer | The seller sees Accept, Counter and Reject on it; the older offers have no buttons |
| T12 | Any | Accepted deal unpaid for 60 minutes | Wait | The seller gets "Buyer Missed Downpayment — Deal Cancelled"; the listing quantity is restored |
| T13 | Any | Settled invoice | Raise dispute | "Cannot dispute a settled invoice." |
| T14 | Any | Language set to हिन्दी | Walk F2 to F9 | No English strings remain, apart from user data |
