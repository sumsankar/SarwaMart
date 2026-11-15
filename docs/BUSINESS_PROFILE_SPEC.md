# Join SarwaMart: Business Profile (7 steps), mobile spec

Status: Draft for build · Date: 2026-11-15
Source of truth: the web wizard (`SarwaMart_UI-1/src/pages/portal/register/RegistrationWizardPage.tsx`) and the API (`SarwaMart_API`, `RegistrationController` and the `Registration/*` handlers and validators). Where the two disagree, the API wins.

This document says what the mobile Business Profile flow must do, step by step. It covers screens, fields, validation, API calls, error handling, navigation and resume, then lists what the current mobile screens get wrong and what must change.

---

## 1. Where the flow sits

```
Splash → PublicLanding → MobileEntry → OTP → PINSetup
  → Business Profile (this spec, 7 steps)
  → UnderReview (application status)
  → after approval: SellerTabs / BuyerTabs
```

The user is signed in (holds an access token) for the whole flow. Every call below needs `Authorization: Bearer <token>`. The base path is `/api/v1`.

**When to open the flow.** After sign-in, use the user's `registrationStatus`:

| Status | Go to |
|---|---|
| `Registered` (profile not submitted yet) | Business Profile, on the step returned by `GET /registration/status` (§4) |
| `Rejected` | Business Profile, step 7 (Review), showing the rejection reason in a banner. All steps can be edited again. |
| `UnderReview` | UnderReview screen. The profile is locked and every save returns 409. |
| `Active` | The role's tabs |

## 2. The seven steps

| # | Label (progress bar) | Screen title | Saves to |
|---|---|---|---|
| 1 | Trading Role | How will you use SarwaMart? | `PUT /registration/role` |
| 2 | Account Type | Tell us about your business | `PUT /registration/account-type` |
| 3 | Profile | Your contact details | `PUT /registration/personal-details` |
| 4 | Branch | Choose your SarwaMart branch | `PUT /registration/branch` |
| 5 | Operations | What you trade and where | `PUT /registration/operations` |
| 6 | Product Focus | Pick your product focus | `PUT /registration/products` |
| 7 | Review & Submit | Review your application | `POST /registration/submit` |

**Order is enforced by the server.** Each save checks that the previous steps are done:
- step 2 needs a role;
- step 3 needs an account type;
- step 4 needs personal details;
- steps 5 and 6 need a branch;
- step 6 needs a product type.

If a step is out of order, the server answers 400 with "Please complete Step N (...) first." The app must therefore never skip ahead.

## 3. Shared behaviour (all steps)

### 3.1 Layout

Build one `BusinessProfileScreen` with an internal step index. Do not use seven stack routes; one screen keeps the state of earlier steps when the user goes back. If separate routes are kept, put the wizard state in a zustand store instead.

From top to bottom, the screen has:

1. **Top bar.** A back arrow and the text "Business profile · Step {n} of 7".
2. **Progress.** A thin bar plus seven dots, each dot labelled with its step label.
   - Completed dots can be tapped to go back to that step.
   - Future dots can't be tapped. The only way forward is Continue, because Continue saves.
3. **Step header.**
   - An eyebrow line with the step label, in amber, all caps.
   - The title, in a large heading.
   - A subtitle, in muted text (the subtitles are listed under each step below).
4. **Step body.** This part scrolls, and must stay clear of the keyboard (`KeyboardAvoidingView`).
5. **Error banner** (when there is one). Shown under the body. It has an alert icon and the message in red, with `accessibilityRole="alert"`.
6. **Sticky footer.**
   - **Back** button, shown from step 2.
   - **Primary button.** On steps 1–6 it reads "Continue →" and changes to "Saving…" with a spinner while saving. On step 7 it reads "Submit application" with a shield icon, and changes to "Submitting…" while submitting.
   - **While saving or submitting,** both buttons are disabled.

**Hardware or gesture back** acts like the Back button. On step 1 it asks "Leave registration? Your saved steps are kept." and then signs out or returns to the landing screen.

### 3.2 Saving and moving forward

When the user taps Continue:

1. Clear the error.
2. Run the step's client checks (listed under each step). If one fails, show its message and stop.
3. Call the step's API.
4. On a 2xx response, go to the next step.
5. On any other response, **stay on the step** and show the error:
   - for a non-2xx response, the body's `detail`, falling back to `title`;
   - for a network failure, "Couldn't reach SarwaMart. Check your connection and try again."

> The current mobile screens go to the next step even when the call fails (see §6). This is the main reason applications reach review half-empty or fail at submit. It must not happen.

**Error envelope.**
- A successful save returns `200` with `{ "message": "...", "currentStep": n }`.
- A failure returns `{ "type", "title", "status", "detail" }`. `detail` holds the text to show.
- The meaning of each status:

| Status | Meaning | App behaviour |
|---|---|---|
| 400 | Validation | Show `detail` on the step |
| 401 | Session expired | Send to sign-in |
| 404 | A chosen item is gone or inactive | Show `detail` and reload that step's list |
| 409 | Under review, or email already taken | Show `detail`. If the profile is under review, go to UnderReview |

**Going back.** Back never calls the API. The data of earlier steps stays in memory, and the user can change it and Continue again. Every save replaces what was stored before, so saving the same step again is safe.

### 3.3 Master data

| Data | Endpoint | Fields used | When loaded |
|---|---|---|---|
| Roles | `GET /metadata/roles` | `id`, `name` (`Seller`, `Buyer`) | Screen open |
| States | `GET /states` | `id`, `name` | Screen open (needed by steps 3 and 5) |
| Branches | `GET /branches?page=1&pageSize=100` | `id`, `name`, `code`, `city`, `stateName` | When step 4 opens |
| Product types | `GET /product-types?includeInactive=false` | `id`, `name`, `description` | Screen open |
| Districts | `GET /districts` (or `?stateId=` per state) | `id`, `name`, `stateId`, `stateName` | When step 5 opens |
| Categories | `GET /categories?productTypeId={id}` | `id`, `name`, `productTypeId`, `subcategories[]` (`id`, `name`) | When step 6 opens, and again whenever the product type changes |

How to read these responses:
- Lists come back either as a plain array or as `{ items: [...] }`. Handle both.
- GUIDs can differ in letter case between endpoints, so always compare ids case-insensitively.
- **Do not ship hard-coded fallback branches or categories.** If a list fails to load, show the empty or error state for that step with a **Retry** button.

### 3.4 Product type wording

The product types come from the master list (today "Sea Food" and "Aqua Food"). Join their names for wording such as "Post fresh Sea Food & Aqua Food stock…". Until the list loads, use "products".

The app decides whether a product type is Aqua Food by its name. If the name matches `/aqua|inland|farm/i`, it is **Aqua Food**:
- supply locations are **Inland Aqua Farms**, and each one is called a "farm";
- the icon is a droplet.

Any other product type is **Sea Food**:
- supply locations are **Coastal Ports**, and each one is called a "port";
- the icon is an anchor.

### 3.5 Languages

Every label and message must be available in English, Telugu and Hindi, matching the web portal. The current mobile `useI18n` covers only `en` and `te`, so Hindi must be added.

Reuse the web translations: `SarwaMart_UI-1/src/i18n/messages/*.ts` is keyed by the English text, and every string quoted in this spec already exists there. Placeholders use the form `{0}`.

---

## 4. Resume

When the screen opens, call `GET /registration/status`. It returns:

```json
{
  "currentStep": 4,
  "completedSteps": [1, 2, 3],
  "status": "Registered",
  "role": "Seller",
  "accountType": "Individual",
  "selectedBranch": { "id": "...", "code": "VSP", "name": "Visakhapatnam", "city": "...", "stateId": "...", "stateName": "..." },
  "canSubmit": false,
  "isLocked": false,
  "rejectionReason": null
}
```

How to use it:
- **Opening step:** start on `currentStep` (1–7). A value of 7 means all six steps are saved, so open the Review step.
- **Prefill:** fill in `role`, `accountType` and `selectedBranch` from the response.
- **Locked:** if `isLocked` is true, go to UnderReview.
- **Rejected:** if `rejectionReason` is set, show it in an amber banner on step 7, titled "Changes requested by your branch officer".

> **API gap (G1).** The status endpoint does not return what was saved in steps 3, 5 and 6: name, address, operating locations, ports or farms, and categories. A resumed user therefore sees those steps empty. They must fill them again before Continue, because each save replaces the stored data.
>
> Until the API adds it, the app keeps a local draft of the whole wizard in AsyncStorage (`sm_bp_draft`, keyed by user id) and fills the steps from that draft. The draft is cleared after submit.
>
> **Recommended:** add `GET /registration/profile`, which returns all saved values, and fill the steps from it.

---

## 5. The steps

### Step 1: Trading Role

**Subtitle:** "Choose your trading role. You can talk to our team later if you need both."

The step shows two option cards, with radio behaviour and full-width on mobile:

| Card | Icon | Title | Description |
|---|---|---|---|
| Seller | store | I want to sell | Post fresh {productTypes} stock, receive bids from verified buyers and close deals. |
| Buyer | cart | I want to buy | Browse live {productTypes} listings, place bids and post your purchase requirements. |

**Behaviour.**
- **Default:** Seller is preselected once the roles have loaded, unless resume says otherwise.
- **Selected card style:** navy border, light tint and a check mark in the corner.
- **Before roles load:** show a loader instead of the cards.
- **Client check:** a role must be selected. Message: "Please choose whether you want to sell or buy."

**API.** `PUT /registration/role`, body `{ "role": "Seller" | "Buyer" }`. Send the role **name**, not the id.
- The server accepts only `seller` or `buyer`, in any letter case.
- Server message: "Role must be 'seller' or 'buyer'."

**Knock-on effect.** The role decides whether ports or farms are required on step 5: they are required for sellers and optional for buyers.

### Step 2: Account Type

**Subtitle:** "This helps our team verify your account the right way."

| Card | Icon | Title | Description | Value sent |
|---|---|---|---|---|
| Individual | person | Individual proprietor | Personal trading, fishing or small-scale farming. | `Individual` |
| Business | building | Registered business | Companies, processing units, farms or wholesalers. | `Business` |

- **Default:** Individual.
- **API:** `PUT /registration/account-type`, body `{ "accountType": "Individual" | "Business" }`.

**Knock-on effect.** The choice changes the wording of step 3: the name label and its placeholder.

### Step 3: Profile

**Subtitle:** "We use these to reach you and to verify your registration."

| Field | Control | Required | Client rule | Server rule |
|---|---|---|---|---|
| Name | Text. Label "Full name" (Individual) or "Business / contact name" (Business). Placeholder "e.g. Rajesh Kumar" or "e.g. Sri Lakshmi Traders" | Yes | Trimmed, 2–150 characters | 2–150 characters, letters, spaces and periods only (see G2) |
| Mobile number | Read-only row: "+91 {phone}" with a green "Verified" badge | n/a | n/a | Not sent; comes from OTP |
| Email | Email keyboard. Label "Email (optional)", placeholder "name@company.com" | **No** | If entered, a valid email | Valid, at most 254 characters, unique (409 "Email address is already in use.") |
| Street address | Multiline (2 lines). Placeholder "Door no., street, area, landmark" | Yes | Not empty, at most 500 characters | At most 500 characters |
| City | Text. Placeholder "e.g. Hyderabad" | Yes | Not empty, at most 100 characters | At most 100 characters |
| State | Picker: bottom sheet with search, list from `/states`. Placeholder "Select state" | Yes | Must be chosen | Must exist |
| Pincode | Number pad, digits only, max length 6. Placeholder "6 digits" | Yes | Exactly 6 digits | `^\d{6}$` |

Layout: the Name, Mobile and Email fields come first. Below them, under an "Address" sub-heading with a map-pin icon, come Street address, City, State and Pincode.

**Client messages.** Check in this order:
1. "Full Name is required"
2. "City is required"
3. "Please enter a valid 6-digit pincode"
4. "Address is required"
5. "State selection is required"

**Fields.** Prefill the email if the user's account already has one. Don't preselect a state: the web app picks the first state on the list, and that silent default is a known issue, so don't copy it.

**API.** `PUT /registration/personal-details`

```json
{ "name": "Rajesh Kumar", "email": null, "stateId": "<guid>", "city": "Kakinada", "pincode": "533001", "address": "Door 4-12, Main Road" }
```

The rules for the body:
- `email` is `null` when the field is empty, never an empty string.
- Send only the fields above. The current mobile app also sends `phone`, `phoneNumber`, `mobileNumber` and `state`, which the API ignores; remove them.

### Step 4: Branch

**Subtitle:** "Your branch officer handles your onboarding and trades."

- **Cards:** one option card per active branch.
  - Icon: map pin.
  - Title: the branch name.
  - Meta line: "{city}, {stateName}".
- **Default:** if nothing was saved before, select the branch in the same state as the address from step 3. If there is none, select nothing and let the user choose. The web app selects the first branch on the list; don't copy that.
- **Long lists:** show a search box when there are more than 8 branches.
- **States:** a spinner while loading.
- **Errors and empty list:**
  - if the list is empty: "No operational branches are available yet. Please contact support.";
  - if the load fails: "Unable to load operational branches. Please go back and try again.", plus a Retry button.
- **Client check:** a branch must be selected. Message: "Please select an operational branch".
- **API:** `PUT /registration/branch`, body `{ "branchId": "<guid>" }`. The server answers 404 if the branch is inactive.

### Step 5: Operations (product type and locations)

**Subtitle:** "Your product type and operating locations help us match you with the right partners."

This is a **new step for mobile**. It has four sections, in this order.

**5a. Product type** (required; hint "What do you primarily trade in?")
- **Cards:** one option card per product type.
  - Icon: anchor for Sea Food, droplet for Aqua Food.
  - Title: the product type name.
  - Description: the type's `description` from the master list. If it has none, use "Sourced from coastal ports." or "Sourced from inland aqua farms.".
- **Changing the type** clears the ports or farms added in 5d, and clears the category choices for step 6. The server also drops saved categories that don't belong to the new type.

**5b. Operating states** (required; hint "States where you buy or sell.")
- **Control:** multi-select chips, with a "{n} selected" count next to the heading.
- **Long lists:** show a search box when there are more than 8 states. If nothing matches, show 'No states match "{query}".'

**5c. Operating districts** (required; hint "Districts within your selected states.")
- **Control:** multi-select chips listing only the districts of the states chosen in 5b.
- **Chip labels:** when more than one state is chosen, each chip reads "{district} · {state}".
- **Select all / Clear all:** a link at the right of the heading, shown when there is more than one district. It acts only on the districts currently shown by the search filter.
- **Long lists:** show a search box when there are more than 12 districts. Cap the list height and let it scroll inside the section.
- **Empty states:**
  - no state chosen yet: "Select at least one operating state to see its districts.";
  - no districts set up: "No districts are set up for the selected states yet."
- **Removing a state** also removes its districts from the selection, and any ports or farms that sit in those districts.

**5d. {Coastal Ports | Inland Aqua Farms} you trade from.** Shown only after a product type is chosen.
- **Required:** for **sellers**. Hint: "Add each {port|farm} your stock comes from."
- **Optional:** for **buyers**. Hint: "Optional for buyers: add the {port|farm}s you usually source from."
- **Before any district is chosen:** show "Select your operating districts first."
- **Privacy rule.** Traders never see the master list of ports and farms, because it would reveal who else trades on SarwaMart. They type their own. On save, the API matches each name to an existing record or creates a new one.
- **Added entries:** shown as cards with the icon, the name, and "{city}, {district}, {pincode}" underneath. Each card has Edit (pencil) and Remove (X) buttons. While an entry is being edited, its card is dimmed and labelled "Editing…".
- **Adding an entry:** an "Add a {port|farm}" button, which reads "Add another {port|farm}" once at least one exists. It opens a form, as a bottom sheet on mobile:

| Field | Ports | Farms | Rule |
|---|---|---|---|
| Name. Placeholder "e.g. Kakinada Fishing Harbour" or "e.g. Sri Sai Aqua Farm" | Required | Required | At most 150 characters. Must not repeat another entry in the list (case-insensitive): 'You have already added "{name}".' |
| State | Required | Required | Picker limited to the states chosen in 5b. Changing it clears District |
| District | Required | Required | Picker limited to the districts chosen in 5c within that state. Disabled ("Select a state first") until a state is chosen |
| Address line 1. Placeholder "Survey no., village" | n/a | Required | At most 200 characters |
| Address line 2. Placeholder "Mandal, landmark" | n/a | Optional | At most 200 characters |
| City / town | Required | Required | At most 100 characters |
| Pincode | Required | Required | Exactly 6 digits |
| Notes. Placeholder "Anything that helps our team identify it" | Optional | Optional | At most 1000 characters |

- **Form defaults:** if only one state is chosen, prefill State with it. If that state has only one chosen district, prefill District too.
- **Form messages:** check in this order:
  1. "Enter the {port|farm} name."
  2. "Select the state."
  3. "Select the district."
  4. "Enter the farm address." (farms only)
  5. "Enter the city."
  6. "Enter a valid 6-digit pincode."
- **Form buttons:**
  - **Cancel** closes the form.
  - **Add {port|farm}** adds the entry. When editing, this button reads "Save changes" instead.
  - None of these buttons call the API; the step's Continue saves everything.

**Client checks on Continue.** Check in this order:
1. "Please select the product type you trade in"
2. "Please select at least one operating state"
3. "Please select at least one operating district"
4. Sellers only: "Please select at least one of the {coastal ports|inland aqua farms} you trade from"

**API.** `PUT /registration/operations`

```json
{
  "productTypeId": "<guid>",
  "operatingStateIds": ["<guid>"],
  "operatingDistrictIds": ["<guid>"],
  "coastalPortIds": [],
  "inlandAquaFarmIds": [],
  "newCoastalPorts": [
    { "name": "Kakinada Fishing Harbour", "districtId": "<guid>", "city": "Kakinada", "pincode": "533001", "comments": null }
  ],
  "newInlandAquaFarms": []
}
```

How to fill the body:
- **Ports or farms, never both:** send ports for Sea Food or farms for Aqua Food, and leave the other array empty. The server rejects a body with both.
- **Farm entries** also carry `addressLine1` and `addressLine2`. Send `addressLine2` as `null` when it is empty.
- **The two id arrays** (`coastalPortIds`, `inlandAquaFarmIds`) are always empty from the trader app.

What the server enforces:
- Every new port or farm must sit in one of the chosen operating districts.
- No name may appear twice in the body.
- A seller must end up with at least one port or farm: "Sellers must map at least one coastal port or inland aqua farm they trade from."
- If a typed name matches an *inactive* master record, the server returns 'We couldn't add the port "{name}". Please contact support.' Show it as it is.

### Step 6: Product Focus

**Subtitle:** "Pick your product focus."

- **Load:** call `GET /categories?productTypeId={step-5 type}`. Only categories of the chosen product type can be picked; the server rejects any others with "One or more selected categories do not belong to the chosen product type."
- **Summary strip** at the top: "{Product type} catalogue" on the left and "{n} categories · {m} varieties selected" on the right.
- **Category rows:** one row per category.
  - A checkbox, the category name, and a sub-line.
  - The sub-line reads "All varieties" if the category has no subcategories, "{x} of {y} varieties" once selected, or "{y} varieties" otherwise.
  - A chevron expands the row to show its subcategories (varieties) as chips.

Selection rules:

| Action | Result |
|---|---|
| Tick a category | Selects it and **all** its varieties, and expands the row |
| Untick a category | Clears it and all its varieties |
| Tap a variety chip while its category is unselected | Selects the variety, and the category with it |
| Untick a variety | Leaves the category selected, even with zero varieties |

**Empty and error states.**
- No categories for the chosen type: "No categories are available for {type} yet."
- The load fails: "Unable to load product categories. Please go back and try again.", plus a Retry button.

**Client check:** at least one category. Message: "Please select at least one product category of interest".

**API.** `PUT /registration/products`, body `{ "categoryIds": [...], "subcategoryIds": [...] }`.
- **Arrays:** both must be present, even if `subcategoryIds` is empty, and neither may contain duplicates.
- **Varieties:** each one must belong to a category in `categoryIds`.

### Step 7: Review & Submit

**Subtitle:** "Check everything below, then submit for verification."

The step shows read-only cards. Each card has an **Edit** link that returns to its step:

| Card | Rows | Edit goes to |
|---|---|---|
| Role & account | Trading role (Seller / Buyer); Account type (Individual proprietor / Registered business) | Step 1 |
| Profile | Name; Mobile (+91 …); Email (shows "—" if empty); Address ("{address}, {city}, {state}, {pincode}") | Step 3 |
| Branch | SarwaMart branch | Step 4 |
| Operations | Product type; Operating states (comma list); Operating districts (comma list); Coastal Ports / Inland Aqua Farms (comma list of names) | Step 5 |
| Product focus | Categories: "{n} selected ({product type})"; Varieties: "{m} selected" | Step 6 |

The step also shows:
- **Next-steps note:** an amber note with a clock icon reading: **"What happens next?** Your application goes to your branch officer for review, usually within 24 hours. They will contact you to confirm your details and set up payment terms and service charges."
- **Rejection banner:** if the application was rejected, the banner from §4 above the cards.

**API.** `POST /registration/submit`, with no body.
- **If a step isn't saved,** the server returns 400: "Cannot submit. Please complete: Step 3: Personal details; …". Show that message, and move the user to the first step it names.
- **If it is already submitted,** the server returns 409 "Registration is already under review." Go to UnderReview.

**On success:**
1. Set the local `registrationStatus` to `UnderReview`.
2. Store the name, role and branch in `appStore`.
3. Clear the `sm_bp_draft` draft.
4. Replace the navigation stack with **UnderReview**, so Back can't return into the wizard.

---

## 6. Current mobile app vs this spec

| Area | Today (`src/screens/registration/*`) | Required |
|---|---|---|
| Number of steps | 6 ("Step x of 6"); no Operations step | 7, with Operations as step 5 (§5) |
| Failed saves | Every screen goes to the next screen when the API fails or can't be reached | Stay on the step and show the error (§3.2) |
| Fallback data | Hard-coded branches (with a preselected test GUID) and categories with real-looking GUIDs | Remove them. Show loading, empty and Retry states |
| Email | Required ("Email Address *") | Optional. Send `null` when empty |
| Name label | "Full Name / Authorized Signatory" | Depends on account type (§5, step 3) |
| Request bodies | Extra or duplicate keys (`AccountType`, `phone`, `phoneNumber`, `mobileNumber`, `state`) | Exactly the bodies in this spec |
| Account-type value | Held internally as `individual` / `company` | Use `Individual` / `Business` throughout |
| Categories | All categories, not filtered by product type | Filtered by the step-5 product type; selection cleared when the type changes |
| Order of products step | Products saved before any product type exists, so the API rejects it ("complete Step 5 first") and the app moves on anyway, so submit later fails | Fixed by the new step order |
| Review | Built from `/registration/status` (role, account type, branch only) | Shows everything entered (§5, step 7) |
| Resume | None | §4 |
| Languages | English and Telugu | English, Telugu and Hindi |
| API calls | Raw `fetch` repeated in each screen, with token juggling | One `registrationService` with typed calls and one error parser |

**Suggested file plan for mobile.**
- `src/services/registrationService.ts`: the typed calls from §5, plus a `parseApiError(response)` helper that returns `detail`.
- `src/store/registrationStore.ts`: a zustand store holding the wizard state and the draft persistence (§4).
- `src/screens/registration/BusinessProfileScreen.tsx`: the shell (§3.1) with step components:
  - `steps/RoleStep.tsx`
  - `steps/AccountTypeStep.tsx`
  - `steps/ProfileStep.tsx`
  - `steps/BranchStep.tsx`
  - `steps/OperationsStep.tsx` (with `SupplyLocationSheet.tsx`)
  - `steps/ProductFocusStep.tsx`
  - `steps/ReviewStep.tsx`
- Shared components: `OptionCard`, `ChipToggle`, `SearchInput`, `FieldSection`, `EmptyHint`, `PickerSheet`. All must use `T.*` tokens only.
- Navigation: replace the `RolePicker`, `AccountType`, `PersonalDetails`, `BranchPicker`, `Products` and `RegistrationPreview` routes with a single `BusinessProfile` route. Keep `UnderReview`.

## 7. API gaps and open questions

| # | Item | Impact | Proposal |
|---|---|---|---|
| G1 | `GET /registration/status` doesn't return saved step data | Resumed users must enter steps 3, 5 and 6 again | Add `GET /registration/profile` returning all saved values |
| G2 | The name validator allows only `[a-zA-Z\s.]` | Rejects "Sri Lakshmi Traders & Co", "D'Souza", digits, and Telugu or Hindi script, all of which business names need | Loosen the rule to letters (any script), digits, spaces and `. & ' - ( ) ,` |
| G3 | Submit doesn't recheck that a seller has a port or farm | A user who saved step 5 as a buyer and then switched to seller on step 1 can submit with no supply location | Recheck in `SubmitForReviewCommand`, or reset step 5 when the role changes |
| G4 | The web and old mobile apps fetch branches with `pageSize=20` | Branches beyond 20 never appear | Use a larger page or a "list all active" endpoint |
| G5 | Status reports `currentStep` 7 both for "all saved" and after submit | Ambiguous | Fine for mobile if `isLocked` is checked first |
| Q1 | Should the branch list be filtered to the user's state? | Long lists as branches grow | Product decision; the spec currently defaults the selection by state but shows every branch |

## 8. Acceptance criteria

1. A new Seller can complete all seven steps, submit, and land on UnderReview. In the admin portal, the user shows the role, account type, address, branch, product type, states, districts, the ports or farms they typed, and the categories and varieties they chose.
2. Buyer accounts:
   - can save step 5 without any port or farm;
   - a Seller can't save step 5 without one, and the client message appears before any API call.
3. With the API stopped, every Continue shows the network error and stays on its step.
4. Changing the product type on step 5 empties the port/farm list and the category selection, and step 6 lists only categories of the new type.
5. A port or farm form can't be saved with a district outside the chosen operating districts; the pickers don't even offer one.
6. Leaving the app on step 4 and reopening it opens step 4, with the role, account type and branch filled in.
7. A rejected user opens on step 7 with the rejection reason shown, can edit any step, and can submit again.
8. Every string appears in Telugu and Hindi when that language is chosen, and no English is left on any of the seven steps.
9. A tap on the primary button while saving does nothing; the button is disabled and shows "Saving…".
10. Back from UnderReview does not reopen the wizard.

## 9. Test cases

| # | Setup | Action | Expected |
|---|---|---|---|
| T1 | Step 3 | Pincode "53300" | "Please enter a valid 6-digit pincode", no API call |
| T2 | Step 3 | Email used by another account | 409 detail "Email address is already in use." shown; stays on step 3 |
| T3 | Step 3, Business | Name "Sri Lakshmi Traders & Co" | Today: server 400 (G2). After the G2 fix: saves |
| T4 | Step 5, Sea Food, Seller | Continue with no port | "Please select at least one of the coastal ports you trade from" |
| T5 | Step 5, Aqua Food | Add a farm without address line 1 | "Enter the farm address." |
| T6 | Step 5 | Add "Kakinada Harbour" twice | 'You have already added "Kakinada Harbour".' |
| T7 | Step 5 with 2 states | Remove one state | Its districts and the ports or farms in them disappear |
| T8 | Step 6 | Tick a category with 5 varieties | "1 categories · 5 varieties selected"; the row expands |
| T9 | Step 6 | Untick 2 varieties | Category stays ticked; "3 of 5 varieties" |
| T10 | Step 7 | Edit Profile, change city, Continue through to Review | Review shows the new city; the steps in between keep their values |
| T11 | Step 7, step 6 never saved (e.g. old data) | Submit | 400 lists "Step 6: Product categories"; app moves to step 6 |
| T12 | Under review | Open app | UnderReview; any save returns 409 and leads to UnderReview |
