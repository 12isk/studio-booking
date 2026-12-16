export const fr = {
  app: { name: "Studio Booking", tagline: "Le site de réservation de votre studio, avec acompte par carte et mobile money." },
  auth: {
    title: "Connexion", subtitle: "Accès réservé aux studios", or: "ou", email: "E-mail", password: "Mot de passe", signIn: "Se connecter",
    magicLink: "Recevoir un lien de connexion", linkSent: "Si un compte existe pour cet e-mail, un lien vient d'être envoyé.",
    linkError: "Envoi impossible pour le moment. Réessayez dans une minute.",
    error: "E-mail ou mot de passe incorrect.", signOut: "Se déconnecter",
  },
  dashboard: { title: "Vos studios", empty: "Aucun studio pour l'instant.", draft: "Brouillon", live: "En ligne", suspended: "Suspendu" },
  studio: { book: "Réserver", rooms: "Salles", contact: "Contact", comingSoon: "Réservation en ligne bientôt disponible.", openNow: "Ouvert", openUntil: "jusqu'à {time}", closedNow: "Fermé", opensAt: "ouvre à {time}" },
  booking: {
    title: "Réserver", offering: "Prestation", room: "Salle", duration: "Durée", day: "Jour", time: "Heure",
    details: "Vos coordonnées", name: "Nom", phone: "Téléphone", email: "E-mail", note: "Message pour le studio",
    addons: "Options", perHour: "/ h", from: "à partir de", change: "Modifier", noSlots: "Aucun créneau libre ce jour-là.",
    submit: "Bloquer ce créneau", total: "Total", deposit: "Acompte", balance: "Reste à payer au studio",
    heldTitle: "Créneau bloqué", heldBody: "Votre créneau est réservé pendant {minutes} minutes. Le paiement de l'acompte en ligne arrive très bientôt.",
    reference: "Référence", session: "Votre session", depositNow: "Acompte à verser", heldFor: "Bloqué {minutes} min", hours: "Horaires", closed: "Fermé", hoursUnit: "h",
    errors: {
      limit: "Vous avez déjà un créneau en attente. Terminez-le ou attendez quelques minutes.",
      invalid: "Vérifiez les champs du formulaire.", phone: "Numéro de téléphone invalide.",
      offering: "Cette prestation n'est pas disponible dans cette salle.", duration: "Durée non disponible.",
      slot: "Ce créneau n'est plus disponible.", pricing: "Montant trop faible pour un paiement en ligne.",
      slot_taken: "Quelqu'un vient de réserver ce créneau. Choisissez-en un autre.", unavailable: "Réservation indisponible pour le moment.",
    },
  },
  weekdays: { 1: "Lundi", 2: "Mardi", 3: "Mercredi", 4: "Jeudi", 5: "Vendredi", 6: "Samedi", 7: "Dimanche" },
  cal: {
    calendar: "Calendrier", day: "Jour", week: "Semaine", today: "Aujourd'hui", prev: "Précédent", next: "Suivant",
    newBooking: "Nouvelle réservation", blocks: "Blocages", allStudios: "Tous les studios", owner: "Propriétaire", staff: "Équipe",
    hold: "En attente de paiement", pending_approval: "À valider", confirmed: "Confirmée", blocked: "Bloqué", empty: "Aucune réservation",
    room: "Salle", allRooms: "Toutes les salles", date: "Date", start: "Début", end: "Fin", guest: "Client", price: "Prix total",
    status: "Statut", save: "Enregistrer", reason: "Motif", add: "Ajouter", remove: "Supprimer", countOne: "réservation", countMany: "réservations", upcoming: "À venir", sessions: "Sessions du jour", emptyDay: "Aucune session ce jour-là", addBooking: "Ajouter une réservation",
    saved: "Enregistré.", taken: "Ce créneau chevauche une autre réservation.", invalid: "Vérifiez les champs.",
    failed: "Enregistrement impossible.", sameTime: "Le début et la fin sont identiques.", dstGap: "Cette heure n'existe pas ce jour-là (changement d'heure).", noBlocks: "Aucun blocage à venir.",
    manualHint: "Réservation prise par téléphone ou sur place. Pas d'acompte en ligne.",
  },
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
type Strings<T> = { [K in keyof T]: T[K] extends string ? string : Strings<T[K]> };
export type Dictionary = Strings<typeof fr>;
