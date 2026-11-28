import React from "react";
import Link from "next/link";

export default function PrivacyPage() {
  return (
    <div className="bg-kwikz-white py-10 text-kwikz-navy">
      <div className="mx-auto max-w-3xl space-y-4 px-4 sm:px-6">
        <Link href="/" className="text-xs font-bold underline">
          ← Kwikz
        </Link>
        <h1 className="font-display text-3xl font-extrabold">
          Politique de confidentialité / Privacy Policy
        </h1>
        <p className="text-sm leading-relaxed text-[var(--kwikz-navy-80)]">
          Kwikz collecte uniquement les données strictement nécessaires au fonctionnement
          des comptes, des parties officielles, des classements et des duels : adresse email
          (gérée exclusivement par Supabase Auth), pseudo public choisi par l&apos;utilisateur,
          préférences d&apos;accessibilité et historiques de parties.
        </p>
        <ul className="list-disc space-y-2 ps-5 text-sm text-[var(--kwikz-navy-80)]">
          <li>Aucun traceur publicitaire, aucun cookie marketing facultatif.</li>
          <li>
            Votre adresse email n&apos;est jamais affichée sur les classements publics ni partagée
            dans les salons de duel.
          </li>
          <li>
            En mode invité, vos records restent stockés uniquement dans votre navigateur
            (<code>localStorage</code>) sans envoi vers les serveurs.
          </li>
          <li>
            Vous pouvez exporter vos données (JSON) ou supprimer définitivement votre compte
            à tout moment depuis votre page Profil.
          </li>
          <li>
            <strong>Point juridique à valider par le propriétaire avant large ouverture :</strong>{" "}
            compléter l&apos;identité de l&apos;éditeur et l&apos;adresse de contact RGPD si le site devient
            ouvert au grand public hors cadre portfolio.
          </li>
        </ul>
      </div>
    </div>
  );
}
