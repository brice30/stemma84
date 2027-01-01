/**
 * Images de l'arbre fictif, dessinées en HTML puis photographiées : pages de
 * registre écrites « à la plume », recensement, article de journal, portraits.
 * Aucune image d'archives ni photographie réelle n'entre dans le dépôt.
 */
const GRAIN = `<svg style="position:absolute;inset:0;width:100%;height:100%;mix-blend-mode:multiply;opacity:.5;pointer-events:none"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".012 .02" numOctaves="4" seed="8"/><feColorMatrix values="0 0 0 0 .55  0 0 0 0 .42  0 0 0 0 .22  0 0 0 .9 -.28"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>`;
const PEN = `"French Script MT","Edwardian Script ITC","Segoe Script",cursive`;
const sheet = (width, height, body, more = "") => ({
  width,
  height,
  html: `<style>*{box-sizing:border-box}body{margin:0;width:${width}px;height:${height}px;position:relative;overflow:hidden;background:radial-gradient(ellipse at 45% 45%,#f4e8cd 40%,#e2cda0 85%,#b99b66 100%);color:#3a2a1c;font-family:${PEN}}${more}</style>${body}${GRAIN}`,
});

/** Deux actes sur une page de registre ; le premier est celui qui compte. */
export const register = (acts) =>
  sheet(
    1500,
    2000,
    `<i style="position:absolute;left:330px;top:0;bottom:0;border-left:2px solid #a1553f77"></i><b style="position:absolute;right:70px;top:45px;font-size:58px;font-weight:400">${acts[0].page}</b>` +
      acts
        .map(
          (a, i) =>
            `<section style="position:absolute;top:${i ? 1130 : 120}px;left:0;right:70px"><div style="position:absolute;left:45px;top:20px;width:265px;font-size:44px;line-height:1.15;text-align:center">N° ${a.number}<br>${a.margin}</div><p style="margin:0 0 0 365px;font-size:47px;line-height:66px;transform:rotate(${i ? 0.25 : -0.3}deg)">${a.text}</p><div style="margin:12px 0 0 420px;font-size:54px;display:flex;gap:80px;transform:rotate(-3deg)">${a.signed.map((s, k) => `<span style="font-family:${k % 2 ? '"Kunstler Script",' : '"Edwardian Script ITC",'}${PEN};transform:rotate(${k * 4 - 3}deg)">${s}</span>`).join("")}</div></section>`,
        )
        .join(""),
  );

/** Une page de recensement ; `rows` : [maison, ménage, nom, prénom, année, lien, profession]. */
export const census = (commune, year, rows) =>
  sheet(
    1900,
    1400,
    `<h1 style="font:600 34px Georgia;text-align:center;margin:34px 0 4px;letter-spacing:2px">DÉNOMBREMENT DE LA POPULATION — ${year}</h1><p style="text-align:center;margin:0 0 16px;font-size:46px">Commune de ${commune}</p><table><tr>${["Maison", "Ménage", "Noms", "Prénoms", "Année de<br>naissance", "Situation dans<br>le ménage", "Profession"].map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`,
    `table{border-collapse:collapse;margin:0 50px;width:1800px}th{font:600 21px Georgia;border:2px solid #6b5236;padding:10px}td{border-left:2px solid #6b523699;border-right:2px solid #6b523699;border-bottom:1px solid #6b523655;height:56px;padding:0 16px;font-size:43px;white-space:nowrap}td:nth-child(-n+2),td:nth-child(5){text-align:center}`,
  );

export const newspaper = (name, date, title, text) =>
  sheet(
    1300,
    1700,
    `<h1 style="font:900 92px 'Old English Text MT',Georgia;text-align:center;margin:40px 0 10px">${name}</h1><p style="font:24px Georgia;text-align:center;border:solid #333;border-width:3px 0;margin:0 60px 28px;padding:9px">${date} — Le numéro : 5 centimes</p><div style="columns:3;column-gap:34px;column-rule:1px solid #555;margin:0 60px;height:1430px;overflow:hidden;font:22px/29px Georgia;text-align:justify"><h2 style="font:700 31px/36px Georgia;text-align:center;margin:0 0 14px">${title}</h2>${text.map((p) => `<p style="margin:0 0 14px">${p}</p>`).join("")}</div>`,
    "body{background:#e9dfc6;color:#222}",
  );

/** Un plan cadastral : parcelles numérotées, rue, rivière, bâti. */
export function cadastre(commune, year) {
  const plots = [];
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 6; col++) {
      const x = 130 + col * 210 + (row % 2) * 24;
      const y = 250 + row * 190 + (row > 1 ? 70 : 0);
      const [w, h] = [196 - ((col * 7 + row * 5) % 30), 172 - ((col * 11 + row * 3) % 26)];
      plots.push(`<path d="M${x} ${y + (col % 3) * 6}L${x + w} ${y}L${x + w - 8} ${y + h}L${x + 6} ${y + h - 8}Z" fill="${["#dfe3b8", "#f0dcae", "#e6cfa0", "#d5dcc0"][(row + col) % 4]}88" stroke="#4c3a28" stroke-width="2.5"/><text x="${x + w / 2}" y="${y + h / 2}" font-size="34" fill="#4c3a28" text-anchor="middle">${101 + row * 6 + col}</text>`);
      if ((row + col) % 3 === 0) plots.push(`<rect x="${x + 18}" y="${y + h - 62}" width="58" height="40" fill="#c9675b" stroke="#6b2c24" stroke-width="2"/>`);
    }
  return sheet(
    1500,
    1200,
    `<svg viewBox="0 0 1500 1200" width="1500" height="1200" style="position:absolute;inset:0;font-family:${PEN.replaceAll('"', "'")}"><path d="M0 1130Q420 1050 760 1120T1500 1060V1140Q1100 1210 760 1180T0 1190Z" fill="#9dbccb" stroke="#5d8294" stroke-width="2"/><path d="M90 640H1450V692H90Z" fill="#f3e3bd" stroke="#8a6b43" stroke-width="2"/><text x="770" y="680" font-size="38" fill="#4c3a28" text-anchor="middle">Rue de la Fontaine</text>${plots.join("")}<text x="750" y="100" font-size="66" fill="#3a2a1c" text-anchor="middle">Commune de ${commune}</text><text x="750" y="172" font-size="46" fill="#3a2a1c" text-anchor="middle">Section B, dite du Village — ${year}</text></svg>`,
  );
}

/** Une carte postale ancienne : la place d'un village, en sépia. */
export const postcard = (caption) =>
  sheet(
    1500,
    960,
    `<svg viewBox="0 0 1500 960" width="1500" height="960" style="position:absolute;inset:0"><rect width="1500" height="960" fill="#efe3c8"/><rect x="40" y="40" width="1420" height="800" fill="#d9c7a0"/><path d="M40 560Q300 400 620 500T1460 430V840H40Z" fill="#b39b70"/><path d="M40 660H1460V840H40Z" fill="#cdb98f"/>${[[90, 380, 210], [300, 420, 190], [1010, 400, 200], [1210, 360, 220]].map(([x, y, w]) => `<path d="M${x} ${y}H${x + w}V690H${x}Z" fill="#a58a5f"/><path d="M${x - 14} ${y}L${x + w / 2} ${y - 80}L${x + w + 14} ${y}Z" fill="#6f5636"/>${[0, 1].map((i) => `<rect x="${x + 30 + i * (w - 105)}" y="${y + 50}" width="45" height="68" fill="#4a3822"/>`).join("")}<rect x="${x + w / 2 - 26}" y="600" width="52" height="90" fill="#3d2d1a"/>`).join("")}<path d="M640 300H860V690H640Z" fill="#b89c6e"/><path d="M690 110H810V300H690Z" fill="#a98d60"/><path d="M680 110L750 20L820 110Z" fill="#5f4a2e"/><path d="M715 690V600Q750 555 785 600V690Z" fill="#33261a"/><circle cx="750" cy="200" r="28" fill="#efe3c8"/>${[540, 905].map((x) => `<path d="M${x} 700V560" stroke="#4d3a22" stroke-width="16"/><circle cx="${x}" cy="500" r="82" fill="#7c6a42"/>`).join("")}<text x="750" y="910" font-size="46" fill="#4a3822" text-anchor="middle" font-family="Georgia" font-style="italic">${caption}</text></svg>`,
  );

/** Portrait en médaillon, dessiné. `p` : { sex, hair, skin, coat, beard, hat, bun, kepi }. */
export function portrait(p) {
  const woman = p.sex === "F";
  const back = woman ? `<ellipse cx="300" cy="262" rx="${p.bun ? 122 : 134}" ry="${p.bun ? 138 : 172}" fill="${p.hair}"/>${p.bun ? `<circle cx="300" cy="112" r="54" fill="${p.hair}"/>` : ""}` : "";
  const top = woman
    ? `<path d="M186 268Q190 140 300 138Q410 140 414 268Q392 196 306 186Q214 196 186 268Z" fill="${p.hair}"/>`
    : `<path d="M190 262Q182 138 300 134Q420 138 410 262Q404 206 366 192Q290 206 226 190Q198 210 190 262Z" fill="${p.hair}"/>`;
  const hat = p.kepi
    ? `<path d="M192 190L204 96Q300 66 396 96L408 190Q300 160 192 190Z" fill="#33415c"/><path d="M192 190Q300 158 408 190L400 214Q300 186 200 214Z" fill="#1c2436"/><path d="M198 168Q300 138 402 168" stroke="#a5483c" stroke-width="10" fill="none"/>`
    : p.hat
      ? `<ellipse cx="300" cy="172" rx="178" ry="26" fill="#2b241e"/><path d="M200 168Q196 72 300 70Q404 72 400 168Z" fill="#352c25"/><path d="M200 150Q300 168 400 150V168Q300 186 200 168Z" fill="#141110"/>`
      : "";
  const beard = p.beard === "full" ? `<path d="M206 296Q214 432 300 436Q386 432 394 296Q372 336 336 330Q300 318 264 330Q228 336 206 296Z" fill="${p.hair}"/>` : "";
  const moustache = p.beard ? `<path d="M300 326Q262 312 238 340Q272 350 300 336Q328 350 362 340Q338 312 300 326Z" fill="${p.hair}"/>` : "";
  const clothes = woman
    ? `<path d="M60 700Q74 506 226 466L300 500L374 466Q526 506 540 700Z" fill="${p.coat}"/><path d="M240 462Q300 520 360 462L370 486Q300 550 230 486Z" fill="#efe4cd"/><circle cx="300" cy="520" r="13" fill="#b08d4c"/>`
    : `<path d="M46 700Q62 508 222 466L300 560L378 466Q538 508 554 700Z" fill="${p.coat}"/><path d="M232 462L300 560L368 462L340 446H260Z" fill="#efe6d4"/><path d="M286 500H314L322 620L300 646L278 620Z" fill="${p.kepi ? p.coat : "#2a2320"}"/><path d="M222 466L300 600L236 640L176 486ZM378 466L300 600L364 640L424 486Z" fill="#0002"/>`;
  return {
    width: 600,
    height: 720,
    html: `<style>body{margin:0;background:#d8c39d}</style><svg viewBox="0 0 600 720" width="600" height="720"><defs><radialGradient id="b" cy=".4"><stop stop-color="#d9c8a6"/><stop offset="1" stop-color="#8d7450"/></radialGradient><radialGradient id="v" r=".72"><stop offset=".6" stop-color="#5a432500"/><stop offset="1" stop-color="#3a2912cc"/></radialGradient><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="2"/><feColorMatrix values="0 0 0 0 .3 0 0 0 0 .22 0 0 0 0 .12 0 0 0 .5 -.12"/></filter></defs><rect width="600" height="720" fill="url(#b)"/>${back}${clothes}<path d="M256 384H344V462Q300 516 256 462Z" fill="${p.skin}"/><path d="M256 412Q300 452 344 412V432Q300 470 256 432Z" fill="#0002"/><path d="M196 252Q196 152 300 152Q404 152 404 252Q404 392 300 422Q196 392 196 252Z" fill="${p.skin}"/>${beard}<path d="M284 262Q276 304 290 312H312" stroke="#6d4a3099" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse cx="256" cy="262" rx="10" ry="8" fill="#33241a"/><ellipse cx="344" cy="262" rx="10" ry="8" fill="#33241a"/><path d="M232 236Q256 222 278 236M322 236Q344 222 368 236" stroke="${p.hair}" stroke-width="8" fill="none" stroke-linecap="round"/><path d="M270 360Q300 ${woman ? 380 : 370} 330 360" stroke="#7a3f33" stroke-width="7" fill="none" stroke-linecap="round"/>${moustache}${top}${hat}<rect width="600" height="720" fill="#8a6a3a" opacity=".22"/><rect width="600" height="720" fill="url(#v)"/><rect width="600" height="720" filter="url(#n)" opacity=".5"/></svg>`,
  };
}

/** Photographie chaque dessin ; rend les JPEG dans le même ordre. */
export async function draw(chrome, pictures) {
  const page = await chrome.newPage();
  const out = [];
  for (const p of pictures) {
    await page.size(p.width, p.height);
    await page.run(`document.open();document.write(${JSON.stringify(`<!doctype html><meta charset=utf-8>${p.html}`)});document.close();document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))).then(()=>1)`);
    out.push(await page.shot("jpeg", 82));
  }
  return out;
}
