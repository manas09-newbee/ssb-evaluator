const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const jwt = require("jsonwebtoken");

const {
  app,
  store,
  resetState,
  setGoogleVerifyMock,
  setDbOutage,
  makeSampleQuestionBank,
  setGeminiMock,
} = require("./helpers/testHarness");
const { getJwtSecret } = require("../config/jwt");

test.beforeEach(() => {
  resetState();
});

test("Auth: registration, duplicate 409, login, uppercase email normalization, and wrong password 401", async () => {
  const regRes = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Cadet Vikram",
      email: "Vikram.Singh@Example.COM",
      password: "Password123!",
    });

  assert.equal(regRes.status, 201);
  assert.equal(regRes.body.email, "vikram.singh@example.com");
  assert.ok(regRes.body.token);
  assert.equal(regRes.body.password, undefined);

  // Duplicate email (case-insensitive)
  const dupRes = await request(app)
    .post("/api/auth/register")
    .send({
      name: "Duplicate",
      email: "vikram.singh@example.com",
      password: "Password123!",
    });
  assert.equal(dupRes.status, 409);
  assert.equal(dupRes.body.code, "ACCOUNT_EXISTS");

  // Login with uppercase email succeeds
  const loginRes = await request(app)
    .post("/api/auth/login")
    .send({
      email: "VIKRAM.SINGH@EXAMPLE.COM",
      password: "Password123!",
    });
  assert.equal(loginRes.status, 200);
  assert.ok(loginRes.body.token);

  // Wrong password returns 401 INVALID_CREDENTIALS
  const badPassRes = await request(app)
    .post("/api/auth/login")
    .send({
      email: "vikram.singh@example.com",
      password: "WrongPassword!",
    });
  assert.equal(badPassRes.status, 401);
  assert.equal(badPassRes.body.code, "INVALID_CREDENTIALS");
});

test("Auth: Google Sign-In verification, unverified rejection, safe account linking, and Google-only password message", async () => {
  setGoogleVerifyMock(async () => ({
    sub: "google-sub-101",
    email: "GoogleCadet@Example.com",
    email_verified: true,
    name: "Google Cadet",
    picture: "https://example.com/avatar.png",
    iss: "https://accounts.google.com",
    aud: process.env.GOOGLE_CLIENT_ID,
  }));

  const gRes = await request(app)
    .post("/api/auth/google")
    .send({ token: "valid-google-id-token" });

  assert.equal(gRes.status, 200);
  assert.equal(gRes.body.email, "googlecadet@example.com");
  assert.equal(gRes.body.authProvider, "google");
  assert.ok(gRes.body.token);

  // Password login on Google-only account returns clear guidance
  const passOnGoogleRes = await request(app)
    .post("/api/auth/login")
    .send({
      email: "googlecadet@example.com",
      password: "SomePassword123",
    });
  assert.equal(passOnGoogleRes.status, 401);
  assert.equal(passOnGoogleRes.body.code, "GOOGLE_ONLY_ACCOUNT");

  // Unverified Google email is rejected
  setGoogleVerifyMock(async () => ({
    sub: "google-sub-102",
    email: "unverified@example.com",
    email_verified: false,
    iss: "https://accounts.google.com",
    aud: process.env.GOOGLE_CLIENT_ID,
  }));
  const unverifiedRes = await request(app)
    .post("/api/auth/google")
    .send({ token: "unverified-token" });
  assert.equal(unverifiedRes.status, 401);
  assert.equal(unverifiedRes.body.code, "GOOGLE_EMAIL_UNVERIFIED");

  // Safe account linking: local account linked with Google preserves local password ('both')
  await request(app).post("/api/auth/register").send({
    name: "Local User",
    email: "linked@example.com",
    password: "LocalPassword123!",
  });

  setGoogleVerifyMock(async () => ({
    sub: "google-sub-linked",
    email: "linked@example.com",
    email_verified: true,
    name: "Local User",
    iss: "https://accounts.google.com",
    aud: process.env.GOOGLE_CLIENT_ID,
  }));

  const linkRes = await request(app)
    .post("/api/auth/google")
    .send({ token: "link-token" });
  assert.equal(linkRes.status, 200);
  assert.equal(linkRes.body.authProvider, "both");

  // Local password still works after linking
  const postLinkPassRes = await request(app)
    .post("/api/auth/login")
    .send({
      email: "linked@example.com",
      password: "LocalPassword123!",
    });
  assert.equal(postLinkPassRes.status, 200);
});

test("Auth: JWT validation, /api/auth/me restoration, non-destructive logout token revocation, and inactive 403", async () => {
  const regRes = await request(app).post("/api/auth/register").send({
    name: "Session Cadet",
    email: "session@example.com",
    password: "Password123!",
  });
  const token = regRes.body.token;

  // Unauthenticated protected request -> 401
  const noAuthRes = await request(app).get("/api/auth/me");
  assert.equal(noAuthRes.status, 401);

  // Invalid JWT -> 401
  const badJwtRes = await request(app)
    .get("/api/auth/me")
    .set("Authorization", "Bearer invalid.jwt.token");
  assert.equal(badJwtRes.status, 401);

  // Expired JWT -> 401 TOKEN_EXPIRED
  const expiredToken = jwt.sign(
    { id: regRes.body._id, tv: 0 },
    getJwtSecret(),
    { expiresIn: -10 }
  );
  const expRes = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${expiredToken}`);
  assert.equal(expRes.status, 401);
  assert.equal(expRes.body.code, "TOKEN_EXPIRED");

  // Valid /api/auth/me restore
  const meRes = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.user.email, "session@example.com");

  // Create an interview record before logout
  setGeminiMock(async () => JSON.stringify(makeSampleQuestionBank("LogoutCheck")));
  const startRes = await request(app)
    .post("/api/interview/start")
    .set("Authorization", `Bearer ${token}`)
    .send({ piq: { name: "Session Cadet" } });
  assert.equal(startRes.status, 201);
  assert.equal(store.interviews.length, 1);

  // Logout is non-destructive and revokes old JWT
  const logoutRes = await request(app)
    .post("/api/auth/logout")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(logoutRes.status, 200);
  assert.equal(logoutRes.body.success, true);

  // Candidate data MUST remain intact
  assert.equal(store.users.length, 1);
  assert.equal(store.interviews.length, 1);
  assert.equal(store.piqs.length, 1);

  // Old JWT is rejected after logout
  const postLogoutMe = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${token}`);
  assert.equal(postLogoutMe.status, 401);
  assert.equal(postLogoutMe.body.code, "TOKEN_REVOKED");

  // Re-login issues valid fresh token
  const reLogin = await request(app).post("/api/auth/login").send({
    email: "session@example.com",
    password: "Password123!",
  });
  assert.equal(reLogin.status, 200);

  // Deactivated account gets 403 ACCOUNT_INACTIVE
  store.users[0].isActive = false;
  const inactiveRes = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${reLogin.body.token}`);
  assert.equal(inactiveRes.status, 403);
  assert.equal(inactiveRes.body.code, "ACCOUNT_INACTIVE");
});

test("Auth & API: database outage returns 503 DB_UNAVAILABLE rather than 401 or empty data", async () => {
  const regRes = await request(app).post("/api/auth/register").send({
    name: "DB Test User",
    email: "dboutage@example.com",
    password: "Password123!",
  });

  setDbOutage(true);
  const meOutageRes = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${regRes.body.token}`);
  assert.equal(meOutageRes.status, 503);
  assert.equal(meOutageRes.body.code, "DB_UNAVAILABLE");
});

test("Auth: enforces strong JWT_SECRET in production and rejects weak or placeholder secrets", () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevSecret = process.env.JWT_SECRET;

  try {
    process.env.NODE_ENV = "production";

    for (const weak of [
      "",
      "short-secret",
      "olqinsight-dev-secret",
      "replace-with-a-long-random-secret",
      "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
      "my-changeme-secret-over-32-characters-long",
    ]) {
      process.env.JWT_SECRET = weak;
      assert.throws(() => getJwtSecret(), /JWT_SECRET/);
    }

    process.env.JWT_SECRET = "9f8e7d6c5b4a39281726354433221100fedcba9876543210";
    assert.equal(getJwtSecret(), process.env.JWT_SECRET);
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    process.env.JWT_SECRET = prevSecret;
  }
});

