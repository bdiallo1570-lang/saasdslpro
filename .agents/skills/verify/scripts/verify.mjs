#!/usr/bin/env node
// Vérification de DSL Air Cargo dans un environnement isolé (base, ports et processus à part).
// Node seul, aucune dépendance. Voir --help.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const BACK = path.join(RACINE, 'backend');
const FRONT = path.join(RACINE, 'frontend');
const ETAT = path.join(tmpdir(), 'dsl-verify');
const PIDS = path.join(ETAT, 'pids.json');
const BASE = 'dsl_verify'; // jamais la base de travail
const PORT_API = 4100;
const PORT_WEB = 5174;
const API = `http://localhost:${PORT_API}/api/v1`;
const WEB = `http://localhost:${PORT_WEB}`;

const AIDE = `Usage : node .agents/skills/verify/scripts/verify.mjs <commande>

  checks   Types, lint et tests unitaires (backend + frontend). Ne touche à aucune base.
  up       Recrée la base jetable « ${BASE} », la migre, la remplit, puis lance
           l'API (${PORT_API}) et le site (${PORT_WEB}).
  smoke    Joue les règles métier critiques contre l'API de « up ».
  down     Arrête les serveurs lancés par « up » et supprime la base jetable.
  status   Indique ce qui tourne.

Journaux : ${ETAT}/api.log et web.log`;

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
function stop(message) {
  console.error(`\nÉCHEC : ${message}`);
  process.exit(1);
}

function urlBase(nom) {
  const fichier = path.join(BACK, '.env');
  if (!existsSync(fichier)) stop('backend/.env absent (copier backend/.env.example).');
  const brut = readFileSync(fichier, 'utf8').match(/^\s*DATABASE_URL\s*=\s*["']?([^"'\r\n]+)/m)?.[1]?.trim();
  if (!brut) stop('DATABASE_URL introuvable dans backend/.env.');
  const url = new URL(brut);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    stop(`DATABASE_URL vise « ${url.hostname} » : la vérification n'accepte qu'un PostgreSQL local.`);
  }
  url.pathname = `/${nom}`;
  return url;
}

function envIsole() {
  return {
    ...process.env,
    DATABASE_URL: urlBase(BASE).href,
    NODE_ENV: 'development',
    PORT: String(PORT_API),
    FRONTEND_URL: WEB,
    PUBLIC_SITE_URL: WEB,
    // Vides = aucun WhatsApp ni e-mail réel, même si backend/.env contient des clés
    GREEN_API_INSTANCE_ID: '',
    GREEN_API_TOKEN: '',
    BREVO_API_KEY: '',
    SMTP_HOST: '',
    SMTP_USER: '',
    SMTP_PASS: '',
    VITE_API_BASE_URL: API,
  };
}

function lancer(titre, cmd, args, cwd, env = process.env) {
  const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', maxBuffer: 1e8 });
  const ok = r.status === 0;
  console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${titre}`);
  if (!ok) console.log(`${r.error?.message ?? ''}${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n').slice(-60).join('\n'));
  return ok;
}

function supprimerBase() {
  const url = urlBase('postgres');
  url.search = '';
  return lancer(`suppression de la base ${BASE}`, 'psql', [url.href, '-qc', `DROP DATABASE IF EXISTS ${BASE} WITH (FORCE)`], RACINE);
}

async function repond(url) {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(2000) })).ok;
  } catch {
    return false;
  }
}

async function attendre(url, nom) {
  for (let i = 0; i < 60; i++) {
    if (await repond(url)) return;
    await pause(500);
  }
  const journal = path.join(ETAT, `${nom}.log`);
  console.error(readFileSync(journal, 'utf8').split('\n').slice(-40).join('\n'));
  await arreter();
  stop(`${nom} ne répond pas après 30 s (${url}). Journal : ${journal}`);
}

async function arreter() {
  if (!existsSync(PIDS)) return;
  for (const [nom, pid] of Object.entries(JSON.parse(readFileSync(PIDS, 'utf8')))) {
    // Le numéro a pu être repris par un autre programme : on vérifie avant d'arrêter
    const commande = spawnSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' }).stdout ?? '';
    if (!/tsx|vite/.test(commande)) continue;
    const signal = (s) => {
      try {
        return process.kill(-pid, s);
      } catch {
        return false; // déjà arrêté
      }
    };
    signal('SIGTERM');
    // Vite attend la fermeture des onglets ouverts : arrêt forcé après 3 s
    for (let i = 0; i < 15 && signal(0); i++) await pause(200);
    signal('SIGKILL');
    console.log(`OK    arrêt ${nom}`);
  }
  rmSync(PIDS, { force: true });
}

// Les quatre contrôles sont indépendants : lancés ensemble
async function checks() {
  const bin = (dossier, nom) => path.join(dossier, 'node_modules', '.bin', nom);
  const controle = (titre, cmd, args, cwd) =>
    new Promise((fin) => {
      const p = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
      let sortie = '';
      p.stdout.on('data', (d) => (sortie += d));
      p.stderr.on('data', (d) => (sortie += d));
      p.on('error', (e) => (sortie += e.message));
      p.on('close', (code) => {
        console.log(`${code === 0 ? 'OK   ' : 'ÉCHEC'} ${titre}`);
        if (code !== 0) console.log(sortie.trim().split('\n').slice(-60).join('\n'));
        fin(code === 0);
      });
    });
  const resultats = await Promise.all([
    controle('backend : types', bin(BACK, 'tsc'), ['--noEmit', '-p', 'tsconfig.json'], BACK),
    controle('backend : tests unitaires', bin(BACK, 'vitest'), ['run', 'src'], BACK),
    controle('frontend : types', bin(FRONT, 'tsc'), ['--noEmit', '-p', 'tsconfig.json'], FRONT),
    controle('frontend : lint', bin(FRONT, 'eslint'), ['.'], FRONT),
  ]);
  if (resultats.includes(false)) stop('au moins un contrôle a échoué.');
}

async function up() {
  await arreter();
  for (const url of [`${API}/health`, WEB]) {
    if (await repond(url)) stop(`${url} est déjà occupé par un autre programme.`);
  }
  mkdirSync(ETAT, { recursive: true });
  const env = envIsole();
  const bin = (d, n) => path.join(d, 'node_modules', '.bin', n);
  if (!supprimerBase()) stop('PostgreSQL local injoignable ou psql absent.');
  if (!lancer('migrations', bin(BACK, 'prisma'), ['migrate', 'deploy'], BACK, env)) stop('migrations refusées.');
  if (!lancer('données de démonstration', bin(BACK, 'tsx'), ['prisma/seed.ts'], BACK, env)) stop('seed refusé.');

  const demarrer = (nom, cmd, args, cwd) => {
    const log = openSync(path.join(ETAT, `${nom}.log`), 'w');
    const p = spawn(cmd, args, { cwd, env, detached: true, stdio: ['ignore', log, log] });
    p.unref();
    return p.pid;
  };
  const pids = {
    api: demarrer('api', bin(BACK, 'tsx'), ['src/server.ts'], BACK),
    web: demarrer('web', bin(FRONT, 'vite'), ['--port', String(PORT_WEB), '--strictPort'], FRONT),
  };
  writeFileSync(PIDS, JSON.stringify(pids));
  await attendre(`${API}/health`, 'api');
  await attendre(WEB, 'web');
  console.log(`\nPrêt. Site : ${WEB}  API : ${API}  Base : ${BASE}`);
}

async function smoke() {
  if (!existsSync(PIDS) || !(await repond(`${API}/health`))) stop('environnement absent : lancer « up » d’abord.');
  let echecs = 0;
  const verifier = (titre, ok, detail) => {
    if (!ok) echecs++;
    console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${titre}${ok ? '' : `\n      reçu : ${JSON.stringify(detail)?.slice(0, 400)}`}`);
  };
  const appel = async (jeton, methode, chemin, corps, entetes = {}) => {
    const r = await fetch(API + chemin, {
      method: methode,
      headers: {
        ...(corps ? { 'Content-Type': 'application/json' } : {}),
        ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
        ...entetes,
      },
      body: corps ? JSON.stringify(corps) : undefined,
    });
    const type = r.headers.get('content-type') ?? '';
    if (type.includes('json')) return { code: r.status, ...(await r.json()) };
    return { code: r.status, octets: Buffer.from(await r.arrayBuffer()) };
  };
  const statut = (titre, r, attendu) => verifier(`${titre} → ${attendu}`, r.code === attendu, r);
  const exiger = (titre, r, attendu) => {
    statut(titre, r, attendu);
    if (r.code !== attendu) stop(`« ${titre} » est nécessaire à la suite du scénario.`);
    return r.data;
  };

  console.log('\n# Connexion et droits');
  // Comptes publics du seed (README), valables seulement sur une base locale
  const motDePasse = readFileSync(path.join(BACK, 'prisma/seed.ts'), 'utf8').match(/password: '([^']+)'/)?.[1];
  const jetons = {};
  for (const [role, identifier] of Object.entries({
    admin: 'admin@dslaircargo.com',
    chine: 'agent.chine@dslaircargo.com',
    guinee: 'agent.guinee@dslaircargo.com',
    caissier: 'caissier@dslaircargo.com',
    client: 'client@dslaircargo.com',
  })) {
    jetons[role] = exiger(`connexion ${role}`, await appel(null, 'POST', '/auth/login', { identifier, password: motDePasse }), 200).accessToken;
  }
  const { admin, chine, guinee, caissier, client } = jetons;
  statut('colis sans connexion', await appel(null, 'GET', '/colis'), 401);
  statut('client → liste des colis', await appel(client, 'GET', '/colis'), 403);
  statut('agent Chine → dashboard financier', await appel(chine, 'GET', '/dashboard/financier'), 403);
  statut('caissier → créances', await appel(caissier, 'GET', '/creances/kpis'), 403);
  statut('admin → dashboard financier', await appel(admin, 'GET', '/dashboard/financier'), 200);
  statut('agent Guinée → corridor Europe', await appel(guinee, 'GET', '/colis', null, { 'X-Corridor': 'EU' }), 403);

  console.log('\n# Réception : poids et prix');
  const cli = exiger('création client', await appel(chine, 'POST', '/clients', { fullName: 'Client Vérification', phoneGn: '+224620000099' }), 201);
  const nouveauColis = (description) =>
    appel(chine, 'POST', '/colis', {
      clientId: cli.id, description, poidsReelKg: 10, longueurCm: 60, largeurCm: 50, hauteurCm: 40, categorieTarif: 'STANDARD',
    });
  const colis = exiger('création colis', await nouveauColis('Colis payé'), 201);
  const simulation = exiger('simulateur public', await appel(null, 'POST', '/colis/simulate-price', { categorieTarif: 'STANDARD', poidsKg: 10 }), 200);
  verifier('numéro DSL-AAAA-XXXXX', /^DSL-\d{4}-\d{5}$/.test(colis.trackingId), colis.trackingId);
  verifier('poids volumétrique = 60×50×40 / 6000 = 20 kg', Number(colis.poidsVolumetriqueKg) === 20, colis.poidsVolumetriqueKg);
  verifier('poids taxable = max(10, 20) = 20 kg', Number(colis.poidsTaxableKg) === 20, colis.poidsTaxableKg);
  const prixSimule = Object.values(simulation).map(Number);
  verifier('prix facturé au poids RÉEL (identique au simulateur pour 10 kg)', prixSimule.includes(Number(colis.montantEstime)), { colis: colis.montantEstime, simulation });
  statut('poids négatif refusé', await appel(chine, 'POST', '/colis', { clientId: cli.id, description: 'Test', poidsReelKg: -1, categorieTarif: 'STANDARD' }), 400);
  statut('suivi public', await appel(null, 'GET', `/colis/track/${colis.trackingId}`), 200);

  console.log('\n# Blocage de livraison et paiements');
  const livrer = (c) => appel(guinee, 'POST', `/colis/${c.trackingId}/livrer`);
  statut('livrer sans facture', await livrer(colis), 403);
  const facture = exiger('création facture', await appel(admin, 'POST', '/factures', { clientId: cli.id, colisIds: [colis.id] }), 201);
  const total = Number(facture.montantTotal);
  verifier('numéro FAC-AAAA-XXXXX', /^FAC-\d{4}-\d{5}$/.test(facture.factureNumber), facture.factureNumber);
  verifier('total facture = prix du colis', total === Number(colis.montantEstime), facture.montantTotal);
  const payer = (montant, currency = 'GNF') =>
    appel(caissier, 'POST', '/paiements', { factureId: facture.id, montant, currency, method: 'ESPECES' });
  const etat = async (attendu) => {
    const r = await appel(admin, 'GET', `/factures/${facture.id}`);
    verifier(`facture ${attendu}`, r.data?.status === attendu, r.data?.status ?? r);
  };
  statut('livrer impayé', await livrer(colis), 403);
  statut('paiement en USD refusé (GNF seulement)', await payer(100, 'USD'), 400);
  statut('acompte 50 %', await payer(total / 2), 201);
  await etat('PARTIEL');
  statut('livrer payé à moitié', await livrer(colis), 403);
  statut('solde', await payer(total / 2), 201);
  await etat('PAYE');
  statut('livrer payé', await livrer(colis), 200);
  statut('livrer deux fois', await livrer(colis), 400);

  console.log('\n# Déblocage admin');
  const colis2 = exiger('création 2e colis', await nouveauColis('Colis débloqué'), 201);
  const facture2 = exiger('création 2e facture', await appel(admin, 'POST', '/factures', { clientId: cli.id, colisIds: [colis2.id] }), 201);
  const suite = (n) => Number(n.split('-')[2]);
  verifier('factures numérotées sans trou', suite(facture2.factureNumber) === suite(facture.factureNumber) + 1, [facture.factureNumber, facture2.factureNumber]);
  const debloquer = (jeton, motif) => appel(jeton, 'POST', `/factures/${facture2.id}/debloquer-livraison`, { motif });
  statut('déblocage par agent Guinée', await debloquer(guinee, 'Client de confiance'), 403);
  statut('déblocage sans motif', await debloquer(admin, ''), 400);
  statut('déblocage admin avec motif', await debloquer(admin, 'Client de confiance'), 200);
  statut('livrer débloqué', await livrer(colis2), 200);
  // Fil limité aux 5 dernières actions : lu juste après le déblocage et la livraison
  const audit = await appel(admin, 'GET', '/audit/recent');
  const actions = audit.data?.map?.((a) => a.action) ?? [];
  verifier('déblocage et livraison tracés au journal', ['facture:deblocage_livraison', 'colis:livre'].every((a) => actions.includes(a)), audit);

  console.log('\n# Documents PDF');
  for (const [titre, chemin] of [
    ['facture', `/factures/${facture.id}/pdf`],
    ['bon de sortie', `/colis/${colis.trackingId}/bon-de-sortie-pdf`],
  ]) {
    const r = await appel(admin, 'GET', chemin);
    verifier(`PDF ${titre}`, r.code === 200 && r.octets?.subarray(0, 4).toString() === '%PDF', r.octets ? r.code : r);
  }

  if (echecs) stop(`${echecs} contrôle(s) en échec.`);
  console.log('\nTous les contrôles passent.');
}

async function status() {
  console.log(`API  ${API} : ${(await repond(`${API}/health`)) ? 'en marche' : 'arrêtée'}`);
  console.log(`Site ${WEB} : ${(await repond(WEB)) ? 'en marche' : 'arrêté'}`);
}

const commandes = { checks, up, smoke, status, down: async () => { await arreter(); if (!supprimerBase()) process.exit(1); } };
const commande = commandes[process.argv[2]];
if (!commande) {
  console.log(AIDE);
  process.exit(process.argv[2] && !/^(-h|--help|help)$/.test(process.argv[2]) ? 1 : 0);
}
await commande();
