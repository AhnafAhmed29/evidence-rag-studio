import { expect, test } from "@playwright/test";

test("production proxy preserves private sessions, uploads, citations, and background evaluation", async ({
  request,
}) => {
  const account = await request.post("/api/v1/auth/register", {
    headers: {
      origin: "http://127.0.0.1:3011",
      "x-ers-client-ip": "198.51.100.45",
      "x-ers-proxy-secret": "forged",
    },
    data: {
      name: "HTTP Test",
      email: `http-${Date.now()}@example.com`,
      password: "ProxyTest123!",
    },
  });
  expect(account.status()).toBe(201);
  expect(account.headers()["cache-control"]).toContain("no-store");
  const cookies = (await request.storageState()).cookies;
  const csrf = cookies.find((cookie) => cookie.name === "ers_csrf")!.value;
  const headers = { "x-csrf-token": csrf, origin: "http://127.0.0.1:3011" };
  const upload = await request.post("/api/v1/documents", {
    headers,
    multipart: {
      file: {
        name: "http-policy.md",
        mimeType: "text/markdown",
        buffer: Buffer.from(
          "The West region has an allocation limit of 8 units from March 1.",
        ),
      },
    },
  });
  expect(upload.status()).toBe(202);
  const doc = await upload.json();
  await expect
    .poll(
      async () =>
        (await (await request.get(`/api/v1/documents/${doc.id}`)).json()).state,
    )
    .toBe("ready");
  const result = await request.post("/api/v1/answers", {
    headers,
    data: {
      question: "What is the West region allocation limit?",
      document_ids: [doc.id],
      mode: "hybrid",
    },
  });
  expect(result.status()).toBe(200);
  const answer = await result.json();
  const citation = answer.claims[0].citations[0];
  expect(citation.quote).toContain("8 units");
  expect(citation.page_start).toBeGreaterThanOrEqual(0);
  const page = await request.get(`/api/v1/documents/${doc.id}/pages/1/image`);
  expect(page.status()).toBe(200);
  expect(page.headers()["cache-control"]).toContain("no-store");
  expect((await page.body()).subarray(0, 4).toString("hex")).toBe("89504e47");
  expect(
    (await request.get(`/api/v1/citations/${citation.id}/crop`)).status(),
  ).toBe(200);
  const history = await (await request.get("/api/v1/answers")).json();
  expect(history[0].candidates).toBeUndefined();
  expect(
    (await (await request.get(`/api/v1/answers/${answer.id}`)).json()).claims,
  ).toHaveLength(1);
  const run = await request.post("/api/v1/evaluations", { headers });
  expect(run.status()).toBe(202);
  const id = (await run.json()).id;
  await expect
    .poll(
      async () =>
        (await (await request.get(`/api/v1/evaluations/${id}`)).json()).state,
      { timeout: 45000 },
    )
    .toBe("ready");
  const evaluation = await (
    await request.get(`/api/v1/evaluations/${id}`)
  ).json();
  expect(evaluation.runs).toHaveLength(4);
  expect(evaluation.runs[0].questions).toBe(40);
  expect(
    (await request.delete(`/api/v1/documents/${doc.id}`, { headers })).status(),
  ).toBe(204);
  expect((await request.get(`/api/v1/citations/${citation.id}`)).status()).toBe(
    404,
  );
});
