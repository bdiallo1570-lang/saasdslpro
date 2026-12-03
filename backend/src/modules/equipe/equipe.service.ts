import type { CorridorCode, Location } from '@prisma/client';
import { ROLE_NAMES } from '@/config/roles';
import { prisma } from '@/lib/prisma';
import { AppError } from '@/lib/errors';
import { hashPassword } from '@/lib/password';
import { corridorsDuRole } from '@/lib/corridorAcces';
import { normalizePhone } from '@/modules/auth/auth.service';
import { ModificationMembreInput, NouveauMembreInput, ROLES_EQUIPE } from './equipe.schema';

export class EquipeError extends AppError {}

// Rattachements conservés : seuls l'Agent destination et le Caissier en ont (les autres rôles
// voient leurs corridors par nature, voir lib/corridorAcces.ts)
const AVEC_RATTACHEMENT = new Set<string>([ROLE_NAMES.AGENT_DESTINATION, ROLE_NAMES.CAISSIER]);

const LIEU: Partial<Record<string, Location>> = {
  [ROLE_NAMES.AGENT_CHINE]: 'CHINE',
  [ROLE_NAMES.AGENT_GUINEE]: 'GUINEE',
};

function presenter(u: {
  id: string;
  fullName: string;
  phoneNumber: string;
  email: string | null;
  isActive: boolean;
  createdAt: Date;
  role: { roleName: string };
  corridors: { corridor: CorridorCode }[];
}) {
  const rattaches = u.corridors.map((c) => c.corridor);
  return {
    id: u.id,
    fullName: u.fullName,
    phoneNumber: u.phoneNumber,
    email: u.email,
    role: u.role.roleName,
    isActive: u.isActive,
    createdAt: u.createdAt,
    corridors: rattaches,
    corridorsEffectifs: corridorsDuRole(u.role.roleName, rattaches),
  };
}

const AVEC_RELATIONS = { role: { select: { roleName: true } }, corridors: { select: { corridor: true } } } as const;

export async function listEquipe() {
  const membres = await prisma.user.findMany({
    where: { deletedAt: null, role: { roleName: { in: [...ROLES_EQUIPE] } } },
    include: AVEC_RELATIONS,
    orderBy: [{ isActive: 'desc' }, { fullName: 'asc' }],
  });
  return membres.map(presenter);
}

async function roleId(roleName: string) {
  const role = await prisma.role.findUnique({ where: { roleName } });
  if (!role) throw new EquipeError(`Le rôle « ${roleName} » n’existe pas encore sur ce serveur.`, 500);
  return role.id;
}

export async function creerMembre(input: NouveauMembreInput, adminId: string) {
  const phoneNumber = normalizePhone(input.phoneNumber);
  const doublon = await prisma.user.findFirst({
    where: { OR: [{ phoneNumber }, ...(input.email ? [{ email: input.email }] : [])] },
    select: { phoneNumber: true },
  });
  if (doublon) {
    throw new EquipeError(
      doublon.phoneNumber === phoneNumber
        ? 'Un compte existe déjà avec ce numéro de téléphone.'
        : 'Un compte existe déjà avec cette adresse email.',
      409,
    );
  }
  const corridors = AVEC_RATTACHEMENT.has(input.roleName) ? [...new Set(input.corridors)] : [];
  const membre = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        fullName: input.fullName,
        phoneNumber,
        email: input.email ?? null,
        passwordHash: await hashPassword(input.motDePasse),
        roleId: await roleId(input.roleName),
        location: LIEU[input.roleName] ?? null,
        corridors: { create: corridors.map((corridor) => ({ corridor })) },
      },
      include: AVEC_RELATIONS,
    });
    await tx.auditLog.create({
      data: {
        userId: adminId,
        action: 'equipe:create',
        entityType: 'User',
        entityId: u.id,
        metadata: { role: input.roleName, corridors },
      },
    });
    return u;
  });
  return presenter(membre);
}

export async function modifierMembre(id: string, input: ModificationMembreInput, adminId: string) {
  const actuel = await prisma.user.findFirst({ where: { id, deletedAt: null }, include: AVEC_RELATIONS });
  if (!actuel || !(ROLES_EQUIPE as readonly string[]).includes(actuel.role.roleName)) {
    throw new EquipeError('Membre de l’équipe introuvable.', 404);
  }
  if (id === adminId && (input.isActive === false || (input.roleName && input.roleName !== actuel.role.roleName))) {
    throw new EquipeError('Vous ne pouvez pas désactiver votre propre compte ni changer votre rôle.');
  }

  const roleName = input.roleName ?? actuel.role.roleName;
  const corridors = AVEC_RATTACHEMENT.has(roleName)
    ? [...new Set(input.corridors ?? actuel.corridors.map((c) => c.corridor))]
    : [];
  if (roleName === ROLE_NAMES.AGENT_DESTINATION && (corridors.length === 0 || corridors.includes('GN'))) {
    throw new EquipeError('Choisissez au moins un corridor hors Guinée pour cet agent (en Guinée : rôle Agent Guinée).');
  }
  const changeAcces = roleName !== actuel.role.roleName || input.isActive === false || input.motDePasse !== undefined;

  const membre = await prisma.$transaction(async (tx) => {
    await tx.userCorridor.deleteMany({ where: { userId: id } });
    const u = await tx.user.update({
      where: { id },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.roleName ? { roleId: await roleId(roleName), location: LIEU[roleName] ?? null } : {}),
        ...(input.motDePasse ? { passwordHash: await hashPassword(input.motDePasse) } : {}),
        corridors: { create: corridors.map((corridor) => ({ corridor })) },
      },
      include: AVEC_RELATIONS,
    });
    // Rôle changé, compte désactivé ou mot de passe remplacé : les sessions ouvertes sont fermées
    if (changeAcces) await tx.refreshToken.deleteMany({ where: { userId: id } });
    await tx.auditLog.create({
      data: {
        userId: adminId,
        action: 'equipe:update',
        entityType: 'User',
        entityId: id,
        metadata: {
          role: roleName,
          corridors,
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          ...(input.motDePasse ? { motDePasse: 'remplacé' } : {}),
        },
      },
    });
    return u;
  });
  return presenter(membre);
}
