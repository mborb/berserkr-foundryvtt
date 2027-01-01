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

/**
 * Tipo de ChatMessage: sempre "base".
 * Tipos de ChatMessage são definidos por documentTypes do sistema;
 * como não declaramos tipos próprios, "roll" (e qualquer número) é
 * inválido neste Foundry e derruba a mensagem. As rolagens vão
 * anexadas em `rolls`, o que o tipo "base" aceita normalmente.
 */
export function tipoChat(_roll = null) {
  return "base";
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
/**
 * Busca as concessões da classe num compêndio de itens quando o item
 * já presente no mundo/ficha não as traz (ex.: classe importada numa
 * versão anterior do módulo — atualizar o compêndio não atualiza o
 * item já importado). Casa por nome e tipo "class".
 */
export async function concessoesDoCompendio(classe, packs = null) {
  const colecoes = packs ?? (typeof game !== "undefined" ? game.packs : null);
  if (!colecoes) return null;
  for (const pack of colecoes) {
    if (pack.documentName !== "Item") continue;
    let indice;
    try { indice = await pack.getIndex(); } catch { continue; }
    const entrada = [...indice].find((e) => e.name === classe.name && e.type === "class");
    if (!entrada) continue;
    const doc = await pack.getDocument(entrada._id);
    const concessoes = doc?.system?.concessoes;
    if (Array.isArray(concessoes) && concessoes.length) {
      return {
        concessoes,
        reino: doc.system.reino,
        destinosDado: doc.system.destinosDado
      };
    }
  }
  return null;
}

export async function aplicarClasse(actor, classe, { feedback = false } = {}) {
  const avisar = (tipo, msg) => {
    if (feedback && typeof ui !== "undefined") ui.notifications[tipo](msg);
  };
  if (!actor || actor.type !== "character" || classe?.type !== "class") {
    avisar("warn", "Aplicar classe: item de classe não encontrado na ficha.");
    return { criados: [], bugigangas: 0, motivo: "sem-classe" };
  }
  let concessoes = Array.isArray(classe.system.concessoes) ? classe.system.concessoes : [];
  let reino = classe.system.reino;
  let destinosDado = classe.system.destinosDado;
  if (!concessoes.length) {
    const doCompendio = await concessoesDoCompendio(classe);
    if (doCompendio) {
      concessoes = doCompendio.concessoes;
      reino = reino || doCompendio.reino;
      destinosDado = destinosDado || doCompendio.destinosDado;
      // Grava no item da ficha para as próximas vezes não dependerem do compêndio.
      try {
        await classe.update({
          "system.concessoes": concessoes,
          "system.reino": reino || classe.system.reino,
          "system.destinosDado": destinosDado || classe.system.destinosDado
        });
      } catch { /* item pode ser somente leitura; seguir com os dados em memória */ }
    }
  }
  if (!concessoes.length) {
    avisar("warn", `Classe ${classe.name}: nenhuma concessão encontrada no item nem em compêndio ativo. Ative o módulo de conteúdo e tente de novo.`);
    return { criados: [], bugigangas: 0, motivo: "sem-concessoes" };
  }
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
  // Idempotência por parte: Bugigangas só uma vez por classe, mesmo que
  // uma tentativa anterior (sem concessões) já tenha marcado a classe.
  const bugigangasJaDadas = (actor.getFlag?.("berserkr", "classesBugigangas") ?? []).includes(classe.id);
  const novos = [];
  let bugigangas = 0;
  for (const c of [...fixos, ...escolhidos]) {
    if (c.bugigangasFormula) {
      if (bugigangasJaDadas) continue;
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
    "system.reino": reino || actor.system.reino,
    "system.destinos.dado": destinosDado || actor.system.destinos?.dado || "d2"
  };
  if (bugigangas) {
    updates["system.bugigangas"] = (actor.system.bugigangas ?? 0) + bugigangas;
    updates["flags.berserkr.classesBugigangas"] =
      [...(actor.getFlag?.("berserkr", "classesBugigangas") ?? []), classe.id];
  }
  const aplicadas = actor.getFlag?.("berserkr", "classesAplicadas") ?? [];
  if (!aplicadas.includes(classe.id)) {
    updates["flags.berserkr.classesAplicadas"] = [...aplicadas, classe.id];
  }
  await actor.update(updates);
  if (criados.length || bugigangas) {
    const lista = criados.map((i) => `<li>${esc(i.name)}</li>`).join("");
    await cartaoChat(actor, `${game.i18n.localize("BERSERKR.ClasseAplicada")}: ${classe.name}`,
      `<ul>${lista}</ul>${bugigangas ? `<p>+${bugigangas} ‡</p>` : ""}`);
    avisar("info", `Classe ${classe.name} aplicada: ${criados.length} item(ns)${bugigangas ? ` e +${bugigangas} ‡` : ""}.`);
    return { criados, bugigangas, motivo: "aplicada" };
  }
  avisar("warn", `Classe ${classe.name} já estava aplicada — nada novo para conceder.`);
  return { criados, bugigangas, motivo: "ja-aplicada" };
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
    const valores = ATRIBUTOS.map((chave) =>
      this.actor.system.atributos?.[chave]?.value ?? 0);
    const indiceMaior = valores.indexOf(Math.max(...valores));
    ctx.atributos = ATRIBUTOS.map((chave, i) => ({
      chave,
      rotulo: game.i18n.localize(ROTULOS[chave]),
      valor: valores[i],
      maior: i === indiceMaior
    }));
    const hp = this.actor.system.hp ?? {};
    ctx.hpPct = hp.max > 0
      ? Math.max(0, Math.min(100, ((hp.value ?? 0) / hp.max) * 100)) : 0;
    ctx.condicoesLista = [
      ["quebrado", "BERSERKR.CondicaoQuebrado"],
      ["sangrando", "BERSERKR.CondicaoSangrando"],
      ["envenenado", "BERSERKR.CondicaoEnvenenado"],
      ["cansado", "BERSERKR.CondicaoCansado"]
    ].map(([chave, rotuloChave]) => ({
      chave,
      rotulo: game.i18n.localize(rotuloChave),
      ativo: !!this.actor.system.condicoesLista?.[chave]
    }));
    ctx.destinosOpcoes = [
      ["danoMaximo", "BERSERKR.DestinoDanoMaximo"],
      ["rerrolagem", "BERSERKR.DestinoRerrolagem"],
      ["menosD6", "BERSERKR.DestinoMenosD6"],
      ["cdMenos4", "BERSERKR.DestinoCdMenos4"],
      ["ignorarCritico", "BERSERKR.DestinoIgnorarCritico"]
    ].map(([chave, rotuloChave]) => ({
      chave,
      rotulo: game.i18n.localize(rotuloChave),
      ativo: !!this.actor.system.destinos?.opcoes?.[chave]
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
    ctx.ragnarokPct = Math.max(0, Math.min(100, ((ctx.ragnarok + 10) / 20) * 100));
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
    html.find(".arma-dano").click(async (ev) => {
      const id = ev.currentTarget.closest("[data-item-id]").dataset.itemId;
      const arma = this.actor.items.get(id);
      if (!arma) return;
      await rolarSimples(this.actor,
        `${game.i18n.localize("BERSERKR.Dano")} — ${arma.name}`,
        arma.system.dano || "d6");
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
      await aplicarClasse(this.actor, classe, { feedback: true });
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
// Robusto no Foundry 14: além do hook renderPause, um MutationObserver
// reaplica a troca sempre que o #pause (re)aparecer no DOM, e o CSS
// troca a imagem via `content` como rede de segurança.
export const PAUSA_IMG = "systems/berserkr/assets/simbolo-pausa-turquesa.png";

export function aplicarSimboloPausa(raiz = null, doc = null) {
  const documento = doc ?? (typeof document !== "undefined" ? document : null);
  const ehElemento = (el) => typeof HTMLElement !== "undefined" && el instanceof HTMLElement;
  const root = ehElemento(raiz) ? raiz
    : ehElemento(raiz?.[0]) ? raiz[0]
    : documento?.querySelector?.("#pause");
  if (!root) return false;
  let img = root.querySelector?.("img");
  if (!img && documento) {
    img = documento.createElement("img");
    root.prepend(img);
  }
  if (img) {
    if (!String(img.getAttribute?.("src") ?? img.src ?? "").includes("simbolo-pausa-turquesa")) {
      img.src = PAUSA_IMG;
    }
    img.classList.add("berserkr-pause-medalhao");
    img.alt = game.i18n.localize("BERSERKR.JogoPausado");
  }
  const legenda = root.querySelector?.("figcaption, .pause-text, span, h3, h4");
  if (legenda) {
    legenda.textContent = game.i18n.localize("BERSERKR.JogoPausado");
    legenda.classList.add("berserkr-pause-texto");
  }
  root.classList?.add("berserkr-pause");
  return true;
}

Hooks.on("renderPause", (app, html) => aplicarSimboloPausa(html));
Hooks.on("pauseGame", (pausado) => { if (pausado) aplicarSimboloPausa(); });
Hooks.once("ready", () => {
  aplicarSimboloPausa();
  if (typeof MutationObserver !== "undefined" && document.body) {
    const observer = new MutationObserver((mutacoes) => {
      for (const m of mutacoes) {
        const alvo = m.target;
        if (alvo?.id === "pause" || alvo?.closest?.("#pause")
            || [...(m.addedNodes ?? [])].some((n) => n.id === "pause" || n.querySelector?.("#pause"))) {
          aplicarSimboloPausa();
          break;
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }
});

// ---------------------------------------------------------------------------
// Dice So Nice (opcional): tema Berserkr nas cores do set oficial —
// dados turquesa vivo com números pretos; d20 preto com números turquesa.
// Sem o módulo, este hook nunca dispara e nada quebra.
export const DSN_COLORSETS = [
  {
    name: "berserkr",
    description: "BERSERKR — Turquesa",
    category: "BERSERKR",
    foreground: "#04282b",
    background: "#19b8b0",
    outline: "none",
    edge: "#04282b",
    texture: "none",
    material: "plastic",
    font: "Berserkr Runes, Georgia, serif"
  },
  {
    name: "berserkr-d20",
    description: "BERSERKR — d20 Preto",
    category: "BERSERKR",
    foreground: "#19b8b0",
    background: "#0a0f10",
    outline: "none",
    edge: "#19b8b0",
    texture: "none",
    material: "plastic",
    font: "Berserkr Runes, Georgia, serif"
  }
];

export function registrarDiceSoNice(dice3d) {
  if (!dice3d?.addColorset) return false;
  try {
    for (const colorset of DSN_COLORSETS) dice3d.addColorset(colorset);
    // Padrão para jogadores novos: global turquesa, d20 preto.
    // API atual (addRole); em versões antigas sem addRole, os temas
    // continuam disponíveis para seleção manual nas configurações.
    dice3d.addRole?.({
      id: "basic",
      defaults: {
        global: { colorset: "berserkr" },
        d20: { colorset: "berserkr-d20" }
      }
    }, { package: "berserkr" });
    return true;
  } catch (err) {
    console.warn("BERSERKR | Dice So Nice: falha ao registrar tema", err);
    return false;
  }
}
Hooks.once("diceSoNiceReady", (dice3d) => registrarDiceSoNice(dice3d));

// ---------------------------------------------------------------------------
// Cena do Ragnarök: botão nas configurações do sistema (só mestre) que
// cria a cena com o tabuleiro colorido de fundo e grid desligado.
// Foundry 14: o fundo da cena vive em levels[0].background.src; o campo
// background:{src} legado é mantido para compatibilidade. Na v0.1.3 a
// cena nascia sem fundo (só o campo legado, ignorado pela v14) — por
// isso criarCenaRagnarok repara uma cena existente sem fundo no level
// em vez de criar outra.
export const RAGNAROK_BG = "systems/berserkr/assets/ragnarok-tabuleiro-colorido.jpg";

/** Dados puros da cena do Ragnarök (exportado para teste headless). */
export function dadosCenaRagnarok() {
  return {
    name: "Ragnarök",
    background: { src: RAGNAROK_BG },
    levels: [{
      name: "Ragnarök",
      background: { src: RAGNAROK_BG },
      elevation: { bottom: 0, top: 4 }
    }],
    width: 1178,
    height: 832,
    padding: 0,
    backgroundColor: "#082224",
    grid: { type: 0, size: 100, distance: 1, units: "m" },
    tokenVision: false,
    fogExploration: false,
    flags: { berserkr: { cenaRagnarok: true } }
  };
}

export const CENA_RAGNAROK = dadosCenaRagnarok();

export async function criarCenaRagnarok() {
  const dados = dadosCenaRagnarok();
  // levels pode vir como array ou coleção embutida (.contents) na v14.
  const niveisDe = (s) => s.levels?.contents ?? s.levels ?? [];
  const fundoLevel = (s) => niveisDe(s)[0]?.background?.src;
  const existente = game.scenes?.find((s) =>
    s.getFlag?.("berserkr", "cenaRagnarok") === true
    || s.background?.src === RAGNAROK_BG
    || fundoLevel(s) === RAGNAROK_BG
    || s.name === dados.name);
  if (existente) {
    if (fundoLevel(existente) === RAGNAROK_BG) {
      ui.notifications.info(game.i18n.localize("BERSERKR.CenaRagnarokExiste"));
      return existente;
    }
    // Cena vazia da v0.1.3 (flag/nome/fundo legado, sem fundo no level):
    // repara no lugar, sem duplicar cena nem level (reaproveita o _id).
    const levelAtual = niveisDe(existente)[0];
    const level = { ...dados.levels[0] };
    if (levelAtual?._id ?? levelAtual?.id) level._id = levelAtual._id ?? levelAtual.id;
    await existente.update({
      background: dados.background,
      levels: [level],
      "flags.berserkr.cenaRagnarok": true
    });
    const chave = "BERSERKR.CenaRagnarokReparada";
    const msg = game.i18n.localize(chave);
    ui.notifications.info(msg === chave
      ? "Cena do Ragnarök reparada: fundo do tabuleiro aplicado."
      : msg);
    return existente;
  }
  const cena = await Scene.create(dados);
  ui.notifications.info(game.i18n.localize("BERSERKR.CenaRagnarokCriada"));
  return cena;
}

class CriarCenaRagnarokMenu extends FormApplication {
  async render() {
    await criarCenaRagnarok();
    return this;
  }
  async _updateObject() {}
}

Hooks.once("init", () => {
  game.settings.registerMenu("berserkr", "criarCenaRagnarok", {
    name: "BERSERKR.CriarCenaRagnarok",
    label: "BERSERKR.CriarCenaRagnarok",
    hint: "BERSERKR.CriarCenaRagnarokHint",
    icon: "fas fa-chess-board",
    type: CriarCenaRagnarokMenu,
    restricted: true
  });
});
