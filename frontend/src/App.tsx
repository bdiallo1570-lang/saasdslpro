import { lazy, ReactNode, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import { MesureAudience } from '@/lib/MesureAudience';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { ProtectedRoute } from '@/routes/ProtectedRoute';
import { ROLE_NAMES } from '@/lib/roles';
import { useAuth } from '@/context/AuthContext';
import { accueilCorridorsDuCompte, espacesDe, Espace } from '@/layout/espaces';
import { itemsDeLEspace } from '@/layout/navConfig';
import { CursorAura } from '@/ui/CursorAura';
import HomePage from '@/modules/auth/pages/HomePage';
import { LIENS_RESEAUX } from '@/modules/landing/liensReseaux';

// La landing est chargée tout de suite (c'est la page la plus visitée) ; chaque page de
// l'application n'est téléchargée qu'à sa première ouverture. Le visiteur de la landing ne paie
// donc plus pour les graphiques, le lecteur de QR code ou l'import CSV du back-office.
const LoginPage = lazy(() => import('@/modules/auth/pages/LoginPage'));
const ResetPasswordPage = lazy(() => import('@/modules/auth/pages/ResetPasswordPage'));
const AccessDeniedPage = lazy(() => import('@/modules/auth/pages/AccessDeniedPage'));
const DashboardFinancierPage = lazy(() => import('@/modules/dashboard/pages/DashboardFinancierPage'));
// Dashboard global des quatre corridors (Admin, espace « Vue globale »)
const VueGlobalePage = lazy(() => import('@/modules/dashboard/pages/VueGlobalePage'));
const ReceptionPage = lazy(() => import('@/modules/colis/pages/ReceptionPage'));
const ReceptionConsultationPage = lazy(() => import('@/modules/colis/pages/ReceptionConsultationPage'));
const ColisGuineePage = lazy(() => import('@/modules/colis/pages/ColisGuineePage'));
const EcartsPoidsPage = lazy(() => import('@/modules/colis/pages/EcartsPoidsPage'));
const ExchangeRatesPage = lazy(() => import('@/modules/exchangeRates/pages/ExchangeRatesPage'));
const EquipePage = lazy(() => import('@/modules/equipe/pages/EquipePage'));
const CaisseHubPage = lazy(() => import('@/modules/caisse/pages/CaisseHubPage'));
const CaisseConsultationPage = lazy(() => import('@/modules/caisse/pages/CaisseConsultationPage'));
const LotsListPage = lazy(() => import('@/modules/lots/pages/LotsListPage'));
const LotDetailPage = lazy(() => import('@/modules/lots/pages/LotDetailPage'));
const LivraisonsPage = lazy(() => import('@/modules/livraisons/pages/LivraisonsPage'));
const PortailClientPage = lazy(() => import('@/modules/simulator/pages/PortailClientPage'));
const CreancesDashboardPage = lazy(() => import('@/modules/creances/pages/CreancesDashboardPage'));
const AlertesPage = lazy(() => import('@/modules/alertes/pages/AlertesPage'));
const ClientsListPage = lazy(() => import('@/modules/clients/pages/ClientsListPage'));
const FacturesPage = lazy(() => import('@/modules/factures/pages/FacturesPage'));
const DocumentPage = lazy(() => import('@/modules/documents/pages/DocumentPage'));
const DevisPage = lazy(() => import('@/modules/devis/pages/DevisPage'));
const CorridorsPage = lazy(() => import('@/modules/corridors/pages/CorridorsPage'));
const PolitiqueConfidentialitePage = lazy(() => import('@/modules/landing/pages/PolitiqueConfidentialitePage'));
const ConditionsGeneralesPage = lazy(() => import('@/modules/landing/pages/ConditionsGeneralesPage'));
const NotFoundPage = lazy(() => import('@/modules/landing/pages/NotFoundPage'));

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <Toaster position="top-right" />
          <CursorAura />
          <MesureAudience />
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              {/* Liens courts par réseau social (mesure d'audience) : même page d'accueil */}
              {LIENS_RESEAUX.map((reseau) => (
                <Route key={reseau} path={`/${reseau}`} element={<HomePage />} />
              ))}
              {/* Destinations choisies dans les onglets de la landing : même page, contenu du corridor */}
              <Route path="/europe" element={<HomePage />} />
              <Route path="/etats-unis" element={<HomePage />} />
              <Route path="/canada" element={<HomePage />} />
              <Route path="/connexion" element={<LoginPage />} />
              <Route path="/confidentialite" element={<PolitiqueConfidentialitePage />} />
              <Route path="/conditions-generales" element={<ConditionsGeneralesPage />} />
              <Route path="/mot-de-passe-oublie" element={<ResetPasswordPage />} />
              <Route path="/acces-refuse" element={<AccessDeniedPage />} />
              {/* Public : facture ou reçu partagé au client par un lien signé */}
              <Route path="/document/:token" element={<DocumentPage />} />

              <Route element={<ProtectedRoute allowedRoles={[ROLE_NAMES.ADMIN]} />}>
                <Route path="/dashboard/financier" element={<DashboardFinancierPage />} />
                <Route path="/vue-globale" element={<VueGlobalePage />} />
                <Route path="/caisse/consultation" element={<CaisseConsultationPage />} />
                <Route path="/ecarts-poids" element={<EcartsPoidsPage />} />
                <Route path="/parametres/taux-change" element={<ExchangeRatesPage />} />
                <Route path="/equipe" element={<EquipePage />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={[ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE]} />}>
                <Route path="/reception/consultation" element={<ReceptionConsultationPage />} />
              </Route>

              {/* Corridors Europe, États-Unis et Canada : un espace par corridor (/corridors/eu/factures…).
                L'Agent destination n'y voit que ses corridors (contrôlé aussi par le serveur). */}
              <Route
                element={
                  <ProtectedRoute
                    allowedRoles={[ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE, ROLE_NAMES.AGENT_DESTINATION]}
                  />
                }
              >
                <Route path="/corridors" element={<VersMonCorridor />} />
                {/* Lots du corridor : mêmes écrans que la Guinée, données du corridor de l'adresse */}
                <Route
                  path="/corridors/:code/lots"
                  element={
                    <GardeCorridor>
                      <LotsListPage />
                    </GardeCorridor>
                  }
                />
                <Route
                  path="/corridors/:code/lots/:id"
                  element={
                    <GardeCorridor>
                      <LotDetailPage />
                    </GardeCorridor>
                  }
                />
                {/* Colis enregistrés du corridor (mêmes écrans que la Guinée) */}
                <Route
                  path="/corridors/:code/colis"
                  element={
                    <GardeCorridor>
                      <ReceptionConsultationPage />
                    </GardeCorridor>
                  }
                />
                {/* Livraison à domicile du corridor (Admin, Agent destination) */}
                <Route element={<ProtectedRoute allowedRoles={[ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_DESTINATION]} />}>
                  <Route
                    path="/corridors/:code/livraisons"
                    element={
                      <GardeCorridor>
                        <LivraisonsPage />
                      </GardeCorridor>
                    }
                  />
                </Route>
                <Route path="/corridors/:code" element={<CorridorsPage />} />
                <Route path="/corridors/:code/:page" element={<CorridorsPage />} />
              </Route>

              {/* Onglet Maritime : réception au m³ à Guangzhou (Admin, Agent Chine) */}
              <Route element={<ProtectedRoute allowedRoles={[ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE]} />}>
                <Route
                  path="/corridors/:code/maritime/reception"
                  element={
                    <GardeMaritime>
                      <ReceptionPage />
                    </GardeMaritime>
                  }
                />
              </Route>
              {/* Onglet Maritime : colis maritimes et conteneurs (mêmes écrans que les colis et les lots de
                l'aérien, limités à la voie maritime par le serveur) */}
              <Route
                element={
                  <ProtectedRoute
                    allowedRoles={[
                      ROLE_NAMES.ADMIN,
                      ROLE_NAMES.AGENT_CHINE,
                      ROLE_NAMES.AGENT_DESTINATION,
                      ROLE_NAMES.AGENT_GUINEE,
                    ]}
                  />
                }
              >
                <Route
                  path="/corridors/:code/maritime/colis"
                  element={
                    <GardeMaritime>
                      <ReceptionConsultationPage />
                    </GardeMaritime>
                  }
                />
                <Route
                  path="/corridors/:code/maritime/conteneurs"
                  element={
                    <GardeMaritime>
                      <LotsListPage />
                    </GardeMaritime>
                  }
                />
                <Route
                  path="/corridors/:code/maritime/conteneurs/:id"
                  element={
                    <GardeMaritime>
                      <LotDetailPage />
                    </GardeMaritime>
                  }
                />
              </Route>

              {/* Finance maritime de chaque espace (/corridors/eu/maritime/factures…), Guinée comprise
                (/corridors/gn/maritime/… : documents en USD, ouverts aussi à l'Agent Guinée et au Caissier).
                Les pages permises à chaque rôle suivent le menu (layout/navConfig.ts). */}
              <Route
                element={
                  <ProtectedRoute
                    allowedRoles={[
                      ROLE_NAMES.ADMIN,
                      ROLE_NAMES.AGENT_CHINE,
                      ROLE_NAMES.AGENT_DESTINATION,
                      ROLE_NAMES.AGENT_GUINEE,
                      ROLE_NAMES.CAISSIER,
                    ]}
                  />
                }
              >
                <Route path="/corridors/:code/maritime" element={<CorridorsPage voie="MARITIME" />} />
                <Route path="/corridors/:code/maritime/:page" element={<CorridorsPage voie="MARITIME" />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={[ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_GUINEE]} />}>
                <Route path="/creances" element={<CreancesDashboardPage />} />
                <Route path="/alertes" element={<AlertesPage />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={[ROLE_NAMES.AGENT_CHINE]} />}>
                <Route path="/reception" element={<ReceptionPage />} />
              </Route>

              {/* Réception d'un colis pour un corridor (destination fixée par l'adresse) */}
              <Route element={<ProtectedRoute allowedRoles={[ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE]} />}>
                <Route
                  path="/corridors/:code/reception"
                  element={
                    <GardeCorridor>
                      <ReceptionPage />
                    </GardeCorridor>
                  }
                />
              </Route>

              <Route
                element={
                  <ProtectedRoute allowedRoles={[ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE, ROLE_NAMES.AGENT_GUINEE]} />
                }
              >
                <Route path="/lots" element={<LotsListPage />} />
                <Route path="/lots/:id" element={<LotDetailPage />} />
                <Route path="/clients" element={<ClientsListPage />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={[ROLE_NAMES.AGENT_GUINEE, ROLE_NAMES.CAISSIER]} />}>
                <Route path="/caisse" element={<CaisseHubPage />} />
              </Route>

              {/* Une seule déclaration de /factures : React Router retient la première qui correspond,
                un doublon réservé à l'admin renvoyait l'agent Guinée et le caissier vers « Accès refusé ». */}
              <Route
                element={
                  <ProtectedRoute allowedRoles={[ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_GUINEE, ROLE_NAMES.CAISSIER]} />
                }
              >
                <Route path="/factures" element={<FacturesPage />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={[ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_GUINEE]} />}>
                <Route path="/colis" element={<ColisGuineePage />} />
              </Route>

              <Route
                element={
                  <ProtectedRoute allowedRoles={[ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_GUINEE, ROLE_NAMES.AGENT_CHINE]} />
                }
              >
                <Route path="/devis" element={<DevisPage />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={[ROLE_NAMES.CLIENT]} />}>
                <Route path="/portail-client" element={<PortailClientPage />} />
              </Route>

              {/* Adresse inconnue : page 404 (et non plus un renvoi silencieux vers l'accueil) */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}

// Écran d'attente pendant le téléchargement d'une page : fond neutre, puis un fin repère animé
// seulement si l'attente dépasse 300 ms (pas de clignotement sur une bonne connexion).
function RouteFallback() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-night-900">
      <div className="fixed inset-x-0 top-0 h-0.5 overflow-hidden opacity-0 animate-[fadeIn_0.2s_0.3s_forwards]">
        <div className="h-full w-1/3 animate-[routeBar_1.1s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-cargo-400 to-transparent" />
      </div>
    </div>
  );
}

// /corridors : ouvre le premier corridor du compte (l'Europe pour l'Admin et l'Agent Chine)
function VersMonCorridor() {
  const { user } = useAuth();
  return <Navigate to={accueilCorridorsDuCompte(user)} replace />;
}

// Page de l'onglet Maritime d'un espace (/corridors/:code/maritime/…, Guinée comprise) : seulement si
// le compte a ce corridor ; la page elle-même doit figurer dans le menu de son rôle
function GardeMaritime({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { code } = useParams();
  const corridor = code?.toUpperCase() as Espace | undefined;
  const page = pathname.replace(/\/conteneurs\/[^/]+$/, '/conteneurs');
  const permise =
    !!corridor && itemsDeLEspace(user?.role, corridor, 'MARITIME').some((i) => i.to === page.toLowerCase());
  if (!corridor || !espacesDe(user).includes(corridor) || !permise) {
    return <Navigate to="/acces-refuse" replace />;
  }
  return <>{children}</>;
}

// Page d'un corridor (/corridors/:code/…) : seulement si le compte a ce corridor, sinon retour à
// son propre corridor (le serveur refuse de toute façon les données d'un autre corridor)
function GardeCorridor({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { code } = useParams();
  const corridor = code?.toUpperCase() as Espace | undefined;
  if (!corridor || corridor === 'GN' || !espacesDe(user).includes(corridor)) {
    return <Navigate to={accueilCorridorsDuCompte(user)} replace />;
  }
  return <>{children}</>;
}
