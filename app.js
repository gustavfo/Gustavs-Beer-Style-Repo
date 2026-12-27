/* Øltyper – siden. Dataene og alt som regnes ut av dem, kommer fra OltyperData (data.js).
   Bruker OltypeKort fra ../kort for selve kortet. */
(function () {
  "use strict";

  const KILDENAVN = { NB: "Norbrygg", SHBF: "SHBF", "DØLD": "Danske Øldommere", BJCP: "BJCP", BA: "Brewers Association", CAMRA: "CAMRA", DBB: "Deutscher Brauer-Bund" };
  const SPRAK = { nb: "norsk", sv: "svensk", da: "dansk", en: "engelsk", de: "tysk" };
  const KIND = { modifier: "tillegg", catch_all: "samlekategori", parent: "overordnet" };
  const KIND_TITTEL = {
    modifier: "En basistype med noe tilsatt eller gjort med den",
    catch_all: "Plass for øl som ikke har en egen type",
    parent: "Overskrift som bare samler understiler",
  };
  const ENDRING = { id: "ID", code: "kode", name: "navn", stats: "tall", text: "tekst", examples: "eksempler" };
  const PARAM = { og: "OG", fg: "FG", abv: "Alkohol", abw: "Alkohol (vekt)", ibu: "IBU", color: "Farge" };
  const GRUNNLAG = {
    name_and_code: "samme navn og kode", name: "samme navn", source_id: "kildens egen ID",
    similarity: "likhet i navn og tekst", no_match: "ingen match", editorial: "redaksjonell vurdering",
    source_stated: "oppgitt av kilden",
  };
  const FIT = { equivalent: "samme", broader: "videre", narrower: "smalere", overlaps: "overlapper" };
  const FIT_TEKST = {
    equivalent: "beskriver samme øltype",
    broader: "dekker denne øltypen og mer",
    narrower: "dekker en del av øltypen",
    overlaps: "dekker en del av øltypen og noe annet",
  };
  const GRAD = { strong: "sterk støtte", fair: "god støtte", weak: "svak støtte", check: "bør sjekkes", single: "eneste kilde" };
  const OLSTATUS = { proposed: "foreslått", approved: "godkjent" };
  const DEFINERT = { character: "karakter", ingredient: "ingrediens", process: "framstilling", origin: "opphav" };
  const FORHOLD = {
    sterkere: ["Sterkere utgave", "Sterkere utgaver"], svakere: ["Svakere utgave", "Svakere utgaver"],
    ligner: ["Ligner på", "Ligner på"], krysning_av: ["Krysning av", "Krysning av"],
    inngar_i: ["Inngår i krysningen", "Inngår i krysningene"], felles_trekk: ["Felles trekk med", "Felles trekk med"],
  };
  const STATUS = { proposed: "foreslått", approved: "godkjent", source_stated: "oppgitt av kilden" };

  const $ = (s) => document.querySelector(s);
  const hoved = $("#hoved"), side = $("#side"), q = $("#q");

  let utgaver = [];            // fra OltyperData.utgaver()
  let utgaveInfo = {};
  let aktivUtgave = null, aktivType = null;

  // ------------------------------------------------------------ hjelpere

  function h(tag, attr, ...barn) {
    const e = document.createElement(tag);
    if (attr) for (const [k, v] of Object.entries(attr)) {
      if (v == null || v === false) continue;
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? "" : v);
    }
    for (const b of barn.flat(Infinity)) if (b != null && b !== false) e.append(b instanceof Node ? b : String(b));
    return e;
  }

  const hentUtgave = (id) => OltyperData.utgave(id);

  const utgaveNavn = (id) => String(id).replace(/-(\d{4})$/, " $1");
  const typeHref = (id) => "#/t/" + encodeURIComponent(id);
  const utgaveHref = (id) => "#/u/" + encodeURIComponent(id);
  const tall = (v, d) => v.toLocaleString("nb-NO", { minimumFractionDigits: d[0], maximumFractionDigits: d[1] });

  function spenn(lo, hi, aapen, d) {
    if (lo == null && hi == null) return null;
    if (lo == null) return "< " + tall(hi, d);
    if (hi == null) return tall(lo, d) + "+";
    return (lo === hi ? tall(lo, d) : tall(lo, d) + "–" + tall(hi, d)) + (aapen ? "+" : "");
  }

  function fargeStripe(lo, hi) {
    const f = h("span", { class: "farge" });
    [lo, hi].filter((v) => v != null).forEach((ebc) => {
      const s = h("span");
      s.style.background = OltypeKort.srmFarge(ebc);
      f.append(s);
    });
    return f;
  }

  // Kompakte tall: [min, max, open_max] per nøkkel (fra søket), eller fra en stil.
  // Tre faste kolonner (alkohol, IBU, farge), så verdiene står under hverandre i listene. Tomme celler når tallet mangler.
  function miniTall(k) {
    const boks = h("span", { class: "minitall" });
    const abv = k.abv && spenn(k.abv[0], k.abv[1], k.abv[2], [0, 1]);
    const ibu = k.ibu && spenn(k.ibu[0], k.ibu[1], k.ibu[2], [0, 0]);
    boks.append(h("span", { class: "mt-abv", title: abv ? "Alkohol" : null }, abv ? abv + " %" : ""));
    boks.append(h("span", { class: "mt-ibu", title: ibu ? "IBU" : null }, ibu ? ibu + " IBU" : ""));
    if (k.color && (k.color[0] != null || k.color[1] != null)) {
      const t = spenn(k.color[0] != null ? Math.round(k.color[0]) : null, k.color[1] != null ? Math.round(k.color[1]) : null, k.color[2], [0, 0]);
      const avledet = !!k.color[3];
      boks.append(h("span", {
        class: "mt-ebc" + (avledet ? " avledet" : ""),
        title: avledet ? "Farge avledet av kildens fargeord «" + (k.color[4] || []).join("», «") + "», ikke kildens eget tall" : "Farge (EBC)",
      }, fargeStripe(k.color[0], k.color[1]), (avledet ? "≈ " : "") + t + " EBC"));
    } else boks.append(h("span", { class: "mt-ebc" }));
    return boks;
  }

  // derived: typens «derived» (farge avledet av fargeord), brukt når kilden ikke har fargetall.
  function kortStats(stats, derived) {
    const ut = {};
    const d = derived && derived.color;
    if (!stats || !stats.color) {
      if (d) ut.color = [d.ebc_min, d.ebc_max, !!d.open_max, true, d.words || []];
      if (!stats) return ut;
    }
    for (const k of ["abv", "ibu"]) if (stats[k]) ut[k] = [stats[k].min, stats[k].max, !!stats[k].open_max];
    if (stats.color) ut.color = [stats.color.ebc_min, stats.color.ebc_max, !!stats.color.open_max];
    return ut;
  }

  function kindMerke(kind) {
    return kind ? h("span", { class: "merke kind kind-" + kind, title: KIND_TITTEL[kind] }, KIND[kind] || kind) : null;
  }

  // Normaliser som serveren: små bokstaver, uten aksenter. Gir også posisjonene i originalen.
  function normMedKart(s) {
    let ut = "", kart = [];
    for (let i = 0; i < s.length; i++) {
      const n = s[i].normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
      for (let j = 0; j < n.length; j++) { ut += n[j]; kart.push(i); }
    }
    return [ut, kart];
  }

  function markert(tekst, termer) {
    const frag = document.createDocumentFragment();
    if (!termer || !termer.length) { frag.append(tekst); return frag; }
    const [n, kart] = normMedKart(tekst);
    const merk = new Array(tekst.length).fill(false);
    for (const t of termer) {
      let i = n.indexOf(t);
      while (i >= 0) {
        for (let j = i; j < i + t.length; j++) merk[kart[j]] = true;
        i = n.indexOf(t, i + t.length);
      }
    }
    let i = 0;
    while (i < tekst.length) {
      let j = i;
      while (j < tekst.length && merk[j] === merk[i]) j++;
      const bit = tekst.slice(i, j);
      frag.append(merk[i] ? h("mark", null, bit) : bit);
      i = j;
    }
    return frag;
  }

  function vis(...innhold) {
    hoved.replaceChildren(...innhold);
  }

  function feil(e) {
    vis(h("div", { class: "innhold" }, h("p", { class: "feilmelding" }, "Noe gikk galt: " + (e && e.message ? e.message : e))));
  }

  // ------------------------------------------------------------ sidepanel

  function tegnSide() {
    const perKilde = new Map();
    utgaver.forEach((u) => {
      if (!perKilde.has(u.kilde)) perKilde.set(u.kilde, []);
      perKilde.get(u.kilde).push(u);
    });
    const deler = [];
    perKilde.forEach((liste, kilde) => {
      const aar = h("div", { class: "aar" });
      liste.forEach((u) => {
        aar.append(h("a", {
          href: utgaveHref(u.id), class: u.id === aktivUtgave ? "aktiv" : null,
          title: [u.tittel, u.utgave].filter(Boolean).join(", ") + " – " + u.antall + " typer",
        }, u.id.split("-").pop()));
      });
      deler.push(h("div", { class: "kilde" },
        h("div", { class: "kilde-navn" }, h("span", null, KILDENAVN[kilde] || kilde),
          liste.length > 1 ? h("a", { href: kildeHistHref(kilde), class: "histlenke", title: "Historikk for " + kilde }, "historikk") : h("span", null, kilde)), aar));
    });
    const famboks = h("div", { class: "sidetvers", id: "sidefamilier" });
    const tre = h("div", { class: "tre", id: "tre" });
    side.replaceChildren(h("div", { class: "sideoverskrift" }, "Kilder"), ...deler, famboks, tre);
    if (aktivUtgave) tegnTre(aktivUtgave);
    if (utgaveInfo.familier) tegnSidefamilier(famboks);
  }

  // Seksjonene på tvers av kildene i venstre kolonne: sammenleggbare lister, én lenke per linje.
  const sideApen = (() => { try { return JSON.parse(localStorage.getItem("sideApen") || "{}"); } catch (e) { return {}; } })();
  function sideSeksjon(nokkel, tittel, href, antall, rader) {
    const det = h("details", { class: "sidemeny", "data-seksjon": nokkel, open: sideApen[nokkel] ? true : null },
      h("summary", null, h("a", { href, "data-fam": nokkel === "fam" ? "" : nokkel, title: "Oversikt over " + tittel.toLowerCase() }, tittel), h("span", { class: "antall" }, antall)),
      h("div", { class: "sidelenker" }, rader));
    det.addEventListener("toggle", () => {
      sideApen[nokkel] = det.open;
      try { localStorage.setItem("sideApen", JSON.stringify(sideApen)); } catch (e) { /* ikke lagret */ }
    });
    return det;
  }
  const sideLenke = (href, id, navn, antall) => h("a", { href, "data-fam": id }, h("span", null, navn), antall != null ? h("span", { class: "antall" }, antall) : null);

  async function tegnSidefamilier(boks) {
    const d = await hentFamilier();
    const topp = d.familier.filter((f) => f.defined_by !== "origin" && !(f.part_of || []).length);
    const opphav = d.familier.filter((f) => f.defined_by === "origin" && !(f.part_of || []).length);
    const deler = [h("div", { class: "sideoverskrift" }, "På tvers av kildene"),
      sideSeksjon("fam", "Familier", "#/fam", topp.length, topp.map((f) => sideLenke(famHref(f.id), f.id, f.name, medlemmer(d, f.id).primaer.length))),
      sideSeksjon("opphav", "Opphav", "#/fam", opphav.length, opphav.map((f) => sideLenke(famHref(f.id), f.id, f.name, medlemmer(d, f.id).primaer.length)))];
    if (utgaveInfo.tillegg) {
      const t = await hentTillegg();
      deler.push(sideSeksjon("mod", "Tillegg", "#/mod", t.tillegg.length,
        t.tillegg.map((m) => sideLenke(modHref(m.id), "mod:" + m.id, m.navn, Object.values(m.typer).reduce((n, x) => n + x.length, 0)))));
    }
    if (utgaveInfo.samlekategorier) {
      deler.push(h("div", { class: "sidemeny enkel" }, h("a", { href: "#/saml", "data-fam": "saml", class: "sidetopp" }, h("span", null, "Samlekategorier"), h("span", { class: "antall" }, utgaveInfo.samlekategorier))));
    }
    deler.push(h("div", { class: "sidemeny enkel" }, h("a", { href: "#/mcp", "data-fam": "mcp", class: "sidetopp" }, h("span", null, "MCP-server"))));
    boks.replaceChildren(...deler);
    markerAktivFamilie();
  }

  let aktivFamilie = null;
  function markerAktivFamilie() {
    document.querySelectorAll("#sidefamilier [data-fam]").forEach((a) => {
      const id = a.dataset.fam;
      let aktiv = aktivFamilie != null && id === aktivFamilie;
      if (!aktiv && aktivFamilie && familieData && id) aktiv = familieKjedeIder(familieData.familier, aktivFamilie).includes(id);
      a.classList.toggle("aktiv", aktiv);
      // Åpne seksjonen som har det aktive valget
      if (aktiv) { const det = a.closest("details.sidemeny"); if (det && !det.open && a.closest(".sidelenker")) det.open = true; }
    });
  }

  async function tegnTre(uid) {
    const tre = $("#tre");
    if (!tre) return;
    const u = await hentUtgave(uid);
    if (aktivUtgave !== uid) return;
    const filter = h("input", { type: "search", placeholder: "Filtrer typene", "aria-label": "Filtrer typene i utgaven" });
    const liste = h("div");
    const tegnListe = () => {
      const f = filter.value.trim().toLowerCase();
      liste.replaceChildren();
      const grupper = new Map(u.groups.map((g) => [g.id, g]));
      let forrige = null, forrigeForelder = null, n = 0;
      u.styles.forEach((s) => {
        if (f && !((s.code || "") + " " + s.name + " " + (s.alt_names || []).join(" ")).toLowerCase().includes(f)) return;
        n++;
        if (s.group !== forrige) {
          const g = grupper.get(s.group);
          const forelder = g && g.parent ? grupper.get(g.parent) : null;
          if (forelder && forelder.id !== forrigeForelder) liste.append(h("div", { class: "tre-gruppe" }, forelder.name));
          forrigeForelder = forelder ? forelder.id : null;
          liste.append(h("div", { class: "tre-gruppe" + (forelder ? " under" : "") }, g ? [g.code, g.name].filter(Boolean).join(" ") : s.group));
          forrige = s.group;
        }
        liste.append(h("a", {
          href: typeHref(s.id), class: "type" + (s.id === aktivType ? " aktiv" : "") + (s.parent ? " understil" : ""), "data-id": s.id,
        }, h("span", { class: "kode" }, s.code || ""), h("span", null, s.name)));
      });
      if (!n) liste.append(h("div", { class: "tom" }, "Ingen typer passer."));
    };
    filter.addEventListener("input", tegnListe);
    tegnListe();
    tre.replaceChildren(
      h("div", { class: "tre-hode" }, h("strong", null, utgaveNavn(uid)), h("span", { class: "tips", style: "font-size:13px" }, u.source.title), filter),
      liste,
    );
    markerAktivITre(true);
  }

  function markerAktivITre(rull) {
    document.querySelectorAll("#tre a.type").forEach((a) => a.classList.toggle("aktiv", a.dataset.id === aktivType));
    document.querySelectorAll(".aar:not(.famlenker) a").forEach((a) => a.classList.toggle("aktiv", a.getAttribute("href") === utgaveHref(aktivUtgave)));
    if (rull) {
      const a = document.querySelector("#tre a.type.aktiv");
      if (a) a.scrollIntoView({ block: "nearest" });
    }
  }

  function settAktiv(uid, sid, fid) {
    aktivFamilie = fid === undefined ? null : fid;
    markerAktivFamilie();
    const ny = uid !== aktivUtgave;
    aktivUtgave = uid;
    aktivType = sid;
    if (ny) { markerAktivITre(); if (uid) tegnTre(uid); else { const t = $("#tre"); if (t) t.replaceChildren(); } }
    else markerAktivITre(true);
  }

  // ------------------------------------------------------------ forside

  // Forsiden: et stort søkefelt i tillegg til det i toppen, familiene og søk på tall.
  // Kildene og utgavene står i venstre kolonne; der den er skjult (smal skjerm), står de nederst på siden.
  function visForside() {
    settAktiv(null, null);
    fyllSokefelt(new URLSearchParams());
    document.title = "Øltyper";
    const perKilde = new Map();
    utgaver.forEach((u) => {
      if (!perKilde.has(u.kilde)) perKilde.set(u.kilde, []);
      perKilde.get(u.kilde).push(u);
    });
    const kort = [];
    perKilde.forEach((liste, kilde) => {
      const nyeste = liste[liste.length - 1];
      kort.push(h("div", null,
        h("h3", null, nyeste.utgiver || KILDENAVN[kilde]),
        h("div", { class: "meta" }, `${liste.length} utgave${liste.length > 1 ? "r" : ""} · ${SPRAK[nyeste.sprak] || nyeste.sprak} · ${nyeste.antall} typer i ${nyeste.id.split("-").pop()}`),
        h("div", { class: "aar" }, liste.map((u) => h("a", { href: utgaveHref(u.id), title: u.antall + " typer" }, u.id.split("-").pop())))));
    });
    const sokHref = (p) => "#/s?" + new URLSearchParams(p).toString();

    // Søk i tekst
    const felt = h("input", { type: "search", id: "forside-q", placeholder: "Navn, kode, tekst eller eksempeløl", "aria-label": "Søk", autocomplete: "off" });
    const ikon = $("#sokeskjema svg").cloneNode(true);
    const tekstsok = h("form", { class: "fs-sok", role: "search", onsubmit: (e) => {
      e.preventDefault();
      if (!felt.value.trim()) return felt.focus();
      q.value = felt.value;   // samme søk som i toppen, med filtrene som er valgt der
      location.hash = "#/s?" + sokeParametre().toString();
    } }, ikon, felt, h("button", { type: "submit", class: "fs-knapp" }, "Søk"));

    const { panel, start } = tallpanel(sokHref);
    const familier = h("div", { class: "fs-familier" });
    vis(h("div", { class: "innhold fs" },
      h("h1", null, "Finn en øltype"),
      h("p", { class: "tips" }, `Søk i typedefinisjonene fra ${perKilde.size} kilder.`),
      tekstsok,
      h("div", { class: "fs-prov tips" }, "Prøv", ["sitrus", "brett"].map((x) => h("a", { href: sokHref({ q: x }) }, x))),
      utgaveInfo.olstiler ? [
        h("h2", null, "Bla i familiene"),
        familier,
        h("p", null, h("a", { href: "#/fam" }, "Hele oversikten med styrke, opphav og kilder")),
        panel] : null,
      h("div", { class: "fs-smal" },
        h("h2", null, "Kilder og utgaver"),
        h("div", { class: "kildekort" }, kort),
        h("p", null,
          utgaveInfo.tillegg ? [h("a", { href: "#/mod" }, "Tillegg"), " · "] : null,
          utgaveInfo.samlekategorier ? h("a", { href: "#/saml" }, "Samlekategorier") : null)),
      h("section", { class: "fs-ki" },
        h("div", null,
          h("h2", null, "Spør med egne ord"),
          h("p", null, "Koble typedefinisjonene til et KI-verktøy, og be det sammenligne kilder, plassere en oppskrift eller finne ut hva som er endret mellom utgaver.")),
        h("a", { class: "fs-knapp", href: "#/mcp" }, "Slik kobler du til"))));
    window.scrollTo(0, 0);
    if (utgaveInfo.olstiler) { hentFamilier().then((d) => tegnForsideFamilier(familier, d)).catch(feil); start(); }
  }

  // «Har du tallene?»: fra og til for hvert tall, og øltypene som passer, mens man skriver.
  // Ett utfylt felt gir akkurat det tallet. Tallene huskes til siden lastes på nytt.
  const TALLFELT = [["abv", "Alkohol", "%", "4,5", "5,5"], ["ibu", "Bitterhet", "IBU", "30", "40"], ["ebc", "Farge", "EBC", "8", "14"], ["og", "Startstyrke", "OG", "1048", "1056"]];
  let forsideTall = {};
  function tallpanel(sokHref) {
    let nr = 0, timer = null, alle = false;
    const felt = TALLFELT.map(([k, navn, enhet, ...eks]) => {
      const inn = eks.map((e, i) => h("input", { type: "text", inputmode: "decimal", placeholder: e, autocomplete: "off",
        "aria-label": `${navn} ${i ? "til" : "fra"} (${enhet})`, value: (forsideTall[k] || [])[i] || null, oninput: () => endret(250) }));
      const prove = h("span", { class: "fs-prove", hidden: true });
      const ramme = h("div", { class: "fs-spenn" }, inn[0], h("span", { "aria-hidden": "true" }, "–"), inn[1], prove, h("span", { class: "enhet" }, enhet));
      return { k, navn, inn, prove, ramme };
    });
    const svar = h("div", { class: "fs-svar", "aria-live": "polite" });
    const nullstill = h("button", { type: "button", class: "lenkeknapp", onclick: () => { tom(felt); felt[0].inn[0].focus(); } }, "Nullstill");
    const tom = (liste) => { liste.forEach((f) => f.inn.forEach((x) => (x.value = ""))); endret(0); };
    const verdier = () => {
      const p = {};
      for (const f of felt) {
        const v = f.inn.map((x) => x.value.trim()).filter((x) => OltyperData.lesTall(f.k, x));
        if (v.length) p[f.k] = v.join("-");
      }
      return p;
    };
    function endret(vent) {
      const n = ++nr;
      clearTimeout(timer);
      alle = false;
      const p = verdier();
      felt.forEach((f) => {
        forsideTall[f.k] = f.inn.map((x) => x.value);
        f.ramme.classList.toggle("valgt", !!p[f.k]);
      });
      const farge = felt.find((f) => f.k === "ebc"), spenn = OltyperData.lesTall("ebc", p.ebc || "");
      farge.prove.hidden = !spenn;
      if (spenn) farge.prove.style.background = `linear-gradient(90deg, ${OltypeKort.srmFarge(spenn[0])} 50%, ${OltypeKort.srmFarge(spenn[1])} 50%)`;
      nullstill.hidden = !felt.some((f) => f.inn.some((x) => x.value));
      if (!Object.keys(p).length) {
        svar.replaceChildren(h("strong", null, "Ingen tall ennå"), h("p", { class: "tips" }, "Øltypene som passer, kommer fram her mens du skriver."));
        return;
      }
      timer = setTimeout(async () => {
        try {
          const [d, fd] = await Promise.all([OltyperData.finnOltyper(p), hentFamilier()]);
          const uten = d.antall ? [] : await Promise.all(felt.filter((f) => p[f.k]).map(async (f) => {
            const q2 = { ...p };
            delete q2[f.k];
            return { f, antall: Object.keys(q2).length ? (await OltyperData.finnOltyper(q2)).antall : 0 };
          }));
          if (n === nr) tegnSvar(d, fd, p, uten.filter((u) => u.antall));
        } catch (e) {
          if (n === nr) svar.replaceChildren(h("p", { class: "feilmelding" }, "Noe gikk galt: " + (e && e.message ? e.message : e)));
        }
      }, vent);
    }
    const antallTekst = (a) => `${a} ${a === 1 ? "øltype" : "øltyper"}`;
    function tegnSvar(d, fd, p, uten) {
      const rader = (alle ? d.treff : d.treff.slice(0, 5)).map((t) => {
        const prove = h("span", { class: "fs-olfarge" });
        if (t.ebc != null) prove.style.background = OltypeKort.srmFarge(t.ebc);
        const fam = fd.familier.find((f) => f.id === familieKjedeIder(fd.familier, t.primaer)[0]);
        return h("a", { class: "fs-treff", href: olHref(t.id) }, prove,
          h("span", { class: "navn" }, t.navn, fam ? h("small", null, fam.name) : null),
          h("span", { class: "hos" }, `hos ${t.hos} av ${t.av} ${t.av === 1 ? "kilde" : "kilder"}`));
      });
      svar.replaceChildren(
        h("strong", null, d.antall ? antallTekst(d.antall) + " passer" : "Ingen øltype passer på alle tallene"),
        ...(uten.length ? [h("p", { class: "tips" }, "Prøv uten ett av tallene:"),
          h("div", { class: "knapperad" }, uten.map((u) => h("button", { type: "button", class: "knapp", onclick: () => { tom([u.f]); u.f.inn[0].focus(); } }, `Uten ${u.f.navn.toLowerCase()}: ${antallTekst(u.antall)}`)))] : []),
        ...rader,
        h("div", { class: "fs-videre" },
          d.antall > rader.length ? h("button", { type: "button", class: "lenkeknapp", onclick: () => { alle = true; tegnSvar(d, fd, p, uten); } }, "Vis alle " + d.antall) : null,
          d.antall ? h("a", { href: sokHref(p) }, "Se kildenes typer") : null));
    }
    const panel = h("section", { class: "fs-panel" },
      h("div", { class: "fs-panelhode" },
        h("div", null, h("h2", null, "Har du tallene?"), h("p", { class: "tips" }, "Skriv ett tall, eller fra og til. Du trenger ikke å fylle ut alt.")), nullstill),
      h("div", { class: "fs-tall" }, felt.map((f) => h("div", { role: "group", "aria-label": f.navn }, f.navn, f.ramme))),
      svar);
    return { panel, start: () => endret(0) };
  }

  // De øverste familiene (ikke opphav) med farger, lysest til mørkest, og antall øltyper.
  function tegnForsideFamilier(boks, d) {
    boks.replaceChildren(...d.familier.filter((f) => !erOpphav(f) && !(f.part_of || []).length).map((f) => {
      const { primaer } = medlemmer(d, f.id);
      const vifte = h("span", { class: "fo-farger" });
      primaer.filter((x) => x.ebc && x.ebc[0] != null && x.ebc[1] != null)
        .map((x) => (x.ebc[0] + x.ebc[1]) / 2).sort((x, y) => x - y)
        .forEach((e) => { const s = h("span"); s.style.background = OltypeKort.srmFarge(e); vifte.append(s); });
      return h("a", { href: famHref(f.id) }, vifte, h("span", { class: "navn" }, f.name),
        h("span", { class: "antall", title: primaer.length + " øltyper" }, primaer.length));
    }));
  }

  // ------------------------------------------------------------ utgave

  async function visUtgave(uid, alleKort) {
    settAktiv(uid, null);
    vis(h("div", { class: "laster" }, "Laster …"));
    const u = await hentUtgave(uid);
    document.title = utgaveNavn(uid) + " – Øltyper";
    const s = u.source;
    const grupper = new Map(u.groups.map((g) => [g.id, g]));
    const info = utgaver.find((x) => x.id === uid) || {};

    const topp = h("div", { class: "innhold" },
      h("div", { class: "sti" }, h("a", { href: "#/" }, "Øltyper"), h("span", { class: "skille" }, "›"), h("span", null, s.publisher)),
      h("h1", null, s.title + " " + uid.split("-").pop()),
      h("div", { class: "under-tittel" },
        [s.publisher, s.edition && "utgave " + s.edition, s.published && "publisert " + s.published, (info.antall || u.styles.length) + " typer i " + u.groups.length + " grupper"].filter(Boolean).join(" · "),
        s.url ? [" · ", h("a", { href: s.url, target: "_blank", rel: "noopener" }, "kilde")] : null),
      h("div", { class: "knapperad ikke-utskrift", style: "margin-bottom:18px" },
        alleKort
          ? h("a", { class: "knapp", href: utgaveHref(uid) }, "Vis som liste")
          : (utgaver.filter((x) => x.kilde === s.id).length > 1
            ? h("a", { class: "knapp", href: kildeHistHref(s.id), title: "Hvordan typene i " + s.id + " har fortsatt, endret seg, blitt delt, slått sammen, kommet til og forsvunnet fra utgave til utgave" }, "Historikk for " + s.id)
            : null),
        alleKort ? h("button", { class: "knapp", onclick: () => window.print() }, "Skriv ut") : null));

    if (alleKort) {
      const boks = h("div", { class: "alle-kort" });
      vis(topp, boks);
      // Tegn i porsjoner så siden ikke fryser.
      let i = 0;
      const neste = () => {
        if (location.hash !== utgaveHref(uid) + "/alle") return;
        const slutt = Math.min(u.styles.length, i + 15);
        for (; i < slutt; i++) boks.append(OltypeKort.lag(u, u.styles[i].id));
        if (i < u.styles.length) requestAnimationFrame(neste);
      };
      neste();
      return;
    }

    const lister = [];
    let liste = null, forrige = null;
    u.styles.forEach((st) => {
      if (st.group !== forrige) {
        const g = grupper.get(st.group) || { name: st.group };
        const forelder = g.parent ? grupper.get(g.parent) : null;
        const hode = h("div", { class: "liste-hode" },
          forelder ? h("div", { class: "tips", style: "font-size:12px" }, forelder.name) : null,
          h("strong", null, [g.code, g.name].filter(Boolean).join(" ")));
        if (g.description) {
          hode.append(h("details", null, h("summary", null, "Om gruppen"), h("div", { class: "beskrivelse" }, g.description)));
        }
        liste = h("div", { class: "liste" }, hode);
        lister.push(liste);
        forrige = st.group;
      }
      liste.append(h("a", { class: "rad", href: typeHref(st.id) },
        h("span", { class: "kode" }, st.code || ""),
        h("span", { class: "navn" + (st.parent ? " understil" : "") }, st.name, kindMerke(st.kind)),
        miniTall(kortStats(st.stats, st.derived))));
    });
    vis(topp, h("div", { class: "innhold" }, lister));
  }

  // ------------------------------------------------------------ type

  async function visType(sid) {
    const uid = sid.split(":")[0];
    settAktiv(uid, sid);
    let u;
    try { u = await hentUtgave(uid); } catch (e) { return feil(e); }
    if (aktivType !== sid) return;
    const stil = u.styles.find((s) => s.id === sid);
    if (!stil) return feil(new Error("Fant ikke typen " + sid));
    document.title = [stil.code, stil.name].filter(Boolean).join(" ") + " (" + utgaveNavn(uid) + ") – Øltyper";

    const nr = u.styles.indexOf(stil);
    const forrige = u.styles[nr - 1], neste = u.styles[nr + 1];
    const g = u.groups.find((x) => x.id === stil.group);

    const tidslinje = h("div", { class: "tidslinje ikke-utskrift" });
    const olboks = h("div", { class: "olstil-panel ikke-utskrift", hidden: true });
    const historikk = h("section", { class: "historikk ikke-utskrift" });

    const topp = h("div", { class: "innhold" },
      h("div", { class: "typetopp" },
        h("div", { class: "sti" },
          h("a", { href: "#/" }, "Øltyper"), h("span", { class: "skille" }, "›"),
          h("a", { href: utgaveHref(uid) }, utgaveNavn(uid)),
          g ? [h("span", { class: "skille" }, "›"), h("span", null, [g.code, g.name].filter(Boolean).join(" "))] : null),
        h("div", { class: "knapperad" },
          h("a", { class: "knapp" + (forrige ? "" : " av"), href: forrige ? typeHref(forrige.id) : "#", title: forrige ? "Forrige: " + forrige.name + " (←)" : null }, "← Forrige"),
          h("a", { class: "knapp" + (neste ? "" : " av"), href: neste ? typeHref(neste.id) : "#", title: neste ? "Neste: " + neste.name + " (→)" : null }, "Neste →"))),
      tidslinje, olboks);

    OltyperData.olstilFor(sid)
      .then((k) => { if (aktivType === sid) tegnOlstilPanel(olboks, k, sid); })
      .catch(() => {});

    vis(topp, OltypeKort.lag(u, sid), historikk);
    hoved.focus({ preventScroll: true });
    window.scrollTo(0, 0);

    try {
      const hist = await OltyperData.historikk(sid);
      if (aktivType !== sid) return;
      tegnTidslinje(tidslinje, hist, sid);
      tegnHistorikk(historikk, hist, sid);
    } catch (e) {
      historikk.append(h("p", { class: "tips" }, "Kunne ikke hente historikken: " + e.message));
    }
  }

  function tegnTidslinje(boks, hist, sid) {
    if (hist.tidslinje.length < 2) return;
    boks.append(h("span", { class: "etikett" }, "Utgaver:"));
    hist.tidslinje.forEach((t) => {
      const aar = t.utgave.split("-").pop();
      if (!t.typer.length) {
        boks.append(h("span", { class: "tom", title: "Ikke med i " + utgaveNavn(t.utgave) }, aar));
        return;
      }
      t.typer.forEach((x) => {
        boks.append(h("a", { href: typeHref(x.id), class: x.id === sid ? "aktiv" : null, title: [x.kode, x.navn].filter(Boolean).join(" ") },
          aar, t.typer.length > 1 || x.kode ? h("small", null, x.kode || x.navn) : null));
      });
    });
  }

  function typeLenke(x, sid) {
    return h("a", { href: typeHref(x.id), class: x.id === sid ? "denne" : null, title: utgaveNavn(x.utgave) },
      [x.kode, x.navn].filter(Boolean).join(" "));
  }

  function overgangMerke(o) {
    if (o.type === "continues") {
      const endret = o.changes && o.changes.length;
      return h("span", { class: "type-merke " + (endret ? "t-endret" : "t-uendret") }, endret ? "endret" : "uendret");
    }
    const navn = { new: ["ny", "t-ny"], removed: ["fjernet", "t-fjernet"], split: ["delt", "t-delt"], merged: ["slått sammen", "t-slatt"], reorganised: ["omorganisert", "t-omorg"] }[o.type] || [o.type, "t-uendret"];
    return h("span", { class: "type-merke " + navn[1] }, navn[0]);
  }

  function statsSpenn(par, v) {
    if (!v) return "ingen";
    const d = par === "og" || par === "fg" ? [3, 3] : [0, 1];
    return spenn(v[0], v[1], false, d) || "–";
  }

  function tegnHistorikk(ytre, hist, sid) {
    // Historikken ligger i et sammenslått kort, lukket når siden åpnes.
    const boks = h("div", { class: "detaljinnhold" });
    const sammendrag = h("span", { class: "tips sumtekst" });
    ytre.append(h("details", { class: "detaljkort histkort" }, h("summary", null, "Historikk", sammendrag), boks));
    if (!hist.har_overganger) {
      sammendrag.textContent = " · ingen overgangsfil for denne kilden";
      boks.append(h("p", { class: "tips" }, "Det finnes ingen overgangsfil for denne kilden."));
      return;
    }
    if (!hist.steg.length) {
      sammendrag.textContent = " · bare i én utgave";
      boks.append(h("p", { class: "tips" }, "Typen finnes bare i én utgave, så den har ingen historikk."));
      return;
    }
    const medEndring = hist.steg.filter((st) => !st.overganger.every((o) => o.type === "continues" && !(o.changes || []).length && !o.note)).length;
    sammendrag.textContent = " · " + (medEndring ? medEndring + " av " + hist.steg.length + " overganger med endringer" : "uendret i alle " + hist.steg.length + " overganger");

    // Steg der alt er uendret slås sammen til én linje.
    let uendret = [];
    const tomUendret = () => {
      if (!uendret.length) return;
      boks.append(h("div", { class: "uendrede" }, "Uendret " + uendret.map((s) => utgaveNavn(s.fra).split(" ")[1] + "–" + utgaveNavn(s.til).split(" ")[1]).join(", ")));
      uendret = [];
    };

    hist.steg.forEach((st) => {
      if (st.overganger.every((o) => o.type === "continues" && !(o.changes || []).length && !o.note)) {
        uendret.push(st);
        return;
      }
      tomUendret();
      const stegboks = h("div", { class: "steg" }, h("div", { class: "steg-hode" }, utgaveNavn(st.fra) + " → " + utgaveNavn(st.til)));
      st.overganger.forEach((o) => stegboks.append(tegnOvergang(o, sid)));
      boks.append(stegboks);
    });
    tomUendret();

    if (hist.se_ogsaa.length) {
      boks.append(h("p", { class: "tips", style: "font-size:13px" }, "Se også: ",
        hist.se_ogsaa.map((x, i) => [i ? ", " : "", typeLenke(x, sid), " (" + utgaveNavn(x.utgave) + ")"])));
    }
  }

  function tegnOvergang(o, sid) {
    const linje = h("div", { class: "linje" }, overgangMerke(o));
    if (o.scope) linje.append(h("span", { class: "type-merke t-skop" }, o.scope === "broader" ? "videre" : "smalere"));
    const side_ = (liste) => liste.flatMap((x, i) => (i ? [h("span", { class: "pil" }, "+"), typeLenke(x, sid)] : [typeLenke(x, sid)]));
    linje.append(...side_(o.fra));
    if (o.fra.length && o.til.length) linje.append(h("span", { class: "pil" }, "→"));
    linje.append(...side_(o.til));

    const div = h("div", { class: "overgang" }, linje);
    const punkter = h("ul");
    const d = o.details || {};

    if (d.code) punkter.append(h("li", null, "Kode: ", h("span", { class: "fra-til" }, h("del", null, d.code.from || "ingen"), " → ", h("ins", null, d.code.to || "ingen"))));
    if (d.name) punkter.append(h("li", null, "Navn: ", h("span", { class: "fra-til" }, h("del", null, d.name.from), " → ", h("ins", null, d.name.to))));
    if (d.stats) {
      Object.entries(d.stats).forEach(([par, v]) => {
        punkter.append(h("li", null, (PARAM[par] || par) + ": ", h("span", { class: "fra-til" }, h("del", null, statsSpenn(par, v.from)), " → ", h("ins", null, statsSpenn(par, v.to)))));
      });
    }
    if (d.text && d.text.length) {
      const li = h("li", null, "Tekst: ");
      d.text.forEach((t, i) => {
        if (i) li.append(", ");
        const navn = OltypeKort.OVERSKRIFT[t.key] || t.key;
        if (t.change === "added") li.append(navn + " lagt til");
        else if (t.change === "removed") li.append(navn + " fjernet");
        else {
          const p = Math.round((t.similarity || 0) * 100);
          const maal = h("span", { class: "likhet", title: p + " % likt" }, h("span"));
          maal.firstChild.style.width = p + "%";
          li.append(navn, maal, p + " % likt");
        }
      });
      punkter.append(li);
    }
    if (d.examples && ((d.examples.removed || []).length || (d.examples.added || []).length)) {
      const li = h("li", null, "Eksempler: ");
      (d.examples.removed || []).forEach((x) => li.append(h("span", { class: "fra-til" }, h("del", null, "− " + x)), " "));
      (d.examples.added || []).forEach((x) => li.append(h("span", { class: "fra-til" }, h("ins", null, "+ " + x)), " "));
      punkter.append(li);
    } else if ((o.changes || []).includes("examples")) {
      punkter.append(h("li", null, "Eksempellisten er endret (notater, bryggerier eller rekkefølge)."));
    }
    if (o.utskilt_fra) punkter.append(h("li", null, "Skilt ut fra ", o.utskilt_fra.map((x, i) => [i ? ", " : "", typeLenke(x, sid)])));
    if (o.tatt_inn_i) punkter.append(h("li", null, "Tatt inn i ", o.tatt_inn_i.map((x, i) => [i ? ", " : "", typeLenke(x, sid)])));
    if (o.naermest) punkter.append(h("li", null, "Mest lik: ", typeLenke(o.naermest, sid), ` (${Math.round((o.naermest.likhet || 0) * 100)} % lik tekst; bare et hint)`));
    if (punkter.childNodes.length) div.append(punkter);

    if (o.note) div.append(h("div", { class: "notat" }, o.note));
    if (o.basis) {   // uten statusfil finnes verken grunnlag, sikkerhet eller status
      const g = [GRUNNLAG[o.basis] || o.basis, "sikkerhet " + tall(o.confidence, [0, 2])];
      if (o.status) g.push(STATUS[o.status] || o.status);
      div.append(h("div", { class: "grunnlag" }, "Grunnlag: " + g.join(" · ")));
    }
    return div;
  }

  // ------------------------------------------------------------ øltyper (beer-styles.json)

  const olHref = (id) => "#/ol/" + encodeURIComponent(id);
  const famHref = (id) => "#/fam/" + encodeURIComponent(id);

  function datoTekst(iso) {
    const d = new Date(iso + "T12:00:00");
    return isNaN(d) ? iso : d.toLocaleDateString("nb-NO", { day: "numeric", month: "long", year: "numeric" });
  }

  function statusMerke(status) {
    if (!status) return null;   // uten statusfil vises ingen status
    return h("span", { class: "merke status-" + status, title: status === "approved" ? "Godkjent av eieren av dataene" : "Forslag, ikke gjennomgått ennå" }, OLSTATUS[status] || status);
  }

  function fitMerke(fit) {
    if (!fit || fit === "equivalent") return null;
    return h("span", { class: "merke fit", title: "Kildens type " + FIT_TEKST[fit] }, FIT[fit] || fit);
  }

  // «A», «A og B», «A, B og C»
  function ogListe(deler) {
    return deler.flatMap((x, i) => (i === 0 ? [x] : [i === deler.length - 1 ? " og " : ", ", x]));
  }

  function familieSti(kjede) {
    return kjede.map((f, i) => [i ? h("span", { class: "skille" }, "›") : null, h("a", { href: famHref(f.id) }, f.navn)]);
  }

  function kildeChip(l, sid) {
    const aar = l.utgave.split("-").pop();
    return h("a", { href: typeHref(l.id), class: "kildechip" + (l.id === sid ? " aktiv" : "") + (l.fit !== "equivalent" ? " ikke-lik" : ""),
      title: utgaveNavn(l.utgave) + ": " + [l.kode, l.navn].filter(Boolean).join(" ") + "\n" + "Kildens type " + FIT_TEKST[l.fit] + (l.support && l.support.grade ? " · " + GRAD[l.support.grade] : "") + (l.gjeldende === false ? "\nKilden har fjernet typen etter denne utgaven." : "") },
      l.kilde + " " + aar, h("small", null, [l.kode, l.navn].filter(Boolean).join(" ")), fitMerke(l.fit));
  }


  // Forhold til andre øltyper (relations i beer-styles.json), gruppert.
  function naboLinjer(o, medTyper, sid) {
    const grupper = new Map();
    (o.naboer || []).forEach((n) => { if (!grupper.has(n.forhold)) grupper.set(n.forhold, []); grupper.get(n.forhold).push(n); });
    const linjer = [];
    // I ramma på typesiden (medTyper) vises styrke bare som én rekke, også når den har to ledd.
    let rekke = o.styrkerekke || [];
    if (medTyper && !rekke.length && (grupper.has("sterkere") || grupper.has("svakere"))) {
      rekke = [...(grupper.get("svakere") || []), { id: o.id, navn: o.navn }, ...(grupper.get("sterkere") || [])];
    }
    if (rekke.length) {
      linjer.push(h("div", { class: "nabo-linje" }, h("span", { class: "tips" }, "Styrke: "),
        rekke.map((x, i) => [i ? h("span", { class: "pil" }, " → ") : null,
          x.id === o.id ? h("strong", null, x.navn) : h("a", { href: olHref(x.id) }, x.navn)])));
    }
    grupper.forEach((liste, forhold) => {
      if (medTyper && (forhold === "sterkere" || forhold === "svakere")) return;
      const etikett = (FORHOLD[forhold] || [forhold, forhold])[liste.length > 1 ? 1 : 0];
      linjer.push(h("div", { class: "nabo-linje" }, h("span", { class: "tips" }, etikett + ": "),
        liste.map((n, i) => [i ? ", " : "",
          h("a", { href: olHref(n.id), title: n.note || null }, n.navn),
          n.traits ? h("span", { class: "tips" }, " (" + [].concat(n.traits).join(", ") + ")") : null,
          n.status === "proposed" ? h("span", { class: "merke status-proposed", style: "margin-left:4px" }, "foreslått") : null])));
    });
    return linjer;
  }

  function tegnOlstilPanel(boks, d, sid) {
    if (!d.har_data) return;
    boks.hidden = false;
    if (d.kind === "catch_all" && (d.samler || []).length) {
      tegnSamler(boks, d, sid);
      return;
    }
    if (d.kind === "modifier" && (d.tillegg || []).length) {
      tegnTilleggPanel(boks, d, sid);
      return;
    }
    if (d.kind) {
      boks.append(h("div", { class: "olstil-linje tips" }, "Denne oppføringen er et " + (KIND[d.kind] || d.kind) + " og kobles ikke til øltyper på tvers av kildene."));
      return;
    }
    if (!d.olstiler.length) {
      boks.append(h("div", { class: "olstil-linje tips" },
        d.nyeste.length ? "Ingen øltype er koblet til denne typen." : "Typen er fjernet før nyeste utgave, og er ikke koblet til en øltype ennå."));
      return;
    }
    d.olstiler.forEach((o) => {
      const linje = h("div", { class: "olstil-linje" });
      const hode = h("div", { class: "olstil-hode" },
        d.olstiler.length > 1 || o.denne.fit !== "equivalent"
          ? h("span", { class: "tips" }, "Typen " + FIT_TEKST[o.denne.fit] + ":") : h("span", { class: "tips" }, "Øltype:"),
        h("a", { href: olHref(o.id), class: "olstil-navn" }, o.navn),
        o.primaer.length ? h("span", { class: "olstil-fam" }, "(Del av ", ogListe(o.primaer.map((f) => h("a", { href: famHref(f.id) }, f.navn))), ")") : null,
        o.opphav.length ? h("span", { class: "olstil-fam" }, "· ", familieSti(o.opphav)) : null,
        o.sekundaer.length ? h("span", { class: "olstil-fam" }, "· også ", o.sekundaer.map((k, i) => [i ? ", " : "", h("a", { href: famHref(k[k.length - 1].id) }, k[k.length - 1].navn)])) : null);
      linje.append(hode);
      const andre = o.lenker.filter((l) => l.id !== o.denne.via);
      const chips = h("div", { class: "kildechips" });
      if (andre.length) andre.forEach((l) => chips.append(kildeChip(l, sid)));
      else chips.append(h("span", { class: "tips" }, "Ingen andre kilder beskriver denne øltypen."));
      linje.append(chips);
      const naboer = naboLinjer(o, true, sid);
      if (naboer.length) linje.append(h("div", { class: "naboer" }, naboer));
      boks.append(linje);
    });
  }

  // Hva en samlekategori (catch_all) samler, fra catch-alls.json. Vises bare her, på siden til typen.
  function tegnSamler(boks, d, sid) {
    // Bygd som ramma for øltyper: overskrift med familier, brikker for øltypene, detaljer under en stiplet strek.
    d.samler.forEach((c) => {
      const linje = h("div", { class: "olstil-linje samler" });
      linje.append(h("div", { class: "olstil-hode" },
        h("span", { class: "tips" }, "Samlekategori:"),
        h("span", { class: "olstil-navn" }, c.apen ? "Åpen samlekategori" : "Samler øl fra flere øltyper"),
        c.familier.length ? h("span", { class: "olstil-fam" }, c.familier.map((k, i) => [i ? h("span", { class: "skille" }, "·") : null, familieSti(k)])) : null));
      if (c.apen) linje.append(h("div", { class: "tips", style: "font-size:13px;margin-top:2px" }, "Tar øl som ikke passer i noen annen type i kilden."));
      if (c.olstiler.length) {
        linje.append(h("div", { class: "kildechips" },
          h("span", { class: "tips", style: "font-size:13px;align-self:center" }, "Kilden nevner:"),
          c.olstiler.map((o) => h("a", { href: olHref(o.id), class: "kildechip olchip", title: o.primaer.length ? o.primaer.map((f) => f.navn).join(" › ") : null },
            h("small", null, o.navn), o.primaer.length ? " " + o.primaer[o.primaer.length - 1].navn : null))));
      }
      const sitater = (c.evidence || []).filter((e) => e.quote);
      const ekstra = [];
      sitater.forEach((e) => ekstra.push(h("div", { class: "samler-sitat" }, "«" + e.quote + "»")));
      if (c.merknad) ekstra.push(h("div", { class: "tips" }, c.merknad));
      (c.decisions || []).forEach((x) => ekstra.push(h("div", { class: "tips" }, x.date + ": " + x.text)));
      if (ekstra.length) linje.append(h("div", { class: "naboer samler-detaljer" }, ekstra));
      boks.append(linje);
    });
  }

  // «Navn»-delen i Detaljert informasjon: navnet på hvert språk datamodellen har
  const SPRAKNAVN = { nb: "Norsk", nn: "Nynorsk", sv: "Svensk", da: "Dansk", en: "Engelsk", de: "Tysk", fr: "Fransk", nl: "Nederlandsk", cs: "Tsjekkisk", fi: "Finsk", is: "Islandsk" };
  const NAVNEGRUNNLAG = {
    general: "alminnelig bruk (butikk, oppslagsverk, bryggeriforening)",
    brewery: "brukt av bryggerier som øltype",
    guideline: "bare i hjemmebryggernes retningslinje",
    pattern: "landsord + typeord som er i vanlig bruk",
    loan: "lånt uendret fra et annet språk",
    aligned: "tilpasset de andre språkene eller bestemt av eieren",
  };
  function navneDel(navnSprak, hva, grunnlag) {
    // Nb, sv og da vises alltid. Et språk som mangler, har samme navn som det engelske eller har ikke noe forslag.
    const REKKE = ["nb", "nn", "en", "sv", "da", "de"];
    const ns = navnSprak || {};
    const en = ns.en;
    const sprak = Object.keys(ns).filter((k) => ns[k]);
    ["nb", "sv", "da"].forEach((k) => { if (!sprak.includes(k) && en) sprak.push(k); });
    const navn = sprak.sort((a, b) => ((REKKE.indexOf(a) + 1) || 99) - ((REKKE.indexOf(b) + 1) || 99) || a.localeCompare(b));
    if (!navn.length) return [];
    const gr = grunnlag || {};
    const rader = navn.map((k) => {
      const eget = !!ns[k];
      const g = (gr[k] || {}).basis;
      return h("tr", null,
        h("td", { class: "tips" }, SPRAKNAVN[k] || k),
        h("td", eget ? null : { class: "tips" }, eget ? ns[k] : en + " (samme som engelsk)"),
        h("td", { class: "tips" }, g ? (NAVNEGRUNNLAG[g] || g) : ""));
    });
    return [h("h3", null, "Navn"),
      h("table", { class: "sammenhenger navnetabell" }, h("tbody", null, rader))];
  }

  async function visOlstil(bid) {
    settAktiv(aktivUtgave, null);
    vis(h("div", { class: "laster" }, "Laster …"));
    const o = await OltyperData.olstil(bid);
    document.title = o.navn + " – Øltyper";

    const fd = await hentFamilier();
    const kilder = fd.kilder;
    const meg = fd.olstiler.find((x) => x.id === bid) || {};
    const olInfo = (id) => fd.olstiler.find((x) => x.id === id) || {};

    // Felles skala for alkohol: kildenes typer her og øltypene i forholdene
    const rekkeIder = (o.styrkerekke || []).map((x) => x.id);
    const naboIder = (o.naboer || []).map((n) => n.id);
    const verdier = [];
    [...o.lenker, ...(o.samlere || [])].forEach((l) => { const a = (l.tall || {}).abv; if (a) verdier.push(...a.slice(0, 2)); });
    [bid, ...rekkeIder, ...naboIder].forEach((id) => { const a = olInfo(id).abv; if (a) verdier.push(...a); });
    const vv = verdier.filter((v) => v != null);
    const skalaMin = vv.length ? Math.max(0, Math.floor(Math.min(...vv))) : 0;
    const skalaMax = vv.length ? Math.ceil(Math.max(...vv)) : 10;
    const pst = (v) => Math.min(100, Math.max(0, ((v - skalaMin) / Math.max(1, skalaMax - skalaMin)) * 100));
    const abvCelle = (a, apen) => {
      if (!a || (a[0] == null && a[1] == null)) return h("td", { class: "fk-abv" });
      const fra = a[0] != null ? pst(a[0]) : 0, til = a[1] != null && !apen ? pst(a[1]) : 100;
      const tekst = a[0] == null ? "til " + tallTekst(a[1]) + " %" : a[1] == null || apen ? "fra " + tallTekst(a[0]) + " %" : tallTekst(a[0]) + "–" + tallTekst(a[1]) + " %";
      return h("td", { class: "fk-abv" }, h("div", { class: "fk-tall" }, tekst),
        h("div", { class: "fk-strek" }, h("i", { class: a[0] == null ? "apen-start" : a[1] == null || apen ? "apen-slutt" : null, style: `left:${fra}%;width:${Math.max(2, til - fra)}%` })));
    };
    const ebcTekst = (e) => (e[0] == null ? "til " + tallTekst(e[1]) : e[1] == null || e[2] ? "fra " + tallTekst(e[0]) : tallTekst(e[0]) + "–" + tallTekst(e[1]));
    const fargeCelle = (e, avledet) => h("td", { class: "ol-farge" }, e && (e[0] != null || e[1] != null)
      ? h("span", { title: (avledet ? "Avledet av kildens fargeord, " : "") + "EBC " + ebcTekst(e) }, fargeStripe(e[0], e[1]),
        h("span", { class: "fk-tall" }, (avledet ? "≈ " : "") + ebcTekst(e)))
      : null);

    const antKilder = kilder.filter((k) => o.lenker.some((l) => l.kilde === k && l.fit === "equivalent" && l.gjeldende !== false)).length;
    const fakta = [o.variant, `Egen type hos ${antKilder} av ${kilder.length} kilder`].filter(Boolean);
    if (meg.abv && meg.abv[0] != null && meg.abv[1] != null) fakta.push("typisk " + tallTekst(meg.abv[0]) + "–" + tallTekst(meg.abv[1]) + " %");
    const topp = h("div", { class: "innhold bred" },
      h("div", { class: "sti" }, h("a", { href: "#/" }, "Øltyper"), h("span", { class: "skille" }, "›"), h("a", { href: "#/fam" }, "Familier"),
        o.primaer.length ? [h("span", { class: "skille" }, "›"), familieSti(o.primaer)] : null),
      h("h1", null, o.navn, o.engelsk ? h("span", { class: "ol-engelsk", title: "Engelsk navn" }, o.engelsk) : null),
      h("div", { class: "under-tittel ol-fakta" }, fakta.join(" · "),
        meg.ebc && meg.ebc[0] != null ? h("span", { title: "Typisk farge, EBC " + tallTekst(meg.ebc[0]) + "–" + tallTekst(meg.ebc[1]) }, " · ", fargeStripe(meg.ebc[0], meg.ebc[1])) : null),
      h("div", { class: "kildechips hopprad" },
        o.opphav.length ? [h("span", { class: "tips" }, "Opphav"), h("span", { class: "kildechip" }, familieSti(o.opphav))] : null,
        o.sekundaer.length ? [h("span", { class: "tips", style: "margin-left:8px" }, "Også i"), o.sekundaer.map((k) => h("span", { class: "kildechip" }, familieSti(k)))] : null));

    // Hos kildene: én rad per kilde, også kildene som mangler typen
    const kropp = h("tbody");
    kilder.forEach((k) => {
      const her = o.lenker.filter((l) => l.kilde === k).sort((x, y) => (x.gjeldende === false) - (y.gjeldende === false));
      if (!her.length) {
        return; // kilder uten egen type står ikke her; samlekategoriene har sin egen tabell

      }
      her.forEach((l, i) => {
        const t = l.tall || {};
        const rad = h("tr", { class: "ol-rad" + (l.gjeldende === false ? " ol-eldre" : ""), onclick: (e) => { if (!e.target.closest("a")) location.hash = typeHref(l.id); } },
          i ? h("td", { class: "ol-kilde" }) : h("td", { class: "ol-kilde", title: utgaveNavn(fd.utgaver[k]) }, k),
          h("td", { class: "ol-type" },
            h("a", { href: typeHref(l.id), class: "ol-typenavn" }, l.kode ? h("span", { class: "kode" }, l.kode) : null, l.navn),
            fitMerke(l.fit),
            l.gjeldende === false ? h("span", { class: "tips", style: "font-size:12px" }, " til " + l.utgave.split("-").pop()) : null,
            l.fit !== "equivalent" || l.note || (l.stated || []).length
              ? h("div", { class: "tips ol-merknad" }, [l.fit !== "equivalent" ? "Kildens type " + FIT_TEKST[l.fit] + "." : null, l.note,
                ...(l.stated || []).map((st) => "«" + st.quote + "»")].filter(Boolean).join(" "))
              : null),
          abvCelle(t.abv, t.abv && t.abv[2]),
          h("td", { class: "ol-ibu fk-tall" }, t.ibu ? spenn(t.ibu[0], t.ibu[1], t.ibu[2], [0, 0]) : ""),
          fargeCelle(t.ebc, t.ebc && t.ebc[3]));
        kropp.append(rad);
      });
    });
    if (meg.abv || meg.ebc) {
      kropp.append(h("tr", { class: "ol-typisk" }, h("td", { class: "ol-kilde" }), h("td", null, "Typisk", h("div", { class: "tips ol-merknad" }, "Median av typene som beskriver akkurat denne øltypen")),
        abvCelle(meg.abv), h("td"), fargeCelle(meg.ebc)));
    }
    const kildetabell = h("div", { class: "tabellramme" }, h("table", { class: "famkart oltabell" },
      h("thead", null, h("tr", null, h("th", { class: "ol-kilde" }, "Kilde"), h("th", { class: "ol-type" }, "Type"),
        h("th", { class: "fk-abv" }, "Alkohol ", h("span", { class: "fk-skala" }, skalaMin + "–" + skalaMax + " %")),
        h("th", { class: "ol-ibu" }, "IBU"), h("th", { class: "ol-farge" }, "Farge (EBC)"))),
      kropp));

    const deler = [h("h2", { class: "del", style: "margin-top:4px" }, "Hos kildene"), kildetabell];
    // Samlekategorier: kildenes typer som samler flere øl og nevner denne øltypen ved navn
    const saml = (o.samlere || []).slice().sort((x, y) => kilder.indexOf(x.kilde) - kilder.indexOf(y.kilde));
    if (saml.length) {
      deler.push(h("h2", { class: "del" }, "Inngår i samlekategorier"),
        h("p", { class: "tips", style: "font-size:13px;margin:-4px 0 8px" }, "Kildenes typer som samler flere øl uten egen type, og som nevner denne øltypen."),
        h("div", { class: "tabellramme" }, h("table", { class: "famkart oltabell" },
          h("thead", null, h("tr", null, h("th", { class: "ol-kilde" }, "Kilde"), h("th", { class: "ol-type" }, "Samlekategori"),
            h("th", { class: "fk-abv" }, "Alkohol ", h("span", { class: "fk-skala" }, skalaMin + "–" + skalaMax + " %")),
            h("th", { class: "ol-ibu" }, "IBU"), h("th", { class: "ol-farge" }, "Farge (EBC)"))),
          h("tbody", null, saml.map((c) => {
            const t = c.tall || {};
            const egen = o.lenker.some((l) => l.kilde === c.kilde && l.gjeldende !== false);
            return h("tr", { class: "ol-rad" + (c.gjeldende === false ? " ol-eldre" : ""), onclick: (e) => { if (!e.target.closest("a")) location.hash = typeHref(c.id); } },
              h("td", { class: "ol-kilde", title: utgaveNavn(fd.utgaver[c.kilde]) }, c.kilde),
              h("td", { class: "ol-type" },
                h("a", { href: typeHref(c.id), class: "ol-typenavn" }, c.kode || samlerKode(c) ? h("span", { class: "kode" }, c.kode || samlerKode(c)) : null, c.navn),
                h("span", { class: "merke kind-catch_all", style: "margin-left:6px" }, "samletype"),
                c.gjeldende === false ? h("span", { class: "tips", style: "font-size:12px" }, " til " + c.utgave.split("-").pop()) : null,
                egen ? h("div", { class: "tips ol-merknad" }, c.kilde + " har også en egen type for øltypen.") : null),
              abvCelle(t.abv, t.abv && t.abv[2]),
              h("td", { class: "ol-ibu fk-tall" }, t.ibu ? spenn(t.ibu[0], t.ibu[1], t.ibu[2], [0, 0]) : ""),
              fargeCelle(t.ebc, t.ebc && t.ebc[3]));
          })))));
    }

    // Forhold til andre øltyper: styrkerekka først, så de andre forholdene
    const forholdRader = [];
    const leggTil = (etikett, id, navn, ekstra, denne) => {
      const x = olInfo(id);
      forholdRader.push(h("tr", { class: denne ? "ol-denne" : "ol-rad", onclick: denne ? null : (e) => { if (!e.target.closest("a")) location.hash = olHref(id); } },
        h("td", { class: "ol-kilde" }, etikett),
        h("td", { class: "ol-type" }, denne ? h("strong", null, navn) : h("a", { href: olHref(id) }, navn), ekstra),
        abvCelle(x.abv), fargeCelle(x.ebc)));
    };
    let rekke = o.styrkerekke || [];
    if (!rekke.length) {
      const sv = (o.naboer || []).filter((n) => n.forhold === "svakere"), st = (o.naboer || []).filter((n) => n.forhold === "sterkere");
      if (sv.length || st.length) rekke = [...sv, { id: bid, navn: o.navn }, ...st];
    }
    const megI = rekke.findIndex((x) => x.id === bid);
    rekke.forEach((x, i) => leggTil(i < megI ? "Svakere" : i > megI ? "Sterkere" : "Denne", x.id, x.navn, null, x.id === bid));
    const grupperF = new Map();
    (o.naboer || []).filter((n) => n.forhold !== "sterkere" && n.forhold !== "svakere")
      .forEach((n) => { if (!grupperF.has(n.forhold)) grupperF.set(n.forhold, []); grupperF.get(n.forhold).push(n); });
    grupperF.forEach((liste, forhold) => {
      const etikett = (FORHOLD[forhold] || [forhold, forhold])[0];
      liste.forEach((n) => leggTil(etikett, n.id, n.navn, [
        n.traits ? h("span", { class: "tips" }, " (" + [].concat(n.traits).join(", ") + ")") : null,
        n.status === "proposed" ? h("span", { class: "merke status-proposed", style: "margin-left:6px" }, "foreslått") : null]));
    });
    if (forholdRader.length) {
      deler.push(h("h2", { class: "del" }, "Forhold til andre øltyper"),
        h("div", { class: "tabellramme" }, h("table", { class: "famkart oltabell" },
          h("thead", null, h("tr", null, h("th", { class: "ol-kilde" }, "Forhold"), h("th", { class: "ol-type" }, "Øltype"),
            h("th", { class: "fk-abv" }, "Alkohol ", h("span", { class: "fk-skala" }, skalaMin + "–" + skalaMax + " %")), h("th", { class: "ol-farge" }, "Farge (EBC)"))),
          h("tbody", null, forholdRader))));
      const sitater = (o.naboer || []).flatMap((n) => (n.evidence || []).filter((e) => e.quote).map((e) => ({ n, e })));
      if (sitater.length) {
        deler.push(h("details", { class: "ol-sitater" }, h("summary", null, "Hva kildene sier om forholdene (" + sitater.length + ")"),
          h("ul", { class: "enkel" }, sitater.map(({ n, e }) => h("li", { class: "tips", style: "font-size:13px" },
            h("span", { class: "ol-sitat-hvem" }, n.navn + ": "), "«" + e.quote + "» ", e.source_style ? h("a", { href: typeHref(e.source_style) }, e.source_style) : null)))));
      }
    }
    // Detaljert informasjon: navn på ulike språk, status, hvor godt kildene støtter koblingene, og avgjørelsene
    const detaljer = [];
    detaljer.push(...navneDel(o.navn_sprak, "Øltypen", o.navn_grunnlag));
    {
      const godkjent = o.status === "approved";
      const statusDel = [h("h3", null, "Status"),
        h("p", { style: "margin:0 0 6px;font-size:14px" }, statusMerke(o.status || "proposed"), " ",
          godkjent
            ? "Øltypen og koblingene er gjennomgått og godkjent" + (o.approved && o.approved.date ? " " + datoTekst(o.approved.date) : "") + "."
            : "Øltypen er foreslått og ikke gjennomgått ennå.")];
      const godkjente = (o.approved && o.approved.links) || [];
      if (godkjent && godkjente.length) {
        const nye = o.lenker.filter((l) => !godkjente.includes(l.id));
        if (nye.length) statusDel.push(h("p", { class: "tips", style: "font-size:13px;margin:0" }, "Lagt til etter godkjenningen, ikke gjennomgått: ",
          nye.map((l, i) => [i ? ", " : "", h("a", { href: typeHref(l.id) }, utgaveNavn(l.utgave) + " " + [l.kode, l.navn].filter(Boolean).join(" "))])));
        const borte = godkjente.filter((id) => !o.lenker.some((l) => l.id === id));
        if (borte.length) statusDel.push(h("p", { class: "tips", style: "font-size:13px;margin:0" }, "Godkjent, men ikke lenger koblet: " + borte.join(", ")));
      }
      detaljer.push(...statusDel);
    }
    const medStotte = o.lenker.filter((l) => l.support);
    if (medStotte.length) {
      detaljer.push(h("h3", null, "Sammenhenger"),
        h("p", { class: "tips", style: "font-size:13px;margin:0 0 8px" }, "Hvor godt hver kildes type passer med de andre kildenes typer for samme øltype: samlet grad, overlapp i tall, likhet i navn og eksempeløl som står hos flere kilder."),
        h("table", { class: "sammenhenger" },
          h("thead", null, h("tr", null, h("th", null, "Kildens type"), h("th", null, "Grad"), h("th", null, "Tall"), h("th", null, "Navn"), h("th", null, "Felles eksempeløl"))),
          h("tbody", null, medStotte.map((l) => {
            const st = l.support;
            return h("tr", null,
              h("td", null, h("a", { href: typeHref(l.id) }, utgaveNavn(l.utgave) + " " + [l.kode, l.navn].filter(Boolean).join(" "))),
              h("td", null, GRAD[st.grade] || st.grade || "–"),
              h("td", { class: "tall" }, st.numbers != null ? tall(st.numbers, [2, 2]) : "–"),
              h("td", { class: "tall" }, st.name != null ? tall(st.name, [2, 2]) : "–"),
              h("td", null, (st.shared_examples || []).join(", ") || "–"));
          }))));
    }
    if (o.decisions.length) {
      detaljer.push(h("h3", null, "Avgjørelser"),
        h("ul", { class: "enkel" }, o.decisions.map((x) => h("li", null, h("span", { class: "tips" }, x.date + ": "), x.text))));
    }
    const kortknapp = h("button", { class: "knapp", type: "button" }, "Vis alle kortene");
    const kortboks = h("div", { class: "alle-kort" });
    kortknapp.addEventListener("click", async () => {
      kortknapp.disabled = true;
      for (const l of o.lenker) {
        const u = await hentUtgave(l.utgave);
        if (!location.hash.startsWith(olHref(bid))) return;
        kortboks.append(OltypeKort.lag(u, l.id));
      }
      kortknapp.remove();
    });
    deler.push(h("div", { class: "knapperad ikke-utskrift", style: "margin:24px 0 14px" }, kortknapp));
    if (detaljer.length) deler.push(h("details", { class: "detaljkort" }, h("summary", null, "Detaljert informasjon"), h("div", { class: "detaljinnhold" }, detaljer)));
    vis(topp, h("div", { class: "innhold bred" }, deler), kortboks);
    window.scrollTo(0, 0);
  }

  let familieData = null;
  async function hentFamilier() {
    if (!familieData) familieData = await OltyperData.familier();
    return familieData;
  }

  // Alle familier som ligger i fid (også fid selv).
  function underfamilier(fam, fid) {
    const ut = new Set([fid]);
    let endret = true;
    while (endret) {
      endret = false;
      fam.forEach((f) => {
        if (!ut.has(f.id) && (f.part_of || []).some((p) => ut.has(p))) { ut.add(f.id); endret = true; }
      });
    }
    return ut;
  }

  // fid og familiene den ligger i, ytterst først.
  function familieKjedeIder(fam, fid) {
    const ut = [];
    let x = fam.find((f) => f.id === fid);
    while (x && !ut.includes(x.id)) {
      ut.unshift(x.id);
      x = (x.part_of || []).length ? fam.find((f) => f.id === x.part_of[0]) : null;
    }
    return ut;
  }

  const erOpphav = (f) => f.defined_by === "origin";

  // Øltypene i familien (med underfamilier): primær (eller opphav) og «også» (sekundær).
  function medlemmer(d, fid) {
    const alle = underfamilier(d.familier, fid);
    const f = d.familier.find((x) => x.id === fid);
    if (erOpphav(f)) return { primaer: d.olstiler.filter((m) => alle.has(m.opphav)), ogsaa: [] };
    const primaer = d.olstiler.filter((m) => alle.has(m.primaer));
    const ogsaa = d.olstiler.filter((m) => !alle.has(m.primaer) && m.sekundaer.some((x) => alle.has(x)));
    return { primaer, ogsaa };
  }

  // Familieoversikten: én rad per familie med antall øltyper, styrke, farger og hvor mye hver kilde dekker.
  // Underfamiliene ligger under en pil og foldes ut ved klikk.
  async function visFamilier() {
    settAktiv(null, null, "");
    document.title = "Familier – Øltyper";
    const d = await hentFamilier();
    const kilder = d.kilder;
    const lo = d.olstiler.map((m) => m.abv && m.abv[0]).filter((v) => v != null);
    const hi = d.olstiler.map((m) => m.abv && m.abv[1]).filter((v) => v != null);
    const skalaMin = Math.max(0, Math.floor(Math.min(...lo)));
    const skalaMax = Math.min(16, Math.ceil(Math.max(...hi)));
    const pst = (v) => Math.min(100, Math.max(0, ((v - skalaMin) / Math.max(1, skalaMax - skalaMin)) * 100));
    let apne = {};
    try { apne = JSON.parse(localStorage.getItem("famApne") || "{}"); } catch (e) { /* ingen */ }
    const lagre = () => { try { localStorage.setItem("famApne", JSON.stringify(apne)); } catch (e) { /* ikke lagret */ } };

    function rader(opphav, pid, dybde, forelderRad) {
      return d.familier
        .filter((f) => erOpphav(f) === opphav && (pid ? (f.part_of || []).includes(pid) : !(f.part_of || []).length))
        .flatMap((f) => {
          const m = medlemmer(d, f.id);
          const barn = d.familier.filter((y) => (y.part_of || []).includes(f.id));
          // Styrke: hver øltypes spenn som en svak strek oppå hverandre
          const strek = h("div", { class: "fk-strek fo-strek" });
          const spenn = m.primaer.filter((x) => x.abv && x.abv[0] != null && x.abv[1] != null);
          spenn.forEach((x) => strek.append(h("i", { style: `left:${pst(x.abv[0])}%;width:${Math.max(1.5, pst(x.abv[1]) - pst(x.abv[0]))}%` })));
          const abvTekst = spenn.length ? tallTekst(Math.min(...spenn.map((x) => x.abv[0]))) + "–" + tallTekst(Math.max(...spenn.map((x) => x.abv[1]))) + " %" : "";
          // Farge: én bit per øltype, fra lysest til mørkest
          const farger = m.primaer.filter((x) => x.ebc && x.ebc[0] != null && x.ebc[1] != null)
            .map((x) => (x.ebc[0] + x.ebc[1]) / 2).sort((x, y) => x - y);
          const vifte = h("span", { class: "fo-farger", title: farger.length ? "Typisk farge for hver øltype, lysest til mørkest" : null });
          farger.forEach((e) => { const sp = h("span"); sp.style.background = OltypeKort.srmFarge(e); vifte.append(sp); });
          const rad = h("tr", { class: "fo-rad" + (dybde ? " fo-under" : ""), "data-dybde": dybde },
            h("td", { class: "fk-navn", style: `padding-left:${10 + dybde * 20}px` },
              barn.length
                ? h("button", { class: "fo-pil" + (apne[f.id] ? " apen" : ""), type: "button", "aria-expanded": String(!!apne[f.id]), "aria-label": "Vis underfamiliene til " + f.name, title: barn.length + " underfamilier" })
                : h("span", { class: "fo-pil-tom" }),
              h("a", { href: famHref(f.id) }, f.name),
              barn.length ? h("span", { class: "fo-barn" }, barn.length) : null),
            h("td", { class: "fo-antall" }, String(m.primaer.length), m.ogsaa.length ? h("small", { title: m.ogsaa.length + " øltyper hører også til familien" }, " +" + m.ogsaa.length) : null),
            h("td", { class: "fk-abv" }, h("div", { class: "fk-tall" }, abvTekst), strek),
            h("td", { class: "fo-fargecelle" }, vifte),
            kilder.map((k) => {
              const n = m.primaer.filter((x) => prikkFor(x.typer[k] || []) === "lik").length;
              const delvis = m.primaer.filter((x) => prikkFor(x.typer[k] || []) === "vid" || prikkFor(x.typer[k] || []) === "over").length;
              const andel = m.primaer.length ? n / m.primaer.length : 0;
              return h("td", { class: "fo-dekning", title: `${k}: egen type for ${n} av ${m.primaer.length} øltyper` + (delvis ? `, og en videre, smalere eller overlappende type for ${delvis}` : "") },
                n || delvis ? h("span", { class: "fo-celle" + (andel >= 0.55 ? " mork" : ""), style: `--andel:${Math.round(andel * 100)}%` }, n ? String(n) : h("span", { class: "fk-prikk fk-vid" })) : null);
            }));
          const under = barn.length ? rader(opphav, f.id, dybde + 1, rad) : [];
          const skjul = (liste, skjult) => liste.forEach((r) => { r.hidden = skjult; });
          if (barn.length) {
            const knapp = rad.querySelector(".fo-pil");
            const settApen = (ja) => {
              apne[f.id] = ja;
              knapp.classList.toggle("apen", ja);
              knapp.setAttribute("aria-expanded", String(ja));
              // Lukker vi, skjules alle under; åpner vi, vises direkte barn og de som selv er åpne.
              if (!ja) skjul(under, true);
              else under.forEach((r) => { r.hidden = !r._synlig(); });
            };
            knapp.addEventListener("click", () => { settApen(!apne[f.id]); lagre(); });
            rad._settApen = settApen;
          }
          rad._synlig = () => !forelderRad || (apne[forelderRad._fid] && forelderRad._synlig());
          rad._fid = f.id;
          return [rad, ...under];
        });
    }
    function tabell(opphav, forste) {
      const alle = rader(opphav, null, 0, null);
      alle.forEach((r) => { r.hidden = !r._synlig(); });
      const t = h("table", { class: "famkart fo-tabell" },
        h("thead", null, h("tr", null,
          h("th", { class: "fk-navn" }, forste),
          h("th", { class: "fo-antall", title: "Øltyper i familien (+ som også hører hit)" }, "Øltyper"),
          h("th", { class: "fk-abv" }, "Alkohol ", h("span", { class: "fk-skala" }, skalaMin + "–" + skalaMax + " %")),
          h("th", { class: "fo-fargecelle" }, "Farger"),
          kilder.map((k) => h("th", { class: "fk-kilde", title: utgaveNavn(d.utgaver[k]) }, k)))),
        h("tbody", null, alle));
      const kontroll = h("div", { class: "fo-kontroll" },
        h("button", { class: "lenkeknapp", type: "button", onclick: () => { alle.forEach((r) => { if (r._settApen) r._settApen(true); }); alle.forEach((r) => { r.hidden = !r._synlig(); }); lagre(); } }, "Vis alle underfamilier"),
        h("button", { class: "lenkeknapp", type: "button", onclick: () => { alle.forEach((r) => { if (r._settApen) r._settApen(false); }); lagre(); } }, "Skjul alle"));
      return [kontroll, h("div", { class: "tabellramme" }, t)];
    }
    const antOpphav = d.familier.filter(erOpphav).length;
    vis(h("div", { class: "innhold bred" },
      h("div", { class: "sti" }, h("a", { href: "#/" }, "Øltyper"), h("span", { class: "skille" }, "›"), h("span", null, "Familier")),
      h("h1", null, "Familier"),
      h("div", { class: "under-tittel" }, `${d.olstiler.length} øltyper i ${d.familier.length - antOpphav} familier og ${antOpphav} opphav. En øltype er ett slag øl, uansett hvor mange kilder som beskriver den.`),
      h("h2", { class: "del" }, "Etter karakter, ingrediens og framstilling"),
      tabell(false, "Familie"),
      h("h2", { class: "del" }, "Opphav"),
      tabell(true, "Opphav"),
      h("div", { class: "fk-forklaring" },
        h("span", null, "Tallet under hver kilde er hvor mange av familiens øltyper kilden har en egen type for; jo mørkere, jo større andel."),
        h("span", null, h("span", { class: "fk-prikk fk-vid" }), " bare videre, smalere eller overlappende typer."),
        h("span", null, "Alkoholstrekene viser hver øltypes typiske spenn oppå hverandre."))));
    window.scrollTo(0, 0);
  }

  // Tabell: én rad per øltype, én kolonne per kilde.
  function famTabell(d, grupper, href = olHref, forste = "Øltype") {
    const kilder = d.kilder;
    const tabell = h("table", { class: "famtabell" },
      h("thead", null, h("tr", null, h("th", null, forste), kilder.map((k) => h("th", { title: utgaveNavn(d.utgaver[k]) }, k + " " + d.utgaver[k].split("-").pop())))));
    const kropp = h("tbody");
    grupper.forEach(([tittel, liste, merknad]) => {
      if (!liste.length) return;
      if (tittel) kropp.append(h("tr", { class: "gruppe" }, h("td", { colspan: kilder.length + 1 }, tittel)));
      liste.forEach((m) => {
        kropp.append(h("tr", null,
          h("td", { class: "olcelle" }, h("a", { href: href(m.id) }, m.navn),
            m.variant || (merknad && merknad(m)) ? h("div", { class: "tips" }, [m.variant, merknad && merknad(m)].filter(Boolean).join(" · ")) : null),
          kilder.map((k) => h("td", null, (m.typer[k] || []).map((t) =>
            h("a", { href: typeHref(t.id), class: "famtype" + (t.fit !== "equivalent" ? " ikke-lik" : ""),
              title: [t.kode, t.navn].filter(Boolean).join(" ") + (t.fit !== "equivalent" ? " – kildens type " + FIT_TEKST[t.fit] : "") },
              t.kode ? h("span", { class: "kode" }, t.kode) : null, t.navn, fitMerke(t.fit),
              t.gjeldende === false ? h("small", { title: "Kilden har fjernet typen. Den ble sist beskrevet i " + utgaveNavn(t.utgave) + "." }, " (til " + t.utgave.split("-").pop() + ")") : null))))));
      });
    });
    tabell.append(kropp);
    return h("div", { class: "tabellramme" }, tabell);
  }

  // Dekningskart: én rad per øltype med typisk styrke og farge, og en prikk per kilde.
  // Klikk på raden viser kildenes typer under den.
  const KART_PRIKK = {
    lik: "Kilden har en egen type for øltypen",
    vid: "Kildens type er videre eller smalere enn øltypen",
    over: "Kildens type overlapper øltypen",
    borte: "Kilden hadde en type for øltypen i en eldre utgave",
  };
  function prikkFor(typer) {
    const naa = typer.filter((t) => t.gjeldende !== false);
    if (naa.some((t) => t.fit === "equivalent")) return "lik";
    if (naa.some((t) => t.fit === "broader" || t.fit === "narrower")) return "vid";
    if (naa.length) return "over";
    return typer.length ? "borte" : null;
  }
  const tallTekst = (v) => (v == null ? "?" : String(Math.round(v * 10) / 10).replace(".", ","));
  function famKart(d, grupper, href = olHref) {
    const kilder = d.kilder;
    const alle = grupper.flatMap((g) => g[1]);
    const lo = alle.map((m) => m.abv && m.abv[0]).filter((v) => v != null);
    const hi = alle.map((m) => m.abv && m.abv[1]).filter((v) => v != null);
    const skalaMin = lo.length ? Math.max(0, Math.floor(Math.min(...lo))) : 0;
    const skalaMax = hi.length ? Math.ceil(Math.max(...hi)) : 10;
    const pst = (v) => ((v - skalaMin) / Math.max(1, skalaMax - skalaMin)) * 100;
    const tabell = h("table", { class: "famkart" },
      h("thead", null, h("tr", null, h("th", { class: "fk-navn" }, "Øltype"),
        h("th", { class: "fk-abv" }, "Alkohol ", h("span", { class: "fk-skala" }, skalaMin + "–" + skalaMax + " %")),
        h("th", { class: "fk-farge" }, "Farge"),
        kilder.map((k) => h("th", { class: "fk-kilde", title: utgaveNavn(d.utgaver[k]) }, k)))));
    const kropp = h("tbody");
    const ant = kilder.length + 3;
    grupper.forEach(([tittel, liste, merknad, anker]) => {
      if (!liste.length) return;
      if (tittel) kropp.append(h("tr", { class: "gruppe", id: anker || null }, h("td", { colspan: ant }, tittel)));
      liste.forEach((m) => {
        const abv = m.abv;
        const strek = h("div", { class: "fk-strek" });
        if (abv && (abv[0] != null || abv[1] != null)) {
          const fra = abv[0] != null ? pst(abv[0]) : 0, til = abv[1] != null ? pst(abv[1]) : 100;
          strek.append(h("i", { class: abv[0] == null ? "apen-start" : abv[1] == null ? "apen-slutt" : null, style: `left:${fra}%;width:${Math.max(2, til - fra)}%` }));
        }
        const abvTekst = !abv ? null : abv[0] == null ? "til " + tallTekst(abv[1]) + " %" : abv[1] == null ? "fra " + tallTekst(abv[0]) + " %" : tallTekst(abv[0]) + "–" + tallTekst(abv[1]) + " %";
        const ebc = m.ebc;
        const rad = h("tr", { class: "fk-rad", tabindex: "0", "aria-expanded": "false", title: "Vis typene hos kildene" },
          h("td", { class: "fk-navn" }, h("span", { class: "fk-pil", "aria-hidden": "true" }), h("a", { href: href(m.id), onclick: (e) => e.stopPropagation() }, m.navn),
            m.variant || (merknad && merknad(m)) ? h("div", { class: "tips" }, [m.variant, merknad && merknad(m)].filter(Boolean).join(" · ")) : null),
          h("td", { class: "fk-abv" }, abvTekst ? h("div", { class: "fk-tall" }, abvTekst) : null, strek),
          h("td", { class: "fk-farge" }, ebc && (ebc[0] != null || ebc[1] != null)
            ? h("span", { title: "Typisk farge: " + tallTekst(ebc[0]) + "–" + tallTekst(ebc[1]) + " EBC" }, fargeStripe(ebc[0], ebc[1])) : null),
          kilder.map((k) => {
            const p = prikkFor(m.typer[k] || []);
            const navn = (m.typer[k] || []).map((t) => [t.kode, t.navn].filter(Boolean).join(" ")).join(", ");
            return h("td", { class: "fk-kilde" }, p ? h("span", { class: "fk-prikk fk-" + p, title: k + ": " + navn + " – " + KART_PRIKK[p].toLowerCase() }) : null);
          }));
        const detalj = h("tr", { class: "fk-detalj", hidden: true }, h("td", { colspan: ant },
          h("div", { class: "fk-typer" }, kilder.filter((k) => (m.typer[k] || []).length).map((k) => h("div", { class: "fk-kildetyper" },
            h("span", { class: "sk-kilde" }, k),
            (m.typer[k] || []).map((t) => h("a", { href: typeHref(t.id), class: "famtype" + (t.fit !== "equivalent" ? " ikke-lik" : ""),
              title: [t.kode, t.navn].filter(Boolean).join(" ") + (t.fit !== "equivalent" ? " – kildens type " + FIT_TEKST[t.fit] : "") },
              t.kode ? h("span", { class: "kode" }, t.kode) : null, t.navn, fitMerke(t.fit),
              t.gjeldende === false ? h("small", null, " (til " + t.utgave.split("-").pop() + ")") : null)))),
            kilder.every((k) => !(m.typer[k] || []).length) ? h("span", { class: "tips" }, "Ingen kilde beskriver øltypen ennå.") : null)));
        const veksle = () => {
          detalj.hidden = !detalj.hidden;
          rad.classList.toggle("apen", !detalj.hidden);
          rad.setAttribute("aria-expanded", String(!detalj.hidden));
        };
        rad.addEventListener("click", veksle);
        rad.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); veksle(); } });
        kropp.append(rad, detalj);
      });
    });
    tabell.append(kropp);
    return h("div", { class: "tabellramme" }, tabell);
  }
  const kartForklaring = () => h("div", { class: "fk-forklaring" },
    ["lik", "vid", "over", "borte"].map((p) => h("span", null, h("span", { class: "fk-prikk fk-" + p }), " " +
      { lik: "egen type", vid: "videre eller smalere type", over: "overlapper", borte: "bare i eldre utgave" }[p])),
    h("span", null, "Klikk en rad for typene hos kildene."));

  async function visFamilie(fid) {
    const d = await hentFamilier();
    const f = d.familier.find((x) => x.id === fid);
    settAktiv(null, null, fid);
    if (!f) return feil(new Error("Ukjent familie " + fid));
    document.title = f.name + " – Øltyper";
    const navn = (id) => (d.familier.find((y) => y.id === id) || { name: id }).name;
    const kjede = familieKjedeIder(d.familier, fid).slice(0, -1);
    const under = d.familier.filter((y) => (y.part_of || []).includes(fid));
    const m = medlemmer(d, fid);

    // Grupper medlemmene etter hvilken direkte underfamilie de hører til.
    const nokkel = erOpphav(f) ? "opphav" : "primaer";
    const grupper = [];
    const direkte = m.primaer.filter((x) => x[nokkel] === fid);
    grupper.push([under.length && direkte.length ? f.name : null, direkte, null]);
    under.forEach((u) => {
      const alle = underfamilier(d.familier, u.id);
      grupper.push([h("a", { href: famHref(u.id) }, u.name), m.primaer.filter((x) => alle.has(x[nokkel])),
        (x) => (x[nokkel] !== u.id ? navn(x[nokkel]) : null), "g-" + u.id]);
    });
    if (m.ogsaa.length) grupper.push(["Hører også til familien", m.ogsaa, (x) => "først og fremst " + navn(x.primaer), "g-ogsaa"]);

    const deler = [];
    const etter = [];
    const hopp = (id) => (e) => { e.preventDefault(); const el = document.getElementById(id); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); };
    if (under.length || m.ogsaa.length) {
      deler.push(h("div", { class: "kildechips hopprad" }, h("span", { class: "tips" }, "Hopp til"),
        under.map((u) => h("a", { href: famHref(u.id), class: "kildechip", onclick: hopp("g-" + u.id), title: "Gå til " + u.name + " i tabellen" },
          u.name, h("small", null, " " + medlemmer(d, u.id).primaer.length))),
        m.ogsaa.length ? h("a", { href: "#", class: "kildechip", onclick: hopp("g-ogsaa") }, "Hører også hit", h("small", null, " " + m.ogsaa.length)) : null));
    }
    if (!erOpphav(f)) {
      // Samlekategoriene som fanger opp familien: de som henter fra familien selv, en familie den ligger i, eller en under den.
      try {
        const sd = await hentSamlere();
        const naer = new Set([...familieKjedeIder(d.familier, fid), ...underfamilier(d.familier, fid)]);
        // En samlekategori fra en familie lenger opp tas bare med hvis den ikke nevner øltyper, eller nevner en herfra.
        const under = underfamilier(d.familier, fid);
        const egne = new Set(d.olstiler.filter((x) => under.has(x.primaer) || x.sekundaer.some((y) => under.has(y))).map((x) => x.id));
        const treff = sd.samlere.filter((c) => {
          if (c.gjeldende === false || c.apen) return false;
          if (c.familier.some((x) => under.has(x.id))) return true;
          if (!c.familier.some((x) => naer.has(x.id))) return false;
          return !c.olstiler.length || c.olstiler.some((o) => egne.has(o.id));
        });
        const kilder = sd.rutenett.kilder;
        const linje = h("div", { class: "samlerlinje" });
        if (!treff.length) linje.append(h("span", { class: "tips" }, "Ingen kilde har en samlekategori for denne familien."));
        kilder.forEach((k) => {
          const her = treff.filter((c) => c.kilde === k);
          if (her.length) linje.append(h("span", { class: "samlerkilde" }, h("span", { class: "sk-kilde" }, k), her.map((c) => samlerChip(c))));
        });
        const uten = kilder.filter((k) => !treff.some((c) => c.kilde === k));
        if (treff.length && uten.length) linje.append(h("span", { class: "tips", style: "font-size:12.5px" }, "Ingen hos " + ogListe(uten).join("") + "."));
        linje.append(h("a", { href: "#/saml", style: "font-size:12.5px" }, "Alle samlekategorier"));
        etter.push(h("div", { class: "infoboks" }, h("div", { class: "infotittel" }, "Uten egen type hos kilden"), linje));
      } catch (e) { /* uten samlekategorier vises ingenting */ }
    }
    if (m.primaer.length || m.ogsaa.length) {
      let navnevisning = false;
      try { navnevisning = localStorage.getItem("famVisning") === "navn"; } catch (e) { /* standard */ }
      const flate = h("div");
      const knapp = h("button", { class: "knapp liten", type: "button" });
      const tegn = () => {
        knapp.textContent = navnevisning ? "Vis som oversikt" : "Vis navn for alle";
        knapp.title = navnevisning ? "Prikker for hver kilde, med styrke og farge" : "Hele tabellen med kildenes koder og navn";
        flate.replaceChildren(...(navnevisning
          ? [famTabell(d, grupper.map((g) => g.slice(0, 3))), h("p", { class: "tips", style: "font-size:12.5px" }, "Stiplet ramme: kildens type beskriver ikke akkurat denne øltypen (videre, smalere eller overlapper).")]
          : [famKart(d, grupper), kartForklaring()]));
      };
      knapp.addEventListener("click", () => {
        navnevisning = !navnevisning;
        try { localStorage.setItem("famVisning", navnevisning ? "navn" : "kart"); } catch (e) { /* ikke lagret */ }
        tegn();
      });
      tegn();
      const forste = deler.find((x) => x.classList && x.classList.contains("hopprad"));
      if (forste) forste.append(h("span", { class: "hoppknapp" }, knapp));
      else deler.push(h("div", { class: "hopprad" }, h("span", { class: "hoppknapp" }, knapp)));
      deler.push(flate);
    } else deler.push(h("p", { class: "tips" }, "Ingen øltyper ennå."));
    if ((f.source_groups || []).length) {
      etter.push(h("div", { class: "infoboks" }, h("div", { class: "infotittel" }, "Samme gruppe hos kildene"),
        h("ul", { class: "enkel" }, f.source_groups.map((g) => h("li", null, utgaveNavn(g.edition) + " «" + g.name + "»",
          h("span", { class: "tips" }, ` – ${g.in_group} av familiens ${g.family_styles} typer, gruppen har ${g.group_styles}`))))));
    }
    if (etter.length) deler.push(h("div", { class: "infobokser" }, etter));
    // Detaljert informasjon: navn på ulike språk, status, hva som ble godkjent, og avgjørelsene
    const detaljer = [...navneDel(f.navn_sprak, erOpphav(f) ? "Opphavet" : "Familien", f.navn_grunnlag)];
    {
      const godkjent = f.status === "approved";
      const olnavn = (id) => (d.olstiler.find((x) => x.id === id) || { navn: id }).navn;
      const lenke = (id) => h("a", { href: olHref(id) }, olnavn(id));
      detaljer.push(h("h3", null, "Status"),
        h("p", { style: "margin:0 0 6px;font-size:14px" }, statusMerke(f.status || "proposed"), " ",
          godkjent
            ? (erOpphav(f) ? "Opphavet" : "Familien") + " er gjennomgått og godkjent" + (f.approved && f.approved.date ? " " + datoTekst(f.approved.date) : "") + "."
            : (erOpphav(f) ? "Opphavet" : "Familien") + " er foreslått og ikke gjennomgått ennå."));
      const godkjente = (f.approved && f.approved.members) || [];
      if (godkjent && godkjente.length) {
        detaljer.push(h("p", { class: "tips", style: "font-size:13px;margin:0 0 4px" }, "Godkjente øltyper: ", ogListe(godkjente.map(lenke))));
        const naa = (erOpphav(f) ? d.olstiler.filter((x) => x.opphav === fid) : d.olstiler.filter((x) => x.primaer === fid || x.sekundaer.includes(fid))).map((x) => x.id);
        const nye = naa.filter((id) => !godkjente.includes(id));
        const borte = godkjente.filter((id) => !naa.includes(id));
        if (nye.length) detaljer.push(h("p", { class: "tips", style: "font-size:13px;margin:0 0 4px" }, "Lagt til etter godkjenningen, ikke gjennomgått: ", ogListe(nye.map(lenke))));
        if (borte.length) detaljer.push(h("p", { class: "tips", style: "font-size:13px;margin:0 0 4px" }, "Godkjent, men ikke lenger med: ", ogListe(borte.map(lenke))));
      }
    }
    if ((f.decisions || []).length) {
      detaljer.push(h("h3", null, "Avgjørelser"),
        h("ul", { class: "enkel" }, f.decisions.map((x) => h("li", null, h("span", { class: "tips" }, x.date + ": "), x.text))));
    }
    deler.push(h("details", { class: "detaljkort", style: "margin-top:24px" }, h("summary", null, "Detaljert informasjon"), h("div", { class: "detaljinnhold" }, detaljer)));
    vis(h("div", { class: "innhold bred" },
      h("div", { class: "sti" }, h("a", { href: "#/" }, "Øltyper"), h("span", { class: "skille" }, "›"), h("a", { href: "#/fam" }, "Familier"),
        kjede.map((k) => [h("span", { class: "skille" }, "›"), h("a", { href: famHref(k) }, navn(k))])),
      h("h1", null, f.name, (f.navn_sprak || {}).en && f.navn_sprak.en !== f.name ? h("span", { class: "ol-engelsk", title: "Engelsk navn" }, f.navn_sprak.en) : null),
      f.description ? h("p", { class: "fam-beskrivelse" }, f.description) : null,
      h("div", { class: "under-tittel" }, `${m.primaer.length} øltyper` + (m.ogsaa.length ? `, og ${m.ogsaa.length} som også hører hit` : "") +
        ` · beskrevet av ${d.kilder.filter((k) => [...m.primaer, ...m.ogsaa].some((x) => (x.typer[k] || []).length)).length} av ${d.kilder.length} kilder` +
        (erOpphav(f) ? " · ordnet etter opphav" : "")),
      deler));
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------ tillegg (modifiers.json) og samlekategorier (catch-alls.json)

  const ENDRER = { ingredient: "ingrediens", fermentation: "gjæring", process: "framstilling", strength: "styrke" };
  const ENDRER_TITTEL = { ingredient: "Ingredienser", fermentation: "Gjæring", process: "Framstilling", strength: "Styrke" };
  const modHref = (id) => "#/mod/" + encodeURIComponent(id);
  const fitTillegg = (fit) => (FIT_TEKST[fit] || fit).replace("samme øltype", "samme tillegg").replace("denne øltypen", "dette tillegget").replace("øltypen", "tillegget");
  let tilleggData = null;
  async function hentTillegg() {
    if (!tilleggData) tilleggData = await OltyperData.tilleggoversikt();
    return tilleggData;
  }

  function tegnTilleggPanel(boks, d, sid) {
    d.tillegg.forEach((t) => {
      const linje = h("div", { class: "olstil-linje" });
      linje.append(h("div", { class: "olstil-hode" },
        h("span", { class: "tips" }, d.tillegg.length > 1 || t.denne.fit !== "equivalent" ? "Typen " + fitTillegg(t.denne.fit) + ":" : "Tillegg:"),
        h("a", { href: modHref(t.id), class: "olstil-navn" }, t.navn),
        t.endrer ? h("span", { class: "olstil-fam" }, "(endrer " + (ENDRER[t.endrer] || t.endrer) + ")") : null));
      if (t.denne.note) linje.append(h("div", { class: "tips", style: "font-size:12.5px;margin-top:3px" }, t.denne.note));
      const andre = t.lenker.filter((l) => l.id !== t.denne.via);
      const chips = h("div", { class: "kildechips" });
      if (andre.length) andre.forEach((l) => chips.append(kildeChip(l, sid)));
      else chips.append(h("span", { class: "tips" }, "Ingen andre kilder beskriver dette tillegget."));
      linje.append(chips);
      boks.append(linje);
    });
  }

  async function visTilleggOversikt() {
    settAktiv(null, null, "mod");
    document.title = "Tillegg – Øltyper";
    const d = await hentTillegg();
    const grupper = Object.keys(ENDRER).map((e) => [ENDRER_TITTEL[e], d.tillegg.filter((m) => m.endrer === e), null]);
    const andre = d.tillegg.filter((m) => !ENDRER[m.endrer]);
    if (andre.length) grupper.push(["Annet", andre, null]);
    vis(h("div", { class: "innhold bred" },
      h("div", { class: "sti" }, h("a", { href: "#/" }, "Øltyper"), h("span", { class: "skille" }, "›"), h("span", null, "Tillegg")),
      h("h1", null, "Tillegg"),
      h("div", { class: "under-tittel" }, `${d.tillegg.length} tillegg. Et tillegg er noe en kilde legger til eller gjør med en grunnøl, og typen følger ellers grunnølen. Tabellen viser kildenes typer for hvert tillegg.`),
      famTabell(d, grupper, modHref, "Tillegg"),
      h("p", { class: "tips", style: "font-size:12.5px" }, "Stiplet ramme: kildens type dekker ikke akkurat dette tillegget (videre, smalere eller overlapper).")));
    window.scrollTo(0, 0);
  }

  async function visTillegg(mid) {
    settAktiv(null, null, "mod:" + mid);
    vis(h("div", { class: "laster" }, "Laster …"));
    const t = await OltyperData.tillegg(mid);
    document.title = t.navn + " – Øltyper";
    const tabell = h("div", { class: "liste" });
    t.lenker.forEach((l) => {
      const rad = h("a", { class: "rad", href: typeHref(l.id) },
        h("span", { class: "kode" }, l.kode || ""),
        h("span", { class: "navn" }, l.navn, fitMerke(l.fit)),
        h("span", { class: "utgavemerke" }, utgaveNavn(l.utgave)));
      if (l.fit !== "equivalent") rad.append(h("span", { class: "utdrag" }, "Kildens type " + fitTillegg(l.fit) + "."));
      if (l.note) rad.append(h("span", { class: "utdrag" }, l.note));
      tabell.append(rad);
    });
    const detaljer = [...navneDel(t.navn_sprak, "Tillegget", t.navn_grunnlag), h("h3", null, "Status"),
      h("p", { style: "margin:0 0 6px;font-size:14px" }, statusMerke(t.status || "proposed"), " ",
        t.status === "approved"
          ? "Tillegget og koblingene er gjennomgått og godkjent" + (t.approved && t.approved.date ? " " + datoTekst(t.approved.date) : "") + "."
          : "Tillegget er foreslått og ikke gjennomgått ennå.")];
    const godkjente = (t.approved && t.approved.links) || [];
    if (t.status === "approved" && godkjente.length) {
      const nye = t.lenker.filter((l) => !godkjente.includes(l.id));
      if (nye.length) detaljer.push(h("p", { class: "tips", style: "font-size:13px;margin:0" }, "Lagt til etter godkjenningen, ikke gjennomgått: ",
        ogListe(nye.map((l) => h("a", { href: typeHref(l.id) }, utgaveNavn(l.utgave) + " " + [l.kode, l.navn].filter(Boolean).join(" "))))));
    }
    if (t.decisions.length) detaljer.push(h("h3", null, "Avgjørelser"),
      h("ul", { class: "enkel" }, t.decisions.map((x) => h("li", null, h("span", { class: "tips" }, x.date + ": "), x.text))));
    const kortknapp = h("button", { class: "knapp", type: "button" }, "Vis alle kortene");
    const kortboks = h("div", { class: "alle-kort" });
    kortknapp.addEventListener("click", async () => {
      kortknapp.disabled = true;
      for (const l of t.lenker) {
        const u = await hentUtgave(l.utgave);
        if (!location.hash.startsWith(modHref(mid))) return;
        kortboks.append(OltypeKort.lag(u, l.id));
      }
      kortknapp.remove();
    });
    vis(h("div", { class: "innhold" },
      h("div", { class: "sti" }, h("a", { href: "#/" }, "Øltyper"), h("span", { class: "skille" }, "›"), h("a", { href: "#/mod" }, "Tillegg")),
      h("h1", null, t.navn, t.engelsk ? h("span", { class: "ol-engelsk", title: "Engelsk navn" }, t.engelsk) : null),
      h("div", { class: "under-tittel" }, "Tillegg som endrer " + (ENDRER[t.endrer] || t.endrer || "grunnølen")),
      h("h2", { class: "del" }, "Beskrevet av"), tabell,
      h("div", { class: "knapperad ikke-utskrift", style: "margin:24px 0 14px" }, kortknapp),
      h("details", { class: "detaljkort" }, h("summary", null, "Detaljert informasjon"), h("div", { class: "detaljinnhold" }, detaljer))), kortboks);
    window.scrollTo(0, 0);
  }

  let samlerData = null;
  async function hentSamlere() {
    if (!samlerData) samlerData = await OltyperData.samlekategorier();
    return samlerData;
  }
  // Kort etikett for en samlekategori: kode (CAMRA: gruppenummeret) og et forkortet navn.
  function samlerKode(c) {
    if (c.kode) return c.kode;
    const m = String(c.id).split(":")[1].match(/^(\d+)-/);
    return m ? m[1] : "";
  }
  const samlerKortnavn = (n) => n.replace(/^Övriga klassiska i kategori /, "Övriga … ");
  function samlerChip(c, medKilde) {
    const kode = samlerKode(c);
    return h("a", { href: typeHref(c.id), class: "samlerchip", title: utgaveNavn(c.utgave) + ": " + [c.kode, c.navn].filter(Boolean).join(" ") },
      medKilde ? h("span", { class: "sk-kilde" }, c.kilde) : null, kode ? h("b", null, kode) : null, samlerKortnavn(c.navn));
  }
  // Rutenettet: toppfamilie × kilde, med samlekategoriene som fanger opp familien.
  function samlerRutenett(d) {
    const r = d.rutenett, finn = new Map(d.samlere.map((c) => [c.id, c]));
    const celle = (ider) => h("td", null, ider.length ? ider.map((i) => samlerChip(finn.get(i))) : h("span", { class: "tips" }, "–"));
    return h("div", { class: "tabellramme" }, h("table", { class: "famtabell samlertabell" },
      h("thead", null, h("tr", null, h("th", null, "Familie"), r.kilder.map((k) => h("th", { title: utgaveNavn(r.utgaver[k]) }, k + " " + r.utgaver[k].split("-").pop())))),
      h("tbody", null,
        r.rader.map((x) => h("tr", null, h("td", { class: "olcelle" }, h("a", { href: famHref(x.id) }, x.navn)), r.kilder.map((k) => celle(x.celler[k] || [])))),
        h("tr", { class: "apenrad" }, h("td", { class: "olcelle" }, "Alt annet", h("div", { class: "tips" }, "åpne samlekategorier")), r.kilder.map((k) => celle(r.apne[k] || []))))));
  }

  async function visSamlere() {
    settAktiv(null, null, "saml");
    document.title = "Samlekategorier – Øltyper";
    const d = await hentSamlere();
    const perKilde = new Map();
    d.samlere.forEach((c) => { if (!perKilde.has(c.kilde)) perKilde.set(c.kilde, []); perKilde.get(c.kilde).push(c); });
    const lister = [];
    perKilde.forEach((liste, kilde) => {
      const boks = h("div", { class: "liste" }, h("div", { class: "liste-hode" }, h("strong", null, KILDENAVN[kilde] || kilde)));
      liste.forEach((c) => {
        const rad = h("a", { class: "rad", href: typeHref(c.id) },
          h("span", { class: "kode" }, c.kode || ""),
          h("span", { class: "navn" }, c.navn, c.apen ? h("span", { class: "merke kind kind-catch_all" }, "åpen") : null),
          h("span", { class: "utgavemerke" }, utgaveNavn(c.utgave) + (c.gjeldende === false ? " (eldre)" : "")));
        const deler = [];
        if (c.familier.length) deler.push("Familier: " + c.familier.map((f) => f.navn).join(", "));
        if (c.olstiler.length) deler.push("Nevner: " + c.olstiler.map((o) => o.navn).join(", "));
        if (deler.length) rad.append(h("span", { class: "ekstra" }, deler.join(" · ")));
        boks.append(rad);
      });
      lister.push(boks);
    });
    vis(h("div", { class: "innhold bred" },
      h("div", { class: "sti" }, h("a", { href: "#/" }, "Øltyper"), h("span", { class: "skille" }, "›"), h("span", null, "Samlekategorier")),
      h("h1", null, "Samlekategorier"),
      h("div", { class: "under-tittel" }, `${d.samlere.length} typer som samler øl fra flere øltyper, eller tar øl som ikke passer noe annet sted («åpen»).`),
      h("h2", { class: "del" }, "Hvor hører en øl uten egen type hjemme?"),
      h("p", { class: "tips", style: "font-size:13px;margin:-4px 0 10px" }, "Familiene i radene, nyeste utgave av hver kilde i kolonnene. I rutene står samlekategorien som fanger opp familien hos kilden. Hold musa over for fullt navn, og klikk for å åpne typen."),
      samlerRutenett(d),
      h("h2", { class: "del" }, "Alle samlekategorier"),
      h("p", { class: "tips", style: "font-size:13px;margin:-4px 0 10px" }, "Under hver står familiene den henter fra og øltypene kilden nevner. Samlekategorier fra eldre utgaver er merket «eldre»."),
      lister));
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------ historikk for en kilde

  const kildeHistHref = (k) => "#/h/" + encodeURIComponent(k);
  const SVGNS = "http://www.w3.org/2000/svg";
  function sv(tag, attr, ...barn) {
    const e = document.createElementNS(SVGNS, tag);
    if (attr) for (const [k, v] of Object.entries(attr)) if (v != null && v !== false) e.setAttribute(k, v);
    for (const b of barn.flat(Infinity)) if (b != null && b !== false) e.append(b instanceof Node ? b : String(b));
    return e;
  }
  const svTittel = (t) => sv("title", null, t);

  async function visKildehistorikk(kilde) {
    settAktiv(null, null);
    vis(h("div", { class: "laster" }, "Laster …"));
    const d = await OltyperData.kildehistorikk(kilde);
    document.title = "Historikk for " + kilde + " – Øltyper";
    const n = d.utgaver.length;
    const aar = (u) => u.split("-").pop();
    const typeTekst = (id) => { const x = d.stiler[id]; return x ? [x[0], x[1]].filter(Boolean).join(" ") : id; };
    const ut = {}, inn = {};
    d.kanter.forEach((k) => { k.fra.forEach((f) => (ut[f] = k)); k.til.forEach((t) => (inn[t] = k)); });
    const rad = {};
    d.spor.forEach((r, i) => r.forEach((x) => { if (x) rad[x] = i; }));

    // Hva som skjedde i et spor, til filteret «bare spor med endringer»
    // Strukturelle endringer: ny, fjernet, delt, slått sammen, nytt navn eller ny kode
    const STRUKTUR = (k) => k && (k.type !== "continues" || k.endringer.includes("name") || k.endringer.includes("code") || k.scope);
    const sporEndret = d.spor.map((r) => r.some((x) => !x || STRUKTUR(ut[x]) || STRUKTUR(inn[x])));
    const antall = { uendret: 0, endret: 0, ny: 0, fjernet: 0, delt: 0, slatt: 0 };
    d.kanter.forEach((k) => {
      if (k.type === "continues") antall[k.endringer.length ? "endret" : "uendret"]++;
      else if (k.type === "new") antall.ny++;
      else if (k.type === "removed") antall.fjernet++;
      else if (k.type === "split") antall.delt++;
      else if (k.type === "merged") antall.slatt++;
    });

    const filter = h("input", { type: "search", placeholder: "Marker typer som heter …", class: "histfilter", "aria-label": "Marker typer" });
    const bareEndret = h("input", { type: "checkbox" });
    const tegning = h("div", { class: "histramme" });

    const tegn = () => {
      const f = filter.value.trim().toLowerCase();
      const synlige = d.spor.map((_, i) => i).filter((i) => !bareEndret.checked || sporEndret[i]);
      const y = {}; synlige.forEach((r, i) => (y[r] = i));
      const RAD = 19, ETIKETT = 260, KOL = n > 10 ? 66 : n > 6 ? 78 : 96, TOPP = 6;
      const bredde = ETIKETT + n * KOL + 10, hoyde = synlige.length * RAD + TOPP * 2;
      const X = (i) => ETIKETT + i * KOL + KOL / 2, Y = (r) => TOPP + y[r] * RAD + RAD / 2;

      const hode = sv("svg", { width: bredde, height: 30, class: "histhode-svg" },
        d.utgaver.map((u, i) => { const a = sv("a", { href: utgaveHref(u) }, sv("text", { x: X(i), y: 20, "text-anchor": "middle", class: "h-aar" }, aar(u))); return a; }));
      const kropp = sv("svg", { width: bredde, height: hoyde, class: "hist-svg" });
      const lag = { bakgrunn: sv("g"), linjer: sv("g"), noder: sv("g"), tekst: sv("g") };
      Object.values(lag).forEach((g) => kropp.append(g));

      synlige.forEach((r) => {
        const spor = d.spor[r];
        const ider = spor.filter(Boolean);
        const navn = ider.map((x) => d.stiler[x][1].toLowerCase()).join(" ");
        const treff = f && navn.includes(f);
        if (y[r] % 2 === 0 || treff) lag.bakgrunn.append(sv("rect", { x: 0, y: TOPP + y[r] * RAD, width: bredde, height: RAD, class: treff ? "h-treff" : "h-stripe" }));
        const sisteId = ider[ider.length - 1];
        const st = d.stiler[sisteId];
        const navnene = [...new Set(ider.map((x) => d.stiler[x][1]))];
        lag.tekst.append(sv("a", { href: typeHref(sisteId) },
          sv("text", { x: 8, y: Y(r) + 4, class: "h-navn" + (f && !treff ? " dempet" : "") },
            st[0] ? sv("tspan", { class: "h-kode" }, st[0] + "  ") : null, st[1].length > 36 ? st[1].slice(0, 35) + "…" : st[1],
            svTittel(navnene.length > 1 ? "Har hett: " + navnene.join(" → ") : typeTekst(sisteId)))));
      });

      // Kanter
      d.kanter.forEach((k) => {
        const i = k.steg;
        const par = [];
        if (k.type === "continues" || k.type === "split" || k.type === "merged" || k.type === "reorganised") {
          k.fra.forEach((a) => k.til.forEach((b) => par.push([a, b, false])));
        }
        (k.derived_from || []).forEach((a) => k.til.forEach((b) => par.push([a, b, true])));
        (k.absorbed_into || []).forEach((b) => k.fra.forEach((a) => par.push([a, b, true])));
        par.forEach(([a, b, stiplet]) => {
          if (!(rad[a] in y) || !(rad[b] in y)) return;
          const x1 = X(i) + 5, x2 = X(i + 1) - 5, y1 = Y(rad[a]), y2 = Y(rad[b]);
          let klasse = "h-uendret";
          if (k.type === "continues" && k.endringer.length) klasse = k.endringer.includes("name") || k.endringer.includes("code") ? "h-omdopt" : "h-endret";
          if (k.type === "split" || k.type === "merged" || k.type === "reorganised") klasse = "h-delt";
          if (stiplet) klasse = "h-avledet";
          if (k.scope) klasse += " h-skop";
          const dsti = y1 === y2 ? `M${x1},${y1} L${x2},${y2}` : `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`;
          const deler = [];
          if (k.type === "continues") deler.push(k.endringer.length ? "Endret: " + k.endringer.map((e) => ENDRING[e] || e).join(", ") : "Uendret");
          else deler.push({ split: "Delt", merged: "Slått sammen", reorganised: "Omorganisert", new: "Ny, skilt ut fra", removed: "Fjernet, tatt inn i" }[k.type] || k.type);
          if (k.navn) deler.push("Navn: " + k.navn.from + " → " + k.navn.to);
          if (k.kode) deler.push("Kode: " + (k.kode.from || "ingen") + " → " + (k.kode.to || "ingen"));
          if (k.scope) deler.push(k.scope === "broader" ? "Videre enn før" : "Smalere enn før");
          if (k.note) deler.push(k.note);
          lag.linjer.append(sv("path", { d: dsti, class: "h-linje " + klasse },
            svTittel(aar(d.utgaver[i]) + " → " + aar(d.utgaver[i + 1]) + ": " + typeTekst(a) + " → " + typeTekst(b) + "\n" + deler.join("\n"))));
        });
      });

      // Noder
      synlige.forEach((r) => d.spor[r].forEach((x, i) => {
        if (!x) return;
        const ny = inn[x] && inn[x].type === "new" && i > 0;
        const fjernet = ut[x] && ut[x].type === "removed";
        const klasse = "h-node" + (ny ? " h-ny" : "") + (fjernet ? " h-fjernet" : "");
        const tips = aar(d.utgaver[i]) + ": " + typeTekst(x) + (ny ? "\nNy i denne utgaven" : "") + (fjernet ? "\nFjernet i neste utgave" : "");
        lag.noder.append(sv("a", { href: typeHref(x) }, sv("circle", { cx: X(i), cy: Y(r), r: ny || fjernet ? 5 : 4, class: klasse }, svTittel(tips))));
        if (fjernet) lag.noder.append(sv("path", { d: `M${X(i) + 9},${Y(r) - 4} l8,8 m0,-8 l-8,8`, class: "h-kryss" }));
      }));

      tegning.replaceChildren(h("div", { class: "histhode" }, hode), kropp);
      if (f) {
        const forste = kropp.querySelector(".h-treff");
        if (forste) { const top = forste.getBBox().y; tegning.scrollTop = Math.max(0, top - 60); }
      }
    };
    let t = null;
    filter.addEventListener("input", () => { clearTimeout(t); t = setTimeout(tegn, 150); });
    bareEndret.addEventListener("change", tegn);

    const forklaring = h("div", { class: "histforklaring" },
      h("span", null, h("i", { class: "fk-linje h-uendret" }), "uendret"),
      h("span", null, h("i", { class: "fk-linje h-endret" }), "endret tall, tekst eller eksempler"),
      h("span", null, h("i", { class: "fk-linje h-omdopt" }), "nytt navn eller ny kode"),
      h("span", null, h("i", { class: "fk-linje h-delt" }), "delt eller slått sammen"),
      h("span", null, h("i", { class: "fk-linje h-avledet" }), "skilt ut fra / tatt inn i"),
      h("span", null, h("i", { class: "fk-node h-ny" }), "ny"),
      h("span", null, h("i", { class: "fk-node h-fjernet" }), "fjernet"));

    vis(h("div", { class: "innhold bred" },
      h("div", { class: "sti" }, h("a", { href: "#/" }, "Øltyper"), h("span", { class: "skille" }, "›"), h("span", null, KILDENAVN[kilde] || kilde)),
      h("h1", null, "Historikk for " + (KILDENAVN[kilde] || kilde)),
      h("div", { class: "under-tittel" }, `${n} utgaver, ${d.spor.length} typer gjennom tiden. ` +
        `Mellom utgavene: ${antall.uendret} uendret, ${antall.endret} endret, ${antall.ny} nye, ${antall.fjernet} fjernet, ${antall.delt} delt, ${antall.slatt} slått sammen.`),
      d.har_overganger ? null : h("p", { class: "feilmelding" }, "Det finnes ingen overgangsfil for denne kilden."),
      h("div", { class: "knapperad", style: "margin-bottom:10px" }, filter,
        h("label", { class: "tips", style: "font-size:13.5px", title: "Skjul typer som bare har endret tall, tekst eller eksempler" }, bareEndret, " Bare typer som er nye, fjernet, delt, slått sammen eller har skiftet navn eller kode")),
      forklaring,
      h("p", { class: "tips", style: "font-size:12.5px;margin:4px 0 10px" }, "Hver rad følger én type gjennom utgavene, med navnet fra den siste utgaven den finnes i. Hold musa over en prikk eller strek for detaljer, og klikk for å åpne typen."),
      tegning));
    tegn();
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------ søk

  const FILTRE = {
    nyeste: $("#f-nyeste"), tekst: $("#f-tekst"), vanlige: $("#f-vanlige"),
    abv: $("#f-abv"), ibu: $("#f-ibu"), ebc: $("#f-ebc"), og: $("#f-og"),
  };

  function tegnKildevalg() {
    const boks = $("#kildevalg");
    const kilder = [...new Set(utgaver.map((u) => u.kilde))];
    boks.replaceChildren(...kilder.map((k) =>
      h("label", { title: KILDENAVN[k] }, h("input", { type: "checkbox", value: k, checked: true, onchange: sokEndret }), k)));
  }

  function sokeParametre() {
    const p = new URLSearchParams();
    const tekst = q.value.trim();
    if (tekst) p.set("q", tekst);
    const valgte = [...document.querySelectorAll("#kildevalg input")];
    const paa = valgte.filter((x) => x.checked).map((x) => x.value);
    if (paa.length && paa.length < valgte.length) p.set("kilder", paa.join(","));
    if (!FILTRE.nyeste.checked) p.set("nyeste", "0");
    if (!FILTRE.tekst.checked) p.set("i", "navn");
    if (FILTRE.vanlige.checked) p.set("vanlige", "1");
    for (const k of ["abv", "ibu", "ebc", "og"]) if (FILTRE[k].value.trim()) p.set(k, FILTRE[k].value.trim());
    return p;
  }

  function fyllSokefelt(p) {
    q.value = p.get("q") || "";
    const kilder = p.get("kilder") ? p.get("kilder").split(",") : null;
    document.querySelectorAll("#kildevalg input").forEach((x) => (x.checked = !kilder || kilder.includes(x.value)));
    FILTRE.nyeste.checked = p.get("nyeste") !== "0";
    FILTRE.tekst.checked = p.get("i") !== "navn";
    FILTRE.vanlige.checked = p.get("vanlige") === "1";
    for (const k of ["abv", "ibu", "ebc", "og"]) FILTRE[k].value = p.get(k) || "";
    oppdaterFilterantall();
  }

  function oppdaterFilterantall() {
    let n = 0;
    const valgte = [...document.querySelectorAll("#kildevalg input")];
    if (valgte.some((x) => !x.checked)) n++;
    if (!FILTRE.nyeste.checked) n++;
    if (!FILTRE.tekst.checked) n++;
    if (FILTRE.vanlige.checked) n++;
    for (const k of ["abv", "ibu", "ebc", "og"]) if (FILTRE[k].value.trim()) n++;
    $("#filterantall").textContent = n ? String(n) : "";
  }

  const harSok = (p) => ["q", "abv", "ibu", "ebc", "og"].some((k) => p.get(k));

  let sokTimer = null;
  function sokEndret() {
    oppdaterFilterantall();
    clearTimeout(sokTimer);
    sokTimer = setTimeout(() => {
      const p = sokeParametre();
      const ny = "#/s?" + p.toString();
      // Et tomt søk blir stående på søkesiden, så siden ikke byttes ut mens man skriver.
      if (!harSok(p) && !location.hash.startsWith("#/s")) return;
      if (location.hash.startsWith("#/s")) { history.replaceState(null, "", ny); ruter(); }
      else location.hash = ny;
    }, 180);
  }

  let sokNr = 0;
  async function visSok(p) {
    settAktiv(aktivUtgave, null);
    const nr = ++sokNr;
    if (!harSok(p)) {
      document.title = "Søk – Øltyper";
      return vis(h("div", { class: "innhold" }, h("div", { class: "sokeinfo" }, "Skriv i søkefeltet, eller fyll inn en verdi under Filtre.")));
    }
    const api = new URLSearchParams(p);
    if (!api.has("nyeste")) api.set("nyeste", "1");
    else api.delete("nyeste");
    // Første søk henter utgavene det gjelder (alle utgaver er rundt 10 MB); si fra hvis det tar tid.
    const venter = setTimeout(() => { if (nr === sokNr) vis(h("div", { class: "laster" }, "Henter utgavene …")); }, 400);
    let d;
    try { d = await OltyperData.sok(api); } finally { clearTimeout(venter); }
    if (nr !== sokNr) return;
    document.title = (p.get("q") || "Søk") + " – Øltyper";

    const beskrivelse = [];
    if (api.get("nyeste") === "1") beskrivelse.push("i nyeste utgave");
    else beskrivelse.push("i alle utgaver");
    if (p.get("kilder")) beskrivelse.push("fra " + p.get("kilder").split(",").join(", "));
    const verdier = [["abv", "% alkohol"], ["ibu", "IBU"], ["ebc", "EBC"], ["og", "OG"]].filter(([k]) => p.get(k)).map(([k, e]) => p.get(k).replace(/\s*[-–—]\s*/, "–") + " " + e);
    if (verdier.length) beskrivelse.push(verdier.some((v) => v.includes("–")) ? "der spennet overlapper " + verdier.join(", ") : "med " + verdier.join(", ") + " innenfor spennet");

    const info = h("div", { class: "sokeinfo" },
      d.antall ? `${d.antall} treff ${beskrivelse.join(" ")}` + (d.antall > d.treff.length ? `, viser de ${d.treff.length} beste` : "") + "." : `Ingen treff ${beskrivelse.join(" ")}.`);
    if (!d.antall && api.get("nyeste") === "1") {
      info.append(" ", h("a", { href: "#", onclick: (e) => { e.preventDefault(); FILTRE.nyeste.checked = false; sokEndret(); } }, "Søk i alle utgaver"));
    }

    const liste = h("div", { class: "liste" });
    d.treff.forEach((t) => {
      const rad = h("a", { class: "rad", href: typeHref(t.id) },
        h("span", { class: "kode" }, t.kode || ""),
        h("span", { class: "navn" }, markert(t.navn, d.termer), kindMerke(t.kind)),
        h("span", { class: "utgavemerke" }, utgaveNavn(t.utgave)),
        h("span", { class: "ekstra" }, t.gruppe, " ", miniTall(t.stats)));
      if (t.utdrag) {
        rad.append(h("span", { class: "utdrag" }, h("b", null, t.utdrag.felt + ": "), t.utdrag.tekst ? markert(t.utdrag.tekst, d.termer) : "treff"));
      }
      liste.append(rad);
    });
    // Øltypene øverst, i samme radformat som kildenes typer
    let ol = null;
    if ((d.olstiler || []).length) {
      const fd = await hentFamilier();
      if (nr !== sokNr) return;
      const olListe = h("div", { class: "liste olstil-liste" });
      d.olstiler.forEach((o) => {
        const m = fd.olstiler.find((x) => x.id === o.id) || {};
        const fam = (o.primaer || []).length ? o.primaer[o.primaer.length - 1].navn : (m.primaer && (fd.familier.find((f) => f.id === m.primaer) || {}).name) || "";
        const ant = fd.kilder.filter((k) => (m.typer && m.typer[k] || []).some((t) => t.fit === "equivalent" && t.gjeldende !== false)).length;
        const stats = {};
        if (m.abv) stats.abv = [m.abv[0], m.abv[1], false];
        if (m.ibu) stats.ibu = [m.ibu[0], m.ibu[1], false];
        if (m.ebc) stats.color = [m.ebc[0], m.ebc[1], false, false];
        olListe.append(h("a", { class: "rad", href: olHref(o.id) },
          h("span", { class: "kode" }, ""),
          h("span", { class: "navn" }, markert(o.navn, d.termer), h("span", { class: "merke kind-olstil" }, "øltype")),
          h("span", { class: "utgavemerke" }, ant ? `${ant} av ${fd.kilder.length} kilder` : "Alle kilder"),
          h("span", { class: "ekstra" }, fam, " ", miniTall(stats))));
      });
      ol = [h("div", { class: "sokeinfo" }, `${d.olstiler.length} ${d.olstiler.length === 1 ? "øltype" : "øltyper"} på tvers av kildene.`), olListe];
    }
    vis(h("div", { class: "innhold" }, ol, info, d.treff.length ? liste : null));
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------ MCP-serveren

  // Siden om MCP-serveren (MCP/server). Bare tekst: nettstedet kaller aldri serveren.
  // Flyttes serveren, må adressen endres her.
  const MCP_ADRESSE = "https://mcp.foseid.no/beer-styles/";
  const MCP_HJELP = "https://support.claude.com/en/articles/11175166-getting-started-with-custom-connectors";

  function visMcp() {
    settAktiv(null, null, "mcp");
    document.title = "MCP-server – Øltyper";
    const adresse = h("code", { class: "mcp-adresse" }, MCP_ADRESSE);
    const kopier = h("button", { type: "button", class: "knapp", onclick: async () => {
      try {
        await navigator.clipboard.writeText(MCP_ADRESSE);
        kopier.textContent = "Kopiert";
      } catch (e) {   // utklippstavla er ikke tilgjengelig: merk adressen, så den kan kopieres for hånd
        window.getSelection().selectAllChildren(adresse);
        kopier.textContent = "Merket – trykk Ctrl+C";
      }
      setTimeout(() => { kopier.textContent = "Kopier adressen"; }, 2500);
    } }, "Kopier adressen");
    const ui = (t) => h("b", { lang: "en" }, t);
    vis(h("div", { class: "innhold mcp" },
      h("div", { class: "sti" }, h("a", { href: "#/" }, "Øltyper"), h("span", { class: "skille" }, "›"), h("span", null, "MCP-server")),
      h("h1", null, "Bruk typedefinisjonene med KI"),
      h("p", null, "Typedefinisjonene på dette nettstedet finnes også som en MCP-server. Koble den til et KI-verktøy som støtter MCP, så kan du stille spørsmål med egne ord og få svar hentet fra kildenes definisjoner."),
      h("div", { class: "mcp-boks" }, h("div", { class: "tips" }, "Serverens adresse"), h("div", { class: "knapperad" }, adresse, kopier)),
      h("p", { class: "tips" }, "Serveren er åpen, krever ingen innlogging og kan bare leses fra. Adressen er laget for KI-verktøy og viser ingen side i nettleseren."),
      h("h2", { class: "del" }, "Hva du kan spørre om"),
      h("ul", null,
        h("li", null, "Hvordan skiller Norbrygg og BJCP seg i synet på Gose?"),
        h("li", null, "Ølet mitt har OG 1.062, FG 1.012, 42 IBU og 18 EBC. Hvilke typer hos Norbrygg passer det i?"),
        h("li", null, "Hva er endret i Norbryggs typedefinisjoner fra 2024 til 2025?"),
        h("li", null, "Hvilke øltyper beskriver de andre kildene, men ikke Norbrygg?"),
        h("li", null, "Lag en kort dommerveiledning for BJCP 10A Weissbier.")),
      h("h2", { class: "del" }, "Koble til"),
      h("p", null, "Bruk adressen i et KI-verktøy som kan koble til en ekstern MCP-server over HTTP («Streamable HTTP»). Velg tilkobling uten innlogging. Hvor du legger den inn, varierer; se etter «MCP», «koblinger» eller «connectors» i innstillingene."),
      h("details", { class: "mcp-eksempel" },
        h("summary", null, "Eksempel: Claude"),
        h("ol", null,
          h("li", null, "Åpne ", h("a", { href: "https://claude.ai/customize/connectors", target: "_blank", rel: "noopener" }, "siden for koblinger"), "."),
          h("li", null, "Velg ", ui("+ Add"), " og så ", ui("Add custom connector"), "."),
          h("li", null, "Lim inn adressen over og velg ", ui("Continue"), "."),
          h("li", null, "Se at innloggingen under ", ui("Sign-in method"), " står på ", ui("No sign-in"), ", og velg ", ui("Add"), ".")),
        h("p", { class: "tips" }, "Gratisversjonen kan ha én slik kobling. På Team og Enterprise må en eier av organisasjonen legge den til først. Menyene kan endre seg; se ",
          h("a", { href: MCP_HJELP, target: "_blank", rel: "noopener" }, "veiledningen"), " (på engelsk).")),
      h("h2", { class: "del" }, "Greit å vite"),
      h("ul", null,
        h("li", null, "Serveren har alle utgavene og hele teksten i dem, øltypene på tvers av kildene, familiene, tilleggene og historikken."),
        h("li", null, "Et KI-verktøy kan misforstå eller ta feil. Be om kilde og utgave i svaret, og kontroller mot typen her på nettstedet når det er viktig."),
        h("li", null, "Hvilke av kildenes typer som beskriver samme øltype, er redaktørens vurdering, ikke kildenes."))));
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------ ruting

  async function ruter() {
    const hash = location.hash || "#/";
    try {
      if (hash.startsWith("#/s?") || hash === "#/s") {
        const p = new URLSearchParams(hash.slice(4));
        if (document.activeElement !== q) fyllSokefelt(p);
        return await visSok(p);
      }
      if (hash.startsWith("#/t/")) return await visType(decodeURIComponent(hash.slice(4)));
      if (hash.startsWith("#/h/")) return await visKildehistorikk(decodeURIComponent(hash.slice(4)));
      if (hash.startsWith("#/ol/")) return await visOlstil(decodeURIComponent(hash.slice(5)));
      if (hash === "#/fam") return await visFamilier();
      if (hash === "#/mod") return await visTilleggOversikt();
      if (hash.startsWith("#/mod/")) return await visTillegg(decodeURIComponent(hash.slice(6)));
      if (hash === "#/saml") return await visSamlere();
      if (hash === "#/mcp") return visMcp();
      if (hash.startsWith("#/fam/")) return await visFamilie(decodeURIComponent(hash.slice(6)));
      if (hash.startsWith("#/u/")) {
        let rest = decodeURIComponent(hash.slice(4));
        const alle = rest.endsWith("/alle");
        if (alle) rest = rest.slice(0, -5);
        return await visUtgave(rest, alle);
      }
      visForside();
    } catch (e) {
      feil(e);
    }
  }

  // ------------------------------------------------------------ oppstart

  async function start() {
    try {
      const d = await OltyperData.utgaver();
      utgaver = d.utgaver;
      utgaveInfo = d;
      if (!utgaver.length) {
        vis(h("div", { class: "innhold" }, h("p", { class: "feilmelding" }, "Nettstedet har ingen utgaver. Kjør bygg.py på nytt.")));
        return;
      }
    } catch (e) {
      return feil(e);
    }
    tegnKildevalg();
    tegnSide();

    q.addEventListener("input", sokEndret);
    $("#sokeskjema").addEventListener("submit", (e) => { e.preventDefault(); sokEndret(); });
    Object.values(FILTRE).forEach((f) => f.addEventListener(f.type === "checkbox" ? "change" : "input", sokEndret));
    $("#filterknapp").addEventListener("click", (e) => {
      const f = $("#filtre");
      // På smale skjermer står filtrene øverst på siden: rull dit hvis de ikke synes.
      const borte = !f.hidden && f.getBoundingClientRect().bottom <= $(".topp").offsetHeight;
      if (!borte) f.hidden = !f.hidden;
      if (!f.hidden && f.getBoundingClientRect().top < 0) window.scrollTo(0, 0);
      e.currentTarget.setAttribute("aria-expanded", String(!f.hidden));
    });
    $("#nullstill").addEventListener("click", () => {
      document.querySelectorAll("#kildevalg input").forEach((x) => (x.checked = true));
      FILTRE.nyeste.checked = true; FILTRE.tekst.checked = true; FILTRE.vanlige.checked = false;
      for (const k of ["abv", "ibu", "ebc", "og"]) FILTRE[k].value = "";
      sokEndret();
    });

    document.addEventListener("keydown", (e) => {
      const iFelt = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (e.key === "/" && !iFelt) { e.preventDefault(); q.focus(); q.select(); return; }
      if (e.key === "Escape" && document.activeElement === q) { q.value = ""; sokEndret(); q.blur(); return; }
      if (iFelt || e.altKey || e.ctrlKey || e.metaKey) return;
      if (location.hash.startsWith("#/t/") && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        const knapp = [...document.querySelectorAll(".typetopp .knapp")][e.key === "ArrowLeft" ? 0 : 1];
        if (knapp && !knapp.classList.contains("av")) { e.preventDefault(); location.hash = knapp.getAttribute("href"); }
      }
    });

    window.addEventListener("hashchange", ruter);
    ruter();
  }

  start();
})();
