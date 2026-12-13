# Buyer journey (Sea Food & Aqua Food): flows and requirements for mobile

Status: Draft for build · Date: 2026-11-18
Companions:
- [BUSINESS_PROFILE_SPEC.md](BUSINESS_PROFILE_SPEC.md) covers registration up to approval.
- [SELLER_JOURNEY_SPEC.md](SELLER_JOURNEY_SPEC.md) is the other side of every trade. Shared rules, the negotiation screen and invoices are defined there and referenced here, not repeated.

This document starts where registration ends: an **approved (Active) buyer**.

**Sources of truth.**
- **Web portal:** `SarwaMart_UI-1`, buyer pages under `src/pages/portal/{listings,requests,bids,negotiations,invoices}`.
- **API:** `SarwaMart_API`, Listings, Bids, DirectPurchases, BuyerRequests, Proposals, Negotiation, Deals, Invoices, BuyerDashboard, TradeEligibility.

Where the web and the API disagree, **the API wins**. Web behaviours that must not be copied are listed in §15.

---

## 1. Sea Food vs Aqua Food: what changes for a buyer

Every buyer has exactly **one product type**, chosen in Business Profile step 5. Admins can change it later.

| Aspect | Sea Food buyer | Aqua Food buyer |
|---|---|---|
| Listings in the market feed | Sea Food listings only (the server filters) | Aqua Food listings only |
| Can bid on / buy | Sea Food listings from sellers in my region | Aqua Food listings from sellers in my region |
| Categories when posting a request | Sea Food categories mapped to me | Aqua Food categories mapped to me |
| Who sees my requests | Sea Food sellers only | Aqua Food sellers only |
| Seller's sourcing shown on a listing | Coastal port (anchor icon) | Aqua farm (droplet icon) |
| Wording | "Seafood freshness / grade", "Post a seafood requirement" | "Aquafood freshness / grade", "Post an aquafood requirement" |

**How the app decides the product type.** It's the same rule as for sellers (SELLER_JOURNEY_SPEC §1): read `productTypeName` from `GET /auth/me`. If it matches `/aqua|inland|farm/i`, the buyer is Aqua Food. Never hard-code the names.

**Region rule for listings.** The buyer's operating districts or states must overlap the **seller's** operating districts or states. Whether out-of-region listings appear in the feed is a **platform setting** (decision Q3, gap B4):
- **Greyed:** they are shown greyed out;
- **Hidden:** they are left out.

The detail response carries `tradeBlockedReason`:

> "This listing is from a seller outside your operating region. You can bid on or buy listings only from sellers who operate in your districts."

**Product type mismatch.** Opening a listing of the other product type, for example from a shared link, returns **403** with:
- "Aqua Food buyer is not allowed to bid on or buy a Sea Food listing."
- "Sea Food buyer is not allowed to bid on or buy an Aqua Food listing."

Show it on a full-screen blocked state, with a Back button.

**Region rule for requests.** A request's sourcing states and districts must come from the buyer's own operating footprint. The server rejects anything else (§9).

**Footprint semantics.** A state with no districts selected covers the whole state. A user or request with no locations at all (legacy data) is unrestricted.

---

## 2. Journey overview

```mermaid
flowchart TD
    A[Sign in with PIN] --> B{Account status}
    B -- UnderReview / Rejected --> R[Business Profile spec]
    B -- Active buyer --> H[Home]

    H --> M1[Market: live listings of my product type]
    M1 --> M2[Listing detail]
    M2 -- Blocked --> MB[Show blocked reason]
    M2 -- Bid listing --> BID[Place bid]
    M2 -- Direct sale --> BUY[Buy now]
    BUY --> INV[Deal + invoices created instantly]

    BID --> BS{Seller decides}
    BS -- Accept --> DEAL[Deal created: downpayment due in 60 min]
    BS -- Counter --> NEG[Negotiation thread]
    BS -- Decline --> X1[Bid declined]
    NEG -- An offer is accepted --> DEAL

    H --> RQ1[Post a requirement]
    RQ1 --> RQ2[Draft]
    RQ2 -- Submit --> RQ3[Pending approval]
    RQ3 -- Branch admin approves --> RQ4[Live]
    RQ3 -- Branch admin rejects --> RQR[Rejected, with reason]
    RQ4 --> PR[Sellers send proposals]
    PR --> PD{Buyer decides}
    PD -- Accept --> DEAL
    PD -- Counter --> NEG
    PD -- Decline --> X2[Proposal declined]

    DEAL -- Buyer pays; branch records payment --> INV2[Buyer invoice generated]
    DEAL -- 60 min pass unpaid --> EXP[Deal cancelled; quantity returned]
    INV2 --> SET[Settled by admin]
    INV2 -- Buyer disagrees --> DIS[Raise dispute]
```

---

## 3. Navigation for an Active buyer

| Bottom tab | Screen | Replaces today |
|---|---|---|
| Home | Buyer dashboard (§4) | `BuyerHomeScreen` (mixes mock data with live data) |
| Market | Live listings feed (§5) | `ItemsForBidListScreen` |
| My Bids | Bids and purchases (§7) | `MyBidsScreen` |
| My Requests | Requests and proposals (§9, §10) | `MyRequestsScreen` |
| Payments | Downpayments + invoices (§11, §12) | `InvoiceListScreen` (currently the "My Invoices" tab) |

**Payments tab.** It has two segments, **Downpayments** and **Invoices**. Show a red badge with the count of downpayments still due.

**Header actions:**
- **+ Post requirement** on Home and My Requests;
- the **bell**, with the unread count;
- the **avatar**, which opens Profile.

**Drawer:** Notifications · Profile · Language (English / తెలుగు / हिन्दी) · Sign out.

**Shared rules** (errors, refresh, prices, times, languages): see SELLER_JOURNEY_SPEC §3. They apply unchanged.

---

## 4. F1: Home (buyer dashboard)

**API calls:**
- `GET /buyer/dashboard/overview`, with date and category filters. Drilldowns use `GET /buyer/dashboard/drilldown/{metric}`.
- `GET /buyer/dashboard/urgent-actions`, for the Needs attention block.
- `GET /listings?page=1&pageSize=10`, for fresh listings.
- `GET /requests/mine/top`, for my latest requests.

| Block | Content | Tap goes to |
|---|---|---|
| Greeting | "Hello, {name}", product type chip, branch | Profile |
| **Payment due** (pinned top, only when present) | For each `downpaymentCountdowns` item: product, ₹amount, live countdown to `downpaymentDueAt` | Downpayment detail (§11) |
| Summary tiles | Active bids · Open requests · Downpayments due (₹) · Outstanding invoices (₹) | Drilldown list |
| Needs attention | `pendingCounterOffers` (from the seller, waiting on me) · `newProposals` on my requests | The thread / the proposal |
| Fresh in the market | Up to 10 listing cards (§5) | Listing detail |
| My requests | Up to 5, each with status, remaining quantity and proposal count | Request detail |
| Purchase pipeline | `GET /buyer/dashboard/pipeline`: Offer accepted → Downpayment verified → Contract & dispatch → Invoice settled | Deal / invoice |

**Filters:** the same date and category bar as the seller Home. Category options are limited to the buyer's own categories.

**Empty state** (no bids and no requests): two buttons, **Browse market** and **Post a requirement**.

---

## 5. F2: Market (browse live listings)

**API:** `GET /listings?page=&pageSize=20&categoryId=&subcategoryId=&search=&freshness=&grade=&minPrice=&maxPrice=`. Use infinite scroll.

**What the feed returns:**
- Only Live and Partially sold listings, already limited to the buyer's product type.
- Don't send `productTypeId` or `status`, and don't offer a product type filter.

**Filters, in a bottom sheet:**
- **Category and variety**, from `GET /categories/mine`;
- **Freshness:** Live, Fresh on Ice, Frozen, Processed;
- **Grade:** A, B, C, Ungraded;
- **Price range;**
- **Search.**

**Each card shows:**
- the cover photo (or the category image), the name and the item number;
- category • variety;
- the seller's sourcing port or farm, from `region`, with the anchor or droplet icon;
- the anonymised seller ("Seller #4F2A"), with rating and a Verified badge;
- the price per unit, as "₹450 / kg";
- the quantity available, as "{remaining} of {total} {uom}", with a progress bar;
- chips: **Direct sale**, then either "Partial OK · min {n} {uom}" or "Full lot only";
- freshness and grade;
- the bid count;
- an ends-in countdown from `expiresAt`.

**Primary button on the card:**
- **Buy now** for direct-sale listings;
- **Place bid** otherwise.

Both buttons open the listing detail with the action sheet already open.

**Out-of-region listings (decision Q3).** The server applies the platform setting `OutOfRegionListings` (`Greyed` | `Hidden`); the app needs no setting of its own.
- **Hidden:** the feed doesn't return these listings.
- **Greyed:** the feed returns them with `tradeBlockedReason` set (gap B4).

When a feed item has `tradeBlockedReason`, the app:
- shows the card at 50% opacity, with a lock chip reading "Outside your region";
- replaces the Place bid / Buy now button with **View**;
- keeps the card tappable, so the buyer can still see the price and specs on the detail page, which shows the blocked card from §6.

Use a filter toggle, **Only listings I can trade on**, to hide greyed cards locally. It's on by default; remember the choice per device.

---

## 6. F3: Listing detail (buyer view), bid and buy

**API calls:**
- `GET /listings/{id}` for the listing;
- `GET /bids/mine?listingId={id}`, or `GET /direct-purchases/mine` filtered by `listingId`, for my own activity on it.

**Sections:**
1. **Gallery.**
2. **Header:** name, item number, status pill, and countdown.
3. **Facts grid:**
   - category / variety;
   - freshness and grade;
   - the sourcing port or farm;
   - available quantity;
   - price;
   - sale type;
   - the minimum bid or purchase;
   - partial allowed or not;
   - the branch.
4. **Specifications:** the dimension name and value pairs.
5. **Seller card:** the anonymised name, rating and Verified badge. The real identity is never shown to buyers.
6. **My activity:** my bids or purchases on this listing, with status (§7).
7. **Action area**, decided by the table below.

| Condition | Action area shows |
|---|---|
| `tradeBlockedReason` present | A red card with a lock icon and the reason, word for word. Title: "You can't bid on this listing", or "You can't buy this listing" for direct sale. No form |
| Status isn't Live or PartiallyAllocated | "This listing is {Sold out \| Expired \| …}. Bidding is closed." |
| I already have a Pending / Countered / Negotiating bid | "You already have an active bid on this listing." with **View my bid** and **Open chat** buttons. No new form |
| Bid listing | **Place bid** button, which opens the sheet below |
| Direct sale listing | **Buy now** button, which opens the sheet below |

### 6.1 Place bid (Bid listings)

**API:** `POST /bids` with body `{ "listingId", "pricePerUnit", "quantityRequested", "note" }`.

| Field | Control | Rule (mirror the server) |
|---|---|---|
| Price per unit (₹) * | Decimal keypad, prefilled with the listing price | Greater than 0. Show a hint: "Seller's asking price ₹{p}/{uom}" |
| Quantity ({uom}) * | Decimal keypad, plus "Full lot" and "Partial" chips | **Partial allowed:** greater than 0, no more than the remaining quantity, and at least the **effective minimum**, which is `min(minBidQuantity, remaining)`. **Partial not allowed:** lock the field to the full quantity and show "Seller sells the full lot only" |
| Note | Multiline, optional | At most 500 characters |

**Live summary:** "{qty} {uom} × ₹{price} = ₹{total}". Add the line "Service charges and downpayment are calculated when the seller accepts".

**Confirm step:**
- **Message:** "Place bid of ₹{price}/{uom} for {qty} {uom}? Total ₹{total}. If the seller accepts, you must pay a downpayment within 60 minutes."
- **Buttons:** Cancel · **Place bid**.

**On success:**
- show the toast "Your bid has been placed successfully!";
- refresh My activity;
- the seller receives "New Bid on {listing}".

**Server messages to show word for word:**
- "Listing is not open for bids. Current status: {status}."
- "This listing does not allow partial bids. You must bid for the full quantity."
- "Requested quantity (x) exceeds available quantity (y)."
- "Minimum bid quantity is {n} {uom}."
- "You already have an active bid on this listing."
- the region and product type messages from §1.

**Never fake success.** If the call fails, stay on the sheet and show `detail`. Today's `PlaceBidModal` shows "Bid placed successfully!" even when the call fails. That must go.

### 6.2 Buy now (Direct sale listings)

**API:** `POST /direct-purchases` with body `{ "listingId", "quantity" }`. The price is always the listing price.

| Field | Rule |
|---|---|
| Quantity ({uom}) * | **Partial allowed:** greater than 0, no more than the remaining quantity, and at least `minBidQuantity`. **Partial not allowed:** locked to the full quantity |

**Confirm step:**
- **Message:** "Buy {qty} {uom} at ₹{price}/{uom} for ₹{total}? This purchase is final. Invoices are created immediately."
- **Buttons:** Cancel · **Buy now**.

**What happens:**
- The purchase completes **instantly**. There is no seller approval and **no downpayment window**.
- The response contains `dealId`, `quantityFinal`, `pricePerUnit`, `subtotal`, `buyerPayable` and `invoices[]`.

**Result sheet:**
- **Text:** "Purchase complete. You pay ₹{buyerPayable} (includes service charges)."
- **Buttons:** **View invoice** (the `invoices` item where `direction = Receivable`) and Done.

**Server messages:**
- "This listing does not allow partial purchases. You must buy the full quantity."
- "Requested quantity (x) exceeds available quantity (y)."
- "Minimum purchase quantity is {n} {uom}."
- "Listing is not available for purchase. Current status: {status}."

---

## 7. F4: My bids and purchases

**API calls:**
- `GET /bids/mine?page=&pageSize=20&status=`;
- `GET /direct-purchases/mine?page=&pageSize=20`.

**Tabs:** Active (Pending, Countered, Negotiating) · Won (Accepted, Partially accepted, plus direct purchases) · Closed (Declined, Expired).

**Each bid card shows:**
- the listing name and category;
- the anonymised seller;
- my price × quantity = total;
- the counter terms, when `counterPricePerUnit` is set: "Seller countered: ₹{p} × {q}";
- the allocated quantity, once won;
- the status pill and the updated time;
- a "Placed by admin" chip when `placedByAdmin` is true.

| Status | Actions |
|---|---|
| Pending | **Edit:** `PUT /bids/{id}` with `{ "pricePerUnit", "quantityRequested", "note" }`, under the same rules as §6.1 · **Cancel bid:** `DELETE /bids/{id}`, after asking "Cancel this bid? The seller will no longer see it." · Open chat |
| Countered / Negotiating | **Open chat**, to accept, counter or reject the seller's latest offer (§13). The card gets an amber "Your reply needed" ribbon when the latest offer came from the seller |
| Accepted / PartiallyAccepted | Shows the downpayment state (§11): "Pay ₹{amount} by {time}" with a countdown, then "Downpayment received", then a link to the invoice |
| Declined / Expired | None. A cancelled bid also shows as Declined (gap B6) |

**Notes:**
- **Edit or cancel** works only while the bid is **Pending**. Once the seller counters, the bid can only change through the chat.
- **Direct purchase cards** show: listing, quantity, price, total, date, and a **View invoice** button. They have no other actions.

```mermaid
stateDiagram-v2
    [*] --> Pending: Place bid
    Pending --> Pending: Edit
    Pending --> Declined: Buyer cancels, or seller declines
    Pending --> Countered: Seller counters
    Countered --> Negotiating: Offers exchanged
    Negotiating --> Accepted: An offer is accepted
    Pending --> Accepted: Seller accepts
    Pending --> PartiallyAccepted: Seller accepts less (partial confirm)
    Pending --> Declined: Listing sold out to other bids
    Pending --> Expired: Listing expires
    Countered --> Declined: Either side rejects an offer
    Negotiating --> Declined: Either side rejects an offer
    Accepted --> [*]: Downpayment paid, invoice generated
    Accepted --> Expired: Downpayment missed (deal cancelled)
    Declined --> Pending: The deal that displaced it fell through ("Bid Active Again")
```

---

## 8. F5: Post a requirement (buyer request)

**Entry points:**
- **+ Post requirement** on Home or My Requests;
- **Edit** on a Draft or Pending request;
- **Duplicate** on a Rejected, Expired or Cancelled request, which opens the form prefilled as a new request.

**Before showing the form,** load:
- `GET /categories/mine`, already limited to my product type. Never fall back to the unfiltered `/categories`;
- `GET /auth/me`, for `operatingStates` and `operatingDistricts`, which make up my footprint.

**Preconditions.** Each blocks the form with a message and a **Call branch** button:
- no categories: "No categories are mapped to your account. Please contact your branch officer.";
- no operating states: "Your operating states are not set up yet. Please contact your branch officer."

The form has three steps, with a step indicator. **Continue** validates only the current step.

### Step 1: What do you need

| Field | Control | Rule |
|---|---|---|
| Category * | Picker of my categories. The first one is preselected | Required |
| Variety (subcategory) * | Picker of the chosen category's subcategories. The first one is preselected | Required |
| Procurement title * | Text. Placeholder: "e.g. Bulk White prawns procurement Kochi" (Aqua Food: "e.g. Vannamei 40 count, 2 tons weekly") | Required, at most 200 characters |
| Requirements & quality specs * | Multiline. Placeholder: "Detail required grades, sizes, packing requirements..." | Required on the client, at most 2000 characters |

Messages:
- "Product category and subcategory are required."
- "Procurement title is required."
- "Requirements & quality specs are required."

**Edit mode.** If the request's saved category is no longer in my mapping, keep it in the picker so the request stays valid.

### Step 2: Quantity, price, sourcing

| Field | Control | Rule |
|---|---|---|
| Quantity needed * | Decimal keypad, plus a unit segmented control: `kg`, `ton`, `box` | Greater than 0 |
| Target price per unit (₹) | Decimal keypad, **optional**. Placeholder: "Optional budget benchmark..." | If filled, greater than 0. When it's empty, sellers see "Open price" |
| Delivery preference * | Chips: Either (pickup or delivery) · Buyer will pick up · Seller must deliver. Values sent: `Either`, `Pickup`, `Delivery` | Required. Default `Either` |
| Sourcing states * | Multi-select of **my** operating states. Preselected when I have only one | At least one |
| Sourcing districts * | Multi-select of **my** operating districts within the chosen states. When I pick more than one state, show the state name beside each district | At least one. Districts are dropped when their state is deselected |

**Why sourcing matters.** Only sellers operating in these districts can send proposals. Show this help line: "Only {Sea Food\|Aqua Food} sellers who operate in these districts can respond."

Messages:
- "Quantity needed must be a positive number greater than 0."
- "Target expected price must be a positive number greater than 0."
- "Please select at least one operating state."
- "Please select at least one operating district."

### Step 3: Terms, photos, submit

| Field | Control | Rule |
|---|---|---|
| Accept partial fill proposals | Switch, on by default. Help: "Permit sellers to propose lower quantities" | |
| Minimum proposal quantity ({uom}) * | Decimal keypad, shown only when partial fill is on. Default 20 | Greater than 0 and no more than the quantity. Sent as `null` when partial fill is off |
| Open to counter offers | Switch, **on by default**. Help when on: "Allow sellers to negotiate target prices". Help when off: "Sellers can't send counter offers. You accept or decline their proposals as sent." | When off, the server blocks counter offers from both sides on this request's proposals (decision Q1, §10) |
| Request validity | Stepper: 12, 24, 36, 48, 60 or 72 hours. Default 24 | The server accepts 1–168 hours |
| Photos | Same picker as seller listings (SELLER_JOURNEY_SPEC §5, step 4). Optional | JPG or PNG, up to 5 MB each |

Messages:
- "Minimum proposal quantity must be a positive number greater than 0."
- "Minimum proposal quantity cannot exceed the total quantity needed."

**Validity hint:** "Your request goes live for {n} hours after approval."

**Bottom buttons:** **Save draft** · **Submit for approval**.

The calls are made in this order, stopping at the first failure:
1. **Create or update:** `POST /requests`, or `PUT /requests/{id}` when editing. The body:
   ```json
   { "name", "description", "categoryId", "subcategoryId", "quantity", "uom",
     "expectedPricePerUnit", "deliveryPref", "allowPartialFill", "minProposalQuantity",
     "openToCounter", "validityHours", "operatingStateIds", "operatingDistrictIds", "categoryIconUrl" }
   ```
   The response contains `requestId` or `id`.
2. **New photos:** `POST /requests/{id}/images` with `{ "images": [{ "fileName", "base64Data" }] }`.
3. **Removed photos:** `DELETE /requests/{id}/images/{imageId}`, once per photo.
4. **Submit only:** `POST /requests/{id}/submit`.

**Editing a Pending request** sets it back to Draft on the server. With **Submit**, step 4 puts it back in the queue. With **Save draft**, warn first: "Saving moves this request back to draft. Submit again to send it for approval."

**Failure handling.** Same as seller listings:
- **Step 1 fails:** stay on the form and show `detail`.
- **A later step fails:** tell the buyer "Your request was saved as a draft, but {photos couldn't be uploaded | it couldn't be submitted}. Open it from My Requests to try again." Then go to the request detail. **Never** create a second request on retry.

**On success,** show "Buyer request created successfully!" or "Buyer request updated successfully!", then go to the request detail.

**Server checks:**
- "Your account must be active to create requests."
- "You must be assigned to a branch before creating requests."
- the category must match my product type;
- "Subcategory not found or does not belong to the selected category.";
- "One or more selected states are not among the buyer's operating states.";
- "One or more selected districts are not among the buyer's operating districts in the selected states."

**Item number.** The server assigns one (`B({n})-dd-MM-yyyy`). Show it on cards and on the detail page.

---

## 9. F6: My requests and the request lifecycle

**API:** `GET /requests/mine?page=&pageSize=20&status=`.

**Tabs:** All · Draft · Pending · Live · Partially filled · Fulfilled · Rejected · Expired · Cancelled.

**Each card shows:**
- the cover, the name and the item number;
- category / variety;
- "{remaining} of {total} {uom} still needed";
- the target price, or "Open price";
- the sourcing districts, shortened to "Kakinada, East Godavari +2";
- the status pill;
- a **proposal count badge**, highlighted when new proposals are waiting;
- an ends-in countdown, for Live and Partially filled only.

```mermaid
stateDiagram-v2
    [*] --> Draft: Save draft / create
    Draft --> PendingApproval: Submit
    PendingApproval --> Draft: Buyer edits (must submit again)
    PendingApproval --> Live: Branch admin approves ("Request Now Live")
    PendingApproval --> Rejected: Branch admin rejects ("Request Rejected", with reason)
    Live --> PartiallyFulfilled: A proposal is accepted for part of the quantity
    PartiallyFulfilled --> PartiallyFulfilled: More proposals accepted
    Live --> Fulfilled: Accepted quantity reaches the total
    PartiallyFulfilled --> Fulfilled
    Fulfilled --> PartiallyFulfilled: Deal cancelled (downpayment missed), quantity returned
    Live --> Expired: Validity ends (job runs every 15 min, "Request Expired")
    PartiallyFulfilled --> Expired
    Draft --> Cancelled: Buyer cancels
    PendingApproval --> Cancelled
    Live --> Cancelled: Buyer cancels (only while nothing is allocated)
```

| Status | Pill | Actions |
|---|---|---|
| Draft | Grey "Draft" | Edit · Submit · Cancel |
| PendingApproval | Amber "Pending approval" | Edit (with the warning from §8) · Cancel |
| Live | Green "Live" | View proposals · Cancel request |
| PartiallyFulfilled | Blue "Partially filled" | View proposals and deals. Can't be cancelled ("Cannot cancel a request that has allocated proposals.") |
| Fulfilled | Navy "Fulfilled" | View deals |
| Rejected | Red "Rejected" | Show `rejectionReason` in a red card · **Duplicate as new request**. A rejected request can't be edited |
| Expired | Grey "Expired" | Duplicate as new request |
| Cancelled | Grey "Cancelled" | Duplicate |

**Cancel** calls `DELETE /requests/{id}`, after asking first:
- for a Draft or Pending request: "Cancel this request?";
- for a Live request: "Cancel this request? Sellers can no longer send proposals."

---

## 10. F7: Request detail: proposals received

**API calls:**
- `GET /requests/{id}`;
- `GET /proposals/request/{id}?page=1&pageSize=100`. Each item has the anonymised seller, `rating`, `isVerified`, `pricePerUnit`, `quantityOffered`, `quantityAllocated`, `note`, `deliveryInfo`, `status`, `placedByAdmin` and `negotiationThreadId`.

**Sections:**
1. **Header:** name, item number, status pill, countdown, and "{remaining} of {total} {uom} still needed".
2. **Facts:**
   - category / variety;
   - target price;
   - delivery preference;
   - sourcing states and districts;
   - partial fill and minimum proposal quantity;
   - open to counter;
   - validity.
3. **Description and photos.**
4. **Rejection reason,** if any.
5. **Proposals,** sorted with the actionable ones first: Pending, then Negotiating, then Countered, then the rest. Within each group, sort by lowest price.

Each proposal card shows:
- "Seller #…", with rating and Verified badge;
- ₹{price}/{uom} × {qty} = ₹{total}, with a comparison to my target ("₹20 below target" in green, or "₹15 above target" in red);
- the note and delivery info;
- the status pill and the time;
- a "Placed by admin" chip when `placedByAdmin` is true.

| Proposal status | Buyer actions |
|---|---|
| Pending / Negotiating | **Accept** · **Counter** · **Decline** · **Open chat** |
| Countered (I countered; waiting for the seller) | **Open chat** · **Accept** (accepts the seller's original terms) · **Decline** |
| Accepted / PartiallyAccepted | Downpayment state and invoice link (§11) |
| Declined / Expired | None |

**Accept:** `POST /proposals/{id}/accept`
1. **Confirm:** "Accept {qty} {uom} at ₹{price}/{uom}? Total ₹{total}. You must pay a downpayment within 60 minutes or the deal is cancelled."
2. **409 with `title` = `PARTIAL_QUANTITY_CONFIRMATION_REQUIRED`:** show "Only {available} {uom} is still needed (seller offered {offered} {uom}). Accept {available} {uom} instead?" On Yes, retry with `?confirmPartialQuantity=true`.
3. **409 without that title** (for example, partial fill is off): show `detail`, and don't offer to accept less.
4. **On success,** the response carries `dealId`, `downpaymentAmount` and `downpaymentDueAt`. Go straight to the **Downpayment detail** (§11) with the countdown running.
5. **If this fills the request,** the server declines the other open proposals automatically, and their sellers receive "Proposal No Longer Available". Refresh the list.

**Counter:** `POST /proposals/{id}/counter` with `{ "pricePerUnit", "quantity" }`
- **Form:** a bottom sheet, prefilled with the proposal's values.
- **Rules:** price greater than 0; quantity greater than 0 and no more than the remaining quantity.
- **When it's allowed:** only on Pending or Negotiating proposals.
- **Result:** the proposal becomes **Countered**, and the seller receives "Buyer Countered Your Proposal".

**Decline:** `POST /proposals/{id}/decline`, after asking "Decline this proposal? The seller will be notified."

**When "Open to counter offers" is off (decision Q1):**
- **The seller** can't send an offer or a counter in the proposal's thread. The server answers 409: "This buyer is not accepting counter offers on this request." The seller app hides **Make offer** and **Counter** for these threads.
- **The buyer** can't counter either: `POST /proposals/{id}/counter` and offers or counters in the thread answer 409: "Counter offers are off for this request. Accept or decline the proposal as sent." The buyer app hides **Counter** and **Make offer** and shows that sentence instead. The buyer keeps **Accept** and **Decline**.
- **The seller** can still submit a proposal at any price and edit it while it is Pending. Their note reads: "This buyer is not accepting counter offers. The buyer will accept or decline your proposal as sent."
- **The request** shows the chip "No counter offers" on the seller's request card and detail.
- **Turning the switch on or off** is possible only while the request is Draft or Pending, because those are the only statuses where edits are allowed.

**Open chat:** `GET /negotiation/thread/2/{proposalId}`, then §13.

**Other server messages to show word for word:**
- "Proposal cannot be accepted in its current status: {status}."
- "The request is no longer open for proposals."
- "This request has no quantity remaining to allocate."
- "A deal for this proposal has already been created."

---

## 11. F8: Downpayments (bid and proposal deals)

A deal is created when the seller accepts my bid, when I accept a proposal, or when an offer is accepted in a thread. **Direct purchases have no downpayment.**

```mermaid
stateDiagram-v2
    [*] --> Pending: Deal created (60-minute window)
    Pending --> Claimed: Buyer reports payment with a reference (B1)
    Claimed --> Paid: Branch verifies the payment, then the invoice is generated
    Claimed --> Pending: Branch can't find the payment (reason given; window resumes)
    Pending --> Paid: Branch records the payment directly (no claim)
    Pending --> Expired: Window passes (job every 5 min, "Downpayment Window Missed")
    Pending --> InsufficientQuantity: Payment recorded but the quantity is gone
    InsufficientQuantity --> Expired: Buyer or admin releases the deal
    Paid --> [*]
    Expired --> [*]: Quantity returned; the displaced bids or proposals reopen
```

**Amount.** The downpayment is a percentage of what I pay (`buyerPayable`, which is the subtotal plus my service charges):
- **15%** when `paymentAgreementType` in `/auth/me` is `Downpayment15`;
- **30%** when it is `Downpayment30`.

Always show the server's `downpaymentAmount`. Never compute it on the device. The app's current constants (10% and 2.5%) are wrong and must be removed.

**List:** `GET /deals/downpayments/mine`. It returns my whole history: `dealId`, `productName`, `quantityFinal`, `subtotal`, `buyerPayable`, `downpaymentAmount`, `downpaymentStatus`, `downpaymentDueAt`, `downpaymentPaidAt`, `sellerName` and `createdAt`.

**Segments:** Due (Pending, Claimed) · Paid · Missed (Expired, InsufficientQuantity).

**Downpayment detail:**
- **Header:** product, quantity, seller #.
- **Amounts:**
  - "Deal value ₹{subtotal}";
  - "You pay ₹{buyerPayable} incl. service charges";
  - "Downpayment ({15|30}%) **₹{downpaymentAmount}**".
- **Countdown:** a large countdown to `downpaymentDueAt`. Under 10 minutes it turns red.
- **How to pay:** the payment instructions for **my branch** (UPI ID, bank account, or cash counter), plus the line "Use the deal reference {DEAL-xxxxxx} as the payment remark."
  - The API doesn't serve these yet (gap B2). Until it does, show "Pay your branch and share the transaction reference with your branch officer", with a **Call branch** button.
  - **Don't** copy the web's hard-coded UPI and bank details.
- **I've paid (decision Q2).** The buyer reports the payment from the app. The endpoint is new (gap B1).

  `POST /deals/{dealId}/downpayment/claim` with this body:
  ```json
  { "method": "Upi | BankTransfer | Cash", "reference": "string", "paidAt": "ISO date-time", "note": "string?", "proofImage": { "fileName", "base64Data" }? }
  ```

  | Field | Control | Rule |
  |---|---|---|
  | Payment method * | Chips: UPI · Bank transfer (IMPS/NEFT/RTGS) · Cash at branch | Required |
  | Transaction reference * | Text. Placeholder by method: "12-digit UPI ref / UTR" or "Cash receipt / voucher number" | Required, 6–50 characters. For UPI and bank transfer, letters and digits only |
  | Paid at * | Date and time picker, defaulting to now | Not in the future, and not before the deal was created |
  | Screenshot / receipt | Camera or gallery, optional | One image, JPG or PNG, at most 5 MB |
  | Note | Optional | At most 300 characters |

  **Rules:**
  - The **I've paid** button is enabled only while the status is Pending and the window is still open.
  - The deal moves to **Claimed**. Show "Payment reported. Your branch is verifying it." with the reference, and replace the countdown with "Verification pending".
  - **A claimed deal is not auto-expired** by the 60-minute job. There is no automatic verification deadline yet (Q5). Claimed deals sit at the top of the admin queue, `GET /admin/deals/downpayments/pending`, which now returns `downpaymentStatus` and `claim`.
  - The branch admin receives "Downpayment Reported — {product}". On **verify**, the existing record-downpayment flow runs: the status becomes Paid, and the buyer gets "New Invoice #{n}".
  - On **reject**, the buyer gets "Payment Not Found — {reason}". The deal returns to Pending with the window **extended by 15 minutes**, so the buyer can fix the reference. The **I've paid** button is enabled again.
  - **Only one open claim per deal:** "You have already reported a payment for this deal."

  **Server messages:**
  - "The downpayment window has closed."
  - "Deal does not have a pending downpayment."
- **When Paid:** "Downpayment received {time}", with a **View invoice** button. I also receive "New Invoice #{n}".
- **When Expired:** "The 60-minute window passed and this deal was cancelled." I receive "Downpayment Window Missed".
- **When InsufficientQuantity:** "Your payment was recorded, but the quantity is no longer available." Show a **Release deal** button, which calls `POST /deals/{dealId}/expire`. Add the line "Contact your branch about your refund."

**The Release deal button.** The API also lets the buyer release a **Pending** deal, but only once the window has passed: "The downpayment window has not expired yet — the buyer still has time to pay." The 5-minute job does this anyway, so show the button only for InsufficientQuantity.

**Linking to bids and proposals.** The downpayment DTO has no `bidId` or `proposalId`, and bid and proposal DTOs have no `dealId` (gap B3). Until that's fixed:
- won bid and proposal cards show "Downpayment due — open Payments" and switch to the Payments tab;
- the dashboard `downpaymentCountdowns` carries `dealId` for the pinned Home card.

**Push and local reminders:**
- schedule a local notification **15 minutes** before `downpaymentDueAt`: "₹{amount} downpayment for {product} is due in 15 minutes";
- cancel it once the status changes.

---

## 12. F9: Invoices (buyer side)

These work the same as the seller's (SELLER_JOURNEY_SPEC §12), with these buyer differences:
- **Which invoices:** the buyer sees **Receivable**-direction invoices, meaning what I owe. List them with `GET /invoices?direction=Receivable&…`.
- **Lines:** the base line "{product} × {qty} {uom}", followed by **my** service charge lines.
- **Totals:** Total · Paid (the downpayment shows as the first settlement) · Due.
- **When an invoice appears:** for a bid or proposal deal, once my downpayment is recorded; for a direct purchase, immediately.
- **Notifications:** "Invoice Approved", "Partial Payment Received", "Payment Confirmed" and "Invoice Overdue" (daily at 09:00 IST) open the invoice.
- **Dispute:** `POST /invoices/{id}/dispute` with `{ "reason" }`. Not allowed on a Settled invoice.

---

## 13. F10: Negotiation thread (buyer side)

This is the same screen and API as SELLER_JOURNEY_SPEC §10. Buyer-specific points:

- **Opening a thread:**
  - for a bid: `GET /negotiation/thread/1/{bidId}`, from My Bids or listing detail;
  - for a proposal: `GET /negotiation/thread/2/{proposalId}`, from request detail.
- **Header:** the item name, "Seller #…", and the latest terms.
- **The bid case:**
  - when the seller counters my bid, their offer arrives in the thread;
  - I **Accept** it with `PUT /negotiation/thread/{id}/offer/{msgId}/accept`. There is no `/bids/{id}/accept` for buyers; that endpoint is seller-only;
  - accepting creates the deal and starts **my** 60-minute downpayment window. Afterwards, go to the Downpayment detail.
- **Reject means the end.** Rejecting the other side's offer sets the whole bid or proposal to **Declined**. It doesn't just decline that one offer. Before rejecting, confirm:

  > "Reject this offer? This ends the negotiation and your {bid|proposal} is closed. To keep negotiating, send a counter instead."

- **Partial-quantity 409** on accept: handle it as in §10.
- **Offer limit:** at most 20 offers and counters per thread.
- **Realtime updates.**
  - The API has a SignalR hub at `/hubs/negotiation`. Call `JoinThread(threadId)`; it emits offer-actioned and thread-updated events.
  - Use it when available. Otherwise poll every 10 seconds while the screen is open, and also refresh on the "New Offer in Negotiation" push.

---

## 14. F11: Notifications and Profile

**Notifications.** The API calls are the same as for sellers. Tapping a title opens the screen below:

| Title the buyer receives | Opens |
|---|---|
| Request Now Live / Request Rejected / Request Expired | Request detail |
| New Proposal on {request} | Request detail → proposals |
| New Offer in Negotiation / Seller Countered Your Bid | The thread |
| Your Bid Was Accepted — Downpayment Required / Deal Confirmed — Downpayment Required / Downpayment Required | Downpayment detail |
| Downpayment Window Missed | Downpayment detail (Missed) |
| Payment Not Found — {reason} (new, B1) | Downpayment detail, with the **I've paid** button enabled again |
| Your Bid Was Declined / Bid No Longer Available / Offer Declined | My Bids → Closed |
| Bid Active Again / Bid Quantity Adjusted | The bid |
| Bid Placed on Your Behalf | The bid (placed by admin) |
| New Invoice #{n} / Invoice Approved / Partial Payment Received / Payment Confirmed / Invoice Overdue | Invoice detail |
| Dispute Resolved | Invoice detail |

**Profile.** `GET /auth/me`, read-only, as in SELLER_JOURNEY_SPEC §14, with these buyer differences:
- the **payment agreement**, read-only: "Downpayment 15%" or "Downpayment 30%";
- **operating states and districts**, which decide the listings I can trade on and the districts my requests can source from;
- **my categories and varieties.**

There is no port or farm section for buyers.

**Footer:** "Need to change your product type, region or categories? Contact your branch officer." with a **Call** button.

---

## 15. Current mobile app vs this spec

| Area | Today (`src/screens/buyer/*`) | Required |
|---|---|---|
| Post a requirement | `CreateRequestScreen` **makes no API call**: it shows a toast and goes back. Its fields (product chips, Any/A/B grade, "Needed by" date, required price per kg) don't match the API | A three-step form with `POST /requests` and submit (§8) |
| Place bid | `PlaceBidModal` shows **"Bid placed successfully!" even when the call fails** ("fallback mock success") | Show the server `detail`; never fake success (§6.1) |
| Bid quantity rules | Minimum ignored when stock is below the minimum; the full-lot rule isn't enforced | Effective minimum and full-lot lock (§6.1) |
| Direct sale | `placeDirectPurchase` exists, but the result isn't shown and no invoice link is given | Confirm, result sheet, invoice (§6.2) |
| Market feed | Calls `/listings/public`, then `/listings`; the Home fallback is `/listings/top`, which **doesn't exist**; `SELLER_ITEMS` mock used as the type | `GET /listings` with filters (§5) |
| Trade eligibility | Not shown; the bid form appears even when the buyer is blocked | `tradeBlockedReason` card and the 403 blocked state (§1, §6) |
| My requests | Live call, but falls back to mock `MY_REQUESTS` | Live only, with status tabs and actions (§9) |
| Proposals on my request | `MyRequestDetailScreen` uses mock `proposalsForRequest`; Accept, Counter and Decline buttons just call `onView` | `GET /proposals/request/{id}`, plus accept, counter and decline (§10) |
| My bids | Live call, mixed with mock `SELLER_ITEMS` lookups | Live bids and direct purchases, with edit and cancel (§7) |
| Downpayment | Constants are 10% and 2.5% (wrong); `settleDownpayment` calls an endpoint that doesn't exist; no countdown screen | §11, using server amounts |
| Reject offer | No warning | The warning from §13 |
| Home | Mock banners and `MY_REQUESTS` | The buyer dashboard API (§4) |
| Tabs | Home · My Bids · My Requests · My Invoices | Home · Market · My Bids · My Requests · Payments (§3) |
| Languages | English and Telugu | English, Telugu and Hindi |

**Suggested structure.** It extends the seller plan (SELLER_JOURNEY_SPEC §16):
- **Services:** `listingService` (shared), `bidService`, `directPurchaseService`, `requestService`, `proposalService` (shared), `dealService` (downpayments), `invoiceService` and `buyerDashboardService`. Each uses the shared `apiFetch`.
- **Shared components:** `ListingCard`, `RequestCard`, `ProposalCard`, `BidSheet`, `BuyNowSheet`, `TradeBlockedCard`, `DownpaymentCountdown` and `PaymentInstructions`.
- **Shared with the seller app:** `StatusPill`, `Countdown`, `MoneyText`, `OfferCard`, `ConfirmSheet`, and the negotiation screen.
- **Remove:** `constants/mockData` imports from every buyer screen, and the hard-coded `SERVICE_CHARGE_PERCENT` and `DOWNPAYMENT_*` constants.

---

## 16. API gaps and open questions

> **API status (2026-11-18):** B1, B4 and B7 are implemented in `SarwaMart_API`; the migration is `Phase34_DownpaymentClaimsAndPlatformSettings`. They are not yet committed or deployed. Endpoints:
> - `POST /deals/{id}/downpayment/claim` (buyer);
> - `POST /admin/deals/{id}/downpayment/reject-claim` with `{ "reason" }`. To **verify** a claim, use the existing `POST /admin/deals/{id}/downpayment`;
> - `GET` / `PUT /admin/settings/marketplace` with `{ "outOfRegionListings": "Greyed" | "Hidden" }`. The default is `Greyed`. Editing requires SettingsEdit, which only SuperAdmin has.
>
> Feed items now carry `tradeBlockedReason` for buyers. `MyDownpaymentDto` now has `claim`.

| # | Item | Impact | Proposal |
|---|---|---|---|
| B1 | No buyer endpoint to report a downpayment (UTR / reference). The web's "Make Downpayment" calls `PUT /invoices/bid/{id}/settle`, which doesn't exist | The buyer can't tell the system they've paid inside the 60-minute window; it depends on the branch noticing | **Decided (Q2): build it.** `POST /deals/{id}/downpayment/claim` (§11). Add a `Claimed` downpayment status that `DownpaymentExpiryJob` skips, and admin verify / reject endpoints. Verify reuses `RecordDownpaymentCommand`. Reject returns the deal to Pending with +15 minutes. Add the claim to the admin pending-downpayments queue. Fix the web page to use the new endpoint |
| B2 | Payment instructions (UPI, bank, counter) aren't served by the API; the web hard-codes one branch's details | Buyers may pay the wrong account | Add the payment details to the Branch master and return them on `/auth/me` or `GET /branches/{id}` |
| B3 | The downpayment DTO has no `bidId` / `proposalId`, and bid and proposal DTOs have no `dealId` or downpayment fields | Cards can't show their own countdown | Add `dealId`, `downpaymentStatus`, `downpaymentAmount` and `downpaymentDueAt` to `BidDto` and `ProposalOnRequestDto`, and the source ids to `MyDownpaymentDto` |
| B4 | The listings feed doesn't filter by region overlap | Buyers see listings they can't bid on, and only find out on the detail page | **Decided (Q3): configurable.** Add the platform setting `OutOfRegionListings` = `Greyed` \| `Hidden`, editable by SuperAdmin. **Hidden:** the feed excludes out-of-region listings for buyers. **Greyed:** the feed returns them with `tradeBlockedReason`. Do the region check in one batched query per page, not per item |
| B5 | Direct purchase and `PUT /bids/{id}` check the raw `minBidQuantity`, while `POST /bids` uses `min(minBid, remaining)` | When the remaining quantity is below the minimum, the last units of a direct-sale listing can never be bought | Use the effective minimum everywhere |
| B6 | Cancelling a bid sets it to **Declined** | The buyer can't tell "I cancelled" from "seller declined" | Add a `Withdrawn` status (shared with seller gap S6) |
| B7 | `openToCounter` on a request is stored but never enforced | The switch has no effect | **Decided (Q1):** on by default. When it's off, reject offers and counters from both sides on that request's proposals with 409: the seller gets "This buyer is not accepting counter offers on this request.", the buyer (thread offers and `POST /proposals/{id}/counter`) gets "Counter offers are off for this request. Accept or decline the proposal as sent." (Revised: the buyer's own counters were allowed at first; now the request takes proposals strictly as sent, matching the switch's help text.) |
| B8 | Cancelling a Live request leaves its Pending proposals open; the expiry job only closes proposals on **Expired** requests | Sellers keep waiting on a dead request | On cancel, decline the open proposals and notify their sellers |
| B9 | The expiry job closes only **Pending** bids and proposals; Countered and Negotiating ones stay open after the listing or request expires | Stale threads stay "active" | Include Countered and Negotiating in the expiry job |
| Q1 | ✅ Decided 2026-11-18: "Open to counter offers" is **on by default**. When it's **off**, seller counter offers are blocked | | See B7 and §10 |
| Q2 | ✅ Decided 2026-11-18: **yes**, the buyer reports the payment in the app | | See B1 and §11 |
| Q3 | ✅ Decided 2026-11-18: **configurable**, either greyed out or hidden | | See B4 and §5 |
| Q4 | ✅ Decided 2026-11-18: the default for `OutOfRegionListings` is **Greyed** | | Implemented as the default when no setting is stored |
| Q5 | How long a Claimed downpayment can wait for verification | Product decision | Recommend the end of the business day, then escalate to the branch manager |

---

## 17. Acceptance criteria

1. **Feed by product type.** A Sea Food buyer's market contains no Aqua Food listings, and the reverse. Opening an Aqua Food listing link as a Sea Food buyer shows the product type message, with no form.
2. **Outside region.** A listing from a seller outside the buyer's region shows the region message and no bid or buy action.
3. **Bid rules.** On a 100 kg listing with a 20 kg minimum and partial bids allowed, a 10 kg bid is blocked on the client with "Minimum bid quantity is 20 kg." When only 5 kg remain, a 5 kg bid is accepted.
4. **Full lot only.** On a listing that doesn't allow partial bids, the quantity is locked to the full lot.
5. **Bid failure.** A failed bid never shows a success message.
6. **Direct purchase.** Buy now completes instantly, shows "You pay ₹{buyerPayable}", and links to the invoice. No downpayment is shown.
7. **Request sourcing.** Posting a request offers only the buyer's own states and districts, and the request reaches Pending approval.
8. **Proposal partial accept.** On a 100 kg request with 70 kg already allocated, accepting a 50 kg proposal prompts "Only 30 kg is still needed…". Confirming creates a 30 kg deal and opens the downpayment countdown.
9. **Downpayment amount.** A buyer on Downpayment 30% sees exactly the server's `downpaymentAmount`, and a countdown to `downpaymentDueAt`.
10. **Missed window.** When the window passes, the deal shows Missed, and the bid or request quantity returns.
11. **Reject warning.** Rejecting an offer in a thread first warns that the bid or proposal closes. After rejecting, it shows Declined.
12. **Failures.** Every failure shows the server's `detail`, and no screen moves forward after a failed call.
13. **Out-of-region listings.** With `OutOfRegionListings = Greyed`, out-of-region listings appear greyed with "Outside your region" and no bid button. With `Hidden`, they don't appear at all.
14. **No counter offers.** On a request with "Open to counter offers" off, the seller sees no Make offer or Counter in the proposal thread. The buyer can still counter.
15. **Payment claim.** After the buyer reports a payment, the deal shows "Verification pending" and is not cancelled when the 60 minutes pass. When the branch verifies it, the invoice appears.
16. **Languages.** Every screen renders fully in Telugu and Hindi.

## 18. Test cases

| # | Buyer | Setup | Action | Expected |
|---|---|---|---|---|
| T1 | Sea Food | Market contains both types | Open Market | Only Sea Food listings |
| T2 | Aqua Food | Sea Food listing deep link | Open | 403 blocked state: "Aqua Food buyer is not allowed to bid on or buy a Sea Food listing." |
| T3 | Any | Seller in another district | Open listing | Region message; no Place bid |
| T4 | Any | Listing 100 kg, min 20, 95 kg allocated | Bid 5 kg | Allowed (effective minimum is 5) |
| T5 | Any | Listing without partial bids, 200 kg | Open the bid sheet | Quantity locked at 200 |
| T6 | Any | Already has a Pending bid | Open the listing | "You already have an active bid on this listing." with View and Chat buttons |
| T7 | Any | Pending bid | Edit the price, then cancel | Both succeed; the cancelled bid shows Declined |
| T8 | Any | Direct sale, 50 kg left | Buy 50 kg | Result sheet with the invoice; the listing becomes Sold out |
| T9 | Any | One operating state | Post a request | State preselected; districts limited to it |
| T10 | Any | Pending request | Edit and Save draft | Warning shown; status becomes Draft |
| T11 | Any | Request with 30 kg remaining | Accept a 50 kg proposal | Partial prompt for 30 kg; confirm, then the downpayment screen |
| T12 | Any | Proposal Pending | Counter ₹420 × 40 | Status Countered; the seller gets "Buyer Countered Your Proposal" |
| T13 | Any | Bid countered by the seller | Accept in the thread | Deal created; downpayment countdown opens |
| T14 | Any | Accepted deal, unpaid for 60 minutes | Wait up to 5 minutes more | Status Missed; "Downpayment Window Missed" received |
| T15 | Any | Partially filled request | Tap Cancel | "Cannot cancel a request that has allocated proposals." |
| T16 | Any | Language set to हिन्दी | Walk F1 to F10 | No English strings, apart from user data |
| T17 | Any | Setting Greyed; seller in another district | Open Market | Card greyed, "Outside your region", View only; the detail shows the region message |
| T18 | Any | Setting Hidden | Open Market | The out-of-region listing isn't in the feed |
| T19 | Any | Request with Open to counter off | Seller sends an offer through the API | 409 "This buyer is not accepting counter offers on this request." |
| T20 | Any | Request with Open to counter off | Buyer counters a proposal | Allowed; the seller can accept or reject |
| T21 | Any | Pending downpayment, 50 minutes left | Report UPI reference 412345678901 | Status Claimed; still not expired after 60 minutes |
| T22 | Any | Claimed downpayment | Branch rejects ("No credit found") | The buyer gets "Payment Not Found — No credit found"; Pending again with 15 more minutes |
| T23 | Any | Claimed downpayment | Report again | "You have already reported a payment for this deal." |
