import { prisma } from '@/lib/prisma';

// Fil d'actualité transversal — les 5 dernières actions sensibles du système, visibles par les
// rôles agent pour qu'ils se coordonnent sans se téléphoner. Limité au corridor de la requête
// (voir lib/corridorContexte.ts) : l'espace Guinée ne montre que les actions de la Guinée.
export async function listRecentAuditLogs(limit = 5) {
  return prisma.auditLog.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: { user: { select: { fullName: true, role: { select: { roleName: true } } } } },
  });
}
