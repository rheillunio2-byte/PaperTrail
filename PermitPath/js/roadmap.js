/* PermitPath Permit Finder: questions + rule engine (pure). The output is preparation guidance, not a legal determination. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.PP = root.PP || {}; root.PP.roadmap = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  const REGIONS = ['NCR (National Capital Region)', 'CAR (Cordillera Administrative Region)', 'Region I (Ilocos)', 'Region II (Cagayan Valley)', 'Region III (Central Luzon)', 'Region IV-A (CALABARZON)', 'MIMAROPA (Region IV-B)', 'Region V (Bicol)', 'Region VI (Western Visayas)', 'Region VII (Central Visayas)', 'Region VIII (Eastern Visayas)', 'Region IX (Zamboanga Peninsula)', 'Region X (Northern Mindanao)', 'Region XI (Davao)', 'Region XII (SOCCSKSARGEN)', 'Region XIII (Caraga)', 'BARMM'];
  const INDUSTRIES = [['food', 'Food and beverage'], ['retail', 'Retail and trading'], ['online', 'Online selling and digital'], ['services', 'Services'], ['manufacturing', 'Manufacturing'], ['healthcare', 'Healthcare and pharmaceuticals'], ['tourism', 'Tourism and hospitality'], ['transport', 'Transportation'], ['education', 'Education and training'], ['finance', 'Financial services'], ['telecom', 'Telecommunications'], ['construction', 'Construction'], ['agri', 'Agriculture and fisheries']];
  const isCDO = a => /cagayan\s*de\s*oro|\bcdo\b/i.test((a && (a.city || '')) + ' ' + (a && a.lgu === 'cdo' ? 'cdo' : ''));

  const has = (a, k, v) => Array.isArray(a[k]) ? a[k].includes(v) : a[k] === v;
  const physical = a => ['physical', 'home'].includes(a.mode) || (Array.isArray(a.mode) && a.mode.length === 0 && false);
  const foodAsked = a => !['finance', 'telecom'].includes(a.industry);
  const productsAsked = a => ['food', 'retail', 'manufacturing', 'healthcare', 'agri', 'online'].includes(a.industry);
  const handles = a => Array.isArray(a.products) ? a.products.filter(x => x !== 'none') : [];
  const envAsked = a => ['manufacturing', 'food', 'healthcare', 'construction', 'agri'].includes(a.industry) || handles(a).includes('manufacture');

  const QUESTIONS = [
    { id: 'lgu', step: 'Where', label: 'Where will the business operate?', type: 'lgu', help: 'Local requirements differ by city or municipality. Cagayan de Oro has a local guide in PermitPath; for other places you get national guidance plus a pointer to your local BPLO.', required: true },
    { id: 'structure', step: 'Structure', label: 'What business structure do you plan to use?', type: 'radio', required: true, help: 'Not sure? Compare DTI, SEC and CDA in the Directory first. You can change this answer later.',
      options: [['sole', 'Sole proprietorship', 'One owner, registered with DTI'], ['opc', 'One Person Corporation', 'Single stockholder corporation, SEC'], ['corp', 'Corporation', 'Two or more stockholders, SEC'], ['partnership', 'Partnership', 'Two or more partners, SEC'], ['coop', 'Cooperative', 'Member-owned, CDA']] },
    { id: 'industry', step: 'Industry', label: 'Which industry is closest to your business?', type: 'select', required: true, options: INDUSTRIES.map(i => [i[0], i[1]]) },
    { id: 'activity', step: 'Industry', label: 'Describe what you will sell or do (optional)', type: 'text', placeholder: 'e.g. Home bakery selling cakes, or freelance graphic design', help: 'Shown on your roadmap. It does not change the rules, so answer the questions that follow carefully.' },
    { id: 'mode', step: 'Operations', label: 'How will you operate?', type: 'radio', required: true, options: [['physical', 'Physical store, office or workshop', 'Customers or staff at a commercial space'], ['home', 'Home-based', 'Run from your residence'], ['online', 'Online-only', 'No customer-facing premises'], ['mobile', 'Mobile', 'Cart, truck or on-the-go']] },
    { id: 'premises', step: 'Operations', label: 'Do you own or lease the premises?', type: 'radio', showIf: a => ['physical', 'home'].includes(a.mode), options: [['leased', 'Leased'], ['owned', 'Owned'], ['family', 'Provided by family or another arrangement']] },
    { id: 'construction', step: 'Operations', label: 'Will construction or renovation be involved?', type: 'radio', showIf: a => ['physical', 'home'].includes(a.mode), options: [['none', 'No work needed'], ['renovation', 'Renovation or fit-out'], ['newbuild', 'New construction or structural work']] },
    { id: 'sellsFood', step: 'Products', label: 'Will you prepare, sell or serve food or beverages?', type: 'radio', showIf: foodAsked, options: [['yes', 'Yes'], ['no', 'No']], defaultFor: a => a.industry === 'food' ? 'yes' : undefined },
    { id: 'products', step: 'Products', label: 'Do you manufacture, import or distribute products?', type: 'check', showIf: productsAsked, help: 'Select all that apply. Pick "None" if you only resell finished products bought locally.', options: [['manufacture', 'Manufacture or process products'], ['import', 'Import products'], ['distribute', 'Distribute or wholesale products'], ['none', 'None of these']] },
    { id: 'regulated', step: 'Products', label: 'Are any of your products regulated by the FDA?', type: 'radio', showIf: a => (handles(a).length > 0) || a.sellsFood === 'yes' && handles(a).length > 0, help: 'The FDA regulates items such as processed food, drugs, cosmetics, medical devices and some household products.', options: [['yes', 'Yes'], ['unsure', 'Not sure'], ['no', 'No']] },
    { id: 'env', step: 'Environment', label: 'Does any of this apply to your operation?', type: 'check', showIf: envAsked, help: 'Only businesses with these activities usually face environmental requirements. Ordinary shops and offices do not.', options: [['hazwaste', 'Hazardous chemicals or hazardous waste (including some medical waste)'], ['wastewater', 'Process or industrial wastewater'], ['air', 'Air emissions from equipment such as boilers or furnaces'], ['none', 'None of these'], ['unsure', 'Not sure']] },
    { id: 'employs', step: 'People', label: 'Will you employ workers?', type: 'radio', required: true, options: [['yes', 'Yes, from the start'], ['later', 'Not yet, but planned'], ['no', 'No, owner-operated']] },
    { id: 'incentives', step: 'Optional', label: 'Interested in incentive programs? (optional)', type: 'check', help: 'These are optional benefits with eligibility rules, not operating permits.', options: [['bmbe', 'Barangay Micro Business Enterprise (BMBE)'], ['boi', 'BOI investment registration'], ['peza', 'PEZA / economic zone registration']] }
  ];
  const visible = (q, a) => !q.showIf || q.showIf(a);
  const visibleQuestions = a => QUESTIONS.filter(q => visible(q, a));
  function validate(a) {
    const errs = {};
    for (const q of visibleQuestions(a)) {
      if (!q.required) continue;
      if (q.type === 'lgu') { if (!a.lgu) errs.lgu = 'Choose a location.'; else if (a.lgu === 'other' && !(a.city || '').trim()) errs.city = 'Enter your city or municipality.'; }
      else if (!a[q.id] || (Array.isArray(a[q.id]) && !a[q.id].length)) errs[q.id] = 'Please choose an option.';
    }
    return errs;
  }

  const STAGES = [
    { id: 1, name: 'Register your business', note: 'Choose the registration that matches your structure.' },
    { id: 2, name: 'Secure and check your premises', note: 'Zoning, construction and occupancy items depend on your address and the work involved.' },
    { id: 3, name: 'Local and safety clearances', note: 'Barangay, fire, health and signage items. Which ones, and in what order, is set by your LGU.' },
    { id: 4, name: 'Regulated products and environment', note: 'Only for businesses with regulated products or activities.' },
    { id: 5, name: 'Business permit', note: 'The LGU business permit usually pulls the earlier items together.' },
    { id: 6, name: 'Tax registration', note: 'BIR registration steps and timing depend on your taxpayer type. The order versus the business permit varies; confirm with your RDO.' },
    { id: 7, name: 'Employer registrations', note: 'Apply once you have employees.' },
    { id: 8, name: 'Optional incentives', note: 'Not required to operate.' },
    { id: 9, name: 'Later: closing a business', note: 'Keep these in mind for the day you close.' }
  ];
  const TIER_LABEL = { generally: 'Generally required', conditional: 'Conditional', industry: 'Industry-specific', lgu: 'LGU-dependent', employer: 'Employer-related', optional: 'Optional or incentive' };
  const CONF_LABEL = { likely: 'Commonly required', possible: 'May apply', check: 'Confirm with agency' };

  /** Drops answers to questions that are not shown for the current answers, so stale hidden answers never affect results. */
  function clean(a) {
    const out = Object.assign({}, a);
    for (let n = 0; n < 5; n++) { let changed = false; for (const q of QUESTIONS) if (!visible(q, out) && q.id in out && q.id !== 'lgu') { delete out[q.id]; changed = true; } if (!changed) break; }
    return out;
  }
  function generate(a, data) {
    a = clean(a);
    const byId = Object.fromEntries(data.permits.map(p => [p.id, p]));
    const items = new Map();
    const add = (id, stage, conf, reason, extra) => {
      if (!byId[id]) return;
      const order = ['check', 'possible', 'likely'];
      const ex = items.get(id);
      if (ex) { if (order.indexOf(conf) > order.indexOf(ex.confidence)) ex.confidence = conf; if (!ex.reasons.includes(reason)) ex.reasons.push(reason); return; }
      items.set(id, Object.assign({ permitId: id, stage, confidence: conf, reasons: [reason], tier: byId[id].label, later: false }, extra || {}));
    };
    const S = a.structure;
    const phys = a.mode === 'physical', home = a.mode === 'home';
    const modeName = { physical: 'physical premises', home: 'a home-based operation', online: 'an online-only operation', mobile: 'a mobile operation' }[a.mode] || 'your operation';

    // 1 Entity
    if (S === 'sole') add('dti-bnr', 1, 'likely', 'You chose a sole proprietorship. Sole proprietors trading under a business name register that name with DTI.');
    if (['opc', 'corp', 'partnership'].includes(S)) add('sec-registration', 1, 'likely', `You chose ${{ opc: 'a One Person Corporation', corp: 'a corporation', partnership: 'a partnership' }[S]}, which registers with the SEC.`);
    if (S === 'coop') add('cda-registration', 1, 'likely', 'You chose a cooperative, which registers with the CDA.');

    // 2 Premises
    if (phys || home) {
      add('zoning-clearance', 2, phys ? 'likely' : 'possible', `Your business will use ${modeName}. LGUs commonly check that the activity is allowed at the address.`);
      if (a.construction && a.construction !== 'none') {
        add('building-permit', 2, a.construction === 'newbuild' ? 'likely' : 'possible', `You plan ${a.construction === 'newbuild' ? 'new construction or structural work' : 'a renovation or fit-out'}. Building work generally needs LGU approval, depending on its scope.`);
        add('bfp-fsec', 2, 'possible', 'Fire safety evaluation of building plans is part of the building permit process for applicable construction.');
        add('occupancy-permit', 2, 'likely', 'After construction or renovation, LGUs generally expect a certificate of occupancy for the use.');
      } else if (phys) add('occupancy-permit', 2, 'possible', 'LGUs often ask for an occupancy permit or equivalent for commercial premises. Some allow it to be submitted after assessment, so confirm with your BPLO.');
    } else if (a.mode === 'online' || a.mode === 'mobile') {
      add('zoning-clearance', 2, 'check', `Even for ${modeName}, the LGU may assess the registered business address. Ask your BPLO.`);
    }

    // 3 Local and safety
    add('barangay-clearance', 3, 'likely', 'A barangay business clearance is typically part of the LGU business permit application, including for home-based and online businesses with a registered address.');
    if (phys) add('bfp-fsic', 3, 'likely', 'Fire safety inspection is commonly part of the business permit process for establishments with physical premises.');
    else if (home || a.mode === 'mobile') add('bfp-fsic', 3, 'check', `Inspection practice for ${modeName} varies. Ask the BFP or your BPLO whether it applies.`);
    if (phys) add('signage-permit', 3, 'possible', 'If you will put up a signboard, many LGUs regulate signage by local ordinance.');
    if (a.sellsFood === 'yes') {
      add('sanitary-permit', 3, 'likely', 'You will prepare, sell or serve food or beverages. Food establishments are generally covered by the sanitary permit rules of PD 856.');
      add('health-certificate', 3, 'likely', 'Food handlers generally need health certificates under local health rules.');
      add('food-safety-sanitation', 3, 'likely', 'Food businesses are expected to follow food safety and sanitation requirements.');
    } else if (['tourism', 'healthcare'].includes(a.industry) && phys) {
      add('sanitary-permit', 3, 'possible', `Your industry (${nameOf(a.industry)}) is often covered by local sanitation requirements.`);
      add('health-certificate', 3, 'possible', 'Workers in covered establishments may need health certificates under local rules.');
    } else if (a.industry === 'services' && phys) {
      add('sanitary-permit', 3, 'check', 'Some service establishments (for example salons or spas) fall under local sanitation rules. Ask your city or municipal health office.');
    }

    // 4 Regulated products + industry
    const mk = handles(a);
    if (mk.length && a.regulated) {
      const mfImp = mk.includes('manufacture') || mk.includes('import');
      const why = `You ${mk.map(x => ({ manufacture: 'manufacture', import: 'import', distribute: 'distribute' }[x])).join(', ')} products${a.regulated === 'yes' ? ' regulated by the FDA' : ''}.`;
      if (a.regulated === 'yes') { add('fda-lto', 4, 'likely', why + ' FDA establishment licensing generally applies.'); add('fda-product-registration', 4, mfImp ? 'likely' : 'possible', why + ' Regulated products generally need FDA product authorization.'); }
      else if (a.regulated === 'unsure') { add('fda-lto', 4, 'check', why + ' You are not sure whether they are FDA-regulated. Check with the FDA.'); add('fda-product-registration', 4, 'check', 'Confirm with the FDA whether your products need authorization.'); }
    }
    const ind = a.industry;
    if (ind === 'healthcare') add('doh-health-facility-license', 4, 'check', 'You chose healthcare. Facilities that provide health services are generally licensed by the DOH, depending on the service. Pharmacies and similar also involve the FDA.');
    if (ind === 'tourism') add('dot-accreditation', 4, 'possible', 'You chose tourism. Many tourism enterprises seek DOT accreditation, depending on the type of enterprise.');
    if (ind === 'transport') { add('ltfrb-franchise', 4, 'possible', 'You chose transportation. Public transport services generally need a franchise or authority from the LTFRB.'); add('lto-registration', 4, 'likely', 'Vehicles used in the business need LTO registration.'); }
    if (a.mode === 'mobile' && ind !== 'transport') add('lto-registration', 4, 'check', 'If your mobile business uses a registered vehicle, LTO rules apply to it.');
    if (ind === 'education') add('education-approvals', 4, 'likely', 'You chose education or training. Schools and training providers need approval from the relevant agency (DepEd, CHED or TESDA).');
    if (ind === 'finance') { add('sec-secondary-licenses', 4, 'check', 'You chose financial services. Depending on the activity, an SEC secondary license may apply.'); add('bsp-authorization', 4, 'check', 'Some financial and payment activities are supervised by the BSP.'); add('ic-authorization', 4, 'check', 'Insurance-related activities fall under the Insurance Commission.'); }
    if (ind === 'telecom') add('ntc-licenses', 4, 'likely', 'You chose telecommunications. Telecom and radio operations are regulated by the NTC.');
    if (['retail', 'online', 'services'].includes(ind)) add('retail-online-note', 4, 'likely', 'Ordinary shops, online sellers and service providers usually follow the generally applicable permits. Extra licenses apply only for regulated products or services.', { info: true });

    // Environmental (only if asked and flagged)
    const env = Array.isArray(a.env) ? a.env : [];
    const envFlag = env.filter(x => !['none', 'unsure'].includes(x));
    if (envFlag.length || env.includes('unsure')) {
      const sure = envFlag.length > 0;
      add('ecc', 4, 'check', sure ? 'Your activities may trigger environmental impact assessment coverage. DENR-EMB decides based on project classification.' : 'You are not sure about environmental triggers. DENR-EMB can tell you whether the project is covered.');
      add('cnc', 4, 'check', 'If a project is not covered, DENR-EMB can issue a Certificate of Non-Coverage.');
      if (env.includes('wastewater')) add('wastewater-discharge-permit', 4, 'possible', 'You indicated process or industrial wastewater.');
      if (env.includes('air')) add('poa-permit', 4, 'possible', 'You indicated air emissions from equipment.');
      if (env.includes('hazwaste')) add('hazwaste-generator', 4, 'possible', 'You indicated hazardous chemicals or hazardous waste.');
      if (sure) add('pco-accreditation', 4, 'check', 'Facilities with regulated pollution sources may need an accredited Pollution Control Officer where required.');
    }

    // 5 Mayor's permit
    add('mayors-permit', 5, 'likely', `Most operating businesses need a business permit from the LGU where they operate${a.mode === 'online' ? ', including many online sellers' : ''}.`);

    // 6 Tax
    const taxWho = S === 'sole' ? 'You are an individual taxpayer (sole proprietor). The BIR guide separates individual and non-individual registration.' : 'Your business is a non-individual taxpayer. The BIR guide separates individual and non-individual registration.';
    add('bir-registration', 6, 'likely', taxWho);
    add('bir-books-of-accounts', 6, 'likely', 'Registered businesses keep books of accounts as BIR requires.');
    add('bir-invoicing', 6, 'likely', 'Registered businesses issue invoices under BIR rules.');

    // 7 Employer
    if (a.employs === 'yes' || a.employs === 'later') {
      const c = a.employs === 'yes' ? 'likely' : 'possible';
      const why = a.employs === 'yes' ? 'You will employ workers.' : 'You plan to hire later. Apply once you have employees.';
      ['sss-employer', 'philhealth-employer', 'pagibig-employer', 'dole-establishment', 'osh-compliance'].forEach(id => add(id, 7, c, why));
    }

    // 8 Incentives
    const inc = Array.isArray(a.incentives) ? a.incentives : [];
    if (inc.includes('bmbe')) add('bmbe-registration', 8, 'check', 'You are interested in BMBE. Eligibility rules apply.');
    if (inc.includes('boi')) add('boi-registration', 8, 'check', 'You are interested in BOI incentives. Eligibility rules apply.');
    if (inc.includes('peza')) { add('peza-registration', 8, 'check', 'You are interested in PEZA incentives. Eligibility rules apply.'); add('sez-registrations', 8, 'check', 'Other special economic zone registrations may apply depending on location.'); }

    // 9 Later
    add('bir-closure', 9, 'possible', 'Closing a business involves BIR cancellation procedures.', { later: true });
    add('business-retirement', 9, 'possible', 'Permanent closure requires notifying the LGU.', { later: true });

    const list = [...items.values()].sort((x, y) => x.stage - y.stage);
    const lguNote = a.lgu === 'cdo' ? 'cdo' : 'other';
    const docIds = collectDocs(list, data);
    return {
      items: list, stages: STAGES.map(s => Object.assign({}, s, { items: list.filter(i => i.stage === s.id) })).filter(s => s.items.length),
      counts: { total: list.filter(i => !i.later && !i.info).length, likely: list.filter(i => i.confidence === 'likely' && !i.later).length },
      documents: docIds, lgu: lguNote, location: [a.city, a.province, a.region].filter(Boolean).join(', '),
      disclaimer: 'This roadmap is a researched preparation guide, not a legal determination. Verify every item with the issuing agency and your LGU.'
    };
    function nameOf(id) { const f = INDUSTRIES.find(i => i[0] === id); return f ? f[1] : id; }
  }
  function collectDocs(items, data) {
    const ids = new Set(items.map(i => i.permitId));
    return data.documents.documents.filter(d => d.requestedBy.some(r => ids.has(r))).map(d => d.id);
  }
  function summarize(a) {
    const s = { sole: 'Sole proprietorship', opc: 'One Person Corporation', corp: 'Corporation', partnership: 'Partnership', coop: 'Cooperative' }[a.structure] || '';
    const i = (INDUSTRIES.find(x => x[0] === a.industry) || [])[1] || '';
    return [s, i].filter(Boolean).join(' · ');
  }
  return { QUESTIONS, STAGES, REGIONS, INDUSTRIES, TIER_LABEL, CONF_LABEL, visibleQuestions, validate, clean, generate, summarize, isCDO };
});
