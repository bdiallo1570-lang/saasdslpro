import { useState } from 'react';

// La landing page a son propre thème local (clair par défaut, bascule indépendante),
// distinct du thème global de l'application authentifiée (sombre par défaut, voir
// src/context/ThemeContext.tsx). On évite volontairement de piloter la classe `dark`
// globale ici pour ne pas changer le thème du reste de l'app depuis la page publique.
export function useLandingTheme(sombreParDefaut = true) {
  // Sombre par défaut (pages légales, page introuvable) ; l'accueil démarre en clair : sections
  // crème alternées avec des sections nuit (voir HomePage).
  const [isDark, setIsDark] = useState(sombreParDefaut);
  return { isDark, toggle: () => setIsDark((v) => !v) };
}
