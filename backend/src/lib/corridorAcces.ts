import type { CorridorCode } from '@prisma/client';
import { ROLE_NAMES } from '@/config/roles';
import { prisma } from '@/lib/prisma';

// Qui voit quel corridor :
// - Admin, Agent Chine (il reçoit les colis de toutes les destinations), Client (ses propres
//   colis, où qu'ils aillent) : tous les corridors ;
// - Agent Guinée : la Guinée ;
// - Agent destination, Caissier : les corridors auxquels l'Admin les a rattachés (page Équipe).
//   Un caissier sans rattachement reste en Guinée, comme avant le multi-corridors.

export const CORRIDORS: CorridorCode[] = ['GN', 'EU', 'US', 'CA'];

const TOUS_LES_CORRIDORS = new Set<string>([ROLE_NAMES.ADMIN, ROLE_NAMES.AGENT_CHINE, ROLE_NAMES.CLIENT]);

export function corridorsDuRole(roleName: string, rattaches: CorridorCode[]): CorridorCode[] {
  if (TOUS_LES_CORRIDORS.has(roleName)) return CORRIDORS;
  if (roleName === ROLE_NAMES.AGENT_GUINEE) return ['GN'];
  if (rattaches.length) return CORRIDORS.filter((c) => rattaches.includes(c));
  return roleName === ROLE_NAMES.CAISSIER ? ['GN'] : [];
}

export async function corridorsAutorises(userId: string, roleName: string): Promise<CorridorCode[]> {
  if (TOUS_LES_CORRIDORS.has(roleName) || roleName === ROLE_NAMES.AGENT_GUINEE) return corridorsDuRole(roleName, []);
  const lignes = await prisma.userCorridor.findMany({ where: { userId }, select: { corridor: true } });
  return corridorsDuRole(
    roleName,
    lignes.map((l) => l.corridor),
  );
}

export function estCorridor(valeur: string): valeur is CorridorCode {
  return (CORRIDORS as string[]).includes(valeur);
}
