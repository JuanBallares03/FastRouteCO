import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import crypto from 'crypto';
import {
  CompanyStatus,
  DriverStatus,
  OrderPriority,
  OrderStatus,
  OrderType,
  RouteStatus,
  StopStatus,
  SubscriptionStatus,
  UserRole,
} from '@prisma/client';
import routeRoutes from '../routes.routes.js';
import orderRoutes from '../../orders/orders.routes.js';
import incidentRoutes from '../../incidents/incidents.routes.js';
import { prisma } from '../../../lib/prisma.js';
import { hashPassword, createTokenPair } from '../../auth/auth.service.js';
import {
  approximatePath,
  approximateLegs,
  resetRoutingEngine,
  setRoutingEngine,
} from '../../../lib/routing.js';
import { todayInBogota } from '../../../lib/dates.js';
import { env } from '../../../env.js';
import { emitToCompany, emitToUser, DRIVER_ROUTE_UPDATED_EVENT } from '../../../lib/realtime.js';

vi.mock('../../../lib/realtime.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/realtime.js')>();
  return {
    ...actual,
    emitToCompany: vi.fn(),
    emitToUser: vi.fn(),
  };
});

const emitToUserMock = vi.mocked(emitToUser);

const app = express();
app.use(express.json());
app.use('/api/v1/routes', routeRoutes);
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1/incidents', incidentRoutes);

const COMPANY_ID = crypto.randomUUID();
const OTHER_COMPANY_ID = crypto.randomUUID();
const ADMIN_ID = crypto.randomUUID();
const DRIVER_A_ID = crypto.randomUUID();
const DRIVER_B_ID = crypto.randomUUID();
const UNAVAILABLE_DRIVER_ID = crypto.randomUUID();
const OTHER_ADMIN_ID = crypto.randomUUID();
const TEST_PASSWORD = 'TestPass123!';
const ROUTE_DATE = '2026-11-06';

let adminToken: string;
let otherAdminToken: string;
let driverAToken: string;
let driverBToken: string;

const companyIds = [COMPANY_ID, OTHER_COMPANY_ID];

function authHeader(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function cleanup() {
  await prisma.creditTransaction.deleteMany({
    where: { companyId: { in: companyIds } },
  });
  await prisma.creditBalance.deleteMany({
    where: { companyId: { in: companyIds } },
  });
  await prisma.subscription.deleteMany({
    where: { companyId: { in: companyIds } },
  });
  await prisma.incidentMessage.deleteMany({
    where: { incident: { route: { companyId: { in: companyIds } } } },
  });
  await prisma.incident.deleteMany({
    where: { route: { companyId: { in: companyIds } } },
  });
  // Routes with history are protected by ON DELETE RESTRICT, so their history goes first.
  await prisma.routeSyncRejectionPhoto.deleteMany({
    where: { rejection: { companyId: { in: companyIds } } },
  });
  await prisma.routeSyncRejection.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.routeReassignment.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.routeStop.deleteMany({ where: { route: { companyId: { in: companyIds } } } });
  await prisma.route.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.order.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.driver.deleteMany({ where: { user: { companyId: { in: companyIds } } } });
  await prisma.refreshToken.deleteMany({ where: { user: { companyId: { in: companyIds } } } });
  await prisma.userInvitation.deleteMany({ where: { user: { companyId: { in: companyIds } } } });
  await prisma.user.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.company.deleteMany({ where: { id: { in: companyIds } } });
  await prisma.plan.deleteMany({ where: { name: { startsWith: 'Routes Plan ' } } });
}

let orderCounter = 0;
async function createOrder(companyId = COMPANY_ID, overrides: Record<string, unknown> = {}) {
  orderCounter++;
  return prisma.order.create({
    data: {
      companyId,
      type: OrderType.delivery,
      address: `Calle ${orderCounter} # 1-2, Ibagué`,
      latitude: 4.4389,
      longitude: -75.2322,
      priority: OrderPriority.normal,
      status: OrderStatus.pending,
      ...overrides,
    },
  });
}

beforeAll(async () => {
  await cleanup();

  for (const companyId of companyIds) {
    await prisma.company.create({
      data: {
        id: companyId,
        legalName: `Routes Test Company ${companyId}`,
        taxId: companyId.slice(0, 20),
        email: `${companyId}@company.com`,
        status: CompanyStatus.active,
        hasOwnFleet: true,
      },
    });
  }

  const plan = await prisma.plan.create({
    data: {
      name: `Routes Plan ${COMPANY_ID}`,
      modality: 'subscription',
      trialDays: 0,
      monthlyCredits: 100,
      monthlyPrice: 100000,
      isActive: true,
    },
  });

  for (const companyId of companyIds) {
    await prisma.subscription.create({
      data: {
        companyId,
        planId: plan.id,
        status: SubscriptionStatus.active,
        startDate: new Date('2026-11-01T00:00:00.000Z'),
        renewalDate: new Date('2027-11-01T00:00:00.000Z'),
      },
    });
    await prisma.creditBalance.create({
      data: { companyId, planCredits: 100, extraCredits: 0 },
    });
  }

  const passwordHash = await hashPassword(TEST_PASSWORD);

  const admin = await prisma.user.create({
    data: {
      id: ADMIN_ID,
      companyId: COMPANY_ID,
      role: UserRole.company_admin,
      fullName: 'Company Admin',
      email: `routes-admin-${ADMIN_ID}@test.com`,
      passwordHash,
      isActive: true,
    },
  });

  const otherAdmin = await prisma.user.create({
    data: {
      id: OTHER_ADMIN_ID,
      companyId: OTHER_COMPANY_ID,
      role: UserRole.company_admin,
      fullName: 'Other Admin',
      email: `routes-other-${OTHER_ADMIN_ID}@test.com`,
      passwordHash,
      isActive: true,
    },
  });

  const driverA = await prisma.user.create({
    data: {
      id: DRIVER_A_ID,
      companyId: COMPANY_ID,
      role: UserRole.driver,
      fullName: 'Driver A',
      email: `routes-driver-a-${DRIVER_A_ID}@test.com`,
      passwordHash,
      isActive: true,
      driver: { create: { status: DriverStatus.available } },
    },
  });

  const driverB = await prisma.user.create({
    data: {
      id: DRIVER_B_ID,
      companyId: COMPANY_ID,
      role: UserRole.driver,
      fullName: 'Driver B',
      email: `routes-driver-b-${DRIVER_B_ID}@test.com`,
      passwordHash,
      isActive: true,
      driver: { create: { status: DriverStatus.available } },
    },
  });

  await prisma.user.create({
    data: {
      id: UNAVAILABLE_DRIVER_ID,
      companyId: COMPANY_ID,
      role: UserRole.driver,
      fullName: 'Driver Unavailable',
      email: `routes-driver-c-${UNAVAILABLE_DRIVER_ID}@test.com`,
      passwordHash,
      isActive: true,
      driver: { create: { status: DriverStatus.unavailable } },
    },
  });

  adminToken = (await createTokenPair(admin)).accessToken;
  otherAdminToken = (await createTokenPair(otherAdmin)).accessToken;
  driverAToken = (await createTokenPair(driverA)).accessToken;
  driverBToken = (await createTokenPair(driverB)).accessToken;
});

afterAll(async () => {
  await cleanup();
});

beforeEach(async () => {
  vi.clearAllMocks();
  await prisma.creditTransaction.deleteMany({
    where: { companyId: { in: companyIds } },
  });
  await prisma.creditBalance.updateMany({
    where: { companyId: { in: companyIds } },
    data: { planCredits: 100, extraCredits: 0 },
  });
  await prisma.incidentMessage.deleteMany({
    where: { incident: { route: { companyId: { in: companyIds } } } },
  });
  await prisma.incident.deleteMany({
    where: { route: { companyId: { in: companyIds } } },
  });
  // Routes with history are protected by ON DELETE RESTRICT, so their history goes first.
  await prisma.routeSyncRejectionPhoto.deleteMany({
    where: { rejection: { companyId: { in: companyIds } } },
  });
  await prisma.routeSyncRejection.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.routeReassignment.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.routeStop.deleteMany({ where: { route: { companyId: { in: companyIds } } } });
  await prisma.route.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.order.deleteMany({ where: { companyId: { in: companyIds } } });
  await prisma.driver.updateMany({
    where: { userId: { in: [DRIVER_A_ID, DRIVER_B_ID] } },
    data: { status: DriverStatus.available },
  });
});

async function createTrackedRoute(driverId: string, lat: number, lon: number) {
  const route = await prisma.route.create({
    data: {
      companyId: COMPANY_ID,
      driverId,
      routeDate: new Date('2026-11-05T00:00:00.000Z'),
      status: RouteStatus.in_progress,
    },
  });
  await prisma.routeLocation.create({
    data: {
      routeId: route.id,
      latitude: lat,
      longitude: lon,
      capturedAt: new Date(),
    },
  });
  return route;
}

describe('Driver suggestions', () => {
  it('ranks available drivers by distance to the order', async () => {
    const order = await createOrder();
    await createTrackedRoute(DRIVER_A_ID, 4.441, -75.231);
    await createTrackedRoute(DRIVER_B_ID, 4.5, -75.3);

    const res = await request(app)
      .get(`/api/v1/orders/${order.id}/driver-suggestions`)
      .set(authHeader(adminToken));

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0].driverId).toBe(DRIVER_A_ID);
    expect(res.body[0].distanceMeters).toBeLessThan(res.body[1].distanceMeters);
  });

  it('excludes drivers that are not available', async () => {
    const order = await createOrder();

    const res = await request(app)
      .get(`/api/v1/orders/${order.id}/driver-suggestions`)
      .set(authHeader(adminToken));

    expect(res.status).toBe(200);
    expect(res.body.map((item: { driverId: string }) => item.driverId)).not.toContain(
      UNAVAILABLE_DRIVER_ID
    );
  });

  it('rejects suggestions for non-pending orders', async () => {
    const order = await createOrder(COMPANY_ID, { status: OrderStatus.assigned });

    const res = await request(app)
      .get(`/api/v1/orders/${order.id}/driver-suggestions`)
      .set(authHeader(adminToken));

    expect(res.status).toBe(409);
  });

  it('does not expose orders from another company', async () => {
    const order = await createOrder(OTHER_COMPANY_ID);

    const res = await request(app)
      .get(`/api/v1/orders/${order.id}/driver-suggestions`)
      .set(authHeader(adminToken));

    expect(res.status).toBe(404);
  });
});

describe('Order assignment', () => {
  it('assigns a pending order to an available driver', async () => {
    const order = await createOrder();

    const res = await request(app)
      .post(`/api/v1/orders/${order.id}/assign`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE });

    expect(res.status).toBe(200);
    expect(res.body.route.driverId).toBe(DRIVER_A_ID);
    expect(res.body.route.stops).toHaveLength(1);
    expect(res.body.route.stops[0].order.id).toBe(order.id);

    const updated = await prisma.order.findUnique({ where: { id: order.id } });
    expect(updated?.status).toBe(OrderStatus.assigned);
  });

  it('assigns a pending order only once under concurrent requests', async () => {
    const order = await createOrder();

    const responses = await Promise.all([
      request(app)
        .post(`/api/v1/orders/${order.id}/assign`)
        .set(authHeader(adminToken))
        .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE }),
      request(app)
        .post(`/api/v1/orders/${order.id}/assign`)
        .set(authHeader(adminToken))
        .send({ driverId: DRIVER_B_ID, routeDate: ROUTE_DATE }),
    ]);

    const statuses = responses.map((res) => res.status).sort();
    expect(statuses).toEqual([200, 409]);
    expect(
      await prisma.routeStop.count({ where: { orderId: order.id } })
    ).toBe(1);
  });

  it('rejects assigning an already assigned order', async () => {
    const order = await createOrder(COMPANY_ID, { status: OrderStatus.assigned });

    const res = await request(app)
      .post(`/api/v1/orders/${order.id}/assign`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE });

    expect(res.status).toBe(409);
  });

  it('rejects unavailable drivers', async () => {
    const order = await createOrder();

    const res = await request(app)
      .post(`/api/v1/orders/${order.id}/assign`)
      .set(authHeader(adminToken))
      .send({ driverId: UNAVAILABLE_DRIVER_ID, routeDate: ROUTE_DATE });

    expect(res.status).toBe(409);
  });

  it('reuses the driver route for the same date', async () => {
    const first = await createOrder();
    const second = await createOrder();

    await request(app)
      .post(`/api/v1/orders/${first.id}/assign`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE });

    const res = await request(app)
      .post(`/api/v1/orders/${second.id}/assign`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE });

    expect(res.status).toBe(200);
    expect(res.body.route.stops).toHaveLength(2);
    expect(res.body.route.stops.map((stop: { sequence: number }) => stop.sequence)).toEqual([1, 2]);
  });

  it('rejects assigning an order to a route that already has 10 stops', async () => {
    const orders = await Promise.all(Array.from({ length: 10 }, () => createOrder()));

    for (const order of orders) {
      const res = await request(app)
        .post(`/api/v1/orders/${order.id}/assign`)
        .set(authHeader(adminToken))
        .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE });
      expect(res.status).toBe(200);
    }

    const extra = await createOrder();
    const res = await request(app)
      .post(`/api/v1/orders/${extra.id}/assign`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ROUTE_STOP_LIMIT_EXCEEDED');
  });
});

describe('Route creation', () => {
  it('creates a route grouping pending orders in the given order', async () => {
    const first = await createOrder();
    const second = await createOrder();
    const third = await createOrder();

    const res = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE, orderIds: [third.id, first.id, second.id] });

    expect(res.status).toBe(201);
    expect(res.body.stops).toHaveLength(3);
    expect(res.body.stops.map((stop: { order: { id: string } }) => stop.order.id)).toEqual([
      third.id,
      first.id,
      second.id,
    ]);
    expect(res.body.stops.map((stop: { sequence: number }) => stop.sequence)).toEqual([1, 2, 3]);
    expect(res.body.driver.user.fullName).toBe('Driver A');

    const orders = await prisma.order.findMany({ where: { id: { in: [first.id, second.id, third.id] } } });
    expect(orders.every((order) => order.status === OrderStatus.assigned)).toBe(true);
  });

  it('appends new orders to the existing route for the same driver and date', async () => {
    const first = await createOrder();
    const second = await createOrder();

    await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE, orderIds: [first.id] });

    const res = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE, orderIds: [second.id] });

    expect(res.status).toBe(201);
    expect(res.body.stops).toHaveLength(2);
    expect(res.body.stops[1].sequence).toBe(2);
  });

  it('rejects orders that are already assigned', async () => {
    const order = await createOrder(COMPANY_ID, { status: OrderStatus.assigned });

    const res = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE, orderIds: [order.id] });

    expect(res.status).toBe(409);
  });

  it('rejects orders from another company', async () => {
    const order = await createOrder(OTHER_COMPANY_ID);

    const res = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE, orderIds: [order.id] });

    expect(res.status).toBe(404);
  });

  it('rejects an unknown driver', async () => {
    const order = await createOrder();

    const res = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: crypto.randomUUID(), routeDate: ROUTE_DATE, orderIds: [order.id] });

    expect(res.status).toBe(404);
  });

  it('rejects duplicate order ids', async () => {
    const order = await createOrder();

    const res = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE, orderIds: [order.id, order.id] });

    expect(res.status).toBe(400);
  });

  it('rejects routes with more than 10 stops', async () => {
    const orders = await Promise.all(Array.from({ length: 11 }, () => createOrder()));

    const res = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({
        driverId: DRIVER_A_ID,
        routeDate: ROUTE_DATE,
        orderIds: orders.map((order) => order.id),
      });

    expect(res.status).toBe(400);
    expect(res.body.errors).toContainEqual({
      field: 'body',
      message: 'La ruta puede incluir hasta 10 paradas',
    });
  });

  it('rejects appending orders beyond the 10-stop limit', async () => {
    const orders = await Promise.all(Array.from({ length: 10 }, () => createOrder()));
    const created = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({
        driverId: DRIVER_A_ID,
        routeDate: ROUTE_DATE,
        orderIds: orders.map((order) => order.id),
      });
    expect(created.status).toBe(201);

    const extra = await createOrder();
    const res = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE, orderIds: [extra.id] });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ROUTE_STOP_LIMIT_EXCEEDED');
  });
});

describe('Route listing', () => {
  it('lists routes for a date and keeps company isolation', async () => {
    const order = await createOrder();
    await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE, orderIds: [order.id] });

    const list = await request(app)
      .get(`/api/v1/routes?date=${ROUTE_DATE}`)
      .set(authHeader(adminToken));

    expect(list.status).toBe(200);
    expect(list.body.total).toBe(1);
    expect(list.body.items[0].stops[0].order.id).toBe(order.id);

    const other = await request(app)
      .get('/api/v1/routes')
      .set(authHeader(otherAdminToken));

    expect(other.status).toBe(200);
    expect(other.body.total).toBe(0);
  });

  it('returns a route with its stops', async () => {
    const order = await createOrder();
    const created = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE, orderIds: [order.id] });

    const res = await request(app)
      .get(`/api/v1/routes/${created.body.id}`)
      .set(authHeader(adminToken));

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(created.body.id);
    expect(res.body.stops[0].order.latitude).toBeCloseTo(4.4389);
  });

  it('does not expose routes from another company', async () => {
    const order = await createOrder();
    const created = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE, orderIds: [order.id] });

    const res = await request(app)
      .get(`/api/v1/routes/${created.body.id}`)
      .set(authHeader(otherAdminToken));

    expect(res.status).toBe(404);
  });
});

describe('Route optimization', () => {
  const fakeEngine = {
    shortestPath: async (
      from: { latitude: number; longitude: number },
      to: { latitude: number; longitude: number }
    ) => approximatePath(from, to),
    distanceMatrix: async (
      points: Array<{ latitude: number; longitude: number }>
    ) => {
      const distances = points.map((from) =>
        points.map((to) => Math.round(Math.abs(from.longitude - to.longitude) * 100000))
      );
      return {
        distances,
        durations: distances.map((row) => row.map((distance) => distance / 10)),
        approximate: false,
      };
    },
    routeGeometry: async (points: Array<{ latitude: number; longitude: number }>) =>
      approximateLegs(points),
  };

  beforeEach(() => {
    setRoutingEngine(fakeEngine);
  });

  afterAll(() => {
    resetRoutingEngine();
  });

  it('orders stops from the driver start and persists the optimization', async () => {
    const far = await createOrder(COMPANY_ID, { longitude: -75.2312 });
    const near = await createOrder(COMPANY_ID, { longitude: -75.2322 });
    const farthest = await createOrder(COMPANY_ID, { longitude: -75.2302 });

    const created = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE, orderIds: [far.id, near.id, farthest.id] });

    await prisma.route.update({
      where: { id: created.body.id },
      data: { startLatitude: 4.4389, startLongitude: -75.2332 },
    });

    const res = await request(app)
      .post(`/api/v1/routes/${created.body.id}/optimize`)
      .set(authHeader(adminToken));

    expect(res.status).toBe(200);
    expect(res.body.status).toBe(RouteStatus.optimized);
    expect(
      res.body.stops.map((stop: { order: { id: string } }) => stop.order.id)
    ).toEqual([near.id, far.id, farthest.id]);
    expect(res.body.stops.map((stop: { sequence: number }) => stop.sequence)).toEqual([1, 2, 3]);
    expect(res.body.optimization.totalDistanceM).toBe(300);
    expect(res.body.optimization.estimatedDurationS).toBe(30);
    expect(res.body.optimization.processingTimeMs).toBeGreaterThanOrEqual(0);
    expect(res.body.startLatitude).toBeCloseTo(4.4389);
    expect(res.body.startLongitude).toBeCloseTo(-75.2332);

    const stored = await prisma.routeOptimization.findFirst({
      where: { routeId: created.body.id },
    });
    expect(stored?.isSuccessful).toBe(true);
    expect(stored?.totalDistanceM).toBe(300);

    // RF06 / RF15: one leg per stop, from the start point to the last stop, no return leg.
    const stopIds = res.body.stops.map((stop: { id: string }) => stop.id);
    const geometry = res.body.optimization.routeGeometry;
    expect(geometry.legs.map((leg: { fromStopId: string | null }) => leg.fromStopId)).toEqual([
      null,
      stopIds[0],
      stopIds[1],
    ]);
    expect(geometry.legs.map((leg: { toStopId: string }) => leg.toStopId)).toEqual(stopIds);
    expect(geometry.legs[0].coordinates[0]).toEqual([-75.2332, 4.4389]);
    expect(geometry.legs[2].coordinates.at(-1)).toEqual([-75.2302, 4.4389]);
    expect(stored?.routeGeometry).toEqual(geometry);
    expect(emitToUserMock).toHaveBeenCalledWith(
      DRIVER_A_ID,
      DRIVER_ROUTE_UPDATED_EVENT,
      { routeId: created.body.id, reason: 'optimized' }
    );
  });

  it('rejects routes with stops without coordinates', async () => {
    const order = await createOrder(COMPANY_ID, { latitude: null, longitude: null });
    const created = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE, orderIds: [order.id] });

    const res = await request(app)
      .post(`/api/v1/routes/${created.body.id}/optimize`)
      .set(authHeader(adminToken));

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ROUTE_STOPS_WITHOUT_COORDINATES');
  });

  it('does not optimize routes from another company', async () => {
    const order = await createOrder();
    const created = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: ROUTE_DATE, orderIds: [order.id] });

    const res = await request(app)
      .post(`/api/v1/routes/${created.body.id}/optimize`)
      .set(authHeader(otherAdminToken));

    expect(res.status).toBe(404);
  });

  it('rejects optimizing a route with more than 10 stops', async () => {
    const orders = await Promise.all(Array.from({ length: 11 }, () => createOrder()));
    const route = await prisma.route.create({
      data: {
        companyId: COMPANY_ID,
        driverId: DRIVER_A_ID,
        routeDate: new Date(`${ROUTE_DATE}T00:00:00.000Z`),
        status: RouteStatus.created,
      },
    });
    await prisma.routeStop.createMany({
      data: orders.map((order, index) => ({
        routeId: route.id,
        orderId: order.id,
        sequence: index + 1,
      })),
    });

    const res = await request(app)
      .post(`/api/v1/routes/${route.id}/optimize`)
      .set(authHeader(adminToken));

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ROUTE_STOP_LIMIT_EXCEEDED');
    expect(res.body.message).toBe('La ruta no puede superar 10 paradas');
  });
});

describe('Driver route execution', () => {
  async function createDriverRoute(
    driverId = DRIVER_A_ID,
    orderIds?: string[],
    routeDate = todayInBogota()
  ) {
    const ids = orderIds ?? [(await createOrder()).id];
    const created = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId, routeDate, orderIds: ids });

    expect(created.status).toBe(201);
    return created.body as {
      id: string;
      stops: Array<{ id: string; order: { id: string } }>;
    };
  }

  it('returns the route assigned to the authenticated driver for today', async () => {
    const route = await createDriverRoute();

    const res = await request(app)
      .get('/api/v1/routes/driver/today')
      .set(authHeader(driverAToken));

    expect(res.status).toBe(200);
    expect(res.body.route.id).toBe(route.id);

    const other = await request(app)
      .get('/api/v1/routes/driver/today')
      .set(authHeader(driverBToken));

    expect(other.status).toBe(200);
    expect(other.body.route).toBeNull();
  });

  it('does not expose another driver route', async () => {
    const route = await createDriverRoute();

    const res = await request(app)
      .get(`/api/v1/routes/driver/${route.id}`)
      .set(authHeader(driverBToken));

    expect(res.status).toBe(404);
  });

  it('starts the route once and marks the driver as on route', async () => {
    const route = await createDriverRoute();

    const res = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({ latitude: 4.4389, longitude: -75.2322 });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe(RouteStatus.in_progress);
    expect(res.body.startedAt).not.toBeNull();
    expect(res.body.startLatitude).toBeCloseTo(4.4389);
    expect(res.body.startLongitude).toBeCloseTo(-75.2322);

    const driver = await prisma.driver.findUnique({ where: { userId: DRIVER_A_ID } });
    expect(driver?.status).toBe(DriverStatus.on_route);

    const repeated = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({});

    expect(repeated.status).toBe(200);
    expect(repeated.body.status).toBe(RouteStatus.in_progress);
  });

  it('rejects route start for administrators', async () => {
    const route = await createDriverRoute();

    const res = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(adminToken))
      .send({});

    expect(res.status).toBe(403);
  });

  it('verifies geofence arrivals and allows manual marking', async () => {
    const near = await createOrder(COMPANY_ID, { latitude: 4.4389, longitude: -75.2322 });
    const far = await createOrder(COMPANY_ID, { latitude: 4.5, longitude: -75.3 });
    const route = await createDriverRoute(DRIVER_A_ID, [near.id, far.id]);

    await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({ latitude: 4.4389, longitude: -75.2322 });

    const verified = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/stops/${route.stops[0].id}/arrive`)
      .set(authHeader(driverAToken))
      .send({ latitude: 4.4389, longitude: -75.2321, method: 'geofence' });

    expect(verified.status).toBe(200);
    expect(verified.body.stops[0].status).toBe(StopStatus.arrived);
    expect(verified.body.stops[0].isGeofenceVerified).toBe(true);

    const outside = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/stops/${route.stops[1].id}/arrive`)
      .set(authHeader(driverAToken))
      .send({ latitude: 4.4389, longitude: -75.2321, method: 'geofence' });

    expect(outside.status).toBe(409);
    expect(outside.body.code).toBe('OUTSIDE_GEOFENCE');

    const manual = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/stops/${route.stops[1].id}/arrive`)
      .set(authHeader(driverAToken))
      .send({ method: 'manual' });

    expect(manual.status).toBe(200);
    expect(manual.body.stops[1].status).toBe(StopStatus.arrived);
    expect(manual.body.stops[1].isGeofenceVerified).toBe(false);
  });

  it('completes a stop only with photo evidence', async () => {
    const route = await createDriverRoute();
    await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({});

    const missing = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/stops/${route.stops[0].id}/complete`)
      .set(authHeader(driverAToken))
      .send({ evidence: [] });

    expect(missing.status).toBe(400);

    const res = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/stops/${route.stops[0].id}/complete`)
      .set(authHeader(driverAToken))
      .send({
        evidence: [
          {
            photoUrl: 'https://res.cloudinary.com/demo/image/upload/evidence.jpg',
            capturedAt: '2026-11-06T12:00:00.000Z',
          },
        ],
        notes: 'Entregado en portería',
        recipientName: 'Recepción',
      });

    expect(res.status).toBe(200);
    expect(res.body.stops[0].status).toBe(StopStatus.completed);
    expect(res.body.stops[0].evidencePhotos).toHaveLength(1);
    expect(res.body.stops[0].evidencePhotos[0].photoUrl).toContain('evidence.jpg');
    expect(res.body.stops[0].recipientName).toBe('Recepción');

    const order = await prisma.order.findUnique({ where: { id: route.stops[0].order.id } });
    expect(order?.status).toBe(OrderStatus.completed);

    const repeated = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/stops/${route.stops[0].id}/complete`)
      .set(authHeader(driverAToken))
      .send({
        evidence: [{ photoUrl: 'https://res.cloudinary.com/demo/image/upload/another.jpg' }],
      });

    expect(repeated.status).toBe(200);
    const evidenceCount = await prisma.evidencePhoto.count({
      where: { stopId: route.stops[0].id },
    });
    expect(evidenceCount).toBe(1);
  });

  it('finishes the route after all stops are completed', async () => {
    const route = await createDriverRoute();
    await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({});

    const pending = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/finish`)
      .set(authHeader(driverAToken));

    expect(pending.status).toBe(409);
    expect(pending.body.code).toBe('ROUTE_HAS_PENDING_STOPS');

    await request(app)
      .post(`/api/v1/routes/driver/${route.id}/stops/${route.stops[0].id}/complete`)
      .set(authHeader(driverAToken))
      .send({
        evidence: [{ photoUrl: 'https://res.cloudinary.com/demo/image/upload/evidence.jpg' }],
      });

    const res = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/finish`)
      .set(authHeader(driverAToken));

    expect(res.status).toBe(200);
    expect(res.body.status).toBe(RouteStatus.completed);
    expect(res.body.endedAt).not.toBeNull();

    const driver = await prisma.driver.findUnique({ where: { userId: DRIVER_A_ID } });
    expect(driver?.status).toBe(DriverStatus.available);
  });

  it('stores offline GPS batches without duplicating captured points', async () => {
    const route = await createDriverRoute();
    await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({});

    const payload = {
      locations: [
        {
          latitude: 4.4389,
          longitude: -75.2322,
          capturedAt: '2026-11-06T12:00:00.000Z',
          isOffline: true,
        },
        {
          latitude: 4.4391,
          longitude: -75.2324,
          capturedAt: '2026-11-06T12:00:05.000Z',
          isOffline: true,
        },
      ],
    };

    const first = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/locations`)
      .set(authHeader(driverAToken))
      .send(payload);

    expect(first.status).toBe(200);
    expect(first.body.inserted).toBe(2);

    const repeated = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/locations`)
      .set(authHeader(driverAToken))
      .send(payload);

    expect(repeated.status).toBe(200);
    expect(repeated.body.inserted).toBe(0);

    const count = await prisma.routeLocation.count({ where: { routeId: route.id } });
    expect(count).toBe(2);

    const latest = await request(app)
      .get(`/api/v1/routes/${route.id}/locations/latest`)
      .set(authHeader(adminToken));

    expect(latest.status).toBe(200);
    expect(latest.body.latitude).toBeCloseTo(4.4391);
    expect(latest.body.longitude).toBeCloseTo(-75.2324);
  });

  // Midnight of today's route date in America/Bogota (UTC-05:00).
  const startOfRouteDay = () => new Date(`${todayInBogota()}T00:00:00.000-05:00`);

  it('stores the start position in the trail with the offline capture time', async () => {
    const route = await createDriverRoute();
    const capturedAt = new Date(
      Math.max(startOfRouteDay().getTime(), Date.now() - 5 * 60 * 1000)
    ).toISOString();

    const res = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({ latitude: 4.4389, longitude: -75.2322, capturedAt });

    expect(res.status).toBe(200);
    expect(new Date(res.body.startedAt).toISOString()).toBe(capturedAt);

    const rows = await prisma.routeLocation.findMany({ where: { routeId: route.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].capturedAt.toISOString()).toBe(capturedAt);
    expect(Number(rows[0].latitude)).toBeCloseTo(4.4389);
    expect(Number(rows[0].longitude)).toBeCloseTo(-75.2322);

    const latest = await request(app)
      .get(`/api/v1/routes/${route.id}/locations/latest`)
      .set(authHeader(adminToken));

    expect(latest.status).toBe(200);
    expect(latest.body.latitude).toBeCloseTo(4.4389);
    expect(new Date(latest.body.capturedAt).toISOString()).toBe(capturedAt);

    const repeated = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({ latitude: 4.5, longitude: -75.3 });
    expect(repeated.status).toBe(200);

    const sameInstant = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/locations`)
      .set(authHeader(driverAToken))
      .send({ locations: [{ latitude: 4.4389, longitude: -75.2322, capturedAt }] });

    expect(sameInstant.status).toBe(200);
    expect(sameInstant.body.inserted).toBe(0);
    expect(await prisma.routeLocation.count({ where: { routeId: route.id } })).toBe(1);
  });

  it('uses the server time for the start when no capture time is sent', async () => {
    const route = await createDriverRoute();
    const before = Date.now();

    const res = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({ latitude: 4.4389, longitude: -75.2322 });

    const after = Date.now();
    expect(res.status).toBe(200);

    const startedAt = new Date(res.body.startedAt).getTime();
    expect(startedAt).toBeGreaterThanOrEqual(before);
    expect(startedAt).toBeLessThanOrEqual(after);

    const rows = await prisma.routeLocation.findMany({ where: { routeId: route.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].capturedAt.getTime()).toBe(startedAt);
  });

  it('does not store a start position when the start has no coordinates', async () => {
    const route = await createDriverRoute();

    const res = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({});

    expect(res.status).toBe(200);
    expect(await prisma.routeLocation.count({ where: { routeId: route.id } })).toBe(0);
  });

  it('rejects a start capture time beyond the clock skew margin', async () => {
    const route = await createDriverRoute();

    const future = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({
        latitude: 4.4389,
        longitude: -75.2322,
        capturedAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      });

    expect(future.status).toBe(400);
    expect(await prisma.routeLocation.count({ where: { routeId: route.id } })).toBe(0);

    const withinSkew = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({
        latitude: 4.4389,
        longitude: -75.2322,
        capturedAt: new Date(Date.now() + 30 * 1000).toISOString(),
      });

    expect(withinSkew.status).toBe(200);
  });

  it('rejects a null start capture time instead of reading it as 1970', async () => {
    const route = await createDriverRoute();

    const res = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({ latitude: 4.4389, longitude: -75.2322, capturedAt: null });

    expect(res.status).toBe(400);

    const empty = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({ latitude: 4.4389, longitude: -75.2322, capturedAt: '' });

    expect(empty.status).toBe(400);

    const stored = await prisma.route.findUnique({ where: { id: route.id } });
    expect(stored?.status).not.toBe(RouteStatus.in_progress);
    expect(await prisma.routeLocation.count({ where: { routeId: route.id } })).toBe(0);
  });

  it('rejects a start capture time before the route day in Bogota', async () => {
    const route = await createDriverRoute();

    const res = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({
        latitude: 4.4389,
        longitude: -75.2322,
        capturedAt: new Date(startOfRouteDay().getTime() - 1).toISOString(),
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_START_TIME');

    const stored = await prisma.route.findUnique({ where: { id: route.id } });
    expect(stored?.status).not.toBe(RouteStatus.in_progress);
    expect(await prisma.routeLocation.count({ where: { routeId: route.id } })).toBe(0);
  });

  it('accepts a start capture time at the beginning of the route day', async () => {
    const route = await createDriverRoute();
    const capturedAt = startOfRouteDay().toISOString();

    const res = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({ latitude: 4.4389, longitude: -75.2322, capturedAt });

    expect(res.status).toBe(200);
    expect(new Date(res.body.startedAt).toISOString()).toBe(capturedAt);

    const rows = await prisma.routeLocation.findMany({ where: { routeId: route.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].capturedAt.toISOString()).toBe(capturedAt);
  });

  it('returns a signed Cloudinary upload payload for evidence', async () => {
    const route = await createDriverRoute();
    await request(app)
      .post(`/api/v1/routes/driver/${route.id}/start`)
      .set(authHeader(driverAToken))
      .send({});

    const res = await request(app)
      .post(`/api/v1/routes/driver/${route.id}/stops/${route.stops[0].id}/evidence-signature`)
      .set(authHeader(driverAToken));

    expect(res.status).toBe(200);
    expect(typeof res.body.timestamp).toBe('number');
    expect(typeof res.body.signature).toBe('string');
    expect(res.body.folder).toContain(route.id);
    expect(res.body.folder).toContain(route.stops[0].id);
  });

  it.each(['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'] as const)(
    'refuses to sign evidence uploads when %s is missing',
    async (key) => {
      const route = await createDriverRoute();
      await request(app)
        .post(`/api/v1/routes/driver/${route.id}/start`)
        .set(authHeader(driverAToken))
        .send({});

      // env is typed read-only; the test overrides it in memory and restores it.
      const mutableEnv = env as Record<typeof key, string>;
      const original = mutableEnv[key];
      mutableEnv[key] = ' ';
      try {
        const res = await request(app)
          .post(`/api/v1/routes/driver/${route.id}/stops/${route.stops[0].id}/evidence-signature`)
          .set(authHeader(driverAToken));

        expect(res.status).toBe(503);
        expect(res.body.code).toBe('EVIDENCE_STORAGE_NOT_CONFIGURED');
        expect(res.body.signature).toBeUndefined();
      } finally {
        mutableEnv[key] = original;
      }
    }
  );
});

describe('Route reassignment', () => {
  async function createDriverRoute(driverId: string, orderIds: string[]) {
    const created = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId, routeDate: todayInBogota(), orderIds });

    expect(created.status).toBe(201);
    return created.body as {
      id: string;
      driverId: string;
      stops: Array<{ id: string }>;
    };
  }

  it('reassigns a route to another available driver', async () => {
    const order = await createOrder();
    const route = await createDriverRoute(DRIVER_A_ID, [order.id]);

    const res = await request(app)
      .patch(`/api/v1/routes/${route.id}/driver`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_B_ID });

    expect(res.status).toBe(200);
    expect(res.body.driverId).toBe(DRIVER_B_ID);

    const previous = await prisma.driver.findUnique({ where: { userId: DRIVER_A_ID } });
    expect(previous?.status).toBe(DriverStatus.available);
  });

  it('rejects reassignment to an unavailable driver', async () => {
    const order = await createOrder();
    const route = await createDriverRoute(DRIVER_A_ID, [order.id]);

    const res = await request(app)
      .patch(`/api/v1/routes/${route.id}/driver`)
      .set(authHeader(adminToken))
      .send({ driverId: UNAVAILABLE_DRIVER_ID });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('DRIVER_NOT_AVAILABLE');
  });

  it('moves a single stop to the target driver route', async () => {
    const orderA = await createOrder();
    const orderB = await createOrder();
    const orderC = await createOrder();
    const routeA = await createDriverRoute(DRIVER_A_ID, [orderA.id, orderB.id]);
    const routeB = await createDriverRoute(DRIVER_B_ID, [orderC.id]);

    const res = await request(app)
      .post(`/api/v1/routes/${routeA.id}/stops/${routeA.stops[0].id}/reassign`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_B_ID });

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(routeB.id);
    expect(res.body.stops).toHaveLength(2);
    expect(res.body.stops.some((stop: { id: string }) => stop.id === routeA.stops[0].id)).toBe(
      true
    );

    const remaining = await prisma.routeStop.count({ where: { routeId: routeA.id } });
    expect(remaining).toBe(1);
  });

  it('rejects moving a stop to a route with 10 stops', async () => {
    const targetOrders = await Promise.all(Array.from({ length: 10 }, () => createOrder()));
    await createDriverRoute(
      DRIVER_A_ID,
      targetOrders.map((order) => order.id)
    );
    const sourceOrder = await createOrder();
    const sourceRoute = await createDriverRoute(DRIVER_B_ID, [sourceOrder.id]);

    const res = await request(app)
      .post(`/api/v1/routes/${sourceRoute.id}/stops/${sourceRoute.stops[0].id}/reassign`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ROUTE_STOP_LIMIT_EXCEEDED');
  });

  it('records who reassigned a whole route and from which driver', async () => {
    const order = await createOrder();
    const route = await createDriverRoute(DRIVER_A_ID, [order.id]);

    await request(app)
      .patch(`/api/v1/routes/${route.id}/driver`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_B_ID })
      .expect(200);

    const history = await prisma.routeReassignment.findMany({ where: { routeId: route.id } });
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      companyId: COMPANY_ID,
      stopId: null,
      targetRouteId: route.id,
      previousDriverId: DRIVER_A_ID,
      newDriverId: DRIVER_B_ID,
      reassignedById: ADMIN_ID,
    });
  });

  it('records the source and target routes of a reassigned stop', async () => {
    const orderA = await createOrder();
    const orderB = await createOrder();
    const routeA = await createDriverRoute(DRIVER_A_ID, [orderA.id, orderB.id]);
    const stopId = routeA.stops[0].id;

    const res = await request(app)
      .post(`/api/v1/routes/${routeA.id}/stops/${stopId}/reassign`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_B_ID })
      .expect(200);

    const history = await prisma.routeReassignment.findMany({ where: { stopId } });
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      routeId: routeA.id,
      targetRouteId: res.body.id,
      previousDriverId: DRIVER_A_ID,
      newDriverId: DRIVER_B_ID,
      reassignedById: ADMIN_ID,
    });
    expect(history[0].targetRouteId).not.toBe(routeA.id);
  });

  it('does not record a reassignment to the same driver', async () => {
    const order = await createOrder();
    const route = await createDriverRoute(DRIVER_A_ID, [order.id]);

    await request(app)
      .patch(`/api/v1/routes/${route.id}/driver`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID })
      .expect(200);

    expect(await prisma.routeReassignment.count({ where: { routeId: route.id } })).toBe(0);
  });

  it('cancels instead of deleting an emptied route with reassignment history', async () => {
    const order = await createOrder();
    const route = await createDriverRoute(DRIVER_A_ID, [order.id]);
    await request(app)
      .patch(`/api/v1/routes/${route.id}/driver`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_B_ID })
      .expect(200);

    await request(app)
      .post(`/api/v1/orders/${order.id}/cancel`)
      .set(authHeader(adminToken))
      .expect(200);

    const kept = await prisma.route.findUnique({ where: { id: route.id } });
    expect(kept?.status).toBe(RouteStatus.cancelled);
    expect(await prisma.routeReassignment.count({ where: { routeId: route.id } })).toBe(1);
  });

  it('still deletes an emptied route without history', async () => {
    const order = await createOrder();
    const route = await createDriverRoute(DRIVER_A_ID, [order.id]);

    await request(app)
      .post(`/api/v1/orders/${order.id}/cancel`)
      .set(authHeader(adminToken))
      .expect(200);

    expect(await prisma.route.findUnique({ where: { id: route.id } })).toBeNull();
  });

  it('refuses at the database level to delete a route with history', async () => {
    const order = await createOrder();
    const route = await createDriverRoute(DRIVER_A_ID, [order.id]);
    await request(app)
      .patch(`/api/v1/routes/${route.id}/driver`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_B_ID })
      .expect(200);

    await prisma.routeStop.deleteMany({ where: { routeId: route.id } });
    await expect(prisma.route.delete({ where: { id: route.id } })).rejects.toThrow();
  });
});

describe('Driver route notifications', () => {
  async function createDriverRoute(driverId: string, orderIds: string[]) {
    const created = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId, routeDate: todayInBogota(), orderIds });

    expect(created.status).toBe(201);
    return created.body as {
      id: string;
      driverId: string;
      stops: Array<{ id: string }>;
    };
  }

  it('notifies only the assigned driver when a route is created', async () => {
    const order = await createOrder();

    const res = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: todayInBogota(), orderIds: [order.id] });

    expect(res.status).toBe(201);
    expect(emitToUserMock).toHaveBeenCalledWith(
      DRIVER_A_ID,
      DRIVER_ROUTE_UPDATED_EVENT,
      { routeId: res.body.id, reason: 'created' }
    );
    expect(emitToUserMock).not.toHaveBeenCalledWith(
      DRIVER_B_ID,
      DRIVER_ROUTE_UPDATED_EVENT,
      expect.anything()
    );
  });

  it('notifies the driver when a supervisor assigns an order', async () => {
    const order = await createOrder();

    const res = await request(app)
      .post(`/api/v1/orders/${order.id}/assign`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_A_ID, routeDate: todayInBogota() });

    expect(res.status).toBe(200);
    expect(emitToUserMock).toHaveBeenCalledWith(
      DRIVER_A_ID,
      DRIVER_ROUTE_UPDATED_EVENT,
      { routeId: res.body.route.id, reason: 'assigned' }
    );
  });

  it('notifies the driver when an assigned order is edited', async () => {
    const order = await createOrder();
    const route = await createDriverRoute(DRIVER_A_ID, [order.id]);
    emitToUserMock.mockClear();

    const res = await request(app)
      .patch(`/api/v1/orders/${order.id}`)
      .set(authHeader(adminToken))
      .send({ customerName: 'Nuevo cliente' });

    expect(res.status).toBe(200);
    expect(emitToUserMock).toHaveBeenCalledWith(
      DRIVER_A_ID,
      DRIVER_ROUTE_UPDATED_EVENT,
      { routeId: route.id, reason: 'updated' }
    );
  });

  it('notifies the driver when an assigned order is cancelled', async () => {
    const order = await createOrder();
    const route = await createDriverRoute(DRIVER_A_ID, [order.id]);
    emitToUserMock.mockClear();

    const res = await request(app)
      .post(`/api/v1/orders/${order.id}/cancel`)
      .set(authHeader(adminToken));

    expect(res.status).toBe(200);
    expect(emitToUserMock).toHaveBeenCalledWith(
      DRIVER_A_ID,
      DRIVER_ROUTE_UPDATED_EVENT,
      { routeId: route.id, reason: 'cancelled' }
    );
  });

  it('notifies both the previous and the new driver on route reassignment', async () => {
    const order = await createOrder();
    const route = await createDriverRoute(DRIVER_A_ID, [order.id]);
    emitToUserMock.mockClear();

    const res = await request(app)
      .patch(`/api/v1/routes/${route.id}/driver`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_B_ID });

    expect(res.status).toBe(200);
    expect(emitToUserMock).toHaveBeenCalledTimes(2);
    expect(emitToUserMock).toHaveBeenCalledWith(
      DRIVER_A_ID,
      DRIVER_ROUTE_UPDATED_EVENT,
      { routeId: route.id, reason: 'reassigned' }
    );
    expect(emitToUserMock).toHaveBeenCalledWith(
      DRIVER_B_ID,
      DRIVER_ROUTE_UPDATED_EVENT,
      { routeId: route.id, reason: 'reassigned' }
    );
  });

  it('notifies both drivers when a stop is reassigned', async () => {
    const orderA = await createOrder();
    const orderB = await createOrder();
    const orderC = await createOrder();
    const sourceRoute = await createDriverRoute(DRIVER_A_ID, [orderA.id, orderB.id]);
    const targetRoute = await createDriverRoute(DRIVER_B_ID, [orderC.id]);
    emitToUserMock.mockClear();

    const res = await request(app)
      .post(`/api/v1/routes/${sourceRoute.id}/stops/${sourceRoute.stops[0].id}/reassign`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_B_ID });

    expect(res.status).toBe(200);
    expect(emitToUserMock).toHaveBeenCalledTimes(2);
    expect(emitToUserMock).toHaveBeenCalledWith(
      DRIVER_A_ID,
      DRIVER_ROUTE_UPDATED_EVENT,
      { routeId: sourceRoute.id, reason: 'stop-reassigned' }
    );
    expect(emitToUserMock).toHaveBeenCalledWith(
      DRIVER_B_ID,
      DRIVER_ROUTE_UPDATED_EVENT,
      { routeId: targetRoute.id, reason: 'stop-reassigned' }
    );
  });
});

describe('Incidents', () => {
  async function startedDriverRoute(driverId: string, token: string) {
    const order = await createOrder();
    const created = await request(app)
      .post('/api/v1/routes')
      .set(authHeader(adminToken))
      .send({ driverId, routeDate: todayInBogota(), orderIds: [order.id] });

    expect(created.status).toBe(201);

    const started = await request(app)
      .post(`/api/v1/routes/driver/${created.body.id}/start`)
      .set(authHeader(token))
      .send({});

    expect(started.status).toBe(200);
    return started.body as { id: string; stops: Array<{ id: string }> };
  }

  it('lets a driver report an incident and chat with the office', async () => {
    const route = await startedDriverRoute(DRIVER_A_ID, driverAToken);

    const created = await request(app)
      .post('/api/v1/incidents')
      .set(authHeader(driverAToken))
      .send({
        routeId: route.id,
        stopId: route.stops[0].id,
        category: 'question',
        description: '¿Dónde debo dejar el paquete?',
      });

    expect(created.status).toBe(201);
    expect(created.body.status).toBe('open');
    expect(created.body.category).toBe('question');
    expect(created.body.route.id).toBe(route.id);

    const list = await request(app)
      .get(`/api/v1/incidents?routeId=${route.id}`)
      .set(authHeader(adminToken));

    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);

    const reply = await request(app)
      .post(`/api/v1/incidents/${created.body.id}/messages`)
      .set(authHeader(adminToken))
      .send({ message: 'Déjalo en portería.' });

    expect(reply.status).toBe(201);
    expect(reply.body.incident.status).toBe('in_progress');
    expect(reply.body.message.senderId).toBe(ADMIN_ID);

    const resolved = await request(app)
      .patch(`/api/v1/incidents/${created.body.id}`)
      .set(authHeader(adminToken))
      .send({ status: 'resolved', resolutionNotes: 'Atendido por el administrador.' });

    expect(resolved.status).toBe(200);
    expect(resolved.body.status).toBe('resolved');
    expect(resolved.body.resolvedAt).not.toBeNull();

    const driverView = await request(app)
      .get(`/api/v1/incidents/${created.body.id}`)
      .set(authHeader(driverAToken));

    expect(driverView.status).toBe(200);
  });

  it('does not expose an incident to another driver', async () => {
    const route = await startedDriverRoute(DRIVER_A_ID, driverAToken);

    const created = await request(app)
      .post('/api/v1/incidents')
      .set(authHeader(driverAToken))
      .send({
        routeId: route.id,
        category: 'incident',
        description: 'El vehículo presenta una falla.',
      });

    expect(created.status).toBe(201);

    const res = await request(app)
      .get(`/api/v1/incidents/${created.body.id}`)
      .set(authHeader(driverBToken));

    expect(res.status).toBe(403);
  });
});

describe('Sync rejection reports', () => {
  const OTHER_DRIVER_ID = crypto.randomUUID();
  let neverAssignedToken: string;
  let otherCompanyDriverToken: string;

  beforeAll(async () => {
    const neverAssigned = await prisma.user.findUniqueOrThrow({
      where: { id: UNAVAILABLE_DRIVER_ID },
    });
    neverAssignedToken = (await createTokenPair(neverAssigned)).accessToken;

    const otherDriver = await prisma.user.create({
      data: {
        id: OTHER_DRIVER_ID,
        companyId: OTHER_COMPANY_ID,
        role: UserRole.driver,
        fullName: 'Other Company Driver',
        email: `routes-other-driver-${OTHER_DRIVER_ID}@test.com`,
        passwordHash: await hashPassword(TEST_PASSWORD),
        isActive: true,
        driver: { create: { status: DriverStatus.available } },
      },
    });
    otherCompanyDriverToken = (await createTokenPair(otherDriver)).accessToken;
  });

  async function createInProgressRoute(
    driverId: string,
    stopCount = 2,
    status: RouteStatus = RouteStatus.in_progress
  ) {
    const orders = await Promise.all(
      Array.from({ length: stopCount }, () =>
        createOrder(COMPANY_ID, { status: OrderStatus.assigned })
      )
    );
    return prisma.route.create({
      data: {
        companyId: COMPANY_ID,
        driverId,
        routeDate: new Date(`${todayInBogota()}T00:00:00.000Z`),
        status,
        startedAt: status === RouteStatus.in_progress ? new Date() : null,
        stops: {
          create: orders.map((order, index) => ({ orderId: order.id, sequence: index + 1 })),
        },
      },
      include: { stops: { orderBy: { sequence: 'asc' } } },
    });
  }

  function pendingPhotoUrl(routeId: string, stopId: string) {
    const folder = `fastrouteco/evidence/${COMPANY_ID}/${routeId}/${stopId}/pending`;
    return `https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/image/upload/v1/${folder}/photo.jpg`;
  }

  function completionReport(
    routeId: string,
    stopId: string,
    overrides: Record<string, unknown> = {}
  ) {
    return {
      clientActionId: crypto.randomUUID(),
      routeId,
      stopId,
      actionType: 'completion',
      capturedAt: new Date().toISOString(),
      reason: 'Ruta no encontrada',
      errorCode: 'ROUTE_NOT_FOUND',
      photos: [
        { photoUrl: pendingPhotoUrl(routeId, stopId), capturedAt: new Date().toISOString() },
      ],
      ...overrides,
    };
  }

  function report(token: string, body: unknown) {
    return request(app)
      .post('/api/v1/routes/driver/sync-rejections')
      .set(authHeader(token))
      .send(body as object);
  }

  function sign(token: string, routeId: string, stopId: string) {
    return request(app)
      .post('/api/v1/routes/driver/sync-rejections/evidence-signature')
      .set(authHeader(token))
      .send({ routeId, stopId });
  }

  async function reassignRouteTo(routeId: string, driverId: string) {
    await request(app)
      .patch(`/api/v1/routes/${routeId}/driver`)
      .set(authHeader(adminToken))
      .send({ driverId })
      .expect(200);
  }

  it('accepts the report and signs pending evidence for the previous driver of a reassigned route', async () => {
    const route = await createInProgressRoute(DRIVER_A_ID);
    await reassignRouteTo(route.id, DRIVER_B_ID);
    const stopId = route.stops[0].id;

    const signature = await sign(driverAToken, route.id, stopId);
    expect(signature.status).toBe(200);
    expect(signature.body.folder).toBe(
      `fastrouteco/evidence/${COMPANY_ID}/${route.id}/${stopId}/pending`
    );

    const res = await report(driverAToken, completionReport(route.id, stopId));
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      routeId: route.id,
      stopId,
      driverId: DRIVER_A_ID,
      actionType: 'completion',
      errorCode: 'ROUTE_NOT_FOUND',
      reviewedAt: null,
    });
    expect(res.body.photos).toHaveLength(1);
    expect(vi.mocked(emitToCompany)).toHaveBeenCalledWith(COMPANY_ID, 'route:sync-rejected', {
      routeId: route.id,
      rejectionId: res.body.id,
    });
  });

  it('returns the stored report when the same action is reported again', async () => {
    const route = await createInProgressRoute(DRIVER_A_ID);
    await reassignRouteTo(route.id, DRIVER_B_ID);
    const body = completionReport(route.id, route.stops[0].id);

    const first = await report(driverAToken, body);
    const second = await report(driverAToken, body);

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);
    expect(await prisma.routeSyncRejection.count({ where: { routeId: route.id } })).toBe(1);
  });

  it('answers 404 to a driver of the same company who never had the route', async () => {
    const route = await createInProgressRoute(DRIVER_A_ID);
    await reassignRouteTo(route.id, DRIVER_B_ID);
    const stopId = route.stops[0].id;

    const reportRes = await report(neverAssignedToken, completionReport(route.id, stopId));
    const signRes = await sign(neverAssignedToken, route.id, stopId);

    expect(reportRes.status).toBe(404);
    expect(reportRes.body.code).toBe('ROUTE_NOT_FOUND');
    expect(signRes.status).toBe(404);
    expect(signRes.body.code).toBe('ROUTE_NOT_FOUND');
    expect(signRes.body.signature).toBeUndefined();
    expect(await prisma.routeSyncRejection.count({ where: { routeId: route.id } })).toBe(0);
  });

  it('answers 404 to a driver of another company', async () => {
    const route = await createInProgressRoute(DRIVER_A_ID);
    await reassignRouteTo(route.id, DRIVER_B_ID);
    const stopId = route.stops[0].id;

    const reportRes = await report(otherCompanyDriverToken, completionReport(route.id, stopId));
    const signRes = await sign(otherCompanyDriverToken, route.id, stopId);

    expect(reportRes.status).toBe(404);
    expect(signRes.status).toBe(404);
  });

  it('accepts a reassigned stop only for that stop', async () => {
    const routeA = await createInProgressRoute(DRIVER_A_ID, 2);
    // Not in progress: reassignStop refuses a driver who already has another route in progress.
    const routeB = await createInProgressRoute(DRIVER_B_ID, 1, RouteStatus.optimized);
    const movedStopId = routeA.stops[0].id;
    const foreignStopId = routeB.stops[0].id;
    await request(app)
      .post(`/api/v1/routes/${routeA.id}/stops/${movedStopId}/reassign`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_B_ID })
      .expect(200);

    const accepted = await report(
      driverAToken,
      completionReport(routeA.id, movedStopId, { errorCode: 'STOP_NOT_FOUND' })
    );
    expect(accepted.status).toBe(201);
    expect((await sign(driverAToken, routeA.id, movedStopId)).status).toBe(200);

    // A stop of the new driver's route that was never this driver's.
    const foreignReport = await report(driverAToken, completionReport(routeA.id, foreignStopId));
    const foreignSign = await sign(driverAToken, routeA.id, foreignStopId);
    expect(foreignReport.status).toBe(404);
    expect(foreignSign.status).toBe(404);
  });

  it('does not treat a stop reassignment whose stop was deleted as a whole-route reassignment', async () => {
    const routeA = await createInProgressRoute(DRIVER_A_ID, 2);
    const movedStop = routeA.stops[0];
    await request(app)
      .post(`/api/v1/routes/${routeA.id}/stops/${movedStop.id}/reassign`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_B_ID })
      .expect(200);
    await request(app)
      .post(`/api/v1/orders/${movedStop.orderId}/cancel`)
      .set(authHeader(adminToken))
      .expect(200);
    const history = await prisma.routeReassignment.findFirstOrThrow({
      where: { routeId: routeA.id },
    });
    expect(history.stopId).toBeNull();
    expect(history.targetRouteId).not.toBe(routeA.id);

    // Route A changes hands without a history row, as reassignments did before this table.
    await prisma.route.update({ where: { id: routeA.id }, data: { driverId: DRIVER_B_ID } });

    const res = await report(
      driverAToken,
      completionReport(routeA.id, routeA.stops[1].id, { photos: [] })
    );
    expect(res.status).toBe(404);
  });

  it('accepts a report on the own closed route and refuses it while the route is in progress', async () => {
    const route = await createInProgressRoute(DRIVER_A_ID);
    const body = completionReport(route.id, route.stops[0].id, {
      errorCode: 'ROUTE_NOT_IN_PROGRESS',
    });

    const inProgress = await report(driverAToken, body);
    expect(inProgress.status).toBe(409);
    expect(inProgress.body.code).toBe('SYNC_REJECTION_NOT_APPLICABLE');

    await prisma.route.update({
      where: { id: route.id },
      data: { status: RouteStatus.completed, endedAt: new Date() },
    });
    expect((await report(driverAToken, body)).status).toBe(201);
  });

  it('rejects photos that were not uploaded with the report signature', async () => {
    const route = await createInProgressRoute(DRIVER_A_ID);
    await reassignRouteTo(route.id, DRIVER_B_ID);
    const stopId = route.stops[0].id;

    const res = await report(
      driverAToken,
      completionReport(route.id, stopId, {
        photos: [{ photoUrl: 'https://example.com/fastrouteco/evidence/photo.jpg' }],
      })
    );

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_EVIDENCE_URL');
  });

  it('requires the stop for arrivals and completions', async () => {
    const route = await createInProgressRoute(DRIVER_A_ID);

    const res = await report(driverAToken, {
      clientActionId: crypto.randomUUID(),
      routeId: route.id,
      actionType: 'arrival',
      capturedAt: new Date().toISOString(),
      reason: 'Ruta no encontrada',
    });

    expect(res.status).toBe(400);
  });
});

describe('Sync rejection review', () => {
  async function reportedRoute() {
    const order = await createOrder(COMPANY_ID, { status: OrderStatus.assigned });
    const route = await prisma.route.create({
      data: {
        companyId: COMPANY_ID,
        driverId: DRIVER_A_ID,
        routeDate: new Date(`${todayInBogota()}T00:00:00.000Z`),
        status: RouteStatus.in_progress,
        startedAt: new Date(),
        stops: { create: [{ orderId: order.id, sequence: 1 }] },
      },
      include: { stops: true },
    });
    await request(app)
      .patch(`/api/v1/routes/${route.id}/driver`)
      .set(authHeader(adminToken))
      .send({ driverId: DRIVER_B_ID })
      .expect(200);

    const stopId = route.stops[0].id;
    const folder = `fastrouteco/evidence/${COMPANY_ID}/${route.id}/${stopId}/pending`;
    const reported = await request(app)
      .post('/api/v1/routes/driver/sync-rejections')
      .set(authHeader(driverAToken))
      .send({
        clientActionId: crypto.randomUUID(),
        routeId: route.id,
        stopId,
        actionType: 'completion',
        capturedAt: '2026-11-24T15:30:00.000Z',
        reason: 'Ruta no encontrada',
        errorCode: 'ROUTE_NOT_FOUND',
        photos: [
          {
            photoUrl: `https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/image/upload/v1/${folder}/a.jpg`,
          },
        ],
      })
      .expect(201);

    return { route, stopId, rejectionId: reported.body.id as string };
  }

  it('lists the reports of a route with the reporting driver, stop and photos', async () => {
    const { route, stopId, rejectionId } = await reportedRoute();

    const res = await request(app)
      .get(`/api/v1/routes/${route.id}/sync-rejections`)
      .set(authHeader(adminToken));

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      id: rejectionId,
      actionType: 'completion',
      capturedAt: '2026-11-24T15:30:00.000Z',
      reason: 'Ruta no encontrada',
      driverName: 'Driver A',
      stop: { id: stopId, sequence: 1, routeId: route.id },
      reviewedAt: null,
    });
    expect(res.body[0].photos).toHaveLength(1);
  });

  it('counts unreviewed reports in the route list and marks a report as reviewed', async () => {
    const { route, rejectionId } = await reportedRoute();

    const before = await request(app)
      .get('/api/v1/routes')
      .query({ date: todayInBogota() })
      .set(authHeader(adminToken))
      .expect(200);
    const listed = before.body.items.find((item: { id: string }) => item.id === route.id);
    expect(listed.pendingSyncRejections).toBe(1);

    const reviewed = await request(app)
      .patch(`/api/v1/routes/${route.id}/sync-rejections/${rejectionId}/review`)
      .set(authHeader(adminToken));
    expect(reviewed.status).toBe(200);
    expect(reviewed.body.reviewedAt).not.toBeNull();
    expect(vi.mocked(emitToCompany)).toHaveBeenCalledWith(
      COMPANY_ID,
      'route:sync-rejection-reviewed',
      { routeId: route.id, rejectionId }
    );

    const stored = await prisma.routeSyncRejection.findUniqueOrThrow({ where: { id: rejectionId } });
    expect(stored.reviewedById).toBe(ADMIN_ID);

    const after = await request(app)
      .get('/api/v1/routes')
      .query({ date: todayInBogota() })
      .set(authHeader(adminToken))
      .expect(200);
    expect(
      after.body.items.find((item: { id: string }) => item.id === route.id).pendingSyncRejections
    ).toBe(0);
  });

  it('hides the reports from other companies and from drivers', async () => {
    const { route, rejectionId } = await reportedRoute();

    const otherCompany = await request(app)
      .get(`/api/v1/routes/${route.id}/sync-rejections`)
      .set(authHeader(otherAdminToken));
    const otherReview = await request(app)
      .patch(`/api/v1/routes/${route.id}/sync-rejections/${rejectionId}/review`)
      .set(authHeader(otherAdminToken));
    const driver = await request(app)
      .get(`/api/v1/routes/${route.id}/sync-rejections`)
      .set(authHeader(driverAToken));

    expect(otherCompany.status).toBe(404);
    expect(otherReview.status).toBe(404);
    expect(driver.status).toBe(403);
  });
});

describe('Route last sync', () => {
  async function createRoute() {
    return prisma.route.create({
      data: {
        companyId: COMPANY_ID,
        driverId: DRIVER_A_ID,
        routeDate: new Date(`${todayInBogota()}T00:00:00.000Z`),
        status: RouteStatus.in_progress,
        startedAt: new Date(),
      },
    });
  }

  it('returns null when the route has no GPS points', async () => {
    const route = await createRoute();

    const res = await request(app).get(`/api/v1/routes/${route.id}`).set(authHeader(adminToken));

    expect(res.status).toBe(200);
    expect(res.body.lastSyncedAt).toBeNull();
  });

  it('returns when the last point reached the server, not when it was captured', async () => {
    const route = await createRoute();
    // An offline point captured long ago but received recently is the latest sync.
    await prisma.routeLocation.createMany({
      data: [
        {
          routeId: route.id,
          latitude: 4.4389,
          longitude: -75.2322,
          capturedAt: new Date('2026-11-24T15:00:00.000Z'),
          syncedAt: new Date('2026-11-24T15:00:05.000Z'),
        },
        {
          routeId: route.id,
          latitude: 4.439,
          longitude: -75.2323,
          capturedAt: new Date('2026-11-24T14:00:00.000Z'),
          syncedAt: new Date('2026-11-24T16:10:00.000Z'),
          isOffline: true,
        },
      ],
    });

    const res = await request(app).get(`/api/v1/routes/${route.id}`).set(authHeader(adminToken));

    expect(res.status).toBe(200);
    expect(res.body.lastSyncedAt).toBe('2026-11-24T16:10:00.000Z');
  });
});
