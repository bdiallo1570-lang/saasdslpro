import { app } from '@/app';
import { env } from '@/config/env';
import { prisma } from '@/lib/prisma';
import { regulariserColisPayes } from '@/modules/corridors/facturationLot';

const serveur = app.listen(env.PORT, () => {
  console.log(`DSL Air-Cargo API démarrée sur http://localhost:${env.PORT}`);
  const regulariser = () =>
    regulariserColisPayes().catch((err) => console.error('Échec régularisation des colis payés :', err));
  regulariser();
  setInterval(regulariser, 60 * 60 * 1000);
});

// Mise en ligne ou redémarrage : l'hébergeur envoie SIGTERM. On termine les requêtes en cours (un
// encaissement ne doit pas être coupé) avant de fermer la base, 10 secondes au plus.
function arreter() {
  setTimeout(() => process.exit(1), 10_000).unref();
  serveur.close(() => {
    prisma.$disconnect().finally(() => process.exit(0));
  });
  serveur.closeIdleConnections();
}
process.once('SIGTERM', arreter);
process.once('SIGINT', arreter);
