/*
 * Øltypekort – lager et visningskort for én typedefinisjon fra en utgavefil i
 * formatet i Documentation/editions.md (schema_version 0.1 og 0.2).
 * Tillegg (supplements, 0.2) vises i en egen, merket ramme nederst i kortet.
 *
 * Bruk:
 *   const kort = OltypeKort.lag(utgave, "NB-2025:12A");  // gir et HTML-element
 *   document.body.append(kort);
 *
 * `utgave` er hele innholdet i én JSON-fil (for eksempel NB-2025.json).
 * All tekst settes inn som tekst, aldri som HTML.
 */
(function (global) {
  "use strict";

  // Norske visningsnavn per kanonisk nøkkel.
  const OVERSKRIFT = {
    overall: "Sammendrag",
    description: "Innledning",
    definition: "Definisjon",
    aroma: "Aroma",
    appearance: "Utseende",
    flavor: "Smak",
    mouthfeel: "Munnfølelse",
    malt: "Malt",
    hops: "Humle",
    bitterness: "Bitterhet",
    fermentation: "Gjæring",
    comments: "Kommentarer",
    history: "Historie",
    ingredients: "Ingredienser",
    comparison: "Sammenligning",
    entry_instructions: "Påmelding",
    notes: "Merknader",
    competition_note: "Konkurransemerknad",
  };

  // Kilder der `label` er et datafeltnavn og ikke en trykt overskrift.
  const FELTNAVN_SOM_LABEL = new Set(["NB", "SHBF"]);

  // Hvor seksjonene havner på kortet.
  const INGRESS = new Set(["overall"]);
  const INNLEDNING = new Set(["description", "definition"]);
  const RUTENETT = new Set(["aroma", "appearance", "flavor", "mouthfeel", "malt", "hops", "bitterness", "fermentation"]);

  const SPRAK = { nb: "Norsk", sv: "Svensk", da: "Dansk", en: "Engelsk", es: "Spansk", pt: "Portugisisk", de: "Tysk", it: "Italiensk" };

  // Vanlig omregningstabell fra SRM til farge, SRM 1–40.
  const SRM_FARGE = [
    "#FFE699", "#FFD878", "#FFCA5A", "#FFBF42", "#FBB123", "#F8A600", "#F39C00", "#EA8F00", "#E58500", "#DE7C00",
    "#D77200", "#CF6900", "#CB6200", "#C35900", "#BB5100", "#B54C00", "#B04500", "#A63E00", "#A13700", "#9B3200",
    "#952D00", "#8E2900", "#882300", "#821E00", "#7B1A00", "#771900", "#701400", "#6A0E00", "#660D00", "#5E0B00",
    "#5A0A02", "#600903", "#520907", "#4C0505", "#470606", "#440607", "#3F0708", "#3B0607", "#3A070B", "#36080A",
  ];
  const EBC_PER_SRM = 1.97;

  // De lange delene foldes sammen når de til sammen har mer tekst enn dette (tegn).
  const LANG_EKSTRA = 400;

  // ---------- Hjelpere ----------

  function el(tag, klasse, tekst) {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    if (tekst != null) e.textContent = tekst;
    return e;
  }

  function tall(v, desimaler) {
    return v.toLocaleString("nb-NO", { minimumFractionDigits: desimaler.min, maximumFractionDigits: desimaler.max });
  }

  const FORMAT = {
    og: { min: 3, max: 3 },
    fg: { min: 3, max: 3 },
    abv: { min: 0, max: 1 },
    abw: { min: 0, max: 1 },
    ibu: { min: 0, max: 1 },
    color: { min: 0, max: 1 },
  };

  // Gjør et spenn om til tekst: "1,045–1,050", "60–100+", "40+", "< 1,040", "–".
  function spenn(p, nokkel, enhet) {
    if (!p) return "–";
    const f = FORMAT[nokkel] || { min: 0, max: 2 };
    const etter = enhet ? " " + enhet : "";
    const { min, max } = p;
    if (min == null && max == null) return "–";
    if (min == null) return "< " + tall(max, f) + etter;
    if (max == null) return tall(min, f) + "+" + etter;
    const pluss = p.open_max ? "+" : "";
    const fra = p.open_min ? "< " : "";
    if (min === max) return fra + tall(min, f) + pluss + etter;
    return fra + tall(min, f) + "–" + tall(max, f) + pluss + etter;
  }

  function srmFarge(ebc) {
    const srm = Math.round(ebc / EBC_PER_SRM);
    return SRM_FARGE[Math.min(Math.max(srm, 1), 40) - 1];
  }

  function erFeltnavn(utgave) {
    return FELTNAVN_SOM_LABEL.has(utgave.source && utgave.source.id);
  }

  function overskrift(seksjon, utgave) {
    if (seksjon.label && !erFeltnavn(utgave)) return seksjon.label;
    return OVERSKRIFT[seksjon.key] || seksjon.key;
  }

  function utgaveNavn(utgave) {
    return String(utgave.id || "").replace("-", " ");
  }

  // ---------- Deler av kortet ----------

  function lagHode(stil, utgave, grupper, stiler) {
    const hode = el("div", "ok-hode");
    const venstre = el("div");

    const gruppe = grupper.get(stil.group);
    if (gruppe) {
      const ledd = [];
      const forelder = gruppe.parent && grupper.get(gruppe.parent);
      if (forelder) ledd.push(forelder.name);
      ledd.push((gruppe.code ? gruppe.code + " " : "") + gruppe.name);
      venstre.append(el("div", "ok-gruppe", ledd.join(" › ")));
    }

    const tittel = el("div", "ok-tittel");
    if (stil.code) tittel.append(el("span", "ok-kode", stil.code));
    tittel.append(el("h2", "ok-navn", stil.name));
    venstre.append(tittel);

    if (stil.alt_names && stil.alt_names.length) {
      venstre.append(el("div", "ok-alt", "Også kalt: " + stil.alt_names.join(", ")));
    }
    if (stil.parent) {
      const mor = stiler.get(stil.parent);
      const navn = mor ? [mor.code, mor.name].filter(Boolean).join(" ") : stil.parent;
      venstre.append(el("div", "ok-forelder", "Undertype av " + navn));
    }
    if (stil.tags && stil.tags.length) {
      const boks = el("div", "ok-stikkord");
      stil.tags.forEach((t) => boks.append(el("span", null, t)));
      venstre.append(boks);
    }

    const kilde = el("div", "ok-kilde");
    kilde.append(el("strong", null, utgaveNavn(utgave)));
    kilde.append(document.createTextNode((utgave.source && utgave.source.publisher) || ""));

    hode.append(venstre, kilde);
    return hode;
  }

  function lagTall(stats) {
    const rad = el("div", "ok-tall");
    const felt = (navn, verdi, under, tittel) => {
      const f = el("div");
      f.append(el("div", "ok-l", navn), el("div", "ok-v", verdi));
      if (under) f.append(el("div", "ok-s", under));
      if (tittel) f.title = tittel;
      rad.append(f);
    };
    const raw = (p) => (p && typeof p.raw === "string" ? p.raw : p && p.raw ? p.raw.min + "–" + p.raw.max : "");
    felt("OG", spenn(stats.og, "og"), null, raw(stats.og));
    felt("FG", spenn(stats.fg, "fg"), null, raw(stats.fg));
    felt("Alkohol", spenn(stats.abv, "abv", "%"), stats.abw ? spenn(stats.abw, "abw", "% vekt") : null, raw(stats.abv));
    felt("IBU", spenn(stats.ibu, "ibu"), null, raw(stats.ibu));
    return rad;
  }

  // Farge avledet av fargeord (derived.color), for kilder som bare oppgir farge med ord.
  function avledetFarge(stil) {
    const d = stil.derived && stil.derived.color;
    if (!d) return null;
    return { min: d.ebc_min, max: d.ebc_max, ebc_min: d.ebc_min, ebc_max: d.ebc_max, open_max: d.open_max, unit: "EBC", avledet: d };
  }

  function lagFarge(farge) {
    const linje = el("div", "ok-farge");
    if (farge.ebc_min != null || farge.ebc_max != null) {
      const stripe = el("div", "ok-stripe");
      [farge.ebc_min, farge.ebc_max].filter((v) => v != null).forEach((ebc) => {
        const s = el("span");
        s.style.background = srmFarge(ebc);
        stripe.append(s);
      });
      linje.append(stripe);
    }
    const enhet = farge.unit || "EBC";
    linje.append(el("span", "ok-farge-v", spenn(farge, "color", enhet)));
    if (farge.avledet) {
      const a = el("span", "ok-farge-s", "avledet av «" + farge.avledet.words.join("», «") + "»");
      a.title = "Avledet av redaktøren fra kildens fargeord, ikke kildens eget tall (" + farge.avledet.derived_from + ").";
      linje.append(a);
    }
    if (enhet !== "EBC") {
      const ebc = { min: farge.ebc_min, max: farge.ebc_max, open_min: farge.open_min, open_max: farge.open_max };
      const rund = (v) => (v == null ? null : Math.round(v));
      linje.append(el("span", "ok-farge-s", spenn({ ...ebc, min: rund(ebc.min), max: rund(ebc.max) }, "color", "EBC")));
    }
    return linje;
  }

  function lagSeksjon(seksjon, utgave, medOverskrift) {
    const boks = el("div", "ok-seksjon");
    if (seksjon.language) boks.lang = seksjon.language;
    if (medOverskrift) boks.append(el("div", "ok-overskrift", overskrift(seksjon, utgave)));
    boks.append(el("p", "ok-tekst", seksjon.text));
    return boks;
  }

  // Bryggeri og ølnavn som én tekst: «Camerons» + «Strongarm Ruby Red Ale»
  // blir «Camerons Strongarm Ruby Red Ale». Ølnavnet beholder skrivemåten sin.
  function eksempelNavn(it) {
    return it.brewery ? it.brewery + " " + it.name : it.name;
  }

  function lagEksempler(eksempler) {
    const boks = el("div", "ok-hel ok-seksjon");
    boks.append(el("div", "ok-overskrift", "Eksempler"));
    const items = eksempler.items || [];
    if (!items.length) {
      boks.append(el("p", "ok-tekst", eksempler.raw));
      return boks;
    }
    items.forEach((it) => {
      const chip = el("span", "ok-eksempel");
      const navn = eksempelNavn(it);
      chip.append(document.createTextNode(navn));
      if (it.note) chip.append(el("span", "ok-note", it.note));
      const a = el("a");
      const sok = it.brewery ? it.brewery + " " + it.name : it.name;
      a.href = "https://www.google.com/search?q=" + encodeURIComponent(sok);
      a.target = "_blank";
      a.rel = "noopener";
      a.title = "Søk på Google";
      a.setAttribute("aria-label", "Søk etter " + navn + " på Google");
      a.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/><path d="M11 13l9-9"/><path d="M15 4h5v5"/></svg>';
      chip.append(a);
      boks.append(chip);
    });
    return boks;
  }

  function lagFot(stil, utgave) {
    const fot = el("div", "ok-fot");
    const s = utgave.source || {};
    const venstre = [[s.title, s.edition].filter(Boolean).join(", ")];
    if (stil.locator && stil.locator.page != null) venstre.push("s. " + stil.locator.page);
    venstre.push(stil.id);
    fot.append(el("span", null, venstre.filter(Boolean).join(" · ")));
    if (stil.updated) {
      let note = stil.updated_notes || "";
      note = note.replace(/^\s*\d{4}-\d{2}-\d{2}\s*:\s*/, "");
      fot.append(el("span", null, "Endret " + stil.updated + (note ? ": " + note : "")));
    }
    return fot;
  }

  // ---------- Tillegg (supplements) ----------

  const TILLEGG_TABELL = new Set(["aroma", "appearance", "flavor", "mouthfeel", "malt", "hops", "bitterness", "fermentation", "ingredients"]);

  function avvik(egen, tillegg) {
    if (!egen || !tillegg) return false;
    return egen.min !== tillegg.min || egen.max !== tillegg.max || !!egen.open_max !== !!tillegg.open_max;
  }

  function lagTillegg(t, stil, utgave) {
    const kilde = ((utgave.supplements || []).find((k) => k.id === t.supplement)) || {};
    const ramme = el("details", "ok-tillegg");
    const boks = el("div", "ok-tillegg-inn");

    const hode = el("summary", "ok-tillegg-hode");
    hode.append(el("span", "ok-tillegg-pil", "\u25B6"), el("span", "ok-tillegg-merke", "Tillegg"));
    const tittel = el("span", "ok-tillegg-tittel", kilde.title || t.supplement);
    hode.append(tittel);
    const info = ["Ikke en del av " + ((utgave.source && utgave.source.title) || "kilden")];
    if (kilde.retrieved) info.push("hentet " + kilde.retrieved);
    hode.append(el("span", "ok-tillegg-info", info.join(" · ")));
    ramme.append(hode, boks);

    if (t.title && t.title !== stil.name) boks.append(el("div", "ok-tillegg-navn", "Siden heter «" + t.title + "»"));
    if (t.note) boks.append(el("div", "ok-tillegg-navn", t.note));

    // Tilleggets egne tall, med merke der de avviker fra kildens
    if (t.stats) {
      const rad = el("div", "ok-tillegg-tall");
      const egne = stil.stats || {};
      const felt = (navn, nokkel, enhet) => {
        const p = t.stats[nokkel];
        if (!p) return;
        const f = el("span", "ok-tillegg-felt");
        f.append(el("span", "ok-l", navn + " "), el("span", "ok-v", spenn(p, nokkel, enhet)));
        if (avvik(egne[nokkel], p)) {
          const a = el("span", "ok-tillegg-avvik", "kilden: " + spenn(egne[nokkel], nokkel, enhet));
          a.title = "Tillegget oppgir et annet tall enn kilden.";
          f.append(a);
        }
        rad.append(f);
      };
      felt("OG", "og"); felt("FG", "fg"); felt("Alkohol", "abv", "%"); felt("IBU", "ibu");
      felt("Farge", "color", (t.stats.color && t.stats.color.unit) || "EBC");
      boks.append(rad);
    }

    const seksjoner = t.sections || [];
    seksjoner.filter((x) => INGRESS.has(x.key) || INNLEDNING.has(x.key)).forEach((x) => boks.append(el("p", "ok-tekst", x.text)));

    // Korte felt med etikett samles i tabeller per nøkkel
    const tabeller = new Map();
    const lange = [];
    seksjoner.filter((x) => !INGRESS.has(x.key) && !INNLEDNING.has(x.key)).forEach((x) => {
      if (TILLEGG_TABELL.has(x.key) && x.label) {
        if (!tabeller.has(x.key)) tabeller.set(x.key, []);
        tabeller.get(x.key).push(x);
      } else lange.push(x);
    });
    if (tabeller.size) {
      const nett = el("div", "ok-rutenett ok-tillegg-nett");
      tabeller.forEach((rader, nokkel) => {
        const del = el("div", "ok-seksjon");
        del.append(el("div", "ok-tillegg-overskrift", OVERSKRIFT[nokkel] || nokkel));
        const dl = el("dl", "ok-tillegg-dl");
        rader.forEach((x) => dl.append(el("dt", null, x.label), el("dd", null, x.text)));
        del.append(dl);
        nett.append(del);
      });
      boks.append(nett);
    }
    lange.forEach((x) => {
      const del = el("div", "ok-seksjon ok-tillegg-lang");
      del.append(el("div", "ok-tillegg-overskrift", x.label || OVERSKRIFT[x.key] || x.key));
      del.append(el("p", "ok-tekst", x.text));
      boks.append(del);
    });

    if (t.examples && (t.examples.raw || (t.examples.items || []).length)) {
      const e = lagEksempler(t.examples);
      e.querySelector(".ok-overskrift").className = "ok-tillegg-overskrift";
      e.classList.remove("ok-hel");
      e.classList.add("ok-tillegg-lang");
      boks.append(e);
    }

    if (t.url) {
      const fot = el("div", "ok-tillegg-fot");
      const a = el("a", null, t.url.replace(/^https?:\/\/(www\.)?/, ""));
      a.href = t.url; a.target = "_blank"; a.rel = "noopener";
      fot.append(a);
      boks.append(fot);
    }
    return ramme;
  }

  // ---------- Hovedfunksjon ----------

  function lag(utgave, stilId) {
    const grupper = new Map((utgave.groups || []).map((g) => [g.id, g]));
    const stiler = new Map((utgave.styles || []).map((s) => [s.id, s]));
    const stil = stiler.get(stilId);
    if (!stil) throw new Error("Fant ikke typen " + stilId + " i " + utgave.id);

    const hovedsprak = utgave.source && utgave.source.language;
    const kort = el("article", "oltype-kort");
    kort.lang = hovedsprak || "";
    kort.dataset.id = stil.id;

    kort.append(lagHode(stil, utgave, grupper, stiler));
    if (stil.stats) kort.append(lagTall(stil.stats));

    const seksjoner = stil.sections || [];
    const egne = seksjoner.filter((x) => !x.language || x.language === hovedsprak);
    const oversatte = seksjoner.filter((x) => x.language && x.language !== hovedsprak);

    // Ingress og innledning
    const innledning = el("div", "ok-innledning");
    egne.filter((x) => INGRESS.has(x.key)).forEach((x) => innledning.append(el("p", "ok-tekst ok-ingress", x.text)));
    egne.filter((x) => INNLEDNING.has(x.key)).forEach((x) => innledning.append(el("p", "ok-tekst", x.text)));
    if (innledning.childNodes.length) kort.append(innledning);

    // Sanseinntrykk i rutenett, med farge under første utseende-seksjon
    const farge = (stil.stats && stil.stats.color) || avledetFarge(stil);
    const rutenett = el("div", "ok-rutenett");
    let fargeVist = false;
    if (!innledning.childNodes.length) rutenett.style.cssText = "border-top:0.5px solid var(--ok-kant);padding-top:14px";
    if (farge && !egne.some((x) => x.key === "appearance")) {
      const boks = el("div", "ok-seksjon");
      boks.append(el("div", "ok-overskrift", OVERSKRIFT.appearance), lagFarge(farge));
      rutenett.append(boks);
      fargeVist = true;
    }
    egne.filter((x) => RUTENETT.has(x.key)).forEach((x) => {
      const boks = lagSeksjon(x, utgave, true);
      if (farge && !fargeVist && x.key === "appearance") {
        boks.insertBefore(lagFarge(farge), boks.lastChild);
        fargeVist = true;
      }
      rutenett.append(boks);
    });
    if (rutenett.childNodes.length) kort.append(rutenett);

    // Lange seksjoner over hele bredden, og tekst på andre språk.
    // Blir det mye tekst, foldes delen sammen bak «… Vis mer».
    const ekstra = [];
    const ekstraNavn = [];
    egne
      .filter((x) => !INGRESS.has(x.key) && !INNLEDNING.has(x.key) && !RUTENETT.has(x.key))
      .forEach((x) => {
        const boks = lagSeksjon(x, utgave, true);
        boks.classList.add("ok-hel");
        ekstra.push(boks);
        ekstraNavn.push(overskrift(x, utgave));
      });

    const perSprak = new Map();
    oversatte.forEach((x) => {
      if (!perSprak.has(x.language)) perSprak.set(x.language, []);
      perSprak.get(x.language).push(x);
    });
    perSprak.forEach((liste, sprak) => {
      const boks = el("div", "ok-hel ok-seksjon");
      boks.lang = sprak;
      boks.append(el("div", "ok-overskrift", (SPRAK[sprak] || sprak) + " tekst"));
      liste.forEach((x) => {
        const del = el("div", "ok-hel");
        del.append(el("div", "ok-gruppe", x.label || OVERSKRIFT[x.key] || x.key));
        del.append(el("p", "ok-tekst", x.text));
        boks.append(del);
      });
      ekstra.push(boks);
      ekstraNavn.push((SPRAK[sprak] || sprak) + " tekst");
    });

    const ekstraTegn = ekstra.reduce((n, b) => n + b.textContent.length, 0);
    if (ekstra.length && ekstraTegn > LANG_EKSTRA) {
      kort.append(lagSammenfoldet(ekstra, ekstraNavn));
    } else {
      ekstra.forEach((b) => kort.append(b));
    }

    // Eksempler
    if (stil.examples && (stil.examples.raw || (stil.examples.items || []).length)) {
      kort.append(lagEksempler(stil.examples));
    }

    (stil.supplements || []).forEach((t) => kort.append(lagTillegg(t, stil, utgave)));

    kort.append(lagFot(stil, utgave));
    return kort;
  }

  // «… Vis mer: Comments, History …» som åpner og lukker de lange delene.
  function lagSammenfoldet(bokser, navn) {
    const omraade = el("div", "ok-mer");
    const knapp = el("button", "ok-mer-knapp");
    knapp.type = "button";
    const innhold = el("div", "ok-mer-innhold");
    innhold.hidden = true;
    innhold.id = "ok-mer-" + Math.random().toString(36).slice(2, 9);
    knapp.setAttribute("aria-controls", innhold.id);
    bokser.forEach((b) => innhold.append(b));

    const sett = (aapen) => {
      innhold.hidden = !aapen;
      knapp.setAttribute("aria-expanded", String(aapen));
      knapp.replaceChildren();
      if (aapen) {
        knapp.append(el("span", "ok-mer-tekst", "Vis mindre"));
      } else {
        knapp.append(el("span", "ok-mer-prikker", "…"), el("span", "ok-mer-tekst", "Vis mer"), el("span", "ok-mer-navn", navn.join(", ")));
      }
    };
    knapp.addEventListener("click", () => sett(innhold.hidden));
    sett(false);

    omraade.append(innhold, knapp);
    return omraade;
  }

  global.OltypeKort = { lag, spenn, srmFarge, OVERSKRIFT };
})(typeof window !== "undefined" ? window : globalThis);
