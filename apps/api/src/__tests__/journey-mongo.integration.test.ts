import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import mongoose from "mongoose";
import { app } from "../app.js";
import { User } from "../models/user.model.js";
import { hashPassword } from "../modules/auth/password.service.js";

const databaseUri = process.env.MONGODB_E2E_TEST_URI;
const databaseName = databaseUri ? new URL(databaseUri).pathname.slice(1) : "";

test(
  "authenticated project setup, workflow view, PII permission denial, and logout journey",
  { skip: databaseName !== "land_acquisition_e2e_test" },
  async () => {
    assert.ok(databaseUri);
    await mongoose.connect(databaseUri);
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const origin = process.env.WEB_ORIGIN ?? "http://localhost:5173";
    const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;

    async function login(email: string, password: string) {
      const response = await fetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify({ email, password }),
      });
      const payload = (await response.json()) as { data: { csrfToken: string; user: { role: string } } };
      assert.equal(response.status, 200);
      const cookie = response.headers.getSetCookie()[0]?.split(";", 1)[0];
      assert.ok(cookie);
      return { cookie, csrfToken: payload.data.csrfToken, user: payload.data.user };
    }

    try {
      await mongoose.connection.dropDatabase();
      await mongoose.connection.syncIndexes();
      const password = "Journey-test-password-2026";
      const passwordHash = await hashPassword(password);
      const superAdmin = await User.create({
        displayName: "Synthetic E2E Administrator",
        email: "e2e-admin@example.test",
        passwordHash,
        role: "super_admin",
        status: "active",
      });
      await User.create({
        displayName: "Synthetic E2E Field Officer",
        email: "e2e-field@example.test",
        passwordHash,
        role: "field_officer",
        status: "active",
      });
      await User.create({
        displayName: "Synthetic E2E Landowner",
        email: "e2e-owner@example.test",
        passwordHash,
        role: "landowner",
        status: "active",
      });

      const adminSession = await login("e2e-admin@example.test", password);
      assert.equal(adminSession.user.role, "super_admin");
      const me = await fetch(`${baseUrl}/auth/me`, { headers: { Cookie: adminSession.cookie } });
      assert.equal(me.status, 200);
      const mePayload = (await me.json()) as { data: { user: { role: string } } };
      assert.equal(mePayload.data.user.role, "super_admin");
      assert.equal(
        (await fetch(`${baseUrl}/auth/users`, { headers: { Cookie: adminSession.cookie } })).status,
        200,
      );
      assert.equal(
        (await fetch(`${baseUrl}/audit-logs`, { headers: { Cookie: adminSession.cookie } })).status,
        200,
      );
      assert.equal(
        (await fetch(`${baseUrl}/auth/roles`, { headers: { Cookie: adminSession.cookie } })).status,
        200,
      );

      const createProject = await fetch(`${baseUrl}/projects`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: origin,
          Cookie: adminSession.cookie,
          "X-CSRF-Token": adminSession.csrfToken,
        },
        body: JSON.stringify({
          projectName: "Synthetic E2E Highway Project",
          projectIdentifier: "E2E-HWY-2026",
          projectType: "highway",
          description: "Synthetic test project for the authenticated setup journey.",
          state: "Odisha",
          district: "Demo District",
          village: "Demo Village",
          implementingAgency: "Synthetic Demo Agency",
          projectBudget: 1000000,
          requiredLandAreaAcres: 10,
          projectStartDate: "2026-11-07",
          expectedCompletionDate: "2030-11-07",
          currentAcquisitionStage: "planning",
          projectStatus: "planned",
          responsibleOfficer: String(superAdmin._id),
        }),
      });
      assert.equal(createProject.status, 201);
      const projectPayload = (await createProject.json()) as {
        data: { project: { id: string } };
      };
      const projectId = projectPayload.data.project.id;
      assert.ok(projectId);

      const workflow = await fetch(`${baseUrl}/projects/${projectId}/workflow`, {
        headers: { Cookie: adminSession.cookie },
      });
      assert.equal(workflow.status, 200);
      const workflowPayload = (await workflow.json()) as {
        data: { workflow: { stages: Array<{ key: string; status: string }> } };
      };
      assert.equal(workflowPayload.data.workflow.stages.length, 13);
      assert.equal(workflowPayload.data.workflow.stages[0]?.key, "project_proposal");

      const fieldSession = await login("e2e-field@example.test", password);
      const privateOwners = await fetch(`${baseUrl}/landowners`, {
        headers: { Cookie: fieldSession.cookie },
      });
      assert.equal(privateOwners.status, 403);
      const ownerSession = await login("e2e-owner@example.test", password);
      assert.equal(ownerSession.user.role, "landowner");
      assert.equal(
        (await fetch(`${baseUrl}/auth/users`, { headers: { Cookie: ownerSession.cookie } })).status,
        403,
      );
      assert.equal(
        (await fetch(`${baseUrl}/auth/roles`, { headers: { Cookie: ownerSession.cookie } })).status,
        403,
      );
      const myLand = await fetch(`${baseUrl}/landowners/me`, { headers: { Cookie: ownerSession.cookie } });
      assert.equal(myLand.status, 200);
      const myLandPayload = (await myLand.json()) as { data: { landowner: unknown; parcels: unknown[] } };
      assert.equal(myLandPayload.data.landowner, null);
      assert.deepEqual(myLandPayload.data.parcels, []);
      const privateProjectAnalysis = await fetch(`${baseUrl}/ai/projects/${projectId}/decision-support`, {
        method: "POST",
        headers: { Origin: origin, Cookie: ownerSession.cookie },
      });
      assert.equal(privateProjectAnalysis.status, 403);

      const logout = await fetch(`${baseUrl}/auth/logout`, {
        method: "POST",
        headers: { Origin: origin, Cookie: adminSession.cookie, "X-CSRF-Token": adminSession.csrfToken },
      });
      assert.equal(logout.status, 204);
      const afterLogout = await fetch(`${baseUrl}/auth/me`, { headers: { Cookie: adminSession.cookie } });
      assert.equal(afterLogout.status, 401);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  },
);
