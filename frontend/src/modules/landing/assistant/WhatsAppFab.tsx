import { tr } from '@/lib/i18n';
import { motion } from 'framer-motion';
import { MessageCircle } from 'lucide-react';

const WHATSAPP_URL =
  'https://wa.me/224628674895?text=Bonjour%2C%20je%20souhaite%20des%20informations%20sur%20DSL%20Air%20Cargo.';

// Pastille flottante WhatsApp — toujours visible, lien direct sans détour par l'assistant
// virtuel (Oury, juste en dessous) : certains visiteurs veulent joindre un humain tout de
// suite plutôt que de passer par le chat automatisé.
// `href` : lien WhatsApp du corridor de la page (Europe, États-Unis, Canada) ; absent = Conakry
export function WhatsAppFab({ href = WHATSAPP_URL }: { href?: string }) {
  return (
    <aside aria-label={tr('Contact rapide')}>
      <motion.a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        aria-label={tr('Nous contacter sur WhatsApp')}
        title={tr('Nous contacter sur WhatsApp')}
        className="fixed bottom-4 right-[4.5rem] z-40 h-12 w-12 sm:bottom-5 sm:right-24 sm:h-14 sm:w-14 rounded-full bg-emerald-500 hover:bg-emerald-400 flex items-center justify-center text-white"
      >
        <MessageCircle size={24} fill="currentColor" className="text-white" />
      </motion.a>
    </aside>
  );
}
