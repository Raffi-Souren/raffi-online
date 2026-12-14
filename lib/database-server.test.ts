import assert from "node:assert/strict"
import test from "node:test"
import { getDatabaseUrl } from "./database-server"

const shared = "postgres://user:pass@primary-pooler.example.test/portfolio?sslmode=require"
const isolated = "postgres://user:pass@branch.example.test/portfolio"
const preview = { VERCEL_ENV: "preview", DATABASE_URL: shared }

test("preview never inherits a shared database or accepts an alias for it", () => {
  for (const url of [
    undefined, " ", "invalid", shared, ` ${shared} `,
    "postgresql://other:pass@primary.example.test:5432/portfolio",
    "postgres://other:pass@primary-pooler.example.test/portfolio?connect_timeout=10",
  ]) {
    assert.equal(getDatabaseUrl({ ...preview, PREVIEW_DATABASE_URL: url }), null)
  }
})

test("previews can use a separate endpoint or database", () => {
  for (const url of [isolated, "postgres://user:pass@primary.example.test/preview"]) {
    assert.equal(getDatabaseUrl({ ...preview, PREVIEW_DATABASE_URL: ` ${url} ` }), url)
    assert.equal(getDatabaseUrl({ VERCEL_ENV: "preview", PREVIEW_DATABASE_URL: url }), url)
  }
})

test("production, development and local servers use only DATABASE_URL", () => {
  for (const VERCEL_ENV of ["production", "development", undefined]) {
    const config = { VERCEL_ENV, PREVIEW_DATABASE_URL: isolated }
    assert.equal(getDatabaseUrl(config), null)
    assert.equal(getDatabaseUrl({ ...config, DATABASE_URL: shared }), shared)
  }
})
