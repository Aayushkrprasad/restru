import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as ioClient } from 'socket.io-client';
import { createApp } from '../app';
import { seedDatabase } from '../seedData';
import { MenuItem, Order, Table } from '../models';
import { generateOpaqueToken } from '../utils/crypto';

let mongoServer: MongoMemoryServer;
let app: ReturnType<typeof createApp>['app'];
let httpServer: ReturnType<typeof createApp>['httpServer'];
let serverUrl = '';
let adminToken = '';
let kitchenToken = '';

beforeAll(async () => {
  const fs = await import('fs');
  const path = await import('path');
  const dbPath = path.resolve(process.cwd(), '.mongo-test-tmp');
  fs.rmSync(dbPath, { recursive: true, force: true });
  fs.mkdirSync(dbPath, { recursive: true });
  mongoServer = await MongoMemoryServer.create({
    instance: {
      dbPath,
      storageEngine: 'wiredTiger',
      args: ['--wiredTigerCacheSizeGB', '0.25'],
    },
  });
  await mongoose.connect(mongoServer.getUri());
  await seedDatabase({ force: true });

  const built = createApp();
  app = built.app;
  httpServer = built.httpServer;
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  const addr = httpServer.address() as { port: number };
  serverUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
  const fs = await import('fs');
  const path = await import('path');
  fs.rmSync(path.resolve(process.cwd(), '.mongo-test-tmp'), {
    recursive: true,
    force: true,
  });
});

describe('Admin-Approved 3-Panel TableFlow Workflow', () => {
  it('starts clean with zero hardcoded tables, food items, or demo orders', async () => {
    expect(await Table.countDocuments()).toBe(0);
    expect(await MenuItem.countDocuments()).toBe(0);
    expect(await Order.countDocuments()).toBe(0);
  });

  it('authenticates admin/admin123 and kitchen/kitchen123 against MongoDB', async () => {
    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'wrong' });
    expect(badLogin.status).toBe(401);

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'admin', password: 'admin123' });
    expect(adminLogin.status).toBe(200);
    expect(adminLogin.body.user.username).toBe('admin');
    expect(adminLogin.body.user.role).toBe('ADMIN');
    adminToken = adminLogin.body.token;

    const kitchenLogin = await request(app)
      .post('/api/auth/login')
      .send({ username: 'kitchen', password: 'kitchen123' });
    expect(kitchenLogin.status).toBe(200);
    expect(kitchenLogin.body.user.username).toBe('kitchen');
    expect(kitchenLogin.body.user.role).toBe('KITCHEN');
    kitchenToken = kitchenLogin.body.token;

    // Protected route check
    const unauth = await request(app).get('/api/admin/tables');
    expect(unauth.status).toBe(401);
    const forbidden = await request(app)
      .get('/api/admin/tables')
      .set('Authorization', `Bearer ${kitchenToken}`);
    expect(forbidden.status).toBe(403);
  });

  it('runs full Admin table/menu setup -> Customer order -> Admin approve -> Kitchen live -> Served -> Paid -> Completed', async () => {
    // 1. Admin sets total restaurant tables to 5
    const bulkRes = await request(app)
      .post('/api/admin/tables/bulk')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ totalTables: 5, defaultCapacity: 4, zone: 'Main Hall' });
    expect(bulkRes.status).toBe(201);
    expect(bulkRes.body.tables.length).toBe(5);
    const table01 = bulkRes.body.tables[0];

    // 2. Admin creates category & menu item
    const catRes = await request(app)
      .post('/api/admin/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Main Course' });
    expect(catRes.status).toBe(201);

    const itemRes = await request(app)
      .post('/api/admin/menu-items')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        categoryId: catRes.body.category._id,
        name: 'Paneer Butter Masala',
        description: 'Rich tomato cashew curry',
        pricePaise: 32000,
        dietary: 'VEG',
        available: true,
      });
    expect(itemRes.status).toBe(201);
    const menuItemId = itemRes.body.item._id;

    // 3. Customer Panel automatically sees real DB table & menu
    const menuRes = await request(app).get(`/api/public/tables/${table01.qrToken}`);
    expect(menuRes.status).toBe(200);
    expect(menuRes.body.items.length).toBe(1);
    expect(menuRes.body.items[0].name).toBe('Paneer Butter Masala');

    // Connect 3 live Socket.IO sessions
    const customerSocket = ioClient(serverUrl, { transports: ['websocket'] });
    const kitchenSocket = ioClient(serverUrl, { transports: ['websocket'] });
    const adminSocket = ioClient(serverUrl, { transports: ['websocket'] });
    await Promise.all([
      new Promise<void>((r) => customerSocket.on('connect', () => r())),
      new Promise<void>((r) => kitchenSocket.on('connect', () => r())),
      new Promise<void>((r) => adminSocket.on('connect', () => r())),
    ]);
    customerSocket.emit('join:table', table01.qrToken);
    kitchenSocket.emit('join:staff', kitchenToken);
    adminSocket.emit('join:staff', adminToken);
    await new Promise((r) => setTimeout(r, 100));

    // 4. Customer places order -> PENDING APPROVAL (NOT in Kitchen yet!)
    const adminGotOrder = new Promise<{ order: { orderCode: string } }>((r) =>
      adminSocket.once('order:created', r),
    );
    const created = await request(app)
      .post('/api/public/orders')
      .send({
        tableToken: table01.qrToken,
        idempotencyKey: `ord_${generateOpaqueToken(8)}`,
        paymentMode: 'PAY_AFTER',
        items: [{ menuItemId, qty: 2, notes: 'No garlic' }],
      });
    expect(created.status).toBe(201);
    expect(created.body.order.customerDisplayStatus).toBe('PENDING_APPROVAL');
    const orderId = created.body.order._id;
    expect((await adminGotOrder).order.orderCode).toBe(created.body.order.orderCode);

    // Kitchen must NOT see unapproved orders
    const kBefore = await request(app)
      .get('/api/staff/kitchen-tickets')
      .set('Authorization', `Bearer ${kitchenToken}`);
    expect(kBefore.body.tickets.length).toBe(0);

    // Kitchen CANNOT control order status in this phase
    const kDenied = await request(app)
      .patch(`/api/staff/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${kitchenToken}`)
      .send({ status: 'APPROVED' });
    expect(kDenied.status).toBe(403);

    // 5. Admin approves order -> Customer & Kitchen BOTH update live!
    const kitchenGotTicket = new Promise<{ ticket: { orderCode: string; kitchenStatus: string } }>(
      (r) => kitchenSocket.once('kitchen_ticket:created', r),
    );
    const custApproved = new Promise<{ order: { customerDisplayStatus: string } }>((r) =>
      customerSocket.once('order:updated', r),
    );
    const approved = await request(app)
      .patch(`/api/staff/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'APPROVED' });
    expect(approved.status).toBe(200);
    expect((await kitchenGotTicket).ticket.kitchenStatus).toBe('APPROVED');
    expect((await custApproved).order.customerDisplayStatus).toBe('APPROVED_PROCESSING');

    // 6. Admin marks order SERVED -> Customer & Kitchen sync live!
    const custServed = new Promise<{ order: { customerDisplayStatus: string } }>((r) =>
      customerSocket.once('order:updated', r),
    );
    const kitchenServed = new Promise<{ ticket: { kitchenStatus: string } }>((r) =>
      kitchenSocket.once('kitchen_ticket:updated', r),
    );
    const served = await request(app)
      .patch(`/api/staff/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SERVED' });
    expect(served.status).toBe(200);
    expect((await custServed).order.customerDisplayStatus).toBe('SERVED');
    expect((await kitchenServed).ticket.kitchenStatus).toBe('SERVED');

    // 7. Admin records payment -> Customer sees PAID live!
    const custPaid = new Promise<{ paymentStatus: string }>((r) =>
      customerSocket.once('payment:updated', r),
    );
    const paid = await request(app)
      .post(`/api/staff/orders/${orderId}/offline-payment`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ method: 'CASH' });
    expect(paid.status).toBe(201);
    expect((await custPaid).paymentStatus).toBe('PAID');

    // 8. Admin completes order -> appears in History!
    const completed = await request(app)
      .patch(`/api/staff/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'COMPLETED' });
    expect(completed.status).toBe(200);
    expect(completed.body.order.customerDisplayStatus).toBe('COMPLETED');

    const history = await request(app).get(`/api/public/tables/${table01.qrToken}/history`);
    expect(history.status).toBe(200);
    expect(history.body.orders.some((o: { _id: string }) => o._id === orderId)).toBe(true);

    customerSocket.disconnect();
    kitchenSocket.disconnect();
    adminSocket.disconnect();
  });
});
