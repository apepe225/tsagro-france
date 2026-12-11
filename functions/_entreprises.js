// Employeurs de l'agroalimentaire en France à surveiller (liste établie de mémoire, à corriger librement).
// Ce n'est pas un classement de fréquentation (ces chiffres ne sont pas publics) : on mélange grands groupes, coopératives et PME connues.
// Chaque nom sert à chercher les offres de l'entreprise ; une offre n'est gardée que si le nom de l'employeur correspond.
export const ENTREPRISES = [
  // lait et produits laitiers
  'Lactalis', 'Danone', 'Sodiaal', 'Savencia', 'Bel', 'Agrial', 'Eurial', 'Laïta', 'Triballat', 'Entremont', 'Yoplait', 'Candia', 'Even',
  // viande, charcuterie, plats préparés
  'Bigard', 'Cooperl', 'LDC', 'Fleury Michon', 'Herta', 'Sodebo', 'Charal', 'Madrange', 'Aoste', 'Tipiak', 'Cofigeo', 'Labeyrie', 'Delpeyrat', 'Gastronome', 'Elivia',
  // céréales, sucre, oléagineux, semences
  'Vivescia', 'Axéréal', 'Soufflet', 'InVivo', 'Tereos', 'Cristal Union', 'Limagrain', 'Euralis', 'Maïsadour', 'Cavac', 'Arterris', 'Natup', 'Noriap', 'Unéal', 'Océalia', 'Terrena', 'Avril', 'Saipol', 'Lesieur', 'Roquette', 'Lesaffre', 'RAGT', 'Florimond Desprez', 'Vilmorin',
  // fruits, légumes, surgelés
  'Bonduelle', 'Eureden', 'D\'aucy', 'Florette', 'McCain', 'Lamb Weston', 'Findus', 'Picard', 'Andros', 'Materne', 'Prince de Bretagne', 'Cecab',
  // épicerie, biscuits, boulangerie
  'McCormick', 'Unilever', 'Kraft Heinz', 'Panzani', 'Lustucru', 'Barilla', 'Cérélia', 'Pasquier', 'Saint Michel', 'Bahlsen', 'Jacquet', 'Harrys', 'Le Duff', 'Mondelez', 'Intersnack', 'Cémoi', 'Valrhona', 'Barry Callebaut', 'Ferrero', 'Haribo', 'Mars', 'Nestlé', 'Bonne Maman', 'Maille', 'Amora',
  // boissons
  'Pernod Ricard', 'Rémy Cointreau', 'Moët Hennessy', 'Castel', 'Coca-Cola', 'Orangina', 'Heineken', 'Kronenbourg', 'Brasseries Kronenbourg', 'Perrier', 'Evian', 'Nespresso',
  // ingrédients, arômes, nutrition
  'Cargill', 'ADM', 'Bunge', 'Louis Dreyfus', 'Givaudan', 'Firmenich', 'Ingredia', 'Solina', 'Puratos', 'Tate & Lyle', 'DSM', 'Synutra',
  // nutrition animale et petfood
  'Neovia', 'Nutréa', 'Evialis', 'Sanders', 'Royal Canin', 'Purina', 'Tarvel', 'Techna',
  // produits de la mer
  'Cité Marine', 'Petit Navire', 'Mowi', 'Thai Union', 'Delpierre', 'Saupiquet',
];

// Pages carrières lisibles directement (API publique de la plateforme de recrutement de l'entreprise).
// ATTENTION : adresses écrites de mémoire, NON vérifiées. Une adresse fausse ne casse rien : elle renvoie 0 offre
// et l'erreur apparaît dans le champ « Carrières » de /api/offres?refresh=1. Corrige ou ajoute des lignes librement.
//  t: 'workday'        -> host (ex. nestle.wd3.myworkdayjobs.com), tenant, site
//  t: 'smartrecruiters' -> id (nom de l'entreprise dans l'adresse jobs.smartrecruiters.com/<id>)
//  t: 'greenhouse'      -> id (jobs.greenhouse.io/<id>)
//  t: 'lever'           -> id (jobs.lever.co/<id>)
export const CARRIERES = [
  { n: 'Nestlé', t: 'workday', host: 'nestle.wd3.myworkdayjobs.com', tenant: 'nestle', site: 'External' },
  { n: 'Unilever', t: 'workday', host: 'unilever.wd3.myworkdayjobs.com', tenant: 'unilever', site: 'Unilever_Experienced_Professionals' },
  { n: 'Mondelez', t: 'workday', host: 'mdlz.wd3.myworkdayjobs.com', tenant: 'mdlz', site: 'External' },
  { n: 'Cargill', t: 'workday', host: 'cargill.wd5.myworkdayjobs.com', tenant: 'cargill', site: 'External_Career_Site' },
  { n: 'PepsiCo', t: 'workday', host: 'pepsico.wd1.myworkdayjobs.com', tenant: 'pepsico', site: 'PepsiCoJobs' },
  { n: 'Mars', t: 'workday', host: 'mars.wd3.myworkdayjobs.com', tenant: 'mars', site: 'External' },
  { n: 'Kraft Heinz', t: 'workday', host: 'kraftheinz.wd1.myworkdayjobs.com', tenant: 'kraftheinz', site: 'KraftHeinz' },
  { n: 'McCain', t: 'smartrecruiters', id: 'McCainFoods' },
  { n: 'Bonduelle', t: 'smartrecruiters', id: 'Bonduelle' },
];
