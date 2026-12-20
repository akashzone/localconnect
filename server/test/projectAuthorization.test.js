const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const express = require("express");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = "project-authorization-test-secret";

const Project = require("../models/Project");
const BusinessProfile = require("../models/BusinessProfile");
const projectRoutes = require("../routes/projectRoutes");

const projectId = "507f1f77bcf86cd799439011";
const ownerId = "507f1f77bcf86cd799439012";
const otherBusinessId = "507f1f77bcf86cd799439013";
const studentId = "507f1f77bcf86cd799439014";
const project = {
  _id: projectId,
  title: "Website redesign",
  businessOwnerId: ownerId,
  toObject: () => ({
    _id: projectId,
    title: "Website redesign",
    businessOwnerId: ownerId,
  }),
};

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/api/projects", projectRoutes);

let server;
let baseUrl;
let originalFindById;
let originalFindByIdAndUpdate;
let originalFindByIdAndDelete;
let originalBusinessProfileFindOne;

const tokenFor = (id, role) =>
  jwt.sign({ id, role }, process.env.JWT_SECRET);

const request = (path, { method = "GET", id, role = "business", body } = {}) => {
  const headers = {};
  if (id) headers.Cookie = `accessToken=${tokenFor(id, role)}`;
  if (body) headers["Content-Type"] = "application/json";
  return fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body && JSON.stringify(body),
  });
};

before(async () => {
  originalFindById = Project.findById;
  originalFindByIdAndUpdate = Project.findByIdAndUpdate;
  originalFindByIdAndDelete = Project.findByIdAndDelete;
  originalBusinessProfileFindOne = BusinessProfile.findOne;

  Project.findById = async () => ({ ...project });
  Project.findByIdAndUpdate = async (_id, updates) => ({ ...project, ...updates });
  Project.findByIdAndDelete = async () => ({ ...project });
  BusinessProfile.findOne = async () => ({ businessName: "Public Business" });

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      baseUrl = `http://127.0.0.1:${server.address().port}/api/projects`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  Project.findById = originalFindById;
  Project.findByIdAndUpdate = originalFindByIdAndUpdate;
  Project.findByIdAndDelete = originalFindByIdAndDelete;
  BusinessProfile.findOne = originalBusinessProfileFindOne;
});

test("owner can retrieve edit data; other business and students cannot", async () => {
  const ownerResponse = await request(`/${projectId}/edit`, { id: ownerId });
  assert.equal(ownerResponse.status, 200);
  assert.equal((await ownerResponse.json()).data.businessOwnerId, ownerId);

  const otherBusinessResponse = await fetch(`${baseUrl}/${projectId}/edit`, {
    headers: { Cookie: `accessToken=${tokenFor(otherBusinessId, "business")}` },
  });
  assert.equal(otherBusinessResponse.status, 403);

  const studentResponse = await request(`/${projectId}/edit`, {
    id: studentId,
    role: "student",
  });
  assert.equal(studentResponse.status, 403);

  const unauthenticatedResponse = await fetch(`${baseUrl}/${projectId}/edit`);
  assert.equal(unauthenticatedResponse.status, 401);
});

test("public project details remain accessible to other users", async () => {
  const response = await request(`/${projectId}`, { id: otherBusinessId });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.title, project.title);
});

test("edit endpoint returns not found for missing projects and rejects invalid IDs", async () => {
  const findById = Project.findById;
  Project.findById = async () => null;

  try {
    const missingResponse = await request(`/${projectId}/edit`, { id: ownerId });
    assert.equal(missingResponse.status, 404);
  } finally {
    Project.findById = findById;
  }

  const invalidResponse = await request("/not-an-id/edit", { id: ownerId });
  assert.equal(invalidResponse.status, 400);
});

test("only the owner can update or delete a project", async () => {
  const deniedUpdate = await fetch(`${baseUrl}/${projectId}`, {
    method: "PUT",
    headers: {
      Cookie: `accessToken=${tokenFor(otherBusinessId, "business")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ title: "Unauthorized update" }),
  });
  assert.equal(deniedUpdate.status, 403);

  const ownerUpdate = await fetch(`${baseUrl}/${projectId}`, {
    method: "PUT",
    headers: {
      Cookie: `accessToken=${tokenFor(ownerId, "business")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ title: "Updated title" }),
  });
  assert.equal(ownerUpdate.status, 200);

  const deniedDelete = await fetch(`${baseUrl}/${projectId}`, {
    method: "DELETE",
    headers: { Cookie: `accessToken=${tokenFor(otherBusinessId, "business")}` },
  });
  assert.equal(deniedDelete.status, 403);

  const ownerDelete = await fetch(`${baseUrl}/${projectId}`, {
    method: "DELETE",
    headers: { Cookie: `accessToken=${tokenFor(ownerId, "business")}` },
  });
  assert.equal(ownerDelete.status, 200);
});
