import React from "react";
import Link from "next/link";

export default function TermsPage() {
  return (
    <div className="bg-kwikz-white py-10 text-kwikz-navy">
      <div className="mx-auto max-w-3xl space-y-4 px-4 sm:px-6">
        <Link href="/" className="text-xs font-bold underline">
          ← Kwikz
        </Link>
        <h1 className="font-display text-3xl font-extrabold">
          Conditions d&apos;utilisation / Terms of Use
        </h1>
        <p className="text-sm leading-relaxed text-[var(--kwikz-navy-80)]">
          Kwikz est un site interactif gratuit sur la culture football (sans mise d&apos;argent,
          sans paris et sans publicité).
        </p>
        <ul className="list-disc space-y-2 ps-5 text-sm text-[var(--kwikz-navy-80)]">
          <li>
            Les scores officiels affichés aux classements proviennent exclusivement de comptes
            authentifiés et vérifiés par le serveur.
          </li>
          <li>
            Les pseudos inappropriés ou tentatives d&apos;automatisation / contournement peuvent
            entraîner une suspension du compte ou l&apos;invalidation des résultats concernés.
          </li>
          <li>
            Les duels quiz en ligne s&apos;appuient sur une synchronisation serveur avec délai de
            grâce de 60 secondes en cas de perte réseau ; les abandons répétés peuvent être exclus
            des classements.
          </li>
        </ul>
      </div>
    </div>
  );
}
