import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { unlink } from 'node:fs/promises';
import http from 'node:http';
import { join } from 'node:path';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as createSocketClient } from 'socket.io-client';
import app from '../app.js';
import { AUTH_COOKIE_NAME } from '../config/cookieConfig.js';
import { initSocketIO } from '../config/socketConfig.js';
import { UPLOAD_DIRECTORY } from '../config/uploadConfig.js';
import { seedDatabase } from '../data/seedData.js';
import User from '../models/User.js';

let mongod;
let server;
let ioServer;
let baseUrl;
const destroyedPublicIds = [];

function parseSetCookies(res) {
  if (typeof res.headers.getSetCookie === 'function') {
    return res.headers.getSetCookie();
  }
  const single = res.headers.get('set-cookie');
  return single ? [single] : [];
}

function extractCookiePair(setCookies, name = AUTH_COOKIE_NAME) {
  const match = setCookies.find((entry) => entry.startsWith(`${name}=`));
  if (!match) return '';
  return match.split(';')[0];
}

async function request(path, { method = 'GET', body, cookie, headers: extraHeaders } = {}) {
  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
  if (cookie) headers.Cookie = cookie;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  const setCookies = parseSetCookies(res);
  return {
    status: res.status,
    data,
    headers: res.headers,
    setCookies,
    cookiePair: extractCookiePair(setCookies),
  };
}

async function loginAs(email, password = 'Password123!') {
  return request('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

describe('PulseWorks-AI MongoDB API (HttpOnly Cookie Auth + RBAC)', () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    await seedDatabase({ reset: true });

    let uploadCounter = 0;
    app.locals.cloudinary = {
      uploader: {
        upload_stream(options, cb) {
          const chunks = [];
          return {
            end(chunk) {
              if (chunk) chunks.push(chunk);
              uploadCounter += 1;
              const resourceType = options.resource_type || 'image';
              const publicId = options.public_id
                ? `${options.folder}/${options.public_id}`
                : `pulseworks-ai/avatars/test-avatar-${uploadCounter}`;
              cb(null, {
                public_id: publicId,
                resource_type: resourceType,
                secure_url: `https://res.cloudinary.com/demo/${resourceType}/upload/${publicId}`,
              });
            },
          };
        },
        async destroy(publicId) {
          destroyedPublicIds.push(publicId);
          return { result: 'ok' };
        },
      },
    };

    server = http.createServer(app);
    ioServer = initSocketIO(server, app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    delete app.locals.cloudinary;
    ioServer?.close();
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await mongod.stop();
  });

  it('includes Helmet security headers, credentialed CORS headers, and MongoDB health', async () => {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('x-content-type-options'));
    assert.equal(res.headers.get('access-control-allow-credentials'), 'true');
    assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    const data = await res.json();
    assert.equal(data.database, 'connected');

    const vercelRes = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'https://pulsework-snowy.vercel.app' },
    });
    assert.equal(vercelRes.status, 200);
    assert.equal(vercelRes.headers.get('access-control-allow-credentials'), 'true');
    assert.equal(
      vercelRes.headers.get('access-control-allow-origin'),
      'https://pulsework-snowy.vercel.app'
    );
  });

  it('stores JWT securely in HttpOnly cookies, enforces valid/invalid/missing cookies, and clears on logout', async () => {
    // Missing cookie -> 401 across protected endpoints
    assert.equal((await request('/api/auth/me')).status, 401);
    assert.equal((await request('/api/tasks')).status, 401);
    assert.equal((await request('/api/users')).status, 401);

    // Invalid credentials -> 401 and no cookie
    const badLogin = await loginAs('priya@pulseworks.ai', 'WrongPassword!');
    assert.equal(badLogin.status, 401);
    assert.equal(badLogin.setCookies.length, 0);

    // Invalid/tampered cookie -> 401
    const invalidCookieMe = await request('/api/auth/me', {
      cookie: `${AUTH_COOKIE_NAME}=not.a.valid.jwt`,
    });
    assert.equal(invalidCookieMe.status, 401);

    // Reject unsupported role on registration
    const invalidRoleReg = await request('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Bad Role',
        email: 'bad-role@pulseworks.ai',
        password: 'Password123!',
        role: 'Superuser',
      },
    });
    assert.equal(invalidRoleReg.status, 400);

    // Register public user -> defaults to Employee when omitted, or accepts explicit Admin/Manager role
    const reg = await request('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Taylor Brooks',
        email: 'taylor@pulseworks.ai',
        password: 'Password123!',
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.data.user.role, 'Employee');
    assert.equal(reg.data.user.password, undefined);
    assert.equal(reg.data.token, undefined);

    const adminReg = await request('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Riley Admin',
        email: 'riley-admin@pulseworks.ai',
        password: 'Password123!',
        role: 'Admin',
      },
    });
    assert.equal(adminReg.status, 201);
    assert.equal(adminReg.data.user.role, 'Admin');

    const regSetCookie = reg.setCookies.find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`));
    assert.ok(regSetCookie);
    assert.match(regSetCookie, /HttpOnly/i);
    assert.match(regSetCookie, /Path=\//i);
    assert.match(regSetCookie, /SameSite=Lax/i);

    // Simulate non-HttpOnly JS inspection: HttpOnly cookie cannot appear in client-exposed JSON or JS cookie string
    assert.equal(Boolean(reg.data.token), false);

    // Valid cookie works on /api/auth/me
    const meAfterRegister = await request('/api/auth/me', { cookie: reg.cookiePair });
    assert.equal(meAfterRegister.status, 200);
    assert.equal(meAfterRegister.data.user.email, 'taylor@pulseworks.ai');

    // Login specifying mismatched role returns 403 and sets no cookie
    const mismatchLogin = await request('/api/auth/login', {
      method: 'POST',
      body: {
        email: 'taylor@pulseworks.ai',
        password: 'Password123!',
        role: 'Admin',
      },
    });
    assert.equal(mismatchLogin.status, 403);
    assert.equal(mismatchLogin.setCookies.length, 0);

    // Login specifying matching role sets fresh HttpOnly cookie
    const login = await request('/api/auth/login', {
      method: 'POST',
      body: {
        email: 'taylor@pulseworks.ai',
        password: 'Password123!',
        role: 'Employee',
      },
    });
    assert.equal(login.status, 200);
    assert.equal(login.data.token, undefined);
    const loginSetCookie = login.setCookies.find((c) => c.startsWith(`${AUTH_COOKIE_NAME}=`));
    assert.ok(loginSetCookie);
    assert.match(loginSetCookie, /HttpOnly/i);
    assert.match(loginSetCookie, /Max-Age=604800/i);

    // Logout clears cookie cleanly
    const logoutRes = await request('/api/auth/logout', {
      method: 'POST',
      cookie: login.cookiePair,
    });
    assert.equal(logoutRes.status, 200);
    const clearedSetCookie = logoutRes.setCookies.find((c) =>
      c.startsWith(`${AUTH_COOKIE_NAME}=`)
    );
    assert.ok(clearedSetCookie);
    assert.match(clearedSetCookie, /HttpOnly/i);
    assert.match(clearedSetCookie, /Expires=Thu, 01 Jan 1970|Max-Age=0/i);

    // Without cookie after logout -> 401
    assert.equal((await request('/api/auth/me')).status, 401);
  });

  it('locks an account for 15 minutes after three failed passwords and resets after successful login', async () => {
    const email = 'login-lockout@pulseworks.ai';
    const registration = await request('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Login Lockout',
        email,
        password: 'Password123!',
      },
    });
    assert.equal(registration.status, 201);

    const firstFailure = await loginAs(email, 'WrongPassword!');
    assert.equal(firstFailure.status, 401, JSON.stringify(firstFailure.data));
    assert.equal((await loginAs(email, 'WrongPassword!')).status, 401);

    const thirdFailure = await loginAs(email, 'WrongPassword!');
    assert.equal(thirdFailure.status, 423);
    assert.match(thirdFailure.data.message, /temporarily locked/i);
    assert.equal((await loginAs(email, 'Password123!')).status, 423);

    await User.updateOne(
      { email },
      { $set: { lockUntil: new Date(Date.now() - 1000) } }
    );
    assert.equal((await loginAs(email, 'Password123!')).status, 200);

    assert.equal((await loginAs(email, 'WrongPassword!')).status, 401);
    assert.equal((await loginAs(email, 'WrongPassword!')).status, 401);
    assert.equal((await loginAs(email, 'WrongPassword!')).status, 423);
  });

  it('enforces RBAC across Admin, Manager, and Employee roles on /api/users and /api/tasks', async () => {
    const adminAuth = await loginAs('priya@pulseworks.ai');
    const managerAuth = await loginAs('alex@pulseworks.ai');
    const mayaAuth = await loginAs('maya@pulseworks.ai');
    const jordanAuth = await loginAs('jordan@pulseworks.ai');

    assert.equal(adminAuth.status, 200);
    assert.equal(adminAuth.data.user.role, 'Admin');
    assert.equal(managerAuth.status, 200);
    assert.equal(managerAuth.data.user.role, 'Manager');
    assert.equal(mayaAuth.status, 200);
    assert.equal(mayaAuth.data.user.role, 'Employee');

    const adminCookie = adminAuth.cookiePair;
    const managerCookie = managerAuth.cookiePair;
    const mayaCookie = mayaAuth.cookiePair;
    const jordanCookie = jordanAuth.cookiePair;

    // GET /api/users -> Admin only (Manager and Employee receive 403 Forbidden)
    const adminUsers = await request('/api/users', { cookie: adminCookie });
    assert.equal(adminUsers.status, 200);
    assert.ok(adminUsers.data.length >= 5);
    assert.equal(adminUsers.data[0].password, undefined);

    assert.equal((await request('/api/users', { cookie: managerCookie })).status, 403);
    assert.equal((await request('/api/users', { cookie: mayaCookie })).status, 403);

    // Manager can inspect Employee details via /api/users/employees & /api/users/:id, but not Admin user details
    const mgrEmployees = await request('/api/users/employees', { cookie: managerCookie });
    assert.equal(mgrEmployees.status, 200);
    assert.ok(mgrEmployees.data.every((u) => u.role === 'Employee'));
    assert.equal((await request('/api/users/employees', { cookie: mayaCookie })).status, 403);

    const mayaUserByMgr = await request(`/api/users/${mayaAuth.data.user.id}`, {
      cookie: managerCookie,
    });
    assert.equal(mayaUserByMgr.status, 200);
    assert.equal(mayaUserByMgr.data.email, 'maya@pulseworks.ai');

    const adminUserByMgr = await request(`/api/users/${adminAuth.data.user.id}`, {
      cookie: managerCookie,
    });
    assert.equal(adminUserByMgr.status, 403);

    // POST /api/tasks -> Admin & Manager allowed; Employee forbidden (403); NoSQL $where stripped
    const empCreate = await request('/api/tasks', {
      method: 'POST',
      cookie: mayaCookie,
      body: {
        title: 'Unauthorized employee task',
        description: 'Should be blocked by RBAC',
        assignedEmployee: 'Maya Chen',
        priority: 'Low',
        dueDate: '2026-12-20',
      },
    });
    assert.equal(empCreate.status, 403);

    const adminPrivateTask = await request('/api/tasks', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        title: 'Admin Governance Task',
        description: 'Assigned specifically to Jordan Lee without managerId',
        assignedEmployee: 'Jordan Lee',
        priority: 'High',
        dueDate: '2026-12-22',
        status: 'Pending',
        $where: 'malicious()',
      },
    });
    assert.equal(adminPrivateTask.status, 201);
    assert.equal(adminPrivateTask.data.completed, false);

    const mgrCreatedTask = await request('/api/tasks', {
      method: 'POST',
      cookie: managerCookie,
      body: {
        title: 'Manager Assigned Task for Maya',
        description: 'Prepare Q4 security report',
        assignedEmployee: 'Maya Chen',
        priority: 'Medium',
        dueDate: '2026-12-24',
        status: 'Pending',
      },
    });
    assert.equal(mgrCreatedTask.status, 201);
    assert.equal(String(mgrCreatedTask.data.managerId), String(managerAuth.data.user.id));

    // Role-filtered GET /api/tasks
    const adminTasks = await request('/api/tasks', { cookie: adminCookie });
    assert.equal(adminTasks.status, 200);
    assert.ok(adminTasks.data.some((t) => t.id === adminPrivateTask.data.id));
    assert.ok(adminTasks.data.some((t) => t.id === mgrCreatedTask.data.id));

    const managerTasks = await request('/api/tasks', { cookie: managerCookie });
    assert.equal(managerTasks.status, 200);
    assert.ok(managerTasks.data.some((t) => t.id === mgrCreatedTask.data.id));
    assert.equal(
      managerTasks.data.some((t) => t.id === adminPrivateTask.data.id),
      false
    );

    const mayaTasks = await request('/api/tasks', { cookie: mayaCookie });
    assert.equal(mayaTasks.status, 200);
    assert.ok(mayaTasks.data.some((t) => t.id === mgrCreatedTask.data.id));
    assert.equal(
      mayaTasks.data.some((t) => t.id === adminPrivateTask.data.id),
      false
    );

    const jordanTasks = await request('/api/tasks', { cookie: jordanCookie });
    assert.equal(jordanTasks.status, 200);
    assert.ok(jordanTasks.data.some((t) => t.id === adminPrivateTask.data.id));
    assert.equal(
      jordanTasks.data.some((t) => t.id === mgrCreatedTask.data.id),
      false
    );

    // Duplicate display name must NOT leak assignedTo tasks to another employee with same name
    const duplicateMayaReg = await request('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Maya Chen',
        email: 'maya-duplicate@pulseworks.ai',
        password: 'Password123!',
        role: 'Employee',
      },
    });
    assert.equal(duplicateMayaReg.status, 201);
    const duplicateMayaTasks = await request('/api/tasks', {
      cookie: duplicateMayaReg.cookiePair,
    });
    assert.equal(duplicateMayaTasks.status, 200);
    assert.equal(
      duplicateMayaTasks.data.some((t) => t.id === mgrCreatedTask.data.id),
      false
    );
    await request(`/api/users/${duplicateMayaReg.data.user.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });

    // Direct access and updates: Manager cannot read/edit Admin-private task
    assert.equal(
      (await request(`/api/tasks/${adminPrivateTask.data.id}`, { cookie: managerCookie })).status,
      403
    );
    assert.equal(
      (
        await request(`/api/tasks/${adminPrivateTask.data.id}`, {
          method: 'PUT',
          cookie: managerCookie,
          body: { status: 'In Progress' },
        })
      ).status,
      403
    );

    // Manager CAN update their own created task
    const mgrUpdate = await request(`/api/tasks/${mgrCreatedTask.data.id}`, {
      method: 'PUT',
      cookie: managerCookie,
      body: { status: 'In Progress', priority: 'High' },
    });
    assert.equal(mgrUpdate.status, 200);
    assert.equal(mgrUpdate.data.status, 'In Progress');

    // Employee Maya cannot view/update Jordan's task, nor reassign her own task
    assert.equal(
      (await request(`/api/tasks/${adminPrivateTask.data.id}`, { cookie: mayaCookie })).status,
      403
    );
    assert.equal(
      (
        await request(`/api/tasks/${adminPrivateTask.data.id}`, {
          method: 'PUT',
          cookie: mayaCookie,
          body: { status: 'Completed' },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await request(`/api/tasks/${mgrCreatedTask.data.id}`, {
          method: 'PUT',
          cookie: mayaCookie,
          body: { assignedEmployee: 'Jordan Lee' },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await request(`/api/tasks/${mgrCreatedTask.data.id}`, {
          method: 'PUT',
          cookie: mayaCookie,
          body: { title: 'Tampered Title' },
        })
      ).status,
      403
    );

    // Employee Maya CAN step task progress: Not Started -> Started -> Pending -> Processing -> Completed
    for (const nextStatus of ['Not Started', 'Started', 'Pending', 'Processing']) {
      const stageUpdate = await request(`/api/tasks/${mgrCreatedTask.data.id}`, {
        method: 'PATCH',
        cookie: mayaCookie,
        body: { status: nextStatus },
      });
      assert.equal(stageUpdate.status, 200);
      assert.equal(stageUpdate.data.status, nextStatus);
      assert.equal(stageUpdate.data.completed, false);
    }

    // Employee Maya CAN complete her permitted task and attach/replace/delete her task report
    const mayaComplete = await request(`/api/tasks/${mgrCreatedTask.data.id}`, {
      method: 'PUT',
      cookie: mayaCookie,
      body: { status: 'Completed' },
    });
    assert.equal(mayaComplete.status, 200);
    assert.equal(mayaComplete.data.status, 'Completed');
    assert.equal(mayaComplete.data.completed, true);

    // Jordan cannot attach a report to Maya's task (403)
    const unauthorizedReportForm = new FormData();
    unauthorizedReportForm.append(
      'file',
      new Blob(['report'], { type: 'application/pdf' }),
      'hack.pdf'
    );
    const jordanReportRes = await fetch(
      `${baseUrl}/api/tasks/${mgrCreatedTask.data.id}/report`,
      {
        method: 'POST',
        headers: { Cookie: jordanCookie },
        body: unauthorizedReportForm,
      }
    );
    assert.equal(jordanReportRes.status, 403);

    // Maya uploads PDF report, replaces with JPG, then detaches report
    const reportForm = new FormData();
    reportForm.append(
      'file',
      new Blob(['report-pdf-content'], { type: 'application/pdf' }),
      'completion-report.pdf'
    );
    const reportRes = await fetch(`${baseUrl}/api/tasks/${mgrCreatedTask.data.id}/report`, {
      method: 'POST',
      headers: { Cookie: mayaCookie },
      body: reportForm,
    });
    const reportJson = await reportRes.json();
    assert.equal(reportRes.status, 200);
    assert.equal(reportJson.task.reportFile.originalName, 'completion-report.pdf');
    assert.equal(reportJson.task.reportFile.resourceType, 'raw');
    const pdfPublicId = reportJson.task.reportFile.publicId;

    const jpgForm = new FormData();
    jpgForm.append(
      'file',
      new Blob(['fake-jpg-bytes'], { type: 'image/jpeg' }),
      'completion-proof.jpg'
    );
    const replaceRes = await fetch(`${baseUrl}/api/tasks/${mgrCreatedTask.data.id}/report`, {
      method: 'POST',
      headers: { Cookie: mayaCookie },
      body: jpgForm,
    });
    const replaceJson = await replaceRes.json();
    assert.equal(replaceRes.status, 200);
    assert.ok(destroyedPublicIds.includes(pdfPublicId));
    const jpgPublicId = replaceJson.task.reportFile.publicId;

    const deletedReport = await request(`/api/tasks/${mgrCreatedTask.data.id}/report`, {
      method: 'DELETE',
      cookie: mayaCookie,
    });
    assert.equal(deletedReport.status, 200);
    assert.equal(deletedReport.data.task.reportFile, null);
    assert.ok(destroyedPublicIds.includes(jpgPublicId));

    // DELETE /api/tasks/:id -> Admin only (Manager & Employee receive 403)
    assert.equal(
      (
        await request(`/api/tasks/${mgrCreatedTask.data.id}`, {
          method: 'DELETE',
          cookie: mayaCookie,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await request(`/api/tasks/${mgrCreatedTask.data.id}`, {
          method: 'DELETE',
          cookie: managerCookie,
        })
      ).status,
      403
    );

    // Attach PNG report cleanly, then delete via Admin and confirm cascade asset cleanup
    const pngForm = new FormData();
    pngForm.append(
      'file',
      new Blob(['fake-png-bytes'], { type: 'image/png' }),
      'final-proof.png'
    );
    const pngRes = await fetch(`${baseUrl}/api/tasks/${mgrCreatedTask.data.id}/report`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
      body: pngForm,
    });
    const pngJson = await pngRes.json();
    assert.equal(pngRes.status, 200);

    const adminDelete = await request(`/api/tasks/${mgrCreatedTask.data.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(adminDelete.status, 200);
    assert.ok(destroyedPublicIds.includes(pngJson.task.reportFile.publicId));

    assert.equal(
      (
        await request(`/api/tasks/${adminPrivateTask.data.id}`, {
          method: 'DELETE',
          cookie: adminCookie,
        })
      ).status,
      200
    );
  });

  it('performs Admin-only User CRUD (/api/users) with Admin/Manager/Employee roles', async () => {
    const adminCookie = (await loginAs('priya@pulseworks.ai')).cookiePair;
    const managerCookie = (await loginAs('alex@pulseworks.ai')).cookiePair;

    const badRole = await request('/api/users', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        fullName: 'Bad Role User',
        email: 'badrole@pulseworks.ai',
        password: 'Password123!',
        role: 'Superuser',
      },
    });
    assert.equal(badRole.status, 400);

    const created = await request('/api/users', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        fullName: 'Casey Morgan',
        email: 'casey@pulseworks.ai',
        password: 'Password123!',
        role: 'Manager',
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.role, 'Manager');
    assert.equal(created.data.password, undefined);

    assert.equal(
      (
        await request(`/api/users/${created.data.id}`, {
          method: 'DELETE',
          cookie: managerCookie,
        })
      ).status,
      403
    );

    const updated = await request(`/api/users/${created.data.id}`, {
      method: 'PUT',
      cookie: adminCookie,
      body: { fullName: 'Casey R. Morgan', role: 'Employee' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.fullName, 'Casey R. Morgan');
    assert.equal(updated.data.role, 'Employee');

    const removed = await request(`/api/users/${created.data.id}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(removed.status, 200);
  });

  it('returns an actionable error when Cloudinary rejects a task report upload signature', async () => {
    const adminCookie = (await loginAs('priya@pulseworks.ai')).cookiePair;
    const created = await request('/api/tasks', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        title: 'Signature error test',
        description: 'Exercise Cloudinary signature error handling',
        assignedEmployee: 'Alex Rivera',
        priority: 'Low',
        dueDate: '2026-12-20',
      },
    });

    const originalUploadStream = app.locals.cloudinary.uploader.upload_stream;
    app.locals.cloudinary.uploader.upload_stream = (_options, callback) => ({
      end() {
        callback(new Error('Invalid Signature'));
      },
    });

    try {
      const formData = new FormData();
      formData.append(
        'file',
        new Blob(['report-pdf-content'], { type: 'application/pdf' }),
        'completion-report.pdf'
      );
      const response = await fetch(`${baseUrl}/api/tasks/${created.data.id}/report`, {
        method: 'POST',
        headers: { Cookie: adminCookie },
        body: formData,
      });

      assert.equal(response.status, 502);
      assert.match((await response.json()).message, /same Cloudinary account/);
    } finally {
      app.locals.cloudinary.uploader.upload_stream = originalUploadStream;
      await request(`/api/tasks/${created.data.id}`, {
        method: 'DELETE',
        cookie: adminCookie,
      });
    }
  });

  it('sanitizes and rate limits Gemini task summaries', async () => {
    const originalGeminiClient = app.locals.geminiClient;
    const originalApiKey = process.env.GEMINI_API_KEY;
    const originalModel = process.env.GEMINI_MODEL;
    const receivedRequests = [];

    app.locals.geminiClient = {
      models: {
        async generateContent(requestOptions) {
          receivedRequests.push(requestOptions);
          return { text: 'A concise task summary.' };
        },
      },
    };
    process.env.GEMINI_API_KEY = 'test-key';
    process.env.GEMINI_MODEL = 'gemini-2.5-flash';

    try {
      const empty = await request('/api/ai', {
        method: 'POST',
        body: { prompt: '   ' },
      });
      assert.equal(empty.status, 400);

      const summarized = await request('/api/ai', {
        method: 'POST',
        body: { prompt: '  Plan\u0000 deploy\r\n  release.  ' },
      });
      assert.equal(summarized.status, 200);
      assert.deepEqual(summarized.data, {
        success: true,
        response: 'A concise task summary.',
      });
      assert.equal(receivedRequests[0].model, 'gemini-2.5-flash');
      assert.ok(receivedRequests[0].contents.includes('Plan deploy\r\n  release.'));
      assert.equal(receivedRequests[0].contents.includes('\u0000'), false);

      const tooLong = await request('/api/ai', {
        method: 'POST',
        body: { prompt: 'x'.repeat(5001) },
      });
      assert.equal(tooLong.status, 413);

      for (let count = 0; count < 2; count += 1) {
        const withinLimit = await request('/api/ai', {
          method: 'POST',
          body: { prompt: 'Summarize this task.' },
        });
        assert.equal(withinLimit.status, 200);
      }

      const rateLimited = await request('/api/ai', {
        method: 'POST',
        body: { prompt: 'One request too many.' },
      });
      assert.equal(rateLimited.status, 429);
      assert.match(rateLimited.data.message, /Too many AI requests/);
      assert.equal(receivedRequests.length, 3);
    } finally {
      if (originalGeminiClient === undefined) {
        delete app.locals.geminiClient;
      } else {
        app.locals.geminiClient = originalGeminiClient;
      }
      if (originalApiKey === undefined) {
        delete process.env.GEMINI_API_KEY;
      } else {
        process.env.GEMINI_API_KEY = originalApiKey;
      }
      if (originalModel === undefined) {
        delete process.env.GEMINI_MODEL;
      } else {
        process.env.GEMINI_MODEL = originalModel;
      }
    }
  });

  it('uploads supported files on authenticated /api/uploads and enforces Cloudinary profile avatar rules via cookies', async () => {
    const mayaCookie = (await loginAs('maya@pulseworks.ai')).cookiePair;

    const unauthUpload = await fetch(`${baseUrl}/api/uploads`, { method: 'POST' });
    assert.equal(unauthUpload.status, 401);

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
        headers: { Cookie: mayaCookie },
        body: formData,
      });
      const uploadData = await uploaded.json();

      assert.equal(uploaded.status, 201);
      assert.equal(uploadData.file.originalName, supportedFile.name);

      try {
        const downloaded = await fetch(`${baseUrl}${uploadData.file.url}`);
        assert.equal(downloaded.status, 200);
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
    const rejectedUpload = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { Cookie: mayaCookie },
      body: invalidFormData,
    });
    assert.equal(rejectedUpload.status, 400);

    // Profile image validation + upload/replace/delete authenticated by HttpOnly cookie
    const tooLargeData = new FormData();
    tooLargeData.append(
      'image',
      new Blob([new Uint8Array(2 * 1024 * 1024 + 10)], { type: 'image/png' }),
      'big.png'
    );
    const tooLargeRes = await fetch(`${baseUrl}/api/auth/profile/image`, {
      method: 'POST',
      headers: { Cookie: mayaCookie },
      body: tooLargeData,
    });
    assert.equal(tooLargeRes.status, 413);

    const invalidAvatar = new FormData();
    invalidAvatar.append(
      'image',
      new Blob(['pdf'], { type: 'application/pdf' }),
      'doc.pdf'
    );
    const invalidRes = await fetch(`${baseUrl}/api/auth/profile/image`, {
      method: 'POST',
      headers: { Cookie: mayaCookie },
      body: invalidAvatar,
    });
    assert.equal(invalidRes.status, 400);

    const firstAvatar = new FormData();
    firstAvatar.append(
      'image',
      new Blob(['webp-bytes'], { type: 'image/webp' }),
      'avatar.webp'
    );
    const firstUpload = await fetch(`${baseUrl}/api/auth/profile/image`, {
      method: 'POST',
      headers: { Cookie: mayaCookie },
      body: firstAvatar,
    });
    const firstJson = await firstUpload.json();
    assert.equal(firstUpload.status, 200);
    assert.ok(firstJson.profileImage.secure_url.includes('cloudinary.com'));
    const firstPublicId = firstJson.profileImage.public_id;

    const secondAvatar = new FormData();
    secondAvatar.append(
      'image',
      new Blob(['png-bytes'], { type: 'image/png' }),
      'avatar2.png'
    );
    const secondUpload = await fetch(`${baseUrl}/api/auth/profile/image`, {
      method: 'POST',
      headers: { Cookie: mayaCookie },
      body: secondAvatar,
    });
    const secondJson = await secondUpload.json();
    assert.equal(secondUpload.status, 200);
    assert.ok(destroyedPublicIds.includes(firstPublicId));

    const deletedAvatar = await request('/api/auth/profile/image', {
      method: 'DELETE',
      cookie: mayaCookie,
    });
    assert.equal(deletedAvatar.status, 200);
    assert.equal(deletedAvatar.data.user.profileImage.secure_url, '');
    assert.ok(destroyedPublicIds.includes(secondJson.profileImage.public_id));
  });

  it('authenticates Socket.IO via HttpOnly cookies and broadcasts deduplicated Admin, Team, Project, Task, and Comment notifications', async () => {
    // Reject unauthenticated Socket.IO connection
    await assert.rejects(
      new Promise((resolve, reject) => {
        const unauthSocket = createSocketClient(baseUrl, {
          transports: ['websocket'],
          reconnection: false,
        });
        unauthSocket.on('connect', () => {
          unauthSocket.disconnect();
          resolve('connected');
        });
        unauthSocket.on('connect_error', (err) => {
          unauthSocket.disconnect();
          reject(err);
        });
      }),
      /Unauthorized/i
    );

    const admin1Auth = await loginAs('priya@pulseworks.ai');
    const admin2Auth = await loginAs('riley-admin@pulseworks.ai');
    const managerAuth = await loginAs('alex@pulseworks.ai');
    const mayaAuth = await loginAs('maya@pulseworks.ai');
    const jordanAuth = await loginAs('jordan@pulseworks.ai');

    const connectAuthedSocket = (cookie) =>
      new Promise((resolve, reject) => {
        const socket = createSocketClient(baseUrl, {
          transports: ['websocket'],
          reconnection: false,
          extraHeaders: { Cookie: cookie },
        });
        const notifications = [];
        const activities = [];
        socket.on('notification:new', (item) => notifications.push(item));
        socket.on('activity:new', (item) => activities.push(item));
        socket.once('socket:ready', () =>
          resolve({ socket, notifications, activities })
        );
        socket.once('connect_error', (err) => {
          socket.disconnect();
          reject(err);
        });
      });

    const waitForCondition = async (check, timeoutMs = 3000) => {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        if (check()) return;
        await new Promise((r) => setTimeout(r, 25));
      }
      throw new Error('Timed out waiting for Socket.IO event');
    };

    const admin1 = await connectAuthedSocket(admin1Auth.cookiePair);
    const admin2 = await connectAuthedSocket(admin2Auth.cookiePair);
    const manager = await connectAuthedSocket(managerAuth.cookiePair);
    const maya = await connectAuthedSocket(mayaAuth.cookiePair);
    const jordan = await connectAuthedSocket(jordanAuth.cookiePair);

    try {
      // 1. Admin activity: create, deactivate, activate user notifies other Admins only
      const targetUserRes = await request('/api/users', {
        method: 'POST',
        cookie: admin1Auth.cookiePair,
        body: {
          fullName: 'Socket User',
          email: 'socketuser@pulseworks.ai',
          password: 'Password123!',
          role: 'Employee',
        },
      });
      assert.equal(targetUserRes.status, 201);
      const targetUserId = targetUserRes.data.id;

      await waitForCondition(() =>
        admin2.notifications.some((n) => n.type === 'admin.user_created')
      );
      assert.equal(
        admin1.notifications.some((n) => n.type === 'admin.user_created'),
        false
      );
      assert.equal(
        maya.notifications.some((n) => n.type === 'admin.user_created'),
        false
      );

      const targetUserLogin = await loginAs('socketuser@pulseworks.ai');
      assert.equal(targetUserLogin.status, 200);
      const targetSocket = await connectAuthedSocket(targetUserLogin.cookiePair);

      // Deactivating disconnects target user socket & notifies other Admins
      const deactRes = await request(`/api/users/${targetUserId}/status`, {
        method: 'PATCH',
        cookie: admin1Auth.cookiePair,
        body: { isActive: false },
      });
      assert.equal(deactRes.status, 200);
      assert.equal(deactRes.data.isActive, false);

      await waitForCondition(() => !targetSocket.socket.connected);
      await waitForCondition(() =>
        admin2.notifications.some((n) => n.type === 'admin.user_deactivated')
      );

      assert.equal((await loginAs('socketuser@pulseworks.ai')).status, 403);

      const reactRes = await request(`/api/users/${targetUserId}/status`, {
        method: 'PATCH',
        cookie: admin1Auth.cookiePair,
        body: { isActive: true },
      });
      assert.equal(reactRes.status, 200);
      await waitForCondition(() =>
        admin2.notifications.some((n) => n.type === 'admin.user_activated')
      );

      // 2. Team activity: create team, add Maya, update team, remove Maya
      const teamRes = await request('/api/teams', {
        method: 'POST',
        cookie: managerAuth.cookiePair,
        body: {
          name: 'Realtime Core',
          description: 'Socket.IO feature team',
        },
      });
      assert.equal(teamRes.status, 201);
      const teamId = teamRes.data.id;

      const addMemberRes = await request(`/api/teams/${teamId}/members`, {
        method: 'POST',
        cookie: managerAuth.cookiePair,
        body: { userId: mayaAuth.data.user.id },
      });
      assert.equal(addMemberRes.status, 200);
      await waitForCondition(() =>
        maya.notifications.some((n) => n.type === 'team.member_added')
      );

      const updTeamRes = await request(`/api/teams/${teamId}`, {
        method: 'PUT',
        cookie: managerAuth.cookiePair,
        body: { description: 'Updated realtime core description' },
      });
      assert.equal(updTeamRes.status, 200);
      await waitForCondition(() =>
        maya.notifications.some((n) => n.type === 'team.updated')
      );

      // 3. Project activity: create project tied to team + change status
      const projRes = await request('/api/projects', {
        method: 'POST',
        cookie: managerAuth.cookiePair,
        body: {
          name: 'Realtime Rollout',
          team: teamId,
          status: 'Planning',
        },
      });
      assert.equal(projRes.status, 201);
      await waitForCondition(() =>
        maya.notifications.some((n) => n.type === 'project.created')
      );

      const projStatusRes = await request(`/api/projects/${projRes.data.id}`, {
        method: 'PUT',
        cookie: managerAuth.cookiePair,
        body: { status: 'Active' },
      });
      assert.equal(projStatusRes.status, 200);
      await waitForCondition(() =>
        maya.notifications.some((n) => n.type === 'project.status_changed')
      );

      // 4. Task & Comment activity: create/assign, change priority/dueDate/status, comment
      const taskRes = await request('/api/tasks', {
        method: 'POST',
        cookie: managerAuth.cookiePair,
        body: {
          title: 'Verify Socket.IO alerts',
          description: 'Test targeted rooms and notifications',
          assignedEmployee: 'Maya Chen',
          assignedTo: mayaAuth.data.user.id,
          team: teamId,
          project: projRes.data.id,
          priority: 'Medium',
          dueDate: '2026-12-28',
          status: 'Not Started',
        },
      });
      assert.equal(taskRes.status, 201);
      const taskId = taskRes.data.id;

      await waitForCondition(() =>
        maya.notifications.some(
          (n) => n.type === 'task.assigned' && n.targetTask === taskId
        )
      );
      assert.equal(
        jordan.notifications.some((n) => n.targetTask === taskId),
        false
      );

      const prioRes = await request(`/api/tasks/${taskId}`, {
        method: 'PUT',
        cookie: managerAuth.cookiePair,
        body: { priority: 'High', dueDate: '2026-12-30' },
      });
      assert.equal(prioRes.status, 200);
      await waitForCondition(
        () =>
          maya.notifications.some(
            (n) => n.type === 'task.priority_changed' && n.targetTask === taskId
          ) &&
          maya.notifications.some(
            (n) => n.type === 'task.due_date_changed' && n.targetTask === taskId
          )
      );

      // Maya updates progress & adds comment -> Manager notified live
      const empStatusRes = await request(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        cookie: mayaAuth.cookiePair,
        body: { status: 'Processing' },
      });
      assert.equal(empStatusRes.status, 200);
      await waitForCondition(() =>
        manager.notifications.some(
          (n) => n.type === 'task.status_changed' && n.targetTask === taskId
        )
      );

      const commentRes = await request(`/api/tasks/${taskId}/comments`, {
        method: 'POST',
        cookie: mayaAuth.cookiePair,
        body: { text: 'Socket.IO room delivery verified.' },
      });
      assert.equal(commentRes.status, 201);
      assert.equal(commentRes.data.task.comments.length, 1);
      await waitForCondition(() =>
        manager.notifications.some(
          (n) => n.type === 'task.comment_added' && n.targetTask === taskId
        )
      );

      // Remove Maya from team -> Maya notified
      const rmMemberRes = await request(
        `/api/teams/${teamId}/members/${mayaAuth.data.user.id}`,
        {
          method: 'DELETE',
          cookie: managerAuth.cookiePair,
        }
      );
      assert.equal(rmMemberRes.status, 200);
      await waitForCondition(() =>
        maya.notifications.some((n) => n.type === 'team.member_removed')
      );

      // Verify deduplication: zero duplicate notification IDs on Maya or Admin2
      const mayaIds = maya.notifications.map((n) => n.id);
      assert.equal(mayaIds.length, new Set(mayaIds).size);
      const admin2Ids = admin2.notifications.map((n) => n.id);
      assert.equal(admin2Ids.length, new Set(admin2Ids).size);

      // 5. Activity & Notification REST APIs + Read tracking
      const actsRes = await request('/api/activities', { cookie: admin1Auth.cookiePair });
      assert.equal(actsRes.status, 200);
      assert.ok(actsRes.data.activities.length >= 8);

      const mayaNotifRes = await request('/api/activities/notifications', {
        cookie: mayaAuth.cookiePair,
      });
      assert.equal(mayaNotifRes.status, 200);
      assert.ok(mayaNotifRes.data.unreadCount >= 1);

      const firstNotifId = mayaNotifRes.data.notifications[0].id;
      const markOne = await request(
        `/api/activities/notifications/${firstNotifId}/read`,
        {
          method: 'PATCH',
          cookie: mayaAuth.cookiePair,
        }
      );
      assert.equal(markOne.status, 200);
      assert.equal(markOne.data.notification.read, true);

      const markAll = await request('/api/activities/notifications/read-all', {
        method: 'PATCH',
        cookie: mayaAuth.cookiePair,
      });
      assert.equal(markAll.status, 200);
      assert.equal(markAll.data.unreadCount, 0);

      // Clean up test user & task
      await request(`/api/tasks/${taskId}`, {
        method: 'DELETE',
        cookie: admin1Auth.cookiePair,
      });
      await request(`/api/users/${targetUserId}`, {
        method: 'DELETE',
        cookie: admin1Auth.cookiePair,
      });
      await request(`/api/users/${admin2Auth.data.user.id}`, {
        method: 'DELETE',
        cookie: admin1Auth.cookiePair,
      });
    } finally {
      for (const client of [admin1, admin2, manager, maya, jordan]) {
        client.socket.disconnect();
      }
    }
  });

  it('supports Task 15 user search/role/active filters, pagination, and rate-limit headers', async () => {
    const adminAuth = await loginAs('priya@pulseworks.ai');
    assert.equal(adminAuth.status, 200);
    const adminCookie = adminAuth.cookiePair;

    // Rate-limit headers present on sensitive admin/auth endpoints
    const rlFetch = await fetch(`${baseUrl}/api/users?paginated=true&page=1&limit=2`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(rlFetch.status, 200);
    assert.ok(rlFetch.headers.get('ratelimit') || rlFetch.headers.get('ratelimit-limit'));
    const page1 = await rlFetch.json();
    assert.equal(page1.page, 1);
    assert.equal(page1.limit, 2);
    assert.ok(Array.isArray(page1.users));
    assert.equal(page1.users.length, 2);
    assert.ok(page1.total >= 5);
    assert.ok(page1.totalPages >= 3);

    // Search + Role filter
    const searchRes = await request(
      '/api/users?paginated=true&search=maya&role=Employee&isActive=true',
      { cookie: adminCookie }
    );
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.data.users.some((u) => u.email === 'maya@pulseworks.ai'));
    assert.ok(searchRes.data.users.every((u) => u.role === 'Employee'));
  });

  it('enforces Task 15 team duplicate rejection (409), project timelines & progress tracking, task filters/In Review, and dashboard summary', async () => {
    const adminAuth = await loginAs('priya@pulseworks.ai');
    const managerAuth = await loginAs('alex@pulseworks.ai');
    const mayaAuth = await loginAs('maya@pulseworks.ai');
    const jordanAuth = await loginAs('jordan@pulseworks.ai');

    const adminCookie = adminAuth.cookiePair;
    const managerCookie = managerAuth.cookiePair;
    const mayaCookie = mayaAuth.cookiePair;
    const jordanCookie = jordanAuth.cookiePair;

    // 1. Team CRUD, leader assignment, duplicate rejection (409), getTeamById, deleteTeam
    const createTeamRes = await request('/api/teams', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        name: 'Task 15 Squad',
        description: 'Core platform delivery squad',
        lead: managerAuth.data.user.id,
        members: [managerAuth.data.user.id, mayaAuth.data.user.id],
      },
    });
    assert.equal(createTeamRes.status, 201);
    const teamId = createTeamRes.data.id;
    assert.equal(createTeamRes.data.lead.id, managerAuth.data.user.id);

    const dupMemberRes = await request(`/api/teams/${teamId}/members`, {
      method: 'POST',
      cookie: adminCookie,
      body: { userId: mayaAuth.data.user.id },
    });
    assert.equal(dupMemberRes.status, 409);

    const nonMemberTeamView = await request(`/api/teams/${teamId}`, {
      cookie: jordanCookie,
    });
    assert.equal(nonMemberTeamView.status, 403);

    const memberTeamView = await request(`/api/teams/${teamId}`, {
      cookie: mayaCookie,
    });
    assert.equal(memberTeamView.status, 200);
    assert.equal(memberTeamView.data.lead.id, managerAuth.data.user.id);

    // 2. Project validation (endDate < startDate -> 400), create, access check, progress tracking
    const badDatesRes = await request('/api/projects', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        name: 'Invalid Schedule Project',
        startDate: '2026-12-20',
        endDate: '2026-12-01',
      },
    });
    assert.equal(badDatesRes.status, 400);

    const createProjectRes = await request('/api/projects', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        name: 'Task 15 Release Portal',
        description: 'Deliver unified project tracking',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        status: 'Active',
        team: teamId,
        managerId: managerAuth.data.user.id,
      },
    });
    assert.equal(createProjectRes.status, 201);
    const projectId = createProjectRes.data.id;
    assert.equal(createProjectRes.data.startDate, '2026-12-01');
    assert.equal(createProjectRes.data.endDate, '2026-12-31');
    assert.equal(createProjectRes.data.manager.id, managerAuth.data.user.id);

    const unassignedProjView = await request(`/api/projects/${projectId}`, {
      cookie: jordanCookie,
    });
    assert.equal(unassignedProjView.status, 403);

    // 3. Task reference validation (404 on unknown project), In Review workflow, search/filter/pagination
    const missingProjTask = await request('/api/tasks', {
      method: 'POST',
      cookie: managerCookie,
      body: {
        title: 'Broken Project Ref',
        description: 'Should fail validation',
        assignedEmployee: 'Maya Chen',
        assignedTo: mayaAuth.data.user.id,
        priority: 'Medium',
        dueDate: '2026-12-28',
        project: '000000000000000000000001',
      },
    });
    assert.equal(missingProjTask.status, 404);

    const overdueTaskRes = await request('/api/tasks', {
      method: 'POST',
      cookie: managerCookie,
      body: {
        title: 'Task15 Review Deliverable',
        description: 'Pending engineering signoff',
        assignedEmployee: 'Maya Chen',
        assignedTo: mayaAuth.data.user.id,
        priority: 'High',
        dueDate: '2020-01-15',
        status: 'Not Started',
        project: projectId,
        team: teamId,
      },
    });
    assert.equal(overdueTaskRes.status, 201);
    const reviewTaskId = overdueTaskRes.data.id;

    // Employee updates progress to In Review
    const inReviewRes = await request(`/api/tasks/${reviewTaskId}`, {
      method: 'PATCH',
      cookie: mayaCookie,
      body: { status: 'In Review' },
    });
    assert.equal(inReviewRes.status, 200);
    assert.equal(inReviewRes.data.status, 'In Review');

    const completedTaskRes = await request('/api/tasks', {
      method: 'POST',
      cookie: managerCookie,
      body: {
        title: 'Task15 Completed Milestone',
        description: 'Already finished item',
        assignedEmployee: 'Maya Chen',
        assignedTo: mayaAuth.data.user.id,
        priority: 'Low',
        dueDate: '2026-12-25',
        status: 'Completed',
        project: projectId,
        team: teamId,
      },
    });
    assert.equal(completedTaskRes.status, 201);
    const doneTaskId = completedTaskRes.data.id;

    // Verify Project progress reflects 1/2 completed (50%)
    const projectDetailsRes = await request(`/api/projects/${projectId}`, {
      cookie: mayaCookie,
    });
    assert.equal(projectDetailsRes.status, 200);
    assert.equal(projectDetailsRes.data.taskStats.total, 2);
    assert.equal(projectDetailsRes.data.taskStats.completed, 1);
    assert.equal(projectDetailsRes.data.taskStats.progressPercent, 50);

    // Filtered + paginated task query
    const filteredTasksRes = await request(
      `/api/tasks?paginated=true&page=1&limit=5&search=Review&status=In%20Review&priority=High&project=${projectId}&overdue=true`,
      { cookie: mayaCookie }
    );
    assert.equal(filteredTasksRes.status, 200);
    assert.equal(filteredTasksRes.data.total, 1);
    assert.equal(filteredTasksRes.data.tasks[0].id, reviewTaskId);

    // 4. Role-based Dashboard Summary API across Admin, Manager, Employee
    const [adminDash, mgrDash, empDash] = await Promise.all([
      request('/api/dashboard/summary', { cookie: adminCookie }),
      request('/api/dashboard/summary', { cookie: managerCookie }),
      request('/api/dashboard/summary', { cookie: mayaCookie }),
    ]);

    assert.equal(adminDash.status, 200);
    assert.ok(adminDash.data.userStats.totalUsers >= 5);
    assert.ok(adminDash.data.teamStats.totalTeams >= 1);
    assert.ok(adminDash.data.projectStats.activeProjects >= 1);
    assert.ok(adminDash.data.taskStats.overdueTasks >= 1);
    assert.ok(adminDash.data.taskStats.byStatus['In Review'] >= 1);

    assert.equal(mgrDash.status, 200);
    assert.ok(mgrDash.data.userStats.totalUsers >= 1);
    const trackedProj = mgrDash.data.projectStats.projectsProgress.find(
      (p) => p.id === projectId
    );
    assert.ok(trackedProj);
    assert.equal(trackedProj.progressPercent, 50);

    assert.equal(empDash.status, 200);
    assert.equal(empDash.data.userStats, null);
    assert.ok(empDash.data.taskStats.assignedTasks >= 2);
    assert.ok(empDash.data.taskStats.overdueTasks >= 1);

    // 5. Delete Project cleans up task.project ref, Delete Team enforces Admin only (403 for Manager)
    const mgrDelTeam = await request(`/api/teams/${teamId}`, {
      method: 'DELETE',
      cookie: managerCookie,
    });
    assert.equal(mgrDelTeam.status, 403);

    const delProjectRes = await request(`/api/projects/${projectId}`, {
      method: 'DELETE',
      cookie: managerCookie,
    });
    assert.equal(delProjectRes.status, 200);

    const detachedTaskRes = await request(`/api/tasks/${reviewTaskId}`, {
      cookie: managerCookie,
    });
    assert.equal(detachedTaskRes.status, 200);
    assert.equal(detachedTaskRes.data.project, null);

    const adminDelTeam = await request(`/api/teams/${teamId}`, {
      method: 'DELETE',
      cookie: adminCookie,
    });
    assert.equal(adminDelTeam.status, 200);
    assert.equal((await request(`/api/teams/${teamId}`, { cookie: adminCookie })).status, 404);

    // Cleanup created tasks
    await request(`/api/tasks/${reviewTaskId}`, { method: 'DELETE', cookie: adminCookie });
    await request(`/api/tasks/${doneTaskId}`, { method: 'DELETE', cookie: adminCookie });
  });

  it('rejects duplicate registrations and malformed identifiers, and deactivates users without deleting their account', async () => {
    const adminAuth = await loginAs('priya@pulseworks.ai');
    const mayaAuth = await loginAs('maya@pulseworks.ai');
    assert.equal(adminAuth.status, 200);
    assert.equal(mayaAuth.status, 200);

    const duplicate = await request('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Duplicate Maya',
        email: 'maya@pulseworks.ai',
        password: 'Password123!',
      },
    });
    assert.equal(duplicate.status, 409);
    assert.match(duplicate.data.message, /already exists/i);

    const shortPassword = await request('/api/auth/profile', {
      method: 'PUT',
      cookie: mayaAuth.cookiePair,
      body: { password: '123' },
    });
    assert.equal(shortPassword.status, 400);
    assert.match(shortPassword.data.message, /at least 6 characters/i);

    const malformedTask = await request('/api/tasks/not-an-object-id', {
      cookie: mayaAuth.cookiePair,
    });
    assert.equal(malformedTask.status, 400);
    assert.match(malformedTask.data.message, /invalid task identifier/i);

    const unknownRoute = await request('/api/does-not-exist', {
      cookie: adminAuth.cookiePair,
    });
    assert.equal(unknownRoute.status, 404);

    const deactivated = await request(
      `/api/users/${mayaAuth.data.user.id}/status`,
      {
        method: 'PATCH',
        cookie: adminAuth.cookiePair,
        body: { isActive: false },
      }
    );
    assert.equal(deactivated.status, 200);
    assert.equal(deactivated.data.isActive, false);

    const inactiveLogin = await loginAs('maya@pulseworks.ai');
    assert.equal(inactiveLogin.status, 403);
    assert.match(inactiveLogin.data.message, /deactivated/i);

    const reactivated = await request(
      `/api/users/${mayaAuth.data.user.id}/status`,
      {
        method: 'PATCH',
        cookie: adminAuth.cookiePair,
        body: { isActive: true },
      }
    );
    assert.equal(reactivated.status, 200);
    assert.equal(reactivated.data.isActive, true);
    assert.equal((await loginAs('maya@pulseworks.ai')).status, 200);
  });

  it('adds and exposes task comments and notification read state', async () => {
    const managerAuth = await loginAs('alex@pulseworks.ai');
    const mayaAuth = await loginAs('maya@pulseworks.ai');
    assert.equal(managerAuth.status, 200);
    assert.equal(mayaAuth.status, 200);

    const task = await request('/api/tasks', {
      method: 'POST',
      cookie: managerAuth.cookiePair,
      body: {
        title: 'Comment and notification test',
        description: 'Exercise comments and notification read APIs',
        assignedTo: mayaAuth.data.user.id,
        assignedEmployee: 'Maya Chen',
        priority: 'Medium',
        dueDate: '2026-12-29',
        status: 'Pending',
      },
    });
    assert.equal(task.status, 201);

    const emptyComment = await request(`/api/tasks/${task.data.id}/comments`, {
      method: 'POST',
      cookie: mayaAuth.cookiePair,
      body: { text: '   ' },
    });
    assert.equal(emptyComment.status, 400);

    const comment = await request(`/api/tasks/${task.data.id}/comments`, {
      method: 'POST',
      cookie: mayaAuth.cookiePair,
      body: { text: 'Implementation completed and ready for review.' },
    });
    assert.equal(comment.status, 201);
    assert.equal(comment.data.comment.text, 'Implementation completed and ready for review.');
    assert.equal(comment.data.comment.authorName, 'Maya Chen');

    const managerNotifications = await request('/api/notifications/notifications', {
      cookie: managerAuth.cookiePair,
    });
    assert.equal(managerNotifications.status, 200);
    assert.ok(
      managerNotifications.data.notifications.some(
        (notification) => notification.message.includes('Maya Chen commented')
      )
    );

    const unreadNotification = managerNotifications.data.notifications.find(
      (notification) => notification.message.includes('Maya Chen commented')
    );
    if (unreadNotification) {
      const marked = await request(
        `/api/notifications/notifications/${unreadNotification.id}/read`,
        {
          method: 'PATCH',
          cookie: managerAuth.cookiePair,
        }
      );
      assert.equal(marked.status, 200);
      assert.equal(marked.data.notification.read, true);
    }

    const markAll = await request('/api/notifications/notifications/read-all', {
      method: 'PATCH',
      cookie: managerAuth.cookiePair,
    });
    assert.equal(markAll.status, 200);
    assert.equal(markAll.data.unreadCount, 0);

    const cleaned = await request(`/api/tasks/${task.data.id}`, {
      method: 'DELETE',
      cookie: (await loginAs('priya@pulseworks.ai')).cookiePair,
    });
    assert.equal(cleaned.status, 200);
  });

  it('issues scoped short-lived socket tokens via HttpOnly cookie auth for cross-origin Socket.IO connections', async () => {
    assert.equal((await request('/api/auth/socket-token')).status, 401);

    const mayaAuth = await loginAs('maya@pulseworks.ai');
    assert.equal(mayaAuth.status, 200);

    const tokenRes = await request('/api/auth/socket-token', {
      cookie: mayaAuth.cookiePair,
    });
    assert.equal(tokenRes.status, 200);
    assert.ok(typeof tokenRes.data.socketToken === 'string' && tokenRes.data.socketToken.length > 20);

    // Socket token cannot be used to call REST routes
    const restAttempt = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${tokenRes.data.socketToken}` },
    });
    assert.equal(restAttempt.status, 401);

    // Socket token authenticates Socket.IO handshake cleanly without cookies
    const readyPayload = await new Promise((resolve, reject) => {
      const socket = createSocketClient(baseUrl, {
        transports: ['websocket'],
        reconnection: false,
        auth: { token: tokenRes.data.socketToken },
      });
      socket.once('socket:ready', (payload) => {
        socket.disconnect();
        resolve(payload);
      });
      socket.once('connect_error', (err) => {
        socket.disconnect();
        reject(err);
      });
    });

    assert.equal(readyPayload.role, 'Employee');
  });
});
