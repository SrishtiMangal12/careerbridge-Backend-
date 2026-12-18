const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');

describe('GET /api/health', () => {
  afterEach(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });

  it('reports the API as unavailable while MongoDB is disconnected', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      success: false,
      data: { status: 'starting', database: 'disconnected' },
    });
  });

  it('rejects protected profile requests without a token', async () => {
    const response = await request(app).get('/api/profile');

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  it('validates registration before attempting database access', async () => {
    const response = await request(app).post('/api/auth/register').send({
      name: 'S',
      email: 'not-an-email',
      password: 'short',
    });

    expect(response.status).toBe(400);
    expect(response.body.errors).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: expect.stringContaining('email') }),
    ]));
  });

  it('rejects requests to unknown API paths', async () => {
    const response = await request(app).get('/api/not-a-route');

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
  });
});