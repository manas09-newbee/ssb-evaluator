const test = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");

const {
  app,
  resetState,
  setGoogleVerifyMock,
} = require("./helpers/testHarness");

test.beforeEach(() => {
  resetState();
});

test("Auth: change-password validates current/new password, rotates JWT, revokes old sessions, and rejects Google-only accounts", async () => {
  const regRes = await request(app).post("/api/auth/register").send({
    name: "Password Cadet",
    email: "pwchange@example.com",
    password: "OldPassword123!",
  });
  assert.equal(regRes.status, 201);
  const oldToken = regRes.body.token;

  // Reject unauthenticated
  const unauth = await request(app).put("/api/auth/change-password").send({
    currentPassword: "OldPassword123!",
    newPassword: "NewPassword456!",
  });
  assert.equal(unauth.status, 401);

  // Reject wrong current password with 400 (not 401, so client doesn't force logout)
  const wrongCurrent = await request(app)
    .put("/api/auth/change-password")
    .set("Authorization", `Bearer ${oldToken}`)
    .send({
      currentPassword: "WrongPassword123!",
      newPassword: "NewPassword456!",
    });
  assert.equal(wrongCurrent.status, 400);
  assert.equal(wrongCurrent.body.code, "INVALID_CURRENT_PASSWORD");

  // Reject short new password
  const shortNew = await request(app)
    .put("/api/auth/change-password")
    .set("Authorization", `Bearer ${oldToken}`)
    .send({
      currentPassword: "OldPassword123!",
      newPassword: "short",
    });
  assert.equal(shortNew.status, 400);

  // Reject identical new password
  const sameNew = await request(app)
    .put("/api/auth/change-password")
    .set("Authorization", `Bearer ${oldToken}`)
    .send({
      currentPassword: "OldPassword123!",
      newPassword: "OldPassword123!",
    });
  assert.equal(sameNew.status, 400);
  assert.equal(sameNew.body.code, "PASSWORD_UNCHANGED");

  // Successful password update rotates JWT
  const okRes = await request(app)
    .put("/api/auth/change-password")
    .set("Authorization", `Bearer ${oldToken}`)
    .send({
      currentPassword: "OldPassword123!",
      newPassword: "NewPassword456!",
    });
  assert.equal(okRes.status, 200);
  assert.ok(okRes.body.token);
  assert.notEqual(okRes.body.token, oldToken);
  assert.equal(okRes.body.password, undefined);

  // Old JWT is invalidated
  const oldMe = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${oldToken}`);
  assert.equal(oldMe.status, 401);
  assert.equal(oldMe.body.code, "TOKEN_REVOKED");

  // New JWT works
  const newMe = await request(app)
    .get("/api/auth/me")
    .set("Authorization", `Bearer ${okRes.body.token}`);
  assert.equal(newMe.status, 200);

  // Old password rejected, new password accepted on login
  const oldLogin = await request(app).post("/api/auth/login").send({
    email: "pwchange@example.com",
    password: "OldPassword123!",
  });
  assert.equal(oldLogin.status, 401);

  const newLogin = await request(app).post("/api/auth/login").send({
    email: "pwchange@example.com",
    password: "NewPassword456!",
  });
  assert.equal(newLogin.status, 200);

  // Google-only account cannot change local password
  setGoogleVerifyMock(async () => ({
    sub: "google-sub-pwcheck",
    email: "googleonlypw@example.com",
    email_verified: true,
    name: "Google Only",
    iss: "https://accounts.google.com",
    aud: process.env.GOOGLE_CLIENT_ID,
  }));
  const gRes = await request(app)
    .post("/api/auth/google")
    .send({ token: "valid-google-token" });
  const gChange = await request(app)
    .put("/api/auth/change-password")
    .set("Authorization", `Bearer ${gRes.body.token}`)
    .send({
      currentPassword: "AnyPassword1!",
      newPassword: "NewPassword456!",
    });
  assert.equal(gChange.status, 400);
  assert.equal(gChange.body.code, "GOOGLE_ONLY_ACCOUNT");
});
