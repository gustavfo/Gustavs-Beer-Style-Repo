/* Øltyper – dataene til siden, og alt som regnes ut av dem: søk, historikk og øltyper på tvers
   av kildene. Dataene er skriptfiler i data/, skrevet av bygg.py, og hentes når de trengs:

     data/grunnlag.js            utgavene og en katalog over alle typene (ID, kode, navn, kind, tall)
     data/utgave/<utgave>.js     en hel utgave (formatet i Documentation/editions.md)
     data/overganger/<kilde>.js  overgangene mellom utgavene til en kilde (Documentation/transitions.md)
     data/olstiler.js            øltyper, familier, samlekategorier og tillegg (Documentation/beer-styles.md m.fl.)

   Hver fil kaller oltyperData(navn, innhold). Det virker også når siden åpnes rett fra disken. */
const OltyperData = (function () {
  "use strict";

  const SPRAK = "nb"; // siden er på norsk

  // ------------------------------------------------------------ henting

  const venter = new Map();   // navn -> funksjonen som tar imot innholdet
  const filer = new Map();    // navn -> Promise<innhold>

  globalThis.oltyperData = function (navn, innhold) {
    const ta = venter.get(navn);
    if (ta) { venter.delete(navn); ta(innhold); }
  };

  // Henter en skriptfil ved å legge den inn i siden. Kan byttes ut (testene leser fra disk).
  let lastSkript = function (navn) {
    return new Promise((ferdig, feil) => {
      const s = document.createElement("script");
      s.src = "data/" + navn + ".js";
      s.onload = () => { s.remove(); ferdig(); };
      s.onerror = () => { s.remove(); feil(new Error("Kunne ikke hente data/" + navn + ".js")); };
      document.head.append(s);
    });
  };

  function hentFil(navn) {
    if (!filer.has(navn)) {
      const p = new Promise((ferdig, feil) => {
        venter.set(navn, ferdig);
        lastSkript(navn).then(() => {
          if (venter.has(navn)) { venter.delete(navn); feil(new Error("data/" + navn + ".js har ikke ventet innhold")); }
        }, (e) => { venter.delete(navn); feil(e); });
      });
      p.catch(() => filer.delete(navn));
      filer.set(navn, p);
    }
    return filer.get(navn);
  }

  // ------------------------------------------------------------ tilstand

  let G = null;                  // grunnlag.js
  let KILDER = [];
  const stiler = new Map();      // type-ID -> { id, utgave, kilde, nr, kode, navn, kind, abv, ibu, ebc }
  const utgaveInfo = new Map();  // utgave-ID -> oppføringen i grunnlag.utgaver
  let rekkefolge = [];           // utgave-ID-er, sortert på kilde og år
  const plass = new Map();       // utgave-ID -> plass i rekkefolge
  const siste = {};              // kilde -> nyeste utgave-ID

  let B = null;                  // olstiler.js
  const olstiler = new Map();    // øltype-ID -> øltype
  const lenker = new Map();      // ID for kildens type -> [[øltype-ID, lenke]]
  let relasjoner = [];
  const familier = new Map();    // familie-ID -> familie
  let familierekke = [];
  const medlemskap = new Map();  // øltype-ID -> medlemskap
  const samlere = new Map();     // ID for kildens type -> oppføring i catch-alls.json
  const tillegg = new Map();     // tillegg-ID -> oppføring i modifiers.json
  let tilleggrekke = [];
  const tilleggLenker = new Map(); // ID for kildens type -> [[tillegg-ID, lenke]]

  const overganger = {};         // kilde -> innholdet i overgangsfila
  const kanter = new Map();      // type-ID -> [overgang]

  function leggTil(kart, nokkel, verdi) {
    if (!kart.has(nokkel)) kart.set(nokkel, []);
    kart.get(nokkel).push(verdi);
  }

  let grunnlagP = null;
  function klarGrunnlag() {
    if (!grunnlagP) {
      grunnlagP = hentFil("grunnlag").then((d) => {
        G = d;
        KILDER = d.kilder;
        rekkefolge = d.utgaver.map((u) => u.id);
        d.utgaver.forEach((u, i) => {
          utgaveInfo.set(u.id, u);
          plass.set(u.id, i);
          siste[u.kilde] = u.id;
          (d.typer[u.id] || []).forEach(([id, kode, navn, kind, abv, ibu, ebc], nr) =>
            stiler.set(id, { id, utgave: u.id, kilde: u.kilde, nr, kode, navn, kind, abv, ibu, ebc }));
        });
      });
      grunnlagP.catch(() => { grunnlagP = null; });
    }
    return grunnlagP;
  }

  let olstilerP = null;
  function klarOlstiler() {
    if (!olstilerP) {
      olstilerP = Promise.all([klarGrunnlag(), hentFil("olstiler")]).then(([, d]) => {
        B = d;
        for (const b of d.olstiler) {
          olstiler.set(b.id, b);
          for (const l of b.described_by || []) leggTil(lenker, l.source_style, [b.id, l]);
        }
        relasjoner = d.relasjoner;
        for (const f of d.familier) familier.set(f.id, f);
        familierekke = d.familier.map((f) => f.id);
        for (const m of d.medlemskap) medlemskap.set(m.beer_style, m);
        for (const c of d.samlere) samlere.set(c.source_style, c);
        for (const m of d.tillegg) {
          tillegg.set(m.id, m);
          for (const l of m.described_by || []) leggTil(tilleggLenker, l.source_style, [m.id, l]);
        }
        tilleggrekke = d.tillegg.map((m) => m.id);
      });
      olstilerP.catch(() => { olstilerP = null; });
    }
    return olstilerP;
  }

  const overgangerP = new Map();
  function klarOverganger(kilde) {
    if (!overgangerP.has(kilde)) {
      const p = klarGrunnlag().then(() => {
        const fil = G.overganger[kilde];
        if (!fil) return null;   // kilden har ingen overgangsfil (bare én utgave)
        return hentFil("overganger/" + fil).then((d) => {
          overganger[kilde] = d;
          for (const steg of d.steps || [])
            for (const o of steg.transitions || [])
              for (const sid of (o.from || []).concat(o.to || [])) leggTil(kanter, sid, o);
        });
      });
      p.catch(() => overgangerP.delete(kilde));
      overgangerP.set(kilde, p);
    }
    return overgangerP.get(kilde);
  }

  const kanterFor = (sid) => kanter.get(sid) || [];

  // ------------------------------------------------------------ tekst

  // Små bokstaver, uten aksenter (ä→a, é→e), men ø og æ beholdes.
  function norm(s) {
    return String(s).toLowerCase().replace(/ß/g, "ss").normalize("NFKD").replace(/\p{M}/gu, "").replace(/\s+/g, " ");
  }

  const ordI = (q) => norm(q).split(/[\s,]+/).filter(Boolean);

  // Øltypens norske navn når datamodellen har det, ellers det engelske.
  function olnavn(b, standard) {
    if (!b) return standard;
    return (b.names || {})[SPRAK] || b.name || standard;
  }

  const erTall = (x) => typeof x === "number";

  // Tomme lister og objekter regnes som «ingenting», slik dataene er ment.
  function har(v) {
    if (v == null || v === false || v === 0 || v === "") return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === "object") return Object.keys(v).length > 0;
    return true;
  }

  function sammenlign(a, b) {   // nøkler som lister, slik Python sammenligner tupler
    for (let i = 0; i < a.length; i++) {
      if (a[i] < b[i]) return -1;
      if (a[i] > b[i]) return 1;
    }
    return 0;
  }

  // ------------------------------------------------------------ typer og øltyper

  function kortType(i) {
    const s = stiler.get(i);
    if (!s) return { id: i, utgave: i.split(":")[0], kilde: null, kode: null, navn: i };
    return { id: i, utgave: s.utgave, kilde: s.kilde, kode: s.kode, navn: s.navn, kind: s.kind, gjeldende: siste[s.kilde] === s.utgave };
  }

  // Spennet til kildens type for alkohol, IBU og farge (EBC), med åpen øvre grense og om fargen er avledet.
  function tall(sid) {
    const s = stiler.get(sid), ut = {};
    if (!s) return ut;
    if (s.abv) ut.abv = s.abv;
    if (s.ibu) ut.ibu = s.ibu;
    if (s.ebc) ut.ebc = s.ebc;
    return ut;
  }

  // Familien og familiene den ligger i, ytterst først.
  function familiekjede(fid) {
    const kjede = [], sett = new Set();
    let x = fid;
    while (x && familier.has(x) && !sett.has(x)) {
      sett.add(x);
      const f = familier.get(x);
      kjede.unshift({ id: x, navn: f.name });
      x = (f.part_of || [null])[0];
    }
    return kjede;
  }

  const olnavnFor = (bid) => ({ id: bid, navn: olnavn(olstiler.get(bid), bid) });

  // Første typer framover fra sid (sid selv først) som finnes i tabellen.
  // En eldre samlekategori kan være beskrevet selv, eller fortsette som en som er det.
  function naermeste(sid, tabell) {
    const sett = new Set([sid]);
    let ko = [sid];
    while (ko.length) {
      const funnet = ko.filter((x) => tabell.has(x));
      if (funnet.length) return funnet;
      const neste = [];
      for (const x of ko)
        for (const o of kanterFor(x))
          if ((o.from || []).includes(x))
            for (const y of o.to || [])
              if (!sett.has(y)) { sett.add(y); neste.push(y); }
      ko = neste;
    }
    return [];
  }

  // Følg overgangene framover fra sid til nyeste utgave av samme kilde.
  // Gir [ID-er i nyeste utgave, om veien gikk gjennom en deling/sammenslåing].
  function tilNyeste(sid) {
    const s = stiler.get(sid), maal = siste[s.kilde];
    if (s.utgave === maal) return [[sid], false];
    const funnet = [], sett = new Set([sid]), ko = [sid];
    let omvei = false;
    while (ko.length) {
      const x = ko.shift();
      if (x.split(":")[0] === maal || lenker.has(x)) {   // en fjernet type ender der den sist ble beskrevet
        funnet.push(x);
        continue;
      }
      for (const o of kanterFor(x)) {
        if (!(o.from || []).includes(x)) continue;
        if (o.type !== "continues") omvei = true;
        for (const y of o.to || [])
          if (!sett.has(y)) { sett.add(y); ko.push(y); }
      }
    }
    return [funnet, omvei];
  }

  // Typene i nyeste utgave av kilden som beskriver øltypen bid.
  function typerIKilde(bid, kilde) {
    if (!kilde) return [];
    const ut = [];
    for (const l of (olstiler.get(bid) || {}).described_by || []) {
      const t = kortType(l.source_style);
      if (t.kilde === kilde && t.gjeldende !== false) ut.push(Object.assign(t, { fit: l.fit }));
    }
    return ut;
  }

  // Forholdene til andre øltyper (relations), sett fra bid.
  // forhold: sterkere, svakere, ligner, krysning_av, inngar_i, felles_trekk.
  const FRA = { stronger_version_of: "svakere", similar_to: "ligner", cross_of: "krysning_av", shares_trait: "felles_trekk" };
  const TIL = { stronger_version_of: "sterkere", similar_to: "ligner", cross_of: "inngar_i", shares_trait: "felles_trekk" };
  const FORHOLDSREKKE = { sterkere: 0, svakere: 1, ligner: 2, krysning_av: 3, inngar_i: 4, felles_trekk: 5 };

  function naboer(bid, kilde) {
    const ut = [];
    for (const r of relasjoner) {
      const til = r.to || [];
      let andre, forhold;
      if (r.from === bid) { andre = til; forhold = FRA[r.type] || r.type; }
      else if (til.includes(bid)) { andre = [r.from]; forhold = TIL[r.type] || r.type; }
      else continue;
      for (const a of andre)
        ut.push(Object.assign(olnavnFor(a), {
          forhold, type: r.type, status: r.status ?? null, traits: r.traits ?? null, note: r.note ?? null,
          evidence: r.evidence ?? null, basis: r.basis ?? null, typer: typerIKilde(a, kilde),
        }));
    }
    const rang = (x) => [FORHOLDSREKKE[x.forhold] ?? 9, x.navn];
    return ut.sort((a, b) => sammenlign(rang(a), rang(b)));
  }

  // Øltypene som henger sammen med bid gjennom «sterkere utgave av», svakest først.
  // Tom når det bare er bid og én annen (det står da i naboer).
  function styrkerekke(bid) {
    const par = [];   // [svakere, sterkere]
    for (const r of relasjoner)
      if (r.type === "stronger_version_of") for (const t of r.to || []) par.push([t, r.from]);
    const komp = new Set([bid]), ko = [bid];
    while (ko.length) {
      const x = ko.pop();
      for (const [a, b] of par) {
        const y = a === x ? b : b === x ? a : null;
        if (y !== null && !komp.has(y)) { komp.add(y); ko.push(y); }
      }
    }
    if (komp.size < 3) return [];
    // topologisk: svakere før sterkere
    const inn = new Map([...komp].map((x) => [x, 0]));
    for (const [a, b] of par) if (komp.has(a) && komp.has(b)) inn.set(b, inn.get(b) + 1);
    const rekke = [], klare = [...komp].filter((x) => inn.get(x) === 0).sort();
    while (klare.length) {
      const x = klare.shift();
      rekke.push(x);
      for (const [a, b] of par)
        if (a === x && komp.has(b)) {
          inn.set(b, inn.get(b) - 1);
          if (inn.get(b) === 0) klare.push(b);
        }
    }
    return rekke.map(olnavnFor);
  }

  function olstil(bid, kilde) {
    const b = olstiler.get(bid);
    if (!b) return null;
    const m = medlemskap.get(bid) || {};
    const navn = olnavn(b, bid);
    const opphav = m.origin ? familier.get(m.origin) : null;
    return {
      id: bid, navn, engelsk: navn !== b.name ? b.name ?? null : null,
      navn_sprak: Object.assign({ en: b.name ?? null }, b.names || {}), navn_grunnlag: b.name_basis || {},
      status: b.status ?? null, approved: b.approved ?? null, decisions: b.decisions || [],
      primaer: m.primary ? familiekjede(m.primary) : [],
      sekundaer: (m.secondary || []).map(familiekjede),
      opphav: opphav ? familiekjede(opphav.id) : [],
      variant: m.variant ?? null, merknad: m.note ?? null,
      naboer: naboer(bid, kilde), styrkerekke: styrkerekke(bid),
      lenker: (b.described_by || []).map((l) => Object.assign(kortType(l.source_style), {
        fit: l.fit, note: l.note ?? null, support: l.support ?? null, stated: l.stated ?? null, tall: tall(l.source_style),
      })),
      samlere: [...samlere].filter(([, c]) => (c.beer_styles || []).includes(bid))
        .map(([sid, c]) => Object.assign(kortType(sid), { tall: tall(sid), merknad: c.note ?? null })),
    };
  }

  // Hva samlekategorien samler, for typene en type har ført fram til.
  function samler(typer) {
    const ut = [];
    for (const n of typer) {
      const c = samlere.get(n);
      if (!c) continue;
      ut.push({
        via: n, apen: !!c.open, merknad: c.note ?? null,
        familier: (c.families || []).filter((f) => familier.has(f)).map(familiekjede),
        olstiler: (c.beer_styles || []).filter((b) => olstiler.has(b))
          .map((b) => Object.assign(olnavnFor(b), { primaer: familiekjede((medlemskap.get(b) || {}).primary) })),
        status: c.status ?? null, evidence: c.evidence || [], decisions: c.decisions || [],
      });
    }
    return ut;
  }

  // Ett tilleggsbegrep med kildenes typer som beskriver det.
  function tilleggInfo(mid) {
    const m = tillegg.get(mid);
    if (!m) return null;
    const navn = olnavn(m, mid);
    return {
      id: mid, navn, engelsk: navn !== m.name ? m.name : null,
      navn_sprak: Object.assign({ en: m.name }, m.names || {}), navn_grunnlag: m.name_basis || {},
      endrer: m.changes ?? null, status: m.status ?? null, approved: m.approved ?? null, decisions: m.decisions || [],
      lenker: (m.described_by || []).map((l) => Object.assign(kortType(l.source_style), { fit: l.fit, note: l.note ?? null })),
    };
  }

  // Øltypene en kildes type hører til, også for eldre utgaver (gjennom overgangene).
  function olstilFor(sid) {
    const s = stiler.get(sid);
    if (!s) return null;
    const [nyeste, omvei] = tilNyeste(sid);
    const treff = [];
    for (const n of nyeste)
      for (const [bid, l] of lenker.get(n) || []) {
        const o = olstil(bid, s.kilde);
        if (o) {
          o.denne = { via: n, fit: l.fit, support: l.support ?? null, note: l.note ?? null };
          treff.push(o);
        }
      }
    const ut = {
      id: sid, kind: s.kind, har_data: olstiler.size > 0,
      nyeste: nyeste.map(kortType), omvei,
      er_nyeste: nyeste.length === 1 && nyeste[0] === sid, olstiler: treff,
    };
    if (s.kind === "catch_all") {   // bare her, ikke i andre oversikter
      // catch-alls.json kan beskrive typen selv (også i eldre utgaver); ellers brukes
      // samlekategorien den har ført fram til i nyeste utgave.
      const egne = naermeste(sid, samlere);
      ut.samler = samler(egne.length ? egne : nyeste);
    }
    if (s.kind === "modifier") {
      const tl = [];
      for (const x of naermeste(sid, tilleggLenker))
        for (const [mid, l] of tilleggLenker.get(x) || []) {
          const info = tilleggInfo(mid);
          if (info && tl.every((t) => t.id !== mid)) {
            info.denne = { via: x, fit: l.fit, note: l.note ?? null };
            tl.push(info);
          }
        }
      ut.tillegg = tl;
    }
    return ut;
  }

  // ------------------------------------------------------------ oversikter

  function median(v) {
    v = v.filter(erTall).sort((a, b) => a - b);
    if (!v.length) return null;
    const n = v.length;
    return n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
  }

  // Median av nedre og øvre grense for alkohol, bitterhet (IBU) og farge (EBC) over typene.
  function typiskSpenn(sider) {
    const ut = {};
    for (const nokkel of ["abv", "ibu", "ebc"]) {
      const lo = [], hi = [];
      for (const i of sider) {
        const s = stiler.get(i);
        if (!s) continue;
        const p = s[nokkel] || [null, null];
        lo.push(p[0]); hi.push(p[1]);
      }
      // Typer med begge grensene først, så nedre grense ikke havner over øvre.
      const par = lo.map((a, i) => [a, hi[i]]).filter(([a, b]) => erTall(a) && erTall(b));
      const v = par.length ? [median(par.map((p) => p[0])), median(par.map((p) => p[1]))] : [median(lo), median(hi)];
      if (v[0] !== null && v[1] !== null && v[0] > v[1]) continue;  // typene dekker hver sin del, ingen felles spenn
      if (v[0] !== null || v[1] !== null) ut[nokkel] = v;
    }
    return ut;
  }

  const kilderMedUtgaver = () => KILDER.filter((k) => k in siste);
  const nyesteUtgaver = () => Object.fromEntries(kilderMedUtgaver().map((k) => [k, siste[k]]));

  // Hele familietreet med medlemmene og kildenes typer, til familiesidene.
  function familieoversikt() {
    const felt = ["id", "name", "navn_sprak", "navn_grunnlag", "defined_by", "part_of", "description", "status", "approved", "decisions", "source_groups"];
    const fam = familierekke.map((fid) => Object.fromEntries(felt.map((k) => [k, familier.get(fid)[k] ?? null])));
    const medl = [];
    for (const [bid, m] of medlemskap) {
      const b = olstiler.get(bid) || {};
      const koblinger = b.described_by || [];
      const typer = {};
      for (const l of koblinger) {
        const t = kortType(l.source_style);
        if (t.kilde)
          (typer[t.kilde] = typer[t.kilde] || []).push({
            id: t.id, kode: t.kode, navn: t.navn, fit: l.fit, grad: (l.support || {}).grade ?? null,
            utgave: t.utgave, gjeldende: t.gjeldende !== false,
          });
      }
      const kilder = KILDER.filter((k) => (typer[k] || []).some((x) => x.fit === "equivalent" && x.gjeldende));
      // Typisk styrke og farge: medianen av spennene hos kildenes typer som beskriver akkurat denne øltypen
      // (nyeste utgaver først, ellers eldre, ellers alle tilknyttede typer).
      const like = koblinger.filter((l) => l.fit === "equivalent");
      const gjeldende = like.filter((l) => kortType(l.source_style).gjeldende);
      const utvalg = (gjeldende.length ? gjeldende : like.length ? like : koblinger).map((l) => l.source_style);
      medl.push(Object.assign({ id: bid }, typiskSpenn(utvalg), {
        navn: olnavn(b, bid), status: b.status ?? null, primaer: m.primary ?? null,
        sekundaer: m.secondary || [], opphav: m.origin ?? null, variant: m.variant ?? null, kilder, typer,
      }));
    }
    return { familier: fam, olstiler: medl, kilder: kilderMedUtgaver(), utgaver: nyesteUtgaver() };
  }

  function tilleggoversikt() {
    const ut = tilleggrekke.map((mid) => {
      const m = tillegg.get(mid), navn = olnavn(m, mid), typer = {};
      for (const l of m.described_by || []) {
        const t = kortType(l.source_style);
        if (t.kilde)
          (typer[t.kilde] = typer[t.kilde] || []).push({ id: t.id, kode: t.kode, navn: t.navn, fit: l.fit, utgave: t.utgave, gjeldende: t.gjeldende !== false });
      }
      return { id: mid, navn, engelsk: navn !== m.name ? m.name : null, endrer: m.changes ?? null, status: m.status ?? null, typer };
    });
    return { tillegg: ut, kilder: kilderMedUtgaver(), utgaver: nyesteUtgaver() };
  }

  // Alle samlekategorier i catch-alls.json, med kildens type, familiene og øltypene de nevner.
  function samleroversikt() {
    const ut = [];
    for (const [sid, c] of samlere) {
      const fams = (c.families || []).filter((f) => familier.has(f));
      ut.push(Object.assign(kortType(sid), {
        apen: !!c.open, merknad: c.note ?? null,
        familier: fams.map((f) => ({ id: f, navn: familier.get(f).name })),
        topp: [...new Set(fams.map((f) => familiekjede(f)[0].id))].sort(),
        olstiler: (c.beer_styles || []).filter((b) => olstiler.has(b)).map(olnavnFor),
        status: c.status ?? null,
      }));
    }
    const rang = (x) => {
      const k = KILDER.indexOf(x.kilde);
      return [k < 0 ? 99 : k, -(plass.get(x.utgave) ?? 0), stiler.has(x.id) ? stiler.get(x.id).nr : 0];
    };
    ut.sort((a, b) => sammenlign(rang(a), rang(b)));
    // Rutenett: toppfamilie × kilde, for nyeste utgave av hver kilde
    const kilder = kilderMedUtgaver();
    const gjeldende = ut.filter((x) => x.gjeldende !== false);
    const topper = familierekke.filter((f) => familier.get(f).defined_by !== "origin" && !(familier.get(f).part_of || []).length);
    const rader = topper.map((f) => ({
      id: f, navn: familier.get(f).name,
      celler: Object.fromEntries(kilder.map((k) => [k, gjeldende.filter((x) => x.kilde === k && !x.apen && x.topp.includes(f)).map((x) => x.id)])),
    }));
    const apne = Object.fromEntries(kilder.map((k) => [k, gjeldende.filter((x) => x.kilde === k && x.apen).map((x) => x.id)]));
    return { samlere: ut, rutenett: { kilder, utgaver: nyesteUtgaver(), rader, apne } };
  }

  // ------------------------------------------------------------ historikk

  function info(i) {
    const s = stiler.get(i);
    if (!s) return { id: i, utgave: i.split(":")[0], kode: null, navn: i };
    return { id: i, utgave: s.utgave, kode: s.kode, navn: s.navn, kind: s.kind };
  }

  // Alle typer i samme kilde som henger sammen med sid gjennom overgangene.
  function slekt(sid) {
    const sett = new Set([sid]), ko = [sid];
    while (ko.length) {
      const x = ko.pop();
      for (const o of kanterFor(x))
        for (const y of (o.from || []).concat(o.to || []))
          if (!sett.has(y)) { sett.add(y); ko.push(y); }
      if (sett.size > 400) break;
    }
    return sett;
  }

  function historikk(sid) {
    const s = stiler.get(sid);
    if (!s) return null;
    const kilde = s.kilde;
    const alleSteg = (overganger[kilde] || {}).steps || [];
    const sett = slekt(sid);
    const iSlekt = (ider) => ider.some((i) => sett.has(i));
    const UTEN = new Set(["from", "to", "derived_from", "absorbed_into", "closest"]);

    const stegUt = [];
    for (const steg of alleSteg) {
      const liste = [];
      for (const o of steg.transitions || []) {
        if (!iSlekt((o.from || []).concat(o.to || []))) continue;
        const oo = Object.fromEntries(Object.entries(o).filter(([k]) => !UTEN.has(k)));
        oo.fra = (o.from || []).map(info);
        oo.til = (o.to || []).map(info);
        if (har(o.derived_from)) oo.utskilt_fra = o.derived_from.map(info);
        if (har(o.absorbed_into)) oo.tatt_inn_i = o.absorbed_into.map(info);
        if (har(o.closest)) oo.naermest = Object.assign(info(o.closest.id), { likhet: o.closest.text_similarity ?? null });
        liste.push(oo);
      }
      if (liste.length) stegUt.push({ fra: steg.from, til: steg.to, overganger: liste });
    }

    // Typer i andre utgaver som peker hit gjennom derived_from / absorbed_into.
    const seOgsaa = [];
    for (const steg of alleSteg)
      for (const o of steg.transitions || [])
        if (iSlekt((o.derived_from || []).concat(o.absorbed_into || [])))
          for (const i of (o.from || []).concat(o.to || []))
            if (!sett.has(i)) seOgsaa.push(info(i));

    // Tidslinje: bare typens direkte linje, det vil si forgjengerne (bakover) og etterfølgerne
    // (framover), ikke søsken som deler en forgjenger med den.
    const direkte = new Set([sid]);
    for (const bakover of [true, false]) {
      const ko = [sid];
      while (ko.length) {
        const x = ko.pop();
        for (const o of kanterFor(x)) {
          const her = (bakover ? o.to : o.from) || [], videre = (bakover ? o.from : o.to) || [];
          if (!her.includes(x)) continue;
          for (const y of videre)
            if (!direkte.has(y)) { direkte.add(y); ko.push(y); }
        }
      }
    }
    const linje = rekkefolge.filter((u) => utgaveInfo.get(u).kilde === kilde)
      .map((u) => ({ utgave: u, typer: G.typer[u].filter((t) => direkte.has(t[0])).map((t) => info(t[0])) }));

    return { id: sid, kilde, har_overganger: kilde in overganger, tidslinje: linje, steg: stegUt, se_ogsaa: seOgsaa };
  }

  // Hele historikken til en kilde, lagt ut som spor: én rad per øltype gjennom utgavene.
  // Et spor følger «continues»; ved deling og sammenslåing fortsetter sporet i den første
  // typen, og de andre får egne spor. Sporene ordnes etter nyeste utgave; et spor som slutter
  // tidligere, settes inn foran typen som fulgte etter det i dets siste utgave.
  // En samlekategori (kind catch_all) som deles i flere typer, slutter sporet sitt; de nye typene får egne spor.
  function kildehistorikk(kilde) {
    const ugr = rekkefolge.filter((u) => utgaveInfo.get(u).kilde === kilde);
    if (!ugr.length) return null;
    const kol = new Map(ugr.map((u, i) => [u, i]));
    const ider = (u) => G.typer[u].map((t) => t[0]);
    const typer = {};
    for (const u of ugr) for (const t of G.typer[u]) typer[t[0]] = [t[1], t[2], t[3]];
    const steg = ((overganger[kilde] || {}).steps || []).filter((st) => kol.has(st.from) && kol.has(st.to));

    // Spor: neste type i samme spor
    const neste = new Map(), forrige = new Map();
    for (const st of steg)
      for (const o of st.transitions || []) {
        const fra = o.from || [], til = o.to || [];
        if (fra.length && til.length && !neste.has(fra[0]) && !forrige.has(til[0])) {
          // en samlekategori som deles, fortsetter ikke i noen av de nye typene (de er egne øl)
          if (til.length > 1 && (typer[fra[0]] || [])[2] === "catch_all") continue;
          neste.set(fra[0], til[0]);
          forrige.set(til[0], fra[0]);
        }
      }
    const sporFor = new Map();
    let spor = [];
    for (const u of ugr)
      for (const sid of ider(u)) {
        if (sporFor.has(sid)) continue;
        const rad = new Array(ugr.length).fill(null);
        let x = sid, i = kol.get(u);
        while (x != null) {
          const ux = x.split(":")[0];
          if (kol.has(ux)) i = kol.get(ux);
          rad[i] = x;
          sporFor.set(x, spor.length);
          x = neste.get(x);
        }
        spor.push(rad);
      }

    // Rekkefølge: nyeste utgave først, så bakover
    const sisteKolonne = (r) => r.reduce((m, x, i) => (x ? i : m), -1);
    const orden = [], plassert = new Set();
    for (let i = ugr.length - 1; i >= 0; i--) {
      const her = ider(ugr[i]);
      her.forEach((sid, j) => {
        const r = sporFor.get(sid);
        if (sisteKolonne(spor[r]) !== i || plassert.has(r)) return;
        // sett inn foran sporet til første følgende type som allerede er plassert
        let pos = orden.length;
        for (const etter of her.slice(j + 1)) {
          const re = sporFor.get(etter);
          if (plassert.has(re)) { pos = orden.indexOf(re); break; }
        }
        orden.splice(pos, 0, r);
        plassert.add(r);
      });
    }
    spor = orden.map((r) => spor[r]);

    const kanterUt = [];
    for (const st of steg)
      for (const o of st.transitions || []) {
        const k = { steg: kol.get(st.from), type: o.type, fra: o.from || [], til: o.to || [], endringer: o.changes || [] };
        for (const f of ["scope", "derived_from", "absorbed_into", "note"])
          if (har(o[f])) k[f] = o[f];
        const d = o.details || {};
        if (har(d.name)) k.navn = d.name;
        if (har(d.code)) k.kode = d.code;
        kanterUt.push(k);
      }
    return { kilde, utgaver: ugr, stiler: typer, spor, kanter: kanterUt, har_overganger: steg.length > 0 };
  }

  // ------------------------------------------------------------ søk

  const indekser = new Map();   // utgave-ID -> Promise<søkeindeks for utgaven>

  function hentUtgave(uid) {
    return klarGrunnlag().then(() => {
      const u = utgaveInfo.get(uid);
      if (!u) throw new Error("Ukjent utgave " + uid);
      return hentFil("utgave/" + u.fil);
    });
  }

  function lagIndeks(u) {
    const grupper = new Map((u.groups || []).map((g) => [g.id, g]));
    return u.styles.map((s, nr) => {
      const g = grupper.get(s.group) || {};
      const forelder = g.parent ? grupper.get(g.parent) : null;
      const gruppe = [forelder && forelder.name, ((g.code || "") + " " + (g.name || "")).trim()].filter(Boolean).join(" › ");
      const tekster = (s.sections || []).map((sek) => [sek.label || sek.key, sek.text || ""]);
      const eks = s.examples || {};
      const eksempler = (eks.items || []).map((i) => ((i.brewery || "") + " " + i.name).trim()).join(" ") || eks.raw || "";
      return {
        id: s.id, utgave: u.id, kilde: u.source.id, nr, kode: s.code ?? null, navn: s.name, gruppe, kind: s.kind ?? null,
        n_navn: norm([s.name].concat(s.alt_names || []).join(" ")),
        n_kode: norm(s.code || ""),
        n_gruppe: norm(gruppe),
        n_tekst: norm(tekster.map((t) => t[1]).join(" ")),
        n_eksempler: norm(eksempler),
        n_tags: norm((s.tags || []).join(" ")),
        tekster, stats: s.stats || {}, avledet: (s.derived || {}).color || null,
      };
    });
  }

  function hentIndeks(uid) {
    if (!indekser.has(uid)) {
      const p = hentUtgave(uid).then(lagIndeks);
      p.catch(() => indekser.delete(uid));
      indekser.set(uid, p);
    }
    return indekser.get(uid);
  }

  // Ett tall eller et intervall («6», «5,5-6,5») som [fra, til], eller null.
  function lesTall(nokkel, tekst) {
    const m = /^\s*(\d+(?:[.,]\d+)?)\s*(?:[-–—]\s*(\d+(?:[.,]\d+)?)\s*)?$/.exec(tekst);
    if (!m) return null;
    const tall = [m[1], m[2] ?? m[1]].map((s) => {
      const x = Number(s.replace(",", "."));
      if ((nokkel !== "og" && nokkel !== "fg") || x <= 2) return x;
      return x >= 500 ? x / 1000 : 1 + x / 1000;  // 1050 → 1,050 og 50 → 1,050
    });
    return [Math.min(...tall), Math.max(...tall)];
  }

  function lesTallfilter(les) {
    return [["abv", "abv"], ["ibu", "ibu"], ["ebc", "color"], ["og", "og"], ["fg", "fg"]]
      .map(([nokkel, felt]) => [felt, lesTall(nokkel, les(nokkel))]).filter(([, spenn]) => spenn);
  }

  // Typens spenn som [fra, til], med åpne grenser som uendelig, eller null uten tall.
  function typespenn(stats, felt) {
    const p = stats[felt];
    if (!p) return null;
    const lo = (felt === "color" ? p.ebc_min : p.min) ?? null;
    const hi = (felt === "color" ? p.ebc_max : p.max) ?? null;
    if (lo === null && hi === null) return null;
    return [lo ?? -Infinity, p.open_max ? Infinity : hi ?? Infinity];
  }

  function overlapper(stats, felt, [fra, til]) {
    const s = typespenn(stats, felt);
    return !!s && til >= s[0] - 1e-9 && fra <= s[1] + 1e-9;
  }

  // Hvor stor del av intervallene typen dekker, 0–1. Et enkelt tall er enten dekket eller ikke.
  function dekning(stats, filter) {
    return filter.reduce((p, [felt, [fra, til]]) => {
      if (til - fra < 1e-9) return p;
      const s = typespenn(stats, felt);
      return p * Math.max(0, Math.min(til, s[1]) - Math.max(fra, s[0])) / (til - fra);
    }, 1);
  }

  /* Øltypene som passer på tallene (abv, ibu, ebc, og, fg; tall eller intervall): minst én kildes
     nyeste type for akkurat denne øltypen overlapper alle. Best dekning hos flest kilder først. */
  async function finnOltyper(p) {
    await klarOlstiler();
    const filter = lesTallfilter((k) => String(p[k] ?? ""));
    if (!filter.length) return { antall: 0, treff: [] };
    const stats = new Map();
    (await Promise.all(Object.values(nyesteUtgaver()).map(hentIndeks))).flat().forEach((r) => stats.set(r.id, r.stats));
    const treff = [];
    for (const o of familieoversikt().olstiler) {
      let hos = 0, av = 0, poeng = 0;
      for (const typer of Object.values(o.typer)) {
        const like = typer.filter((t) => t.fit === "equivalent" && t.gjeldende && stats.has(t.id)).map((t) => stats.get(t.id));
        if (!like.length) continue;
        av++;
        const passer = like.filter((s) => filter.every(([felt, spenn]) => overlapper(s, felt, spenn)));
        if (!passer.length) continue;
        hos++;
        poeng += Math.max(...passer.map((s) => dekning(s, filter)));
      }
      const ebc = o.ebc && o.ebc[0] != null && o.ebc[1] != null ? (o.ebc[0] + o.ebc[1]) / 2 : null;
      if (hos) treff.push({ id: o.id, navn: o.navn, primaer: o.primaer, ebc, hos, av, poeng });
    }
    treff.sort((a, b) => b.poeng - a.poeng || b.hos - a.hos || a.av - b.av);
    return { antall: treff.length, treff };
  }

  // Kompakte tall til listene. Har typen ikke fargetall, men en farge avledet av
  // fargeordene (derived.color), vises den, merket som avledet (fjerde felt).
  function kortstats(st, avledet) {
    const ut = {};
    for (const k of ["og", "abv", "ibu", "color"]) {
      const p = st[k];
      if (!p) continue;
      ut[k] = k === "color" ? [p.ebc_min ?? null, p.ebc_max ?? null, !!p.open_max] : [p.min ?? null, p.max ?? null, !!p.open_max];
    }
    if (!("color" in ut) && avledet)
      ut.color = [avledet.ebc_min ?? null, avledet.ebc_max ?? null, !!avledet.open_max, true, avledet.words || []];
    return ut;
  }

  // Et kort tekstutdrag rundt første treff, med etiketten for seksjonen.
  function utdrag(r, termer, bredde = 90) {
    for (const [etikett, tekst] of r.tekster) {
      const nt = norm(tekst);
      for (const t of termer) {
        let i = nt.indexOf(t);
        if (i >= 0) {
          // norm() beholder lengden for nesten all tekst; juster om ikke.
          if (nt.length !== tekst.length) i = Math.max(0, Math.min(i, tekst.length - 1));
          const a = Math.max(0, i - bredde), b = Math.min(tekst.length, i + t.length + bredde);
          return { felt: etikett, tekst: (a > 0 ? "…" : "") + tekst.slice(a, b).replace(/\n/g, " ") + (b < tekst.length ? "…" : "") };
        }
      }
    }
    if (termer.some((t) => r.n_eksempler.includes(t))) return { felt: "Eksempler", tekst: null };
    if (termer.some((t) => r.n_gruppe.includes(t))) return { felt: "Gruppe", tekst: r.gruppe };
    if (termer.some((t) => r.n_tags.includes(t))) return { felt: "Stikkord", tekst: null };
    return null;
  }

  const antall = (tekst, t) => tekst.split(t).length - 1;
  const sum = (v) => v.reduce((a, b) => a + b, 0);

  /* Søk i typene. p er et URLSearchParams eller et vanlig objekt med
     q, i ("navn" eller "alt"), kilder (kommadelt), utgave, nyeste ("1"), vanlige ("1"),
     abv, ibu, ebc, og, fg (et tall innenfor typens spenn, eller et intervall som overlapper det) og grense. */
  async function sok(p) {
    const les = (k) => String((typeof p.get === "function" ? p.get(k) : p[k]) ?? "");
    await klarGrunnlag();
    const termer = ordI(les("q"));
    const omfang = les("i") || "alt";
    const valgte = les("kilder").split(",").filter(Boolean);
    const kilder = valgte.length ? new Set(valgte) : null;
    const utgave = les("utgave") || null;
    const nyeste = les("nyeste") === "1" && !utgave;
    const vanlige = les("vanlige") === "1";
    const grense = /^\s*[+-]?\d+\s*$/.test(les("grense")) ? Math.max(1, Math.min(parseInt(les("grense"), 10), 2000)) : 300;

    const tallfilter = lesTallfilter(les);

    if (!termer.length && !tallfilter.length) return { treff: [], antall: 0, termer: [] };

    // Bare utgavene søket gjelder, hentes. De er alt i minnet hvis de er vist eller søkt i før.
    const aktuelle = rekkefolge.filter((uid) => {
      const u = utgaveInfo.get(uid);
      if (kilder && !kilder.has(u.kilde)) return false;
      if (utgave && uid !== utgave) return false;
      if (nyeste && siste[u.kilde] !== uid) return false;
      return true;
    });
    const indeks = (await Promise.all(aktuelle.map(hentIndeks))).flat();

    const frase = termer.join(" ");
    const treff = [];
    for (const r of indeks) {
      if (vanlige && r.kind) continue;
      if (!tallfilter.every(([felt, spenn]) => overlapper(r.stats, felt, spenn))) continue;

      let poeng = 1, hvor = null;
      if (termer.length) {
        const iNavn = (t) => r.n_navn.includes(t);
        const felt = omfang === "navn" ? [r.n_navn, r.n_kode] : [r.n_navn, r.n_kode, r.n_gruppe, r.n_tags, r.n_eksempler, r.n_tekst];
        const samlet = felt.join(" ");
        if (!termer.every((t) => samlet.includes(t))) continue;
        poeng = 0;
        if (r.n_kode && frase === r.n_kode) poeng += 120;
        if (r.n_navn === frase) poeng += 100;
        else if (r.n_navn.startsWith(frase)) poeng += 70;
        else if (r.n_navn.includes(frase)) poeng += 50;
        else if (termer.every(iNavn)) poeng += 35;
        poeng += 8 * termer.filter(iNavn).length;
        if (omfang !== "navn") {
          poeng += 4 * termer.filter((t) => r.n_gruppe.includes(t)).length;
          poeng += 3 * termer.filter((t) => r.n_tags.includes(t)).length;
          poeng += 2 * termer.filter((t) => r.n_eksempler.includes(t)).length;
          poeng += Math.min(10, sum(termer.map((t) => antall(r.n_tekst, t))));
          if (!termer.some((t) => iNavn(t) || r.n_kode.includes(t))) hvor = utdrag(r, termer);
        }
      }
      treff.push([poeng, r, hvor]);
    }

    const rang = ([poeng, r]) => [-poeng, KILDER.indexOf(r.kilde), -plass.get(r.utgave), r.nr];
    treff.sort((a, b) => sammenlign(rang(a), rang(b)));
    const ut = treff.slice(0, grense).map(([poeng, r, hvor]) => ({
      id: r.id, utgave: r.utgave, kilde: r.kilde, kode: r.kode, navn: r.navn, gruppe: r.gruppe, kind: r.kind,
      utdrag: hvor, stats: kortstats(r.stats, r.avledet), poeng: Math.round(poeng * 10) / 10,
    }));

    let ol = [];
    if (termer.length) {
      await klarOlstiler();
      for (const b of olstiler.values()) {
        // Søk i navnene på alle språk (engelsk, norsk, svensk, dansk); vis det norske
        const navn = olnavn(b, b.id);
        let beste = null;
        for (const n of new Set([navn, b.name || ""].concat(Object.values(b.names || {})).map(norm))) {
          if (n && termer.every((t) => n.includes(t))) {
            const r = n === frase ? 0 : n.startsWith(termer[0]) ? 1 : 2;
            beste = beste === null ? r : Math.min(beste, r);
          }
        }
        if (beste !== null) ol.push([beste, navn, b.id]);
      }
      ol = ol.sort(sammenlign).slice(0, 12).map(([, navn, id]) => ({ id, navn }));
    }
    return { treff: ut, antall: treff.length, termer, olstiler: ol };
  }

  // ------------------------------------------------------------ ut

  function krev(verdi, melding) {
    if (verdi == null) throw new Error(melding);
    return verdi;
  }
  const kildeTil = (sid) => krev(stiler.get(sid), "Ukjent type " + sid).kilde;

  return {
    /* Utgavene, og hvor mange øltyper, familier, tillegg og samlekategorier som finnes. */
    async utgaver() {
      await klarGrunnlag();
      return { utgaver: G.utgaver, olstiler: G.olstiler, familier: G.familier, tillegg: G.tillegg, samlekategorier: G.samlekategorier };
    },
    utgave: hentUtgave,
    sok,
    lesTall,
    finnOltyper,
    async historikk(sid) {
      await klarGrunnlag();
      await klarOverganger(kildeTil(sid));
      return historikk(sid);
    },
    async kildehistorikk(kilde) {
      await klarOverganger(kilde);
      return krev(kildehistorikk(kilde), "Ukjent kilde " + kilde);
    },
    async olstilFor(sid) {
      await klarOlstiler();
      await klarOverganger(kildeTil(sid));
      return olstilFor(sid);
    },
    async olstil(bid) {
      await klarOlstiler();
      return krev(olstil(bid), "Ukjent øltype " + bid);
    },
    async familier() { await klarOlstiler(); return familieoversikt(); },
    async tilleggoversikt() { await klarOlstiler(); return tilleggoversikt(); },
    async tillegg(mid) {
      await klarOlstiler();
      return krev(tilleggInfo(mid), "Ukjent tillegg " + mid);
    },
    async samlekategorier() { await klarOlstiler(); return samleroversikt(); },
    /* Bare for testene: bytt ut hvordan skriptfilene hentes. */
    _lastMed(f) { lastSkript = f; },
  };
})();

if (typeof module !== "undefined") module.exports = OltyperData;
