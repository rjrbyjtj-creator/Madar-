import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const controllerSource = await readFile(new URL("./live.controller.ts", import.meta.url), "utf8");

test("Gemini Live heartbeat opts into Mongoose update pipelines", () => {
  const start = controllerSource.indexOf("export async function heartbeatLiveSession");
  const end = controllerSource.indexOf("export async function closeLiveSession");
  assert.notEqual(start, -1, "heartbeatLiveSession should exist");
  assert.notEqual(end, -1, "closeLiveSession should exist");
  const source = controllerSource.slice(start, end);
  assert.match(source, /\{\s*returnDocument:\s*"after",\s*updatePipeline:\s*true\s*\}/);
});

test("Gemini Live close opts into Mongoose update pipelines", () => {
  const start = controllerSource.indexOf("export async function closeLiveSession");
  assert.notEqual(start, -1, "closeLiveSession should exist");
  const source = controllerSource.slice(start);
  assert.match(source, /\{\s*returnDocument:\s*"after",\s*updatePipeline:\s*true\s*\}/);
});
