// BERSERKR para Foundry VTT — código original, sem conteúdo de livros.
// Mecânicas implementadas a partir das regras gerais do jogo:
// teste d20 + atributo contra CD, Destinos, runas, descanso, aprimoramento
// e o medidor do Ragnarök (esquerda = Odin, direita = Loki).

export const ATRIBUTOS = ["fortitude", "forca", "astucia", "agilidade", "esperteza"];
export const ROTULOS = {
  fortitude: "BERSERKR.AtributoFortitude",
  forca: "BERSERKR.AtributoForca",
  astucia: "BERSERKR.AtributoAstucia",
  agilidade: "BERSERKR.AtributoAgilidade",
  esperteza: "BERSERKR.AtributoEsperteza"
};

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Monta a fórmula de um teste conforme vantagem/desvantagem. */
export function formulaTeste(atributo, modo = "normal", bonus = 0) {
  const base = modo === "vantagem" ? "2d20kh1" : modo === "desvantagem" ? "2d20kl1" : "1d20";
  const total = (Number(atributo) || 0) + (Number(bonus) || 0);
  return total === 0 ? base : `${base} ${total >= 0 ? "+" : "-"} ${Math.abs(total)}`;
}

/** Classifica o resultado de um teste. */
export function classificarTeste(total, cd, dadoNatural) {
  if (dadoNatural === 20) return "critico";
  if (dadoNatural === 1) return "desastre";
  return total >= cd ? "sucesso" : "falha";
}

/** Limite diário de runas: Astúcia + d4 (mínimo 0). */
export function limiteRunas(astucia, rolagemD4) {
  return Math.max(0, (Number(astucia) || 0) + (Number(rolagemD4) || 0));
}

/** Tipo válido de ChatMessage no Foundry 14 (string, nunca número). */
export function tipoChat(roll = null) {
  return roll ? "roll" : "base";
}

async function cartaoChat(actor, titulo, corpo, roll = null) {
  const dados = {
    user: game.user.id,
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="berserkr-card"><div class="berserkr-card-runes">ᚱ ᚨ ᚷ ᚾ ᚨ ᚱ ᛟ ᚲ</div>
      <h3>${esc(titulo)}</h3>${corpo}</div>`,
    rolls: roll ? [roll] : [],
    type: tipoChat(roll)
  };
  return ChatMessage.create(dados);
}

export async function rolarTeste(actor, atributoChave, { cdPadrao = 12, rotulo = null } = {}) {
  const valor = actor.system.atributos?.[atributoChave]?.value ?? 0;
  const nome = rotulo ?? game.i18n.localize(ROTULOS[atributoChave]);
  const conteudo = `
    <form class="berserkr-dialog">
      <div class="form-group"><label>${game.i18n.localize("BERSERKR.CD")}</label>
        <input type="number" name="cd" value="${cdPadrao}" min="6" max="30"/></div>
      <div class="form-group"><label>${game.i18n.localize("BERSERKR.Bonus")}</label>
        <input type="number" name="bonus" value="0"/></div>
      <div class="form-group"><label>Modo</label>
        <select name="modo">
          <option value="normal">${game.i18n.localize("BERSERKR.Normal")}</option>
          <option value="vantagem">${game.i18n.localize("BERSERKR.Vantagem")}</option>
          <option value="desvantagem">${game.i18n.localize("BERSERKR.Desvantagem")}</option>
        </select></div>
    </form>`;
  return new Promise((resolve) => {
    new Dialog({
      title: `${game.i18n.localize("BERSERKR.Teste")} de ${nome}`,
      content: conteudo,
      buttons: {
        rolar: {
          icon: '<i class="fas fa-dice-d20"></i>',
          label: game.i18n.localize("BERSERKR.Rolar"),
          callback: async (html) => {
            const form = html[0].querySelector("form");
            const cd = Number(form.cd.value) || 12;
            const bonus = Number(form.bonus.value) || 0;
            const modo = form.modo.value;
            const roll = await new Roll(formulaTeste(valor, modo, bonus)).evaluate();
            const natural = roll.dice[0]?.results?.find((r) => r.active)?.result ?? null;
            const classe = classificarTeste(roll.total, cd, natural);
            const texto = {
              critico: game.i18n.localize("BERSERKR.Critico"),
              desastre: game.i18n.localize("BERSERKR.Desastre"),
              sucesso: game.i18n.localize("BERSERKR.Sucesso"),
              falha: game.i18n.localize("BERSERKR.Falha")
            }[classe];
            await cartaoChat(actor, `${nome} — CD ${cd}`,
              `<div class="berserkr-result ${classe}">${roll.total}</div>
               <div class="berserkr-verdict ${classe}">${texto}</div>
               <div class="berserkr-formula">${esc(roll.formula)}</div>`, roll);
            resolve({ roll, classe, cd });
          }
        },
        cancelar: { label: game.i18n.localize("BERSERKR.Cancelar"), callback: () => resolve(null) }
      },
      default: "rolar"
    }, { classes: ["berserkr-window", "berserkr-dialog-window"], width: 360 }).render(true);
  });
}

async function rolarSimples(actor, titulo, formula, extra = "") {
  const roll = await new Roll(formula).evaluate();
  await cartaoChat(actor, titulo,
    `<div class="berserkr-result">${roll.total}</div>
     <div class="berserkr-formula">${esc(formula)}</div>${extra}`, roll);
  return roll;
}

/**
 * Concede ao personagem o que o item de classe declarar em
 * system.concessoes (dados vêm do item/compêndio, não do código):
 * itens fixos, um item sorteado por grupo de escolha (ex.: d6),
 * quantidades roladas e Bugigangas. Idempotente por nome+origem.
 */
export async function aplicarClasse(actor, classe) {
  if (!actor || actor.type !== "character" || classe?.type !== "class") return [];
  const concessoes = Array.isArray(classe.system.concessoes) ? classe.system.concessoes : [];
  const jaTem = (nome) => actor.items.some((i) =>
    i.name === nome && i.getFlag?.("berserkr", "origemClasse") === classe.id);
  const grupos = {};
  const fixos = [];
  for (const c of concessoes) {
    if (c.escolhaGrupo) (grupos[c.escolhaGrupo] ??= []).push(c);
    else fixos.push(c);
  }
  const escolhidos = [];
  for (const lista of Object.values(grupos)) {
    if (lista.some((c) => jaTem(c.name))) continue;
    const roll = await new Roll(`1d${lista.length}`).evaluate();
    escolhidos.push(lista[Math.max(0, Math.min(lista.length - 1, roll.total - 1))]);
  }
  const jaAplicada = (actor.getFlag?.("berserkr", "classesAplicadas") ?? []).includes(classe.id);
  const novos = [];
  let bugigangas = 0;
  for (const c of [...fixos, ...escolhidos]) {
    if (c.bugigangasFormula) {
      if (jaAplicada) continue;
      const r = await new Roll(c.bugigangasFormula).evaluate();
      bugigangas += r.total;
      continue;
    }
    if (!c.name || !c.type || jaTem(c.name)) continue;
    const system = foundry.utils.deepClone(c.system ?? {});
    if (c.quantidadeFormula) {
      const r = await new Roll(c.quantidadeFormula).evaluate();
      system.quantidade = r.total;
    }
    novos.push({
      name: c.name, type: c.type,
      img: c.img || `systems/berserkr/assets/icons/${c.type}.svg`,
      system, flags: { berserkr: { origemClasse: classe.id } }
    });
  }
  const criados = novos.length
    ? await actor.createEmbeddedDocuments("Item", novos) : [];
  const updates = {
    "system.classe": classe.name,
    "system.reino": classe.system.reino || actor.system.reino,
    "system.destinos.dado": classe.system.destinosDado || actor.system.destinos?.dado || "d2"
  };
  if (bugigangas) updates["system.bugigangas"] = (actor.system.bugigangas ?? 0) + bugigangas;
  if (!jaAplicada) {
    updates["flags.berserkr.classesAplicadas"] =
      [...(actor.getFlag?.("berserkr", "classesAplicadas") ?? []), classe.id];
  }
  await actor.update(updates);
  if (criados.length || bugigangas) {
    const lista = criados.map((i) => `<li>${esc(i.name)}</li>`).join("");
    await cartaoChat(actor, `${game.i18n.localize("BERSERKR.ClasseAplicada")}: ${classe.name}`,
      `<ul>${lista}</ul>${bugigangas ? `<p>+${bugigangas} ‡</p>` : ""}`);
  }
  return criados;
}

class BerserkrActorSheet extends ActorSheet {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["berserkr", "sheet", "actor"],
      width: 720, height: 820,
      tabs: [{ navSelector: ".sheet-tabs", contentSelector: ".sheet-body", initial: "caracteristicas" }]
    });
  }
  get template() {
    return `systems/berserkr/templates/actor-${this.actor.type}.hbs`;
  }
  getData() {
    const ctx = super.getData();
    ctx.system = this.actor.system;
    ctx.atributos = ATRIBUTOS.map((chave) => ({
      chave,
      rotulo: game.i18n.localize(ROTULOS[chave]),
      valor: this.actor.system.atributos?.[chave]?.value ?? 0
    }));
    const itens = this.actor.items.contents;
    ctx.armas = itens.filter((i) => i.type === "weapon");
    ctx.armaduras = itens.filter((i) => i.type === "armor");
    ctx.equipamentos = itens.filter((i) => i.type === "gear");
    ctx.runasItens = itens.filter((i) => i.type === "rune");
    ctx.classes = itens.filter((i) => i.type === "class");
    ctx.caracteristicas = itens.filter((i) => i.type === "feat");
    const forca = this.actor.system.atributos?.forca?.value ?? 0;
    ctx.cargaMax = forca + 8;
    ctx.defesaCD = 12;
    ctx.cargaAtual = itens
      .filter((i) => ["weapon", "armor", "gear"].includes(i.type))
      .reduce((s, i) => s + (Number(i.system.quantidade) || 1), 0);
    ctx.ragnarok = game.settings.get("berserkr", "ragnarok");
    ctx.isGM = game.user.isGM;
    return ctx;
  }
  activateListeners(html) {
    super.activateListeners(html);
    if (!this.isEditable) return;
    html.find(".atributo-rolar").click((ev) =>
      rolarTeste(this.actor, ev.currentTarget.dataset.atributo));
    html.find(".item-create").click(async (ev) => {
      const tipo = ev.currentTarget.dataset.type;
      await this.actor.createEmbeddedDocuments("Item", [{
        name: game.i18n.localize(`TYPES.Item.${tipo}`), type: tipo,
        img: `systems/berserkr/assets/icons/${tipo}.svg`
      }]);
    });
    html.find(".item-edit").click((ev) => {
      const id = ev.currentTarget.closest("[data-item-id]").dataset.itemId;
      this.actor.items.get(id)?.sheet.render(true);
    });
    html.find(".item-delete").click(async (ev) => {
      const id = ev.currentTarget.closest("[data-item-id]").dataset.itemId;
      await this.actor.deleteEmbeddedDocuments("Item", [id]);
    });
    html.find(".item-equip").click(async (ev) => {
      const id = ev.currentTarget.closest("[data-item-id]").dataset.itemId;
      const item = this.actor.items.get(id);
      await item.update({ "system.equipado": !item.system.equipado });
    });
    html.find(".arma-atacar").click(async (ev) => {
      const id = ev.currentTarget.closest("[data-item-id]").dataset.itemId;
      const arma = this.actor.items.get(id);
      const atributo = arma.system.distancia ? "astucia" : "forca";
      const resultado = await rolarTeste(this.actor, atributo, { rotulo: arma.name });
      if (resultado && ["sucesso", "critico"].includes(resultado.classe)) {
        await rolarSimples(this.actor,
          `${game.i18n.localize("BERSERKR.Dano")} — ${arma.name}`,
          arma.system.dano || "d6");
      }
    });
    html.find(".runa-conjurar").click(async (ev) => {
      const id = ev.currentTarget.closest("[data-item-id]").dataset.itemId;
      const runa = this.actor.items.get(id);
      const usos = this.actor.system.runas;
      if ((usos?.value ?? 0) <= 0) return ui.notifications.warn(game.i18n.localize("BERSERKR.SemRunas"));
      await this.actor.update({ "system.runas.value": usos.value - 1 });
      const resultado = await rolarTeste(this.actor, "esperteza", { cdPadrao: 12, rotulo: runa.name });
      if (resultado && ["falha", "desastre"].includes(resultado.classe)) {
        const hp = this.actor.system.hp;
        await this.actor.update({ "system.hp.value": hp.value - 1 });
        ui.notifications.warn(`${runa.name}: −1 PV`);
      }
    });
    html.find(".classe-aplicar").click(async (ev) => {
      const id = ev.currentTarget.closest("[data-item-id]").dataset.itemId;
      const classe = this.actor.items.get(id);
      if (classe) await aplicarClasse(this.actor, classe);
    });
    html.find(".acao-defender").click(() =>
      rolarTeste(this.actor, "agilidade", { rotulo: game.i18n.localize("BERSERKR.Defender") }));
    html.find(".acao-aparar").click(() =>
      rolarTeste(this.actor, "fortitude", { cdPadrao: 15, rotulo: game.i18n.localize("BERSERKR.Aparar") }));
    html.find(".acao-quebrado").click(() =>
      rolarSimples(this.actor, game.i18n.localize("BERSERKR.Quebrado"), "1d6",
        `<p>Consulte a tabela de Quebrado no seu livro.</p>`));
    html.find(".acao-destino").click(async () => {
      const d = this.actor.system.destinos;
      if ((d?.value ?? 0) <= 0) return ui.notifications.warn(game.i18n.localize("BERSERKR.SemDestinos"));
      await this.actor.update({ "system.destinos.value": d.value - 1 });
      await cartaoChat(this.actor, game.i18n.localize("BERSERKR.GastarDestino"),
        `<p>${esc(this.actor.name)} gastou 1 Destino (${d.value - 1} restantes).</p>`);
    });
    html.find(".acao-descansar").click(() => this._descansar());
    html.find(".acao-melhorar").click(() => this._melhorar());
    html.find(".ragnarok-mover").click(async (ev) => {
      if (!game.user.isGM) return;
      const delta = Number(ev.currentTarget.dataset.delta) || 0;
      const atual = game.settings.get("berserkr", "ragnarok");
      const novo = Math.max(-10, Math.min(10, atual + delta));
      await game.settings.set("berserkr", "ragnarok", novo);
      this.render(false);
    });
  }
  async _descansar() {
    const tipo = await new Promise((resolve) => {
      new Dialog({
        title: game.i18n.localize("BERSERKR.Descansar"),
        content: `<p>${game.i18n.localize("BERSERKR.DescansoCurto")}<br/>${game.i18n.localize("BERSERKR.DescansoLongo")}</p>`,
        buttons: {
          curto: { label: "Curto (d4)", callback: () => resolve("curto") },
          longo: { label: "Longo (d6)", callback: () => resolve("longo") },
          cancelar: { label: game.i18n.localize("BERSERKR.Cancelar"), callback: () => resolve(null) }
        },
        default: "curto"
      }, { classes: ["berserkr-window"] }).render(true);
    });
    if (!tipo) return;
    const roll = await rolarSimples(this.actor,
      game.i18n.localize("BERSERKR.Descansar"), tipo === "curto" ? "1d4" : "1d6");
    const hp = this.actor.system.hp;
    const updates = { "system.hp.value": Math.min(hp.max, hp.value + roll.total) };
    if (tipo === "longo") {
      const dado = this.actor.system.destinos?.dado || "d2";
      const destinoRoll = await new Roll(`1${dado}`).evaluate();
      updates["system.destinos.value"] = destinoRoll.total;
      const astucia = this.actor.system.atributos?.astucia?.value ?? 0;
      const runaRoll = await new Roll("1d4").evaluate();
      const limite = limiteRunas(astucia, runaRoll.total);
      updates["system.runas.max"] = limite;
      updates["system.runas.value"] = limite;
    }
    await this.actor.update(updates);
  }
  async _melhorar() {
    const hp = this.actor.system.hp;
    const rollPV = await new Roll("6d10").evaluate();
    const updates = {};
    let linhas = [`PV: 6d10 = ${rollPV.total} (máx. atual ${hp.max})`];
    if (rollPV.total >= hp.max) {
      const ganho = await new Roll("1d6").evaluate();
      updates["system.hp.max"] = hp.max + ganho.total;
      updates["system.hp.value"] = hp.value + ganho.total;
      linhas.push(`PV máximos +${ganho.total}`);
    }
    for (const chave of ATRIBUTOS) {
      const atual = this.actor.system.atributos[chave].value;
      const r = await new Roll("1d6").evaluate();
      let novo = atual;
      if (r.total === 1) novo = Math.max(-3, atual - 1);
      else if (r.total >= atual) novo = Math.min(6, atual + 1);
      if (novo !== atual) updates[`system.atributos.${chave}.value`] = novo;
      linhas.push(`${game.i18n.localize(ROTULOS[chave])}: d6=${r.total} (${atual} → ${novo})`);
    }
    if (Object.keys(updates).length) await this.actor.update(updates);
    await cartaoChat(this.actor, game.i18n.localize("BERSERKR.Melhorar"),
      `<ul>${linhas.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`, rollPV);
  }
}

class BerserkrItemSheet extends ItemSheet {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["berserkr", "sheet", "item"], width: 520, height: 560
    });
  }
  get template() { return "systems/berserkr/templates/item.hbs"; }
  getData() {
    const ctx = super.getData();
    ctx.system = this.item.system;
    ctx.tipo = this.item.type;
    return ctx;
  }
}

Hooks.once("init", () => {
  console.log("BERSERKR | inicializando sistema");
  game.settings.register("berserkr", "ragnarok", {
    name: "Medidor do Ragnarök",
    hint: "Negativo = Odin (esquerda), positivo = Loki (direita), 0 = centro.",
    scope: "world", config: true, type: Number, default: 0,
    range: { min: -10, max: 10, step: 1 }
  });
  Actors.unregisterSheet("core", ActorSheet);
  Actors.registerSheet("berserkr", BerserkrActorSheet, { makeDefault: true });
  Items.unregisterSheet("core", ItemSheet);
  Items.registerSheet("berserkr", BerserkrItemSheet, { makeDefault: true });
  Handlebars.registerHelper("sinal", (v) => (Number(v) >= 0 ? `+${v}` : `${v}`));
  Handlebars.registerHelper("eq", (a, b) => a === b);
});

// Ao arrastar/soltar uma classe num personagem, concede o conteúdo dela.
Hooks.on("createItem", async (item) => {
  const actor = item.parent;
  if (actor?.documentName === "Actor" && item.type === "class") {
    await aplicarClasse(actor, item);
  }
});

// Medalhão do corvo como símbolo de jogo pausado (asset do sistema,
// funciona em qualquer mundo, com ou sem módulo de conteúdo).
Hooks.on("renderPause", (app, html) => {
  const root = html instanceof HTMLElement ? html : html?.[0];
  const img = root?.querySelector?.("img") ?? document.querySelector("#pause img");
  if (img) {
    img.src = "systems/berserkr/assets/simbolo-pausa-turquesa.png";
    img.classList.add("berserkr-pause-medalhao");
    img.alt = game.i18n.localize("BERSERKR.JogoPausado");
  }
  const legenda = root?.querySelector?.("figcaption, .pause-text, span")
    ?? document.querySelector("#pause figcaption");
  if (legenda) {
    legenda.textContent = game.i18n.localize("BERSERKR.JogoPausado");
    legenda.classList.add("berserkr-pause-texto");
  }
});
