import { RETENTION as R } from "@/lib/legal/retention";
import { facts, HOST, type LegalDoc } from "./types";

// French only, like the rest of the app.
export type PlatformIdentity = {
  name: string; form: string; number: string; address: string; director: string; email: string;
  /** « droit français » or « droit ivoirien », in the terms. */
  law: "français" | "ivoirien";
};

const identityFacts = (p: PlatformIdentity) => facts([
  ["Nom", p.name], ["Forme juridique", p.form], ["Immatriculation", p.number], ["Adresse", p.address], ["E-mail", p.email],
]);

export function platformNotice(p: PlatformIdentity): LegalDoc {
  return {
    title: "Mentions légales", lead: "Qui édite Studio Booking, et qui l'héberge.",
    sections: [
      { title: "Éditeur", blocks: [identityFacts(p), facts([["Responsable de la publication", p.director]])] },
      { title: "Hébergement", blocks: [facts([["Hébergeur", HOST]])] },
      { title: "Sites des studios", blocks: ["Chaque studio édite son propre site de réservation. Ses mentions légales sont en bas de sa page."] },
      { title: "Vos données", blocks: ["La page [Confidentialité](/confidentialite) explique ce que nous collectons et pourquoi."] },
    ],
  };
}

export function platformPrivacy(p: PlatformIdentity | null): LegalDoc {
  return {
    title: "Confidentialité", lead: "Ce que Studio Booking sait de vous, pourquoi, et pendant combien de temps.",
    sections: [
      { title: "Qui est responsable", blocks: [
        p ? identityFacts(p) : "Studio Booking est un service en cours de lancement, qui n'est pas encore exploité par une société immatriculée. Son identité complète figurera ici dès l'immatriculation. Pour toute question sur vos données, écrivez-nous avec le [formulaire de contact](/#contact).",
        "Cette page concerne les studios et les visiteurs de ce site. Si vous avez réservé une séance, le responsable est le studio : lisez la page Confidentialité de son site.",
      ] },
      { title: "Ce que nous collectons", blocks: [{ list: [
        "Formulaire de contact : nom du studio, ville, e-mail, téléphone et message.",
        "Compte : e-mail, mot de passe chiffré, clés d'accès éventuelles, studios dont vous êtes membre.",
        "Studio : les informations que vous saisissez pour votre page, vos moyens d'encaissement et votre abonnement.",
        "Journal : les actions faites sur les réservations, et les visites de notre équipe dans votre espace.",
      ] }] },
      { title: "Pourquoi", blocks: [{ list: [
        "Répondre à votre demande et vous envoyer un code d'invitation.",
        "Fournir le service prévu au contrat : votre site, votre calendrier, vos e-mails, votre abonnement.",
        "Protéger les comptes et éviter les abus. C'est notre intérêt légitime.",
        "Tenir la comptabilité que la loi demande.",
      ] }] },
      { title: "Qui y a accès", blocks: [
        "Notre équipe, et les entreprises qui font fonctionner le service :",
        { list: [
          "Supabase : base de données et comptes, conservés à Paris, en France.",
          "Vercel : hébergement du site.",
          "Resend : envoi des e-mails.",
          "Stripe : paiements par carte, quand vous les utilisez.",
        ] },
        "Certaines de ces entreprises peuvent traiter des données hors de l'Union européenne et de la Côte d'Ivoire, notamment aux États-Unis, dans le cadre de leurs accords de protection des données.",
      ] },
      { title: "Combien de temps", blocks: [{ list: [
        "Demandes de contact : le temps de vous répondre, puis 12 mois au plus.",
        `Invitations restées sans réponse : ${R.invitationDays} jours après leur expiration.`,
        "Compte et studio : tant que vous utilisez le service. Vous pouvez demander leur suppression.",
        "Paiements de l'abonnement : la durée imposée par les règles comptables.",
      ] }] },
      { title: "Vos droits", blocks: [
        "Vous pouvez demander une copie de vos données, leur correction, leur suppression, ou vous opposer à leur usage.",
        p ? `Écrivez-nous à [${p.email}](mailto:${p.email}).` : "Écrivez-nous avec le [formulaire de contact](/#contact).",
        "Si la réponse ne vous convient pas, vous pouvez saisir la CNIL en France ([cnil.fr](https://www.cnil.fr)) ou l'ARTCI en Côte d'Ivoire ([artci.ci](https://www.artci.ci)).",
      ] },
      { title: "Cookies", blocks: ["Nous utilisons seulement des cookies de connexion, et votre navigateur retient votre choix entre mode clair et mode sombre. Il n'y a ni publicité ni mesure d'audience."] },
    ],
  };
}

/** Draft: a lawyer reads it before PLATFORM_LEGAL is filled in, which publishes it. */
export function platformTerms(p: PlatformIdentity): LegalDoc {
  return {
    title: "Conditions d'utilisation", lead: "Le contrat entre Studio Booking et les studios qui l'utilisent.",
    sections: [
      { title: "Le service", blocks: [
        `${p.name} fournit Studio Booking aux professionnels : un site de réservation à l'image du studio, un calendrier, la gestion des acomptes et l'envoi d'e-mails.`,
        "En créant un studio, vous confirmez agir pour votre activité professionnelle et avoir le pouvoir d'engager le studio.",
      ] },
      { title: "Votre compte", blocks: ["Vous gardez vos accès secrets et choisissez les membres de votre équipe. Vous répondez de ce qu'ils font dans votre espace."] },
      { title: "Votre site", blocks: [{ list: [
        "Vous êtes l'éditeur de votre site : prix, horaires, photos, conditions d'annulation et mentions légales doivent être exacts et à jour.",
        "Vous avez les droits sur les textes, logos et photos que vous publiez.",
        "Le contrat de réservation est conclu entre vous et votre client. Nous n'y sommes pas partie.",
      ] }] },
      { title: "Acomptes", blocks: ["Vos clients paient directement sur votre compte Stripe ou mobile money. Nous ne détenons jamais leur argent. Les remboursements, les litiges et les frais du prestataire de paiement sont à votre charge."] },
      { title: "Abonnement", blocks: [{ list: [
        "Le prix de l'abonnement et la date du prochain paiement sont affichés dans votre espace, page Abonnement.",
        "En cas de retard, nous vous prévenons par e-mail. La réservation en ligne peut être fermée après 14 jours de retard, et au moins 7 jours après un avertissement.",
        "Les réservations déjà prises restent valables et visibles. La réservation en ligne rouvre une fois le paiement reçu.",
        "Un changement de prix vous est annoncé au moins 30 jours avant de s'appliquer.",
      ] }] },
      { title: "Fin du contrat", blocks: [
        "Vous pouvez arrêter à tout moment, pour la fin de la période payée. Nous pouvons arrêter avec un préavis de 30 jours, ou sans préavis en cas de fraude ou d'usage illégal.",
        "Avant la fermeture, vous pouvez demander une copie de vos réservations.",
      ] },
      { title: "Disponibilité", blocks: ["Nous faisons le nécessaire pour que le service fonctionne en continu et que vos données soient en sécurité, sans pouvoir garantir l'absence de toute interruption. Notre responsabilité est limitée aux dommages directs et aux sommes payées au cours des 12 derniers mois, sauf faute lourde ou intentionnelle."] },
      { title: "Données de vos clients", blocks: [
        "Vous êtes responsable du traitement des données de vos clients. Nous sommes votre sous-traitant : nous les traitons seulement pour fournir le service, selon vos instructions, tant que dure le contrat.",
        facts([["Personnes", "Vos clients"], ["Données", "Nom, téléphone, e-mail, réservations, acomptes, messages"], ["Opérations", "Conservation, affichage, envoi d'e-mails, effacement"]]),
        "Nous nous engageons à :",
        { list: [
          "garder ces données confidentielles et les protéger par des mesures adaptées ;",
          "vous aider à répondre aux demandes de vos clients et de l'autorité de contrôle ;",
          "vous prévenir dans les meilleurs délais si une violation touche ces données ;",
          "les effacer ou vous les rendre à la fin du contrat, sauf obligation légale de les garder ;",
          "vous donner les informations qui montrent le respect de ces engagements, et permettre un audit raisonnable.",
        ] },
        "Vous autorisez les sous-traitants suivants : Supabase, Vercel, Resend et Stripe. Nous leur imposons des obligations équivalentes et vous annonçons tout changement à l'avance, pour que vous puissiez vous y opposer.",
        `Les coordonnées de vos clients sont effacées automatiquement ${R.guestYears} ans après leur séance.`,
      ] },
      { title: "Droit applicable", blocks: [
        `Ces conditions suivent le droit ${p.law}. En cas de désaccord, nous cherchons d'abord une solution amiable, avant les tribunaux compétents.`,
        "Un changement important de ces conditions vous est annoncé par e-mail au moins 30 jours avant.",
      ] },
    ],
  };
}
