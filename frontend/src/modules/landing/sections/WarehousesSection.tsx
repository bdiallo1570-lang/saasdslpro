import { tr } from '@/lib/i18n';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Building2, Copy, Check, MessageCircle, Plane, Ship } from 'lucide-react';
import { listWarehouses, WarehouseLocation } from '@/modules/warehouses/warehouses.api';
import { MARITIME } from '../maritime/maritimeConfig';
import { WAREHOUSES_FALLBACK } from '@/modules/warehouses/warehousesFallback';
import { notify, Tilt } from '@/ui';
import { copyToClipboard } from '@/lib/clipboard';
import { AuroraBackground } from './AuroraBackground';
import { PHOTOS } from '../photos';
import { SectionHeading } from './SectionHeading';

interface WarehousesSectionProps {
  isDark: boolean;
}

// Texte prêt à envoyer à un fournisseur : nom de l'entrepôt, adresse en chinois (si elle existe),
// adresse en français. Les numéros de contact ne sont pas inclus (certains sont vides).
function fullAddress(
  warehouse: { name?: string; addressZh?: string | null; addressFr?: string | null },
  fallbackName: string,
): string {
  return [tr(warehouse.name ?? fallbackName), warehouse.addressZh, warehouse.addressFr && tr(warehouse.addressFr)]
    .filter(Boolean)
    .join('\n');
}

// Contacts affichables : nom, numéro tel que saisi, et numéro au format wa.me (international,
// sans « + », espaces ni tirets). Les contacts sans numéro sont écartés.
function contactsJoignables(contacts?: Record<string, string> | null): [string, string, string][] {
  return Object.entries(contacts ?? {})
    .map(([nom, tel]): [string, string, string] => [nom, tel, (tel ?? '').replace(/\D/g, '')])
    .filter(([, , wa]) => wa.length > 0);
}

export function WarehousesSection({ isDark }: WarehousesSectionProps) {
  // Pré-rempli avec la dernière adresse connue — affichage instantané, aucun skeleton. La vraie
  // réponse réseau écrase silencieusement ce fallback dès qu'elle arrive (utile si une adresse
  // a été changée depuis l'admin entre-temps), sans jamais bloquer le rendu initial.
  const [warehouses, setWarehouses] = useState(WAREHOUSES_FALLBACK);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    listWarehouses()
      .then((data) => {
        if (data.length > 0) setWarehouses(data);
      })
      .catch(() => {
        // Le fallback reste affiché — ne pas dégrader l'UI pour un souci réseau silencieux.
      });
  }, []);

  async function handleCopy(key: string, text: string) {
    if (await copyToClipboard(text)) {
      setCopiedKey(key);
      notify.success(tr('Adresse copiée dans le presse-papiers.'));
      setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 2000);
    } else {
      notify.error(tr('Impossible de copier — sélectionnez le texte manuellement.'));
    }
  }

  const guangzhou = warehouses.find((w) => w.location === 'CHINE');
  const conakry = warehouses.find((w) => w.location === 'GUINEE');
  // L'entrepôt maritime n'est pas en base : il vient de la config maritime (voir maritimeConfig.ts)
  const sea = MARITIME.seaWarehouse;
  const seaWarehouse: WarehouseLocation = {
    id: 'sea-guangzhou',
    name: sea.name,
    addressZh: sea.addressZh,
    addressFr: sea.addressFr,
    contactNumbersJson: sea.contacts,
    location: 'CHINE',
  };

  const cards = [
    {
      key: 'air-cn',
      warehouse: guangzhou,
      country: tr('Chine'),
      mode: { label: tr('Fret aérien'), icon: Plane },
      fallbackName: tr('Entrepôt Guangzhou'),
      photo: PHOTOS.entrepot.src,
      position: PHOTOS.entrepot.position,
      alt: PHOTOS.entrepot.alt,
    },
    {
      key: 'sea-cn',
      warehouse: seaWarehouse,
      country: tr('Chine'),
      mode: { label: tr('Fret maritime'), icon: Ship },
      fallbackName: sea.name,
      photo: PHOTOS.conteneur.src,
      position: PHOTOS.conteneur.position,
      alt: PHOTOS.conteneur.alt,
    },
    {
      key: 'gn',
      warehouse: conakry,
      country: tr('Guinée'),
      mode: null,
      fallbackName: tr('Entrepôt Conakry'),
      photo: PHOTOS.manutention.src,
      position: PHOTOS.manutention.position,
      alt: PHOTOS.manutention.alt,
    },
  ];

  return (
    <section
      id="entrepots"
      className={`relative overflow-hidden py-20 sm:py-24 transition-colors duration-300 ${
        isDark ? 'bg-ink-900' : 'bg-paper-deep'
      }`}
    >
      <AuroraBackground isDark={isDark} />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6">
        <SectionHeading
          isDark={isDark}
          eyebrow={tr('Nos entrepôts')}
          title={tr('Une équipe locale à chaque bout de la chaîne')}
          className="mb-14"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {cards.map((card, i) => (
            // Le déclencheur est le conteneur (visible), la carte porte le rideau (clip-path) : un
            // élément entièrement masqué ne se déclencherait pas lui-même.
            <motion.div
              key={card.key}
              initial="hidden"
              whileInView="show"
              viewport={{ once: true, margin: '-80px' }}
              className="relative"
            >
              <Tilt max={11} className="h-full rounded-2xl">
                <motion.div
                  variants={{
                    hidden: { clipPath: 'inset(0 0 100% 0 round 1rem)' },
                    show: {
                      clipPath: 'inset(0 0 0% 0 round 1rem)',
                      transition: { duration: 0.8, delay: i * 0.1, ease: [0.16, 1, 0.3, 1] },
                    },
                  }}
                  whileHover={{ y: -4 }}
                  className="relative h-full overflow-hidden rounded-2xl flex min-h-[300px] flex-col border border-white/10 bg-night-950 sm:min-h-[420px]"
                >
                  {/* Photo en fond plein cadre */}
                  <motion.img
                    src={card.photo}
                    style={{ objectPosition: card.position }}
                    alt={card.alt}
                    loading="lazy"
                    decoding="async"
                    variants={{
                      hidden: { scale: 1.3 },
                      show: { scale: 1.08, transition: { duration: 2, delay: i * 0.18, ease: [0.16, 1, 0.3, 1] } },
                    }}
                    // Profondeur : la photo glisse en sens inverse de l'inclinaison de la carte
                    className="absolute inset-x-0 top-0 h-64 w-full object-cover [translate:calc(var(--tilt-x,0)*-16px)_calc(var(--tilt-y,0)*-16px)]"
                  />
                  {/* La photo reste dégagée en haut ; elle se fond dans le bleu nuit où commence le texte */}
                  <div className="absolute inset-x-0 -bottom-px top-0 bg-[linear-gradient(to_bottom,rgba(11,17,32,0.25)_0,transparent_4rem,transparent_8rem,#0B1120_15.5rem)]" />

                  <div className="absolute top-4 left-4 flex items-center gap-2">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-night-950/70 text-white ring-1 ring-white/15 backdrop-blur-sm">
                      {card.country}
                    </span>
                    {card.mode && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-night-950/70 text-ember-300 ring-1 ring-ember-400/30 backdrop-blur-sm">
                        <card.mode.icon size={12} />
                        {card.mode.label}
                      </span>
                    )}
                  </div>

                  <div className="relative flex flex-1 flex-col p-6 pt-56">
                    <p className="font-semibold text-lg mb-4 text-white">
                      {tr(card.warehouse?.name ?? card.fallbackName)}
                    </p>

                    <div>
                      {card.warehouse?.addressZh && (
                        <motion.button
                          type="button"
                          whileHover={{ x: 2 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => handleCopy(`${card.key}-zh`, card.warehouse!.addressZh!)}
                          className="group w-full flex items-start gap-2 mb-2 text-left rounded-lg -mx-2 px-2 py-1.5 transition-colors hover:bg-white/10"
                          title={tr('Copier l’adresse (中文)')}
                        >
                          <Building2 size={15} className="mt-0.5 shrink-0 text-slate-300" />
                          <p className="flex-1 min-w-0 select-text break-words text-sm text-slate-100">
                            {card.warehouse.addressZh}
                          </p>
                          {copiedKey === `${card.key}-zh` ? (
                            <Check size={14} className="shrink-0 mt-0.5 text-emerald-400" />
                          ) : (
                            <Copy
                              size={14}
                              className="shrink-0 mt-0.5 text-slate-300 opacity-70 transition-opacity group-hover:opacity-100"
                            />
                          )}
                        </motion.button>
                      )}
                      {card.warehouse?.addressFr && (
                        <motion.button
                          type="button"
                          whileHover={{ x: 2 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => handleCopy(`${card.key}-fr`, tr(card.warehouse!.addressFr!))}
                          className="group w-full flex items-start gap-2 mb-3 text-left rounded-lg -mx-2 px-2 py-1.5 transition-colors hover:bg-white/10"
                          title={tr('Copier l’adresse')}
                        >
                          <Building2
                            size={15}
                            className={`mt-0.5 shrink-0 text-slate-300 ${card.warehouse.addressZh ? 'opacity-0' : ''}`}
                          />
                          <p className="flex-1 min-w-0 select-text break-words text-sm text-slate-200">
                            {tr(card.warehouse.addressFr)}
                          </p>
                          {copiedKey === `${card.key}-fr` ? (
                            <Check size={14} className="shrink-0 mt-0.5 text-emerald-400" />
                          ) : (
                            <Copy
                              size={14}
                              className="shrink-0 mt-0.5 text-slate-300 opacity-70 transition-opacity group-hover:opacity-100"
                            />
                          )}
                        </motion.button>
                      )}

                      {(card.warehouse?.addressZh || card.warehouse?.addressFr) && (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => handleCopy(`${card.key}-all`, fullAddress(card.warehouse!, card.fallbackName))}
                          className="mt-1 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
                        >
                          {copiedKey === `${card.key}-all` ? (
                            <Check size={13} className="text-emerald-300" />
                          ) : (
                            <Copy size={13} />
                          )}
                          {copiedKey === `${card.key}-all` ? tr('Adresse copiée') : tr('Copier l’adresse complète')}
                        </motion.button>
                      )}

                      {/* Seuls les contacts avec un numéro sont affichés : une pastille sans numéro
                      ressemblait à un lien mais ne menait nulle part */}
                      {contactsJoignables(card.warehouse?.contactNumbersJson).length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-3">
                          {contactsJoignables(card.warehouse?.contactNumbersJson).map(([name, phone, waNumber]) => {
                            return (
                              <motion.a
                                key={name}
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                href={`https://wa.me/${waNumber}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={tr('Écrire à {0} sur WhatsApp', name)}
                                className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-full border bg-emerald-500/15 text-emerald-100 border-emerald-400/30 transition-colors hover:bg-emerald-500/30 hover:border-emerald-400/50"
                              >
                                <MessageCircle size={11} />
                                {name} · {phone}
                              </motion.a>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              </Tilt>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
