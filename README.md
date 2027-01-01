# BERSERKR para Foundry VTT

![Arte principal](assets/arte-principal.jpg)

Sistema **não oficial** para o Foundry Virtual Tabletop, inspirado em RPG
nórdico no estilo Mörk Borg: ficha escura em turquesa e preto, knotwork,
runas, Destinos, runas de magia e o tracker do Ragnarök entre Odin e Loki.

## Aviso importante

Este repositório contém **apenas código e artes originais/geradas por IA**.
Não inclui texto, classes, itens, monstros, tabelas ou qualquer conteúdo dos
livros de BERSERKR (Slightly Reckless Games) ou de Mörk Borg. Para jogar,
você precisa dos seus próprios livros e deve cadastrar o conteúdo da sua mesa.

Projeto de fã, sem afiliação com a Slightly Reckless Games, com os autores de
Mörk Borg ou com a Foundry Gaming LLC.

## Status

**v0.2.1 — piloto jogável:** ficha de personagem (Características / Equipamentos /
Combate / Sagas), ficha de inimigo, testes d20 + atributo contra CD com
vantagem/desvantagem, Destinos, runas, descanso, aprimoramento, Quebrado,
medidor do Ragnarök (Odin à esquerda, Loki à direita), símbolo de pausa
(corvo e anel de runas), tema Dice So Nice e cena do Ragnarök. PT-BR e EN.

## Changelog

### v0.2.1

- Atributos e medidor do Ragnarök usam recortes da arte gerada no Gemini
  (`assets/d20-turquesa.png`, `assets/d20-preto.png`, `assets/odin.png`,
  `assets/loki.png`) em vez de desenho por CSS: d20 turquesa nos atributos,
  d20 preto no maior atributo, Odin e Loki ilustrados nas pontas do medidor.
- Medidor do Ragnarök contido no cartão em qualquer largura de ficha
  (trilho flexível com largura mínima zero, extremos e botões sempre visíveis).

### v0.2.0

- Ficha de personagem redesenhada a partir de conceitos visuais gerados no
  Gemini: maior atributo em destaque, barra de PV, condições marcáveis
  (Quebrado, Sangrando, Envenenado, Cansado), opções de gasto de Destino
  marcáveis e medidor do Ragnarök em percentual.
- Botão de rolar só o dano da arma, sem o teste de ataque.
- Fonte própria **Berserkr Runes** (OFL 1.1) embarcada em `fonts/` e usada
  nos títulos, no "Jogo Pausado" e nos temas Dice So Nice — sem depender de
  fonte instalada no computador.
- Cena do Ragnarök corrigida para o Foundry 14 (fundo em
  `levels[0].background`): criar de novo repara a cena vazia criada pela
  v0.1.3 em vez de duplicar.

## Dice So Nice (opcional)

Com o módulo **Dice So Nice** instalado e ativo no mundo, o sistema registra
os temas **BERSERKR — Turquesa** (dados turquesa com números pretos) e
**BERSERKR — d20 Preto** (d20 preto com números turquesa), nas cores do set
oficial, e os define como padrão para jogadores novos. Quem já configurou os
próprios dados pode escolher os temas em *Configurações do Dice So Nice →
Aparência → Tema*. Sem o módulo, as rolagens funcionam normalmente no chat.

## Cena do Ragnarök

Em *Configurações do jogo → Configurações do sistema BERSERKR*, o mestre
encontra **Criar cena do Ragnarök**: cria uma cena com o tabuleiro colorido
(Odin turquesa à esquerda, Loki vermelho à direita, faixas Menor/Moderado/
Severo) como fundo e grid desligado, pronta para mover um marcador pelas
casas 1–15 conforme o medidor. A imagem também está em
`assets/ragnarok-tabuleiro-colorido.jpg` para montar a cena manualmente.

## Fonte Berserkr Runes

Os títulos, o texto de "Jogo Pausado" e os números dos temas Dice So Nice
usam a fonte **Berserkr Runes**, display original desenhada
programaticamente para este projeto e embarcada em `fonts/`
(`berserkr-runes.woff2` / `.ttf`). Licença SIL Open Font License 1.1 — ver
`fonts/LICENSE-BerserkrRunes.txt`. Nada para instalar: funciona em qualquer
mundo, para todos os jogadores.

Itens de exemplo devem ser cadastrados por você a partir do seu livro —
este sistema não traz conteúdo de nenhum livro.

## Licença

Código sob licença MIT. Fonte Berserkr Runes sob SIL OFL 1.1 (ver
`fonts/LICENSE-BerserkrRunes.txt`). Artes e conceitos visuais gerados por IA
(Gemini) a pedido do autor do projeto: conceitos da ficha de personagem, o
tabuleiro do Ragnarök colorido, o símbolo de pausa (corvo e anel de runas)
  e os recortes de d20/Odin/Loki usados na ficha.
