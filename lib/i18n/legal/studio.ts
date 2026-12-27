import { RETENTION as R } from "@/lib/legal/retention";
import { EU_AUTHORITIES, facts, HOST, HOST_EN, type LegalDoc } from "./types";

export type StudioFacts = {
  name: string; country: string; contactEmail: string | null; contactPhone: string | null; address: string | null;
  legalName: string | null; legalForm: string | null; legalNumber: string | null; legalAddress: string | null; director: string | null;
};
type Locale = "fr" | "en";

export function studioNotice(s: StudioFacts, locale: Locale): LegalDoc {
  const ci = s.country === "CI";
  if (locale === "en") {
    return {
      title: "Legal notice", lead: "Who runs this site, and who hosts it.", pictures: ["mic"],
      sections: [
        { title: "Publisher", blocks: [facts([
          ["Studio", s.name], ["Legal name", s.legalName], ["Legal form", s.legalForm], [ci ? "RCCM number" : "SIRET number", s.legalNumber],
          ["Registered address", s.legalAddress ?? s.address], ["Responsible for the site", s.director], ["Email", s.contactEmail], ["Phone", s.contactPhone],
        ])] },
        { title: "Hosting", blocks: [
          "The site runs on Studio Booking, the online booking service the studio uses.",
          facts([["Host", HOST_EN]]),
        ] },
        { title: "Bookings", blocks: [
          "You book with the studio, and your deposit goes straight to the studio. Studio Booking is not a party to the booking and never holds your money.",
          "The cancellation terms are shown on the [My bookings](/mes-reservations) page.",
        ] },
        { title: "Your data", blocks: ["The [privacy page](/confidentialite) says what we collect and why."] },
      ],
    };
  }
  return {
    title: "Mentions légales", lead: "Qui édite ce site, et qui l'héberge.", pictures: ["mic"],
    sections: [
      { title: "Éditeur", blocks: [facts([
        ["Studio", s.name], ["Nom légal", s.legalName], ["Forme juridique", s.legalForm], [ci ? "Numéro RCCM" : "Numéro SIRET", s.legalNumber],
        ["Adresse du siège", s.legalAddress ?? s.address], ["Responsable de la publication", s.director], ["E-mail", s.contactEmail], ["Téléphone", s.contactPhone],
      ])] },
      { title: "Hébergement", blocks: [
        "Le site fonctionne avec Studio Booking, le service de réservation en ligne utilisé par le studio.",
        facts([["Hébergeur", HOST]]),
      ] },
      { title: "Réservations", blocks: [
        "Vous réservez auprès du studio, et votre acompte lui est versé directement. Studio Booking n'est pas partie à la réservation et ne détient jamais votre argent.",
        "Les conditions d'annulation sont affichées sur la page [Mes réservations](/mes-reservations).",
      ] },
      { title: "Vos données", blocks: ["La page [Confidentialité](/confidentialite) explique ce que nous collectons et pourquoi."] },
    ],
  };
}

export function studioPrivacy(s: StudioFacts, locale: Locale): LegalDoc {
  const ci = s.country === "CI";
  if (locale === "en") {
    return {
      title: "Privacy", lead: "Your name, phone and email are used to handle your booking. Nothing else, and they are never sold.", pictures: ["speaker", "cable"],
      figures: [[String(R.guestYears), "years after the session, your details are erased"], [String(R.emailMonths), "months for the list of emails sent"], [String(R.codeHours), "hours for the codes to find a booking"]],
      sections: [
        { title: "Who is responsible", blocks: [
          "The studio decides how your data is used. Studio Booking handles it on the studio's behalf, to run this site.",
          facts([["Studio", s.legalName ?? s.name], ["Address", s.legalAddress ?? s.address], ["Email", s.contactEmail], ["Phone", s.contactPhone]]),
        ] },
        { title: "What we collect", blocks: [{ list: [
          "Your name, phone number and email address. Without them, the studio can't take your booking.",
          "Your booking: room, service, date, price, deposit, and the message you may leave for the studio.",
          ci ? "The details of the deposit and of any refund, such as the reference or number used to pay." : "The details of the deposit and of any refund. Your card number is entered on Stripe's page: neither the studio nor Studio Booking sees it.",
        ] }] },
        { title: "Why", blocks: [{ list: [
          "To make your booking, take the deposit, and send you confirmations and reminders. This is needed for the contract between you and the studio.",
          "To protect the site and avoid double or false bookings. This is the studio's legitimate interest.",
          "To keep the accounts the law asks for. This is a legal obligation.",
        ] }, "You get no advertising, and no decision about you is made by a machine alone."] },
        { title: "Who sees it", blocks: [
          "The studio's team, and the companies that make the site work:",
          { list: [
            "Supabase: database, stored in Paris, France.",
            "Vercel: website hosting.",
            "Resend: sending emails.",
            ...(ci ? [] : ["Stripe: card payments and refunds."]),
          ] },
          ci ? "Your data is therefore stored outside Côte d'Ivoire. Some of these companies may also handle it in the United States, under the European Commission's standard contractual clauses or, for certified companies, the EU-US Data Privacy Framework. You can ask the studio for details."
             : "Some of these companies may handle data outside the European Union, in particular in the United States, under the European Commission's standard contractual clauses or, for certified companies, the EU-US Data Privacy Framework. You can ask the studio for details.",
        ] },
        { title: "How long", blocks: [{ list: [
          `Your details on a booking: ${R.guestYears} years after the session. They are then erased; the date and amounts stay, without your name.`,
          `The list of emails sent to you: ${R.emailMonths} months.`,
          `The codes used to find your bookings: ${R.codeHours} hours.`,
        ] }] },
        { title: "Your rights", blocks: [
          "You can erase your details yourself at any time on the [My bookings](/mes-reservations) page, once your sessions and refunds are over.",
          "You can also ask the studio for a copy of your data, a correction, its deletion, or object to its use. It answers within one month. Its contact details are at the top of this page.",
          ci ? `Law no. 2013-450 of 19 June 2013 on the protection of personal data gives you these rights. If the answer doesn't satisfy you, you can turn to ARTCI, the Ivorian data protection authority: [artci.ci](https://www.artci.ci). When the European GDPR (Regulation (EU) 2016/679) applies to your data, for example because the studio offers its sessions to people in the European Union, you also have the rights it gives, including restriction and portability, and you can complain to the [authority of your EU country](${EU_AUTHORITIES}).`
             : `The European GDPR (Regulation (EU) 2016/679) gives you these rights, along with restriction and portability. If the answer doesn't satisfy you, you can complain to the CNIL, the French data protection authority ([cnil.fr](https://www.cnil.fr)), or to the [authority of the EU country](${EU_AUTHORITIES}) where you live or work.`,
        ] },
        { title: "Cookies", blocks: ["This site uses one cookie, when you look up your bookings: it keeps you signed in for 30 minutes. The site can't show your bookings without it, so European rules don't require your consent. There is no advertising or audience tracking."] },
      ],
    };
  }
  return {
    title: "Confidentialité", lead: "Votre nom, votre téléphone et votre e-mail servent à gérer votre réservation. Rien d'autre, et ils ne sont jamais vendus.", pictures: ["speaker", "cable"],
    figures: [[String(R.guestYears), "ans après la séance, vos coordonnées sont effacées"], [String(R.emailMonths), "mois pour la liste des messages envoyés"], [String(R.codeHours), "heures pour les codes de recherche"]],
    sections: [
      { title: "Qui est responsable", blocks: [
        "Le studio décide de l'usage de vos données. Studio Booking les traite pour son compte, afin de faire fonctionner ce site.",
        facts([["Studio", s.legalName ?? s.name], ["Adresse", s.legalAddress ?? s.address], ["E-mail", s.contactEmail], ["Téléphone", s.contactPhone]]),
      ] },
      { title: "Ce que nous collectons", blocks: [{ list: [
        "Votre nom, votre numéro de téléphone et votre adresse e-mail. Sans eux, le studio ne peut pas prendre votre réservation.",
        "Votre réservation : salle, prestation, date, prix, acompte, et le message que vous laissez éventuellement au studio.",
        ci ? "Les informations sur l'acompte et sur un éventuel remboursement, comme la référence ou le numéro utilisé pour payer." : "Les informations sur l'acompte et sur un éventuel remboursement. Votre numéro de carte est saisi sur la page de Stripe : ni le studio ni Studio Booking ne le voient.",
      ] }] },
      { title: "Pourquoi", blocks: [{ list: [
        "Pour enregistrer votre réservation, encaisser l'acompte et vous envoyer confirmations et rappels. C'est nécessaire au contrat entre vous et le studio.",
        "Pour protéger le site et éviter les réservations en double ou fausses. C'est l'intérêt légitime du studio.",
        "Pour tenir la comptabilité que la loi demande. C'est une obligation légale.",
      ] }, "Vous ne recevez aucune publicité, et aucune décision vous concernant n'est prise par une machine seule."] },
      { title: "Qui y a accès", blocks: [
        "L'équipe du studio, et les entreprises qui font fonctionner le site :",
        { list: [
          "Supabase : base de données, conservée à Paris, en France.",
          "Vercel : hébergement du site.",
          "Resend : envoi des e-mails.",
          ...(ci ? [] : ["Stripe : paiements par carte et remboursements."]),
        ] },
        ci ? "Vos données sont donc conservées hors de Côte d'Ivoire. Certaines de ces entreprises peuvent aussi les traiter aux États-Unis, selon les clauses contractuelles types de la Commission européenne ou, pour les entreprises certifiées, le cadre de protection des données UE-États-Unis. Le studio peut vous donner les détails."
           : "Certaines de ces entreprises peuvent traiter des données hors de l'Union européenne, notamment aux États-Unis, selon les clauses contractuelles types de la Commission européenne ou, pour les entreprises certifiées, le cadre de protection des données UE-États-Unis. Le studio peut vous donner les détails.",
      ] },
      { title: "Combien de temps", blocks: [{ list: [
        `Vos coordonnées sur une réservation : ${R.guestYears} ans après la séance. Elles sont ensuite effacées ; la date et les montants restent, sans votre nom.`,
        `La liste des e-mails qui vous ont été envoyés : ${R.emailMonths} mois.`,
        `Les codes qui servent à retrouver vos réservations : ${R.codeHours} heures.`,
      ] }] },
      { title: "Vos droits", blocks: [
        "Vous pouvez effacer vous-même vos coordonnées à tout moment sur la page [Mes réservations](/mes-reservations), une fois vos séances et vos remboursements terminés.",
        "Vous pouvez aussi demander au studio une copie de vos données, leur correction, leur suppression, ou vous opposer à leur usage. Il répond en un mois au plus. Ses coordonnées sont en haut de cette page.",
        ci ? `La loi n° 2013-450 du 19 juin 2013 relative à la protection des données à caractère personnel vous donne ces droits. Si la réponse ne vous convient pas, vous pouvez saisir l'ARTCI, l'autorité ivoirienne de protection des données : [artci.ci](https://www.artci.ci). Quand le RGPD européen (règlement (UE) 2016/679) s'applique à vos données, par exemple parce que le studio propose ses séances à des personnes dans l'Union européenne, vous avez aussi les droits qu'il prévoit, dont la limitation et la portabilité, et vous pouvez saisir l'[autorité de votre pays de l'Union](${EU_AUTHORITIES}).`
           : `Le RGPD européen (règlement (UE) 2016/679) vous donne ces droits, ainsi que la limitation et la portabilité. Si la réponse ne vous convient pas, vous pouvez saisir la CNIL ([cnil.fr](https://www.cnil.fr)) ou l'[autorité du pays de l'Union européenne](${EU_AUTHORITIES}) où vous vivez ou travaillez.`,
      ] },
      { title: "Cookies", blocks: ["Ce site utilise un seul cookie, quand vous consultez vos réservations : il vous garde connecté 30 minutes. Le site ne peut pas afficher vos réservations sans lui : les règles européennes ne demandent donc pas votre accord. Il n'y a ni publicité ni mesure d'audience."] },
    ],
  };
}
