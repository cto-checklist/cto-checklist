/**
 * Facts about the site that only the owner can decide.
 * Everything marked CONFIRM is a placeholder until Rodric sets it.
 */
export const site = {
  name: "The Ultimate CTO Checklist",
  short: "CTO Checklist",
  description:
    "An engineering audit your coding agent can run. Every check says what good looks like, how to prove it and how to fix it.",
  author: "Rodric Haddad",
  /** The public repository. */
  repoUrl: "https://github.com/cto-checklist/cto-checklist",
  /** CONFIRM: where "talk to Rodric" goes (a booking page, an email form or a profile). */
  contactUrl: "/contact/",
  /** CONFIRM: Rodric's profile link. Empty hides it. */
  authorUrl: "",
  /** CONFIRM: the hosted app address. */
  cloudUrl: "https://app.cto-checklist.com",
  /** The public contact address. Empty shows "being set up" on the contact page. */
  contactEmail: "hello@cto-checklist.com",
  /**
   * CONFIRM: prices. null shows "Talk to us". Proposed numbers are in the
   * launch notes, not here, so nothing is promised by accident.
   */
  prices: { guidedAudit: null as string | null, cloudTeam: null as string | null },
  /** The npm package name the CLI will be published under. */
  pkg: "cto-checklist",
};
