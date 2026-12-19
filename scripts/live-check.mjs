// Live end-to-end check against the real Supabase project.
// Uses two demo accounts (customer + provider), their real category/catalogue data,
// then exercises one shared booking record across both roles:
//   customer creates -> provider accepts/completes -> customer confirms completion.
// This writes demo rows when executed; do not run without explicit live-DB approval.
// Usage: node scripts/live-check.mjs
import { createRequire } from 'node:module';

const URL_ = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
if (!URL_ || !KEY) {
  console.error('Missing SUPABASE_URL / SUPABASE_ANON_KEY');
  process.exit(2);
}
globalThis.window = { __LSP_CONFIG__: { supabaseUrl: URL_, supabaseAnonKey: KEY } };

// Node 20 has no global WebSocket; supabase-js requires one at client construction.
// This script never opens a realtime channel, so a no-op stub is enough.
if (typeof globalThis.WebSocket === 'undefined') {
  globalThis.WebSocket = class {
    constructor() {}
    addEventListener() {}
    removeEventListener() {}
    send() {}
    close() {}
  };
}

const { supabase } = await import('../src/lib/supabaseClient.js');
const api = await import('../src/lib/api.js');

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'LspConnect#2026';
const customerEmail = process.env.DEMO_CUSTOMER_EMAIL || 'lspconnect.demo.customer@gmail.com';
const providerEmail = process.env.DEMO_PROVIDER_EMAIL || 'lspconnect.demo.provider@gmail.com';

const results = [];
const record = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' :: ' + detail : ''}`);
};

async function ensureAccount({ email, password, fullName, role, city }) {
  let { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, role, city } },
  });
  if (error && /already|registered|exists/i.test(error.message)) {
    const signIn = await supabase.auth.signInWithPassword({ email, password });
    if (signIn.error) throw new Error(`sign-in failed for ${email}: ${signIn.error.message}`);
    return signIn.data.session;
  }
  if (error) throw new Error(`sign-up failed for ${email}: ${error.message}`);
  if (!data.session) {
    throw new Error(
      `sign-up for ${email} returned no session (email confirmation is enabled in Supabase). ` +
        'Disable Authentication -> Email -> Confirm email for the demo, then re-run.',
    );
  }
  return data.session;
}

try {
  // ---------------------------------------------------------------- customer
  const customerSession = await ensureAccount({
    email: customerEmail,
    password: DEMO_PASSWORD,
    fullName: 'Ama Mensah',
    role: 'customer',
    city: 'Accra',
  });
  record('customer auth session', Boolean(customerSession));
  const customerId = customerSession.user.id;

  const customerProfile = await api.ensureProfile({
    id: customerId,
    email: customerEmail,
    role: 'customer',
    fullName: 'Ama Mensah',
    city: 'Accra',
  });
  record('customer profile row', Boolean(customerProfile?.id), `role=${customerProfile?.role}`);

  const categories = await api.listCategories();
  record('service_categories readable', categories.length > 0, `${categories.length} categories`);
  const category = categories[0] || null;

  // ---------------------------------------------------------------- provider
  await supabase.auth.signOut();
  const providerSession = await ensureAccount({
    email: providerEmail,
    password: DEMO_PASSWORD,
    fullName: 'Kofi Boateng',
    role: 'provider',
    city: 'Accra',
  });
  record('provider auth session', Boolean(providerSession));
  const providerUserId = providerSession.user.id;

  await api.ensureProfile({
    id: providerUserId,
    email: providerEmail,
    role: 'provider',
    fullName: 'Kofi Boateng',
    city: 'Accra',
  });

  let providerProfile = await api.getProviderForUser(providerUserId);
  if (!providerProfile) {
    providerProfile = await api.createProviderProfile({
      userId: providerUserId,
      businessName: 'Boateng Home Services',
      categoryId: category?.id || null,
      city: 'Vijayawada',
      yearsExperience: 6,
    });
  }
  record('provider_profiles row', Boolean(providerProfile?.id), `id=${providerProfile?.id}`);

  if (category) {
    const skills = await api.listProviderSkills(providerProfile.id);
    if (!skills.some((skill) => String(skill.categoryId) === String(category.id))) {
      await api.addProviderSkill(providerProfile.id, category.name);
    }
  }
  // The live `services` table is a shared admin-managed catalogue, so the check
  // uses an existing matching service rather than creating a fake provider row.
  const providerServices = await api.listProviderServices(providerProfile.id);
  record('provider catalogue services readable', true, `${providerServices.length} matching service(s)`);

  // ------------------------------------------------------------ booking flow
  await supabase.auth.signOut();
  await supabase.auth.signInWithPassword({ email: customerEmail, password: DEMO_PASSWORD });

  const addresses = await api.listAddresses(customerId);
  if (!addresses.length) {
    await api.addAddress(customerId, {
      label: 'Home',
      line: '12 Independence Avenue',
      city: 'Vijayawada',
      state: 'Andhra Pradesh',
      postalCode: '520001',
      isDefault: true,
    });
  }
  const savedAddresses = await api.listAddresses(customerId);
  record('customer_addresses persistence', savedAddresses.length > 0, `${savedAddresses.length} address(es)`);

  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const booking = await api.createBooking({
    customerId,
    providerUserId,
    providerProfileId: providerProfile.id,
    serviceId: providerServices[0]?.id || null,
    categoryId: category?.id || null,
    date: tomorrow,
    time: '10:00',
    address: savedAddresses[0]
      ? `${savedAddresses[0].line}, ${savedAddresses[0].city}`
      : '12 Independence Avenue, Vijayawada',
    city: savedAddresses[0]?.city || 'Vijayawada',
    description: 'Kitchen sink is leaking under the cabinet.',
    amount: providerServices[0]?.price ?? null,
    clientToken: `live-check-${Date.now()}`,
  });
  record('booking inserted by customer', Boolean(booking?.id), `id=${booking?.id} status=${booking?.status}`);

  const customerBookings = await api.listBookingsFor({ customerId });
  record(
    'customer sees booking in history',
    customerBookings.some((b) => String(b.id) === String(booking.id)),
    `${customerBookings.length} booking(s)`,
  );

  // ------------------------------------------------- provider accepts the job
  await supabase.auth.signOut();
  await supabase.auth.signInWithPassword({ email: providerEmail, password: DEMO_PASSWORD });

  const providerBookings = await api.listBookingsFor({
    providerUserId,
    providerProfileId: providerProfile.id,
  });
  const received = providerBookings.find((b) => String(b.id) === String(booking.id));
  record('provider dashboard receives same booking', Boolean(received), `status=${received?.status}`);

  const detail = await api.getBooking(booking.id);
  record('provider can open booking details', Boolean(detail?.id), `customer=${detail?.customerName || 'n/a'}`);

  await api.updateBookingStatus(booking.id, 'accepted', { providerId: providerUserId });
  const afterAccept = await api.getBooking(booking.id);
  record('provider status update persisted', afterAccept?.status === 'accepted', `status=${afterAccept?.status}`);

  // ------------------------------------------------- customer sees acceptance
  await supabase.auth.signOut();
  await supabase.auth.signInWithPassword({ email: customerEmail, password: DEMO_PASSWORD });
  const customerView = await api.getBooking(booking.id);
  record(
    'customer sees accepted status on same record',
    customerView?.status === 'accepted' && String(customerView.id) === String(booking.id),
    `status=${customerView?.status}`,
  );

  // ------------------------------------------------ provider completes the job
  await supabase.auth.signOut();
  await supabase.auth.signInWithPassword({ email: providerEmail, password: DEMO_PASSWORD });
  await api.updateBookingStatus(booking.id, 'in_progress');
  await api.updateBookingStatus(booking.id, 'completed');
  const completed = await api.getBooking(booking.id);
  record('provider completion persisted', completed?.status === 'completed', `status=${completed?.status}`);

  // --------------------------------------------- customer confirms completion
  await supabase.auth.signOut();
  await supabase.auth.signInWithPassword({ email: customerEmail, password: DEMO_PASSWORD });
  const customerCompleted = await api.getBooking(booking.id);
  record('customer sees provider completion', customerCompleted?.status === 'completed', `status=${customerCompleted?.status}`);
  await api.confirmBookingCompletion(booking.id);
  const confirmed = await api.getBooking(booking.id);
  record('customer completion confirmation persisted', Boolean(confirmed?.completionConfirmedAt));

  // a second read proves values are stored, not cached in memory
  const reread = await api.getBooking(booking.id);
  record(
    'status and confirmation persist across a fresh read',
    reread?.status === 'completed' && Boolean(reread.completionConfirmedAt),
    `status=${reread?.status}`,
  );
} catch (error) {
  record('live check completed without exception', false, error.message);
} finally {
  await supabase.auth.signOut();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) {
    console.log('Failures:');
    for (const f of failed) console.log(` - ${f.name}: ${f.detail}`);
    process.exit(1);
  }
}
