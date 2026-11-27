import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiError } from "../shared/api-error.js";
import { createAiServiceClient } from "../modules/ai/ai-client.js";

const config = { baseUrl: "http://ai.internal:8000", token: "t".repeat(40), timeoutMs: 1500 };

test("AI service client authenticates internally and sends validated JSON with a request id", async () => {
  let receivedUrl = "";
  let receivedHeaders: HeadersInit | undefined;
  let receivedBody = "";
  const client = createAiServiceClient(config, async (input, init) => {
    receivedUrl = String(input);
    receivedHeaders = init?.headers;
    receivedBody = String(init?.body);
    return new Response(JSON.stringify({ delay_risk_category: "moderate" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  const result = await client.predictDelay({ pending_approvals: 2 }, "request-demo-17");
  const headers = new Headers(receivedHeaders);
  assert.equal(receivedUrl, "http://ai.internal:8000/v1/delay/predict");
  assert.equal(headers.get("X-Internal-Service-Token"), config.token);
  assert.equal(headers.get("X-Request-ID"), "request-demo-17");
  assert.deepEqual(JSON.parse(receivedBody), { pending_approvals: 2 });
  assert.deepEqual(result, { delay_risk_category: "moderate" });
});

test("AI service client never calls an unconfigured service", async () => {
  let called = false;
  const client = createAiServiceClient({ ...config, token: undefined }, async () => {
    called = true;
    return new Response("{}", { status: 200 });
  });
  await assert.rejects(client.predictDelay({}, "request-1"), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.statusCode, 503);
    assert.equal(error.code, "AI_SERVICE_NOT_CONFIGURED");
    return true;
  });
  assert.equal(called, false);
});

test("AI integration translates service timeouts and failures into safe API errors", async () => {
  const timeoutClient = createAiServiceClient(config, async () => {
    throw new DOMException("timeout", "TimeoutError");
  });
  await assert.rejects(timeoutClient.predictDelay({}, "request-2"), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.statusCode, 504);
    assert.equal(error.code, "AI_SERVICE_TIMEOUT");
    assert.doesNotMatch(error.message, /token|secret/i);
    return true;
  });

  const failureClient = createAiServiceClient(
    config,
    async () => new Response("sensitive upstream response", { status: 500 }),
  );
  await assert.rejects(failureClient.predictDelay({}, "request-3"), (error: unknown) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.statusCode, 502);
    assert.equal(error.message, "The AI service returned an error.");
    return true;
  });
});

test("multipart document requests leave content type generation to fetch", async () => {
  let receivedHeaders: HeadersInit | undefined;
  let bodyIsFormData = false;
  const client = createAiServiceClient(config, async (_input, init) => {
    receivedHeaders = init?.headers;
    bodyIsFormData = init?.body instanceof FormData;
    return new Response(JSON.stringify({ human_review_required: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  const form = new FormData();
  form.append("file", new Blob(["%PDF-demo"], { type: "application/pdf" }), "demo.pdf");
  await client.analyzeDocument(form, "request-doc-4");
  const headers = new Headers(receivedHeaders);
  assert.equal(headers.get("Content-Type"), null);
  assert.equal(bodyIsFormData, true);
  assert.equal(headers.get("X-Internal-Service-Token"), config.token);
});
