import type { Dictionary } from "./fr";
export const en: Dictionary = {
  app: { name: "Studio Booking", tagline: "Your studio's booking site, with card and mobile money deposits." },
  auth: {
    title: "Sign in", email: "Email", password: "Password", signIn: "Sign in",
    magicLink: "Email me a sign-in link", linkSent: "If an account exists for this email, a link is on its way.",
    linkError: "Could not send the link right now. Try again in a minute.",
    error: "Wrong email or password.", signOut: "Sign out",
  },
  dashboard: { title: "Your studios", empty: "No studios yet.", draft: "Draft", live: "Live", suspended: "Suspended" },
  studio: { book: "Book", rooms: "Rooms", contact: "Contact", comingSoon: "Online booking coming soon." },
};
