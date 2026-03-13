# Curso: Hover Player da Speechify

> Tudo que voce precisa saber pra resolver o teste funcional.
> Cada modulo tem uma explicacao curta + exercicios praticos.
> Tente resolver antes de olhar a resolucao. Se travar, a resolucao esta logo abaixo.

---

## Modulo 0 — Mapa da missao

O Hover Player e um botao de play que aparece ao lado de um paragrafo quando o usuario passa o mouse por cima. Ao clicar, ele le o texto em voz alta usando a Web Speech API.

### Fluxo em 3 passos

```
1. PARSER         2. HOOK                    3. COMPONENTE
parser.ts         hook.ts                    HoverPlayer.tsx

Percorre o HTML   Escuta o mouse e           Renderiza o botao
e retorna uma     detecta qual paragrafo     de play na posicao
lista de          esta sob o cursor.         certa. Ao clicar,
paragrafos        Retorna coordenadas.       chama speechify().
legiveis.
```

### Arquivos: o que editar vs o que ja esta pronto

| Arquivo | O que fazer |
|---------|-------------|
| `src/lib/parser.ts` | **IMPLEMENTAR** `getTopLevelReadableElementsOnPage` (a `IGNORE_LIST` ja esta definida) |
| `src/lib/hook.ts` | **IMPLEMENTAR** `isPointInsideElement`, `getLineHeightOfFirstLine`, `useHoveredParagraphCoordinate` |
| `src/lib/HoverPlayer.tsx` | **IMPLEMENTAR** o componente `HoverPlayer` |
| `src/lib/play.ts` | **JA PRONTO** — funcao `speechify(element)` que faz o text-to-speech |
| `src/lib/hook.ts` | **JA PRONTO** — `getElementBounds(elem)` (calcula coordenadas absolutas), tipo `HoveredElementInfo` |
| `src/lib/HoverPlayer.tsx` | **JA PRONTO** — componente `PlayButton` (SVG do botao de play) |
| `index.html` | **NAO MEXER** — HTML que o parser processa |
| `src/main.tsx` | **NAO MEXER** — renderiza `<HoverPlayer />` dentro de `#root` |

### Comandos

```bash
npm run dev        # abre o dev server (use browser Chromium)
npm test           # roda testes unitarios (parser + hook)
npm run playwright # roda testes de integracao (browser automatizado)
```

---

## Modulo 1 — O DOM e uma arvore

O parser precisa percorrer o HTML pra achar paragrafos. Pra isso, precisa entender o DOM.

Abra qualquer pagina no Chrome, aperte F12 e va no Console.

O HTML que voce ve no browser e representado internamente como uma arvore de objetos chamada **DOM**.
Cada tag vira um **no** (node). Cada no pode ter filhos.

```
body
 +-- div#root
 +-- div#content-1
      +-- article
           +-- header
           |    +-- h1
           |    +-- span
           |         +-- address
           +-- section
                +-- div
                     +-- p
                     +-- blockquote
                     +-- p
```

### Propriedades importantes de um no

| Propriedade         | O que retorna                                      |
|---------------------|----------------------------------------------------|
| `el.tagName`        | Nome da tag em MAIUSCULO: `"DIV"`, `"P"`, `"SPAN"` |
| `el.children`       | Filhos que sao **elementos** (ignora texto puro)    |
| `el.childNodes`     | **Todos** os filhos (inclui nos de texto)           |
| `el.textContent`    | Todo o texto dentro do elemento, recursivamente     |
| `el.parentElement`  | O pai do elemento                                   |

### Exercicio 1.1 — Explorando a arvore

Cole isso no console do seu index.html (rode `npm run dev` primeiro):

```js
// Pegue o body
const body = document.body;

// Quantos filhos-elemento o body tem?
console.log(body.children.length);

// Qual a tag do primeiro filho?
console.log(body.children[0].tagName);

// E o textContent do h1?
console.log(document.querySelector('h1').textContent);
```

### Exercicio 1.2 — children vs childNodes

```js
const div = document.createElement('div');
div.innerHTML = '<p>Oi</p> texto solto <p>Tchau</p>';

// children = so elementos
console.log(div.children.length); // → 2 (dois <p>)

// childNodes = tudo (incluindo texto entre as tags)
console.log(div.childNodes.length); // → 3 (p, texto, p)
```

**Ponto-chave:** Quando o HTML tem espacos entre tags, `childNodes` inclui nos de texto "vazios" (so whitespace). `children` ignora esses.

---

## Modulo 2 — Percorrendo a arvore (recursao)

A funcao `getTopLevelReadableElementsOnPage` precisa percorrer toda a arvore do DOM. Pra isso voce precisa de **recursao**.

### O padrao: percorrer todos os filhos

```js
function visitAll(element) {
  console.log(element.tagName);
  for (const child of element.children) {
    visitAll(child);
  }
}

// Teste:
visitAll(document.body);
```

### Exercicio 2.1 — Coletando elementos com filtro

```js
// Colete todos os <p> da pagina SEM usar querySelectorAll.
// Use recursao.

function collectParagraphs(element, result = []) {
  if (element.tagName === 'P') {
    result.push(element);
  }
  for (const child of element.children) {
    collectParagraphs(child, result);
  }
  return result;
}

console.log(collectParagraphs(document.body));
```

### Exercicio 2.2 — Filtrando com blocklist

```js
const IGNORE = ['H1','H2','H3','H4','H5','H6','BUTTON','LABEL','SPAN','IMG','PRE','SCRIPT'];

function collectReadable(element, result = []) {
  if (IGNORE.includes(element.tagName)) return result;

  if (element.textContent.trim() !== '') {
    result.push(element);
  }

  // Mas espera — isso pega TODOS os niveis, nao so o "top level"...
  // Continue pro Modulo 3 pra resolver isso.

  for (const child of element.children) {
    collectReadable(child, result);
  }
  return result;
}
```

---

## Modulo 3 — A logica do "Top Level Readable Element"

Este e o coracao do parser. E o que voce vai implementar em `src/lib/parser.ts`.

### As 4 regras

**Regra 1 — Tem texto:** O elemento precisa ter `textContent` nao vazio.

**Regra 2 — Nao esta na blocklist:** Nao pode ser H1-H6, BUTTON, LABEL, SPAN, IMG, PRE, SCRIPT.

**Regra 3 — Sobe pro pai ("unico filho"):** Se um pai tem **um unico filho-elemento**, sobe pro pai. Repete ate o pai ter mais de 1 filho.

**Regra 4 — Nao contem outro top-level:** Um top-level nao pode conter outro top-level dentro dele.

### Regra 3 na pratica — "sobe pro pai"

```html
<div>                    <!-- 1 filho → sobe pra ca -->
  <blockquote>           <!-- 1 filho → sobe -->
    <p>Texto aqui</p>    <!-- texto! candidato original -->
  </blockquote>
</div>
```

Resultado: o `<div>` e o top-level readable, nao o `<p>`.

**Por que?** Cada ancestral tem apenas 1 filho-elemento, entao o conteudo e "o mesmo". Subir ate o ponto onde o pai tem mais de 1 filho garante que voce captura o bloco inteiro.

### Regra 4 na pratica — "nao contem outro top-level"

Pense em **bonecas russas (matrioskas)**. Se uma boneca grande contem bonecas menores que sao top-level, a grande nao pode ser top-level tambem — senao voce leria o mesmo texto duas vezes.

**Passo a passo com exemplo:**

```html
<div id="content-1">
  <article>
    <header>
      <h1>Titulo</h1>          <!-- blocklist → ignorado -->
      <span>                     <!-- blocklist → ignorado -->
        <address>John Doe</address>
      </span>
    </header>
    <section>
      <div>
        <p>Texto A</p>
        <blockquote>Texto B</blockquote>
        <p>Texto C</p>
      </div>
    </section>
  </article>
</div>
```

Analise de baixo pra cima:

- `<address>`: tem texto, nao esta na blocklist. Pai `<span>` esta na blocklist, entao nao sobe. **Mas** `<address>` e filho unico de `<span>` (que e ignorado)... Na pratica, `<span>` esta na IGNORE_LIST, entao nem entramos nele durante o parse. O `<address>` nao e alcancado.
- `<p>Texto A`: tem texto, nao esta na blocklist. Pai `<div>` tem 3 filhos → para aqui. **Top-level: `<p>`**
- `<blockquote>Texto B`: mesmo raciocinio. **Top-level: `<blockquote>`**
- `<p>Texto C`: mesmo raciocinio. **Top-level: `<p>`**
- `<div>`: tem texto? Sim (contem texto dos filhos). Mas contem 3 top-levels dentro dele → **regra 4: nao e top-level**.
- `<section>`: tem 1 filho (`<div>`). Mas `<div>` nao e top-level (regra 4 eliminou ele). E `<section>` tambem contem top-levels dentro → **nao e top-level**.
- `<article>` e `#content-1`: mesma logica → **nao sao top-level**.

**Resultado final:** 3 top-levels — `<p>Texto A`, `<blockquote>Texto B`, `<p>Texto C`.

### Contra-exemplo: quando a regra 3 FAZ o elemento grande virar top-level

```html
<article>
  <blockquote>
    <div>
      <p>hello world</p>
    </div>
  </blockquote>
</article>
```

- `<p>`: tem texto. Pai `<div>` tem 1 filho → sobe.
- `<div>`: pai `<blockquote>` tem 1 filho → sobe.
- `<blockquote>`: pai `<article>` tem 1 filho → sobe.
- `<article>`: pai (ex: body ou outro container) tem mais de 1 filho → para.

**Top-level: `<article>`**. Aqui a regra 4 nao se aplica porque nao ha OUTROS top-levels dentro — `<article>` E o unico. A regra 3 "absorveu" tudo pra cima.

### Exercicio 3.1 — Entendendo "unico filho"

```js
// Dado este HTML, qual e o top-level readable?
const div = document.createElement('div');
div.innerHTML = `
  <article>
    <blockquote>
      <div>
        <p>hello world</p>
      </div>
    </blockquote>
  </article>
`;
document.body.appendChild(div);

// article → 1 filho (blockquote)
// blockquote → 1 filho (div)
// div → 1 filho (p)
// p → tem texto!

// Subindo: p ← div(1 filho) ← blockquote(1 filho) ← article(1 filho)
// Resposta: <article> e o top-level readable.

// Limpe depois:
div.remove();
```

### Exercicio 3.2 — Implementando o parser

**Estrategia (bottom-up):**

1. Ache todos os nos-folha que tem texto e nao estao na blocklist
2. Pra cada folha, suba enquanto o pai tiver apenas 1 filho-elemento
3. O elemento mais alto dessa cadeia e o candidato
4. Remova duplicatas (se dois filhos subirem pro mesmo pai)

**Tente primeiro!** Use o esqueleto abaixo como guia:

```js
const IGNORE = ['H1','H2','H3','H4','H5','H6','BUTTON','LABEL','SPAN','IMG','PRE','SCRIPT'];

function hasText(el) {
  // TODO: checar se textContent nao e vazio
}

function isBlocked(el) {
  // TODO: checar se esta na IGNORE list
}

function getLeaves(el, result = []) {
  // TODO: pular se bloqueado
  // TODO: filtrar filhos bloqueados
  // TODO: se nao tem filhos validos e tem texto → e folha
  // TODO: senao, recursar nos filhos
}

function climbToTopLevel(el) {
  // TODO: subir enquanto pai tem 1 unico filho-elemento
  // TODO: parar no body
}

// TODO: coletar folhas, subir, remover duplicatas
```

---

**Resolucao:**

```js
const IGNORE = ['H1','H2','H3','H4','H5','H6','BUTTON','LABEL','SPAN','IMG','PRE','SCRIPT'];

function hasText(el) {
  return el.textContent.trim().length > 0;
}

function isBlocked(el) {
  return IGNORE.includes(el.tagName);
}

function getLeaves(el, result = []) {
  if (isBlocked(el)) return result;

  const elementChildren = Array.from(el.children).filter(c => !isBlocked(c));

  if (elementChildren.length === 0 && hasText(el)) {
    result.push(el);
  } else {
    for (const child of elementChildren) {
      getLeaves(child, result);
    }
  }
  return result;
}

function climbToTopLevel(el) {
  let current = el;
  while (
    current.parentElement &&
    current.parentElement.tagName !== 'BODY' &&
    current.parentElement.children.length === 1
  ) {
    current = current.parentElement;
  }
  return current;
}

const leaves = getLeaves(document.body);
const topLevels = [...new Set(leaves.map(climbToTopLevel))];
console.log(topLevels);
```

> **Nota:** Esta e UMA abordagem possivel. Os testes sao a fonte da verdade.

### Exercicio 3.3 — Implementar no arquivo real

Agora abra `src/lib/parser.ts` e implemente `getTopLevelReadableElementsOnPage`.

A `IGNORE_LIST` ja esta definida no arquivo. Voce so precisa preencher o corpo da funcao.

Rode `npm test` e veja os 4 testes de parser passarem:
- retorna top-level quando descendente e no de texto
- retorna top-level com unico descendente paragrafo
- ignora elementos da blocklist
- ignora nos de texto vazios

---

## Modulo 4 — Coordenadas no browser

Agora que voce sabe QUAIS elementos sao legiveis, precisa saber ONDE eles estao na tela, porque o play button precisa aparecer na posicao exata do paragrafo que o usuario esta hovering.

O parser te deu uma lista de elementos. Mas pra renderizar o botao ao lado de um deles, voce precisa de duas coisas:
                                                     
1. Detectar qual paragrafo o mouse esta em cima — precisa comparar a posicao do mouse com as coordenadas de cada elemento.
2. Posicionar o div do player — precisa saber o top e left do paragrafo pra colocar o botao ali com position: absolute.                                                               

Sem coordenadas, voce tem uma lista de elementos mas nao sabe onde colocar nada na tela.

### getBoundingClientRect()

```js
const p = document.querySelector('#paragraph-lorem-ipsum');
const rect = p.getBoundingClientRect();

console.log(rect.top);    // distancia do topo da VIEWPORT
console.log(rect.left);   // distancia da esquerda da VIEWPORT
console.log(rect.width);
console.log(rect.height);
```

**Cuidado:** `getBoundingClientRect` retorna posicao relativa a **viewport** (area visivel). Se a pagina tem scroll, voce precisa somar `window.scrollY` e `window.scrollX` pra ter a posicao **absoluta** na pagina.

```js
const rect = p.getBoundingClientRect();
const absoluteTop = rect.top + window.scrollY;
const absoluteLeft = rect.left + window.scrollX;
```

> **Nota importante:** A funcao `getElementBounds` em `hook.ts` **ja faz esse calculo pra voce**. Ela retorna `{ x, y, top, left, width, height }` com coordenadas absolutas. Use ela na implementacao do hook.

### Exercicio 4.1 — Ponto dentro de um elemento?

Dado um ponto `{x, y}` e um elemento, como saber se o ponto esta dentro?

**Tente primeiro!** Cole no console (junto com a funcao `getElementBounds` acima):

```js
function getElementBounds(elem) {
  const bounds = elem.getBoundingClientRect();
  const top = bounds.top + window.scrollY;
  const left = bounds.left + window.scrollX;
  return { top, left, width: bounds.width, height: bounds.height };
}

function isPointInsideElement(coordinate, element) {
  // TODO: pegar bounds do elemento usando getElementBounds
  // TODO: calcular right (left + width) e bottom (top + height)
  // TODO: checar se coordinate.x esta entre left e right
  // TODO: checar se coordinate.y esta entre top e bottom
}

// Teste:
const p = document.querySelector('#paragraph-lorem-ipsum');
const bounds = getElementBounds(p);

// Ponto no centro (deve ser true):
console.log(isPointInsideElement(
  { x: bounds.left + bounds.width/2, y: bounds.top + bounds.height/2 },
  p
));

// Ponto fora (deve ser false):
console.log(isPointInsideElement({ x: -10, y: -10 }, p));
```

---

**Resolucao:**

```js
function isPointInsideElement(coordinate, element) {
  const { top, left, width, height } = getElementBounds(element);
  const right = left + width;
  const bottom = top + height;

  const { x, y } = coordinate;

  const isInsideHorizontally = x >= left && x <= right;
  const isInsideVertically = y >= top && y <= bottom;

  return isInsideHorizontally && isInsideVertically;
}
```

### Exercicio 4.2 — Altura da primeira linha

A funcao `getLineHeightOfFirstLine` precisa retornar a altura da primeira linha de texto. O play button usa essa altura pra se dimensionar e ficar alinhado com a primeira linha (os testes exigem isso).

**O problema:** voce precisa medir a altura de UM caractere renderizado na tela. Nao do elemento inteiro (que pode ter 10 linhas), mas so da primeira linha.

**As ferramentas:**

- `document.createTreeWalker(element, filtro)` — cria um "caminhador" que percorre nos dentro de um elemento. O segundo argumento e um filtro que diz **quais tipos de no** voce quer visitar. `NodeFilter` e um objeto global do browser com constantes pra isso. `NodeFilter.SHOW_TEXT` significa "so me mostre nos de texto" (ignora tags, comentarios, etc).
- `walker.nextNode()` — avanca pro proximo no. Na primeira chamada, retorna o primeiro no de texto.
- `document.createRange()` — cria um **Range**, que e uma "selecao invisivel" de conteudo. Pense como quando voce seleciona texto com o mouse — o browser sabe exatamente onde aquela selecao esta na tela.
- `range.setStart(node, offset)` / `range.setEnd(node, offset)` — define o inicio e fim da selecao. `setStart(textNode, 0)` + `setEnd(textNode, 1)` seleciona so o primeiro caractere.
- `range.getBoundingClientRect()` — retorna a posicao e tamanho dessa selecao na tela. Como selecionamos 1 caractere, o `height` do rect e a altura da linha onde ele esta.

**Juntando tudo:**

```js
function getLineHeightOfFirstLine(element) {
  // 1. Cria um caminhador que so visita nos de texto
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);

  // 2. Pega o primeiro no de texto
  const firstTextNode = walker.nextNode();
  if (!firstTextNode) return 0;

  // 3. Cria uma selecao invisivel do primeiro caractere
  const range = document.createRange();
  range.setStart(firstTextNode, 0);  // comeca no caractere 0
  range.setEnd(firstTextNode, 1);    // termina no caractere 1

  // 4. Mede o tamanho dessa selecao — o height e a altura da linha
  const rect = range.getBoundingClientRect();
  return rect.height;
}

// Teste:
const p = document.querySelector('#paragraph-lorem-ipsum');
console.log(getLineHeightOfFirstLine(p));  // ~20 (depende do font-size)
```

**Por que funciona?** Um `Range` de 1 caractere tem a altura exata da linha onde aquele caractere esta renderizado. 

### Exercicio 4.3 — Implementar no arquivo real

Abra `src/lib/hook.ts` e implemente `isPointInsideElement`. E a mesma logica do exercicio 4.1 — so adapte pra TypeScript e use `getElementBounds` que ja existe no arquivo.

---

## Modulo 5 — Eventos de mouse

O hook precisa saber onde o mouse esta a cada momento. Essa informacao vem de eventos de mouse.

### mousemove no window

> **IMPORTANTE:** Use `window.addEventListener`, NAO `document.addEventListener`. Os testes exigem que o listener esteja no `window`.

```js
window.addEventListener('mousemove', (event) => {
  console.log('Mouse em:', event.clientX, event.clientY);
});
// Mova o mouse pela pagina e veja o console
```

**clientX/clientY** = posicao relativa a viewport.
Para posicao absoluta: `event.clientX + window.scrollX` e `event.clientY + window.scrollY`.

### Exercicio 5.1 — Detectando hover sobre elementos

```js
const paragraphs = document.querySelectorAll('p');

window.addEventListener('mousemove', (event) => {
  const mouseX = event.clientX + window.scrollX;
  const mouseY = event.clientY + window.scrollY;

  for (const p of paragraphs) {
    const bounds = p.getBoundingClientRect();
    const top = bounds.top + window.scrollY;
    const left = bounds.left + window.scrollX;

    if (
      mouseX >= left &&
      mouseX <= left + bounds.width &&
      mouseY >= top &&
      mouseY <= top + bounds.height
    ) {
      console.log('Hovering:', p.textContent.trim().substring(0, 30) + '...');
      return;
    }
  }
  console.log('Hovering: nada');
});
```

---

## Modulo 6 — React Hooks (useState + useEffect)

Voce tem uma lista de paragrafos. O mouse se move pela tela. Precisa responder: **o mouse esta em cima de qual paragrafo agora? Se sim, onde ele esta?** E isso que `useHoveredParagraphCoordinate` faz.

O tipo `HoveredElementInfo` ja esta definido em `hook.ts`:

```ts
type HoveredElementInfo = {
  element: HTMLElement;   // o elemento sob o cursor
  top: number;            // coordenada Y absoluta
  left: number;           // coordenada X absoluta
  heightOfFirstLine: number; // altura da 1a linha (pra dimensionar o player)
};
```

Se voce ja sabe React basico, pule direto pro Exercicio 6.2.

### useState — guarda estado no componente

```tsx
import { useState } from 'react';

function Counter() {
  const [count, setCount] = useState(0);
  return <button onClick={() => setCount(count + 1)}>{count}</button>;
}
```

`setCount` dispara um re-render. O componente e chamado de novo, `count` tem o valor novo.

### useEffect — efeitos colaterais (event listeners, timers, etc.)

```tsx
import { useState, useEffect } from 'react';

function MouseTracker() {
  const [pos, setPos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      setPos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener('mousemove', handler);

    // Cleanup: remove o listener quando o componente desmonta
    return () => window.removeEventListener('mousemove', handler);
  }, []); // [] = roda so uma vez (mount)

  return <p>Mouse: {pos.x}, {pos.y}</p>;
}
```

**Regras do useEffect:**
- `[]` como segundo argumento = executa so no mount (e cleanup no unmount)
- `[dep1, dep2]` = re-executa quando dep1 ou dep2 mudam
- Sempre retorne a funcao de cleanup se registrou listeners

### Exercicio 6.1 — Custom Hook basico

```tsx
function useMousePosition() {
  const [pos, setPos] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      setPos({
        x: e.clientX + window.scrollX,
        y: e.clientY + window.scrollY,
      });
    };
    window.addEventListener('mousemove', handler);
    return () => window.removeEventListener('mousemove', handler);
  }, []);

  return pos;
}
```

### Exercicio 6.2 — Implementar no arquivo real

Abra `src/lib/hook.ts` e implemente `getLineHeightOfFirstLine` e `useHoveredParagraphCoordinate`.

Funcoes/tipos que ja existem no arquivo e que voce vai usar:
- `getElementBounds(elem)` — retorna `{ top, left, width, height, x, y }` com coordenadas absolutas
- `isPointInsideElement(coordinate, element)` — voce ja implementou no Modulo 4
- `HoveredElementInfo` — tipo do retorno do hook

**Tente primeiro!**

```ts
export function getLineHeightOfFirstLine(element: HTMLElement): number {
  // TODO: criar Range
  // TODO: usar TreeWalker pra achar o primeiro no de texto
  // TODO: selecionar o primeiro caractere
  // TODO: retornar a altura do rect desse range
}

export function useHoveredParagraphCoordinate(
  parsedElements: HTMLElement[]
): HoveredElementInfo | null {
  // TODO: useState pra guardar o HoveredElementInfo | null
  // TODO: useEffect com listener de mousemove no WINDOW
  //   - calcular ponto absoluto do mouse (clientX + scrollX, clientY + scrollY)
  //   - iterar parsedElements e checar isPointInsideElement
  //   - se achou: setHovered com { element, top, left, heightOfFirstLine }
  //     (use getElementBounds pra top/left)
  //   - se nao achou: setHovered(null)
  //   - cleanup: remover listener
  // TODO: retornar o estado
}
```

---

**Resolucao:**

```ts
import { useState, useEffect } from 'react';

export function getLineHeightOfFirstLine(element: HTMLElement): number {
  const range = document.createRange();
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const firstTextNode = walker.nextNode();

  if (!firstTextNode) return 0;

  range.setStart(firstTextNode, 0);
  range.setEnd(firstTextNode, 1);

  const rect = range.getBoundingClientRect();
  return rect.height;
}

export function useHoveredParagraphCoordinate(
  parsedElements: HTMLElement[]
): HoveredElementInfo | null {
  const [hovered, setHovered] = useState<HoveredElementInfo | null>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const mousePoint = {
        x: e.clientX + window.scrollX,
        y: e.clientY + window.scrollY,
      };

      for (const el of parsedElements) {
        if (isPointInsideElement(mousePoint, el)) {
          const bounds = getElementBounds(el);
          setHovered({
            element: el,
            top: bounds.top,
            left: bounds.left,
            heightOfFirstLine: getLineHeightOfFirstLine(el),
          });
          return;
        }
      }
      setHovered(null);
    };

    window.addEventListener('mousemove', handler);
    return () => window.removeEventListener('mousemove', handler);
  }, [parsedElements]);

  return hovered;
}
```

---

## Modulo 7 — Posicionamento absoluto (CSS)

O HoverPlayer precisa aparecer **ao lado** do paragrafo. Pra isso, use `position: absolute` relativo a pagina inteira.

### Como funciona

```css
.child {
  position: absolute;
  top: 100px;  /* 100px do topo da pagina */
  left: 200px; /* 200px da esquerda da pagina */
}
```

Nesse projeto, voce posiciona relativo ao **body/pagina inteira**, nao a um parent especifico. As coordenadas `top` e `left` que o hook retorna ja sao absolutas.

### Posicao do play button

O teste de integracao verifica que o SVG aparece perto do **primeiro caractere** do paragrafo. Ele faz isso checando `document.elementsFromPoint(x, y)` no canto superior esquerdo do paragrafo.

A abordagem mais segura: o `div` do hover player comeca no `left` do paragrafo e o play button fica dentro dele. Assim o SVG fica no canto superior esquerdo do paragrafo, exatamente onde o teste procura.

```tsx
<div style={{
  position: 'absolute',
  top: hoveredInfo.top,
  left: hoveredInfo.left,
  height: hoveredInfo.heightOfFirstLine,
  display: 'flex',
  alignItems: 'center',
}}>
  <PlayButton />
</div>
```

### Exercicio 7.1 — Teste rapido no console

```js
const marker = document.createElement('div');
marker.style.position = 'absolute';
marker.style.width = '20px';
marker.style.height = '20px';
marker.style.background = 'red';
marker.style.borderRadius = '50%';
document.body.appendChild(marker);

// Mova o marcador pro canto superior-esquerdo do primeiro paragrafo:
const p = document.querySelector('#paragraph-lorem-ipsum');
const rect = p.getBoundingClientRect();
marker.style.top = (rect.top + window.scrollY) + 'px';
marker.style.left = (rect.left + window.scrollX) + 'px';

// Voce deve ver uma bolinha vermelha no canto do paragrafo!
// Limpe: marker.remove();
```

---

## Modulo 8 — Montando o HoverPlayer (componente React)

Agora voce tem todas as pecas. Abra `src/lib/HoverPlayer.tsx`.

O que ja existe no arquivo:
- `PlayButton` — componente SVG do botao de play (aceita props como `onClick`)

O que voce precisa importar:
- `getTopLevelReadableElementsOnPage` de `./parser`
- `useHoveredParagraphCoordinate` de `./hook`
- `speechify` de `./play`
- `useMemo` de `react` (pra cachear os elementos do parser — evita reparse a cada render)

O componente HoverPlayer:

1. Chama `getTopLevelReadableElementsOnPage()` (dentro de `useMemo`)
2. Passa os elementos pra `useHoveredParagraphCoordinate(elements)`
3. Se retornou algo, renderiza o play button na posicao certa
4. Ao clicar no play, chama `speechify(hovered.element)`

**IMPORTANTE:** O `div` precisa ter `id="hover-player"` — os testes de integracao buscam esse id.

**Tente primeiro!**

```tsx
import { useMemo } from 'react';
import { getTopLevelReadableElementsOnPage } from './parser';
import { useHoveredParagraphCoordinate } from './hook';
import { speechify } from './play';

export default function HoverPlayer() {
  // TODO: useMemo pra cachear os elementos do parser
  // TODO: chamar useHoveredParagraphCoordinate com os elementos
  // TODO: se nao tem hovered, retornar null
  // TODO: renderizar div com id="hover-player", position absolute, coordenadas do hook
  // TODO: PlayButton dentro do div com onClick chamando speechify
}
```

---

**Resolucao:**

```tsx
import { useMemo } from 'react';
import { getTopLevelReadableElementsOnPage } from './parser';
import { useHoveredParagraphCoordinate } from './hook';
import { speechify } from './play';

export default function HoverPlayer() {
  const elements = useMemo(() => getTopLevelReadableElementsOnPage(), []);
  const hovered = useHoveredParagraphCoordinate(elements);

  if (!hovered) return null;

  return (
    <div
      id="hover-player"
      style={{
        position: 'absolute',
        top: hovered.top,
        left: hovered.left,
        height: hovered.heightOfFirstLine,
        display: 'flex',
        alignItems: 'center',
      }}
    >
      <PlayButton onClick={() => speechify(hovered.element)} />
    </div>
  );
}
```

### Cuidados

- O teste de integracao busca `#hover-player` — nao esqueca o `id`
- O teste verifica que o DOM original **nao e mutado** — por isso o player e renderizado via React no `#root`, nao injetado no HTML
- O teste verifica que o SVG aparece perto do **primeiro caractere** do paragrafo
- `PlayButton` ja esta definido no mesmo arquivo, nao precisa importar

---

## Modulo 9 — Entendendo os testes

Saber o que cada teste verifica ajuda a debugar quando algo falha.

### Testes unitarios — `npm test`

**parser.test.ts** (4 testes):

| Teste | O que verifica |
|-------|---------------|
| top level com descendente texto | `<div><blockquote>hello world</blockquote></div>` → retorna o `<div>` (regra 3: sobe) |
| top level com unico descendente paragrafo | `<article><blockquote><div><p>hello</p></div></blockquote></article>` + `<div>` com 2 `<p>` → retorna `<article>`, `<p>`, `<p>` |
| ignora blocklist | HTML com h1-h6, button, span, img, script, pre → retorna so os 6 `<p>` |
| ignora texto vazio | `<p></p>` → retorna lista vazia |

**hook.test.ts** (7 testes):

| Teste | O que verifica |
|-------|---------------|
| isPointInsideElement — dentro | Ponto no centro do elemento → `true` |
| isPointInsideElement — fora | Ponto fora do elemento → `false` |
| getLineHeightOfFirstLine — span 20px | Elemento com font-size 20px, line-height 1 → retorna 20 |
| getLineHeightOfFirstLine — paragrafo 32px | Paragrafo com font-size 32px → retorna 32 (ignora span 40px no meio) |
| useHoveredParagraphCoordinate — sem hover | Mouse fora dos elementos → retorna `null` |
| useHoveredParagraphCoordinate — com hover (elemento) | Mouse dentro → retorna o elemento correto |
| useHoveredParagraphCoordinate — com hover (bounds) | Mouse dentro → `top`, `left` e `heightOfFirstLine` corretos |

### Testes de integracao — `npm run playwright`

**integrationTest.spec.ts** (5 testes):

| Teste | O que verifica |
|-------|---------------|
| Hover sobre paragrafo | `#hover-player` aparece quando hover no `<blockquote>` |
| Hover sobre nao-paragrafo | `#hover-player` NAO aparece quando hover no `<h1>` |
| Sem hover | `#hover-player` NAO aparece no carregamento inicial |
| Nao muta o DOM | innerHTML do paragrafo nao muda apos hover |
| SVG perto do 1o caractere | `elementsFromPoint` no canto do paragrafo encontra o `svg#play-icon` |

### Como ler erros

```bash
# Testes unitarios — mostra o nome do teste que falhou e o expect
npm test

# Testes de integracao — mostra screenshots e trace
npm run playwright
```

**Dica:** comece pelo `npm test` (mais rapido, sem browser). Quando os unitarios passarem, va pro `npm run playwright`.

---

## Apendice — Referencia de APIs

| API | Pra que serve | Onde usar |
|-----|--------------|-----------|
| `element.children` | Filhos-elemento | parser.ts |
| `element.tagName` | Nome da tag | parser.ts |
| `element.textContent` | Texto completo | parser.ts |
| `element.parentElement` | Pai do elemento | parser.ts |
| `element.getBoundingClientRect()` | Posicao/tamanho relativo a viewport | hook.ts |
| `window.scrollX / scrollY` | Offset do scroll | hook.ts |
| `document.createRange()` | Cria uma selecao programatica | hook.ts |
| `document.createTreeWalker()` | Percorre nos de texto | hook.ts |
| `range.getBoundingClientRect()` | Tamanho de um trecho de texto | hook.ts |
| `window.addEventListener('mousemove', fn)` | Detectar posicao do mouse | hook.ts |
| `useState` / `useEffect` / `useMemo` | Estado, efeitos e memoizacao no React | hook.ts, HoverPlayer.tsx |
| `speechify(element)` | Text-to-speech | play.ts (ja pronto) |

---

## Checklist final

Antes de rodar os testes, confira:

- [ ] `getTopLevelReadableElementsOnPage` retorna os elementos certos
- [ ] `isPointInsideElement` compara coordenadas absolutas (use `getElementBounds`)
- [ ] `getLineHeightOfFirstLine` usa Range API no primeiro caractere
- [ ] `useHoveredParagraphCoordinate` escuta mousemove no **window** (nao document)
- [ ] `useHoveredParagraphCoordinate` faz cleanup do event listener
- [ ] `useHoveredParagraphCoordinate` usa `getElementBounds` pra top/left
- [ ] `HoverPlayer` tem `id="hover-player"`
- [ ] `HoverPlayer` nao modifica o DOM original (renderiza no `#root`)
- [ ] `HoverPlayer` usa `useMemo` pra cachear os elementos do parser
- [ ] O play button chama `speechify(hovered.element)` ao clicar

## Ordem recomendada de implementacao

1. **parser.ts** — `getTopLevelReadableElementsOnPage` → rode `npm test` ate os testes de parser passarem
2. **hook.ts** — `isPointInsideElement` e `getLineHeightOfFirstLine` → rode `npm test`
3. **hook.ts** — `useHoveredParagraphCoordinate` → rode `npm test`
4. **HoverPlayer.tsx** — monte o componente → rode `npm run dev` pra testar visual, depois `npm run playwright`
