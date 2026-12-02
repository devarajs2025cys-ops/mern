import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import http from 'node:http';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../app.js';
import { UPLOAD_DIRECTORY } from '../config/uploadConfig.js';
import { seedDatabase } from '../data/seedData.js';

let mongod;
let server;
let baseUrl;

async function request(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

describe('PulseWorks-AI MongoDB API', () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    await seedDatabase({ reset: true });

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await mongod.stop();
  });

  it('reports connected MongoDB health and lists seeded team members and tasks', async () => {
    const health = await request('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.database, 'connected');

    const [tasksRes, usersRes] = await Promise.all([
      request('/api/tasks'),
      request('/api/auth/users'),
    ]);
    assert.equal(tasksRes.status, 200);
    assert.equal(tasksRes.data.length, 3);
    assert.equal(usersRes.status, 200);
    assert.equal(usersRes.data.length, 5);
  });

  it('creates, toggles, and deletes tasks in MongoDB', async () => {
    const created = await request('/api/tasks', {
      method: 'POST',
      body: {
        title: 'Write Mongoose tests',
        description: 'Verify CRUD persistence against MongoDB',
        assignedEmployee: 'Alex Rivera',
        priority: 'High',
        dueDate: '2026-12-20',
        status: 'Pending',
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.completed, false);

    const toggled = await request(`/api/tasks/${created.data.id}`, {
      method: 'PATCH',
      body: { completed: true },
    });
    assert.equal(toggled.status, 200);
    assert.equal(toggled.data.status, 'Completed');
    assert.equal(toggled.data.completed, true);

    const removed = await request(`/api/tasks/${created.data.id}`, {
      method: 'DELETE',
    });
    assert.equal(removed.status, 200);
  });

  it('uploads supported files and rejects unsupported file types', async () => {
    const supportedFiles = [
      { name: 'sample.jpg', type: 'image/jpeg' },
      { name: 'sample.jpeg', type: 'image/jpeg' },
      { name: 'sample.png', type: 'image/png' },
      { name: 'sample.pdf', type: 'application/pdf' },
    ];

    for (const supportedFile of supportedFiles) {
      const formData = new FormData();
      formData.append(
        'file',
        new Blob(['sample file'], { type: supportedFile.type }),
        supportedFile.name
      );

      const uploaded = await fetch(`${baseUrl}/api/uploads`, {
        method: 'POST',
        body: formData,
      });
      const uploadData = await uploaded.json();

      assert.equal(uploaded.status, 201);
      assert.equal(uploadData.file.originalName, supportedFile.name);
      assert.equal(uploadData.file.mimeType, supportedFile.type);
      assert.equal(
        uploadData.file.filename.slice(uploadData.file.filename.lastIndexOf('.')),
        supportedFile.name.slice(supportedFile.name.lastIndexOf('.'))
      );
      assert.equal(uploadData.file.url, `/uploads/${uploadData.file.filename}`);

      try {
        const downloaded = await fetch(`${baseUrl}${uploadData.file.url}`);
        assert.equal(downloaded.status, 200);
        assert.equal(await downloaded.text(), 'sample file');
      } finally {
        await unlink(join(UPLOAD_DIRECTORY, uploadData.file.filename));
      }
    }

    const invalidFormData = new FormData();
    invalidFormData.append(
      'file',
      new Blob(['not allowed'], { type: 'text/plain' }),
      'notes.txt'
    );
    const rejected = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      body: invalidFormData,
    });
    assert.equal(rejected.status, 400);
    assert.match((await rejected.json()).message, /Only JPG, JPEG, PNG, and PDF/);
  });

  it('registers, authenticates, fetches /me, and updates profile in MongoDB', async () => {
    const reg = await request('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Taylor Brooks',
        email: 'taylor@pulseworks.ai',
        password: 'Password123!',
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.user.email, 'taylor@pulseworks.ai');
    assert.equal(reg.data.user.password, undefined);
    assert.ok(reg.data.token);

    const login = await request('/api/auth/login', {
      method: 'POST',
      body: {
        email: 'taylor@pulseworks.ai',
        password: 'Password123!',
      },
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.user.fullName, 'Taylor Brooks');

    const me = await request('/api/auth/me', { token: login.data.token });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, 'taylor@pulseworks.ai');

    const updated = await request('/api/auth/profile', {
      method: 'PUT',
      token: login.data.token,
      body: { fullName: 'Taylor M. Brooks' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.user.fullName, 'Taylor M. Brooks');
  });
});
