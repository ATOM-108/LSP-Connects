// Regression test for the bookings.booking_type NOT NULL failure.
// The insert payload must always carry the selected booking type
// ("Regular" or "Quick Service") instead of omitting it or hardcoding one value.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBookingPayload, createClientToken } from '../src/lib/api.js';
import { normalizeBookingType, BOOKING_TYPES, normalizeBooking } from '../src/lib/rows.js';

const input = {
  customerId: 'cust-1',
  providerUserId: 'prov-user-1',
  providerProfileId: 'prov-profile-1',
  serviceId: 'svc-1',
  categoryId: 'cat-1',
  date: '2026-11-25',
  time: '10:30',
  address: '12 Main Rd, Durban',
  city: 'Durban',
  amount: 125,
  description: 'Kitchen sink leaks under the cabinet.',
};

test('booking client tokens are UUIDs suitable for the live booking primary key', () => {
  assert.match(createClientToken(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
});

test('regular booking sends booking_type "Regular"', () => {
  const payload = buildBookingPayload({ ...input, bookingType: 'Regular' }, { clientToken: 't1' });
  assert.equal(payload.booking_type, 'Regular');
});

test('quick service booking sends booking_type "Quick Service"', () => {
  const payload = buildBookingPayload({ ...input, bookingType: 'Quick Service' }, { clientToken: 't2' });
  assert.equal(payload.booking_type, 'Quick Service');
});

test('booking_type is never null, empty or missing', () => {
  const variants = [
    {},
    { bookingType: '' },
    { bookingType: null },
    { bookingType: undefined },
    { bookingType: 'quick' },
    { bookingType: 'REGULAR' },
    { bookingType: 'asap' },
  ];
  for (const variant of variants) {
    const payload = buildBookingPayload({ ...input, ...variant }, { clientToken: 't3' });
    assert.equal(typeof payload.booking_type, 'string', `missing for ${JSON.stringify(variant)}`);
    assert.ok(payload.booking_type.length > 0);
    assert.ok(
      [BOOKING_TYPES.regular, BOOKING_TYPES.quick].includes(payload.booking_type),
      `unexpected value ${payload.booking_type}`,
    );
  }
});

test('the two UI options map to the two stored values', () => {
  assert.equal(normalizeBookingType('Regular'), 'Regular');
  assert.equal(normalizeBookingType('Quick Service'), 'Quick Service');
  assert.equal(normalizeBookingType('quick'), 'Quick Service');
  assert.equal(normalizeBookingType(''), 'Regular');
  assert.equal(normalizeBookingType(undefined), 'Regular');
});

test('the rest of the booking still reaches Supabase unchanged', () => {
  const payload = buildBookingPayload({ ...input, bookingType: 'Quick Service' }, { clientToken: 't4' });
  assert.equal(payload.id, 't4');
  assert.equal(payload.customer_id, 'cust-1');
  assert.equal(payload.provider_id, undefined, 'provider_id is added per variant');
  assert.equal(payload.service_address, '12 Main Rd, Durban');
  assert.equal(payload.city, 'Durban');
  assert.equal(payload.category_id, 'cat-1');
  assert.equal(payload.base_amount, 125);
  assert.equal(payload.status, 'pending');
  // No structured slot columns: the requested slot is preserved in the description.
  assert.match(payload.issue_description, /Requested: 2026-11-25 at 10:30/);
});

test('the form token is reused as the booking UUID/idempotency key', () => {
  const token = '59a82e1d-4f13-46e4-9b44-d5d0d687bc2a';
  const payload = buildBookingPayload({ ...input, clientToken: token }, { clientToken: token });
  assert.equal(payload.id, token);
  assert.equal(payload.client_token, token);
});

test('structured slot columns are used when the table has them', () => {
  const payload = buildBookingPayload({ ...input, bookingType: 'Regular' }, { hasSchedule: true, clientToken: 't5' });
  assert.equal(payload.scheduled_date, '2026-11-25');
  assert.equal(payload.scheduled_time, '10:30');
  assert.equal(payload.booking_type, 'Regular');
  assert.doesNotMatch(payload.issue_description, /Requested:/);
});

test('normalizer recovers requested slot, city, amount and clean problem text from live booking row', () => {
  const booking = normalizeBooking({
    id: 'booking-1',
    customer_id: 'cust-1',
    provider_id: 'provider-1',
    category_id: 'cat-1',
    booking_type: 'Regular',
    status: 'pending',
    issue_description: 'Kitchen sink leaks under the cabinet.\n\nRequested: 2026-11-25 at 10:30',
    service_address: '12 Main Rd, Durban',
    city: 'Durban',
    base_amount: 125,
    customer_completion_confirmed_at: null,
  });
  assert.equal(booking.date, '2026-11-25');
  assert.equal(booking.time, '10:30');
  assert.equal(booking.city, 'Durban');
  assert.equal(booking.amount, 125);
  assert.equal(booking.description, 'Kitchen sink leaks under the cabinet.');
  assert.equal(booking.completionConfirmedAt, '');
});
