import {
  loadAdminSnapshot,
  updateProviderVerification,
  updateComplaintStatus,
} from '../lib/api.js';
import {
  esc,
  icon,
  formatDate,
  formatDateTime,
  statusBadge,
  emptyState,
  alertBox,
  setBusy,
  toast,
  confirmDialog,
} from '../ui.js';

// Admin portal. Every section reads its rows from Supabase through the signed-in
// administrator session, so database RLS stays the security boundary. The router
// in main.js restricts all /admin* routes to role 'admin'.

function loadErrorMessage(snapshot, error) {
  if (error) return error.message || 'Could not load admin records.';
  if (snapshot?.errors?.length) return snapshot.errors.join(' · ');
  return '';
}

function loadAlert(message) {
  if (!message) return '';
  return `<div class="alert error">${icon('warning')}<div><b>Some records could not be loaded.</b> ${esc(message)}
    <div class="tiny">Check your administrator permissions or try again shortly.</div></div></div>`;
}

function profileName(profiles, userId) {
  const profile = profiles.find((item) => String(item.id) === String(userId));
  if (!profile) return '—';
  return profile.fullName || profile.email || '—';
}

function categoryName(categories, categoryId) {
  const category = categories.find((item) => String(item.id) === String(categoryId));
  return category?.name || '—';
}

function providerName(snapshot, providerId) {
  const { providers, profiles } = snapshot;
  const provider = providers.find(
    (item) => String(item.id) === String(providerId) || String(item.userId) === String(providerId),
  );
  if (!provider) return '—';
  return provider.businessName || profileName(profiles, provider.userId) || '—';
}

function verificationTone(status) {
  const value = String(status || '').toLowerCase();
  if (['approved', 'verified', 'accepted', 'active'].includes(value)) return 'completed';
  if (['rejected', 'declined', 'suspended'].includes(value)) return 'rejected';
  return 'pending';
}

function verificationBadge(status) {
  const value = String(status || 'pending').toLowerCase();
  return `<span class="badge ${verificationTone(value)}">${esc(value.replace(/_/g, ' '))}</span>`;
}

function complaintTone(status) {
  const value = String(status || 'open').toLowerCase();
  if (['resolved', 'closed', 'dismissed'].includes(value)) return 'completed';
  if (['rejected'].includes(value)) return 'rejected';
  return 'pending';
}

function pageHead({ eyebrow, title, description, action = '' }) {
  return `
    <div class="page-head">
      <div>
        <div class="eyebrow">${esc(eyebrow)}</div>
        <h1>${esc(title)}</h1>
        <p>${esc(description)}</p>
      </div>
      <div class="btn-row">
        ${action}
        <button class="btn ghost" data-action="reload">${icon('refresh')} Refresh</button>
      </div>
    </div>`;
}

// Client-side search over the rows already loaded from Supabase.
function filterTable(root) {
  const input = root.querySelector('[data-table-filter]');
  if (!input) return;
  input.addEventListener('input', () => {
    const term = input.value.trim().toLowerCase();
    root.querySelectorAll('[data-search]').forEach((row) => {
      row.hidden = Boolean(term) && !row.dataset.search.includes(term);
    });
  });
}

// Re-read everything after an action so the table always reflects the database.
async function reload(ctx) {
  if (typeof ctx.refresh === 'function') await ctx.refresh();
}

/* --------------------------------------------------------------- overview */

export async function render(ctx) {
  let snapshot = { profiles: [], providers: [], bookings: [], categories: [], complaints: [], documents: [], errors: [] };
  let loadError = '';
  try {
    snapshot = await loadAdminSnapshot();
  } catch (error) {
    loadError = error.message || 'Could not load the overview.';
  }

  const { profiles, providers, bookings, categories } = snapshot;
  const customers = profiles.filter((profile) => profile?.role === 'customer');
  const pending = bookings.filter((booking) => booking.status === 'pending');
  const recent = [...bookings]
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .slice(0, 8);

  return {
    title: 'Admin overview',
    html: `
      ${pageHead({
        eyebrow: 'Administration',
        title: 'Platform overview',
        description: 'Live counts from customer and provider activity across the platform.',
      })}

      ${loadAlert(loadErrorMessage(snapshot, loadError))}

      <div class="grid cols-4 mb-2">
        <div class="card stat"><span class="value">${profiles.length}</span><span class="label">Registered accounts</span></div>
        <div class="card stat"><span class="value">${customers.length}</span><span class="label">Customers</span></div>
        <div class="card stat"><span class="value">${providers.length}</span><span class="label">Provider profiles</span></div>
        <div class="card stat"><span class="value">${bookings.length}</span><span class="label">Bookings</span></div>
      </div>

      <div class="split">
        <section class="card">
          <div class="card-head"><h3>Latest bookings</h3><span class="badge pending">${pending.length} pending</span></div>
          ${
            recent.length
              ? `<div class="table-wrap"><table class="table">
                  <thead><tr><th>Booking</th><th>Date</th><th>Status</th></tr></thead>
                  <tbody>${recent
                    .map(
                      (booking) => `<tr>
                        <td class="mono tiny">${esc(String(booking.id).slice(0, 8))}</td>
                        <td class="tiny">${esc(booking.date ? formatDate(booking.date) : '—')}</td>
                        <td>${statusBadge(booking.status)}</td>
                      </tr>`,
                    )
                    .join('')}</tbody>
                </table></div>`
              : emptyState({
                  icon: 'table_rows',
                  title: 'No bookings yet',
                  message: 'Bookings created by customers appear here as soon as they are placed.',
                })
          }
        </section>

        <aside class="stack">
          <div class="card">
            <h3>Service categories</h3>
            ${
              categories.length
                ? `<div class="row">${categories
                    .map((category) => `<span class="badge neutral">${esc(category.name)}</span>`)
                    .join('')}</div>`
                : '<p class="tiny muted mb-0">No categories found.</p>'
            }
          </div>
          <div class="card">
            <h3>About this overview</h3>
            <p class="tiny muted mb-0">Figures are refreshed directly from live customer and provider
            records. Use Refresh to load the latest activity.</p>
          </div>
        </aside>
      </div>`,
    bind(root) {
      root.querySelector('[data-action="reload"]')?.addEventListener('click', () => ctx.refresh());
    },
  };
}

/* ------------------------------------------------------ customer management */

export async function renderCustomers(ctx) {
  let snapshot = { profiles: [], bookings: [], categories: [], providers: [], complaints: [], documents: [], errors: [] };
  let loadError = '';
  try {
    snapshot = await loadAdminSnapshot();
  } catch (error) {
    loadError = error.message || 'Could not load customers.';
  }
  const { profiles, bookings } = snapshot;
  const customers = profiles.filter((profile) => profile?.role === 'customer');

  return {
    title: 'Customer management',
    html: `
      ${pageHead({
        eyebrow: 'Administration',
        title: 'Customer management',
        description: 'Registered customer accounts and their booking activity.',
      })}
      ${loadAlert(loadErrorMessage(snapshot, loadError))}

      <section class="card">
        <div class="card-head">
          <h3>Customers <span class="badge neutral">${customers.length}</span></h3>
          <input class="input" style="max-width:260px" type="search" placeholder="Search customers"
            data-table-filter aria-label="Search customers" />
        </div>
        ${
          customers.length
            ? `<div class="table-wrap"><table class="table">
                <thead><tr><th>Customer</th><th>Email</th><th>Phone</th><th>Bookings</th><th>Joined</th></tr></thead>
                <tbody>${customers
                  .map((customer) => {
                    const count = bookings.filter((booking) => String(booking.customerId) === String(customer.id)).length;
                    const search = `${customer.fullName} ${customer.email} ${customer.phone}`.toLowerCase();
                    return `<tr data-search="${esc(search)}">
                      <td>${esc(customer.fullName || '—')}</td>
                      <td class="tiny">${esc(customer.email || '—')}</td>
                      <td class="tiny">${esc(customer.phone || '—')}</td>
                      <td>${count}</td>
                      <td class="tiny">${esc(customer.raw?.created_at ? formatDate(customer.raw.created_at) : '—')}</td>
                    </tr>`;
                  })
                  .join('')}</tbody>
              </table></div>`
            : emptyState({
                icon: 'group',
                title: 'No customers found',
                message: 'Customer accounts appear here once they register.',
              })
        }
      </section>`,
    bind(root) {
      root.querySelector('[data-action="reload"]')?.addEventListener('click', () => ctx.refresh());
      filterTable(root);
    },
  };
}

/* ------------------------------------------------------ provider management */

export async function renderProviders(ctx) {
  let snapshot = { profiles: [], providers: [], categories: [], bookings: [], complaints: [], documents: [], errors: [] };
  let loadError = '';
  try {
    snapshot = await loadAdminSnapshot();
  } catch (error) {
    loadError = error.message || 'Could not load providers.';
  }
  const { profiles, providers, categories } = snapshot;

  return {
    title: 'Provider management',
    html: `
      ${pageHead({
        eyebrow: 'Administration',
        title: 'Provider management',
        description: 'Registered service providers, their categories and verification state.',
      })}
      ${loadAlert(loadErrorMessage(snapshot, loadError))}

      <section class="card">
        <div class="card-head">
          <h3>Providers <span class="badge neutral">${providers.length}</span></h3>
          <div class="btn-row">
            <input class="input" style="max-width:240px" type="search" placeholder="Search providers"
              data-table-filter aria-label="Search providers" />
            <a class="btn ghost sm" href="#/admin/verification">${icon('verified_user')} Verification</a>
          </div>
        </div>
        ${
          providers.length
            ? `<div class="table-wrap"><table class="table">
                <thead><tr><th>Business</th><th>Contact</th><th>Category</th><th>Location</th><th>Experience</th><th>Verification</th><th>Available</th></tr></thead>
                <tbody>${providers
                  .map((provider) => {
                    const profile = profiles.find((item) => String(item.id) === String(provider.userId));
                    const search = [
                      provider.businessName,
                      profile?.fullName,
                      profile?.email,
                      provider.city,
                      categoryName(categories, provider.categoryId),
                    ]
                      .filter(Boolean)
                      .join(' ')
                      .toLowerCase();
                    return `<tr data-search="${esc(search)}">
                      <td>${esc(provider.businessName || '—')}</td>
                      <td class="tiny">${esc(profile?.email || profile?.fullName || '—')}</td>
                      <td class="tiny">${esc(categoryName(categories, provider.categoryId))}</td>
                      <td class="tiny">${esc(provider.city || '—')}</td>
                      <td class="tiny">${provider.yearsExperience !== null && provider.yearsExperience !== undefined ? `${esc(provider.yearsExperience)} yrs` : '—'}</td>
                      <td>${verificationBadge(provider.verificationStatus || 'pending')}</td>
                      <td>${provider.isAvailable ? '<span class="badge completed">available</span>' : '<span class="badge neutral">unavailable</span>'}</td>
                    </tr>`;
                  })
                  .join('')}</tbody>
              </table></div>`
            : emptyState({
                icon: 'storefront',
                title: 'No provider profiles found',
                message: 'Provider profiles appear here once providers complete registration.',
              })
        }
      </section>`,
    bind(root) {
      root.querySelector('[data-action="reload"]')?.addEventListener('click', () => ctx.refresh());
      filterTable(root);
    },
  };
}

/* ---------------------------------------------------- provider verification */

export async function renderVerification(ctx) {
  let snapshot = { profiles: [], providers: [], categories: [], bookings: [], complaints: [], documents: [], errors: [] };
  let loadError = '';
  try {
    snapshot = await loadAdminSnapshot();
  } catch (error) {
    loadError = error.message || 'Could not load provider verification.';
  }
  const { profiles, providers, categories, documents } = snapshot;

  const ordered = [...providers].sort((a, b) => {
    const rank = (value) => {
      const status = String(value || 'pending').toLowerCase();
      if (['approved', 'verified'].includes(status)) return 2;
      if (['rejected', 'declined'].includes(status)) return 1;
      return 0;
    };
    return rank(a.verificationStatus) - rank(b.verificationStatus);
  });

  return {
    title: 'Provider verification',
    html: `
      ${pageHead({
        eyebrow: 'Administration',
        title: 'Provider verification',
        description: 'Review provider profiles and approve or reject their verification status.',
      })}
      ${loadAlert(loadErrorMessage(snapshot, loadError))}

      <section class="card">
        <div class="card-head">
          <h3>Provider reviews <span class="badge neutral">${providers.length}</span></h3>
          <input class="input" style="max-width:260px" type="search" placeholder="Search provider reviews"
            data-table-filter aria-label="Search provider reviews" />
        </div>
        ${
          ordered.length
            ? `<div class="table-wrap"><table class="table">
                <thead><tr><th>Business</th><th>Contact</th><th>Category</th><th>Documents</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>${ordered
                  .map((provider) => {
                    const profile = profiles.find((item) => String(item.id) === String(provider.userId));
                    const docs = documents.filter(
                      (doc) =>
                        String(doc.provider_id) === String(provider.id) ||
                        String(doc.provider_id) === String(provider.userId),
                    );
                    const status = String(provider.verificationStatus || 'pending').toLowerCase();
                    const search = [
                      provider.businessName,
                      profile?.fullName,
                      profile?.email,
                      categoryName(categories, provider.categoryId),
                      status,
                    ]
                      .filter(Boolean)
                      .join(' ')
                      .toLowerCase();
                    const docHtml = docs.length
                      ? docs
                          .map(
                            (doc) =>
                              `<div class="tiny">${esc(doc.document_type || 'Document')} · ${esc(
                                doc.status || 'pending',
                              )}${
                                doc.file_url
                                  ? ` · <a href="${esc(doc.file_url)}" target="_blank" rel="noopener noreferrer">View</a>`
                                  : ''
                              }</div>`,
                          )
                          .join('')
                      : '<span class="tiny muted">No documents on file</span>';
                    return `<tr data-search="${esc(search)}">
                      <td>${esc(provider.businessName || '—')}</td>
                      <td class="tiny">${esc(profile?.email || profile?.fullName || '—')}</td>
                      <td class="tiny">${esc(categoryName(categories, provider.categoryId))}</td>
                      <td>${docHtml}</td>
                      <td>${verificationBadge(status)}</td>
                      <td>
                        <div class="btn-row">
                          <button class="btn ghost sm" data-action="verify" data-status="approved"
                            data-provider="${esc(provider.userId || '')}"
                            data-business="${esc(provider.businessName || 'provider')}">${icon('verified')} Approve</button>
                          <button class="btn danger sm" data-action="verify" data-status="rejected"
                            data-provider="${esc(provider.userId || '')}"
                            data-business="${esc(provider.businessName || 'provider')}">${icon('block')} Reject</button>
                        </div>
                      </td>
                    </tr>`;
                  })
                  .join('')}</tbody>
              </table></div>`
            : emptyState({
                icon: 'verified_user',
                title: 'No providers to review',
                message: 'Provider verification requests appear here once providers register.',
              })
        }
      </section>`,
    bind(root) {
      root.querySelector('[data-action="reload"]')?.addEventListener('click', () => ctx.refresh());
      filterTable(root);

      root.querySelectorAll('[data-action="verify"]').forEach((button) => {
        button.addEventListener('click', async () => {
          const status = button.dataset.status;
          const providerId = button.dataset.provider;
          const business = button.dataset.business || 'this provider';
          const approved = status === 'approved';

          const confirmed = await confirmDialog({
            title: approved ? 'Approve provider?' : 'Reject provider?',
            message: approved
              ? `${business} will be marked as an approved service provider.`
              : `${business} will be marked as rejected and will not appear as an approved provider.`,
            confirmText: approved ? 'Approve' : 'Reject',
            danger: !approved,
          });
          if (!confirmed) return;

          setBusy(button, true, approved ? 'Approving…' : 'Rejecting…');
          try {
            await updateProviderVerification(providerId, status);
            toast(`${business} ${approved ? 'approved' : 'rejected'}.`);
            await reload(ctx);
          } catch (error) {
            setBusy(button, false);
            toast(error.message || 'Could not update provider verification.', 'error');
          }
        });
      });
    },
  };
}

/* ------------------------------------------------------- booking management */

export async function renderBookings(ctx) {
  let snapshot = { profiles: [], providers: [], categories: [], bookings: [], complaints: [], documents: [], errors: [] };
  let loadError = '';
  try {
    snapshot = await loadAdminSnapshot();
  } catch (error) {
    loadError = error.message || 'Could not load bookings.';
  }
  const { bookings } = snapshot;
  const ordered = [...bookings].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
  );

  return {
    title: 'Booking management',
    html: `
      ${pageHead({
        eyebrow: 'Administration',
        title: 'Booking management',
        description: 'Every booking placed by customers, with provider assignment and status.',
      })}
      ${loadAlert(loadErrorMessage(snapshot, loadError))}

      <section class="card">
        <div class="card-head">
          <h3>Bookings <span class="badge neutral">${bookings.length}</span></h3>
          <input class="input" style="max-width:260px" type="search" placeholder="Search bookings"
            data-table-filter aria-label="Search bookings" />
        </div>
        ${
          ordered.length
            ? `<div class="table-wrap"><table class="table">
                <thead><tr><th>Booking</th><th>Customer</th><th>Provider</th><th>Type</th><th>Date</th><th>Status</th><th>Service address</th></tr></thead>
                <tbody>${ordered
                  .map((booking) => {
                    const customer = profileName(snapshot.profiles, booking.customerId);
                    const provider = providerName(snapshot, booking.providerId || booking.providerUserId);
                    const search = [
                      booking.id,
                      customer,
                      provider,
                      booking.bookingType,
                      booking.status,
                      booking.address,
                      booking.description,
                    ]
                      .filter(Boolean)
                      .join(' ')
                      .toLowerCase();
                    return `<tr data-search="${esc(search)}">
                      <td class="mono tiny">${esc(String(booking.id).slice(0, 8))}</td>
                      <td class="tiny">${esc(customer)}</td>
                      <td class="tiny">${esc(provider)}</td>
                      <td class="tiny">${esc(booking.bookingType || '—')}</td>
                      <td class="tiny">${esc(booking.date ? formatDate(booking.date) : '—')}${booking.time ? ` · ${esc(booking.time)}` : ''}</td>
                      <td>${statusBadge(booking.status)}</td>
                      <td class="tiny">${esc(booking.address || '—')}${
                        booking.description
                          ? `<div class="muted" style="margin-top:4px">${esc(String(booking.description).slice(0, 120))}</div>`
                          : ''
                      }</td>
                    </tr>`;
                  })
                  .join('')}</tbody>
              </table></div>`
            : emptyState({
                icon: 'receipt_long',
                title: 'No bookings found',
                message: 'Bookings created by customers appear here as soon as they are placed.',
              })
        }
      </section>`,
    bind(root) {
      root.querySelector('[data-action="reload"]')?.addEventListener('click', () => ctx.refresh());
      filterTable(root);
    },
  };
}

/* ----------------------------------------------------- complaint management */

export async function renderComplaints(ctx) {
  let snapshot = { profiles: [], providers: [], categories: [], bookings: [], complaints: [], documents: [], errors: [] };
  let loadError = '';
  try {
    snapshot = await loadAdminSnapshot();
  } catch (error) {
    loadError = error.message || 'Could not load complaints.';
  }
  const { complaints, bookings } = snapshot;
  const ordered = [...complaints].sort(
    (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0),
  );

  return {
    title: 'Complaint management',
    html: `
      ${pageHead({
        eyebrow: 'Administration',
        title: 'Complaint management',
        description: 'Customer complaints raised against bookings, and their resolution state.',
      })}
      ${loadAlert(loadErrorMessage(snapshot, loadError))}

      <section class="card">
        <div class="card-head">
          <h3>Complaints <span class="badge neutral">${complaints.length}</span></h3>
          <input class="input" style="max-width:260px" type="search" placeholder="Search complaints"
            data-table-filter aria-label="Search complaints" />
        </div>
        ${
          ordered.length
            ? `<div class="table-wrap"><table class="table">
                <thead><tr><th>Subject</th><th>Details</th><th>Raised by</th><th>Booking</th><th>Created</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>${ordered
                  .map((complaint) => {
                    const status = String(complaint.status || 'open').toLowerCase();
                    const resolved = ['resolved', 'closed', 'dismissed'].includes(status);
                    const booking = bookings.find((item) => String(item.id) === String(complaint.booking_id));
                    const search = [
                      complaint.subject,
                      complaint.details,
                      complaint.raised_by,
                      status,
                    ]
                      .filter(Boolean)
                      .join(' ')
                      .toLowerCase();
                    return `<tr data-search="${esc(search)}">
                      <td>${esc(complaint.subject || '—')}</td>
                      <td class="tiny">${esc(complaint.details || '—')}</td>
                      <td class="tiny">${esc(profileName(snapshot.profiles, complaint.raised_by))}</td>
                      <td class="mono tiny">${esc(
                        complaint.booking_id
                          ? String(complaint.booking_id).slice(0, 8)
                          : booking
                            ? String(booking.id).slice(0, 8)
                            : '—',
                      )}</td>
                      <td class="tiny">${esc(complaint.created_at ? formatDateTime(complaint.created_at) : '—')}</td>
                      <td><span class="badge ${complaintTone(status)}">${esc(status.replace(/_/g, ' '))}</span></td>
                      <td>
                        <button class="btn ghost sm" data-action="complaint-status"
                          data-id="${esc(complaint.id || '')}"
                          data-status="${resolved ? 'open' : 'resolved'}">
                          ${resolved ? 'Reopen' : 'Mark resolved'}
                        </button>
                      </td>
                    </tr>`;
                  })
                  .join('')}</tbody>
              </table></div>`
            : emptyState({
                icon: 'flag',
                title: 'No complaints found',
                message: 'Complaints raised by customers appear here for review.',
              })
        }
      </section>`,
    bind(root) {
      root.querySelector('[data-action="reload"]')?.addEventListener('click', () => ctx.refresh());
      filterTable(root);

      root.querySelectorAll('[data-action="complaint-status"]').forEach((button) => {
        button.addEventListener('click', async () => {
          const nextStatus = button.dataset.status;
          setBusy(button, true, 'Saving…');
          try {
            await updateComplaintStatus(button.dataset.id, nextStatus);
            toast(nextStatus === 'resolved' ? 'Complaint marked as resolved.' : 'Complaint reopened.');
            await reload(ctx);
          } catch (error) {
            setBusy(button, false);
            toast(error.message || 'Could not update the complaint.', 'error');
          }
        });
      });
    },
  };
}
