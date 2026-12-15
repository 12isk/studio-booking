export const fr = {
  app: { name: "Studio Booking", tagline: "Le site de réservation de votre studio, avec acompte par carte et mobile money." },
  auth: {
    title: "Connexion", email: "E-mail", password: "Mot de passe", signIn: "Se connecter",
    magicLink: "Recevoir un lien de connexion", linkSent: "Si un compte existe pour cet e-mail, un lien vient d'être envoyé.",
    linkError: "Envoi impossible pour le moment. Réessayez dans une minute.",
    error: "E-mail ou mot de passe incorrect.", signOut: "Se déconnecter",
  },
  dashboard: { title: "Vos studios", empty: "Aucun studio pour l'instant.", draft: "Brouillon", live: "En ligne", suspended: "Suspendu" },
  studio: { book: "Réserver", rooms: "Salles", contact: "Contact", comingSoon: "Réservation en ligne bientôt disponible." },
} as const;
export type Dictionary = { [K in keyof typeof fr]: { [P in keyof (typeof fr)[K]]: string } };
