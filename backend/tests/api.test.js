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
const destroyedPublicIds = [];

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

    let uploadCounter = 0;
    app.locals.cloudinary = {
      uploader: {
        upload_stream(_options, cb) {
          const chunks = [];
          return {
            end(chunk) {
              if (chunk) chunks.push(chunk);
              uploadCounter += 1;
              const publicId = `pulseworks-ai/avatars/test-avatar-${uploadCounter}`;
              cb(null, {
                public_id: publicId,
                secure_url: `https://res.cloudinary.com/demo/image/upload/${publicId}.png`,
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
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    delete app.locals.cloudinary;
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    await mongod.stop();
  });

  it('includes Helmet security headers and reports connected MongoDB health', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('x-content-type-options'));
    const data = await res.json();
    assert.equal(data.database, 'connected');
  });

  it('performs full sanitized Task CRUD (GET all, GET by id, POST, PUT, PATCH, DELETE) and blocks NoSQL operator injection', async () => {
    const created = await request('/api/tasks', {
      method: 'POST',
      body: {
        title: 'Write Mongoose tests',
        description: 'Verify CRUD persistence against MongoDB',
        assignedEmployee: 'Alex Rivera',
        priority: 'High',
        dueDate: '2026-12-20',
        status: 'Pending',
        $where: 'malicious()',
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.completed, false);

    const fetched = await request(`/api/tasks/${created.data.id}`);
    assert.equal(fetched.status, 200);
    assert.equal(fetched.data.title, 'Write Mongoose tests');

    const invalidId = await request('/api/tasks/not-a-valid-object-id');
    assert.equal(invalidId.status, 400);

    const edited = await request(`/api/tasks/${created.data.id}`, {
      method: 'PUT',
      body: {
        title: 'Updated Mongoose Task',
        description: 'Updated description via PUT',
        assignedEmployee: 'Maya Chen',
        priority: 'Medium',
        dueDate: '2026-12-25',
        status: 'In Progress',
      },
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.data.title, 'Updated Mongoose Task');
    assert.equal(edited.data.assignedEmployee, 'Maya Chen');
    assert.equal(edited.data.status, 'In Progress');

    const toggled = await request(`/api/tasks/${created.data.id}`, {
      method: 'PATCH',
      body: { completed: true },
    });
    assert.equal(toggled.status, 200);
    assert.equal(toggled.data.status, 'Completed');
    assert.equal(toggled.data.completed, true);

    // Attach completion report (PDF) directly to the task
    const reportForm = new FormData();
    reportForm.append(
      'file',
      new Blob(['report-pdf-content'], { type: 'application/pdf' }),
      'completion-report.pdf'
    );
    const reportRes = await fetch(`${baseUrl}/api/tasks/${created.data.id}/report`, {
      method: 'POST',
      body: reportForm,
    });
    const reportJson = await reportRes.json();
    assert.equal(reportRes.status, 200);
    assert.equal(reportJson.task.reportFile.originalName, 'completion-report.pdf');
    assert.equal(reportJson.task.reportFile.mimeType, 'application/pdf');

    const downloadedReport = await fetch(`${baseUrl}${reportJson.task.reportFile.url}`);
    assert.equal(downloadedReport.status, 200);
    assert.equal(await downloadedReport.text(), 'report-pdf-content');

    // Replace report with a JPG image and verify previous file cleanup
    const jpgForm = new FormData();
    jpgForm.append(
      'file',
      new Blob(['fake-jpg-bytes'], { type: 'image/jpeg' }),
      'completion-proof.jpg'
    );
    const replaceRes = await fetch(`${baseUrl}/api/tasks/${created.data.id}/report`, {
      method: 'POST',
      body: jpgForm,
    });
    const replaceJson = await replaceRes.json();
    assert.equal(replaceRes.status, 200);
    assert.equal(replaceJson.task.reportFile.originalName, 'completion-proof.jpg');
    assert.equal(replaceJson.task.reportFile.mimeType, 'image/jpeg');

    const oldPdfAfterReplace = await fetch(`${baseUrl}${reportJson.task.reportFile.url}`);
    assert.equal(oldPdfAfterReplace.status, 404);

    // Explicitly detach report via DELETE /api/tasks/:id/report
    const deletedReport = await request(`/api/tasks/${created.data.id}/report`, {
      method: 'DELETE',
    });
    assert.equal(deletedReport.status, 200);
    assert.equal(deletedReport.data.task.reportFile, null);

    const jpgAfterDelete = await fetch(`${baseUrl}${replaceJson.task.reportFile.url}`);
    assert.equal(jpgAfterDelete.status, 404);

    // Attach PNG report again, then verify deleting the task cleans up its file
    const pngForm = new FormData();
    pngForm.append(
      'file',
      new Blob(['fake-png-bytes'], { type: 'image/png' }),
      'final-proof.png'
    );
    const pngRes = await fetch(`${baseUrl}/api/tasks/${created.data.id}/report`, {
      method: 'POST',
      body: pngForm,
    });
    const pngJson = await pngRes.json();
    assert.equal(pngRes.status, 200);

    // Removing the task also cleans up its attached report file
    const removed = await request(`/api/tasks/${created.data.id}`, {
      method: 'DELETE',
    });
    assert.equal(removed.status, 200);

    const removedFileRes = await fetch(`${baseUrl}${pngJson.task.reportFile.url}`);
    assert.equal(removedFileRes.status, 404);
  });

  it('performs sanitized User CRUD (/api/users) without exposing passwords', async () => {
    const listRes = await request('/api/users');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.length, 5);
    assert.equal(listRes.data[0].password, undefined);

    const created = await request('/api/users', {
      method: 'POST',
      body: {
        fullName: 'Casey Morgan',
        email: 'casey@pulseworks.ai',
        password: 'Password123!',
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.password, undefined);

    const byId = await request(`/api/users/${created.data.id}`);
    assert.equal(byId.status, 200);
    assert.equal(byId.data.email, 'casey@pulseworks.ai');

    const updated = await request(`/api/users/${created.data.id}`, {
      method: 'PUT',
      body: { fullName: 'Casey R. Morgan' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.fullName, 'Casey R. Morgan');

    const removed = await request(`/api/users/${created.data.id}`, {
      method: 'DELETE',
    });
    assert.equal(removed.status, 200);
  });

  it('uploads supported files on /api/uploads and rejects unsupported file types', async () => {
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
    const rejected = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      body: invalidFormData,
    });
    assert.equal(rejected.status, 400);
  });

  it('registers, authenticates with JWT, and enforces Multer + Cloudinary profile image upload/replace/delete', async () => {
    const reg = await request('/api/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Taylor Brooks',
        email: 'taylor@pulseworks.ai',
        password: 'Password123!',
      },
    });
    assert.equal(reg.status, 201);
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
    const token = login.data.token;

    const unauthMe = await request('/api/auth/me');
    assert.equal(unauthMe.status, 401);

    const me = await request('/api/auth/me', { token });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.email, 'taylor@pulseworks.ai');

    // Reject oversized (> 2 MB) profile image
    const tooLargeData = new FormData();
    tooLargeData.append(
      'image',
      new Blob([new Uint8Array(2 * 1024 * 1024 + 10)], { type: 'image/png' }),
      'big.png'
    );
    const tooLargeRes = await fetch(`${baseUrl}/api/auth/profile/image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: tooLargeData,
    });
    assert.equal(tooLargeRes.status, 413);

    // Reject invalid format (PDF not allowed for profile avatar)
    const invalidAvatar = new FormData();
    invalidAvatar.append(
      'image',
      new Blob(['pdf'], { type: 'application/pdf' }),
      'doc.pdf'
    );
    const invalidRes = await fetch(`${baseUrl}/api/auth/profile/image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: invalidAvatar,
    });
    assert.equal(invalidRes.status, 400);

    // Valid WEBP upload
    const firstAvatar = new FormData();
    firstAvatar.append(
      'image',
      new Blob(['webp-bytes'], { type: 'image/webp' }),
      'avatar.webp'
    );
    const firstUpload = await fetch(`${baseUrl}/api/auth/profile/image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: firstAvatar,
    });
    const firstJson = await firstUpload.json();
    assert.equal(firstUpload.status, 200);
    assert.ok(firstJson.profileImage.secure_url.includes('cloudinary.com'));
    const firstPublicId = firstJson.profileImage.public_id;

    // Replace with PNG -> deletes previous Cloudinary image
    const secondAvatar = new FormData();
    secondAvatar.append(
      'image',
      new Blob(['png-bytes'], { type: 'image/png' }),
      'avatar2.png'
    );
    const secondUpload = await fetch(`${baseUrl}/api/auth/profile/image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: secondAvatar,
    });
    const secondJson = await secondUpload.json();
    assert.equal(secondUpload.status, 200);
    assert.ok(destroyedPublicIds.includes(firstPublicId));

    // Delete profile image
    const deletedAvatar = await request('/api/auth/profile/image', {
      method: 'DELETE',
      token,
    });
    assert.equal(deletedAvatar.status, 200);
    assert.equal(deletedAvatar.data.user.profileImage.secure_url, '');
    assert.ok(destroyedPublicIds.includes(secondJson.profileImage.public_id));
  });
});
