// Owner setup and reauthorization. Run locally with "node scripts/spotify-connect.mjs".
// The registered redirect URI is http://127.0.0.1:4317/callback. This flow
// requests playlist-read-private to list playlists. No client secret, token file or visitor login.
import { createHash, randomBytes } from "node:crypto"
import { createServer } from "node:http"
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"

const { projectId, projectName } = JSON.parse(readFileSync(".vercel/project.json", "utf8"))
if (projectName !== "v0-raffisourenkhatchadourian-clone") throw new Error("Check the linked project")
const host = "127.0.0.1:4317"
const origin = "http://" + host
const callback = origin + "/callback"
const nonce = () => randomBytes(32).toString("base64url")
const formKey = nonce()
let pending
let busy = false
const server = createServer(async (req, res) => {
  function finish(status, body, redirect) {
    res.writeHead(status, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store", "Referrer-Policy": "same-origin",
      "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://accounts.spotify.com",
      ...(redirect ? { Location: redirect } : {}),
    })
    res.end(body)
  }
  if (req.headers.host !== host || req.socket.remoteAddress !== "127.0.0.1") return finish(403, "Local connections only.")
  if (busy) return finish(409, "Finishing the connection.")
  if (req.method === "GET" && req.url === "/") {
    return finish(200, `<!doctype html><title>Raffi Computer · Spotify</title><h1>Connect my public playlists</h1>
      <p>Connect RAF to the protected Raffi Computer preview. Read-only access includes your profile, followers and private playlists. No editing or playback access.</p>
      <p>Only your public monthly playlists and selected picks will be linked. Revoke access in Spotify under Account → Apps.</p>
      <form action="/connect" method="post">
      <input type="hidden" name="nonce" value="${formKey}">
      <label>Public client ID <input required pattern="[a-f0-9]{32}" name="id" autocomplete="off" size="34"></label>
      <button>Continue to Spotify</button></form>`)
  }
  if (req.method === "POST" && req.url === "/connect" && req.headers.origin === origin) {
    let body = ""
    for await (const chunk of req) {
      body += chunk
      if (body.length > 1024) return finish(400, "Invalid form.")
    }
    const form = new URLSearchParams(body)
    const id = form.get("id")
    if (form.get("nonce") !== formKey || !/^[a-f0-9]{32}$/.test(id)) return finish(400, "Check the public client ID.")
    const state = nonce(), verifier = nonce()
    pending = { state, verifier, id }
    const params = new URLSearchParams({
      response_type: "code", scope: "playlist-read-private", client_id: id, redirect_uri: callback, state, code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    })
    return finish(303, "", "https://accounts.spotify.com/authorize?" + params)
  }
  if (req.method !== "GET" || !req.url.startsWith("/callback?")) return finish(404, "Not found")
  const query = new URL(req.url, origin).searchParams
  if (!pending || pending.state !== query.get("state")) return finish(403, "This connection is no longer pending.")
  const { verifier, id } = pending
  pending = undefined
  if (!query.get("code")) return finish(403, "Authorization declined.")
  busy = true
  let step = "token exchange"
  try {
    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(9000),
      body: new URLSearchParams({
        grant_type: "authorization_code", code: query.get("code"),
        redirect_uri: callback, client_id: id, code_verifier: verifier,
      }),
    })
    const auth = await response.json()
    if (!response.ok || !auth.refresh_token || !auth.access_token || auth.scope?.trim() !== "playlist-read-private") throw Error()
    const options = () => ({
      headers: { Authorization: "Bearer " + auth.access_token }, redirect: "error", signal: AbortSignal.timeout(9000),
    })
    step = "owner check"
    const me = await fetch("https://api.spotify.com/v1/me", options())
    if (!me.ok || (await me.json()).id !== "121052041") throw Error()
    step = "public playlist access"
    const result = await fetch("https://api.spotify.com/v1/me/playlists?limit=1", options())
    if (!result.ok) {
      step += " (HTTP " + result.status + ")"
      throw Error()
    }
    if (!Array.isArray((await result.json()).items)) throw Error()
    step = "Vercel Preview configuration"
    execFileSync("npm", ["exec", "--yes", "--package=vercel", "--", "vercel", "env", "add", "SPOTIFY_OWNER",
      "--project", projectId, "--environment", "preview", "--sensitive", "--yes", "--non-interactive",
      ...(process.argv.includes("--reconnect") ? ["--force"] : []),
    ], {
      input: JSON.stringify({ id, refresh: auth.refresh_token, key: nonce() }),
      stdio: ["pipe", "ignore", "pipe"], timeout: 45000,
    })
    finish(200, "<h1>Connected to Spotify</h1><p>Only your public playlists will be shown. Deploy a protected preview to use the new connection.</p>")
    process.stdout.write("Public playlist access verified and configured on Preview.\n")
    server.close()
  } catch {
    busy = false
    finish(500, "Could not complete " + step + ". Return to the local setup page to retry.")
    process.stderr.write("Connection failed at " + step + ".\n")
  }
})
server.listen(4317, "127.0.0.1", () => process.stdout.write("Open " + origin + "/ in the in-app browser.\n"))
setTimeout(() => server.close(), 10 * 60 * 1000).unref()
