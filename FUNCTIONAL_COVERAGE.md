# 35-screen functional coverage review

This compares the design references in `screen-map.json` with the running SPA routes
in `src/main.js` and Supabase data/actions in `src/lib` and `src/views`. The 35
`public/screens/**/index.html` pages are static design references, not the live SPA.
Their Playwright tests verify reference assets/rendering, not business functionality.

| # | Reference screen | Current app mapping | Coverage |
|---:|---|---|---|
| 1 | Loading / Splash | `index.html` skeleton is replaced by the SPA | Partial — no designed splash/intro flow |
| 2 | Introduction | No dedicated route; landing explains the product | Missing dedicated onboarding |
| 3 | Role Selection | Landing role cards link to customer/provider/admin entry points | Partial — no separate role-selection step |
| 4 | Customer Login | `#/login/customer`, Supabase password auth, persistent session | Implemented; needs real-account test |
| 5 | Customer Registration | `#/register/customer`, Supabase Auth + profile bootstrap | Implemented; email-confirmation completion untested |
| 6 | Service Details & Rate Card | Provider profile and shared catalogue services | Partial — rate unit/price availability depends on catalogue rows; provider hourly rate is not in live schema |
| 7 | Regular Booking & Slot Selection | Booking form collects date/time and persists request in `issue_description` when no schedule columns exist | Implemented with schema workaround; no structured schedule field in live DB |
| 8 | Customer Quick Service Request | Same form, Quick Service type, same-day date constraint | Implemented; urgent dispatch semantics beyond same-day date are not modeled |
| 9 | Booking Review & Confirmation | Form summary and immediate create, then booking detail | Partial — no separate review/confirm step before insert |
| 10 | Booking Status Tracking | Customer booking detail/timeline, provider status updates, polling fallback | Implemented; realtime push waits on prepared migration |
| 11 | Custom Quotation Review & Approval | No quotation routes/actions despite `quotations` table and RLS policies | Missing end-to-end quote create/review/approve/reject UI |
| 12 | Service Completion, Payment & Digital Receipt | Provider can complete; customer can confirm completion | Partial — no payment capture/recording or receipt UI; no payment provider integration |
| 13 | Customer Review & Rating | `reviews` table exists, but no customer review route/form | Missing review submission/history |
| 14 | Customer My Bookings | `#/customer/bookings`, status filters, detail links | Implemented |
| 15 | Customer Profile & Addresses | Profile and address CRUD/default selection routes | Implemented; tested only with mocked empty reads |
| 16 | Customer Complaint Submission | Admin complaint list exists, but no customer complaint form/create API | Missing customer complaint submission |
| 17 | Provider Login | `#/login/provider`, role validation, persistent session | Implemented; real-account test pending |
| 18 | Provider Registration | `#/register/provider`, auth trigger profile update + category skill link | Implemented in code; real account blocked by email confirmation unless confirmed; live write untested |
| 19 | Provider Verification Status | Admin can view/approve/reject; provider has no status page/badge | Partial — provider-facing application/status tracking missing; admin update blocked by live policy |
| 20 | Provider Jobs Dashboard | `#/provider` and `#/provider/bookings` | Implemented; real two-account delivery untested |
| 21 | Provider Availability Indicator | Dashboard and availability route | Partial — existing pending providers can update; approved provider edits are blocked by live RLS policy |
| 22 | Provider Job Execution & Status | Accept/reject/start/complete actions on booking detail | Implemented in UI; live writes untested |
| 23 | Provider Custom Quotation Submission | No quote UI/API | Missing |
| 24 | Provider Doorstep Payment & Completion | Completion status action exists | Partial — payment method/collection/recording and receipt are absent |
| 25 | Provider Earnings & Payment History | No earnings/payments route | Missing despite `payments` table |
| 26 | Provider Profile & Skills | Profile plus category-backed skills/services | Partial — live schema lacks provider bio/hourly rate/provider-owned service CRUD; category mapping works |
| 27 | Provider Customer Ratings & Feedback | No ratings/feedback route | Missing despite `reviews` table |
| 28 | Admin Login | `#/login/admin`, verified against `profiles.role` | Implemented in code; existing admin credentials not available to this test |
| 29 | Admin Dashboard Overview | `#/admin`, aggregate Supabase snapshot | Implemented as read view |
| 30 | Admin User Management | `#/admin/customers`, `#/admin/providers` searchable lists | Partial — read-only; no account suspension/role management |
| 31 | Admin Category & Standard Rate Management | No management route; shared catalogue is read-only to providers | Missing admin category/rate CRUD |
| 32 | Admin Booking Management | `#/admin/bookings` list/search | Implemented as read view |
| 33 | Admin Provider Verification & Document Audit | `#/admin/verification` lists documents/status and actions | Partial — admin write currently denied by live `provider_profiles` policy; document audit is view-only |
| 34 | Admin Complaints & Disputes | `#/admin/complaints` lists/updates complaints | Partial — admin view/action exists; customer complaint creation is missing |
| 35 | Admin Management Overview / Settings | No settings route | Missing |

## Highest-priority remaining implementation

1. Build transactional quotation creation and customer approval/rejection on the real
   `quotations` schema, then update booking `final_amount`/status safely.
2. Add customer complaint submission using the live `complaints(customer_id,
   subject, description, booking_id, status, ...)` shape.
3. Add customer reviews and provider rating/feedback views using the live `reviews`
   schema, gated on completed bookings.
4. Add payment history/receipt and provider earnings views. Do not collect card data
   or imply payment processing exists until a payment-provider/security design is approved.
5. Add provider verification status page, admin category/rate management, and real
   admin settings/account management.
6. Resolve the approved-provider self-update/admin verification RLS gaps through a
   separately approved migration, then test customer/provider/admin accounts in
   separate browser sessions against the real project.

The repository's functional Playwright suite now exercises the 35 reference assets
plus app routing/validation with empty mocked reads. It does not replace live
Supabase account/transaction testing.
