// Les fiches de démarches par situation (version 43 ; arrêt maladie, recherche d'emploi et retraite en version 44).
// Chaque fiche résume une page officielle de Service-Public.gouv.fr (DILA), lue le 2 décembre 2026.
// Ce qui est écrit ici doit se retrouver sur la page citée : on ne complète pas de mémoire.
// Les fiches disent ce que fait la démarche et comment elle se passe ; jamais à quoi la personne a droit.

export const FICHES_LUES_LE = '2026-12-02';

const SP = 'https://www.service-public.gouv.fr/particuliers/vosdroits/';

export const SITUATIONS = [
  { id: 'arret', titre: 'Arrêt maladie', detail: 'envoi, prolongation, reprise du travail' },
  { id: 'at', titre: 'Accident du travail', detail: 'ou maladie professionnelle' },
  { id: 'ald', titre: 'Affection de longue durée (ALD)', detail: 'prise en charge à 100 %' },
  { id: 'invalidite', titre: 'Invalidité', detail: 'capacité de travail réduite, hors accident du travail' },
  { id: 'mdph', titre: 'Handicap, MDPH', detail: 'RQTH, carte mobilité inclusion, AAH, PCH' },
  { id: 'chomage', titre: 'Recherche d’emploi', detail: 'inscription à France Travail' },
  { id: 'retraite', titre: 'Retraite', detail: 'demande, départ anticipé' },
];

export const FICHES = [
  // ---------- Arrêt maladie (version 44) ----------
  {
    id: 'arret-envoyer', situation: 'arret', organisme: 'Assurance Maladie (CPAM)',
    titre: 'Envoyer l’arrêt de travail',
    resume: 'Quand un médecin prescrit un arrêt maladie, il faut prévenir l’employeur et envoyer l’arrêt à l’Assurance Maladie, dans les délais.',
    points: [
      'Prévenir l’employeur sans délai, par tout moyen ; sauf règle de la convention collective, l’usage est de le faire dans les 48 heures.',
      'Envoyer le volet 3 à l’employeur, et les volets 1 et 2 à la CPAM (ou à la MSA). Souvent, le médecin envoie lui-même les volets 1 et 2 par internet : il ne reste alors que le volet 3.',
      'Sur papier, seul le formulaire sécurisé (Cerfa n° 10170*08) est accepté : plus de photocopie ni de scan depuis le 1er septembre 2025.',
      'Pendant l’arrêt : suivre les prescriptions, accepter les contrôles, respecter les heures de sortie, pas d’activité sans l’accord du médecin traitant.',
    ],
    delais: [
      '48 heures pour envoyer l’arrêt à la CPAM. En cas de nouveau retard dans les 2 ans, les indemnités journalières peuvent être réduites (sauf hospitalisation ou impossibilité justifiée).',
      'Depuis le 1er septembre 2026, un premier arrêt ne dépasse pas 31 jours par prescription, sauf justification du médecin ; il peut ensuite être prolongé.',
    ],
    formulaires: [],
    source: { titre: 'Arrêt maladie : démarches à effectuer par le salarié', url: `${SP}F303`, verifie: '1er septembre 2026' },
  },
  {
    id: 'arret-prolonger', situation: 'arret', organisme: 'Assurance Maladie (CPAM)',
    titre: 'Faire prolonger l’arrêt',
    resume: 'Si l’état de santé le demande, l’arrêt peut être prolongé, autant de fois que nécessaire.',
    points: [
      'En principe, seul le médecin traitant ou le médecin qui a prescrit le premier arrêt peut le prolonger (exceptions : son remplaçant, un spécialiste consulté à la demande du médecin traitant, le médecin de l’hôpital).',
      'Depuis le 1er septembre 2026, chaque prolongation est limitée à 62 jours, sauf justification du médecin. Ce n’est pas une limite de la durée totale.',
      'Comme pour le premier arrêt : volets 1 et 2 à la CPAM, volet 3 à l’employeur, et prévenir l’employeur (l’usage est de le faire dans les 48 heures).',
    ],
    delais: [],
    formulaires: [],
    source: { titre: 'Arrêt maladie : démarches à effectuer par le salarié', url: `${SP}F303`, verifie: '1er septembre 2026' },
  },
  {
    id: 'reprise-travail', situation: 'arret', aussi: ['at'], organisme: 'Employeur',
    titre: 'Préparer la reprise du travail',
    resume: 'Avant et après la reprise, plusieurs rendez-vous existent avec l’employeur et le médecin du travail. La reprise peut aussi se faire à temps partiel pour raison de santé.',
    points: [
      'Après plus de 30 jours d’arrêt, un rendez-vous de liaison avec l’employeur peut être demandé, par le salarié ou par l’employeur. Il est facultatif et ce n’est pas une visite médicale.',
      'La visite de reprise chez le médecin du travail est obligatoire notamment après un accident du travail ayant entraîné au moins 30 jours d’arrêt, et après une maladie professionnelle. L’employeur l’organise au plus tard 8 jours après la reprise.',
      'Temps partiel thérapeutique : le médecin traitant le prescrit ; volets 1 et 2 à la CPAM, volet 3 à l’employeur. L’employeur organise une visite avec le médecin du travail, puis donne son accord. Le médecin-conseil de la CPAM se prononce sur les indemnités journalières.',
      'Les règles diffèrent selon que l’arrêt a duré moins de 60 jours ou au moins 60 jours : la fiche officielle détaille les deux cas.',
    ],
    delais: [],
    formulaires: [],
    source: { titre: 'Arrêt maladie : reprise du travail du salarié', url: `${SP}F144`, verifie: '1er décembre 2026' },
  },

  // ---------- Accident du travail ----------
  {
    id: 'at-declarer', situation: 'at', organisme: 'Assurance Maladie (CPAM)',
    titre: 'Déclarer l’accident du travail',
    resume: 'Prévenir l’employeur, faire constater les lésions par un médecin, puis la CPAM décide si l’accident est reconnu comme accident du travail.',
    points: [
      'Prévenir l’employeur dans la journée de l’accident, au plus tard dans les 24 heures, par tout moyen (sauf force majeure ou motif légitime, comme une hospitalisation).',
      'C’est l’employeur qui déclare l’accident à la CPAM (ou à la MSA), dans les 48 heures. S’il ne le fait pas, la personne peut le déclarer elle-même dans les 2 ans.',
      'Faire constater son état par le médecin de son choix : il établit le certificat médical initial et, si besoin, l’arrêt de travail.',
      'L’employeur remet une feuille d’accident : à présenter à chaque professionnel de santé. Les soins liés à l’accident sont remboursés à 100 % sans avance de frais.',
    ],
    delais: [
      'La CPAM a 30 jours, après réception de la déclaration et du certificat médical initial, pour reconnaître ou non l’accident ; 2 mois de plus en cas d’examen ou d’enquête.',
      'Sans décision dans le délai, le caractère professionnel de l’accident est reconnu.',
      'En cas de refus : recours écrit devant la commission de recours amiable (CRA), de préférence par lettre recommandée avec accusé de réception.',
    ],
    formulaires: [{ titre: 'Déclarer un accident du travail ou de trajet', url: `${SP}R14587` }],
    source: { titre: 'Accident du travail : démarches à effectuer', url: `${SP}F171`, verifie: '29 janvier 2025' },
  },
  {
    id: 'at-rechute', situation: 'at', organisme: 'Assurance Maladie (CPAM)',
    titre: 'Déclarer une rechute',
    resume: 'Après guérison ou consolidation, l’état de santé peut s’aggraver : c’est une rechute, à déclarer à la CPAM.',
    points: [
      'Transmettre à la CPAM (ou à la MSA) un certificat médical établi par le médecin traitant.',
      'La caisse envoie une copie à l’employeur, qui peut faire des remarques sur le lien avec l’accident.',
      'La caisse fournit une nouvelle feuille d’accident.',
    ],
    delais: [],
    formulaires: [],
    source: { titre: 'Accident du travail : démarches à effectuer', url: `${SP}F171`, verifie: '29 janvier 2025' },
  },
  {
    id: 'at-ipp', situation: 'at', organisme: 'Assurance Maladie (CPAM)',
    titre: 'Incapacité permanente (taux d’IPP)',
    resume: 'S’il reste des séquelles durables, la CPAM fixe un taux d’incapacité permanente qui donne lieu à une indemnisation.',
    points: [
      'La CPAM (ou la MSA) fixe le taux d’IPP après avis de son médecin-conseil, parfois du médecin du travail.',
      'Selon le taux, l’indemnité est versée en capital (moins de 10 %) ou sous forme de rente.',
      'Le taux peut être révisé si l’état de santé évolue.',
      'Attention : les règles ont changé en 2026 (décrets du 7 mai 2026) ; la fiche officielle est en cours de mise à jour.',
    ],
    delais: [
      'On peut demander l’avis du médecin-conseil dans les 10 jours suivant la notification du taux.',
      'Contestation possible devant la commission médicale de recours amiable dans les 2 mois suivant la notification.',
    ],
    formulaires: [],
    source: { titre: 'Accident du travail : indemnisation en cas d’incapacité permanente', url: `${SP}F14840`, verifie: '1er avril 2026' },
  },

  // ---------- ALD ----------
  {
    id: 'ald-demande', situation: 'ald', organisme: 'Assurance Maladie (CPAM)',
    titre: 'Demander la prise en charge à 100 % (ALD)',
    resume: 'Pour certaines maladies longues et coûteuses, les soins liés sont remboursés au maximum du tarif de la Sécurité sociale. La liste comprend notamment l’insuffisance cardiaque grave, les troubles du rythme graves et la maladie coronaire.',
    points: [
      'C’est le médecin traitant qui fait la demande, en remplissant le protocole de soins (parfois un autre médecin, par exemple à l’hôpital).',
      'Le protocole est accepté par le médecin-conseil de l’Assurance Maladie. Il a 3 volets : un pour le médecin traitant, un pour le médecin-conseil, un pour la personne.',
      'Le signer et le présenter à chaque médecin consulté. Les ordonnances « bizone » séparent les soins liés à l’ALD (en haut) des autres (en bas).',
      'Restent à payer : dépassements d’honoraires, participation forfaitaire de 2 €, franchise médicale, forfait hospitalier, médicaments à service médical rendu faible.',
    ],
    delais: [],
    formulaires: [{ titre: 'Protocole de soins (rempli par le médecin)', url: `${SP}R15682` }],
    aide: 'Santé Info Droits (associations d’usagers) : 01 53 62 40 30, prix d’un appel normal.',
    source: { titre: 'Prise en charge d’une affection de longue durée (ALD)', url: `${SP}F34068`, verifie: '15 octobre 2026' },
  },
  {
    id: 'ald-renouveler', situation: 'ald', organisme: 'Assurance Maladie (CPAM)',
    titre: 'Renouveler l’ALD',
    resume: 'La prise en charge est accordée pour une durée donnée, écrite sur le protocole de soins.',
    points: [
      'À la fin de la période, si la maladie demande toujours des soins actifs, le médecin fait une demande de renouvellement.',
      'Le renouvellement est possible tant que l’état de santé le justifie, sans limite d’âge ni de nombre.',
      'Astuce du carnet : notez la date de fin du protocole comme date « à surveiller ».',
    ],
    delais: [],
    formulaires: [],
    source: { titre: 'Prise en charge d’une affection de longue durée (ALD)', url: `${SP}F34068`, verifie: '15 octobre 2026' },
  },

  // ---------- Invalidité ----------
  {
    id: 'invalidite-pension', situation: 'invalidite', organisme: 'Assurance Maladie (CPAM)',
    titre: 'Pension d’invalidité',
    resume: 'Pour une capacité de travail ou de gain réduite d’au moins deux tiers après un accident ou une maladie d’origine non professionnelle. Si l’origine est professionnelle, voir la fiche « Incapacité permanente ».',
    points: [
      'Il faut des conditions de durée d’affiliation à la Sécurité sociale et de travail (ou de cotisations) : elles sont détaillées sur la fiche officielle.',
      'La CPAM peut proposer elle-même la pension ; sinon, la personne la demande avec le formulaire « Demande de pension d’invalidité » et les justificatifs listés dans sa notice.',
      'Le médecin-conseil classe la personne dans l’une des 3 catégories. Ce classement peut changer.',
      'Être en 2e ou 3e catégorie ne vaut pas inaptitude au travail : c’est le médecin du travail qui la constate.',
    ],
    delais: [
      'Demande dans les 12 mois qui suivent, selon le cas, la consolidation, la constatation de l’invalidité, la stabilisation de l’état ou la fin des indemnités journalières.',
      'Réponse de la caisse dans les 2 mois ; sans réponse au bout de 2 mois, la demande est refusée.',
      'En cas de refus : nouvelle demande dans les 12 mois, ou contestation selon la procédure indiquée par la caisse.',
    ],
    formulaires: [{ titre: 'Demande de pension d’invalidité', url: `${SP}R1261` }],
    source: { titre: 'Pension d’invalidité de la Sécurité sociale', url: `${SP}F672`, verifie: '1er avril 2026' },
  },

  // ---------- Handicap, MDPH ----------
  {
    id: 'mdph-dossier', situation: 'mdph', organisme: 'MDPH',
    titre: 'Le dossier de demande à la MDPH',
    resume: 'Un seul formulaire sert pour plusieurs demandes à la MDPH : AAH, PCH, carte mobilité inclusion, RQTH, orientation…',
    points: [
      'Formulaire Cerfa n° 15692, à envoyer avec les justificatifs à la MDPH du lieu de résidence.',
      'Un certificat médical (Cerfa n° 15695) est à joindre ; il est rempli par le médecin.',
      'La demande peut aussi se faire en ligne si la MDPH du département propose ce service.',
      'La commission de la MDPH (CDAPH) examine la demande.',
    ],
    delais: [],
    formulaires: [
      { titre: 'Formulaire de demande et certificat médical', url: `${SP}R19993` },
      { titre: 'Demande en ligne (selon la MDPH)', url: `${SP}R67285` },
    ],
    source: { titre: 'Demande ou renouvellement de prestations Handicap', url: `${SP}R19993`, verifie: '13 juillet 2026' },
  },
  {
    id: 'mdph-rqth', situation: 'mdph', organisme: 'MDPH',
    titre: 'Reconnaissance de travailleur handicapé (RQTH)',
    resume: 'Une décision qui ouvre des mesures pour garder son emploi ou en trouver un : horaires ou poste aménagés, dispositifs d’insertion.',
    points: [
      'La demande est strictement personnelle : l’employeur ne peut pas la faire à la place de la personne.',
      'Elle se fait auprès de la MDPH, avec le formulaire unique. Une première demande ou un renouvellement d’AAH engage la RQTH d’office.',
      'Dire sa RQTH à son employeur n’est pas obligatoire.',
    ],
    delais: [
      'Réponse de la commission (CDAPH) dans un délai de 4 mois ; sans réponse au bout de 4 mois, la demande est rejetée.',
    ],
    formulaires: [{ titre: 'Formulaire de demande et certificat médical', url: `${SP}R19993` }],
    source: { titre: 'Qu’est-ce que la RQTH ?', url: `${SP}F1650`, verifie: '24 mars 2026' },
  },
  {
    id: 'mdph-cmi', situation: 'mdph', organisme: 'MDPH',
    titre: 'Carte mobilité inclusion (CMI)',
    resume: 'Une carte gratuite pour faciliter les déplacements, avec trois mentions possibles : stationnement, priorité, invalidité.',
    points: [
      'Stationnement : se garer sur les places réservées et gratuitement sur les places ouvertes au public. Elle est liée à la personne, pas au véhicule.',
      'Priorité : places assises et files d’attente prioritaires. Invalidité : les mêmes avantages, avec des réductions en plus.',
      'Demande avec le formulaire unique de la MDPH (Cerfa n° 15692) et les justificatifs.',
      'L’ancienne carte de stationnement reste valable jusqu’au 31 décembre 2026.',
    ],
    delais: ['La carte est accordée pour 1 an au minimum, ou à vie, selon l’évolution du handicap.'],
    formulaires: [{ titre: 'Formulaire de demande et certificat médical', url: `${SP}R19993` }],
    source: { titre: 'Carte mobilité inclusion (CMI)', url: `${SP}F34049`, verifie: '28 avril 2026' },
  },
  {
    id: 'mdph-aah-pch', situation: 'mdph', organisme: 'MDPH',
    titre: 'AAH et PCH',
    resume: 'Deux aides demandées à la MDPH, avec le même formulaire.',
    points: [
      'AAH (allocation aux adultes handicapés) : une aide financière pour avoir un minimum de ressources, à partir d’un certain taux d’incapacité.',
      'PCH (prestation de compensation du handicap) : prend en charge les surcoûts liés au handicap dans la vie quotidienne.',
      'Les conditions et montants sont sur les fiches officielles ; un simulateur officiel aide à connaître les prestations possibles.',
    ],
    delais: [],
    formulaires: [
      { titre: 'Fiche officielle de l’AAH', url: `${SP}F12242` },
      { titre: 'Fiche officielle de la PCH', url: `${SP}F14202` },
      { titre: 'Simulateur des prestations sociales', url: `${SP}R54933` },
    ],
    source: { titre: 'Je suis en situation de handicap', url: `${SP}F31029`, verifie: '17 septembre 2024' },
  },
  // ---------- Recherche d'emploi (version 44) ----------
  {
    id: 'chomage-inscription', situation: 'chomage', organisme: 'France Travail',
    titre: 'S’inscrire à France Travail',
    resume: 'L’inscription n’est pas obligatoire. Elle donne le statut de demandeur d’emploi : accompagnement, formation, allocation chômage selon la situation.',
    points: [
      'Pour s’inscrire : chercher un emploi et être disponible, avoir plus de 16 ans, habiter en France.',
      'En ligne sur francetravail.fr (« M’inscrire, me réinscrire »), ou dans une agence, ouverte le matin sans rendez-vous.',
      'La carte Vitale est indispensable. Selon la situation : attestation employeur, derniers bulletins de salaire, arrêt maladie, CV, RIB. Les documents peuvent être envoyés en plusieurs fois.',
      'Une convocation à un premier entretien arrive ensuite par mail et par courrier.',
    ],
    delais: ['Inscription possible dès le lendemain de la fin d’un contrat de travail, ou à la fin du préavis.'],
    formulaires: [{ titre: 'S’inscrire à France Travail', url: `${SP}R49998` }],
    source: { titre: 'Chômage : inscription à France Travail', url: `${SP}F1636`, verifie: '10 octobre 2025' },
  },

  // ---------- Retraite (version 44) ----------
  {
    id: 'retraite-demande', situation: 'retraite', organisme: 'Assurance retraite (Carsat)',
    titre: 'Demander sa retraite',
    resume: 'Une seule demande en ligne, transmise à toutes les caisses de retraite de base et complémentaires.',
    points: [
      'Sur le site officiel Info Retraite, depuis son compte retraite : « Mes démarches / Demander ma retraite ».',
      'Un outil officiel donne la liste des justificatifs à joindre (scannés ou photographiés).',
      'La retraite commence toujours le 1er jour d’un mois, et jamais avant la date de la demande.',
    ],
    delais: ['Faire la demande au moins 5 mois avant la date de départ souhaitée.'],
    formulaires: [
      { titre: 'Info Retraite : mon compte retraite', url: `${SP}R46083` },
      { titre: 'Liste des justificatifs à joindre', url: `${SP}R71920` },
    ],
    source: { titre: 'Comment faire sa demande de retraite lorsqu’on est salarié ?', url: `${SP}F13941`, verifie: '1er septembre 2025' },
  },
  {
    id: 'retraite-anticipee', situation: 'retraite', aussi: ['mdph', 'at'], organisme: 'Assurance retraite (Carsat)',
    titre: 'Retraite anticipée : handicap, incapacité, inaptitude',
    resume: 'Trois dispositifs permettent, sous conditions, de partir plus tôt en raison de la santé.',
    points: [
      'Handicap : à partir de 55 ans, sous conditions de trimestres cotisés avec une incapacité permanente d’au moins 50 % (ou une situation de handicap comparable).',
      'Incapacité permanente d’origine professionnelle d’au moins 10 % : à partir de 60 ans, sous conditions.',
      'Inaptitude au travail reconnue : à partir de 62 ans, sous conditions.',
      'Pour le départ anticipé pour handicap : demander d’abord une attestation à la Carsat. Si des justificatifs manquent, la MDPH peut fournir des duplicatas de ses décisions.',
      'La fiche officielle conseille de ne pas arrêter de travailler avant d’avoir la confirmation de toutes ses caisses de retraite.',
    ],
    delais: ['L’attestation de la Carsat est délivrée au plus tôt 6 mois avant la date de départ possible.'],
    formulaires: [
      { titre: 'Simulateur : conditions de départ anticipé pour handicap', url: `${SP}R64405` },
      { titre: 'Demande d’attestation de départ anticipé (handicap)', url: `${SP}R73805` },
      { titre: 'Demande de retraite pour incapacité permanente', url: `${SP}R24448` },
    ],
    source: { titre: 'Retraite du salarié handicapé', url: `${SP}F16337`, verifie: '21 août 2025' },
  },
];

// ---------- Les formulaires officiels (version 45) ----------
// Lien vers la page Service-Public du formulaire, plutôt que vers le PDF : la page reste à jour quand le Cerfa change.
// « qui » : qui remplit le formulaire, d'après la page officielle.
export const FORMULAIRES = [
  { id: 'cerfa-15692', situation: 'mdph', qui: 'vous', cerfa: 'Cerfa n° 15692*01',
    titre: 'Demande à la MDPH (AAH, PCH, CMI, RQTH…)',
    note: 'Un seul formulaire pour plusieurs demandes. À joindre : le certificat médical rempli par le médecin et les justificatifs listés sur la page.',
    url: `${SP}R19993`, verifie: '13 juillet 2026' },
  { id: 'cerfa-11174', situation: 'invalidite', qui: 'vous', cerfa: 'Cerfa n° 11174*05 (S4150)',
    titre: 'Demande de pension d’invalidité',
    note: 'À envoyer à la CPAM, avec les justificatifs listés dans la notice.',
    url: `${SP}R1261`, verifie: '10 février 2022' },
  { id: 'cerfa-14463', situation: 'at', qui: 'employeur', cerfa: 'Cerfa n° 14463*03 (S6200)',
    titre: 'Déclaration d’accident du travail',
    note: 'Normalement remplie par l’employeur. S’il ne déclare pas l’accident, la personne peut le faire elle-même dans les 2 ans.',
    url: `${SP}R14587`, verifie: '17 avril 2026' },
  { id: 'retraite-attestation-handicap', situation: 'retraite', qui: 'vous', cerfa: 'Formulaire de l’Assurance retraite',
    titre: 'Attestation de départ anticipé (handicap)',
    note: 'À partir de 55 ans. À transmettre à la Carsat, depuis l’espace personnel du site lassuranceretraite.fr.',
    url: `${SP}R73805`, verifie: '30 septembre 2025' },
  { id: 'retraite-anticipee-handicap', situation: 'retraite', qui: 'vous', cerfa: 'Formulaire de l’Assurance retraite',
    titre: 'Demande de retraite anticipée (handicap)',
    note: 'Une seule demande pour la retraite de base de plusieurs régimes.',
    url: `${SP}R17517`, verifie: '4 mars 2022' },
  { id: 'retraite-incapacite', situation: 'retraite', qui: 'vous', cerfa: 'Formulaire de l’Assurance retraite',
    titre: 'Demande de retraite pour incapacité permanente d’origine professionnelle',
    note: 'Pour un accident du travail ou une maladie professionnelle (hors accident de trajet), à partir de 60 ans, avec un taux d’incapacité d’au moins 10 %.',
    url: `${SP}R24448`, verifie: '25 août 2025' },
  { id: 'retraite-personnelle', situation: 'retraite', qui: 'vous', cerfa: 'Formulaire de l’Assurance retraite',
    titre: 'Demande de retraite (sur papier)',
    note: 'La demande peut aussi se faire en ligne sur Info Retraite ; sur papier, l’envoyer à la caisse de la dernière activité.',
    url: `${SP}R1388`, verifie: '25 août 2025' },
  { id: 'cerfa-15695', situation: 'mdph', qui: 'medecin', cerfa: 'Cerfa n° 15695',
    titre: 'Certificat médical pour la MDPH',
    note: 'Rempli par le médecin, à joindre à la demande à la MDPH. Il est proposé sur la même page que la demande.',
    url: `${SP}R19993`, verifie: '13 juillet 2026' },
  { id: 'cerfa-11626', situation: 'ald', qui: 'medecin', cerfa: 'Cerfa n° 11626*07 (S3501)',
    titre: 'Protocole de soins (ALD)',
    note: 'Remis par le médecin traitant. Il contient une notice pour le patient. À présenter aux médecins consultés.',
    url: `${SP}R15682`, verifie: '4 avril 2022' },
  { id: 'cerfa-10170', situation: 'arret', qui: 'medecin', cerfa: 'Cerfa n° 10170*08',
    titre: 'Avis d’arrêt de travail',
    note: 'Rempli par le médecin. Sur papier, seul le formulaire sécurisé remis par le médecin est accepté : la page montre un spécimen.',
    url: `${SP}R1458`, verifie: '28 avril 2026' },
];

export const ficheParId = (id) => FICHES.find((f) => f.id === id) ?? null;
export const fichesDeSituation = (situation) => FICHES.filter((f) => f.situation === situation || (f.aussi ?? []).includes(situation));
