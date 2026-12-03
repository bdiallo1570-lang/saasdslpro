import { prisma } from '@/lib/prisma';

// Fil d'actualité transversal — les 5 dernières actions sensibles du système, visibles par les
// 3 rôles agent (Admin/Agent Chine/Agent Guinée) pour qu'ils se coordonnent sans se téléphoner.
// Corridor Guinée uniquement : les actions des corridors Europe, États-Unis et Canada (« corridor:… »)
// restent dans le journal d'audit mais n'apparaissent pas dans ce fil.
export async function listRecentAuditLogs(limit = 5) {
  return prisma.auditLog.findMany({
    where: { NOT: [{ action: { startsWith: 'corridor:' } }, { action: { startsWith: 'livraison:' } }] },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: { user: { select: { fullName: true, role: { select: { roleName: true } } } } },
  });
}
