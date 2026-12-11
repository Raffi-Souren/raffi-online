import tapeShelf from "./tape-shelf"
import gearAnatomy from "./gear-anatomy"
import research from "./research"
import researchArchitecture from "./research-architecture"
import projects from "./projects"

/** The experiments on the Lab's shelf, in order. */
export const LAB_POSTS = [tapeShelf, projects, research, researchArchitecture] as const
/** Off the shelf, but their links still open them. */
export const ARCHIVED_LAB_POSTS = [gearAnatomy] as const
export const ALL_LAB_POSTS = [...LAB_POSTS, ...ARCHIVED_LAB_POSTS] as const
export type LabPost = (typeof ALL_LAB_POSTS)[number]
export type LabSlug = LabPost["slug"]
export const DEFAULT_LAB_SLUG: LabSlug = "tape-shelf"

export function getLabPost(slug: string) {
  return ALL_LAB_POSTS.find((post) => post.slug === slug)
}

export function isArchivedLabPost(slug: string): boolean {
  return ARCHIVED_LAB_POSTS.some((post) => post.slug === slug)
}

export function labSlugFromPath(pathname: string): LabSlug | null {
  const match = /^\/lab\/([^/]+)\/?$/.exec(pathname)
  return match ? getLabPost(match[1])?.slug ?? null : null
}
