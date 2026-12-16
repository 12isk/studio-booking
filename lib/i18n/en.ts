import type { Dictionary } from "./fr";
export const en: Dictionary = {
  app: { name: "Studio Booking", tagline: "Your studio's booking site, with card and mobile money deposits." },
  auth: {
    title: "Sign in", subtitle: "For studio teams", or: "or", email: "Email", password: "Password", signIn: "Sign in",
    magicLink: "Email me a sign-in link", linkSent: "If an account exists for this email, a link is on its way.",
    linkError: "Could not send the link right now. Try again in a minute.",
    error: "Wrong email or password.", signOut: "Sign out",
  },
  dashboard: { title: "Your studios", empty: "No studios yet.", draft: "Draft", live: "Live", suspended: "Suspended" },
  studio: { book: "Book", rooms: "Rooms", contact: "Contact", comingSoon: "Online booking coming soon." },
  landing: {
    headline: "Your studio's bookings, deposit included",
    sub: "A booking site in your colours. Clients pick a room and a slot, then pay the deposit by card or mobile money, straight to your account.",
    factPay: "Card and mobile money", factMarkets: "France and Côte d'Ivoire", factPayout: "Deposit paid to the studio",
    passLabel: "Session pass", passRoom: "Studio A", passStudio: "Studio Démo Abidjan", passDate: "Sat 19 Dec",
    passTime: "19:00 – 23:00", passGuest: "Kader Touré", passDeposit: "Deposit", passAmount: "15,000 XOF",
    passMethod: "Paid with Wave", passRef: "R-4K7Q", footer: "Online booking for recording studios",
  },
  shell: { studios: "Studios", account: "Account", host: "Address", status: "Status", hint: "The calendar and bookings will live here." },
};
