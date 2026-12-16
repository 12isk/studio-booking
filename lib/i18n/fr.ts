export const fr = {
  app: { name: "Studio Booking", tagline: "Le site de réservation de votre studio, avec acompte par carte et mobile money." },
  auth: {
    title: "Connexion", subtitle: "Accès réservé aux studios", or: "ou", email: "E-mail", password: "Mot de passe", signIn: "Se connecter",
    magicLink: "Recevoir un lien de connexion", linkSent: "Si un compte existe pour cet e-mail, un lien vient d'être envoyé.",
    linkError: "Envoi impossible pour le moment. Réessayez dans une minute.",
    error: "E-mail ou mot de passe incorrect.", signOut: "Se déconnecter",
  },
  dashboard: { title: "Vos studios", empty: "Aucun studio pour l'instant.", draft: "Brouillon", live: "En ligne", suspended: "Suspendu" },
  studio: { book: "Réserver", rooms: "Salles", contact: "Contact", comingSoon: "Réservation en ligne bientôt disponible." },
  landing: {
    headline: "Les réservations de votre studio, acompte encaissé",
    sub: "Un site de réservation à vos couleurs. Vos clients choisissent une salle et un créneau, puis versent l'acompte par carte ou mobile money, directement sur votre compte.",
    factPay: "Carte et mobile money", factMarkets: "France et Côte d'Ivoire", factPayout: "Acompte versé au studio",
    passLabel: "Pass de session", passRoom: "Studio A", passStudio: "Studio Démo Abidjan", passDate: "Sam. 19 déc.",
    passTime: "19:00 – 23:00", passGuest: "Kader Touré", passDeposit: "Acompte", passAmount: "15 000 F CFA",
    passMethod: "Payé par Wave", passRef: "R-4K7Q", footer: "Réservation en ligne pour studios d'enregistrement",
  },
  shell: { studios: "Studios", account: "Compte", host: "Adresse", status: "Statut", hint: "Le calendrier et les réservations arrivent ici." },
} as const;
export type Dictionary = { [K in keyof typeof fr]: { [P in keyof (typeof fr)[K]]: string } };
