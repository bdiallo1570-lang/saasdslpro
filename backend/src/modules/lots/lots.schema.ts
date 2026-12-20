import { z } from 'zod';

export const createLotSchema = z.object({
  flightNumber: z.string().trim().optional(),
  // Conteneur (onglet Maritime) : numéro et navire, facultatifs à la création
  numeroConteneur: z.string().trim().max(30).optional(),
  navire: z.string().trim().max(80).optional(),
});

// Embarquement d'un conteneur : la traversée Chine → destination se compte en jours
export const embarquementMaritimeSchema = z.object({
  navire: z.string().trim().min(2, 'Le nom du navire est requis.').max(80),
  numeroConteneur: z.string().trim().min(4, 'Le numéro de conteneur est requis.').max(30),
  numeroBl: z.string().trim().max(40).optional(),
  departureDate: z.coerce.date({ required_error: 'La date de départ est requise.' }),
  transitJours: z.coerce.number().int().positive().max(120).default(45),
});

export const updateLotFlightSchema = z.object({
  flightNumber: z.string().trim().min(1, 'Le numéro de vol est requis.'),
  departureDate: z.coerce.date({ required_error: "La date d'embarquement est requise." }),
  // Durée de transit standard Guangzhou → Conakry, configurable au besoin.
  transitDurationHours: z.coerce.number().positive().default(30),
});

export const assignColisToLotSchema = z.object({
  colisIds: z.array(z.string().uuid()).min(1, 'Au moins un colis doit être sélectionné.'),
});

export const updateLotStatusSchema = z.object({
  status: z.enum(['EN_RECEPTION', 'FERME', 'ENVOLE', 'ARRIVE', 'EN_DEDOUANEMENT', 'EN_ENTREPOT', 'CLOTURE']),
});
