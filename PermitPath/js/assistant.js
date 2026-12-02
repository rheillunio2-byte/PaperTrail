/* Ask Permit: rule-based, source-backed guidance. NOT an AI model. Answers are composed from PermitPath's verified-status permit records. */
(function (root, factory) {
  const deps = (typeof module === 'object' && module.exports) ? { search: require('./search.js') } : root.PP;
  const api = factory(deps);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.PP = root.PP || {}; root.PP.assistant = api; }
})(typeof self !== 'undefined' ? self : this, function (deps) {
  const LEVEL = 'Rule-based guide · not an AI model';
  const ALIASES = [
    [/\bdti\b|business name|sole prop/, ['dti-bnr']],
    [/\bsec\b|one person corp|\bopc\b|corporation|partnership/, ['sec-registration']],
    [/\bcda\b|cooperative/, ['cda-registration']],
    [/barangay/, ['barangay-clearance']],
    [/mayor|business permit|\bbplo\b|\bbpld\b|business licen/, ['mayors-permit']],
    [/zoning|locational/, ['zoning-clearance']],
    [/occupancy/, ['occupancy-permit']],
    [/building permit/, ['building-permit']],
    [/signage|signboard/, ['signage-permit']],
    [/retire|closing|closure|close (my|the) business/, ['business-retirement', 'bir-closure']],
    [/books? of account|bookkeeping/, ['bir-books-of-accounts']],
    [/invoice|\batp\b|authority to print|receipt/, ['bir-invoicing']],
    [/\bbir\b|\btin\b|\bbirth?\b|tax regist|\borus\b|newbizreg/, ['bir-registration']],
    [/\bfsic\b|fire safety inspection|\bbfp\b|\bfire\b/, ['bfp-fsic']],
    [/\bfsec\b|fire safety evaluation/, ['bfp-fsec']],
    [/sanitary|health permit/, ['sanitary-permit']],
    [/health cert|food handler/, ['health-certificate']],
    [/food safety|sanitation/, ['food-safety-sanitation']],
    [/\bfda\b|license to operate|\blto\b.*(food|drug)|product regist/, ['fda-lto', 'fda-product-registration']],
    [/\becc\b|environmental compliance|\bcnc\b|non-?coverage/, ['ecc', 'cnc']],
    [/wastewater|discharge/, ['wastewater-discharge-permit']],
    [/air pollution|emission|permit to operate/, ['poa-permit']],
    [/hazardous|hazwaste/, ['hazwaste-generator']],
    [/pollution control officer|\bpco\b/, ['pco-accreditation']],
    [/environment|denr|\bemb\b/, ['ecc', 'cnc']],
    [/\bsss\b/, ['sss-employer']], [/philhealth/, ['philhealth-employer']], [/pag-?ibig/, ['pagibig-employer']],
    [/dole|establishment report/, ['dole-establishment']], [/\bosh\b|occupational safety/, ['osh-compliance']],
    [/employer|employee|hire|hiring|worker/, ['sss-employer', 'philhealth-employer', 'pagibig-employer', 'dole-establishment']],
    [/bmbe|micro business/, ['bmbe-registration']], [/\bboi\b|board of investments/, ['boi-registration']], [/\bpeza\b|economic zone/, ['peza-registration']],
    [/\bdot\b|tourism accreditation/, ['dot-accreditation']], [/ltfrb|franchise/, ['ltfrb-franchise']], [/\bntc\b|telecom/, ['ntc-licenses']],
    [/\bbsp\b|e-?money|remittance/, ['bsp-authorization']], [/insurance/, ['ic-authorization']],
    [/online (seller|shop|business)|lazada|shopee|e-?commerce|reseller/, ['retail-online-note']]
  ];
  const norm = s => String(s || '').toLowerCase();
  const prefer = (srcs) => (srcs || []).slice().sort((a, b) => (a.status === 'ok' ? 0 : a.status === 'unverified' ? 1 : 2) - (b.status === 'ok' ? 0 : b.status === 'unverified' ? 1 : 2));
  const cleanSources = p => prefer(p.sources).slice(0, 3).map(s => ({ title: s.title, url: s.url, status: s.status, agency: s.agency }));
  const statusNote = { ok: 'opened during research', unreachable: 'could not be opened during research, please open it to check', unverified: 'not checked' };

  function match(q, data) {
    const s = norm(q); const ids = [];
    for (const [re, list] of ALIASES) if (re.test(s)) for (const id of list) if (!ids.includes(id)) ids.push(id);
    if (!ids.length) {
      const idx = deps.search.buildIndex(data);
      return deps.search.search(idx, q, { types: ['permit'], limit: 2 }).map(h => h.entry.id);
    }
    return ids.slice(0, 3);
  }
  const confirmLine = (ctx, local) => local ? 'Confirm current requirements with the Cagayan de Oro City Business Permits and Licensing Division (BPLD).' : 'Confirm current requirements with the issuing agency.';
  const P = text => ({ t: 'p', text }); const UL = items => ({ t: 'ul', items });

  function permitAnswer(p, intent, ctx) {
    const blocks = []; const local = ctx.lgu === 'cdo' && p.scope === 'local';
    const verif = { verified: 'Verified against official pages read during research.', partial: 'Partly verified: some details come from general knowledge of the process.', unverified: 'Not fully verified: treat as a starting point only.' }[p.verification];
    if (intent === 'fees') {
      if (p.fees) blocks.push(P(`Fees for ${p.name}: ${p.fees}`));
      else blocks.push(P(`PermitPath does not have an officially published fee for ${p.name}, so it will not guess one. Fees can also change or vary by LGU.`));
      if (p.assessment) blocks.push(P(p.assessment));
    } else if (intent === 'documents') {
      blocks.push(P(`Documents commonly listed for ${p.name}:`)); blocks.push(UL((p.documents || []).slice(0, 8)));
    } else if (intent === 'renewal') {
      blocks.push(P(`${p.name}: ${p.validity ? 'Validity: ' + p.validity : 'PermitPath has no confirmed validity period for this item.'}`));
      blocks.push(P(p.renewal || (p.renewalCycle && p.renewalCycle.note) || 'No renewal rule is confirmed in PermitPath. Ask the issuing agency.'));
    } else if (intent === 'steps') {
      blocks.push(P(`How ${p.name} generally works:`)); blocks.push(UL((p.steps || []).map(s => typeof s === 'string' ? s : `${s.title}: ${s.detail}`)));
      if (p.whereToApply) blocks.push(P('Where to apply: ' + p.whereToApply));
    } else if (intent === 'need') {
      blocks.push(P(p.whoNeeds)); if (p.exemptions) blocks.push(P('Exemptions: ' + p.exemptions)); else blocks.push(P('PermitPath has no officially supported exemption list for this item.'));
    } else {
      blocks.push(P(p.summary)); blocks.push(P('Who needs it: ' + p.whoNeeds)); if (p.whenToApply) blocks.push(P('When: ' + p.whenToApply));
    }
    blocks.push(P(verif));
    return blocks;
  }

  /** @returns {{title,scope,blocks,sources,followUps,level,permitIds,confirm}} */
  function answer(q, data, ctx) {
    ctx = ctx || {}; const s = norm(q).trim();
    const out = { title: '', scope: 'national', blocks: [], sources: [], followUps: [], level: LEVEL, permitIds: [], confirm: confirmLine(ctx, false) };
    if (!s) return out;
    if (/^(hi|hello|hey|good (morning|afternoon|evening))\b/.test(s) && s.length < 25) {
      out.title = 'Hello'; out.blocks = [P('I explain Philippine business permits and registrations using PermitPath\'s source-backed records. I am a rule-based guide, not an AI model, and I cannot see live government systems.')];
      out.followUps = ['DTI or SEC, which applies?', 'What do I need to open a small food business?', 'How do I renew my business permit?']; out.confirm = ''; return out;
    }
    if (/\b(thank|thanks|salamat)\b/.test(s)) { out.title = 'You are welcome'; out.blocks = [P('Glad to help. Remember to confirm final requirements with the agency or LGU before you file.')]; out.confirm = ''; return out; }

    const intent = /how much|fee|cost|price|magkano|pay\b|payment/.test(s) ? 'fees'
      : /document|requirement|bring|papers|checklist|need to prepare/.test(s) ? 'documents'
      : /renew|expire|expiry|validity|valid for|how long.*(valid|last)/.test(s) ? 'renewal'
      : /do i need|need a |required|exempt|who needs|who should/.test(s) ? 'need'
      : /how (do|to|can)|apply|steps?|process|paano|procedure/.test(s) ? 'steps' : 'overview';

    // Structure comparison
    if (/(dti|sec|cda|sole|corporation|partnership|cooperative|structure|opc|one person)/.test(s) && /(or|vs|versus|which|difference|compare|choose|structure|should)/.test(s) && !/barangay|mayor|permit/.test(s)) {
      out.title = 'DTI, SEC or CDA: which registration?';
      out.blocks = [P('Which agency registers you depends on your business structure. This is national guidance.'), UL(data.entityCompare.rows.map(r => `${r.structure}: registers with ${r.registersWith}. ${r.liability} Best for: ${r.bestFor}`)), P('Choosing a structure has legal and tax consequences. Consider professional advice.')];
      out.permitIds = ['dti-bnr', 'sec-registration', 'cda-registration'];
      out.sources = data.entityCompare.rows.flatMap(r => r.sources || []).filter((x, i, a) => a.findIndex(y => y.url === x.url) === i).slice(0, 4);
      out.followUps = ['Will you run the business alone or with partners?', 'How do I register with DTI?', 'How do I register with the SEC?'];
      return out;
    }
    // Cagayan de Oro local
    if (/cagayan|\bcdo\b|bpld|eboss|b\.o\.s\.s|boss kiosk/.test(s)) {
      const c = data.lgus.cdo; out.scope = 'local'; out.title = 'Cagayan de Oro City: local guidance';
      const part = /renew/.test(s) ? c.renewal : /retire|clos/.test(s) ? c.retirement : c.newApplication;
      out.blocks = [P('This is local guidance for Cagayan de Oro City only. It does not apply to other cities.'), P(part.summary)];
      if (part.steps && part.steps.length) out.blocks.push(UL(part.steps.map(x => `${x.title}: ${x.detail}`)));
      else out.blocks.push(P('The city page lists this service but PermitPath could not confirm the steps. Ask the BPLD.'));
      out.blocks.push(P('Online portal: ' + c.portals[0].url + ' (status: ' + c.portals[0].status + ').'));
      out.sources = c.sources.slice(0, 4); out.confirm = confirmLine(ctx, true);
      out.followUps = ['What are the Cagayan de Oro renewal steps?', 'How does business retirement work in Cagayan de Oro?', 'What is a barangay clearance?'];
      return out;
    }
    const ids = match(q, data);
    if (!ids.length) {
      out.title = 'I could not match that to a permit'; out.confirm = confirmLine(ctx, false);
      out.blocks = [P('I only answer from PermitPath\'s permit records, so I would rather say so than guess. Try naming a permit or agency (for example "barangay clearance", "BIR registration" or "FDA").'), P('Or tell me: what business are you starting, where, and will you hire? The Permit Finder turns those answers into a tailored roadmap.')];
      out.followUps = ['What is a barangay clearance?', 'DTI or SEC, which applies?', 'Do I need a fire safety certificate?']; out.sources = [{ title: 'Philippine Business Hub', url: 'https://business.gov.ph/', status: 'unverified', agency: 'DICT / DTI / DILG' }];
      out.action = { label: 'Open Permit Finder', route: '#/wizard' };
      return out;
    }
    const permits = ids.map(id => data.permits.find(p => p.id === id)).filter(Boolean);
    const lead = permits[0];
    out.title = permits.length > 1 && intent === 'overview' ? permits.map(p => p.abbr || p.name).join(' / ') : lead.name;
    out.permitIds = permits.map(p => p.id);
    out.scope = lead.scope === 'local' ? 'local' : 'national';
    permits.slice(0, intent === 'overview' ? 2 : 1).forEach((p, i) => {
      if (i) out.blocks.push(P('Also related: ' + p.name));
      out.blocks.push(...permitAnswer(p, intent, ctx));
    });
    if (lead.scope === 'local') out.blocks.push(P('This is set by your city or municipality, so details differ between LGUs.' + (ctx.lgu === 'cdo' ? ' Cagayan de Oro has a local guide in PermitPath.' : ' Check your local BPLO.')));
    if (lead.label === 'conditional' || lead.label === 'industry') out.blocks.push(P('Whether this applies depends on your business type and activity. Not every business needs it.'));
    out.sources = permits.flatMap(cleanSources).filter((x, i, a) => a.findIndex(y => y.url === x.url) === i).slice(0, 4);
    out.confirm = confirmLine(ctx, ctx.lgu === 'cdo' && lead.scope === 'local');
    const f = [];
    if (intent !== 'documents') f.push(`What documents are needed for ${lead.abbr || lead.name}?`);
    if (intent !== 'fees') f.push(`How much does ${lead.abbr || lead.name} cost?`);
    if (intent !== 'renewal') f.push(`How does ${lead.abbr || lead.name} renewal work?`);
    if (lead.label === 'conditional' || lead.label === 'industry') f.push('What kind of business do you run?');
    out.followUps = f.slice(0, 3);
    out.detailId = lead.id;
    return out;
  }
  const STARTERS = ['What is a barangay clearance?', 'DTI or SEC, which applies?', 'Do I need a fire safety certificate?', 'How do I renew my business permit in Cagayan de Oro?', 'Do I need an environmental permit?'];
  return { answer, match, STARTERS, LEVEL, statusNote };
});
