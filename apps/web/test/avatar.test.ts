import { test } from "node:test";
import assert from "node:assert/strict";
import { avatarImageOf, avatarSeedOf, isGithubAvatar } from "../lib/avatar";

const GH = "https://avatars.githubusercontent.com/u/123?v=4";

test("only GitHub's avatar host counts as a photo", () => {
  assert.equal(isGithubAvatar(GH), true);
  assert.equal(isGithubAvatar("http://avatars.githubusercontent.com/u/1"), false);
  assert.equal(isGithubAvatar("https://evil.example/avatars.githubusercontent.com/u/1"), false);
  assert.equal(isGithubAvatar("https://avatars.githubusercontent.com.evil.example/u/1"), false);
  assert.equal(isGithubAvatar(null), false);
});

test("the GitHub photo is the default, the generated avatar the choice and the fallback", () => {
  assert.equal(avatarImageOf({ image: GH }), GH);
  assert.equal(avatarImageOf({ image: GH, settings: {} }), GH);
  assert.equal(avatarImageOf({ image: GH, settings: { avatarSource: "github" } }), GH);
  assert.equal(avatarImageOf({ image: GH, settings: { avatarSource: "generated" } }), null);
  assert.equal(avatarImageOf({ image: null }), null);
  assert.equal(avatarImageOf({ image: "https://example.com/me.png" }), null);
});

test("the generated seed is the saved one, else the user id", () => {
  assert.equal(avatarSeedOf({ id: "u1" }), "u1");
  assert.equal(avatarSeedOf({ id: "u1", avatarSeed: "abc" }), "abc");
});
