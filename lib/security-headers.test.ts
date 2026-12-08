import { test } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"

const root = process.cwd()
const config = fs.readFileSync(path.join(root, "next.config.mjs"), "utf8")

test("every page carries the security headers, CSP included", () => {
  for (const name of ["X-Content-Type-Options", "Referrer-Policy", "X-Frame-Options", "Content-Security-Policy", "Permissions-Policy", "Strict-Transport-Security"]) {
    assert.ok(config.includes(`key: '${name}'`), `${name} is set`)
  }
  for (const directive of ["frame-ancestors 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'"]) {
    assert.ok(config.includes(directive), `CSP has ${directive}`)
  }
  assert.match(config, /max-age=63072000; includeSubDomains/)
})

test("Permissions-Policy turns off what the site never uses and leaves what the World and players need", () => {
  const policy = /key: 'Permissions-Policy',\s*value: '([^']+)'/.exec(config)?.[1] ?? ""
  for (const off of ["camera=()", "microphone=()", "geolocation=()", "payment=()"]) assert.ok(policy.includes(off), off)
  for (const kept of ["gamepad", "fullscreen", "autoplay", "accelerometer", "gyroscope", "clipboard-write", "encrypted-media"]) {
    assert.ok(!policy.includes(kept), `${kept} stays allowed`)
  }
})

test("security.txt names a private way to report and hasn't expired", () => {
  const text = fs.readFileSync(path.join(root, "public", ".well-known", "security.txt"), "utf8")
  assert.match(text, /^Contact: https:\/\//m)
  const expires = /^Expires: (.+)$/m.exec(text)?.[1]
  assert.ok(expires && Date.parse(expires) > Date.now(), "Expires is in the future")
  assert.ok(Date.parse(expires!) - Date.now() < 400 * 86_400_000, "and within about a year, as RFC 9116 asks")
})
