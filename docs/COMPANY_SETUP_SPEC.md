# Company Setup — Requirements & Design

**Module:** Company Setup (companies, company branches, company users)
**Apps:** Web portal (SarwaMart_UI), API (SarwaMart_API). Mobile: company users sign in and trade as today; no new mobile screens in v1.
**Status:** v1 in build (2026-12-13)

---

## 1. Purpose

Many SarwaMart customers are businesses with several locations and several people who buy or sell. Today every
trader is set up one by one, each with their own payment terms and service charges. Company Setup lets SarwaMart:

1. Record a customer **company** once: logo, short name, description, GST, contacts, head office, supporting
   documents, and the commercial terms SarwaMart agreed with it (payment agreement + service charges).
2. Record the company's own **branches** (its locations), each with a contact person, address and nearest
   SarwaMart branch. A branch uses the company's commercial terms unless SarwaMart sets different terms for it.
3. Let a **Company Admin** add the company's **users** (buyers and sellers, and other company admins). Each user
   trades under their branch's commercial terms automatically.

## 2. Decisions taken

| # | Question | Decision |
|---|---|---|
| D1 | How do company users sign in? | **Phone + 6-digit PIN**, the same as every SarwaMart user, on web and mobile. The form collects PIN + Confirm PIN instead of username/password. No new login method. |
| D2 | Where do company branches live? | A **new Company Branch** record under each company. SarwaMart's own branches (Branch Management) stay separate. Each company branch points to a **SarwaMart-operated** branch as its nearest branch. |
| D3 | Who manages a company? | **SarwaMart admins** (Super Admin, Admin, and Branch Manager for companies linked to their branches) create the company and its first Company Admin. The **Company Admin** (new role) then manages the company's branches and users. |
| D4 | Who sets commercial terms? | **SarwaMart admins only** (company level and branch overrides). Company Admins can see them but not change them. |
| D5 | How do terms reach invoices? | Company users' payment agreement and service charges are **written onto the user** whenever the company, the branch or the user changes. The existing deal, downpayment and invoice logic is reused unchanged. |
| D6 | What makes a company user tradeable? | Each buyer/seller gets **one product type and products from the company's list** (§5.6), and **operating locations, coastal sea ports and inland aqua farms from the company's** (§5.9), set by the Company Admin and defaulting to their branch's state and district, so the existing product-type and region rules apply. |

## 3. Reused from what is already built

| Existing piece | Reused for |
|---|---|
| Payment Agreement Type (Downpayment 15% / 30%) on users, `DownpaymentService` | Company and branch payment terms; downpayment % for company buyers |
| Service charge master (`/admin/service-charges`, Fixed ₹ or Percentage, per transaction or commission) and `UserServiceCharge` with optional custom value | Company and branch charge assignments; applied to company users' invoices by `DealChargeService` |
| SarwaMart branches with the **SarwaMart Operating Branch** flag | "Nearest SarwaMart branch" pickers show operated branches only |
| States, districts master | Company branch location |
| Product types, categories, subcategories | What the company and its users trade in (§5.6) |
| Phone + PIN login, PIN rules (6 digits, not all the same, not a sequence) | Company user sign-in |
| Image upload (`IImageProcessor` + `IFileStorageService`) | Company logo |
| File storage (`IFileStorageService`) | Supporting documents |
| Roles from `/metadata/roles` + role permissions in the database | New Company Admin role and company permissions |
| Trader rules (`TradeEligibility`, `ProductTypeScope`) | Company buyers/sellers follow the same rules |

## 4. Roles and permissions

New role: **CompanyAdmin** (`UserRole = 6`). New permissions:

| Permission | Super Admin | Admin | Branch Manager | Company Admin |
|---|---|---|---|---|
| `CompaniesView` — see companies | All | All | Companies whose nearest SarwaMart branch is theirs | Own company |
| `CompaniesManage` — create/edit company, documents, commercial terms, activate/deactivate | ✅ | ✅ | ✅ (own branches) | — |
| `CompanyBranchesManage` — add/edit company branches | ✅ | ✅ | ✅ (own branches) | ✅ own company (not commercial terms) |
| `CompanyUsersManage` — add/edit company users | ✅ | ✅ | ✅ (own branches) | ✅ own company |
| `CompanyItemsReview` — approve/reject/edit company users' listings and requests before SarwaMart decides (§5.7) | — | — | — | ✅ own company |
| `CompanyDashboardView` — company dashboard, team performance and reports (§5.8) | — | — | — | ✅ own company |

A Branch Manager may only pick one of their own SarwaMart branches as a company's nearest branch.

## 5. Data model

### 5.1 Company
| Field | Rules |
|---|---|
| Logo | Optional. JPG/PNG/WebP, ≤ 2 MB. Stored as WebP. Can be replaced or removed. |
| Short name | Required, 2–100 characters, unique (case-insensitive). |
| Description | Optional, ≤ 1000 characters. |
| GST number (GSTIN) | Optional. When given: 15 characters, valid GSTIN format, stored upper-case, unique. |
| Products | Required. The product types, products (categories) and sub-products (subcategories) the company trades in, picked from the catalog; can span more than one product type. Every product needs at least one sub-product. See §5.6. |
| Nearest SarwaMart branch | Required. Active and SarwaMart-operated. |
| Operating locations & supply mapping | Required: operating states and districts, coastal sea ports (if it trades Sea Food) and inland aqua farms (if Aqua Food). See §5.9. |
| Head office authorised person | Required, ≤ 100 characters. |
| Office contact number | Required, 8–15 digits (spaces, hyphens and a leading + allowed). |
| Office email | Required, valid email, ≤ 254 characters. |
| Head office address | Required free text, ≤ 500 characters. |
| Supporting documents | **Optional**. PDF/JPG/PNG, ≤ 5 MB each, up to 10 per company. Each can be removed. |
| Payment agreement | Required: Downpayment 15% or Downpayment 30%. |
| Service charges | At least one active service charge from the master; each with an optional custom value (₹ for Fixed, % for Percentage). |
| Active | Default active. A deactivated company's users can't sign in. |

### 5.2 Company Branch
| Field | Rules |
|---|---|
| Branch name | Required, ≤ 100 characters, unique within the company. |
| Contact person | Required, ≤ 100 characters. |
| Contact number | Required, 10-digit mobile. |
| Contact email | Optional, valid email. |
| State, District | Required; district must belong to the state. The default operating location of the branch's buyers and sellers (§5.3). |
| Address | Required free text, ≤ 500 characters. |
| Nearest SarwaMart branch | Required. Active and SarwaMart-operated. Defaults to the company's. |
| Commercial terms | **Use company terms** (default) or **Custom terms for this branch** (SarwaMart admins only): its own payment agreement and service charges, same rules as the company. |
| Active | Default active. Users can't be added to an inactive branch. |

### 5.3 Company User (a SarwaMart user linked to a company)
| Field | Rules |
|---|---|
| Name | Required, 3–100 characters. |
| Phone | Required, 10 digits, unique across SarwaMart. Used to sign in. |
| Email | Optional, valid, unique across SarwaMart. |
| Company branch | Required; active branch of this company. |
| Role | **Buyer**, **Seller** or **Company Admin**. Fixed after creation (create a new user to change it). |
| PIN / Confirm PIN | Required on create: 6 digits, the same in both, not all one digit, not a sequence. Optional on edit (reset). |
| Status | Active on creation. Can be deactivated and reactivated. Deactivation signs the user out everywhere. |
| Operating locations, ports, farms | Buyers and sellers only, from the company's (§5.9): one or more states and at least one district; ports for Sea Food or farms for Aqua Food (by the user's product type). Sellers must map at least one port or farm; buyers may skip it. Pre-filled with the branch's state and district. Company Admins get none. |
| Product type, products | Buyers and sellers only, required: one of the company's product types, and products and sub-products from the company's list (§5.6). Company Admins get none. The product type can't change once the user has listings or requests. |

On save the user also gets: account type Business, SarwaMart branch access = the branch's nearest SarwaMart
branch, and (buyers/sellers) the effective commercial terms (§6). If no operating locations are sent, the user gets
the branch's state and district. When a branch moves to another state or district, its users whose only location is
the branch's old one move with it; users given other locations keep them.

**One mobile number = one SarwaMart user.** Company users are ordinary rows in the Users table, so they sign in
the same way as everyone else (mobile + PIN, web and app) and get permissions from their role. Every entry point
(OTP sign-up, PIN sign-in, PIN setup, admin-created system/trader users, company users) stores the number in one
10-digit form: "+91 98765-43210", "919876543210" and "09876543210" are all "9876543210". Lookups also match older
rows saved with a +91/91/0 prefix, so those users still sign in and their number can't be registered again.
A number already used anywhere in SarwaMart (individual trader, staff or another company) is refused.
Token refresh is refused for a deactivated user or a user of a deactivated company.

### 5.4 What company buyers and sellers can see of other users
Company users see user information **only within their own company and their own role**:

| Viewer | Sees | Never sees |
|---|---|---|
| Company seller | All sellers of the same company: name, phone, email, company branch, status, and their listings, proposals, deals and invoices (read-only) | The company's buyers and Company Admins, other companies' users, individual traders |
| Company buyer | All buyers of the same company: same details, with their requests, bids, deals and invoices (read-only) | The company's sellers and Company Admins, other companies' users, individual traders |

- Web: **Company Sellers** / **Company Buyers** in the sidebar (`/my/team`); click a colleague to open their activity in a side panel.
- API: `GET /companies/team?search=` and `GET /companies/team/{userId}`. The caller's company and role are read from the
  database. Anyone outside the scope returns the same "not found" as a missing user, so existence isn't revealed.
  Individual traders, Company Admins and deactivated users get no team view. Each activity list shows the 50 most recent.
- Trade counterparties are unchanged: on their own (and their colleagues') bids, proposals and deals a trader still sees
  the other side's name, as trading requires. Traders have no other way to look up users.

### 5.5 No trading inside a company
Members of the same company never trade with each other:

| Action | Same company | Other companies / individual traders |
|---|---|---|
| Buyer bids on or buys (Buy Now) a listing | Blocked: "This listing is from a seller in your own company…" | Allowed |
| Seller sends a proposal on a request | Blocked: "This request is from a buyer in your own company…" | Allowed |
| SarwaMart admin bids / proposes on a trader's behalf | Blocked: "…belong to the same company. Members of a company can't trade with each other." | Allowed |

- Enforced in the API's shared trade-eligibility check, so every bid, direct-buy and proposal path (trader or admin on
  behalf) applies it, and the listing/request detail page shows the same message in place of the bid/proposal form.
- In the marketplace, the buyer's own company's listings stay visible but are greyed with a **Your company** badge, and
  "Only listings I can trade on" hides them.
- Individual traders are unaffected; product type and region rules still apply on top.

### 5.6 What a company trades in

A SarwaMart admin decides which products the company may trade in. Out of all the products on SarwaMart, a company
might be set up for, say, five; its users then work only within those five.

- **Company:** a SarwaMart admin picks product types → products → sub-products when creating or editing the
  company. Company Admins can see the list but not change it.
- **Company users:** whoever adds a buyer or seller (SarwaMart admin or Company Admin) picks one product type and
  products and sub-products **from the company's list only**. The generic admin user editor applies the same limit
  to company users.
- **Trading:** a company buyer or seller creates listings or requests, bids, buys and sends proposals only in the
  products assigned to them. This includes admins acting on their behalf. For a request that covers a whole
  product (no sub-product), having the product is enough.
- **Marketplace:** listings outside a company buyer's products stay visible but are greyed with a **Not your
  product** badge.
- **Narrowing the list:** removing a product or sub-product from the company removes it from every company user
  who has it. A user left with a product but none of its sub-products loses that product too. Existing listings
  and requests are not touched.
- **Upgrade:** companies created before this change keep everything under their old product type, and their
  buyers and sellers without products get the company's full list.
- Individual traders are unaffected.

### 5.7 Company Admin reviews listings and requests first

A company user's listing or request goes to their Company Admin first, then to SarwaMart. SarwaMart has the final
say and can approve or reject at any time, including before the Company Admin has reviewed it.

```
Draft ──submit──▶ Pending Company Review ──Company Admin approves──▶ Pending Approval ──SarwaMart approves──▶ Live
                          │      │                                         │
                          │      └──Company Admin rejects (reason)──▶ Rejected   └──SarwaMart rejects──▶ Rejected
                          └──SarwaMart approves / rejects directly──▶ Live / Rejected
```

- **Who:** company buyers' requests and company sellers' listings, when the company has at least one active Company
  Admin. With no active Company Admin they go straight to SarwaMart, as before.
- **Not affected:** individual traders, and SarwaMart admins creating or submitting on someone's behalf.
- **Company Admin:** sees only their own company's items. Approving sends the item to SarwaMart's queue; rejecting
  needs a reason (up to 500 characters). The user is notified either way, and the Company Admin is notified of each
  submission with a link to the item.
- **Company Admin edits:** the Company Admin can edit a company user's listing or request, including its images, while
  it is Pending Company Review or Pending Approval. It uses the same form as the user, limited to the user's products,
  ports/farms and operating locations. The SarwaMart branch can't be changed. The item keeps its status and its place
  in the queue, and the user is notified that it changed. Once SarwaMart decides (Live, Rejected), only SarwaMart can
  change it.
- **SarwaMart:** its approval queues also list items still waiting for the company, marked "Waiting for company
  review". SarwaMart can approve or reject them directly. The company's active Company Admins are then notified that
  the item no longer needs them, and it leaves their waiting list. For other items the queue shows which Company
  Admin approved each one, and when.
- **Edits by the user:** editing an item that is waiting (for the company or SarwaMart) puts it back to Draft;
  submitting it again starts with the Company Admin. A SarwaMart admin's edit of an item waiting for the company
  keeps it there.
- A rejected item stays rejected, as for SarwaMart rejections.
- Recorded on the item: reviewing Company Admin, review time, approved or not.

### 5.8 Company Admin dashboard and reports

The Company Admin monitors their company the way SarwaMart admins monitor the marketplace, limited to their own
buyers and sellers.

- **Scope:** the company's sellers' listings and its buyers' requests; bids and proposals on them or sent by the
  company's users; deals where the company bought or sold; and the company users' own invoices (not the other
  side's).
- **Privacy:** people outside the company show as "Other trader", with no phone number, as company users see the
  market (§5.4).
- **Dashboard** (same tiles and drilldowns as SarwaMart's, as of now unless noted):
  - **Needs action:** listings and requests waiting for the Company Admin's review (§5.7), overdue downpayments,
    stuck negotiations, overdue invoices. Registrations don't apply to companies.
  - **Invoices & payments:** what the company's buyers owe, what is owed to its sellers, disputes, aging; billed,
    collected and paid out in the period.
  - **Supply & demand:** live listings, open requests, no response, expiring in 24 hours.
  - **Activity in the period:** new listings, requests, bids and proposals against the previous period.
  - Filters: product type, product, sub-product, date range (default the last 90 days).
- **Team & Reports:**
  - **Team performance:** one row per buyer and seller with listings or requests created, live, waiting for
    review and rejected; offers sent and received; deals, trade value and quantity; money owed and overdue; late
    downpayments; last active. Sortable and searchable. Opening a person shows all their listings or requests,
    offers, deals and invoices.
  - **Trade & products:** sold by the company's sellers vs bought by its buyers over time; value, quantity and
    average price by product; service charges billed.
  - **Funnel:** listings and requests created in the period → submitted → approved by the company → approved by
    SarwaMart → got offers → traded.
  - **Invoice aging** and **downpayments at risk**, for the company's users.
- A Company Admin can open their users' invoices and listings from these screens (read only).
- **Invoices & Billing:** the same list SarwaMart admins use (status tabs with counts, filters, invoice detail,
  settlement history, PDF), limited to the invoices of the company's buyers and sellers. A Direction column says
  whether the company's buyer pays or the company's seller receives. The other party stays anonymous until the
  invoice is settled, as it does for the company user.
- **Pending Downpayments:** deals the company's buyers or sellers are on that are waiting for a downpayment, with
  the countdown and whether the buyer has reported a payment. People outside the company show as "Other trader",
  and an outside buyer's payment report isn't shown.
- Both are **read only**. Approving and settling invoices, recording or verifying downpayments, rejecting a payment
  report and expiring a deal stay with SarwaMart.

### 5.9 Operating locations and supply mapping

Companies and their buyers and sellers get the same **Step 2** as traders created by SarwaMart admins: where they
operate, and the coastal sea ports or inland aqua farms they trade from. The company's set is the outer limit for its
users, the way its product list is (§5.6).

- **Company** (SarwaMart admins, on Add / Edit Company):
  - Operating states (at least one) and operating districts (at least one, in those states). A state with none of its
    districts picked covers the whole state.
  - **Coastal sea ports** when the company trades in Sea Food, **inland aqua farms** when it trades in Aqua Food (both
    when it trades in both). At least one of each that applies; none for a product type it doesn't trade in. Each must
    lie inside the company's operating locations. Only ports and farms in the picked districts are offered; a new
    one can be added to the master list from the form.
  - Narrowing the company removes, from its users, the districts, states, ports and farms it no longer has. A user left
    with no location gets the company's, never none (none would mean "trades anywhere").
  - Existing companies start with their branches' states and districts (migration); ports and farms are mapped on
    their next edit. Their sellers can't be added until then.
- **Company buyer or seller** (Company Admin or SarwaMart admin):
  - Operating states and districts only from the company's (at least one district). A whole state only if the company
    covers it whole.
  - Ports (Sea Food user) or farms (Aqua Food user), only the company's, and only inside the user's own locations.
    Sellers must map at least one; buyers may skip it. Changing the user's product type clears the other kind.
  - Their locations decide who they trade with and where their requests source from, as for individual traders.

## 6. Commercial terms: inheritance

```
Effective terms for a company buyer/seller =
    their branch uses company terms ? company terms : branch's custom terms
```

- Terms are applied to the user (payment agreement + service charge assignments) when: the company is saved,
  the branch is saved, a user is created, or a user moves branch. Editing a company user's charges from the
  trader user screen is overwritten at the next save of the company or branch, so make changes at company or
  branch level.
- Each user gets only the charges for their side, from the charge's "Applies to": a buyer gets the
  buyer-only and both-sides charges, a seller the seller-only and both-sides charges. So one company can carry
  a buyer platform fee and a seller commission, and each lands on the right invoices.
- Company Admins don't trade, so no terms are applied to them.
- Deals already made keep the charges they were invoiced with; new terms apply to new deals only.

## 7. Screens (web portal)

**Navigation**
- Super Admin, Admin, Branch Manager: new sidebar item **Companies**.
- Company Admin: sidebar **Dashboard** (their company's dashboard, §5.8; the page they land on), **Team & Reports** (`/my/company/reports`), **My Company**, **Company Branches**, **Company Users** (`/my/company`, `/my/company/branches`, `/my/company/users`, each opening their company's page on that tab) **Company Reviews** (`/my/company/reviews`, with a badge counting items waiting), **Invoices & Billing** (`/invoices`, company-scoped) and **Pending Downpayments** (`/my/company/downpayments`). Company Admins don't trade, so they get no trading menus.

**7.1 Companies list** (`/companies`)
- Search by name, GST, phone or email; filter by status; paged.
- Columns: logo + short name, GST, nearest SarwaMart branch, branches count, users count, payment agreement, status.
- **Add Company** button (SarwaMart admins).

**7.2 Add / Edit Company** (`/companies/new`, `/companies/:id/edit`) — one page, three sections
1. **Company profile** — logo upload with preview, short name, description, GST, nearest SarwaMart branch; then the products the company trades in (product type → product → sub-product tree); then **Operating Locations & Supply Mapping** (states and districts multi-selects; ports and/or farms by the chosen products, with "Add a new port/farm"). The company page shows the same.
2. **Head office** — authorised person, office contact number, office email, head office address.
3. **Commercial terms** — payment agreement; service charges (tick, optional custom value).
4. **Supporting documents (optional)** — add files, see name/size, remove.

**7.3 Company page** (`/companies/:id`) — header (logo, name, status, GST) and three tabs
- **Overview** — profile, head office, commercial terms, documents (open/download, add, remove).
- **Branches** — list (name, contact, phone, district, nearest SarwaMart branch, terms = Company/Custom, status) and **Add Branch**.
- **Users** — list (name, phone, email, branch, role, status) and **Add User**.

**7.4 Add / Edit Company Branch** (`/companies/:id/branches/new`, `.../:branchId/edit`)
- Contact person, number, email; state, district, address; nearest SarwaMart branch.
- Commercial terms: "Use company terms" or "Custom terms" (SarwaMart admins only) with payment agreement + charges.

**7.5 Add / Edit Company User** (`/companies/:id/users/new`, `.../:userId/edit`)
- Name, phone, email, company branch, role (Buyer / Seller / Company Admin), PIN + Confirm PIN (on edit: optional "Reset PIN").
- Buyers and sellers: products, and **Operating Locations & Supply Mapping** from the company's (states, districts,
  then ports or farms by the user's product type), pre-filled with the branch's location; until changed by hand it
  follows the branch picked. The users list shows each user's locations and ports or farms.

**7.6 Company Reviews** (`/my/company/reviews`, Company Admin)
- Tabs **Seller Listings** / **Buyer Requests** with waiting counts; filter **Waiting for review** / **Reviewed** / **All**.
- Columns: item, product, seller or buyer (and company branch), quantity, price, submitted, status, actions.
- Details in a side drawer (photos, all item details, any earlier decision) with **Approve** and **Reject** (reason).
- SarwaMart's **Listings Approval** and **Requests Approval** queues tag company items "Company approved: {company}",
  naming the Company Admin and time.

**7.7 Team & Reports** (`/my/company/reports`, Company Admin)
- Filter bar (as the dashboard), headline tiles (sold, bought, active people, money owed), then tabs: **Team
  performance**, **Trade & products**, **Listings & requests funnel**, **Invoice aging**, **Downpayments**.
- Clicking a person opens their activity in a side drawer; invoices open the invoice.

**7.8 Invoices & Billing and Pending Downpayments** (`/invoices`, `/my/company/downpayments`, Company Admin)
- The SarwaMart admin screens with the company's data only (§5.8): status tabs, filters and the Seller, Buyer and
  Direction columns; invoice detail with settlements and PDF; downpayment rows with countdowns.
- No action buttons. A downpayment row says "Waiting for the buyer", "Payment reported · SarwaMart is verifying" or
  "Overdue · SarwaMart will follow up". The dashboard's invoice and downpayment tiles open these pages.

## 8. API

All under `/api/v1/companies`, authorised by the permissions in §4 and scoped by role.

| Method | Path | Purpose |
|---|---|---|
| GET | `/companies?search=&status=&page=&pageSize=` | List |
| GET | `/companies/mine` | Company Admin / company user: own company id |
| GET | `/companies/{id}` | Detail incl. charges, documents, counts |
| POST | `/companies` | Create (logo and documents as base64, optional; `operatingStateIds`, `operatingDistrictIds`, `coastalPortIds`, `inlandAquaFarmIds` required per §5.9) |
| PUT | `/companies/{id}` | Update (logo: replace or `removeLogo`; the four supply lists, omitted → unchanged). `GET /companies/{id}` returns them as `supply` |
| PUT | `/companies/{id}/status` | `{ isActive }` |
| POST | `/companies/{id}/documents` | Add documents (base64) |
| DELETE | `/companies/{id}/documents/{documentId}` | Remove a document |
| GET | `/companies/{id}/branches` | List branches |
| POST | `/companies/{id}/branches` | Create branch |
| PUT | `/companies/{id}/branches/{branchId}` | Update branch |
| PUT | `/companies/{id}/branches/{branchId}/status` | `{ isActive }` |
| GET | `/companies/{id}/users` | List users |
| POST | `/companies/{id}/users` | Create user (`operatingStateIds`, `operatingDistrictIds` — omitted → the branch's; `coastalPortIds`, `inlandAquaFarmIds`) |
| PUT | `/companies/{id}/users/{userId}` | Update user (optional `newPin`; the four supply lists omitted → unchanged) |
| PUT | `/companies/{id}/users/{userId}/status` | `{ isActive }` |

Company Admin review (§5.7), under `/api/v1/company-reviews`, `kind` = `listings` or `requests`:

| Method | Path | Purpose |
|---|---|---|
| GET | `/company-reviews/{kind}?status=pending\|reviewed\|all&page=&pageSize=` | Own company's items (`all` = every submitted item, including ones SarwaMart decided first) |
| GET | `/company-reviews/counts` | `{ listings, requests }` waiting |
| PUT | `/company-reviews/{kind}/{id}/approve` | → Pending Approval (SarwaMart) |
| PUT | `/company-reviews/{kind}/{id}/reject` | `{ reason }` → Rejected |
| GET | `/company-reviews/owners/{userId}` | A company user's products, operating locations, ports and farms, for the edit form |
| PUT | `/company-reviews/listings/{id}` | Edit a listing (same body as the admin on-behalf edit); status unchanged |
| PUT | `/company-reviews/requests/{id}` | Edit a request (same body as the admin on-behalf edit; `branchId` ignored); status unchanged |
| POST / DELETE | `/company-reviews/{kind}/{id}/images[/{imageId}]` | Add / remove images |

SarwaMart's `/admin/listings/pending` and `/admin/requests/pending` include Pending Company Review items
(`companyApproval.waitingForCompany = true`), and `/admin/{listings|requests}/{id}/approve` and `/reject` accept them.

Company Admin dashboard and reports (§5.8), under `/api/v1/company-dashboard`, always the caller's own company.
Dashboard endpoints take the `/admin/dashboard` filters (`productTypeId`, `categoryId`, `subcategoryId`, `from`, `to`):

| Method | Path | Purpose |
|---|---|---|
| GET | `/company-dashboard/overview` | Tiles, as `/admin/dashboard/overview` |
| GET | `/company-dashboard/invoices` | Invoice position, as `/admin/dashboard/invoices` |
| GET | `/company-dashboard/drilldown/{metric}` | Records behind a tile; outsiders anonymous |
| GET | `/company-dashboard/performance` | Totals, trend, products, funnel, one row per person |
| GET | `/company-dashboard/members/{userId}` | One buyer's or seller's activity |
| GET | `/company-dashboard/reports/invoice-aging` | Company users' unpaid invoices by age |
| GET | `/company-dashboard/reports/downpayment-risk` | Company deals waiting for a downpayment |
| POST | `/company-dashboard/invoices/search?page=&pageSize=` | Invoices & Billing list; body as `/admin/invoices` |
| POST | `/company-dashboard/invoices/status-counts` | Counts per status tab; body as the search |
| GET | `/company-dashboard/downpayments/pending` | As `/admin/deals/downpayments/pending`, company deals only |

A Company Admin may also read `/invoices/{id}`, `/invoices/{id}/settlements` and `/invoices/{id}/pdf` for invoices of
their company's users (403 otherwise).

SarwaMart's pending queues (`/admin/listings/pending`, `/admin/requests/pending`) return `companyApproval`
(`companyName`, `approvedByName`, `approvedAt`) on company items.

## 9. Acceptance criteria

1. A SarwaMart admin can create a company with only the required fields; logo and documents are optional.
2. GST, when entered, is validated and unique; a duplicate short name or GST is refused with a clear message.
3. Only SarwaMart-operated, active branches appear as "Nearest SarwaMart branch".
4. A company can have many branches; each defaults to company terms; a SarwaMart admin can switch a branch to custom terms.
5. A Company Admin signs in with phone + PIN, lands on My Company, and can add branches and users but can't edit company details or any commercial terms.
6. A company buyer's downpayment % and every company user's invoice service charges follow their branch's effective terms.
7. Changing the company's terms updates all users on branches that use company terms; branches with custom terms are unaffected.
8. A Branch Manager only sees and manages companies linked to their own SarwaMart branches.
9. Deactivating a company or user stops them signing in.
10. All new screen text is available in English, Telugu and Hindi.
11. A company user's listing or request goes to their Company Admin first and reaches SarwaMart only after the Company Admin approves it; it is tradable only after SarwaMart also approves it.
12. A Company Admin can't see or review another company's items, and a rejection needs a reason that the user sees.
13. A Company Admin's dashboard and reports count only their company's users and match the underlying records; other traders are never named.
14. A Company Admin can see each of their buyers' and sellers' performance and activity, but not another company's users.

## 10. Later (not in v1)

- Company users self-service on mobile (My Company screen).
- Company-level reports (deals, invoices, outstanding downpayments per company/branch).
- Approval step for users added by a Company Admin.
- Moving existing individual traders into a company.
