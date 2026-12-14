// Public links only. Keep the initial shelf useful offline and on deployments
// without an owner connection. Live sync replaces it, including removals.
export const RAF_SPOTIFY_ID = "121052041"
export const SPOTIFY_PROFILE = "https://open.spotify.com/user/" + RAF_SPOTIFY_ID + "/playlists"
export const spotifyLink = (id: string) => "https://open.spotify.com/playlist/" + id
export type PlaylistLink = { name: string; url: string }
export type SpotifyShelf = { months: PlaylistLink[]; picks: PlaylistLink[] }

function links(rows: [string, string][]): PlaylistLink[] {
  return rows.map(([name, id]) => ({ name, url: spotifyLink(id) }))
}

export const PUBLIC_PLAYLISTS: SpotifyShelf = {
  months: links([
    ["Dec 2026", "5VRCOAW7CvorToTyUdamdl"],
    ["Nov 2026", "49fGuXe8kbBTpP4mDf1wvW"],
    ["Oct 2026", "7Az4kxJarpJ9Z2gdm7WnEI"],
    ["Sept 2026", "7JIc6tlp79KerMjAs38fla"],
    ["Aug 2026", "4H9TxDQyFntuuAlUkaG4po"],
    ["June 2026", "50xeawoK52ZdeeDSoEhJ5x"],
    ["April-May-2026", "4FODZVbf1JBK0Ebl74JYdQ"],
    ["March 2026", "0H0xcZwA2i0RqZ8n3FPeN4"],
    ["Feb 2026", "4Yo0DOGFF6RtUo8GlOYnQ5"],
  ]),
  picks: links([
    ["Raf 25 set", "4u0JzPsU7SbkH13JZaJnKg"],
    ["Caviar & Martinis", "7vU5dno40AkCfT6TvM6zts"],
    ["morning mudd", "2Hyoh81pFzsAjR03RM7Fjb"],
    ["Nas x Futura HH50 Record", "0FZAd8Fj6f5DLtWmjY6bS3"],
    ["dancehall", "4kqj1OS0Hymngj3oHBhiPp"],
    ["Escondido", "3s4sFXukd3cPamTQqlgUx0"],
  ]),
}
