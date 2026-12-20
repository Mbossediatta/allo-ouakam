/**
 * Schéma de la base, versionné. On ajoute une migration à la fin du tableau ;
 * on ne modifie jamais une migration déjà appliquée en production.
 */
import type { Db } from './db.js'

const MIGRATIONS: string[] = [
  // 1 — quartiers, agents, sessions, signalements, journal
  `
  CREATE TABLE quartiers (
    id          text PRIMARY KEY,
    name        text NOT NULL,
    chief_name  text,
    lat         double precision,
    lng         double precision
  );

  CREATE TABLE staff (
    id            serial PRIMARY KEY,
    phone         text NOT NULL UNIQUE,
    name          text NOT NULL,
    role          text NOT NULL,
    password_hash text NOT NULL,
    active        boolean NOT NULL DEFAULT true,
    created_at    timestamptz NOT NULL DEFAULT now()
  );

  -- Le jeton de session n'est jamais stocké en clair : seulement son empreinte SHA-256.
  CREATE TABLE sessions (
    token_hash  text PRIMARY KEY,
    staff_id    integer NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
    created_at  timestamptz NOT NULL DEFAULT now(),
    expires_at  timestamptz NOT NULL
  );
  CREATE INDEX sessions_staff_idx ON sessions(staff_id);

  CREATE TABLE reports (
    tracking_id   text PRIMARY KEY,
    type          text NOT NULL,
    message       text NOT NULL DEFAULT '',
    has_voice     boolean NOT NULL DEFAULT false,
    has_photo     boolean NOT NULL DEFAULT false,
    lat           double precision,
    lng           double precision,
    phone         text NOT NULL,
    relay_for     text,
    quartier_id   text REFERENCES quartiers(id) ON DELETE SET NULL,
    service       text,
    agent_note    text,
    created_at    timestamptz NOT NULL DEFAULT now(),
    forwarded_at  timestamptz,
    resolved_at   timestamptz
  );
  CREATE INDEX reports_created_idx ON reports(created_at DESC);
  CREATE INDEX reports_phone_idx ON reports(phone);

  CREATE TABLE audit (
    id        serial PRIMARY KEY,
    at        timestamptz NOT NULL DEFAULT now(),
    staff_id  integer REFERENCES staff(id) ON DELETE SET NULL,
    who       text NOT NULL,
    action    text NOT NULL,
    target    text NOT NULL
  );
  CREATE INDEX audit_at_idx ON audit(at DESC);
  `,

  // 2 — rendez-vous, agenda, contenus publiés, budget participatif, consultation.
  // Les dates « calendaires » (échéances, clôtures) sont du texte AAAA-MM-JJ : pas de fuseau horaire en jeu.
  `
  CREATE TABLE appointments (
    reference   text PRIMARY KEY,
    subject     text NOT NULL,
    name        text NOT NULL,
    phone       text NOT NULL,
    slot_start  timestamptz NOT NULL,
    status      text NOT NULL DEFAULT 'pending',
    created_at  timestamptz NOT NULL DEFAULT now()
  );
  -- Un créneau ne peut être pris que par une seule demande non refusée.
  CREATE UNIQUE INDEX appointments_slot_taken ON appointments(slot_start) WHERE status <> 'declined';

  CREATE TABLE slot_blocks (
    slot_start  timestamptz PRIMARY KEY
  );

  CREATE TABLE announcements (
    id            serial PRIMARY KEY,
    title         jsonb NOT NULL,
    body          jsonb NOT NULL,
    tag           jsonb,
    photo         text,
    audio_url     text,
    published_at  timestamptz NOT NULL DEFAULT now()
  );

  CREATE TABLE realisations (
    id            serial PRIMARY KEY,
    title         jsonb NOT NULL,
    summary       jsonb NOT NULL,
    quartier_id   text NOT NULL REFERENCES quartiers(id),
    status        text NOT NULL,
    date          text NOT NULL,
    cost          bigint,
    partners      jsonb NOT NULL DEFAULT '[]',
    category      text NOT NULL,
    photo         text,
    photo_before  text,
    lat           double precision,
    lng           double precision,
    created_at    timestamptz NOT NULL DEFAULT now()
  );

  CREATE TABLE jobs (
    id            serial PRIMARY KEY,
    kind          text NOT NULL,
    title         text NOT NULL,
    organisation  text NOT NULL,
    quartier_id   text NOT NULL REFERENCES quartiers(id),
    deadline      text NOT NULL,
    contact       text NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
  );

  CREATE TABLE budget_campaigns (
    quartier_id  text PRIMARY KEY REFERENCES quartiers(id) ON DELETE CASCADE,
    envelope     bigint NOT NULL DEFAULT 0,
    ends_at      text
  );

  CREATE TABLE budget_projects (
    id           serial PRIMARY KEY,
    quartier_id  text NOT NULL REFERENCES quartiers(id),
    title        jsonb NOT NULL,
    description  jsonb NOT NULL,
    cost         bigint NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now()
  );

  -- Un vote par numéro de téléphone et par quartier.
  CREATE TABLE budget_votes (
    phone        text NOT NULL,
    quartier_id  text NOT NULL,
    project_id   integer NOT NULL REFERENCES budget_projects(id) ON DELETE RESTRICT,
    created_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (phone, quartier_id)
  );

  CREATE TABLE consultation_responses (
    id           serial PRIMARY KEY,
    quartier_id  text NOT NULL REFERENCES quartiers(id),
    priorities   text[] NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now()
  );
  `,

  // 3 — territoire : population des quartiers, équipements de la carte, annuaire des artisans, journal vocal.
  // Le nombre d'écoles et de structures de santé d'un quartier se déduit des équipements (pas de double saisie).
  `
  ALTER TABLE quartiers ADD COLUMN population integer;

  CREATE TABLE facilities (
    id           serial PRIMARY KEY,
    kind         text NOT NULL,
    name         text NOT NULL,
    quartier_id  text REFERENCES quartiers(id) ON DELETE SET NULL,
    lat          double precision NOT NULL,
    lng          double precision NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now()
  );

  CREATE TABLE artisans (
    id           serial PRIMARY KEY,
    name         text NOT NULL,
    trade        jsonb NOT NULL,
    quartier_id  text NOT NULL REFERENCES quartiers(id),
    phone        text NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now()
  );

  CREATE TABLE voice_journals (
    id            serial PRIMARY KEY,
    week          text NOT NULL,
    title         jsonb NOT NULL,
    duration_sec  integer NOT NULL,
    audio_url     text NOT NULL,
    published_at  timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX voice_journals_week_idx ON voice_journals(week DESC);
  `,

  // 4 — fichiers envoyés : photos et messages vocaux des signalements (privés), médias publiés par la mairie (publics).
  // Les octets sont sur disque (UPLOAD_DIR) ; la base garde la fiche. Le type est celui reconnu dans le contenu,
  // jamais celui annoncé par le navigateur.
  `
  CREATE TABLE files (
    id          text PRIMARY KEY,
    kind        text NOT NULL,
    mime        text NOT NULL,
    size        integer NOT NULL,
    public      boolean NOT NULL DEFAULT false,
    report_id   text REFERENCES reports(tracking_id) ON DELETE CASCADE,
    staff_id    integer REFERENCES staff(id) ON DELETE SET NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
  );
  CREATE INDEX files_report_idx ON files(report_id);
  CREATE INDEX files_orphans_idx ON files(created_at) WHERE report_id IS NULL AND NOT public;
  `,

  // 5 — un mot de passe provisoire (dicté à l'agent) doit être remplacé à la première connexion.
  `
  ALTER TABLE staff ADD COLUMN must_change_password boolean NOT NULL DEFAULT false;
  `,

  // 6 — une vidéo pour une réalisation (fichier servi par /api/files), avec le nom de son auteur.
  `
  ALTER TABLE realisations ADD COLUMN video text;
  ALTER TABLE realisations ADD COLUMN video_credit text;
  `,

  // 7 — l'agent qui a fait un signalement à la place d'un habitant (tableau de bord de l'agent relais).
  `
  ALTER TABLE reports ADD COLUMN relay_staff_id integer REFERENCES staff(id) ON DELETE SET NULL;
  CREATE INDEX reports_relay_staff_idx ON reports(relay_staff_id) WHERE relay_staff_id IS NOT NULL;
  `,

  // 8 — agent relais : rendez-vous pris pour un habitant, habitant prévenu de la résolution,
  // et tournée du jour (un quartier par agent et par jour).
  `
  ALTER TABLE appointments ADD COLUMN relay_staff_id integer REFERENCES staff(id) ON DELETE SET NULL;
  CREATE INDEX appointments_relay_staff_idx ON appointments(relay_staff_id) WHERE relay_staff_id IS NOT NULL;
  ALTER TABLE reports ADD COLUMN relay_notified_at timestamptz;
  CREATE TABLE relay_rounds (
    staff_id     integer NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
    day          text NOT NULL,
    quartier_id  text NOT NULL REFERENCES quartiers(id) ON DELETE CASCADE,
    PRIMARY KEY (staff_id, day)
  );
  CREATE INDEX relay_rounds_quartier_idx ON relay_rounds(quartier_id, day);
  `,

  // 9 — les octets des fichiers sont gardés dans la base, avec leur fiche : rien n'est perdu quand le disque
  // du serveur est effacé (hébergement sans disque persistant), et une sauvegarde de la base suffit.
  // Stockage EXTERNAL : sans recompression (photos, sons et vidéos le sont déjà), pour lire vite un morceau.
  `
  ALTER TABLE files ADD COLUMN data bytea;
  ALTER TABLE files ALTER COLUMN data SET STORAGE EXTERNAL;
  `,

  // 10 — aides et financements : la mairie publie un dispositif (aide Tabaski, fonds pour les jeunes…),
  // les habitants déposent leur dossier ; une demande libre de financement n'a pas de dispositif.
  // Pièces jointes (photos des papiers, message vocal) : privées, lisibles des seuls agents du module.
  `
  CREATE TABLE aid_programs (
    id           serial PRIMARY KEY,
    kind         text NOT NULL,
    title        jsonb NOT NULL,
    description  jsonb NOT NULL,
    documents    jsonb NOT NULL DEFAULT '{"fr":"","wo":""}',
    amount       bigint,
    deadline     text NOT NULL,
    closed       boolean NOT NULL DEFAULT false,
    created_at   timestamptz NOT NULL DEFAULT now()
  );

  CREATE TABLE aid_requests (
    reference       text PRIMARY KEY,
    program_id      integer REFERENCES aid_programs(id) ON DELETE RESTRICT,
    category        text,
    project_title   text,
    amount          bigint,
    name            text NOT NULL,
    phone           text NOT NULL,
    quartier_id     text REFERENCES quartiers(id) ON DELETE SET NULL,
    message         text NOT NULL DEFAULT '',
    status          text NOT NULL DEFAULT 'received',
    answer          text,
    relay_staff_id  integer REFERENCES staff(id) ON DELETE SET NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    decided_at      timestamptz
  );
  CREATE INDEX aid_requests_created_idx ON aid_requests(created_at DESC);
  CREATE INDEX aid_requests_phone_idx ON aid_requests(phone);
  -- Un dossier par numéro et par dispositif.
  CREATE UNIQUE INDEX aid_requests_once ON aid_requests(program_id, phone) WHERE program_id IS NOT NULL;

  ALTER TABLE files ADD COLUMN aid_request_id text REFERENCES aid_requests(reference) ON DELETE CASCADE;
  CREATE INDEX files_aid_request_idx ON files(aid_request_id);
  `,

  // 11 — alertes aux habitants (coupure d'eau, nettoyage, sécurité…) : bandeau en haut du portail jusqu'à leur dernier jour.
  `
  CREATE TABLE alerts (
    id          serial PRIMARY KEY,
    level       text NOT NULL,
    message     jsonb NOT NULL,
    ends_on     text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
  );
  `,

  // 12 — supervision : visites comptées par jour et par page (ni cookie, ni adresse IP), erreurs regroupées.
  `
  CREATE TABLE page_views (
    day     text NOT NULL,
    path    text NOT NULL,
    device  text NOT NULL,
    lang    text NOT NULL,
    views   integer NOT NULL DEFAULT 0,
    visits  integer NOT NULL DEFAULT 0,
    PRIMARY KEY (day, path, device, lang)
  );

  CREATE TABLE app_errors (
    id        serial PRIMARY KEY,
    source    text NOT NULL,
    message   text NOT NULL,
    place     text NOT NULL,
    detail    text,
    count     integer NOT NULL DEFAULT 1,
    first_at  timestamptz NOT NULL DEFAULT now(),
    last_at   timestamptz NOT NULL DEFAULT now()
  );
  CREATE UNIQUE INDEX app_errors_key ON app_errors(source, message, place);
  `,
]

export async function migrate(db: Db) {
  await db.query(`CREATE TABLE IF NOT EXISTS schema_version (version integer NOT NULL)`)
  const rows = await db.query<{ version: number }>(`SELECT version FROM schema_version`)
  let current = rows[0]?.version ?? 0
  if (!rows.length) await db.query(`INSERT INTO schema_version (version) VALUES (0)`)
  for (; current < MIGRATIONS.length; current++) {
    const sql = MIGRATIONS[current]!
    await db.transaction(async (tx) => {
      for (const statement of sql.split(/;\s*$/m).map((s) => s.trim()).filter(Boolean)) await tx.query(statement)
      await tx.query(`UPDATE schema_version SET version = $1`, [current + 1])
    })
  }
}
